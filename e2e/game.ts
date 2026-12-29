import type { Page } from '@playwright/test';

declare global {
  interface Window {
    /** The game a page runs, as it hangs on the window in development (see main.ts); only the browser tests read it. */
    game: Record<string, any>;
  }
}

/** Opens the game and waits until it runs, at most `timeout` ms; whatever the page throws, now or later, goes into `errors`. */
export async function openGame(page: Page, path = '/', timeout = 60_000, errors: string[] = []): Promise<string[]> {
  page.on('pageerror', (error) => errors.push(String(error)));
  // the low tier, pinned: the governor would only step down further without a GPU
  await page.addInitScript(() => localStorage.setItem('solartournament.quality', JSON.stringify({ choice: 'low' })));
  // the gear bought for both interceptors (the hook, the nanobots, the self-destruct), so the tests can use it; a test
  // that keeps a hangar of its own has put it there first
  await page.addInitScript(() => {
    if (!localStorage.getItem('solartournament.hangar')) localStorage.setItem('solartournament.hangar', JSON.stringify({ coins: 0, gear: Object.fromEntries(['human', 'alien'].map((ship) => [ship, { hook: true, nanobots: true, selfDestruct: true }])), ship: 'human' }));
  });
  await page.goto(path, { timeout });
  await page.waitForFunction(() => window.game?.composer, null, { timeout });
  // several tabs render too slowly without a GPU (the scene and the title screen's pad hold up
  // every other tab); the tests watch the state, not the picture
  await page.evaluate(() => {
    window.game.composer.render = () => {};
    if (window.game.showcase) window.game.showcase.render = () => {};
    window.game.nextIdleGlitch = Infinity;
  });
  return errors;
}

/**
 * Starts a solo round of `mode` (else the one chosen) in `arena` (else the one chosen) at once,
 * without the menu (see Game.playSolo): no click decides which scenario runs.
 */
export async function startSolo(page: Page, mode?: string, arena?: string) {
  await page.evaluate(([mode, arena]) => window.game.playSolo(mode ?? window.game.solo.mode, arena ?? window.game.solo.arena), [mode, arena] as const);
}

/** Starts a solo round through the menu, as a Host does: the solo plate, its mode, its launch button. */
export async function startSoloByMenu(page: Page, mode?: string) {
  await page.click('#start');
  if (mode) await page.click(`[data-choice="solo-mode"] button[data-value="${mode}"]`);
  await page.click('#solo-launch');
}

/** Waits for this many seconds of game time. */
export async function play(page: Page, seconds: number) {
  await page.evaluate(async (seconds) => {
    const start = window.game.time;
    while (window.game.time - start < seconds) await new Promise((resolve) => requestAnimationFrame(resolve));
  }, seconds);
}

/** Takes every rival out of the round but the first `left`. */
export const clearRivals = (page: Page, left = 0) =>
  page.evaluate((left) => {
    const game = window.game;
    for (const ship of game.ships.filter((ship: any) => ship !== game.me).slice(left)) {
      ship.alive = false;
      ship.respawnAt = Infinity;
    }
  }, left);

/**
 * What a Host flying a race sees of the racing line a good second ahead: how far the crosshair (the
 * nose) has to go on screen to lie in the difference between the flight it has and the flight it
 * wants (`wanted` units/s towards the line, free drift), or on the line itself (null, the autopilot
 * holding the flight on the nose), and whether the nose is near enough for the drive.
 */
export const seeLine = (page: Page, wanted: number | null) =>
  page.evaluate((wanted) => {
    const game = window.game;
    const me = game.me;
    const line = game.course.line;
    const next = me.gates % game.course.points.length;
    const speed = me.flight.velocity.length();
    // the line ahead; past a gate missed, the line's loop back to it, as the game's racers come back
    const point = me.flight.position.clone();
    if (line.beyond(me.flight.position, next)) line.target(me.flight.position, next, speed, game.field, point);
    else line.clear(line.progress(me.flight.position, next, 0) + Math.max(4000, speed * 1.6), game.field, point);
    const distance = point.distanceTo(me.flight.position);
    const miss = point.clone().sub(me.flight.position);
    if (wanted !== null) miss.setLength(wanted).sub(me.flight.velocity);
    const aim = miss.length() > 100 ? miss.clone().setLength(distance).add(me.flight.position) : point;
    const forward = me.flight.forward(point.clone());
    const drive = miss.length() > 100 && forward.angleTo(miss) < 0.5;
    const nose = forward.multiplyScalar(distance).add(me.flight.position).project(game.camera);
    aim.project(game.camera);
    return { x: aim.x - nose.x, y: aim.y - nose.y, aspect: game.camera.aspect as number, behind: aim.z > 1, drive, gates: me.gates, time: game.time, alive: me.alive };
  }, wanted);
