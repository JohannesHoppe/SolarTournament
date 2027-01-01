import * as THREE from 'three';
import { sin } from '../detmath';
import { setFromEuler } from '../detthree';
import { Randomizer } from '../random';
import { between } from '../view/film';
import { placed, roomSteel } from './fittings';
import { glow } from './holdup';
import { hangLamps, type Lamp } from './lamps';
import { load } from './load';
import { patience } from './patience';
import { CONSOLE_GLOW, tugBridge } from './tugbridge';

/**
 * Patience at the Ninth, where chapter 18 begins (docs/campaign/STORY.md, "How a chapter begins"):
 * she comes in over the hole's glowing disk; over her bow there is no sea. Hedda says so on the
 * bridge, the disk's light going over her face. A block of the Feeders' ice falls past and goes up
 * as a spark. And there is mail for this place aboard.
 *
 * In the arena's own frame, the hole in its middle; what moves is a function of the film's time.
 */
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** What happens when (s of the film): Pim asks; the picture from over her bow; Hedda on the bridge; her answer; the ice; Patience head on; the mail; the end. */
export const THE_SEA = 3;
export const OVER_BOW = 3.4;
export const ON_BRIDGE = 6.6;
export const NO_SEA = 7.2;
export const ICE = 12;
export const HEAD_ON = 17;
export const MAIL = 17.8;
export const NINTH_SECONDS = 23;

/** Patience's way (units; at 90 m/s, her bow along -x): over the disk, past the hole at its near side. */
const SPEED = 1800;
export const patienceAt = (time: number, out = new THREE.Vector3()) => out.set(58000 - SPEED * time, 10500, 9000);

/** The block of ice (units: some 60 m), falling towards the hole into the disk: where it is, and how much of it has caught fire. */
const FALLS_FROM = v(33000, 9500, 33000);
const FALLS_TO = v(19000, 0, 12500);
export function iceAt(time: number): { at: THREE.Vector3; burns: number } {
  const share = Math.max(0, Math.min(1, (time - ICE) / 3.6));
  // the faster the nearer
  const way = share * share * (0.4 + 0.6 * share);
  return { at: FALLS_FROM.clone().lerp(FALLS_TO, way), burns: between(time, ICE + 2.6, ICE + 3.6) };
}

const over = patienceAt(OVER_BOW);
const ahead = patienceAt(HEAD_ON);
/** The bridge she stands on: a room of its own high over the arena, its window towards the hole (-x); a point of the room there. */
const BRIDGE = v(30000, 60000, 0);
export const onBridge = (x: number, y: number, z: number) => v(BRIDGE.x - x, BRIDGE.y + y, BRIDGE.z - z);
export const HEDDA_AT = onBridge(4, 0, 3);
/** The light through the window at `time` (the room's own frame): the disk going by outside as she turns her ship. */
const lightFrom = (time: number) => v(150, 30, -70 + 95 * between(time, ON_BRIDGE - 0.5, ICE));

/** The film's cameras: beside her as she comes in, the hole ahead of her; riding along behind her bridge, the hole over her bow; Hedda's face; beside the falling ice; and before her, nothing behind her but the dark. */
export const NINTH_EYES: readonly { seconds: number; from: THREE.Vector3; to?: THREE.Vector3; at: THREE.Vector3; atTo?: THREE.Vector3 }[] = [
  { seconds: OVER_BOW, from: v(64000, 16000, 35000), at: v(38400, 8400, 4200) },
  { seconds: ON_BRIDGE - OVER_BOW, from: over.clone().add(v(-2600, 2500, 1500)), to: over.clone().add(v(-2600 - SPEED * (ON_BRIDGE - OVER_BOW), 2500, 1500)), at: v(0, 2500, 0) },
  { seconds: ICE - ON_BRIDGE, from: onBridge(26, 33, -10), at: onBridge(4, 31, 3) },
  { seconds: HEAD_ON - ICE, from: v(37500, 12500, 38500), at: v(17000, 1500, 9000) },
  { seconds: NINTH_SECONDS - HEAD_ON, from: ahead.clone().add(v(-14500, -1700, 5600)), at: ahead.clone().add(v(-3000, 300, 0)) },
];

/** The bridge's own lamp, dim; and the disk's light through the window. */
const LAMPS: readonly Lamp[] = [
  { at: [24, 49, -14], aim: [3, 26, 6], color: 0xffd9a6, level: 0.5, angle: 1, penumbra: 0.8, soft: 6, reach: 110, rank: 1 },
  { at: [150, 30, -70], aim: [4, 30, 3], color: 0xffc48a, level: 2.1, angle: 0.4, penumbra: 0.5, reach: 420, rank: 0 },
];
/** What the disk throws up at her hull from under her bow: warm, and far stronger than the sun out here. */
const DISK_LIGHT = { color: 0xffbf85, level: 2.1, from: v(-0.62, -0.66, 0.42) } as const;

let built: THREE.Group | null = null;

/** Patience and the ice, built the first time; its `userData.play` sets them to a moment of the film. */
export function ninth(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  // a copy of her: the hauler herself is set out by the jobs
  const ship = patience().root.clone();
  ship.position.set(0, 0, 0);
  root.add(ship);
  const block = new THREE.Group();
  block.add(...load('ice', [{ at: v(0, 0, 0), half: v(700, 480, 560) }], new Randomizer(18180)));
  root.add(block);
  const spark = glow([[0, 'rgba(255,250,240,1)'], [0.12, 'rgba(255,200,130,0.9)'], [0.4, 'rgba(255,120,40,0.22)'], [1, 'rgba(255,80,10,0)']]);
  // before the block still in it: what burns outshines what is left
  spark.material.depthTest = false;
  root.add(spark);
  const disk = new THREE.DirectionalLight(DISK_LIGHT.color, DISK_LIGHT.level);
  disk.position.copy(DISK_LIGHT.from);
  root.add(disk, disk.target);
  // the bridge, its bow towards the hole
  const bridge = tugBridge(roomSteel(18181, 0x7f7a70), { name: 'patience-bridge', seed: 18182, tint: 0xb5b2aa, wall: { seed: 18183, upper: [126, 130, 122], lower: [118, 78, 44], under: [120, 124, 126], line: 0.36, smoke: 0.45, damp: 0.35 }, tug: 'PATIENCE' });
  bridge.position.copy(BRIDGE);
  setFromEuler(bridge.quaternion, 0, Math.PI, 0);
  const [, window] = hangLamps(bridge, LAMPS, [CONSOLE_GLOW]);
  root.add(bridge);
  root.userData.play = (time: number) => {
    patienceAt(time, ship.position);
    const inside = time >= ON_BRIDGE && time < ICE;
    disk.intensity = inside ? 0 : DISK_LIGHT.level;
    bridge.visible = inside;
    window.position.copy(lightFrom(time));
    const { at, burns } = iceAt(time);
    block.position.copy(at);
    setFromEuler(block.quaternion, time * 0.21, time * 0.13, 0.4);
    // what is left of it is light
    block.scale.setScalar(Math.max(1e-3, 1 - burns));
    const lit = between(time, ICE + 2, ICE + 3.4) * (1 - between(time, ICE + 3.5, ICE + 4.8));
    // once it burns nothing of it is seen: a dark core in the flash would be a hole in it
    block.visible = time >= ICE && burns < 0.98 && lit < 0.4;
    spark.visible = lit > 0.01;
    spark.position.copy(at);
    spark.scale.setScalar(1500 + 3200 * lit + 120 * sin(time * 31) * lit);
    spark.material.color.setScalar(lit);
  };
  root.userData.play(0);
  return (built = placed(root, v(0, 0, 0), []));
}
