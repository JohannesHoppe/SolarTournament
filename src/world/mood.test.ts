import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ARENAS, FIGHT_WORLDS, PLACES, RACE_WORLDS } from './arenas';
import { LIGHT_BAND, MOST_FILL, MOST_LIFT, MOST_SATURATION, MOST_TINT, sunIn } from './light';
import { MAX_NEBULAE, CLOUD_SHAPES } from './nebula';
import { GradedOutputPass, gradeColor } from '../view/grade';

/** The HUD's colors the world must never swallow (see CLAUDE.md, Colors): the action orange, the azure glow and its readable text. */
const ORANGE = 0xff9d00;
const AZURE = [0x0062ff, 0x4d91ff];

const hsl = (hex: number, arena?: (typeof ARENAS)[number]) => {
  const color = new THREE.Color(hex);
  // graded, and clamped as the screen clamps it; seen as the screen shows it
  if (arena) gradeColor(arena.mood.grade, color);
  color.setRGB(THREE.MathUtils.clamp(color.r, 0, 1), THREE.MathUtils.clamp(color.g, 0, 1), THREE.MathUtils.clamp(color.b, 0, 1));
  return color.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
};

/** The angle between two hues (0..1 around the circle), in degrees. */
const hueGap = (a: number, b: number) => {
  const gap = Math.abs(a - b) % 1;
  return Math.min(gap, 1 - gap) * 360;
};

/** The places that leave the game's one light, each in what and why. */
const LIT_OTHERWISE: Readonly<Record<string, string>> = {
  'valhalla sun': 'fought over deep in its gorges: a brighter sun on the ice sets off their shade',
  'valhalla fill': 'pilots fight in the gorges’ shade, under Jupiter',
  'callisto fill': 'Jupiter stands bright over it and lights its shadows',
  'miranda fill': 'Uranus stands over the cliff and lights its shade',
  'venus lift': 'thick air all round scatters the light into every shadow',
};

describe('the one light of the game', () => {
  const places = [...ARENAS, ...RACE_WORLDS, ...FIGHT_WORLDS, ...PLACES];
  const luma = (hex: number) => {
    const c = new THREE.Color(hex);
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  };
  it('holds in every place, tournament and story alike, but where a place says why not', () => {
    const left = new Set<string>();
    for (const { id, sun, sunlight, mood } of places) {
      const hold = (what: string, kept: boolean, seen: number) => {
        if (kept) return;
        expect(LIT_OTHERWISE[`${id} ${what}`], `${id} ${what}: ${seen}`).toBeDefined();
        left.add(`${id} ${what}`);
      };
      const share = sun.intensity / sunIn(sunlight);
      hold('sun', share >= LIGHT_BAND[0] && share <= LIGHT_BAND[1], share);
      hold('saturation', mood.grade.saturation <= MOST_SATURATION, mood.grade.saturation);
      hold('tint', mood.grade.gain.every((g) => Math.abs(g - 1) <= MOST_TINT + 1e-9), Math.max(...mood.grade.gain));
      hold('lift', Math.max(...mood.grade.lift) <= MOST_LIFT, Math.max(...mood.grade.lift));
      const fill = (mood.ambient * luma(mood.sky)) / sun.intensity;
      hold('fill', fill <= MOST_FILL, fill);
    }
    // a reason nobody needs is struck out
    expect([...left].sort()).toEqual(Object.keys(LIT_OTHERWISE).sort());
  });
});

describe('arena moods', () => {
  it('the grade never leaves a channel below zero, whatever the saturation (the screen encoding raises to a power)', () => {
    for (const arena of ARENAS) {
      const color = gradeColor(arena.mood.grade, new THREE.Color(0.958, 0.005, 0.007));
      expect(Math.min(color.r, color.g, color.b)).toBeGreaterThanOrEqual(0);
    }
    const oversaturated = gradeColor({ gain: [1, 1, 1], lift: [0, 0, 0], saturation: 1.5 }, new THREE.Color(0.958, 0.005, 0.007));
    expect(oversaturated.g).toBeGreaterThanOrEqual(0);
    expect(new GradedOutputPass().material.fragmentShader).toContain('max(graded * gradeGain + gradeLift * (1.0 - graded), 0.0)');
  });

  it('every arena has a mood of its own', () => {
    const grades = new Set(ARENAS.map((arena) => JSON.stringify(arena.mood.grade)));
    const skies = new Set(ARENAS.map((arena) => arena.mood.sky));
    expect(grades.size).toBe(ARENAS.length);
    expect(skies.size).toBe(ARENAS.length);
  });

  it('keeps its nebulae few and its clouds known', () => {
    for (const arena of ARENAS) {
      expect(arena.mood.nebulae.length).toBeLessThanOrEqual(MAX_NEBULAE);
      for (const nebula of arena.mood.nebulae) expect(nebula.shape).toBeLessThan(CLOUD_SHAPES);
    }
  });

  it("leaves the HUD's orange and azure their hue and four fifths of their color at least", () => {
    for (const arena of ARENAS) {
      for (const hex of [ORANGE, ...AZURE]) {
        const before = hsl(hex);
        const after = hsl(hex, arena);
        expect(hueGap(before.h, after.h), `${arena.id} ${hex.toString(16)}`).toBeLessThan(8);
        expect(after.s, `${arena.id} ${hex.toString(16)}`).toBeGreaterThan(before.s * 0.8);
      }
      // and the two stay far apart
      expect(hueGap(hsl(ORANGE, arena).h, hsl(AZURE[0], arena).h)).toBeGreaterThan(150);
    }
  });

  it('sinks what lies in half light towards the dark, grey rock more than neon, and leaves what is bright', () => {
    const plain = { gain: [1, 1, 1], lift: [0, 0, 0], saturation: 1 } as const;
    const light = (r: number, g: number, b: number) => gradeColor(plain, new THREE.Color(r, g, b)).r / r;
    expect(light(0.05, 0.05, 0.05)).toBeLessThan(0.7);
    expect(light(0.05, 0.05, 0.05)).toBeLessThan(light(0.2, 0.2, 0.2));
    expect(light(0.6, 0.6, 0.6)).toBe(1);
    // a shadow keeps what it shows, and nothing brighter ever comes out darker than something dimmer
    expect(light(0.004, 0.004, 0.004)).toBeGreaterThan(0.95);
    let last = 0;
    for (let l = 0.0005; l < 1; l *= 1.05) {
      const now = l * light(l, l, l);
      expect(now).toBeGreaterThan(last);
      last = now;
    }
    expect(light(0.05, 0.02, 0)).toBeCloseTo(1);
    const pass = new GradedOutputPass();
    pass.setOutside(false);
    expect(pass.uniforms.gradeContrast.value).toBe(0);
    pass.setOutside(true);
    expect(pass.uniforms.gradeContrast.value).toBeGreaterThan(0);
  });

  it('grades in the output pass itself', () => {
    const pass = new GradedOutputPass();
    expect(pass.material.fragmentShader).toContain('gradeSaturation');
    pass.set(ARENAS[0].mood.grade);
    expect(pass.uniforms.gradeGain.value.toArray()).toEqual([...ARENAS[0].mood.grade.gain]);
  });
});
