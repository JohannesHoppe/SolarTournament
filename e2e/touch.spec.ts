import { expect, test, type Page } from '@playwright/test';
import { clearRivals, openGame, play, seeLine } from './game';
import { contextOptions, PIXEL8 } from './profiles';
import { Thumbs } from './thumbs';

/**
 * The game on a phone held sideways (the Pixel 8's screen), flown with two thumbs (see thumbs):
 * from the menu by finger into a round, the first gates of a race with the left thumb on the turn
 * stick and the right one on Drive, a rival held under the crosshair and shot down, every button
 * doing what it says, and the campaign's first job begun by a tap.
 */
test.use(contextOptions(PIXEL8));

/** Starts a solo round of `mode` by finger, as on a phone: the plate, its mode, its launch button; waits until the clamps let go. */
async function launch(page: Page, mode: string) {
  await page.tap('#start');
  await page.tap(`[data-choice="solo-mode"] button[data-value="${mode}"]`);
  await page.tap('#solo-launch');
  await page.waitForFunction(() => window.game.clamped, null, { timeout: 80_000 });
  await page.waitForFunction(() => !window.game.clamped && window.game.me?.alive && window.game.state === 'playing', null, { timeout: 80_000 });
}

/** The share of the stick for a mark this far off the crosshair (in halves of the screen's height), behind the ship all the way over. */
function push(look: { x: number; y: number; behind: boolean }): [number, number] {
  if (look.behind) return [look.x > 0 ? 1 : -1, 0];
  const at = (off: number) => Math.max(-1, Math.min(1, off * 1.6));
  return [at(look.x), at(look.y)];
}

test('two thumbs on a phone fly the first gates of a race, started from the menu by finger', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await openGame(page);
  await launch(page, 'race');
  await clearRivals(page);
  const thumbs = await Thumbs.on(page);
  await thumbs.tap('#touch-autopilot');
  expect(await page.evaluate(() => window.game.autopilot), 'Auto switches the autopilot on').toBe(true);
  await thumbs.takeStick();
  const start = await page.evaluate(() => window.game.time);
  let gates = 0;
  let driving = false;
  while (gates < 3) {
    const look = await seeLine(page, null);
    expect(look.alive).toBe(true);
    expect(look.time - start, 'three gates within a minute').toBeLessThan(60);
    gates = look.gates;
    if (look.drive !== driving) await thumbs.press(look.drive ? '#touch-drive' : null);
    driving = look.drive;
    await thumbs.turn(...push({ ...look, x: look.x * look.aspect }));
    await page.waitForTimeout(100);
  }
  expect(errors).toEqual([]);
});

test('two thumbs on a phone hold a rival under the crosshair and shoot it down', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await openGame(page);
  await launch(page, 'deathmatch');
  await clearRivals(page, 1);
  const thumbs = await Thumbs.on(page);
  // the rival 500 m ahead and off the nose, crossing at 20 m/s, a clear line between; its bot unarmed, its hull half
  // worn: whether a thumb holds and hits it is asked here, not how long a whole duel takes
  const set = await page.evaluate(() => {
    const game = window.game;
    const me = game.me;
    const rival = game.ships.find((ship: any) => ship !== me && ship.alive);
    const Vector3 = me.flight.position.constructor;
    const nose = me.flight.forward(new Vector3());
    const side = new Vector3(0, 1, 0).cross(nose).normalize();
    let place = me.flight.position.clone();
    const open = (at: any) => !game.field.overlap(at, 2000) && [-0.3, 0, 0.3].every((off) => !game.field.raycast(at, nose.clone().addScaledVector(side, off).normalize(), 14000));
    for (let i = 0; i < 400 && !open(place); i++) place = new Vector3(((i * 7919) % 90000) - 45000, ((i * 104729) % 30000) - 15000, ((i * 1299709) % 90000) - 45000);
    me.flight.position.copy(place);
    me.flight.velocity.set(0, 0, 0);
    me.flight.angularVelocity.set(0, 0, 0);
    me.syncTransform();
    rival.flight.position.copy(place).addScaledVector(nose, 10000).addScaledVector(side, 2500);
    rival.flight.velocity.copy(side).multiplyScalar(-400);
    rival.flight.angularVelocity.set(0, 0, 0);
    rival.syncTransform();
    rival.protectedUntil = 0;
    rival.hull = 50;
    // unarmed goes for the laser alone: its tubes are emptied, and what it has under way is taken out
    rival.torpedoes = 0;
    game.torpedoes.clear();
    game.bots.find((bot: any) => bot.ship === rival).armed = false;
    game.autopilot = true;
    (window as any).rival = rival;
    (window as any).course = rival.flight.velocity.clone();
    return open(place);
  });
  expect(set, 'a place with a clear line').toBe(true);
  await thumbs.takeStick();
  const start = await page.evaluate(() => window.game.time);
  let firing = false;
  let looks = 0;
  let hits = 0;
  for (;;) {
    const look = await page.evaluate(() => {
      const game = window.game;
      const me = game.me;
      const rival = (window as any).rival;
      // it flies straight on, whatever its bot wants
      if (rival.alive) {
        rival.flight.velocity.copy((window as any).course);
        rival.flight.angularVelocity.set(0, 0, 0);
      }
      const at = rival.flight.position.clone();
      const distance = at.distanceTo(me.flight.position);
      const nose = me.flight.forward(at.clone()).multiplyScalar(distance).add(me.flight.position).project(game.camera);
      at.project(game.camera);
      return { x: (at.x - nose.x) * game.camera.aspect, y: at.y - nose.y, behind: at.z > 1, on: !!game.helm.onTarget, heat: me.heat, alive: rival.alive, hull: rival.hull, killed: me.alive ? [] : game.log.filter('death').slice(-1), time: game.time };
    });
    if (!look.alive) break;
    expect(look.killed, 'the own ship alive').toEqual([]);
    expect(look.time - start, `the rival down within 90 s (its hull ${look.hull}, on target ${hits} of ${looks} looks)`).toBeLessThan(90);
    looks++;
    if (look.on) hits++;
    // the trigger as a Host pulls it: while the crosshair is orange, let go before the laser burns
    const fire: boolean = look.on && look.heat < (firing ? 85 : 50);
    if (fire !== firing) await thumbs.press(fire ? '#touch-fire' : null);
    firing = fire;
    await thumbs.turn(...push(look));
    await page.waitForTimeout(100);
  }
  // the thumb is no chance hit: it holds the rival at least half the time
  expect(hits / looks, 'the share of looks on target').toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});

test('every button under the right thumb does what it says, beside a thumb on the stick', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await openGame(page);
  await launch(page, 'deathmatch');
  await clearRivals(page);
  const thumbs = await Thumbs.on(page);
  await thumbs.takeStick();
  await thumbs.turn(0.5, 0);
  const touch = () => page.evaluate(() => ({ ...window.game.input.touch }));
  for (const held of ['drive', 'fire', 'brake', 'flip', 'hook', 'selfDestruct'] as const) {
    await thumbs.press(`#touch-${held}`);
    const now = await touch();
    expect(now[held], `${held} held`).toBe(true);
    expect(now.turn.x, 'the other thumb still turns').toBeGreaterThan(0.3);
    // the self-destruct is let go at once: it goes off after a second
    await thumbs.press(null);
    expect((await touch())[held], `${held} let go`).toBe(false);
  }
  // a glitch of the link shoves the HUD about, never the controls under the thumbs
  const shoved = await page.evaluate(async () => {
    const left = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().left;
    const controls = ['#touch-turn', '#touch-fire'];
    const at = controls.map(left);
    let hud = 0;
    let most = 0;
    window.game.glitch.trigger(1, 60);
    for (let i = 0; i < 600 && hud < 2; i++) {
      await new Promise(requestAnimationFrame);
      hud = Math.max(hud, Math.abs(left('#hud')));
      most = Math.max(most, ...controls.map((control, n) => Math.abs(left(control) - at[n])));
    }
    return { hud, most };
  });
  expect(shoved.hud, 'the HUD jolts').toBeGreaterThanOrEqual(2);
  expect(shoved.most, 'the controls stay').toBeLessThan(0.1);
  // every button whole on the screen, and a finger that lands up to 21 px off its middle, over or beside it, still meets it (44 px across, the platforms' own rule)
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.touch-button')]
      .filter((button) => button.offsetParent && !button.hidden)
      .filter((button) => {
        const box = button.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        const met = [[0, 0], [21, 0], [-21, 0], [0, 21], [0, -21]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.closest('.touch-button') === button);
        return !met || box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight;
      })
      .map((button) => button.id),
  );
  expect(small).toEqual([]);
  await thumbs.tap('#touch-pause');
  await page.waitForFunction(() => window.game.state === 'paused');
  expect(errors).toEqual([]);
});

test('the campaign begins with a tap on a phone, the Host’s questions in the cellar tapped, and its plates fit the screen', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await openGame(page);
  await page.tap('#campaign');
  await page.waitForFunction(() => window.game.state === 'playing' && window.game.school, null, { timeout: 80_000 });
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'nothing sticks out to the side').toBeLessThanOrEqual(0);
  for (const answer of ['Who are you', 'What debts?', 'Is that normal?', 'disinfect', 'What for?']) {
    const first = page.locator('#parlor-answers button').first();
    await expect(first).toContainText(answer, { timeout: 60_000 });
    await fits();
    await first.tap();
  }
  await page.waitForFunction(() => window.game.school?.stepIndex >= 2 && !window.game.stageName, null, { timeout: 60_000 });
  await play(page, 2);
  await fits();
  expect(await page.locator('#touch-drive').isVisible()).toBe(true);
  expect(errors).toEqual([]);
});
