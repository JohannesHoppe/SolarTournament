import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LAMP_TAPS } from './lampshadow';

describe('a lamp’s shadow', () => {
  it('is read on rings about the middle, evenly to every side, no tap twice', () => {
    expect(LAMP_TAPS).toHaveLength(18);
    const [x, y] = [0, 1].map((k) => LAMP_TAPS.reduce((sum, tap) => sum + tap[k], 0));
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeCloseTo(0, 9);
    const far = LAMP_TAPS.map(([u, v]) => Math.sqrt(u * u + v * v));
    for (const r of far.slice(0, 12)) expect(r).toBeCloseTo(1, 9);
    for (const r of far.slice(12)) expect(r).toBeCloseTo(0.5, 9);
    expect(new Set(LAMP_TAPS.map(([u, v]) => `${u.toFixed(3)} ${v.toFixed(3)}`)).size).toBe(18);
  });

  it('takes the place of three.js’s own reading wherever a spotlight’s map is read', () => {
    const chunks = THREE.ShaderChunk as Record<string, string>;
    for (const chunk of ['lights_fragment_begin', 'shadowmask_pars_fragment']) {
      expect(chunks[chunk]).toContain('getLampShadow( spotShadowMap[ i ]');
      expect(chunks[chunk]).not.toContain(' getShadow( spotShadowMap');
    }
    expect(chunks.shadowmap_pars_fragment.match(/float getLampShadow/g)).toHaveLength(1);
  });
});
