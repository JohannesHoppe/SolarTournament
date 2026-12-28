import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GLINT_BY_ROUGHNESS, installSkylight, METAL_IN_SKYLIGHT } from './skylight';

/**
 * Nothing glows but a lamp, neon, what is hot, and a room lit by its own lamps: the only files
 * that may give a material light of its own, how many times, and what shines there.
 */
const SHINING: Record<string, readonly [number, string]> = {
  'game/fleet.ts': [1, 'the radiators, hot'],
  'ship/models.ts': [1, 'the radiators’ glow and the flip paint’s neon'],
  'view/showcase.ts': [2, 'the pad’s azure vents and its lamps'],
  'world/ballroom.ts': [2, 'the ball’s floor and walls in the light of its chandeliers'],
  'world/barge.ts': [1, 'the radiators, hot'],
  'world/cruiser.ts': [1, 'the hangars’ walls in the light of their lamps'],
  'world/gates.ts': [1, 'the coils, hot'],
  'world/highball.ts': [1, 'the hotel’s lit rooms behind the glass'],
  'world/nozzle.ts': [1, 'an idling drive’s throat, hot'],
  'world/patience.ts': [1, 'the radiators, hot'],
  'world/powercore.ts': [1, 'the core’s heart and windings, hot'],
  'world/wrecks.ts': [2, 'torn edges, red-hot'],
};

/** The TypeScript files under `dir`, tests left out, as paths from src. */
const sources = (dir: string): string[] =>
  readdirSync(join('src', dir), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sources(join(dir, entry.name)) : entry.name.endsWith('.ts') && !entry.name.includes('.test.') ? [join(dir, entry.name)] : [],
  );

describe('light on things', () => {
  it('no material glows but lamps, neon, what is hot and rooms with lamps in them', () => {
    const found = Object.fromEntries(
      sources('.')
        .map((file) => [file, readFileSync(join('src', file), 'utf8').match(/\bemissive: |\.emissive\.set\w*\(/g)?.length ?? 0] as const)
        .filter(([, count]) => count > 0),
    );
    expect(found).toEqual(Object.fromEntries(Object.entries(SHINING).map(([file, [count]]) => [file, count])));
  });
  it('only ice, frost and a sea may dazzle: every other glint is bounded by its roughness', () => {
    installSkylight();
    expect(THREE.ShaderChunk.lights_fragment_end.split(GLINT_BY_ROUGHNESS)).toHaveLength(2);
    expect(sources('.').filter((file) => /#define DAZZLES\n|DAZZLES: ''/.test(readFileSync(join('src', file), 'utf8'))).sort()).toEqual(['world/frost.ts', 'world/ice.ts', 'world/kraken.ts']);
    // the names it reads are three.js's own
    expect(THREE.ShaderChunk.lights_physical_pars_fragment).toContain('float clearcoatRoughness');
    expect(THREE.ShaderChunk.lights_physical_pars_fragment).toContain('vec3 clearcoatSpecularDirect');
  });
  it('metal takes the sky’s light, put in once', () => {
    installSkylight();
    installSkylight();
    expect(THREE.ShaderChunk.lights_fragment_end.split(METAL_IN_SKYLIGHT)).toHaveLength(2);
    // the names it reads are three.js's own
    const lit = THREE.ShaderLib.physical.fragmentShader;
    for (const chunk of ['metalnessmap_fragment', 'lights_fragment_begin', 'lights_fragment_end']) expect(lit).toContain(`#include <${chunk}>`);
    expect(THREE.ShaderChunk.metalnessmap_fragment).toContain('float metalnessFactor');
    expect(THREE.ShaderChunk.lights_fragment_begin).toContain('vec3 irradiance');
  });
});
