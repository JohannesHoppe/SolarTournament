import { expect, test, type Page } from '@playwright/test';
import { openGame, startSolo } from './game';

/**
 * The HUD's pieces never cover each other: the race or school panel, the alarms with the
 * message, the subtitles of the transmission, the radar, the gauges, the items held, the radio, the kill feed,
 * the touch buttons, the height and climb and the fixed references, and a job's payday strip; and the share button in the radio box stays in view, nothing on top of it. Each is filled as full as it gets (three alarms with a message, a long
 * line on the radio, a payday with every note) and measured on a wide and on a small landscape screen, with keyboard and
 * with touch controls, without the payday strip and with it, in a race and in the flight school; and the sponsor break's ads show their logos on both screens, held sideways the whole ad without scrolling.
 */
const SCREENS = [
  { width: 1280, height: 720 },
  { width: 800, height: 360 },
];

/**
 * The pieces that must keep apart; a group's members (the alarm column) may stack, not overlap.
 * The names beside the arrows of ships off screen keep apart from them and from each other.
 */
const PIECES = ['.hud-top', '#hud-room', '#school-panel', '#hud-split', '#hud-alerts > *', '#transmission', '#radar', '.hud-bottom', 'body:not(.touch) #hud-items', '#killfeed', '#now-playing', '.touch-button', '#hud-altitude', '.reference', '.marker.offscreen:not(.crowded) .tag', '#payday'];

/**
 * Fills the HUD and returns every pair of its pieces that overlap, with their boxes; in a round
 * with rivals, they fly off screen all around, some bunched at one edge, and on the wide screen
 * at least one name must stand beside its arrow (on the small one, filled this full, the HUD may
 * leave a name no room: then its arrow goes alone).
 */
async function overlaps(page: Page, touch: boolean, payday: boolean): Promise<string[]> {
  return page.evaluate(
    async ([pieces, touch, payday]) => {
      const game = window.game;
      // the HUD's own measure of what a piece shows, as the dev server serves it
      const inkModule: string = '/src/view/ink.ts';
      const { ink } = (await import(inkModule)) as typeof import('../src/view/ink');
      const mathModule: string = '/src/detmath.ts';
      const { cos, sin } = (await import(mathModule)) as typeof import('../src/detmath');
      document.body.classList.toggle('touch', touch);
      // every item held
      Object.assign(game.me, { twin: true, plating: 3, nova: true, decoys: 3 });
      game.hud.flashMessage(game.time, 'Missed gate 3: turn back and fly through it', 100);
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      game.timeScale = 0;
      const Vector = game.camera.position.constructor;
      const camera = game.camera;
      const rivals = game.ships.filter((ship: { id: string }) => ship !== game.me);
      // four bunched just past the right edge, the others behind, all around; placed anew where the camera looks now
      const place = () =>
        rivals.forEach((ship: Record<string, any>, i: number) => {
          const angle = (i * 2 * Math.PI) / rivals.length;
          const offset = i < 4 ? new Vector(1500, 0, -600 + i * 120) : new Vector(cos(angle) * 900, sin(angle) * 900, 1500);
          ship.alive = true;
          ship.respawnAt = Infinity;
          // in the camera's frame as the markers project it (the tests switch rendering off, which would update it)
          ship.flight.position.copy(offset.applyMatrix4(camera.matrixWorld));
        });
      place();
      const alarm = (id: string, level: string, text: string) => ({ id, level, text, direction: new Vector(1, 0, 0), hasDirection: true, seconds: 3.2, tone: null, active: true, was: level });
      game.hud.setAlarms([alarm('impact', 'critical', 'IMPACT'), alarm('torpedo', 'warning', 'TORPEDO INBOUND'), alarm('laser', 'caution', 'LASER OVERHEATED')], game.camera);
      const box = document.getElementById('transmission')!;
      box.hidden = false;
      document.getElementById('transmission-speaker')!.textContent = 'The Orange President';
      document.getElementById('transmission-text')!.textContent = 'Very stable orbit. Very stable genius. The best games, believe me, the very best.';
      // a job's payday strip over the round, as full as it gets: a long name, three stars, notes, a goal met
      if (payday)
        game.paydayCard.show({ mission: 'The Last of the Tallymen', paid: 6000, cut: 1200, holder: 'tally', coins: [4320, 9120], bond: [25000, 25000], ratings: [1400, 2000], medal: 'won', gold: 'open', master: 'had', burnt: false, met: ['contender'], next: 'The Harpoon', notes: ['Rank reached: Regional Feed', 'Rockborn: trusted'] });
      // the HUD measures its pieces for the names at the edge twice a second, and the fixed
      // references give way to the panels as they were laid out the frame before: let both see these
      await new Promise((resolve) => setTimeout(resolve, 700));
      place();
      for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      type Box = { left: number; top: number; right: number; bottom: number };
      const found: { name: string; rect: Box }[] = [];
      for (const selector of pieces) {
        document.querySelectorAll<HTMLElement>(selector).forEach((element, i) => {
          if (element.closest('[hidden]')) return;
          const rect = ink(element);
          if (rect) found.push({ name: `${selector}${i ? `[${i}]` : ''}${element.id ? `#${element.id}` : ''}`, rect });
        });
      }
      const pairs: string[] = [];
      // a race's row of gauges, the longest there is, stays whole within a window a laptop shows
      const row = document.querySelector('.hud-bottom')!.getBoundingClientRect();
      if (innerWidth >= 1000 && (row.left < 0 || row.right > innerWidth)) pairs.push(`the gauges ${Math.round(row.left)}–${Math.round(row.right)} reach out of the window`);
      const box2 = (r: Box) => `${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`;
      for (let a = 0; a < found.length; a++) {
        for (let b = a + 1; b < found.length; b++) {
          const p = found[a].rect;
          const q = found[b].rect;
          const x = Math.min(p.right, q.right) - Math.max(p.left, q.left);
          const y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
          if (x > 1 && y > 1) pairs.push(`${found[a].name} ${box2(p)} × ${found[b].name} ${box2(q)}`);
        }
      }
      // (a solar storm of the Corona blinds the sensors: then no ship has an arrow at all)
      const arrows = document.querySelectorAll('.marker.offscreen').length;
      if (arrows && innerWidth >= 1000 && !found.some(({ name }) => name.includes('.tag'))) pairs.push(`none of ${arrows} ships off screen has its name beside its arrow`);
      // the share button sits in the radio box, in view and on top: a click at its middle reaches it
      const share = document.getElementById('share')!;
      const at = share.getBoundingClientRect();
      const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2);
      if (at.width < 1 || !share.contains(hit)) pairs.push(`#share ${box2(at)} hidden or covered by ${hit?.id || hit?.className || hit?.nodeName}`);
      box.hidden = true;
      if (payday) game.paydayCard.hide();
      game.timeScale = 1;
      return pairs;
    },
    [PIECES, touch, payday] as const,
  );
}

for (const where of ['race', 'school'] as const) {
  test(`the HUD's pieces keep apart in the ${where}`, async ({ page }) => {
    test.setTimeout(300_000);
    await openGame(page);
    if (where === 'race') await startSolo(page, 'race');
    else await page.evaluate(() => document.getElementById('school-racer')!.click());
    await page.waitForFunction(() => window.game.state === 'playing' && !document.getElementById('school-panel')!.hidden, null, { timeout: 120_000 });
    const found: string[] = [];
    for (const screen of SCREENS) {
      await page.setViewportSize(screen);
      for (const touch of [false, true]) for (const payday of [false, true]) for (const pair of await overlaps(page, touch, payday)) found.push(`${screen.width}x${screen.height}${touch ? ' touch' : ''}${payday ? ' payday' : ''}: ${pair}`);
    }
    expect(found).toEqual([]);
  });
}

test("every sponsor's ad shows its logo whole and large enough to read, between its product and its slogan, its name kept for screen readers", async ({ page }) => {
  await openGame(page);
  const found: string[] = [];
  for (const screen of SCREENS) {
    await page.setViewportSize(screen);
    for (const flat of [false, true]) {
      const wrong = await page.evaluate(async (flat) => {
        const [holograms, ads]: string[] = ['/src/view/hologram.ts', '/src/game/satire-ads.ts'];
        const { Hologram } = (await import(holograms)) as typeof import('../src/view/hologram');
        const { ADS } = (await import(ads)) as typeof import('../src/game/satire-ads');
        // without WebGL there is no hologram: the ad's flat picture stands in for it
        const shared = Hologram.shared;
        if (flat) Hologram.shared = () => null;
        const wrong: string[] = [];
        for (let i = 0; i < ADS.length; i++) {
          window.game.sponsors.show('', '', () => {});
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const slot = document.getElementById('ad-slot')!;
          const name = slot.querySelector('.satire-brand span')!.textContent;
          const [frame, show, logo, slogan] = [slot, ...['.satire-show > *', '.logo', '.satire-slogan'].map((selector) => (selector === '.logo' ? slot.querySelector('.satire-brand')! : slot).querySelector(selector)!)].map((element) => element.getBoundingClientRect());
          if (!name) wrong.push(`ad ${i} without a name`);
          if (logo.height < 50 || logo.width < 120) wrong.push(`${name}: its logo only ${Math.round(logo.width)} × ${Math.round(logo.height)}`);
          if (logo.left < frame.left || logo.right > frame.right) wrong.push(`${name}: its logo past the card's edge`);
          // held sideways the product stands beside the logo and the words, and all of it is seen without scrolling
          const beside = show.right <= logo.left;
          if (innerHeight <= 480 && (!beside || slogan.bottom > innerHeight)) wrong.push(`${name}: its slogan below the fold`);
          if ((!beside && logo.top < show.bottom) || logo.bottom > slogan.top) wrong.push(`${name}: its logo over its product or its slogan`);
          if (!!slot.querySelector('canvas') === flat) wrong.push(`${name}: ${flat ? 'a hologram without WebGL' : 'no hologram'}`);
        }
        Hologram.shared = shared;
        return wrong;
      }, flat);
      found.push(...wrong.map((what) => `${screen.width}x${screen.height}${flat ? ' flat' : ''}: ${what}`));
    }
  }
  expect(found).toEqual([]);
});
