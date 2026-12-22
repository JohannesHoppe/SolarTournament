import { readFileSync } from 'node:fs';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { LETTERS_FILE, LETTERS_MODULE } from '../../tools/logos/render';
import { ADS } from '../game/satire-ads';
import { setLocale } from '../i18n/i18n';
import { stubCanvas } from '../test/canvas';
import { ICON_BOX, ICONS } from './brandicons';
import { BRAND_LETTERS } from './brandletters';
import { brandGlow, BRANDS, drawLogo, houseColors, ICON_BOUNDS, logoAspect, logoBox, logoCanvas, logoSvg, neonColors, stencilColors } from './logos';
import { RIBEYE, ribbon } from './ribeye';

stubCanvas();
// the page whose language a chosen locale sets
Object.assign(document, { documentElement: { lang: 'en' } });
afterAll(() => vi.unstubAllGlobals());
afterEach(() => setLocale('en'));

/** The points a path of absolute commands goes through (an arc by its ends), with half its stroke's width around them. */
function points(d: string): [number, number][] {
  const found: [number, number][] = [];
  let [x, y] = [0, 0];
  for (const [, command, rest] of d.matchAll(/([MLHVACQZ])([^MLHVACQZ]*)/g)) {
    const numbers = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    const step = { M: 2, L: 2, C: 6, Q: 4, A: 7, H: 1, V: 1, Z: 0 }[command]!;
    for (let i = 0; step && i < numbers.length; i += step) {
      const end = numbers.slice(i, i + step);
      if (command === 'H') x = end[0];
      else if (command === 'V') y = end[0];
      else [x, y] = end.slice(-2);
      found.push([x, y]);
    }
  }
  return found;
}

/** A canvas's context that keeps what is drawn on it, and how the transform stood. */
function recorder() {
  const calls: { fill?: unknown; stroke?: unknown; mode: unknown; scale: number }[] = [];
  const state: Record<string, unknown> = { globalCompositeOperation: 'source-over' };
  let scales = [1];
  const g = new Proxy(state, {
    get: (target, key) => {
      if (key === 'save') return () => scales.push(scales.at(-1)!);
      if (key === 'restore') return () => (scales = scales.slice(0, -1));
      if (key === 'scale') return (by: number) => (scales[scales.length - 1] *= by);
      if (key === 'fill') return () => calls.push({ fill: target.fillStyle, mode: target.globalCompositeOperation, scale: scales.at(-1)! });
      if (key === 'stroke') return () => calls.push({ stroke: target.strokeStyle, mode: target.globalCompositeOperation, scale: scales.at(-1)! });
      return key in target ? target[key as string] : () => {};
    },
    set: (target, key, value) => {
      target[key as string] = value;
      return true;
    },
  });
  return { g: g as unknown as CanvasRenderingContext2D, calls, depth: () => scales.length };
}

describe("the sponsors' lettering", () => {
  it('is what npm run logos writes', () => {
    expect(readFileSync(LETTERS_FILE, 'utf8')).toBe(LETTERS_MODULE);
  });

  it('stands to the right of the icon, level with its middle, for every brand', () => {
    for (const brand of BRANDS) {
      const [left, top, right, bottom] = BRAND_LETTERS[brand].box;
      expect(left, brand).toBeGreaterThan(150);
      expect(right - left, brand).toBeGreaterThan(200);
      expect(Math.abs(top + bottom) / 2, brand).toBeLessThan(20);
    }
  });
});

describe("the sponsors' icons", () => {
  it('fill the box they are measured in', () => {
    for (const brand of BRANDS) {
      const [left, top, right, bottom] = ICON_BOUNDS[brand];
      expect(right - left, brand).toBeGreaterThan(ICON_BOX * 0.7);
      for (const { d, clip } of ICONS[brand]) {
        if (clip) continue;
        for (const [x, y] of points(d)) {
          expect(x, brand).toBeGreaterThanOrEqual(left - 0.6);
          expect(x, brand).toBeLessThanOrEqual(right + 0.6);
          expect(y, brand).toBeGreaterThanOrEqual(top - 0.6);
          expect(y, brand).toBeLessThanOrEqual(bottom + 0.6);
        }
      }
    }
  });

  it('show the ribeye of the ad: its outline closed without a kink, its rim on the cap, fewer veins than the hologram', () => {
    const { outline, edge, seam, veins } = RIBEYE;
    const turn = (i: number) => {
      const [a, b, c] = [-1, 0, 1].map((k) => outline[(i + k + outline.length) % outline.length]);
      return Math.abs(b.clone().sub(a).cross(c.clone().sub(b)) / (a.distanceTo(b) * b.distanceTo(c)));
    };
    expect(turn(0)).toBeLessThan(0.5);
    for (const p of edge) expect(p.x).toBeLessThan(-0.16);
    // a band is as wide as it is told
    const band = ribbon(seam, () => 0.1);
    expect(band).toHaveLength(seam.length * 2);
    expect(band[10].distanceTo(band[band.length - 11])).toBeCloseTo(0.1);
    expect(veins.filter(({ icon }) => icon).length).toBe(veins.length - 1);
  });
});

describe('a logo', () => {
  it('holds icon and lettering, wider than high, and each part alone is smaller', () => {
    for (const brand of BRANDS) {
      const [whole, icon, letters] = [logoBox(brand), logoBox(brand, 'icon'), logoBox(brand, 'letters')];
      expect(whole.left).toBe(icon.left);
      expect(whole.left + whole.width).toBeCloseTo(letters.left + letters.width);
      expect(whole.height).toBeGreaterThanOrEqual(Math.max(icon.height, letters.height));
      expect(logoAspect(brand), brand).toBeGreaterThan(2.5);
      expect(logoAspect(brand), brand).toBeLessThan(6.5);
    }
  });

  it("names Solar Wall Bonds in the Host's language, every other brand alike in all", () => {
    const boxes = (['en', 'de', 'es', 'fr'] as const).map((locale) => {
      setLocale(locale);
      return { bonds: logoSvg('bonds'), others: BRANDS.filter((brand) => brand !== 'bonds').map((brand) => logoSvg(brand)).join('') };
    });
    expect(boxes[1].bonds).toBe(boxes[0].bonds);
    expect(new Set(boxes.map(({ bonds }) => bonds)).size).toBe(3);
    expect(new Set(boxes.map(({ others }) => others)).size).toBe(1);
  });

  it("glows in the color of its ad's sponsor, its tubes nearly white", () => {
    expect(new Set(ADS.map((ad) => brandGlow(ad.logo))).size).toBe(ADS.length);
    expect(neonColors('#ff0000')).toEqual({ ink: '#ffbfbf', accent: '#ff4747', plate: '#06070c', meat: '#ff0000', fat: '#ffe0e0' });
  });

  it('is drawn as large as fits, in its proportions, icon and lettering at one scale', () => {
    const { width, height } = logoBox('cola');
    for (const [w, h] of [[width * 2, height * 9], [width * 9, height * 2]]) {
      const { g, calls, depth } = recorder();
      drawLogo(g, 'cola', neonColors('#ff3b3b'), 0, 0, w, h);
      expect(calls).toHaveLength(ICONS.cola.length + BRAND_LETTERS.cola.paths.length);
      expect(calls[0].scale).toBeCloseTo(2 * 1.25);
      expect(calls.at(-1)!.scale).toBeCloseTo(2 * 0.1);
      expect(depth()).toBe(1);
    }
  });

  it('cuts out what its paint has no color for, and draws a part alone', () => {
    const painted = recorder();
    drawLogo(painted.g, 'steaks', stencilColors('#ffffff'), 0, 0, 100, 100, 'icon');
    expect(painted.calls.map(({ mode }) => mode)).toEqual(['source-over', 'source-over', 'destination-out', 'destination-out']);
    const letters = recorder();
    drawLogo(letters.g, 'radio', houseColors('radio'), 0, 0, 100, 100, 'letters');
    expect(letters.calls.every(({ mode }) => mode === 'source-over')).toBe(true);
    expect(houseColors('steaks')).toMatchObject({ plate: null, meat: '#ff8a24', fat: '#fff0dc' });
    expect(logoCanvas('cola', stencilColors('#fff'), 200, 60, 'logo', 4)).toMatchObject({ width: 200, height: 60 });
  });

  it('is inline SVG without words, its cuts defined where they are used', () => {
    for (const brand of BRANDS) {
      const svg = logoSvg(brand);
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).not.toMatch(/undefined|null|NaN|<text/);
      const used = [...svg.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1]);
      expect(used).toHaveLength(ICONS[brand].filter(({ clip }) => clip).length);
      for (const id of used) expect(svg).toContain(`<clipPath id="${id}">`);
    }
  });
});

describe("a logo on the scene's things", async () => {
  vi.resetModules();
  const { canPrint, logoPaint, logoSign, propagandaTexture } = await import('./surfaces');

  it('hangs as a sign of the proportions asked for, beside or over words too', () => {
    expect(logoSign('cola').image).toMatchObject({ width: 512, height: 128 });
    expect(logoSign('cola', { aspect: 2, under: 'TASTE THE WIN' }).image).toMatchObject({ width: 512, height: 256 });
    expect(logoSign('lanes', { tint: '#ff3b3b', beside: 'ON AIR' }).image).toMatchObject({ width: 512, height: 128 });
    expect(propagandaTexture('NO WALL TOO LONG', 'LIVE · ', 'radio').image).toBeTruthy();
  });

  it('lies as paint in its own proportions, and round a can', () => {
    const { material, aspect } = logoPaint('cola', stencilColors('#ffffff'));
    expect(material.transparent).toBe(true);
    expect(Math.abs(aspect - logoAspect('cola'))).toBeLessThan(0.25);
    expect(material.map!.image).toMatchObject({ height: 128 });
    expect(canPrint(0xb80d22, 2, 2.3).image).toMatchObject({ width: 128, height: 256 });
  });
});
