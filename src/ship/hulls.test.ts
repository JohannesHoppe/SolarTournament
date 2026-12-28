import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { alienInterceptor, humanInterceptor, scrapInterceptor, showMagpie, sovereign } from './models';
import { mendedOf, platedOf } from './plating';
import { Ship } from './ship';
import { TROPHY_MARKS } from './tints';
import { emptyHangar, LEVELS, mendedStep, perksOf, STOCK, UPGRADES, type Perks } from '../game/hangar';
import type { Assets } from '../assets';
import { nodeAssets } from '../test/jobs';

/**
 * The interceptors' hulls as models.ts builds them, on a model file's engine (here the Node
 * stand-in of src/test/jobs): the hull shader writes its lines into three.js's own shader source
 * and fails loudly where a chunk it follows is missing, so a three.js that renamed one never
 * compiles a hull without its lines; and the campaign's scrap hull shows its last stage, the
 * Magpie, in place of its own paint and panels.
 */

const engine = nodeAssets().ships.human;
const HULLS = { human: humanInterceptor(engine), alien: alienInterceptor(engine), sovereign: sovereign(engine), magpie: scrapInterceptor(engine) };

/** Every material a hull draws with that writes into three.js's shaders, every plating step of a plated coat. */
function compiled(root: THREE.Object3D): THREE.Material[] {
  const materials = new Set<THREE.Material>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
      if (material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) continue;
      materials.add(material);
      for (const step of platedOf(material)?.steps ?? []) materials.add(step);
    }
  });
  return [...materials];
}

/** What three.js hands onBeforeCompile for a material: its library shader's source, chunks not yet expanded. */
function source(material: THREE.Material) {
  const lib = material instanceof THREE.MeshPhysicalMaterial ? THREE.ShaderLib.physical : material instanceof THREE.MeshStandardMaterial ? THREE.ShaderLib.standard : THREE.ShaderLib.basic;
  return { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, uniforms: {} as Record<string, THREE.IUniform> } as unknown as THREE.WebGLProgramParametersWithUniforms;
}

describe("the interceptors' hulls", () => {
  for (const [name, root] of Object.entries(HULLS)) {
    it(`${name}: every coat's shader takes three.js's chunks it follows, its fresh plates' lines on a plated coat`, () => {
      const materials = compiled(root);
      expect(materials.length).toBeGreaterThan(0);
      let plated = 0;
      for (const material of materials) {
        const shader = source(material);
        const before = shader.fragmentShader;
        material.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
        expect(shader.fragmentShader).not.toBe(before);
        if (material.userData.fresh) {
          plated++;
          // the fresh plates: their uniforms bound, and branched past on a stock hull (step 0)
          expect(shader.uniforms.plateThreshold).toBeDefined();
          expect(shader.fragmentShader).toContain('plateFresh');
          expect(shader.vertexShader).not.toBe(THREE.ShaderLib.physical.vertexShader);
          if (material.userData.platingStep === 0) expect(shader.uniforms.plateMap.value).toBeNull();
          else expect(shader.uniforms.plateMap.value).not.toBeNull();
        }
      }
      // the plating's new plates show on the two interceptors, never on the Sovereign or the Magpie (see game/hangar, hullLooks)
      if (name === 'human' || name === 'alien') expect(plated).toBeGreaterThan(0);
      else expect(plated).toBe(0);
    });
  }

  it('a chunk missing from three.js\'s source fails the hull shader instead of dropping its line', () => {
    const material = compiled(HULLS.human)[0];
    const shader = source(material);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '');
    expect(() => material.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer)).toThrow(/map_fragment/);
  });

  it('the scrap hull shows the Magpie in place of its own paint and the panels welded over its flank, and back while it is not', () => {
    const root = scrapInterceptor(engine);
    const scrap = root.getObjectByName('scrap')!;
    const magpie = root.getObjectByName('magpie')!;
    const panels = root.getObjectByName('panels')!;
    expect(scrap).toBeDefined();
    expect(magpie).toBeDefined();
    showMagpie(root, false);
    expect(scrap.visible).toBe(true);
    expect(magpie.visible).toBe(false);
    showMagpie(root, true);
    expect(scrap.visible).toBe(false);
    expect(magpie.visible).toBe(true);
    expect(panels.visible).toBe(false);
    // the stock interceptors have no stages: nothing to show
    const human = humanInterceptor(engine);
    expect(() => showMagpie(human, true)).not.toThrow();
  });

  it('a ship fitted step by step shows each upgrade\'s parts, the bolt-ons and plates of its step, and the hangar finds them to point at', () => {
    const assets = { ...nodeAssets(), ships: HULLS } as unknown as Assets;
    const ship = new Ship('host', 'Kessler', 'human', assets, true);
    const model = (ship as unknown as { model: THREE.Object3D }).model;
    for (let level = 0; level <= LEVELS; level++) {
      const hangar = emptyHangar();
      for (const upgrade of UPGRADES) hangar.levels.human[upgrade.id] = level;
      ship.outfit(perksOf(hangar, 'human', false));
      expect(ship.platingShown).toBe(level);
      for (let step = 1; step <= LEVELS; step++) {
        expect(model.getObjectByName(`radiators${step}`)!.visible, `fins ${step} at ${level}`).toBe(step === level);
        expect(model.getObjectByName(`pods${step}`)!.visible, `rack ${step} at ${level}`).toBe(step === level);
      }
      for (const upgrade of UPGRADES) expect(ship.partsOf(upgrade.id).length, `${upgrade.id} at ${level}`).toBeGreaterThan(0);
      // the coats the plating renews wear the material of its step
      for (const mesh of ship.partsOf('plating')) expect(platedOf(mesh.material)!.steps[level]).toBe(mesh.material);
    }
    // the Sovereign takes no trimmings: nothing for the tubes or the neon to point at
    const gift = new Ship('host', 'Kessler', 'sovereign', assets, true);
    gift.outfit(perksOf(emptyHangar(), 'sovereign', false));
    expect(gift.partsOf('tubes')).toEqual([]);
    expect(gift.partsOf('neon')).toEqual([]);
    expect(gift.partsOf('plating').length).toBeGreaterThan(0);
    expect(gift.platingShown).toBe(0);
  });

  it('the plating mends the hull step by step: each step a shape of its own, shared by every ship of the type, whole at the last', () => {
    const assets = { ...nodeAssets(), ships: HULLS } as unknown as Assets;
    for (const type of ['human', 'alien'] as const) {
      const [ship, other] = [0, 1].map(() => new Ship('host', 'Kessler', type, assets, true));
      const shapes = (of: Ship) => of.partsOf('plating').map((mesh) => mesh.geometry);
      const fit = (of: Ship, level: number) => {
        const hangar = emptyHangar();
        hangar.levels[type].plating = level;
        of.outfit(perksOf(hangar, type, false));
        return shapes(of);
      };
      const steps = Array.from({ length: LEVELS + 1 }, (_, level) => fit(ship, level));
      for (let level = 1; level <= LEVELS; level++) {
        expect(steps[level][0], `${type} ${level}`).not.toBe(steps[level - 1][0]);
        expect(steps[level][0].attributes.position.count).toBeGreaterThan(0);
      }
      // the other ship is still as the depot handed it out, and takes the very same shapes
      expect(shapes(other)[0]).toBe(steps[0][0]);
      expect(fit(other, 2)[0]).toBe(steps[2][0]);
      expect(mendedOf(ship.partsOf('plating')[0].material)).toBeDefined();
    }
  });

  it('Lot 7731 heals as the campaign fits it: its flank closed, then a step for each step of its plating', () => {
    expect(mendedStep('magpie', { ...STOCK, bareFlank: true })).toBe(0);
    expect(mendedStep('magpie', { ...STOCK, bareFlank: false })).toBe(1);
    expect(mendedStep('magpie', { ...STOCK, bareFlank: false, damage: 0.93 })).toBe(2);
    expect(mendedStep('magpie', { ...STOCK, bareFlank: false, damage: 0.79 })).toBe(LEVELS);
    expect(mendedStep('human', { ...STOCK, damage: 0.86 })).toBe(2);
  });

  it('the scrap hull fitted as the campaign goes: Pim\'s welds, the old livery, the flank\'s panels, at last the Magpie', () => {
    const assets = { ...nodeAssets(), ships: HULLS } as unknown as Assets;
    const lot = new Ship('host', 'Kessler', 'magpie', assets, true);
    const model = (lot as unknown as { model: THREE.Object3D }).model;
    const stage = (perks: Partial<Perks>) => {
      lot.outfit({ ...STOCK, ...perks });
      return { patches: model.getObjectByName('patches')!.visible, livery: model.getObjectByName('livery')!.visible, panels: model.getObjectByName('panels')!.visible, magpie: model.getObjectByName('magpie')!.visible };
    };
    expect(stage({ bareFlank: true })).toEqual({ patches: false, livery: false, panels: false, magpie: false });
    expect(stage({ bareFlank: false, patched: true, stripped: true })).toEqual({ patches: true, livery: true, panels: true, magpie: false });
    expect(stage({ bareFlank: false, patched: true, stripped: true, magpie: true }).magpie).toBe(true);
    // the plating points at the hull it shows: the Magpie's, never the scrap paint under it
    for (const mesh of lot.partsOf('plating')) {
      let shown = true;
      for (let o: THREE.Object3D | null = mesh; o && o !== model; o = o.parent) shown &&= o.visible;
      expect(shown).toBe(true);
    }
  });

  it('a Host\'s ship wears the tint it is given, a trophy always its own mark; the trim shows only near enough to be seen', () => {
    const assets = { ...nodeAssets(), ships: HULLS } as unknown as Assets;
    const ship = new Ship('host', 'Kessler', 'human', assets, true);
    ship.setTint('#ff00aa');
    expect(ship.tint).toBe('#ff00aa');
    expect(ship.color.getHexString()).toBe('ff00aa');
    for (const type of ['sovereign', 'magpie'] as const) {
      const trophy = new Ship('host', 'Kessler', type, assets, true);
      trophy.setTint('#ff00aa');
      expect(trophy.tint).toBe(TROPHY_MARKS[type]!.tint);
      expect(trophy.trophy).toBe(TROPHY_MARKS[type]);
    }
    expect(ship.trophy).toBeNull();
    // a neon trim fitted: its stripes drawn within 2 km of the camera, left out beyond
    const hangar = emptyHangar();
    hangar.levels.human.neon = 1;
    ship.outfit(perksOf(hangar, 'human', false));
    const trim = (ship as unknown as { trim: { group: THREE.Object3D } }).trim.group;
    ship.seenFrom(new THREE.Vector3(30000, 0, 0), 900);
    expect(trim.visible).toBe(true);
    ship.seenFrom(new THREE.Vector3(50000, 0, 0), 900);
    expect(trim.visible).toBe(false);
  });

  it('every hull keeps the model file\'s collider, which gives the hit radius every ship shares', () => {
    const colliderOf = (root: THREE.Object3D) => {
      const colliders: THREE.Object3D[] = [];
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        if (o.userData.collider) colliders.push(o);
      });
      expect(colliders).toHaveLength(1);
      return new THREE.Box3().setFromObject(colliders[0]);
    };
    const original = colliderOf(engine);
    for (const [name, root] of Object.entries(HULLS)) expect(colliderOf(root).equals(original), name).toBe(true);
  });
});
