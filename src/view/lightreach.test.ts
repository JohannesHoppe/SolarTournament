import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { reachedOnly } from './lightreach';

const chunk = THREE.ShaderChunk.lights_fragment_begin;

describe('a light costs only the pixels it reaches', () => {
  it('asks in every loop over lights whether the light arrives, before its reflection is reckoned', () => {
    const reckoned = chunk.match(/RE_Direct\( directLight,/g)!;
    expect(reckoned.length).toBeGreaterThanOrEqual(3);
    expect(chunk.match(/if \( directLight\.visible \) RE_Direct\( directLight,/g)).toHaveLength(reckoned.length);
    // once is enough
    expect(reachedOnly(chunk)).toBe(chunk);
  });

  it('three.js says of a lamp past its reach, outside its cone or switched off that it does not arrive', () => {
    const says = THREE.ShaderChunk.lights_pars_begin;
    for (const info of ['getPointLightInfo', 'getSpotLightInfo']) {
      const body = says.slice(says.indexOf(`void ${info}`));
      expect(body.slice(0, body.indexOf('#endif'))).toContain('light.visible = ( light.color != vec3( 0.0 ) );');
    }
  });
});
