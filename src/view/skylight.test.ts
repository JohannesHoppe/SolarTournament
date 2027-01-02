import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GLINT_BY_ROUGHNESS, installSkylight, METAL_IN_SKYLIGHT, NO_ENDLESS_LIGHT } from './skylight';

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
  'world/restaurant.ts': [1, 'the candles’ wax, their flames shining through it'],
  'world/wrecks.ts': [2, 'torn edges, red-hot'],
};

/**
 * What takes no light in a room and so looks lit by itself, by the file in src/world and how many
 * such materials it makes: lamps, neon, screens, windows. A label, a photograph, a badge or a
 * sheet of paper is none of them: it takes a material the room's lamps light.
 */
const UNLIT: Record<string, readonly [number, string]> = {
  bunk: [3, 'the laptop’s screen, the bulbs, the shade behind the photographs'],
  cellar: [3, 'the couches’ screens, the lever’s lamp, a bulb'],
  claimhut: [6, 'the lamps’ tubes and bulbs, the lock’s light, the running light, plates cut red-hot'],
  clutter: [2, 'a console’s screen; what only marks the time of a spark'],
  couches: [5, 'the lamps, the vitals’ screens, the couches’ lit numbers, the signs'],
  cover: [1, 'the candles’ flames'],
  dinner: [3, 'the lava, the lamps, what is alight'],
  galley: [2, 'the lamp, the rota’s screen'],
  gullet: [3, 'the bulbs, the neon'],
  hall: [1, 'the bulbs of the chandeliers'],
  hearth: [4, 'the stove’s fire and the bulbs, the lamp’s shade of cloth they shine through, the night in the porthole, the radio’s screen'],
  held: [1, 'a tablet’s screen'],
  holdup: [5, 'the drone’s ring light, the ON AIR sign, its level, the bulbs'],
  lastpost: [2, 'the neon, a pilot light'],
  luminaire: [1, 'the bulbs'],
  notice: [2, 'the bulb, the screen'],
  office: [4, 'the tubes and bulbs, the screens, the neon'],
  onepage: [2, 'the displays, the bulb'],
  otherboot: [1, 'the bulb'],
  party: [3, 'the colored bulbs and the candle, their halos, a sign'],
  printpoint: [4, 'the lamps, the berth’s screen, the logo, the contract’s screen'],
  printroom: [3, 'the lamps, the counts’ screens, the logo'],
  rehearsal: [4, 'the spot’s lamp, the prompter’s lines, a lamp’s face, the logo'],
  restaurant: [2, 'the neon line, the flames'],
  rollcall: [1, 'the bulbs'],
  seaview: [5, 'the painted view lit from behind, the lamps, a fuse’s glow, a bulb and its filament'],
  shelf: [1, 'the ON AIR light'],
  shift: [2, 'the lamps, the tally’s screen'],
  soldout: [1, 'the neon'],
  stall: [3, 'the bulb, a cold tube, the market’s neon'],
  tubelamp: [1, 'the tube'],
  tugbridge: [2, 'the lamp, the console’s screens'],
  vacant: [2, 'the light troughs, the logo'],
  warmhands: [5, 'the ball’s spots on the walls, the neon and its strips, the charge lamps'],
  weldbay: [1, 'the helmet’s lamp'],
  wren: [4, 'the night in the porthole, the messages’ screen, the lamp and its light through the ice'],
};
/** What rooms are fitted with besides their own files. */
const FITTINGS = ['clutter', 'held', 'shelf', 'luminaire', 'tubelamp', 'tugbridge'];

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
  it('nothing in a room stands out of its light but lamps, neon, screens and windows', () => {
    const found = Object.fromEntries(
      sources('world')
        .map((file) => [file.slice('world/'.length, -'.ts'.length), readFileSync(join('src', file), 'utf8')] as const)
        .filter(([name, text]) => /\bhangLamps\(/.test(text) || FITTINGS.includes(name))
        .map(([name, text]) => [name, text.match(/new THREE\.MeshBasicMaterial\(/g)?.length ?? 0] as const)
        .filter(([, count]) => count > 0),
    );
    expect(found).toEqual(Object.fromEntries(Object.entries(UNLIT).map(([name, [count]]) => [name, count])));
  });
  it('only ice, frost and a sea may dazzle: every other glint is bounded by its roughness', () => {
    installSkylight();
    expect(THREE.ShaderChunk.lights_fragment_end.split(GLINT_BY_ROUGHNESS)).toHaveLength(2);
    // and what is no number ends before the picture, in lit and unlit materials alike
    expect(THREE.ShaderChunk.opaque_fragment.split(NO_ENDLESS_LIGHT)).toHaveLength(2);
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
