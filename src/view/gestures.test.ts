import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Randomizer } from '../random';
import * as THREE from 'three';
import { asin } from '../detmath';
import { Blink, MOTIONS, Mouth, Regard, roleOf, Stir, SEATED, seatDrop, stooped } from './gestures';
import { planOf } from '../campaign/scenes';

/** The JSON chunk of a binary glTF in public/assets/people. */
function gltf(name: string): { nodes: { name?: string; translation?: number[] }[]; animations?: { name: string; channels: { target: { path: string } }[] }[]; skins?: unknown[]; materials?: { name: string }[] } {
  const data = readFileSync(`public/assets/people/${name}.glb`);
  return JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8'));
}

describe('the people moving in a scene in person', () => {
  it('talks while speaking, listens while another speaks, and stands about in silence', () => {
    expect(roleOf('rask', 'rask')).toBe('talk');
    expect(roleOf('hedda', 'rask')).toBe('listen');
    expect(roleOf('hedda', null)).toBe('idle');
  });

  it('finds every motion a person takes among the shared motions, each turning bones and nothing else', () => {
    const animations = gltf('moves').animations ?? [];
    const names = new Set(animations.map((a) => a.name));
    for (const [who, motions] of Object.entries(MOTIONS)) for (const clip of Object.values(motions)) expect(names.has(clip), `${who}: ${clip}`).toBe(true);
    for (const animation of animations) {
      expect(animation.channels.length).toBeGreaterThan(20);
      for (const channel of animation.channels) expect(channel.target.path).toBe('rotation');
    }
  });

  it('has a map of its own for every part of a figure: two of one name are one picture, a tool belt’s laid over the shirt', () => {
    const figures = readdirSync('public/assets/people').filter((file) => file.endsWith('.glb'));
    expect(figures.length).toBeGreaterThan(20);
    for (const file of figures) {
      // Blender numbers a name it was given twice (`_body.001`)
      const twice = (gltf(file.slice(0, -4)).materials ?? []).map(({ name }) => name).filter((name) => /\.\d{3}$/.test(name));
      expect(twice, file).toEqual([]);
    }
  });

  it('finds every silent one’s figure, a dancer’s rigged with its dance among the shared motions, a posed one with how it stands about', () => {
    const names = new Set((gltf('moves').animations ?? []).map((a) => a.name));
    for (const scene of ['ballroom', 'gullet', 'table', 'wren'] as const) {
      for (const { figure, motion, cast } of planOf(scene).extras ?? []) {
        if (cast) continue;
        const doc = gltf(`extra-${figure}`);
        if (motion) {
          expect(names.has(motion), `${figure}: ${motion}`).toBe(true);
          expect(doc.skins?.length, figure).toBe(1);
        } else {
          expect(doc.skins ?? [], figure).toHaveLength(0);
          expect(doc.nodes.some((n) => typeof (n as { extras?: { idle?: string } }).extras?.idle === 'string'), `${figure}: idle`).toBe(true);
        }
      }
    }
  });

  it('gives every person met in the flesh a rigged figure with the jaw and lids the game moves', () => {
    // the double and Spare without his helmet are one figure: the face every clone of the Host has
    for (const who of [...Object.keys(MOTIONS).filter((who) => who !== 'double'), 'bare']) {
      const doc = gltf(who);
      const bones = new Set(doc.nodes.map((n) => n.name));
      expect(doc.skins?.length, who).toBe(1);
      for (const bone of ['Bip01 Pelvis', 'Bip01 Head', 'Bip01 MJaw', 'Bip01 LEyeBlinkTop', 'Bip01 REyeBlinkTop']) expect(bones.has(bone), `${who}: ${bone}`).toBe(true);
    }
  });

  it('bows a stooped figure’s back in every motion and leaves everyone else’s as it is', () => {
    const figure = new THREE.Group();
    const [hips, spine] = [new THREE.Object3D(), new THREE.Object3D()];
    hips.name = 'Bip01';
    spine.name = 'Bip01_Spine';
    // the hips turned as the figures' are: the axis across the body is not the bone's own x
    hips.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);
    figure.add(hips.add(spine));
    figure.updateMatrixWorld(true);
    const clip = new THREE.AnimationClip('stand', 1, [new THREE.QuaternionKeyframeTrack('Bip01_Spine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]), new THREE.QuaternionKeyframeTrack('Bip01_Head.quaternion', [0], [0, 0, 0, 1])]);
    expect(stooped(clip, figure)).toBe(clip);
    hips.userData.stoop = JSON.stringify({ Bip01_Spine: 30 });
    const bent = stooped(clip, figure);
    expect(bent.tracks[1]).toBe(clip.tracks[1]);
    spine.quaternion.fromArray(bent.tracks[0].values, 4);
    figure.updateMatrixWorld(true);
    // what pointed up now leans forward (+z) by half its length, and neither left nor right
    const up = new THREE.Vector3(1, 0, 0).applyQuaternion(spine.getWorldQuaternion(new THREE.Quaternion()));
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(0.866, 3);
    expect(up.z).toBeCloseTo(0.5);
    expect(Array.from(clip.tracks[0].values)).toEqual([0, 0, 0, 1, 0, 0, 0, 1]);
  });

  it('moves the jaw only while speaking, open and shut by syllables, and shuts it after', () => {
    const random = new Randomizer(3);
    const mouth = new Mouth();
    const openings: number[] = [];
    for (let i = 0; i < 300; i++) openings.push(mouth.step(1 / 60, true, () => random.nextFloat()));
    expect(Math.max(...openings)).toBeGreaterThan(0.5);
    expect(Math.min(...openings.slice(60))).toBeLessThan(0.2);
    let open = 1;
    for (let i = 0; i < 60; i++) open = mouth.step(1 / 60, false, () => random.nextFloat());
    expect(open).toBeLessThan(0.01);
  });

  it('blinks every two to six seconds, each blink shut for a moment and open again', () => {
    const random = new Randomizer(4);
    const blink = new Blink(() => random.nextFloat());
    const shut: number[] = [];
    let last = -1;
    for (let i = 0; i < 60 * 60; i++) {
      const closed = blink.step(1 / 60, () => random.nextFloat());
      if (closed > 0.9 && i - last > 30) {
        shut.push(i / 60);
        last = i;
      }
    }
    expect(shut.length).toBeGreaterThanOrEqual(10);
    expect(shut.length).toBeLessThanOrEqual(30);
    for (let k = 1; k < shut.length; k++) expect(shut[k] - shut[k - 1]).toBeGreaterThan(1.9);
  });

  /** A figure at rest with a neck and a head on it, facing +z, its head 1.6 m up; and which way the head looks. */
  const looker = (bowed: number) => {
    const [figure, neck, head] = [new THREE.Group(), new THREE.Object3D(), new THREE.Object3D()];
    neck.name = 'Bip01_Neck';
    head.name = 'Bip01_Head';
    neck.position.y = 1.5;
    head.position.y = 0.1;
    // bones as the figures have them: their own axes lie anyhow
    neck.quaternion.set(0.5, 0.5, 0.5, 0.5);
    figure.add(neck.add(head));
    figure.updateMatrixWorld(true);
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()).invert());
    const regard = new Regard(figure);
    // the motion holds the neck bowed forward
    const motion = neck.quaternion.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), bowed));
    neck.quaternion.copy(motion);
    const looks = () => ahead.clone().applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
    const settle = (eyes: THREE.Vector3) => {
      for (let i = 0; i < 300; i++) {
        regard.release();
        neck.quaternion.copy(motion);
        regard.meet(eyes, 1 / 60);
      }
      return new THREE.Vector3(0, 1.6, 0).sub(eyes).negate().normalize().dot(looks());
    };
    return { looks, settle };
  };

  it('looks at the clone over whatever its motion does with its head, and comes back from it', () => {
    const { looks, settle } = looker(0.7);
    regardBowed(looks());
    expect(settle(new THREE.Vector3(0.6, 1.6, 2))).toBeGreaterThan(0.95);
    // someone walked round behind it is let go of: the head goes back to what the motion does
    settle(new THREE.Vector3(0.1, 1.6, -3));
    regardBowed(looks());
  });

  it('comes round to somebody else softly and the shorter way, never in one jump', () => {
    const figure = new THREE.Group(), neck = new THREE.Object3D(), head = new THREE.Object3D();
    neck.name = 'Bip01_Neck';
    head.name = 'Bip01_Head';
    figure.add(neck.add(head));
    const regard = new Regard(figure);
    const look = (eyes: THREE.Vector3) => {
      regard.release();
      regard.meet(eyes, 1 / 60);
      const way = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
      return asin(way.x);
    };
    for (let i = 0; i < 300; i++) look(new THREE.Vector3(-3, 0, 3));
    let last = look(new THREE.Vector3(-3, 0, 3)), fastest = 0;
    const from = last, steps: number[] = [];
    for (let i = 0; i < 60; i++) {
      const now = look(new THREE.Vector3(3, 0, 3));
      steps.push(now - last);
      fastest = Math.max(fastest, Math.abs(now - last));
      last = now;
    }
    expect(from).toBeLessThan(-0.6);
    expect(last).toBeGreaterThan(0.6);
    // some 90° over half a second: it sets out slowly, and never turns past where it goes
    expect(steps[0]).toBeLessThan(fastest / 3);
    expect(fastest).toBeLessThan(0.12);
    expect(Math.min(...steps)).toBeGreaterThan(-1e-3);
  });

  const regardBowed = (looks: THREE.Vector3) => {
    expect(looks.x).toBeCloseTo(0, 2);
    expect(looks.y).toBeLessThan(-0.6);
  };

  it('sits down onto the seat: the hip comes down from its standing height, since the motions turn joints alone', () => {
    for (const name of Object.values(SEATED)) {
      const motion = gltf('moves').animations!.find((a) => a.name === name)!;
      expect(motion.channels.every((c) => c.target.path === 'rotation'), name).toBe(true);
    }
    for (const who of ['spare', 'bare', 'fresh']) {
      const hip = new THREE.Object3D();
      hip.name = 'Bip01';
      hip.position.fromArray(gltf(who).nodes.find((n) => n.name === 'Bip01')!.translation!);
      const figure = new THREE.Group().add(hip);
      expect(seatDrop(figure), who).toBeGreaterThan(0.6);
      expect(hip.position.y - seatDrop(figure), who).toBeCloseTo(0.1, 6);
    }
    expect(seatDrop(new THREE.Group())).toBe(0);
  });

  it('keeps every head a little in motion, slowly, more so while it talks, and nods with its words', () => {
    const lived = (role: 'idle' | 'talk') => {
      let dice = 0.3;
      const stir = new Stir(() => (dice = (dice * 7.13 + 0.17) % 1));
      let [most, quickest, way, deepest] = [0, 0, 0, 0];
      let last = { ...stir.step(1 / 60, role) };
      for (let i = 0; i < 60 * 60; i++) {
        const now = { ...stir.step(1 / 60, role) };
        const moved = Math.abs(now.yaw - last.yaw) + Math.abs(now.pitch - last.pitch) + Math.abs(now.roll - last.roll);
        most = Math.max(most, Math.abs(now.yaw), Math.abs(now.pitch), Math.abs(now.roll));
        [quickest, way, deepest] = [Math.max(quickest, moved * 60), way + moved, Math.max(deepest, now.pitch)];
        last = now;
      }
      return { most, quickest, way, deepest };
    };
    const [idle, talk] = [lived('idle'), lived('talk')];
    // never still, never more than some 10°, never a jerk
    expect(idle.way).toBeGreaterThan(2);
    expect(talk.way).toBeGreaterThan(idle.way * 1.4);
    expect(talk.deepest).toBeGreaterThan(idle.deepest + 0.03);
    for (const { most, quickest } of [idle, talk]) {
      expect(most).toBeLessThan(0.18);
      expect(quickest).toBeLessThan(1.2);
    }
  });

  it('turns the head out of its gaze and back to what the motion does', () => {
    const figure = new THREE.Object3D();
    const [neck, head] = ['Bip01_Neck', 'Bip01_Head'].map((name) => Object.assign(new THREE.Bone(), { name }));
    figure.add(neck);
    neck.add(head);
    figure.updateMatrixWorld(true);
    const regard = new Regard(figure);
    regard.meet(new THREE.Vector3(0, 0, 5), 1 / 60);
    regard.stir({ yaw: 0, pitch: 0.1, roll: 0 });
    // a nod looks down
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())).y).toBeCloseTo(-0.1, 2);
    regard.release();
    expect(head.quaternion.x).toBeCloseTo(0, 6);
  });
});
