import { expect, type Page, test } from '@playwright/test';
import { HUNT_PLACES } from '../src/campaign/finds';
import { PIT_PURSE } from '../src/campaign/gullet';
import { openGame } from './game';

/**
 * A job's page load, its briefing and its drills take minutes on a busy machine, and a test's
 * own waits (up to 90 s for a drill to go live, then the drill's) are its bound: every test here
 * gets time for them, more where a test asks for it. A wait for what the game does on its own clock
 * (a film's 19 s, strays that set out after 26 s) has at least 60 s: it bounds a game that hangs,
 * never how fast the machine draws.
 */
test.describe.configure({ timeout: 240_000 });

/** Takes the next job from the menu: the prologue at once while it is not done, else the star map's way on. */
async function takeNextJob(page: Page) {
  await page.click('#campaign');
  if (await page.locator('#board').isVisible()) await page.click('#board-go');
}

/** Presses a place on the open star map, by its id: into the planet or the sun it has melted into at this zoom, or by way of a wider sight where it lies outside the frame, until it stands on its own. */
async function lookAt(page: Page, place: string) {
  const [itself, within] = [page.locator(`#board-places [data-place="${place}"]`), page.locator(`#board-places [data-holds~="${place}"]`)];
  for (const level of ['outer', 'edge', 'inner', 'outer']) {
    await expect(page.locator('#board-map')).not.toHaveClass(/moving/);
    for (let deeper = 0; deeper < 3 && !(await itself.count()) && (await within.count()); deeper++) {
      await within.click();
      await expect(page.locator('#board-map')).not.toHaveClass(/moving/);
    }
    if (await itself.count()) return itself.click();
    await page.click(`#board-levels [data-level="${level}"]`);
  }
  throw new Error(`${place} is nowhere on the star map`);
}

/** What the star map's card offers by that name: its text, and the button that takes it. */
const offered = (page: Page, name: string) => page.locator('#board-side .board-offer', { hasText: name });

/**
 * Shoots down a fight's raiders as they come, one turn after another (see inTurns in
 * src/campaign/missions.ts), until the mission has moved on to step `step` (or past it), or was
 * left as done: one left undone counts for nothing.
 */
async function downInTurns(page: Page, step: number) {
  await expect
    .poll(
      () =>
        page.evaluate((step) => {
          const game = window.game;
          for (const bot of game.jumpers?.bots ?? []) bot.ship.alive = false;
          if (game.mission) document.documentElement.dataset.job = game.mission.id;
          return game.school ? game.school.stepIndex >= step : game.campaign.done.includes(document.documentElement.dataset.job);
        }, step),
      { timeout: 120_000 },
    )
    .toBe(true);
}

/**
 * Sets the clone at rest beside each point of the running drill in turn (`over` units above it),
 * until the drill moves on past its step.
 */
async function visitPoints(page: Page, over: number) {
  const step: number = await page.evaluate(() => window.game.school?.stepIndex ?? 0);
  await page.evaluate(async (over) => {
    const game = window.game;
    const start = game.time;
    while (game.school.attempt?.points?.length && game.time - start < 60) {
      const attempt = game.school.attempt;
      const point = attempt.points[attempt.next];
      if (!point) break;
      game.me.flight.position.copy(point).add({ x: 0, y: over, z: 0 });
      game.me.flight.velocity.set(0, 0, 0);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }, over);
  await expect.poll(() => page.evaluate(() => window.game.school?.stepIndex), { timeout: 90_000 }).toBeGreaterThan(step);
}

test('the campaign Lot 7731 is open on the plain address, and while its story is not flown to its end it is the menu’s Enter', async ({ page }) => {
  const errors = await openGame(page);
  await expect(page.locator('#campaign')).toBeEnabled();
  await expect(page.locator('#campaign')).toHaveClass(/primary/);
  await expect(page.locator('#campaign kbd')).toHaveText('Enter');
  expect(errors).toEqual([]);
});

test('the campaign flies the scrap hull: the trigger fires nothing, the HUD shows no overdrive and no torpedoes, and Nicole has no radar', async ({ page }) => {
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.state === 'playing' && window.game.me?.alive && window.game.school?.attempt?.live, null, { timeout: 90_000 });
  await page.keyboard.down('Space');
  await page.evaluate(async () => {
    const start = window.game.time;
    while (window.game.time - start < 1) await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  await page.keyboard.up('Space');
  expect(await page.evaluate(() => window.game.me.heat)).toBe(0);
  await expect(page.locator('#hud-overdrive')).toBeHidden();
  await expect(page.locator('#hud-torpedo')).toBeHidden();
  // a salvaged flight computer: none of her modules installed (see Module in src/campaign/campaign.ts)
  await expect(page.locator('#radar')).toBeHidden();
  expect(errors).toEqual([]);
});

test('out of the campaign the flight computer has every module: the radar shows in the flight school', async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => document.getElementById('school-basic')!.click());
  await page.waitForFunction(() => window.game.state === 'playing' && window.game.me?.alive, null, { timeout: 90_000 });
  await expect(page.locator('#radar')).toBeVisible();
  expect(errors).toEqual([]);
});

const CHAPTER_ONE = ['lamplighter', 'liveTarget', 'canisterSweep', 'firstCut', 'dockingLane'];

for (const [index, id] of CHAPTER_ONE.entries()) {
  test(`chapter 1's mission ${id} starts in the Boneyard and counts once its drill is live`, async ({ page }) => {
    const before = ['coldBoot', ...CHAPTER_ONE.slice(0, index)];
    await page.addInitScript((done) => localStorage.setItem('solartournament.campaign', JSON.stringify({ done, step: 0, coins: 0, bond: 25000, parts: [] })), before);
    const errors = await openGame(page);
    await takeNextJob(page);
    await page.waitForFunction(() => window.game.venue?.id === 'boneyard' && window.game.school?.attempt?.live && window.game.me?.alive, null, { timeout: 90_000 });
    await page.evaluate(async () => {
      const start = window.game.time;
      while (window.game.time - start < 2) await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    // the cutter goes on as the Docking Lane begins, the job it is fitted for
    expect(await page.evaluate(() => window.game.me.perks.laser)).toBe(id === 'dockingLane');
    expect(errors).toEqual([]);
  });
}

/** Chapter 1 flown: every mission of it done, the cutter fitted and the thrusters welded. */
const CHAPTER_ONE_DONE = { done: ['coldBoot', 'lamplighter', 'liveTarget', 'canisterSweep', 'firstCut', 'dockingLane'], step: 0, coins: 0, bond: 25000, parts: ['cutter', 'patch'] };

test('chapter 2 opens at the launch ring: the self-destruct held, the clone dies and its next print goes on the debt; then Patience’s galley, Hedda and Pim in the flesh', async ({ page }) => {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify(kept)), CHAPTER_ONE_DONE);
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.venue?.id === 'rheasilvia' && window.game.school?.attempt?.live && window.game.me?.alive, null, { timeout: 90_000 });
  await expect(page.locator('#school-step')).toContainText('Rheasilvia 1/6');
  // the self-destruct held before the ring: the next print costs two thousand coins on the debt
  await page.keyboard.down('KeyB');
  await page.waitForFunction(() => window.game.school?.attempt?.warned, null, { timeout: 90_000 });
  await page.keyboard.up('KeyB');
  // booked once the next clone is printed: three seconds on the game's clock, more on a busy machine's
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).bond), { timeout: 90_000 }).toBe(27000);
  // the galley's set and both figures, fetched as they come
  await page.waitForFunction(() => window.game.stage?.root.children.filter((child: { name: string }) => !child.name.startsWith('held:')).length === 3, null, { timeout: 90_000 });
  await expect(page.locator('#hud')).toHaveClass(/in-person/);
  expect(errors).toEqual([]);
});

test('the launch ring left alone is the gel: the agony over the link, the debt as it was', async ({ page }) => {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify(kept)), CHAPTER_ONE_DONE);
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.me?.alive, null, { timeout: 90_000 });
  await expect.poll(() => page.evaluate(() => window.game.school?.stepIndex), { timeout: 60_000 }).toBe(1);
  expect(await page.evaluate(() => window.game.school.attempt?.warned ?? false)).toBe(false);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).bond)).toBe(25000);
  expect(errors).toEqual([]);
});

test('Claim Survey logs the claims’ buoys flown past, in the order they were filed', async ({ page }) => {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify({ ...kept, done: [...kept.done, 'rheasilvia'], opened: ['rheasilvia'] })), CHAPTER_ONE_DONE);
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.school?.attempt?.points?.length === 5 && window.game.me?.alive, null, { timeout: 90_000 });
  // the clone set beside each buoy in turn, at rest, until the line after the drill comes
  await visitPoints(page, 1200);
  expect(errors).toEqual([]);
});

test('Cut and Haul marks the claim beside a working rig, and fines a beam on the rig', async ({ page }) => {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify({ ...kept, done: [...kept.done, 'rheasilvia', 'claimSurvey'] })), CHAPTER_ONE_DONE);
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.me?.alive, null, { timeout: 120_000 });
  // the claim it cuts carries no rig, and a rig works on the claim nearest it
  const claim = await page.evaluate(() => {
    const game = window.game;
    const claims: { rock: string; rig: unknown }[] = game.mining.claims(game.field);
    const site = game.school.attempt.site;
    const cut = claims.find((c) => game.field.asteroids.get(c.rock)?.object.position.distanceTo(site) < 1);
    return { found: !!cut, rig: !!cut?.rig, rigs: claims.filter((c) => c.rig).length };
  });
  expect(claim).toEqual({ found: true, rig: false, rigs: 6 });
  // a beam that ends on a rig is counted, and costs the pay
  await page.evaluate(() => (window.game.rigBeams += 2));
  await expect.poll(() => page.evaluate(() => window.game.missionFine)).toBe(100);
  expect(errors).toEqual([]);
});

test('the Saw Brothers saw at a rig one at a time while the clone keeps away, and two of them shot down end it', async ({ page }) => {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify({ ...kept, done: [...kept.done, 'rheasilvia', 'claimSurvey', 'cutAndHaul'] })), CHAPTER_ONE_DONE);
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 120_000 });
  // the clone held far off: the brothers saw at the rig, and their beams wear it down
  await page.waitForFunction(
    () => {
      const game = window.game;
      game.me.flight.position.set(-60000, 20000, -60000);
      game.me.flight.velocity.set(0, 0, 0);
      return game.jumpers.hits > 0;
    },
    null,
    { timeout: 90_000, polling: 100 },
  );
  // two of them shot down, the next taking the saw once the one before is down: the third runs, and the mission goes on
  await downInTurns(page, 1);
  expect(errors).toEqual([]);
});

test('the Peak Run races three rivals through six old pipes, two laps, and counts the clone home', async ({ page }) => {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify({ ...kept, done: [...kept.done, 'rheasilvia', 'claimSurvey', 'cutAndHaul', 'sawBrothers'] })), CHAPTER_ONE_DONE);
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.racers?.bots.length === 3, null, { timeout: 120_000 });
  // the rivals race off along the line towards the first pipe
  const off = await page.evaluate(async () => {
    const game = window.game;
    const ring = game.school.attempt.points[0];
    const before = game.racers.bots.map((bot: { ship: { flight: { position: { distanceTo(p: unknown): number } } } }) => bot.ship.flight.position.distanceTo(ring));
    const start = game.time;
    while (game.time - start < 6) await new Promise((resolve) => requestAnimationFrame(resolve));
    return game.racers.bots.map((bot: { ship: { flight: { position: { distanceTo(p: unknown): number } } } }, i: number) => before[i] - bot.ship.flight.position.distanceTo(ring));
  });
  for (const closer of off) expect(closer).toBeGreaterThan(0);
  // the clone flown through each pipe in turn, both laps, before any rival is home: it wins
  await page.evaluate(async () => {
    const game = window.game;
    const start = game.time;
    while (game.school.stepIndex === 0 && game.time - start < 60) {
      const attempt = game.school.attempt;
      // a clone rammed on the way flies the race again: its pipes are laid out a frame later
      if (attempt.points.length) {
        const ring = attempt.points[attempt.next % attempt.points.length];
        const normal = attempt.normals[attempt.next % attempt.points.length];
        game.me.flight.position.copy(ring).addScaledVector(normal, attempt.side < 0 ? 400 : -400);
        game.me.flight.velocity.set(0, 0, 0);
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  await expect.poll(() => page.evaluate(() => window.game.school?.stepIndex), { timeout: 90_000 }).toBe(1);
  expect(errors).toEqual([]);
});

test('Practice Log tries the dodge (on by itself after its 20 s) and hears the first echo once the clone holds still before a lit tunnel', async ({ page }) => {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify({ ...kept, done: [...kept.done, 'rheasilvia', 'claimSurvey', 'cutAndHaul', 'sawBrothers', 'peakRun'] })), CHAPTER_ONE_DONE);
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.school.attempt.points?.length === 1 && window.game.me?.alive, null, { timeout: 120_000 });
  // the clone held at rest before the tunnel's mouth, until the echo plays
  await page.waitForFunction(
    () => {
      const game = window.game;
      if (game.school.stepIndex !== 1) return true;
      game.me.flight.position.copy(game.school.attempt.points[0]);
      game.me.flight.velocity.set(0, 0, 0);
      return false;
    },
    null,
    { timeout: 90_000, polling: 50 },
  );
  expect(await page.evaluate(() => window.game.school.stepIndex)).toBe(2);
  expect(errors).toEqual([]);
});

test('Lamplighter counts the beacons held by, one after the other', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('solartournament.campaign', JSON.stringify({ done: ['coldBoot'], step: 0, coins: 0, bond: 25000, parts: [] })));
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.me?.alive, null, { timeout: 90_000 });
  // past the chapter's opening film to the drill itself (without a GPU the film's first picture alone holds the page for some 20 s, longer on a busy machine, and then it runs its 19 s), then the clone set beside each beacon in turn, at rest, until the line after the drill comes
  await page.waitForFunction(() => window.game.school?.attempt?.points?.length > 0, null, { timeout: 120_000 });
  await visitPoints(page, 0);
  expect(errors).toEqual([]);
});

test('Cold Boot docks the hull on bay 3’s pad: Lot 7731 flies it at once, and the clamps catch the hull near the pad', async ({ page }) => {
  // at the docking drill, the flight into the bay done
  await page.addInitScript(() => localStorage.setItem('solartournament.campaign', JSON.stringify({ done: [], step: 11, coins: 0, bond: 25000 })));
  const errors = await openGame(page);
  await page.click('#campaign');
  // nothing of the story done: no star map, the prologue at once
  await expect(page.locator('#board')).toBeHidden();
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.me?.alive, null, { timeout: 90_000 });
  // the prologue's HUD boots with the bare few: no height, no finds
  await expect(page.locator('#hud-altitude')).toBeHidden();
  // the clone set still 30 m off the pad's middle (in the clamps' reach), until they have it
  await page.evaluate(async () => {
    const game = window.game;
    const start = game.time;
    while (game.school.stepIndex === 11 && game.time - start < 3) {
      // the pad: the hall's middle (see PAD in src/world/yard.ts), on the crater floor 60 m below the field's center
      game.me.flight.position.set(24800 + 600, -1200 + game.me.radius + 300, 0);
      game.me.flight.velocity.set(0, 0, 0);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  await expect(page.locator('#waypoint-label')).toContainText(/Clamps|Pad/);
  await expect.poll(() => page.evaluate(() => window.game.school.stepIndex), { timeout: 90_000 }).toBe(12);
  expect(errors).toEqual([]);
});

test('Enter leads through the first words in Rask’s cellar into the hull, skips a line of the campaign, and the pause menu keeps it', async ({ page }) => {
  const errors = await openGame(page);
  await page.click('#campaign');
  // the Host awake in the cellar, its eyes shut: Enter opens them, then gives the first answer, five times, and the lever is thrown
  await page.waitForFunction(() => window.game.state === 'playing' && window.game.stageName === 'cellar' && window.game.school?.attempt?.live, null, { timeout: 90_000 });
  await page.keyboard.press('Enter');
  for (const answer of ['Who are you', 'What debts?', 'Is that normal?', 'disinfect', 'What for?']) {
    await expect(page.locator('#parlor-answers button').first()).toContainText(answer, { timeout: 60_000 });
    // while Rask speaks Enter only skips his line: the answer is given once he is done
    await page.waitForFunction(() => !window.game.speaker.speaking, null, { timeout: 60_000 });
    await page.keyboard.press('Enter');
  }
  await page.waitForFunction(() => window.game.school?.stepIndex === 2 && !window.game.stageName, null, { timeout: 60_000 });
  // Rask's wake-up call is said: the panel names the key, Enter skips it
  await expect(page.locator('#school-skip')).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.game.school.stepIndex), { timeout: 90_000 }).toBeGreaterThan(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-transcript')).toBeVisible();
  await expect(page.locator('#pause-lines')).toContainText('Rise and shine');
  expect(errors).toEqual([]);
});

test('its first mission flies on the flight school’s machinery, and done it is kept', async ({ page }) => {
  // the mission at its last drill (Nicole's words once docked), so it ends by itself and runs on into the next
  await page.addInitScript(() => localStorage.setItem('solartournament.campaign', JSON.stringify({ done: [], step: 15, coins: 0, bond: 25000 })));
  const errors = await openGame(page);
  await takeNextJob(page);
  await expect(page.locator('#school-step')).toContainText('Cold Boot 16/16', { timeout: 90_000 });
  await expect(page.locator('#school-step')).toContainText('Lamplighter 1/4', { timeout: 60_000 });
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!));
  expect(kept.done).toEqual(['coldBoot']);
  expect(kept.step).toBe(0);
  // the flight school's own progress is untouched
  expect(await page.evaluate(() => localStorage.getItem('solartournament.school-step'))).toBeNull();
  expect(errors).toEqual([]);
});

test('a job paid ends on its payday card, the money on the HUD: the pay, Rask’s cut and the debt; Enter goes on into the next job', async ({ page }) => {
  // Lamplighter at its last drill (Nicole's words once all six are lit), so it ends by itself
  await page.addInitScript(() => localStorage.setItem('solartournament.campaign', JSON.stringify({ done: ['coldBoot'], step: 1, coins: 0, bond: 25000, parts: ['patch'] })));
  const errors = await openGame(page);
  await takeNextJob(page);
  await expect(page.locator('#payday')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('#payday-line')).toHaveText('Paid 150 ☉ · Rask keeps 60 ☉ · Debt 24,940 ☉');
  await expect(page.locator('#payday-next')).toContainText('Live Target');
  // a key pressed as the card opens skips nothing (see CONFIRM_LOCK_MS)
  await page.waitForTimeout(700);
  await page.keyboard.press('Enter');
  await expect(page.locator('#payday')).toBeHidden();
  await expect(page.locator('#school-step')).toContainText('Live Target', { timeout: 60_000 });
  await expect(page.locator('#hud-money')).toContainText('Debt 24,940 ☉');
  expect(errors).toEqual([]);
});

test("after the docking lane the clone climbs out into Rask's office: Rask and Hedda in the flesh, the HUD only what is said, no hologram", async ({ page }) => {
  // the docking lane done up to its climb out of the cockpit (its second drill)
  await page.addInitScript(() => localStorage.setItem('solartournament.campaign', JSON.stringify({ done: ['coldBoot', 'lamplighter', 'liveTarget', 'canisterSweep', 'firstCut'], step: 1, coins: 0, bond: 25000, parts: ['cutter', 'patch'] })));
  const errors = await openGame(page);
  await takeNextJob(page);
  await page.waitForFunction(() => window.game.stage && window.game.school?.attempt?.live, null, { timeout: 90_000 });
  // the figures come in as they are fetched: the set, Rask and Hedda
  await page.waitForFunction(() => window.game.stage.root.children.filter((child: { name: string }) => !child.name.startsWith('held:')).length === 3, null, { timeout: 90_000 });
  await expect(page.locator('#hud')).toHaveClass(/in-person/);
  await expect(page.locator('#school-panel')).toBeVisible();
  await expect(page.locator('#crosshair')).toBeHidden();
  expect(await page.evaluate(() => window.game.caller)).toBeNull();
  // the camera stands at the clone's eyes in the cab, not behind the ship
  const apart = await page.evaluate(() => window.game.camera.position.distanceTo(window.game.me.flight.position));
  expect(apart).toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});

test('the star map names the wallet, the Bond and the rank, takes the next job up where it was left, and flies a job done again from its start, keeping the story where it stands', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('solartournament.campaign', JSON.stringify({ done: ['coldBoot', 'lamplighter'], step: 1, coins: 90, bond: 24940, ratings: 10, parts: ['patch'], medals: [] })));
  const errors = await openGame(page);
  await page.click('#campaign');
  await expect(page.locator('#board')).toBeVisible();
  await expect(page.locator('#board-wallet')).toContainText('90 ☉');
  // the rank stands under the wallet, opened by it
  await page.click('#board-wallet');
  await expect(page.locator('#board-rank')).toBeVisible();
  await expect(page.locator('#board-rank')).toContainText('Unrated');
  await expect(page.locator('#board-next')).toContainText('Live Target');
  await expect(page.locator('#board-go')).toContainText('Taken up where you left it.');
  // only the Boneyard has a name yet, and it is where the story goes on
  await expect(page.locator('#board-places button')).toHaveCount(1);
  await expect(page.locator('#board-places button.next')).toContainText('The Boneyard');
  // the ship behind its own button
  await expect(page.locator('#board-ship')).toBeHidden();
  await page.click('#board-ship-button');
  await expect(page.locator('#board-ship')).toBeVisible();
  await expect(page.locator('#board-ship')).toContainText('the thrusters welded up');
  await expect(page.locator('#board-ship')).toContainText('All her modules are missing');
  // Escape folds the wallet's account first, then the card goes back to the story, then to the menu
  await page.keyboard.press('Escape');
  await expect(page.locator('#board-account')).toBeHidden();
  await expect(page.locator('#board-ship')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#board-ship')).toBeHidden();
  await expect(page.locator('#board-next')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#board')).toBeHidden();
  await page.click('#campaign');
  // the jobs done folded at their place: one that paid still has its medal to win, flown clean; one that paid nothing has none
  await expect(offered(page, 'Lamplighter')).toBeHidden();
  await page.locator('#board-offers summary', { hasText: 'Fly a job again (2)' }).click();
  await expect(offered(page, 'Lamplighter')).toContainText('you still get its medal');
  await expect(offered(page, 'Cold Boot')).toContainText('There is no money for flying it a second time.');
  // Lamplighter flown again: from its start, its words only shown (Rask's brief), the story's drill reached kept as it was
  await offered(page, 'Lamplighter').locator('button').click();
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.me?.alive, null, { timeout: 90_000 });
  await expect(page.locator('#school-step')).toContainText('Lamplighter 1/4');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!));
  expect(kept.step).toBe(1);
  expect(kept.done).toEqual(['coldBoot', 'lamplighter']);
  expect(errors).toEqual([]);
});

test('the star map from the keys: left and right go from place to place, Enter goes on with the story wherever the card stands, and an offer reached with the arrows is taken by Enter', async ({ page }) => {
  const errors = await boardAfterPilotEpisode(page, 0);
  // the place itself, or the planet it has melted into at this zoom
  const next = (await page.locator('#board-places button.next').getAttribute('data-holds'))!;
  const pressed = page.locator('#board-places button[aria-pressed="true"]');
  await expect(page.locator('#board-go')).toBeFocused();
  await expect(pressed).toHaveAttribute('data-holds', next);
  // sunward to the next place known: the card shows it, and the way on names where it goes
  await page.keyboard.press('ArrowLeft');
  await expect(pressed).not.toHaveAttribute('data-holds', next);
  await expect(pressed).toBeFocused();
  await expect(page.locator('#board-next')).toBeHidden();
  await expect(page.locator('#board-go')).toBeVisible();
  // down into the card's offers, a side trip taken by Enter
  await lookAt(page, 'mercury');
  const trip = offered(page, 'Terminator Run').locator('button');
  for (let k = 0; k < 12 && !(await trip.evaluate((button) => button === document.activeElement)); k++) await page.keyboard.press('ArrowDown');
  await expect(trip).toBeFocused();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.venue?.id === 'mercury', null, { timeout: 90_000 });
  expect(errors).toEqual([]);
});

test('the Host’s own cabin: everything there is touched, the eyes go close to the photographs one by one, and the way back is the star map', async ({ page }) => {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify({ ...kept, done: [...kept.done, 'rheasilvia', 'occator'], opened: ['rheasilvia'], needs: { found: ['kesh'], met: ['kesh'] } })), CHAPTER_ONE_DONE);
  const errors = await openGame(page);
  await page.click('#campaign');
  await expect(page.locator('#board-cabin-line')).toContainText('1 of 15 photographs');
  await page.click('#board-cabin-button');
  await expect(page.locator('#parlor-answers button')).toHaveCount(2, { timeout: 180_000 });
  // at the door every thing is named; the bed and the desk are before him
  await page.locator('.parlor-mark', { hasText: 'Photographs' }).click();
  await expect(page.locator('#cabin-look')).toContainText('1 of 15');
  await expect(page.locator('.cabin-spot:visible')).toHaveCount(15, { timeout: 60_000 });
  await page.locator('.cabin-spot').first().click();
  await expect(page.locator('#cabin-look b')).toHaveText('Room to Dance');
  await page.keyboard.press('Digit1');
  await expect(page.locator('#cabin-look b')).toHaveText('Still missing');
  await page.keyboard.press('Digit2');
  await page.keyboard.press('Digit3');
  await expect(page.locator('#cabin-look')).toBeHidden();
  await page.keyboard.press('Digit2');
  await expect(page.locator('#board')).toBeVisible({ timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('a free flight at a place reached: a black box flown onto is taken and kept, its last words on screen, and the pause menu goes back to the star map, which counts it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('solartournament.campaign', JSON.stringify({ done: ['coldBoot'], step: 0, coins: 0, bond: 25000, parts: ['patch'] })));
  const errors = await openGame(page);
  await page.click('#campaign');
  // only the Boneyard is reached, and Patience's galley not yet
  await expect(page.locator('#board-places button')).toHaveCount(1);
  const free = offered(page, 'Free flight');
  await expect(free).toContainText('Black boxes 0/3 · chip not found');
  await page.click('#board-ship-button');
  await expect(page.locator('#board-galley .board-offer')).toHaveCount(0);
  await expect(page.locator('#board-finds')).toContainText('Black boxes 0/75 · data chips 0/25');
  // the ship on its pad has the screen to itself: Escape brings the map back
  await page.keyboard.press('Escape');
  await lookAt(page, 'boneyard');
  await free.locator('button').click();
  await page.waitForFunction(() => window.game.state === 'playing' && window.game.me?.alive && window.game.school?.attempt?.live && window.game.hunt.here.length === 4, null, { timeout: 90_000 });
  // the clone set onto the first black box: taken
  await page.evaluate(async () => {
    const game = window.game;
    const start = game.time;
    while (!JSON.parse(localStorage.getItem('solartournament.campaign')!).tags?.length && game.time - start < 10) {
      game.me.flight.position.copy(game.hunt.here[0].position);
      game.me.flight.velocity.set(0, 0, 0);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!));
  expect(kept.tags).toEqual(['boneyard:0']);
  // a free flight keeps the story where it stands
  expect(kept.step).toBe(0);
  await expect(page.locator('#transmission')).toContainText('Vela Okonkwo-Brandt');
  await expect(page.locator('#transmission')).toContainText('the last one too');
  await expect.poll(() => page.evaluate(() => window.game.hunt.group.children[0].visible)).toBe(false);
  // nothing ends it by itself: the pause menu leaves it for the star map
  await page.keyboard.press('Escape');
  await page.click('#quit');
  await expect(page.locator('#board')).toBeVisible();
  await expect(free).toContainText('Black boxes 1/3 · chip not found');
  await expect(page.locator('#board-finds')).toContainText('Black boxes 1/75');
  expect(errors).toEqual([]);
});

/** The game opened, the story done up to Pilot Episode with the drill reached in the next job at `step`, the star map open; the page's errors. */
async function boardAfterPilotEpisode(page: Page, step: number): Promise<string[]> {
  const errors = await openGame(page);
  await page.evaluate(
    async ([path, step]) => {
      const { MISSIONS } = (await import(path)) as typeof import('../src/campaign/missions');
      const story = MISSIONS.filter((mission) => !mission.side).map((mission) => mission.id);
      localStorage.setItem('solartournament.campaign', JSON.stringify({ done: story.slice(0, story.indexOf('pilotEpisode') + 1), step, coins: 0, bond: 20000, ratings: 600, parts: [] }));
    },
    ['/src/campaign/missions.ts', step] as const,
  );
  await page.reload();
  await page.waitForFunction(() => window.game?.composer, null, { timeout: 60_000 });
  await page.click('#campaign');
  return errors;
}

test('the star map offers a side trip once Act II has begun, flies it at its place from its start, and keeps the story where it stands', async ({ page }) => {
  // the story done up to Pilot Episode, the drill reached in the next job kept at 2
  const errors = await boardAfterPilotEpisode(page, 2);
  // the courier runs at the places reached so far, each at its own, and Mercury with a sign that something waits
  for (const place of ['rheasilvia', 'occator', 'phobos', 'callisto']) {
    await lookAt(page, place);
    await expect(offered(page, 'Courier Run')).toHaveCount(1);
  }
  await lookAt(page, 'mercury');
  await expect(page.locator('#board-places [data-place="mercury"] .map-sign')).toBeVisible();
  await expect(page.locator('#board-here-name')).toHaveText('Caloris');
  await offered(page, 'Terminator Run').locator('button').click();
  // its run flown from the start, its briefing said in flight
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.me?.alive && window.game.venue?.id === 'mercury', null, { timeout: 90_000 });
  await expect(page.locator('#school-step')).toContainText('Terminator Run 1/2');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!));
  expect(kept.step).toBe(2);
  expect(kept.done).not.toContain('terminatorRun');
  expect(errors).toEqual([]);
});

test('a courier run on the star map: six beacons laid at its place from its start, the clock starting at the first', async ({ page }) => {
  const errors = await boardAfterPilotEpisode(page, 0);
  await lookAt(page, 'callisto');
  await expect(offered(page, 'Courier Run')).toContainText('Gold time');
  await offered(page, 'Courier Run').locator('button').click();
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.venue?.id === 'callisto', null, { timeout: 90_000 });
  expect(await page.evaluate(() => window.game.school.attempt.points.length)).toBe(6);
  expect(errors).toEqual([]);
});

test('an ambush on the star map: the bandits round the client’s lane at its place (at Valhalla one), all of them down wins', async ({ page }) => {
  const errors = await boardAfterPilotEpisode(page, 0);
  await lookAt(page, 'callisto');
  await offered(page, 'Ambush').locator('button').click();
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.venue?.id === 'callisto' && window.game.jumpers?.bots.length === 1, null, { timeout: 90_000 });
  await page.evaluate(() => {
    for (const bot of window.game.jumpers.bots) bot.ship.alive = false;
  });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('ambush:callisto')), { timeout: 60_000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('a mining run on the star map: rock broken sheds its ore, and the ore flown in wins it', async ({ page }) => {
  const errors = await boardAfterPilotEpisode(page, 0);
  await lookAt(page, 'rheasilvia');
  await offered(page, 'Mining Run').locator('button').click();
  await page.waitForFunction(() => window.game.school?.attempt?.live && window.game.venue?.id === 'rheasilvia', null, { timeout: 90_000 });
  // two rocks broken just ahead of the hull, and every glint of their ore flown through in turn
  await page.evaluate(async () => {
    const game = window.game;
    for (let k = 0; k < 2; k++) {
      game.brokenAt.copy(game.me.flight.position).add(game.me.flight.position.clone().set(0, 0, -3000));
      game.rocksBroken++;
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    // the hull set on each glint in turn, a frame each, until none is left
    for (let frame = 0; frame < 1800 && game.school?.attempt?.points.length; frame++) {
      game.me.flight.position.copy(game.school.attempt.points[0]);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('mining:rheasilvia')), { timeout: 60_000 }).toBe(true);
  expect(errors).toEqual([]);
});

/** The running mission at its drill `step`, without an error on the page. */
async function movesOn(page: Page, step: number, errors: string[]) {
  await expect.poll(() => page.evaluate(() => window.game.school?.stepIndex), { timeout: 90_000 }).toBe(step);
  expect(errors).toEqual([]);
}

/** Whatever somebody says answered with the first answer offered, until `reached` holds (`timeout` ms at most). */
async function answeredUntil(page: Page, reached: () => Promise<boolean>, timeout: number) {
  await expect
    .poll(
      async () => {
        if (await page.locator('#parlor-answers button').first().isVisible()) await page.keyboard.press('Digit1');
        return reached();
      },
      { timeout },
    )
    .toBe(true);
}

/** What somebody says at a job's end answered, until the job `id` is done. */
const answeredUntilDone = (page: Page, id: string) => answeredUntil(page, () => page.evaluate((id) => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes(id), id), 120_000);

/** What somebody says before a flight answered, until the mission flies its drill `step` at `venue`. */
const answeredUntilFlown = (page: Page, venue: string, step: number) =>
  answeredUntil(page, () => page.evaluate(([venue, step]) => !!(window.game.venue?.id === venue && window.game.school?.stepIndex === step && window.game.school.attempt?.live), [venue, step] as const), 180_000);

/** The campaign as `kept` says, the scenes its chapters begin with seen unless it says which (`opened`), the game opened and the next job taken; the page's errors. */
async function takeJobFrom(page: Page, kept: object): Promise<string[]> {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify(kept)), { opened: [...HUNT_PLACES], ...kept });
  const errors = await openGame(page);
  await takeNextJob(page);
  return errors;
}

/** The clone held still at an echo (the export `echo` of the missions), or at the drill's first point as it moves (`first`), while the mission is at drill `step`, until it moves on (`seconds` at most). */
async function holdAtEcho(page: Page, echo: 'ECHO_TWO' | 'ECHO_THREE' | 'ECHO_FOUR' | 'ECHO_SEVEN' | 'ECHO_EIGHT' | 'ECHO_NINE' | 'first', step: number, seconds = 20) {
  await page.evaluate(
    async ([path, echo, step, seconds]) => {
      const game = window.game;
      const at = echo === 'first' ? null : ((await import(path)) as typeof import('../src/campaign/missions'))[echo];
      const start = game.time;
      while (game.school?.stepIndex === step && game.time - start < seconds) {
        game.me.flight.position.copy(at ?? game.school.attempt.points[0]);
        game.me.flight.velocity.set(0, 0, 0);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    },
    ['/src/campaign/missions.ts', echo, step, seconds] as const,
  );
}

/** A place's flight in to its first job (see arrive in campaign/missions): the clone held at its buoy until its words are said and the job begins. */
async function flyIn(page: Page, venue: string) {
  await page.waitForFunction((venue) => window.game.venue?.id === venue && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.me?.alive, venue, { timeout: 180_000 });
  await holdAtEcho(page, 'first', 0, 90);
}

/** A race of the campaign at `venue`, its drill `step` running: five rivals lined up, Perihelion among them, at eight rings. */
async function linedUp(page: Page, venue: string, step: number) {
  await page.waitForFunction(([venue, step]) => window.game.venue?.id === venue && window.game.school?.stepIndex === step && window.game.school.attempt?.live && window.game.racers?.bots.length === 5, [venue, step] as const, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.racers.bots.map((bot: { ship: { name: string } }) => bot.ship.name))).toContain('Perihelion');
  expect(await page.evaluate(() => window.game.school.attempt.points.length)).toBe(8);
}

/** Chapter 2 flown: every mission of it done, the thrusters rebuilt, three thousand coins in the wallet. */
const CHAPTER_TWO_DONE = { ...CHAPTER_ONE_DONE, done: [...CHAPTER_ONE_DONE.done, 'rheasilvia', 'claimSurvey', 'cutAndHaul', 'sawBrothers', 'peakRun', 'practiceLog'], coins: 3000, ratings: 300, parts: [...CHAPTER_ONE_DONE.parts, 'thrusters'] };

test('chapter 3 opens at Occator: the clone held before the market’s mouth is docked, and the Ore Barge after it begins with the military laser fitted, paid from the wallet and the rest on the debt, with targeting', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, CHAPTER_TWO_DONE);
  await page.waitForFunction(() => window.game.venue?.id === 'occator' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.me?.alive, null, { timeout: 120_000 });
  // the clone set at rest at the market's dock, the drill's waypoint
  await page.evaluate(async (path) => {
    const game = window.game;
    const { MARKET_DOCK } = (await import(path)) as typeof import('../src/world/ceres');
    const start = game.time;
    while (game.school?.stepIndex === 0 && game.time - start < 20) {
      game.me.flight.position.copy(MARKET_DOCK);
      game.me.flight.velocity.set(0, 0, 0);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }, '/src/world/ceres.ts');
  await expect.poll(() => page.evaluate(() => window.game.school?.stepIndex), { timeout: 90_000 }).toBe(1);
  // the mission runs on into the Ore Barge, the laser fitted as it begins: three thousand from the wallet, three thousand on the debt
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).parts.includes('laser')), { timeout: 120_000 }).toBe(true);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!));
  expect(kept.parts).toContain('laser');
  expect(kept.modules).toContain('targeting');
  expect([kept.coins, kept.bond]).toEqual([0, 28000]);
  expect(errors).toEqual([]);
});

/** The game opened on this campaign, the Gullet entered from the star map's card of Occator, its plate up once Kesh has greeted the clone; the page's errors. */
async function enterGullet(page: Page, kept: object): Promise<string[]> {
  await page.addInitScript((kept) => localStorage.setItem('solartournament.campaign', JSON.stringify(kept)), kept);
  const errors = await openGame(page);
  await page.click('#campaign');
  await lookAt(page, 'occator');
  await offered(page, 'The Gullet').locator('button').click();
  await page.waitForFunction(() => window.game.stage && !document.getElementById('gullet')!.hidden, null, { timeout: 180_000 });
  return errors;
}

test('the Gullet: on the star map once Occator is reached, Kesh behind her counter in person, the bar’s plate, and Leave back to the map', async ({ page }) => {
  test.setTimeout(300_000);
  const kept = { ...CHAPTER_TWO_DONE, done: [...CHAPTER_TWO_DONE.done, 'occator'] };
  const errors = await enterGullet(page, kept);
  // the set, the silent drinkers and Kesh
  await page.waitForFunction(() => window.game.stage.root.children.filter((child: { name: string }) => !child.name.startsWith('held:')).length === 3, null, { timeout: 90_000 });
  await page.waitForFunction(() => window.game.stage.root.getObjectByName('crowd-figures')?.userData.members === 7, null, { timeout: 60_000 });
  expect(await page.evaluate(() => window.game.venue?.id)).toBe('occator');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).gullet)).toBe(true);
  // the Host answers Kesh, by a click and by a key: her reply is written, what was said is kept
  await expect(page.locator('#parlor-answers button')).toHaveCount(3);
  await page.locator('#parlor-answers button', { hasText: 'A drink, then' }).click();
  await expect(page.locator('#parlor-said')).toContainText('Manners');
  await page.keyboard.press('Digit1');
  await expect(page.locator('#parlor-said')).toContainText('My husband dug this cave');
  // a bottle pushed off the counter falls and comes to lie on the floor, and the clone is back at its place
  await page.locator('#parlor-bottle').click();
  await expect(page.locator('#parlor-said')).toContainText('watch it land');
  await expect(page.locator('#parlor-bottle')).toBeHidden();
  await expect(page.locator('#parlor-bottle')).toBeVisible({ timeout: 90_000 });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).bar)).toEqual({ said: ['drink', 'cave'], knocked: 1, took: -1 });
  await page.click('#gullet-leave');
  // Kesh sees the clone off, and the star map is back, the Gullet on it still, never done
  await page.waitForFunction(() => !window.game.stage && !document.getElementById('board')!.hidden, null, { timeout: 60_000 });
  await lookAt(page, 'occator');
  await expect(offered(page, 'The Gullet')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('gullet'))).toBe(false);
  expect(errors).toEqual([]);
});

test('Kesh’s offers: a rumor opens Occator’s smuggling run, a bet goes into her book, and a night in the Pit pays its waves when the clone goes down', async ({ page }) => {
  test.setTimeout(400_000);
  // Occator reached, its courier run done (a gold time to bet on), coins in the wallet, a regular
  const kept = { ...CHAPTER_TWO_DONE, done: [...CHAPTER_TWO_DONE.done, 'occator', 'courier:occator'], coins: 2000, gullet: true };
  const errors = await enterGullet(page, kept);
  // a rumor for a drink: her word on the plate, Occator's smuggling run open before the Rockborn know the Host
  await page.locator('#gullet-offers button', { hasText: 'A rumor for a drink' }).click();
  await expect(page.locator('#gullet-offers')).toContainText('cargo nobody counts');
  // a bet of 250 on the courier run
  await expect(page.locator('#gullet-bet-job option')).toHaveCount(1);
  await page.locator('.gullet-stakes button', { hasText: '250' }).click();
  await expect(page.locator('#gullet-offers button', { hasText: 'Fly your bet' })).toHaveCount(1);
  let campaign = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!));
  expect(campaign.bet).toEqual({ mission: 'courier:occator', stake: 250 });
  expect(campaign.coins).toBe(2000 - 60 - 250);
  expect(campaign.rumors).toBe(1);
  // down to the Pit: the first wave's fighter put down, the second wave comes, then the clone
  await page.locator('#gullet-offers button', { hasText: 'Down to the Pit' }).click();
  await page.waitForFunction(() => window.game.mission?.pit && window.game.school?.attempt?.live && window.game.jumpers?.bots.length === 1 && window.game.me?.alive, null, { timeout: 120_000 });
  await page.evaluate(() => {
    for (const bot of window.game.jumpers.bots) bot.ship.alive = false;
  });
  await page.waitForFunction(() => window.game.jumpers?.bots.length === 2 && window.game.jumpers.bots.every((bot: { ship: { alive: boolean } }) => bot.ship.alive), null, { timeout: 90_000 });
  await page.evaluate(() => {
    // as the game kills a clone: its hull gone, and its death counted (the scar; the Pit's one clone a night costs no print)
    const game = window.game;
    game.me.protectedUntil = 0;
    game.me.structural(Infinity, game.time);
    game.shipDestroyed(game.me, null, 'rock', 'rock');
  });
  // the night over: the star map again, a wave paid in cash and no print, the record kept; the Pit is no job, so the bet stays in the book
  await page.waitForFunction(() => !document.getElementById('board')!.hidden, null, { timeout: 60_000 });
  await lookAt(page, 'occator');
  await expect(offered(page, 'Smuggling Run')).toHaveCount(1);
  campaign = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!));
  expect(campaign.pit).toBe(1);
  expect(campaign.coins).toBe(2000 - 60 - 250 + PIT_PURSE);
  expect(campaign.bet).toEqual({ mission: 'courier:occator', stake: 250 });
  expect(errors).toEqual([]);
});

test('Ore Barge sets the barge out on its lane, sends the scrappers at its hull, and the second wave once the first is down', async ({ page }) => {
  const kept = { ...CHAPTER_TWO_DONE, done: [...CHAPTER_TWO_DONE.done, 'occator', 'surplus'], coins: 0, parts: [...CHAPTER_TWO_DONE.parts, 'laser'], modules: ['targeting'] };
  const errors = await takeJobFrom(page, kept);
  await page.waitForFunction(() => window.game.venue?.id === 'occator' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.me?.alive, null, { timeout: 120_000 });
  // the first wave comes and its beams wear the barge's hull
  await page.evaluate(() => (window.game.timeScale = 4));
  await page.waitForFunction(() => window.game.school.attempt?.count === 1 && window.game.jumpers?.hits > 0, null, { timeout: 60_000 });
  // the first wave shot down: the second comes
  await page.evaluate(() => {
    for (const bot of window.game.jumpers.bots) bot.ship.alive = false;
  });
  await page.waitForFunction(() => window.game.school.attempt?.count === 2 && window.game.jumpers?.bots.every((b: { ship: { alive: boolean } }) => b.ship.alive), null, { timeout: 90_000 });
  await page.evaluate(() => (window.game.timeScale = 1));
  expect(errors).toEqual([]);
});

test('Repo Men: the tug’s harpoon reels the hull in, and beams on its winch break it free', async ({ page }) => {
  const kept = { ...CHAPTER_TWO_DONE, done: [...CHAPTER_TWO_DONE.done, 'occator', 'surplus', 'oreBarge'], coins: 1200, parts: [...CHAPTER_TWO_DONE.parts, 'laser'], modules: ['targeting'] };
  const errors = await takeJobFrom(page, kept);
  await page.waitForFunction(() => window.game.venue?.id === 'occator' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.me?.alive, null, { timeout: 180_000 });
  // the harpoon bites and the cable shortens
  await page.waitForFunction(() => window.game.school.attempt?.reach > 0, null, { timeout: 90_000 });
  const first = await page.evaluate(() => window.game.school.attempt.reach);
  await expect.poll(() => page.evaluate(() => window.game.school.attempt?.reach ?? 0), { timeout: 90_000 }).toBeLessThan(first - 200);
  // beams that end on the winch count, and enough of them break the hull free
  await page.evaluate(async () => {
    const game = window.game;
    const winch = game.school.markers.winchAt(game.me.flight.position.clone());
    for (let k = 0; k < 20 && game.school?.stepIndex === 0; k++) {
      game.school.struck(winch);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  await movesOn(page, 1, errors);
});

test('Wall Run: the barge follows the hull low over the Solar Wall’s top edge, under the searchlights, and through', async ({ page }) => {
  test.setTimeout(300_000);
  const kept = { ...CHAPTER_TWO_DONE, done: [...CHAPTER_TWO_DONE.done, 'occator', 'surplus', 'oreBarge', 'repoMen'], coins: 2700, parts: [...CHAPTER_TWO_DONE.parts, 'laser'], modules: ['targeting'] };
  const errors = await takeJobFrom(page, kept);
  await page.waitForFunction(() => window.game.venue?.id === 'wall' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.me?.alive, null, { timeout: 120_000 });
  // the hull flown up to 50 m over the edge, across it, and on; time runs three times as fast
  await page.evaluate(() => {
    const game = window.game;
    game.timeScale = 3;
    const flight = game.me.flight;
    const way = [[-40000, 0, 2000], [-6000, 5000, 2000], [6000, 5000, 2000], [60000, 3000, 2000]];
    let k = 0;
    // how often the searchlights saw the barge during the run (read while it lasts: the next drill has a count of its own)
    (window as unknown as { wallSeen: number }).wallSeen = 0;
    // an attempt seen twice starts over from the place's start (the lights sweep on their own clock): the way flown again
    let attempt = game.school.attempt;
    const steer = () => {
      if (game.school?.stepIndex !== 0) return;
      if (game.school.attempt !== attempt) {
        attempt = game.school.attempt;
        k = 0;
      }
      (window as unknown as { wallSeen: number }).wallSeen = game.school.attempt?.count ?? 0;
      const [x, y, z] = way[k];
      const d = flight.position.clone().set(x, y, z).sub(flight.position);
      if (d.length() < 600 && k < way.length - 1) k++;
      flight.velocity.copy(d.normalize().multiplyScalar(600));
      requestAnimationFrame(steer);
    };
    steer();
  });
  await page.waitForFunction(() => window.game.school?.stepIndex === 1, null, { timeout: 240_000 });
  // through, seen at most once (twice fails the run)
  expect(await page.evaluate(() => (window as unknown as { wallSeen: number }).wallSeen)).toBeLessThan(2);
  await page.evaluate(() => (window.game.timeScale = 1));
  expect(errors).toEqual([]);
});

test('Scout Two grinds the grey off: the old livery shows on the hull once the second echo is heard', async ({ page }) => {
  test.setTimeout(300_000);
  const kept = { ...CHAPTER_TWO_DONE, done: [...CHAPTER_TWO_DONE.done, 'occator', 'surplus', 'oreBarge', 'repoMen', 'wallRun'], coins: 3700, parts: [...CHAPTER_TWO_DONE.parts, 'laser'], modules: ['targeting'] };
  const errors = await takeJobFrom(page, kept);
  await page.waitForFunction(() => window.game.venue?.id === 'occator' && window.game.school?.stepIndex === 3 && window.game.school.attempt?.live && window.game.me?.alive, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.me.model.getObjectByName('livery')?.visible)).toBe(false);
  // the clone held before the wall's second step: the echo, and the livery on the hull from then on
  await holdAtEcho(page, 'ECHO_TWO', 3);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).parts.includes('stripped')), { timeout: 120_000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('chapter 4 opens on Phobos: flown in to the start over Hedda’s words, the new bell fitted, the Stickney Grand lines up five rivals, Perihelion among them, at eight rings down into the crater', async ({ page }) => {
  test.setTimeout(300_000);
  const kept = { ...CHAPTER_TWO_DONE, done: [...CHAPTER_TWO_DONE.done, 'occator', 'oreBarge', 'repoMen', 'wallRun', 'scoutTwo'], coins: 2100, parts: [...CHAPTER_TWO_DONE.parts, 'laser', 'stripped'], modules: ['targeting'] };
  const errors = await takeJobFrom(page, kept);
  await flyIn(page, 'phobos');
  await linedUp(page, 'phobos', 1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).parts)).toContain('drive');
  expect(errors).toEqual([]);
});

test('Debt Day: two collectors shot down one after the other, the Navy hails, and the benefactor holds the debt from then on', async ({ page }) => {
  test.setTimeout(300_000);
  const kept = { ...CHAPTER_TWO_DONE, done: [...CHAPTER_TWO_DONE.done, 'occator', 'surplus', 'oreBarge', 'repoMen', 'wallRun', 'scoutTwo', 'overhaul', 'stickneyGrand'], coins: 3100, parts: [...CHAPTER_TWO_DONE.parts, 'laser', 'stripped', 'drive'], modules: ['targeting', 'racingLine'] };
  const errors = await takeJobFrom(page, kept);
  await page.waitForFunction(() => window.game.venue?.id === 'phobos' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 180_000 });
  await downInTurns(page, 1);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).held), { timeout: 180_000 }).toBe(true);
  expect(errors).toEqual([]);
});

/** Chapter 4 flown, and of chapter 5 the missions `done` (each after the one before): the debt held, the hull armored, Nicole's radar in once Pilot Episode is done. */
const chapterFive = (...done: string[]) => ({
  ...CHAPTER_TWO_DONE,
  done: [...CHAPTER_TWO_DONE.done, 'occator', 'surplus', 'oreBarge', 'repoMen', 'wallRun', 'scoutTwo', 'overhaul', 'stickneyGrand', 'debtDay', 'grooveShoot', 'armorPanels', ...done],
  coins: 9000,
  parts: [...CHAPTER_TWO_DONE.parts, 'laser', 'stripped', 'drive', 'panels'],
  modules: done.length ? ['targeting', 'racingLine', 'radar'] : ['targeting', 'racingLine'],
  held: true,
});

test('Pilot Episode: over Valhalla on Callisto, on air, a moment pays double its style, Red Ledger alone, shot down, ends the bounty, and Nicole has her radar', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, chapterFive());
  await flyIn(page, 'callisto');
  await page.waitForFunction(() => window.game.venue?.id === 'callisto' && window.game.school?.stepIndex === 1 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.jumpers.bots[0].ship.name)).toBe('Red Ledger');
  // on air, a double kill pays its style twice over: five steps of rank, five ratings each, doubled
  const before: number = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).ratings);
  await page.evaluate(() => window.game.moment('double'));
  expect(await page.evaluate(() => window.game.missionStyle)).toBe(50);
  await page.evaluate(() => (window.game.jumpers.bots[0].ship.alive = false));
  await answeredUntilDone(page, 'pilotEpisode');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).ratings) - before).toBe(300 + 50);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).modules)).toContain('radar');
  expect(errors).toEqual([]);
});

test('Ice Run: the Loose harpoon the ice tugs, one each, sparing the Magpie’s drive, and a tug whose raider is shot down is free again', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, chapterFive('pilotEpisode'));
  await page.waitForFunction(() => window.game.venue?.id === 'callisto' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  // the Loose come and harpoon a tug
  await page.waitForFunction(() => window.game.school.markers.hookedBy.some((ship: unknown) => ship), null, { timeout: 120_000 });
  // and they spare the Magpie's drive: a raider holds his fire on it, never on its armor
  expect(await page.evaluate(() => window.game.sparesDrives(window.game.jumpers.bots[0].ship))).toBe(true);
  const holders = await page.evaluate(() => window.game.school.markers.hookedBy.filter((ship: unknown) => ship).map((ship: { name: string }) => ship.name));
  expect(new Set(holders).size).toBe(holders.length);
  // the raider holding the first tug held shot down: its cable lets go (another of the Loose may harpoon the tug again)
  const [index, name] = await page.evaluate(() => {
    const hooked: ({ alive: boolean; name: string } | null)[] = window.game.school.markers.hookedBy;
    const i = hooked.findIndex((ship) => ship);
    hooked[i]!.alive = false;
    return [i, hooked[i]!.name] as const;
  });
  await expect.poll(() => page.evaluate((i) => window.game.school.markers.hookedBy[i]?.name ?? null, index), { timeout: 90_000 }).not.toBe(name);
  expect(errors).toEqual([]);
});

test('Valhalla Sprint: six coils in a straight line over Valhalla, the clock starting at the first', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, chapterFive('pilotEpisode', 'iceRun'));
  await page.waitForFunction(() => window.game.venue?.id === 'callisto' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.school.attempt.points.length)).toBe(6);
  expect(await page.evaluate(() => Number.isNaN(window.game.school.attempt.clockFrom))).toBe(true);
  expect(errors).toEqual([]);
});

test('Callisto Echo: the hull held still over the listening post’s dish hears the third echo', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, chapterFive('pilotEpisode', 'iceRun', 'valhallaSprint'));
  await page.waitForFunction(() => window.game.venue?.id === 'callisto' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  await holdAtEcho(page, 'ECHO_THREE', 0);
  expect(await page.evaluate(() => window.game.school?.stepIndex ?? 0)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Under the Lineae: down in Europa’s Crack, the hull held over the science station’s dish hears the fourth echo', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, chapterFive('pilotEpisode', 'iceRun', 'valhallaSprint', 'callistoEcho', 'radiators', 'dose'));
  await page.waitForFunction(() => window.game.venue?.id === 'europa' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  await holdAtEcho(page, 'ECHO_FOUR', 0);
  expect(await page.evaluate(() => window.game.school?.stepIndex ?? 0)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('chapter 6 opens on Europa: Dose sets the tanker on its lane, and the belt doses the clone over the ice, never down in the Crack', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, chapterFive('pilotEpisode', 'iceRun', 'valhallaSprint', 'callistoEcho'));
  await flyIn(page, 'europa');
  await page.waitForFunction(() => window.game.venue?.id === 'europa' && window.game.school?.stepIndex === 1 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.school.markers.hookedBy.length)).toBe(1);
  // the clone held at (x, y, z) for two seconds: the dose it takes meanwhile
  const taken = (x: number, y: number, z: number) =>
    page.evaluate(
      async ([x, y, z]) => {
        const game = window.game;
        const start = game.time;
        const before: number = game.school.attempt.taken;
        while (game.time - start < 2) {
          game.me.flight.position.set(x, y, z);
          game.me.flight.velocity.set(0, 0, 0);
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        return game.school.attempt.taken - before;
      },
      [x, y, z] as const,
    );
  // 500 m over the ice the belt doses the clone; in the Crack, 500 m down, nothing
  expect(await taken(30000, 8000, 30000)).toBeGreaterThan(0);
  const middle = await page.evaluate(async (path) => ((await import(path)) as typeof import('../src/world/europa')).crackMiddle(30000), '/src/world/europa.ts');
  expect(await taken(middle, -12000, 30000)).toBe(0);
  expect(errors).toEqual([]);
});

for (const [outcome, ratings] of [['shot down', 250], ['let go', 100]] as const) {
  test(`The Quiet Man ${outcome}: he never finishes the clone, turns away, and pays ${ratings} ratings`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await takeJobFrom(page, chapterFive('pilotEpisode', 'iceRun', 'valhallaSprint', 'callistoEcho', 'radiators', 'dose', 'underTheLineae'));
    await page.waitForFunction(() => window.game.venue?.id === 'europa' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 180_000 });
    const before: number = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).ratings);
    // he fires only into a drive: the hull 300 m before his nose, its armor towards him and then its drive
    const onDrive = await page.evaluate(() => {
      const game = window.game;
      const him = game.jumpers.bots[0].ship;
      const flight = game.me.flight;
      const ahead = him.flight.forward(flight.position.clone());
      flight.position.copy(him.flight.position).addScaledVector(ahead, 6000);
      const turn = (toward: { x: number; y: number; z: number }) => flight.orientation.premultiply(flight.orientation.clone().setFromUnitVectors(flight.forward(ahead.clone()), toward as never));
      turn(ahead.clone().negate());
      const armor = game.onDrive(him);
      turn(ahead.clone());
      return [game.sparesClones(him), armor, game.onDrive(him)];
    });
    expect(onDrive).toEqual([true, false, true]);
    // the clone worn down to where he spares it: he turns away
    await page.evaluate(() => (window.game.me.hull = 20));
    await page.waitForFunction(() => window.game.school.attempt.count === 1, null, { timeout: 90_000 });
    expect(await page.evaluate(() => window.game.me.alive)).toBe(true);
    if (outcome === 'shot down') await page.evaluate(() => (window.game.jumpers.bots[0].ship.alive = false));
    else
      await page.evaluate(() => {
        const ship = window.game.jumpers.bots[0].ship;
        ship.flight.position.set(-50000, 6000, 30000);
      });
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('quietMan')), { timeout: 60_000 }).toBe(true);
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!));
    expect(kept.ratings - before).toBe(ratings);
    expect(kept.choices.includes('quietManSpared')).toBe(outcome === 'let go');
    expect(errors).toEqual([]);
  });
}

test('chapter 7 opens on Io: the Flux Tube Race lines up five rivals, Perihelion among them, at eight pairs of the miners’ beacon buoys past the flux tube', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, chapterFive('pilotEpisode', 'iceRun', 'valhallaSprint', 'callistoEcho', 'radiators', 'dose', 'underTheLineae', 'quietMan', 'plating'));
  await linedUp(page, 'io', 0);
  expect(errors).toEqual([]);
});

test('Blackout: the first torpedo tried (on by itself after its 20 s), then in the flux tube the link cuts, the picture white with LINK LOST and no rot, and a new clone wakes; it cannot fail', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, chapterFive('pilotEpisode', 'iceRun', 'valhallaSprint', 'callistoEcho', 'radiators', 'dose', 'underTheLineae', 'quietMan', 'plating', 'fluxTubeRace', 'tubeFitting', 'mainDrive'));
  await page.waitForFunction(() => window.game.venue?.id === 'io' && window.game.school?.stepIndex === 1 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  // the freighter flown on to where the lane meets the tube
  await page.evaluate(() => (window.game.school.attempt.seconds = 1000));
  await expect(page.locator('#link-lost')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('#link-lost')).toBeHidden({ timeout: 90_000 });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('blackout')), { timeout: 180_000 }).toBe(true);
  expect(errors).toEqual([]);
});

/** Chapters 5 to 7 flown, all of them: the hull as far as Io fits it. */
const CHAPTER_SEVEN = ['pilotEpisode', 'iceRun', 'valhallaSprint', 'callistoEcho', 'radiators', 'dose', 'underTheLineae', 'quietMan', 'plating', 'fluxTubeRace', 'tubeFitting', 'mainDrive', 'blackout'];

test('chapter 8 opens over Ganymede: one of the Loose first, then Hollow Jack with the hook among the ice, Jack shot down ends the bounty; then his harpoon, flown through, is the hook', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = await takeJobFrom(page, chapterFive(...CHAPTER_SEVEN));
  await page.waitForFunction(() => window.game.venue?.id === 'ganymede' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 240_000 });
  // his raider first, without a Games bot's gear
  expect(await page.evaluate(() => window.game.jumpers.bots.map((bot: { ship: { name: string; perks: { hook: boolean } } }) => [bot.ship.name, bot.ship.perks.hook]))).toEqual([['Driftwood', false]]);
  await page.evaluate(() => (window.game.jumpers.bots[0].ship.alive = false));
  // then Jack alone, carrying the hook
  await page.waitForFunction(() => window.game.jumpers?.bots[0]?.ship.name === 'Hollow Jack' && window.game.jumpers.bots[0].ship.alive, null, { timeout: 60_000 });
  expect(await page.evaluate(() => window.game.jumpers.bots.map((bot: { ship: { perks: { hook: boolean } } }) => bot.ship.perks.hook))).toEqual([true]);
  await page.evaluate(() => (window.game.jumpers.bots[0].ship.alive = false));
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('hollowJack')), { timeout: 240_000 }).toBe(true);
  // The Harpoon: the clone held where the piece drifts
  await page.waitForFunction(() => window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.school.attempt.points.length === 1, null, { timeout: 120_000 });
  await holdAtEcho(page, 'first', 0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).parts.includes('hook')), { timeout: 120_000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('Swing Shift faces the hull to a block of ice of the tug yard, three times to hook and swing', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, { ...chapterFive(...CHAPTER_SEVEN, 'hollowJack', 'harpoon'), parts: ['cutter', 'patch', 'thrusters', 'laser', 'stripped', 'drive', 'panels', 'hook'] });
  await page.waitForFunction(() => window.game.venue?.id === 'ganymede' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 240_000 });
  expect(await page.evaluate(() => window.game.school.attempt.points.length)).toBe(1);
  expect(await page.evaluate(() => window.game.me.perks.hook)).toBe(true);
  expect(errors).toEqual([]);
});

test('Swing Shift’s sponsor night: Bellamy Crisp in Patience’s galley in the flesh, Hedda at the table', async ({ page }) => {
  test.setTimeout(300_000);
  // Swing Shift at its climb out of the cockpit (its third drill)
  const errors = await takeJobFrom(page, { ...chapterFive(...CHAPTER_SEVEN, 'hollowJack', 'harpoon'), step: 2, parts: ['cutter', 'patch', 'thrusters', 'laser', 'stripped', 'drive', 'panels', 'hook'] });
  await page.waitForFunction(() => window.game.stage && window.game.school?.attempt?.live, null, { timeout: 120_000 });
  // the set, Hedda and Crisp
  await page.waitForFunction(() => window.game.stage.root.children.filter((child: { name: string }) => !child.name.startsWith('held:')).length === 3, null, { timeout: 90_000 });
  expect(await page.evaluate(() => window.game.venue?.id)).toBe('ganymede');
  expect(errors).toEqual([]);
});

/** Chapter 8 flown too: the hull with its hook and both fins, over Titan. */
const CHAPTER_EIGHT = [...CHAPTER_SEVEN, 'hollowJack', 'harpoon', 'swingShift', 'sponsorNight', 'ganymedeEcho'];
const titanHull = (...done: string[]) => ({ ...chapterFive(...CHAPTER_EIGHT, ...done), parts: ['cutter', 'patch', 'thrusters', 'laser', 'stripped', 'drive', 'panels', 'hook', 'fin'] });

test('chapter 9 opens on Titan: the Qualifying Heat lines up five rivals, Perihelion among them, at eight coils over and into the haze, the air the place’s own', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, titanHull());
  await linedUp(page, 'titan', 0);
  expect(await page.evaluate(() => !!window.game.field.air)).toBe(true);
  expect(errors).toEqual([]);
});


test('the Pit Fight sets five of the Circuit on each other and the Host in Titan’s haze, every ship for itself', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, titanHull('qualifyingHeat'));
  await page.waitForFunction(() => window.game.venue?.id === 'titan' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 5, null, { timeout: 180_000 });
  const allied = await page.evaluate(() => {
    const ships = window.game.jumpers.bots.map((bot: { ship: { allyOf: (other: unknown) => boolean } }) => bot.ship);
    return ships.some((ship: { allyOf: (other: unknown) => boolean }) => ships.some((other: unknown) => ship.allyOf(other)));
  });
  expect(allied).toBe(false);
  expect(errors).toEqual([]);
});

test('the Haze Duel: Perihelion breaks off once his hull is worn down, before his clone can die, and the duel is won', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, titanHull('qualifyingHeat', 'pitFight'));
  await page.waitForFunction(() => window.game.venue?.id === 'titan' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.jumpers.bots[0].ship.name)).toBe('Perihelion');
  await page.evaluate(() => (window.game.jumpers.bots[0].ship.hull = 10));
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('hazeDuel')), { timeout: 120_000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('the Circuit Final: after its briefing a race round down the Throat against the Circuit’s field; second fails it, first home wins it', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, titanHull('qualifyingHeat', 'pitFight', 'hazeDuel'));
  const racing = () => page.waitForFunction(() => window.game.state === 'playing' && !window.game.school && window.game.venue?.id === 'throat' && window.game.roundMode === 'race' && window.game.ships.length === 6 && window.game.roundEndsAt > window.game.time, null, { timeout: 240_000 });
  await racing();
  expect(await page.evaluate(() => window.game.ships.filter((ship: unknown) => ship !== window.game.me).map((ship: { name: string }) => ship.name))).toEqual(['Perihelion', 'Vasquez', 'Fizz', 'Kade', 'Vega']);
  await trialEnds(page, 2, 1, 'Circuit Final');
  await page.locator('#retry').click();
  await racing();
  await trialEnds(page, 1, 2, 'Circuit Final');
  await expect(page.locator('#retry')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('circuitFinal'))).toBe(true);
  expect(errors).toEqual([]);
});

test('Methane Echo: the hull held still low over Kraken Mare hears the seventh echo', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, titanHull('qualifyingHeat', 'pitFight', 'hazeDuel', 'circuitFinal'));
  await page.waitForFunction(() => window.game.venue?.id === 'titan' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  await holdAtEcho(page, 'ECHO_SEVEN', 0);
  expect(await page.evaluate(() => window.game.school?.stepIndex ?? 0)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

/** Chapter 9 flown too: the hull with its second tube and Thrusters I, at Enceladus. */
const enceladusHull = (...done: string[]) => ({ ...titanHull('qualifyingHeat', 'pitFight', 'hazeDuel', 'circuitFinal', 'methaneEcho', 'secondTube', 'thrustersOne', ...done), parts: ['cutter', 'patch', 'thrusters', 'laser', 'stripped', 'drive', 'panels', 'hook', 'secondTube', 'thrustersOne'] });

test('the Plume Yacht: Crisp’s actors fire wide and hurt nobody, then real raiders shoot them down and go for the yacht; all of them down wins', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, enceladusHull());
  await page.waitForFunction(() => window.game.venue?.id === 'enceladus' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 3, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.jumpers.bots.map((bot: { ship: { name: string } }) => bot.ship.name))).toEqual(['Lance Steel', 'Rex Danger', 'Ace Hart']);
  // the clone parked by an actor: its shots fly wide
  const hull = await page.evaluate(async () => {
    const game = window.game;
    const start = game.time;
    while (game.time - start < 10) {
      const actor = game.jumpers.bots[0].ship;
      game.me.flight.position.copy(actor.flight.position).add({ x: 0, y: 0, z: 1500 } as never);
      game.me.flight.velocity.set(0, 0, 0);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return game.me.hull;
  });
  expect(hull).toBe(100);
  await page.waitForFunction(() => window.game.jumpers?.bots[0]?.ship.name === 'Spite', null, { timeout: 60_000 });
  // the raiders one after another, the next once the one before is down
  await downInTurns(page, 1);
  await answeredUntilDone(page, 'plumeYacht');
  expect(errors).toEqual([]);
});

test('Hello, Host: Spare in his grey interceptor, fighting with the Host’s habits, breaks off at a tenth of his hull, and his hail follows', async ({ page }) => {
  test.setTimeout(300_000);
  // a Host who landed one beam in three and fought up close half the time
  const habits = { shots: 300, hits: 100, fight: 600, near: 300 };
  const errors = await takeJobFrom(page, { ...enceladusHull('plumeYacht', 'platingTwo', 'voiceTwo'), modules: ['targeting', 'racingLine', 'radar', 'threat', 'voice'], habits });
  await page.waitForFunction(() => window.game.venue?.id === 'enceladus' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 180_000 });
  const spare = await page.evaluate(() => ({ name: window.game.jumpers.bots[0].ship.name, skills: window.game.jumpers.bots[0].skills }));
  expect(spare.name).toBe('Spare');
  expect(spare.skills.aim).toBeCloseTo(0.75);
  expect(spare.skills.daring).toBeCloseTo(0.6);
  // his ship is kept in hand: the drill lets go of its people as it ends
  const his = await page.evaluateHandle(() => window.game.jumpers.bots[0].ship);
  await his.evaluate((ship) => (ship.hull = 9));
  await page.waitForFunction(() => (window.game.school?.stepIndex ?? 0) > 0, null, { timeout: 60_000 });
  expect(await his.evaluate((ship) => ship.hull)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Tiger Stripes: eight coils over the four stripes at Enceladus, the clock not yet running before the first', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, { ...enceladusHull('plumeYacht', 'platingTwo', 'voiceTwo', 'helloHost'), modules: ['targeting', 'racingLine', 'radar', 'threat', 'voice'] });
  await page.waitForFunction(() => window.game.venue?.id === 'enceladus' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.school.attempt.points.length)).toBe(8);
  expect(await page.evaluate(() => Number.isFinite(window.game.school.attempt.clockFrom))).toBe(false);
  expect(errors).toEqual([]);
});

/** Chapter 10 flown too: the hull with Plating II and Nicole's own voice, at Iapetus. */
const iapetusHull = (...done: string[]) => ({ ...enceladusHull('plumeYacht', 'platingTwo', 'voiceTwo', 'helloHost', 'tigerStripes', ...done), parts: ['cutter', 'patch', 'thrusters', 'laser', 'stripped', 'drive', 'panels', 'hook', 'secondTube', 'thrustersOne', 'platingTwo'], modules: ['targeting', 'racingLine', 'radar', 'threat', 'voice'] });

test('The Ridge: the hull held still over the crest of Iapetus’s ridge hears the eighth echo, while Spare’s two strays race for it', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, iapetusHull());
  await page.waitForFunction(() => window.game.venue?.id === 'iapetus' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  // they set out 26 s into the drill (WINGMEN_AFTER)
  await page.waitForFunction(() => window.game.jumpers?.bots.length === 2, null, { timeout: 90_000 });
  await holdAtEcho(page, 'ECHO_EIGHT', 0);
  expect(await page.evaluate(() => window.game.school?.stepIndex ?? 0)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Office Hours at the Ridge’s end: the clone climbs up to Patience’s galley, Hedda and Commissioner Quill in the flesh', async ({ page }) => {
  test.setTimeout(300_000);
  // the Ridge at its climb out of the cockpit (its fourth drill)
  const errors = await takeJobFrom(page, { ...iapetusHull(), step: 3 });
  await page.waitForFunction(() => window.game.stage && window.game.school?.attempt?.live, null, { timeout: 120_000 });
  await page.waitForFunction(() => window.game.stage.root.children.filter((child: { name: string }) => !child.name.startsWith('held:')).length === 3, null, { timeout: 90_000 });
  expect(await page.evaluate(() => window.game.venue?.id)).toBe('iapetus');
  expect(errors).toEqual([]);
});

test('Last of the Tallymen: Ma Tally sends her two escorts round her tug at Iapetus’s dark face one after the other and comes herself once they are down; all three down wins', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, iapetusHull('theRidge'));
  await page.waitForFunction(() => window.game.venue?.id === 'iapetus' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.jumpers.bots[0].ship.name)).not.toBe('Ma Tally');
  // Drive II fitted as the job begins
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).parts)).toContain('driveTwo');
  await downInTurns(page, 1);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('lastTallymen')), { timeout: 120_000 }).toBe(true);
  expect(errors).toEqual([]);
});

/** Chapter 11 flown too: the hull with Drive II, for the Ring Trials. */
const trialsHull = (...done: string[]) => ({ ...iapetusHull('theRidge', 'officeHours', 'driveTwo', 'lastTallymen', ...done), parts: [...iapetusHull().parts, 'driveTwo', 'radiatorsTwo'] });

/** A trial's race over: the Host home at `own` seconds, its rivals at `rivals`, the clock run out, and the scoreboard shows the trial. */
async function trialEnds(page: Page, own: number, rivals: number, name = 'Trial I') {
  await page.evaluate(
    ([own, rivals]) => {
      const game = window.game;
      for (const ship of game.ships) ship.finish = ship === game.me ? own : rivals;
      game.roundEndsAt = game.time;
    },
    [own, rivals],
  );
  await page.waitForFunction(() => window.game.state === 'results', null, { timeout: 90_000 });
  await expect(page.locator('#results-next')).toContainText(name);
}

test('Trial I: after its briefing a whole race of the Games in the Rings, flown in the campaign’s hull; last at the end fails it and Again flies its round once more at once; first at the end passes it, paid in the campaign and not in the hangar', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, trialsHull());
  // the briefing said (its drills of words alone end as the voice falls silent), the trial’s round begins
  await page.waitForFunction(() => !window.game.school && window.game.venue?.id === 'rings' && window.game.roundMode === 'race' && window.game.ships.length === 8, null, { timeout: 240_000 });
  expect(await page.evaluate(() => window.game.me.type)).toBe('magpie');
  const coins = await page.evaluate(() => localStorage.getItem('solartournament.hangar'));
  // every rival home before the Host, who comes in last and so ends the race: failed, and Again starts the round once more
  await trialEnds(page, 2, 1);
  await page.locator('#retry').click();
  await page.waitForFunction(() => window.game.state === 'playing' && !window.game.school && window.game.roundMode === 'race' && window.game.ships.length === 8 && window.game.roundEndsAt > window.game.time, null, { timeout: 60_000 });
  await expect(page.locator('#results')).toBeHidden();
  expect(await page.evaluate(() => window.game.me.type)).toBe('magpie');
  // the Host first home, the clock run out
  await trialEnds(page, 1, 2);
  await expect(page.locator('#retry')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('trialRace'))).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('solartournament.hangar'))).toBe(coins);
  expect(errors).toEqual([]);
});

/** Chapter 12 flown too: the hull with its third tube, at Miranda. */
const mirandaHull = (...done: string[]) => ({ ...trialsHull('trialRace', 'trialDeathmatch', 'trialFlag', 'trialCarrier', 'tubesOne', 'invitation', ...done), parts: [...trialsHull().parts, 'tubesOne'] });

test('Verona Drop: down the cliff’s face through six buoys to the hideout’s mouth', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, mirandaHull());
  await answeredUntilFlown(page, 'miranda', 1);
  expect(await page.evaluate(() => window.game.school.attempt.points.length)).toBe(6);
  await visitPoints(page, 0);
  expect(await page.evaluate(() => window.game.school?.stepIndex ?? 0)).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('The Sweep: three Navy fighters for the hideout’s mouth, Spare on the Host’s wing on its side and for its first seconds the Quiet Man let go over Europa, all of them down wins', async ({ page }) => {
  test.setTimeout(300_000);
  // the overdrive fitted as it begins and tried first (on by itself after its 20 s)
  const errors = await takeJobFrom(page, { ...mirandaHull('veronaDrop'), choices: ['quietManSpared'] });
  await page.waitForFunction(() => window.game.venue?.id === 'miranda' && window.game.school?.stepIndex === 1 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 3, null, { timeout: 180_000 });
  const sides = await page.evaluate(() => {
    const spare = window.game.ships.find((ship: { name: string }) => ship.name === 'Spare');
    return { spare: !!spare, ally: spare?.allyOf(window.game.me), enemy: spare?.allyOf(window.game.jumpers.bots[0].ship) };
  });
  expect(sides).toEqual({ spare: true, ally: true, enemy: false });
  // the Quiet Man some 130 m off the own hull, in the picture frame after frame
  await page.waitForFunction(() => {
    const quiet = window.game.ships.find((ship: { name: string }) => ship.name === 'The Quiet Man');
    return quiet?.alive && quiet.flight.position.distanceTo(window.game.me.flight.position) < 3000;
  }, null, { timeout: 60_000 });
  const seen = await page.evaluate(async () => {
    const quiet = window.game.ships.find((ship: { name: string }) => ship.name === 'The Quiet Man');
    const shown: boolean[] = [];
    for (const until = window.game.time + 1; window.game.time < until; await new Promise(requestAnimationFrame)) shown.push(quiet.model.visible);
    return shown;
  });
  expect(seen).not.toContain(false);
  expect(await page.evaluate(() => window.game.me.perks.overdrive)).toBe(true);
  await page.evaluate(() => {
    for (const bot of window.game.jumpers.bots) bot.ship.alive = false;
  });
  await answeredUntilDone(page, 'theSweep');
  expect(await page.evaluate(() => window.game.me?.team ?? -1)).toBe(-1);
  expect(errors).toEqual([]);
});

/** Chapter 13 flown too: the hull with the overdrive and Thrusters II, at Triton. */
const tritonHull = (...done: string[]) => ({ ...mirandaHull('veronaDrop', 'amongTheLoose', 'theSweep', 'thrustersTwo', ...done), parts: [...mirandaHull().parts, 'overdrive', 'thrustersTwo'] });

test('Geyser Field: coils past Triton’s geysers to the Memorial Station; a geyser’s column throws the hull up', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, tritonHull());
  await page.waitForFunction(() => window.game.venue?.id === 'triton' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.school.attempt.points.length)).toBeGreaterThan(4);
  const climb = await page.evaluate(async (path) => {
    const { GEYSERS_AT } = (await import(path)) as typeof import('../src/world/triton');
    const game = window.game;
    const at = GEYSERS_AT[0].clone();
    at.y += 1000;
    game.me.flight.position.copy(at);
    game.me.flight.velocity.set(0, 0, 0);
    const start = game.time;
    while (game.time - start < 1) await new Promise((resolve) => requestAnimationFrame(resolve));
    return game.me.flight.velocity.y;
  }, '/src/world/triton.ts');
  // thrown up though the flight computer fights it (see GEYSER_PUSH)
  expect(climb).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('The Memorial and Grave Shift: up the bridge tower’s decks to the ninth echo past a Navy guard, then out to the arena’s edge with the guard on the tail', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, tritonHull('geyserField', 'oldAdmiral'));
  // the guard comes out one at a time: the first kept alive, so no other comes
  await page.waitForFunction(() => window.game.venue?.id === 'derelict' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 180_000 });
  await page.evaluate(() => {
    for (const bot of window.game.jumpers.bots) bot.ship.protectedUntil = Infinity;
  });
  // over the tower from outside, no deck is climbed: only up its shaft
  const decks = await page.evaluate(async (path) => {
    const { TOWER_AT } = (await import(path)) as typeof import('../src/campaign/missions');
    const game = window.game;
    for (let frame = 0; frame < 10; frame++) {
      game.me.flight.position.copy(TOWER_AT).add(TOWER_AT.clone().set(4000, 9000, 0));
      game.me.flight.velocity.set(0, 0, 0);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return game.school.attempt.next;
  }, '/src/campaign/missions.ts');
  expect(decks).toBe(0);
  await holdAtEcho(page, 'ECHO_NINE', 0);
  expect(await page.evaluate(() => window.game.school?.stepIndex ?? 0)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('theMemorial')), { timeout: 120_000 }).toBe(true);
  // Grave Shift: the hull set past the edge's mark
  await page.waitForFunction(() => window.game.school?.mission?.id === 'graveShift' && window.game.school.attempt?.live, null, { timeout: 120_000 });
  await page.evaluate(() => {
    window.game.me.flight.position.set(64000, 0, 0);
    window.game.me.flight.velocity.set(0, 0, 0);
  });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('graveShift')), { timeout: 60_000 }).toBe(true);
  expect(errors).toEqual([]);
});

/** Chapter 14 flown too: the hull with Thrusters III, at Pluto. */
const plutoHull = (...done: string[]) => ({ ...tritonHull('geyserField', 'oldAdmiral', 'theMemorial', 'graveShift', 'thrustersThree', ...done), parts: [...tritonHull().parts, 'thrustersThree'] });

test('chapter 15 at Pluto: the Heart Run lines up five Feeders at eight rings over the heart, every ring inside the arena', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, plutoHull());
  await page.waitForFunction(() => window.game.venue?.id === 'pluto' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.racers?.bots.length === 5, null, { timeout: 180_000 });
  const rings = await page.evaluate(() => window.game.school.attempt.points.map((p: { length: () => number }) => p.length()));
  expect(rings.length).toBe(8);
  for (const reach of rings) expect(reach).toBeLessThan(67500);
  expect(errors).toEqual([]);
});

test('The File at the Heart Run’s end: Spare aboard Patience in the flesh, Hedda at the table', async ({ page }) => {
  test.setTimeout(300_000);
  // the Heart Run at its climb out of the cockpit (its third drill)
  const errors = await takeJobFrom(page, { ...plutoHull(), step: 2 });
  await page.waitForFunction(() => window.game.stage && window.game.school?.attempt?.live, null, { timeout: 120_000 });
  await page.waitForFunction(() => window.game.stage.root.children.filter((child: { name: string }) => !child.name.startsWith('held:')).length === 3, null, { timeout: 90_000 });
  expect(await page.evaluate(() => window.game.venue?.id)).toBe('pluto');
  expect(errors).toEqual([]);
});

/** Last Light begun: three pickets circling Patience, none after her yet. */
async function pickets(page: Page) {
  const errors = await takeJobFrom(page, plutoHull('heartRun', 'plutoEcho'));
  await page.waitForFunction(() => window.game.venue?.id === 'pluto' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  expect(await page.evaluate(() => [window.game.ships.filter((ship: { name: string }) => ship.name.startsWith('Warden')).length, window.game.jumpers?.bots.length ?? 0])).toEqual([3, 0]);
  return errors;
}

test('Last Light, silent: the papers brought to Patience’s side past the pickets win without a shot', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await pickets(page);
  await page.evaluate(() => {
    window.game.me.loudAt = -Infinity;
    window.game.me.flight.velocity.set(0, 0, 0);
    // 200 m over her: within the 300 m the papers are over at
    window.game.me.flight.position.set(20000, 2000, -20000);
  });
  await page.waitForFunction(() => (window.game.school?.stepIndex ?? Infinity) >= 1, null, { timeout: 60_000 });
  expect(await page.evaluate(() => window.game.jumpers?.bots.length ?? 0)).toBe(0);
  expect(errors).toEqual([]);
});

test('Last Light, seen: a hot ship brings the pickets on Patience one after another; all three down wins, and the next job begins with the Feeders’ plate fitted', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await pickets(page);
  await page.evaluate(() => {
    window.game.me.loudAt = window.game.time;
    window.game.me.flight.position.set(20000, 8000, -20000);
  });
  await page.waitForFunction(() => window.game.jumpers?.bots.length === 1, null, { timeout: 60_000 });
  await downInTurns(page, 1);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('lastLight')), { timeout: 120_000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).parts.includes('platingThree')), { timeout: 120_000 }).toBe(true);
  expect(errors).toEqual([]);
});

/** Chapter 15 flown too: the hull with Plating III and Nicole's wells, on the Ladder. */
const ladderHull = (...done: string[]) => ({ ...plutoHull('heartRun', 'theFile', 'plutoEcho', 'lastLight', 'wells', 'platingThree', ...done), parts: [...plutoHull().parts, 'platingThree'], modules: ['targeting', 'racingLine', 'radar', 'threat', 'voice', 'wells'] });

test('chapter 16 on the Ladder: four depot crews line up at eight rings in Haumea’s ring', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = await takeJobFrom(page, ladderHull());
  await page.waitForFunction(() => window.game.venue?.id === 'haumea' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.racers?.bots.length === 4, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.school.attempt.points.length)).toBe(8);
  expect(errors).toEqual([]);
});

test('Rung Two: a scavenger’s cable hauls the fuel barge off to their den until he is shot down, and it flies on for the depot', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, ladderHull('haumeaRing'));
  await page.waitForFunction(() => window.game.venue?.id === 'eris' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 1, null, { timeout: 180_000 });
  // whoever holds the cable is shot down in the very frame it is seen, so nothing comes between the two on a slow machine
  await page.waitForFunction(() => {
    const holder = window.game.school.markers.hookedBy[0];
    if (!holder || !window.game.school.attempt.lit) return false;
    holder.alive = false;
    return true;
  }, null, { timeout: 120_000 });
  await page.waitForFunction(() => !window.game.school.markers.hookedBy[0] && !window.game.school.attempt.lit, null, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('The Hunter: Perihelion and two Navy fighters at Eris; worn down to a third of his hull he breaks off, and the duel is won', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, ladderHull('haumeaRing', 'rungTwo'));
  await page.waitForFunction(() => window.game.venue?.id === 'eris' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live && window.game.jumpers?.bots.length === 3, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.jumpers.bots[0].ship.name)).toBe('Perihelion');
  await page.evaluate(() => (window.game.jumpers.bots[0].ship.hull = 30));
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('theHunter')), { timeout: 120_000 }).toBe(true);
  expect(errors).toEqual([]);
});

/** Chapter 16 flown too: the hull with Drive III, at Lantern. */
const lanternHull = (...done: string[]) => ({ ...ladderHull('haumeaRing', 'rungTwo', 'theHunter', 'driveThree', ...done), parts: [...ladderHull().parts, 'driveThree', 'radiatorsThree'] });

test('Granary: three of Kiln’s beacons called at in turn over Lantern, then the comet bound for the Ninth reached in the Feeders’ store', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = await takeJobFrom(page, lanternHull());
  await page.waitForFunction(() => window.game.venue?.id === 'lantern' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.school.attempt.points.length)).toBe(3);
  await visitPoints(page, 0);
  // Granary: the hull set beside the comet, out of every cone
  await answeredUntilFlown(page, 'granary', 2);
  await page.evaluate(() => {
    const game = window.game;
    game.me.flight.position.copy(game.school.attempt.points[0]).add({ x: 0, y: 4000, z: 0 } as never);
    game.me.flight.velocity.set(0, 0, 0);
  });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('granary')), { timeout: 120_000 }).toBe(true);
  expect(errors).toEqual([]);
});

/** Chapter 17 flown too: the hull with every tube, at the Ninth. */
const ninthHull = (...done: string[]) => ({ ...lanternHull('granary', 'granaryEcho', 'rideComet', 'tubesComplete', ...done), parts: [...lanternHull().parts, 'tubesTwo', 'tubesThree'] });

test('The Drain: Scout One lies among the Feeders’ ice by the hole, named on the HUD; the crosshair held on her scans her', async ({ page }) => {
  test.setTimeout(300_000);
  // past the orbit Nicole's wells show first (its first drill)
  const errors = await takeJobFrom(page, { ...ninthHull(), step: 1 });
  await page.waitForFunction(() => window.game.venue?.id === 'hole' && window.game.school?.stepIndex === 1 && window.game.school.attempt?.live && window.game.drone?.name === 'Scout One', null, { timeout: 180_000 });
  // the nose held on her from a kilometer off until the scan is done, each frame from the one of six
  // points a kilometer round her that lies farthest from the Feeders' ice (their pieces orbit the
  // hole, and one sweeping through a fixed point kills the clone and starts the scan over)
  await page.evaluate(async () => {
    const game = window.game;
    const scout = game.drone.flight.position;
    const Vector = scout.constructor;
    const ahead = new Vector(0, 0, -1);
    const offsets = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => new Vector(x * 20000, y * 20000, z * 20000));
    const point = new Vector();
    const clearance = (at: typeof point) => Math.min(...[...game.field.asteroids.values()].map((piece: { object: { position: typeof point }; radius: number }) => piece.object.position.distanceTo(at) - piece.radius));
    const start = game.time;
    while (game.school?.stepIndex === 1 && game.time - start < 15) {
      let best = offsets[0];
      let room = -Infinity;
      for (const offset of offsets) {
        const free = clearance(point.copy(scout).add(offset));
        if (free > room) [best, room] = [offset, free];
      }
      game.me.flight.position.copy(scout).add(best);
      game.me.flight.velocity.set(0, 0, 0);
      game.me.flight.angularVelocity.set(0, 0, 0);
      game.me.flight.orientation.setFromUnitVectors(ahead, best.clone().negate().normalize());
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  expect(await page.evaluate(() => window.game.school?.stepIndex ?? 0)).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('First Death: four Navy fighters two at a time, then Perihelion alone, Spare on the Host’s side; Perihelion shot down ends it, with no breaking off', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, ninthHull('theDrain', 'scoutOne', 'feedersComet'));
  await page.waitForFunction(() => window.game.venue?.id === 'hole' && window.game.school?.attempt?.live && window.game.jumpers?.bots.length === 2, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.ships.find((ship: { name: string; allyOf: (o: unknown) => boolean }) => ship.name === 'Spare')?.allyOf(window.game.me))).toBe(true);
  // the Navy's two turns shot down, then Perihelion comes alone
  for (const names of [['Lt. Ames', 'Ens. Kolb'], ['Lt. Hale', 'Ens. Dorn']]) {
    await page.waitForFunction((names) => JSON.stringify(window.game.jumpers?.bots.map((bot: { ship: { name: string } }) => bot.ship.name)) === JSON.stringify(names), names, { timeout: 60_000 });
    await page.evaluate(() => window.game.jumpers.bots.forEach((bot: { ship: { alive: boolean } }) => (bot.ship.alive = false)));
  }
  await page.waitForFunction(() => window.game.jumpers?.bots.length === 1 && window.game.jumpers.bots[0].ship.name === 'Perihelion' && window.game.jumpers.bots[0].ship.alive, null, { timeout: 60_000 });
  await page.evaluate(() => (window.game.jumpers.bots[0].ship.hull = 30));
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('firstDeath'))).toBe(false);
  await page.evaluate(() => (window.game.jumpers.bots[0].ship.alive = false));
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('firstDeath')), { timeout: 120_000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('The Deal at the Ninth: the Ministry’s cruiser, Spare held in its far clamps; the hull flown into the near clamps signs, and admission burns the debt', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, { ...ninthHull('theDrain', 'scoutOne', 'feedersComet', 'firstDeath', 'lastOrbit'), held: true, bond: 30000 });
  await page.waitForFunction(() => window.game.venue?.id === 'hole' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  expect(await page.evaluate(() => window.game.flockShips.map((ship: { name: string }) => ship.name))).toEqual(['Spare']);
  // into the near cradle, slowly
  await page.evaluate(() => {
    const game = window.game;
    const clamp = game.teacher.mark.clone();
    const start = game.time;
    const hold = () => {
      if (game.school?.stepIndex !== 0 || game.time - start > 120) return;
      if (!game.school.attempt.lit) {
        game.me.flight.position.copy(clamp).setZ(clamp.z + 1000);
        game.me.flight.velocity.set(0, 0, 0);
      }
      requestAnimationFrame(hold);
    };
    hold();
  });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).bond), { timeout: 180_000 }).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).done.includes('theDeal'))).toBe(true);
  expect(errors).toEqual([]);
});

test('chapter 19 at the Ballroom: the Parade’s slot moves along ten rings over the dome, the other new Hosts’ clones round it, Nicole’s aids going dark ring by ring; kept to it, the parade is flown, and the Host wakes on its couch', async ({ page }) => {
  test.setTimeout(300_000);
  // the Parade at its flight (its eighth drill: after the President in person and Rask's call)
  const errors = await takeJobFrom(page, { ...ninthHull('theDrain', 'scoutOne', 'feedersComet', 'firstDeath', 'lastOrbit', 'theDeal'), step: 7 });
  await page.waitForFunction(() => window.game.venue?.id === 'ballroom' && window.game.school?.stepIndex === 7 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  // the other new Hosts' clones fly round the Magpie's slot
  expect(await page.evaluate(() => window.game.flockShips.map((ship: { name: string }) => ship.name))).toEqual(['Kestrel', 'Halcyon', 'Vireo', 'Jackdaw']);
  await page.evaluate(
    async ([path]) => {
      const { slotAt } = (await import(path)) as typeof import('../src/campaign/missions');
      const game = window.game;
      const slot = game.me.flight.position.clone();
      const start = game.time;
      while (game.school?.stepIndex === 7 && game.time - start < 90) {
        game.me.flight.position.copy(slotAt(game.school.attempt?.seconds ?? 0, slot));
        game.me.flight.velocity.set(0, 0, 0);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    },
    ['/src/campaign/missions.ts'] as const,
  );
  expect(await page.evaluate(() => window.game.school?.stepIndex ?? 0)).toBeGreaterThan(7);
  // the radar went dark with the firmware
  expect(await page.evaluate(() => document.getElementById('radar')!.hidden)).toBe(true);
  // the Host wakes on couch 14, Pim beside it
  await page.waitForFunction(() => window.game.stageName === 'couch', null, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('Ride the Comet: the comet hooked sheds its shower at the hull on the cable', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, lanternHull('granary', 'granaryEcho'));
  await page.waitForFunction(() => window.game.venue?.id === 'granary' && window.game.school?.stepIndex === 0 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  // the hull at rest 250 m from the comet's face, its nose on the comet, and the hook fired
  await page.evaluate(() => {
    const game = window.game;
    const comet = game.school.attempt.points[0];
    const flight = game.me.flight;
    // over the comet, nothing else between: the hull 250 m above its face, looking down at it
    const toward = comet.clone().set(0, -1, 0);
    flight.position.copy(comet).addScaledVector(toward, -60000);
    const face = game.field.raycast(flight.position, toward, 1e9);
    flight.position.addScaledVector(toward, face.distance - 5000);
    flight.velocity.set(0, 0, 0);
    const nose = flight.forward(comet.clone());
    flight.orientation.premultiply(flight.orientation.clone().setFromUnitVectors(nose, toward));
  });
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })));
  await page.waitForFunction(() => window.game.tethers.get(window.game.me)?.anchor && window.game.tethers.get(window.game.me).flying <= 0, null, { timeout: 90_000 });
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV' })));
  await page.waitForFunction(() => window.game.school.markers.moving.length > 0, null, { timeout: 90_000 });
  expect(errors).toEqual([]);
});

test('The Feeders’ Comet: Scout One on the hook comes free of her moorings and is dragged off the comet’s route by the hull', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, { ...ninthHull('theDrain', 'scoutOne'), step: 1 });
  await page.waitForFunction(() => window.game.venue?.id === 'hole' && window.game.school?.stepIndex === 1 && window.game.school.attempt?.live, null, { timeout: 180_000 });
  // the hull at rest 150 m from Scout One, its nose on her
  const aimAt = async (away: boolean) =>
    page.evaluate((away) => {
      const flight = window.game.me.flight;
      const scout = window.game.drone.flight.position;
      if (!away) flight.position.copy(scout).add(scout.clone().set(0, 3000, 0));
      flight.velocity.set(0, 0, 0);
      const toward = scout.clone().sub(flight.position).normalize();
      if (away) toward.negate();
      const nose = flight.forward(scout.clone());
      flight.orientation.premultiply(flight.orientation.clone().setFromUnitVectors(nose, toward));
    }, away);
  await aimAt(false);
  const start = await page.evaluate(() => window.game.drone.flight.position.clone());
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })));
  await page.waitForFunction(() => window.game.tethers.get(window.game.me)?.anchor?.ship === window.game.drone && window.game.tethers.get(window.game.me).flying <= 0, null, { timeout: 90_000 });
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV' })));
  // straight up, away from her: the cable drags her along
  await aimAt(true);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })));
  await page.waitForFunction((start) => window.game.drone.flight.position.distanceTo(start) > 2000, start, { timeout: 90_000 });
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })));
  expect(await page.evaluate(() => window.game.school.attempt.told)).toBe(true);
  // the shower comes down the route ahead of the head: the head and its pieces in flight
  await page.waitForFunction(() => window.game.school.markers.moving.length > 1, null, { timeout: 90_000 });
  // clear of the route when the head passes: the drill is done
  await page.waitForFunction(() => window.game.school.stepIndex >= 2, null, { timeout: 90_000 });
  expect(errors).toEqual([]);
});

test('Certification at the Parade’s end: the President in the flesh on his dais under the Ballroom’s dome, Quill at its foot', async ({ page }) => {
  test.setTimeout(300_000);
  // the Parade at its climb out of the cockpit (its third drill)
  const errors = await takeJobFrom(page, { ...ninthHull('theDrain', 'feedersComet', 'firstDeath', 'lastOrbit'), step: 2 });
  await page.waitForFunction(() => window.game.stage && window.game.school?.attempt?.live, null, { timeout: 120_000 });
  // the set, the silent crowd (the parade's clones and the dancers rigged, the guests, the quartet and the waiters drawn as
  // instances, all of them in it once fetched) and the President and Quill
  await page.waitForFunction(() => window.game.stage.root.children.filter((child: { name: string }) => !child.name.startsWith('held:')).length === 4, null, { timeout: 90_000 });
  await page.waitForFunction(() => window.game.stage.root.getObjectByName('crowd')!.children.length === 13, null, { timeout: 90_000 });
  const posed = await page.evaluate(async () => (await import('/src/campaign/scenes.ts' as string)).planOf('ballroom').extras.filter((extra: { cast?: string; motion?: string }) => !extra.cast && !extra.motion).length);
  expect(posed).toBeGreaterThan(50);
  await page.waitForFunction((count) => window.game.stage.root.getObjectByName('crowd-figures')?.userData.members === count, posed, { timeout: 90_000 });
  expect(await page.evaluate(() => window.game.venue?.id)).toBe('ballroom');
  expect(errors).toEqual([]);
});

test('the star map offers Nicole’s voice clean or with the old board’s crackle only once her own is back, and keeps the choice', async ({ page }) => {
  const errors = await takeJobFrom(page, trialsHull());
  // the link's screen first: a job that starts behind the board would cover it
  await page.waitForFunction(() => window.game.state === 'playing');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.game.showBoard(true));
  await page.click('#board-ship-button');
  await expect(page.locator('#board-voice')).toBeVisible();
  await expect(page.locator('#board-voice')).toContainText('clean');
  await page.click('#board-voice');
  await expect(page.locator('#board-voice')).toContainText('crackle');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solartournament.campaign')!).crackle)).toBe(true);
  expect(errors).toEqual([]);
});

test('Orbit at the Ninth: Scout One drifts ahead on the hull’s flight, the orbit counts only with her on the hook, and the hook takes her', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, ninthHull('theDrain', 'scoutOne', 'feedersComet', 'firstDeath'));
  await page.waitForFunction(() => window.game.venue?.id === 'hole' && window.game.school?.attempt?.live && window.game.drone?.name === 'Scout One', null, { timeout: 180_000 });
  // not hooked yet: whatever the orbit, nothing is swept
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.game.school.attempt.swept)).toBe(0);
  // her on the nose: the hook takes her
  await page.evaluate(() => {
    const flight = window.game.me.flight;
    const toward = window.game.drone.flight.position.clone().sub(flight.position).normalize();
    const nose = flight.forward(toward.clone());
    flight.orientation.premultiply(flight.orientation.clone().setFromUnitVectors(nose, toward));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
  });
  await page.waitForFunction(() => window.game.tethers.get(window.game.me)?.anchor?.ship === window.game.drone && window.game.tethers.get(window.game.me).flying <= 0, null, { timeout: 90_000 });
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV' })));
  // she is a light scout, a fifth of an interceptor: the pair still flies
  expect(await page.evaluate(() => window.game.drone.body.mass)).toBe(12000);
  expect(await page.evaluate(() => window.game.drone.alive)).toBe(true);
  expect(errors).toEqual([]);
});

test('Orbit at the Ninth: Patience’s printer gone, the clone’s death goes black, no ad, and the attempt starts over', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await takeJobFrom(page, ninthHull('theDrain', 'scoutOne', 'feedersComet', 'firstDeath'));
  await page.waitForFunction(() => window.game.venue?.id === 'hole' && window.game.school?.attempt?.live && window.game.school?.lastClone, null, { timeout: 180_000 });
  await page.evaluate(() => {
    window.game.me.alive = false;
    window.game.me.respawnAt = window.game.time;
  });
  await expect(page.locator('#no-clone')).toBeVisible();
  await expect(page.locator('#sponsor')).toBeHidden();
  await page.waitForFunction(() => window.game.me?.alive, null, { timeout: 90_000 });
  await expect(page.locator('#no-clone')).toBeHidden();
  expect(errors).toEqual([]);
});
