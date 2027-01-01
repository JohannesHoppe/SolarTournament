import * as THREE from 'three';
import { atan2, cos, exp, sin } from '../detmath';
import { rotateY, rotateZ, setFromAxisAngle, setFromEuler } from '../detthree';
import { Randomizer } from '../random';
import { deadInterceptor, TILE } from '../ship/models';
import { soft } from '../view/film';
import type { Gesture, Habit } from '../view/habits';
import { boxUv, logoSign, surfaced, type Wear, wornSurface } from '../view/surfaces';
import { radialTexture } from '../view/textures';
import { CALLISTO_FALL, surfaceHeight } from './callisto';
import type { Paint } from './cladding';
import { box, casing, FURNITURE_TILE, joined, laid, placed, roomSteel, tube, tubeRun } from './fittings';
import { hangLamps, type Lamp } from './lamps';
import { BRIDGE_ON_TUG, BRIDGE_ROOM, CONSOLE_GLOW, tugAt, tugBridge } from './tugbridge';

/**
 * A holdup on Callisto's ice, where chapter 5 begins (docs/campaign/STORY.md, "How a chapter
 * begins"): an ice tug riding low over one of Valhalla's ridges on its hover field, a raider of the
 * lanes that slides across its bow, shoots the ice up before it and stops nose to window with it;
 * and the camera drone of *Lanes Watch* that has it all done again, from the other side.
 *
 * Built in a frame of its own (AT on the ground at the origin, the world's axes, the tug's bow
 * towards +x), everything that moves a function of the film's time, so it plays alike every time.
 */
const SEED = 5507;

/** Where it happens: on the level crest of a ridge, nothing before Jupiter. */
const AT = { x: 22000, z: 32000 } as const;
export const HOLDUP = new THREE.Vector3(AT.x, surfaceHeight(AT.x, AT.z), AT.z);
/** A point of the scene's frame in the world. */
export const inHoldup = (at: THREE.Vector3) => at.clone().add(HOLDUP);
/** The ground under (x, z) of the frame (units, in it). */
export const iceAt = (x: number, z: number) => surfaceHeight(AT.x + x, AT.z + z) - HOLDUP.y;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Triple = readonly [number, number, number];

/** The tug: its middle along x, how far it reaches to its bow and its stern, how far its load reaches out from its spine, and how high that rides over the highest ice under it (units, 5.5 m). */
const TUG_X = -1900;
const [TUG_FORE, TUG_AFT, LOADED] = [1720, 2300, 475];
const RIDES = 110;
/** How high the tug's spine lies (units). */
export const SPINE = (() => {
  let top = -Infinity;
  for (let x = TUG_X - TUG_AFT; x <= TUG_X + TUG_FORE; x += 100) for (let z = -LOADED; z <= LOADED; z += 95) top = Math.max(top, iceAt(x, z));
  return top + LOADED + RIDES;
})();

/** Its bridge's floor (see world/tugbridge). */
export const BRIDGE = v(TUG_X, SPINE, 0).add(BRIDGE_ON_TUG);
/** Where the pilot stands, close behind the glass, and her head. */
export const PILOT = v(BRIDGE.x + 14, BRIDGE.y, 4);
export const PILOT_HEAD = v(PILOT.x, PILOT.y + 32, PILOT.z);

/** Where the drone hangs with its camera, off the tug's bow on the side the sun lights (units). */
export const DRONE = v(1420, iceAt(1420, -1020) + 420, -1020);
/** The first two takes are seen through it. */
const THROUGH = v(-250, SPINE + 40, 40);
/** The drone's turn about y from looking along -x to looking there, and a point `ahead` of it, `up` and to its `right`. */
const YAW = atan2(THROUGH.z - DRONE.z, DRONE.x - THROUGH.x);
const byDrone = (ahead: number, up: number, right: number) => v(DRONE.x - ahead * cos(YAW) - right * sin(YAW), DRONE.y + up, DRONE.z + ahead * sin(YAW) - right * cos(YAW));

/**
 * What happens when (s of the film): the takes, each from its beginning to the picture's cut; the
 * drone asks between them; the pilot waves; and then its last words, after which its light goes out.
 */
export const TAKES = [0, 8.6] as const;
export const ASIDE = 4.5;
export const AGAIN = 5.1;
/** The raider turns its nose from the tug to the drone at this. */
export const TURNS_TO = 7;
export const WAVES = 13;
export const PRAISE = 15.6;
export const NEXT_WEEK = 16.2;
export const LIGHT_OUT = 20.6;
export const HOLDUP_SECONDS = 21.6;

/** A take: the raider comes sliding in for RUN seconds from FAR off to the side, fires at SHOT, and lies still before the bow (units; it brakes at 4 g). */
const RUN = 3;
const FAR = 3600;
export const SHOT = 1.5;
/** Where it stops: before the bow, a little to the side it came from, level with the window. */
const STOPS = v(560, BRIDGE.y + 30, 130);
/** Which side it comes from, as the drone sees it: from the right, then from the left. */
const SIDES = [-1, 1] as const;
/** Where a take's shot goes into the ice: before the bow, on the far side of it. */
export const hitOf = (take: 0 | 1) => {
  const [x, z] = [150, -SIDES[take] * 520];
  return v(x, iceAt(x, z), z);
};

const window = v(BRIDGE.x + BRIDGE_ROOM.x, BRIDGE.y + 30, 0);

/** Which take runs at `t`, and how long it has. */
const takeAt = (t: number): [0 | 1, number] => (t < TAKES[1] ? [0, t] : [1, t - TAKES[1]]);

/** The raider at `t`: where it is, and what its nose points at. */
export function raiderAt(t: number, at = new THREE.Vector3(), aim = new THREE.Vector3()): { at: THREE.Vector3; aim: THREE.Vector3 } {
  const [take, own] = takeAt(t);
  const left = 1 - Math.min(1, own / RUN);
  at.copy(STOPS);
  at.z = SIDES[take] * (STOPS.z + FAR * left * left);
  at.y += 160 * left * left;
  // it lies there breathing a little on its hover field
  at.y += 5 * sin(t * 1.3);
  aim.copy(hitOf(take)).lerp(window, soft((own - SHOT - 0.25) / 1.1));
  if (take === 0) aim.lerp(DRONE, soft((own - TURNS_TO) / 0.9));
  return { at, aim };
}

/** The film's cameras, in the scene's frame: through the drone, past it, through it again, before the bridge's window, and before the drone. They stand still; what moves is what is filmed. */
export const HOLDUP_EYES: readonly { seconds: number; from: Triple; at: Triple }[] = [
  { seconds: ASIDE, from: DRONE.toArray(), at: THROUGH.toArray() },
  { seconds: TAKES[1] - ASIDE, from: byDrone(-92, 17, 27).toArray(), at: [THROUGH.x, SPINE + 150, THROUGH.z] },
  { seconds: WAVES - TAKES[1], from: DRONE.toArray(), at: THROUGH.toArray() },
  { seconds: PRAISE - WAVES, from: [window.x + 24, window.y + 3, -17], at: [PILOT.x, BRIDGE.y + 29, PILOT.z - 1] },
  { seconds: HOLDUP_SECONDS - PRAISE, from: byDrone(74, -5, 34).toArray(), at: byDrone(0, 3, 0).toArray() },
];
/** Whether the picture at `t` is the drone's own. */
export const throughDrone = (t: number) => t < ASIDE || (t >= TAKES[1] && t < WAVES);

const HULL: Wear = { rust: 10, chips: 46, grime: 12, scratches: 70, seams: 0.5, stencils: ['NO STEP'], roughness: 0.72, metalness: 0.25 };
/** The bridge's paint: a tired green over a darker one, worn along the hands' height. */
const WALLS: Paint = { seed: SEED + 1, upper: [134, 138, 118], lower: [70, 84, 70], under: [128, 136, 142], line: 0.36, smoke: 0.5, damp: 0.4 };
/** The tug's searchlight, on its brow over the window: what stops before the bow stands in it. */
const SEARCHLIGHT = v(BRIDGE.x + BRIDGE_ROOM.x + 14, BRIDGE.y + 66, 0);
const LAMPS: readonly Lamp[] = [
  { at: SEARCHLIGHT.toArray(), aim: [STOPS.x, STOPS.y, 0], color: 0xdfe9ff, level: 1.5, angle: 0.34, penumbra: 0.6, soft: 4, reach: 2600, rank: 1 },
  { at: [BRIDGE.x + 24, BRIDGE.y + 49, -14], aim: [PILOT.x, PILOT.y + 24, PILOT.z], color: 0xffd9a6, level: 2.2, angle: 1.1, penumbra: 0.8, soft: 6, reach: 110, rank: 0 },
];

/** The camera drone, looking along -x: a scuffed yellow body, the lens in its hood with a ring of light, four arms with a cold jet each, and the sign that says whether it films. */
function cameraDrone(): { root: THREE.Group; sign: THREE.MeshBasicMaterial; ring: THREE.MeshBasicMaterial; level: THREE.Mesh } {
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ ...surfaced(wornSurface(SEED + 10, { ...HULL, chips: 90, grime: 22, scratches: 110, stencils: ['CAM 3'] }), 1.4), color: 0xc9a02c });
  const steel = roomSteel(SEED + 11, 0x55585c);
  root.add(laid([casing(26, 17, 19, 2.6), box(10, 3, 12, 4, 9.4, 0)], paint, FURNITURE_TILE));
  /** A drum along x. */
  const drum = (r0: number, r1: number, long: number, x: number, open = false) => rotateZ(new THREE.CylinderGeometry(r0, r1, long, 36, 1, open), Math.PI / 2).translate(x, 0, 0).toNonIndexed();
  const arms = [-1, 1].flatMap((side) => [-1, 1].flatMap((up) => {
    const tip = v(up * 5, up * 5, side * 21);
    return [tube(v(up * 3, up * 3, side * 8), tip, 1), new THREE.CylinderGeometry(3.4, 2.8, 8, 20).translate(tip.x, tip.y, tip.z).toNonIndexed(), new THREE.CylinderGeometry(1.3, 2.2, 2.6, 16, 1, true).translate(tip.x, tip.y - 5.2, tip.z).toNonIndexed()];
  }));
  const dish = rotateZ(new THREE.SphereGeometry(5, 24, 8, 0, Math.PI * 2, 0, 0.9), -0.9).translate(14, 8, -7).toNonIndexed();
  // the sign's box on its post
  const signBox = casing(3, 6.8, 23.4, 0.5).translate(2, 17.6, 0).toNonIndexed();
  const metal = [signBox, drum(6.6, 6.6, 12, -17), drum(6.9, 6.9, 1, -15), drum(6.9, 6.9, 1, -18.5), rotateY(new THREE.TorusGeometry(10.2, 1.1, 10, 40), Math.PI / 2).translate(-13.2, 0, 0).toNonIndexed(), ...arms, dish, tube(v(10, 6, -6), v(13, 9, -7), 0.5), tube(v(2, 10, 0), v(2, 15, 0), 0.7), box(3, 6.4, 23, 2, 17.6, 0), ...tubeRun([v(13, 2, 5), v(16, -2, 7), v(12, -7, 5), v(6, -8, 3)], 0.5)];
  const back = new THREE.Mesh(joined(metal.map((part) => boxUv(part, 24))), steel);
  (back.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  root.add(back);
  // the hood round the glass, black inside, and the glass itself
  root.add(new THREE.Mesh(drum(6.7, 8.4, 5, -25, true), new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide })));
  root.add(new THREE.Mesh(rotateZ(new THREE.SphereGeometry(8, 32, 12, 0, Math.PI * 2, 0, 0.95), Math.PI / 2).translate(-16.6, 0, 0), new THREE.MeshPhysicalMaterial({ color: 0x05060b, roughness: 0.16, metalness: 0, envMapIntensity: 0.35, iridescence: 0.6, iridescenceIOR: 1.6 })));
  const ring = new THREE.MeshBasicMaterial({ toneMapped: false });
  root.add(new THREE.Mesh(rotateY(new THREE.TorusGeometry(10.2, 0.3, 8, 40), Math.PI / 2).translate(-14.2, 0, 0), ring));
  // on air, to both sides
  const sign = new THREE.MeshBasicMaterial({ map: logoSign('lanes', { tint: '#ff3b3b', beside: 'ON AIR' }), toneMapped: false });
  for (const way of [-1, 1]) root.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(22, 5.5), (way * Math.PI) / 2).translate(2 + way * 1.6, 17.6, 0), sign));
  // whoever speaks through it, as a bar of light under the lens
  const level = new THREE.Mesh(box(0.6, 0.9, 10, 0, 0, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd21f).multiplyScalar(1.4), toneMapped: false }));
  level.position.set(-13.4, -6.6, 0);
  root.add(level);
  return { root, sign, ring, level };
}

/** Ice and vapor thrown up where a beam strikes the ground: grains flying out in a fan, falling as slowly as Callisto pulls, gone where they come down. */
function burst(seed: number): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const r = new Randomizer(seed);
  const [way, own]: number[][] = [[], []];
  // ice splits in many tongues, a few of them far higher than the rest, wide enough to run into each other: a ragged crown, never fingers
  const tongues = Array.from({ length: 34 }, () => ({ turn: r.range(0, Math.PI * 2), out: r.range(0.15, 1), up: 60 + 340 * r.nextFloat() * r.nextFloat(), wide: r.range(34, 90) }));
  for (let k = 0; k < 5200; k++) {
    const { turn, out, up, wide } = tongues[Math.floor(r.nextFloat() * tongues.length)];
    // what flies slower stays behind along the tongue, and the farther out, the farther apart
    const far = Math.sqrt(r.nextFloat());
    way.push(far * (cos(turn) * out * 230 + r.range(-wide, wide)), far * up * r.range(0.8, 1.1) + 12, far * (sin(turn) * out * 230 + r.range(-wide, wide)));
    // mostly fine grains that hardly show one by one; every fifth a soft wad of vapor, which makes the cloud
    own.push(k % 5 ? r.range(1, 2.2) : r.range(26, 48), k % 5 ? r.range(0.12, 0.5) : 0.03);
  }
  const geometry = new THREE.BufferGeometry();
  // each grain's place is reckoned in the shader; its flight stands in for one
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(way, 3));
  geometry.setAttribute('own', new THREE.Float32BufferAttribute(own, 2));
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { age: { value: -1 }, pull: { value: CALLISTO_FALL / 2 } },
      vertexShader: /* glsl */ `
        uniform float age;
        uniform float pull;
        attribute vec2 own;
        varying float vShade;
        void main() {
          vec3 at = position * max(0.0, age);
          at.y -= pull * age * age;
          vec4 seen = modelViewMatrix * vec4(at, 1.0);
          gl_Position = projectionMatrix * seen;
          gl_PointSize = age > 0.0 && at.y > 0.0 ? clamp(own.x * 1100.0 / -seen.z, 1.5, 110.0) : 0.0;
          vShade = own.y * (1.0 - smoothstep(2.0, 9.0, age));
        }`,
      fragmentShader: /* glsl */ `
        varying float vShade;
        void main() {
          float off = length(gl_PointCoord - 0.5);
          if (off > 0.5) discard;
          gl_FragColor = vec4(vec3(0.4, 0.42, 0.44), vShade * exp(-14.0 * off * off) * (1.0 - smoothstep(0.35, 0.5, off)));
        }`,
      transparent: true,
      depthWrite: false,
    }),
  );
  points.frustumCulled = false;
  return points;
}

export const glow = (stops: [number, string][]) => new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture(stops), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));

/** A glow white in its middle and falling off softly in its color, no edge anywhere. */
const fading = (red: number, green: number, blue: number): [number, string][] =>
  Array.from({ length: 13 }, (_, k) => {
    const x = k / 12;
    const white = exp(-60 * x * x);
    const [r, g, b] = [red, green, blue].map((c) => Math.round(c + (255 - c) * white));
    return [x, `rgba(${r},${g},${b},${k === 12 ? 0 : Math.min(1, exp(-34 * x * x) + 0.16 * exp(-7 * x * x) * (1 - x)).toFixed(3)})`];
  });

let built: THREE.Group | null = null;

/** The holdup, built the first time; its `userData.play` sets it to a moment of the film. */
export function holdup(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const steel = roomSteel(SEED, 0x7d7f80);
  root.add(tugAt(new THREE.Vector3(TUG_X, SPINE, 0)));
  const room = tugBridge(steel, { name: 'holdup-bridge', seed: SEED + 1, tint: 0x7d93a6, wall: WALLS, tug: 'TUG 12' });
  room.position.copy(BRIDGE);
  root.add(room);

  const raider = new THREE.Group();
  raider.add(laid([deadInterceptor('whole')], new THREE.MeshStandardMaterial({ ...surfaced(wornSurface(SEED + 20, HULL), 2), vertexColors: true, color: new THREE.Color(1.6, 1.35, 1.1) }), TILE / 2));
  const muzzle = glow(fading(255, 196, 130));
  muzzle.position.set(0, -14, -300);
  muzzle.scale.setScalar(260);
  // its landing lamp, by which it is seen before its hull is
  const lamp = glow(fading(196, 214, 255));
  lamp.position.set(0, -34, -150);
  lamp.scale.setScalar(200);
  raider.add(muzzle, lamp);
  // its drives, which brake it before the bow and then idle
  const drives = [-1, 1].map((side) => {
    const drive = glow(fading(255, 176, 96));
    drive.position.set(side * 70, 0, 310);
    raider.add(drive);
    return drive;
  });
  root.add(raider);
  // the shot itself, a line of light from the gun into the ice
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1, 10, 1, true).applyMatrix4(ALONG).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.4).multiplyScalar(2.2), toneMapped: false }));
  beam.visible = false;
  root.add(beam);
  const gun = new THREE.Vector3();
  // the searchlight's housing on the tug's brow, its glass lit
  const lampAt = SEARCHLIGHT.clone().setX(SEARCHLIGHT.x - 5);
  const can = (r0: number, r1: number, long: number, x: number) => rotateZ(new THREE.CylinderGeometry(r0, r1, long, 32), Math.PI / 2).translate(lampAt.x + x, lampAt.y, 0).toNonIndexed();
  root.add(laid([can(7.4, 6.2, 9, 0), tube(v(lampAt.x - 1, lampAt.y - 6, 0), v(lampAt.x - 6, lampAt.y - 12, 0), 1.4), box(6, 1.6, 12, lampAt.x - 8, lampAt.y - 13, 0)], steel, 30));
  root.add(new THREE.Mesh(can(6.4, 6.4, 0.3, 4.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfe9ff).multiplyScalar(2), toneMapped: false })));

  const shots = ([0, 1] as const).map((take) => {
    const at = hitOf(take);
    const spray = burst(SEED + 30 + take);
    const glare = glow(fading(255, 190, 120));
    spray.position.copy(at);
    glare.position.copy(at).y += 14;
    root.add(spray, glare);
    return { spray, glare, at, fired: TAKES[take] + SHOT };
  });
  const flash = new THREE.PointLight(0xffb877, 0, 2600, 2);
  root.add(flash);

  const drone = cameraDrone();
  const turned = setFromEuler(new THREE.Quaternion(), 0, YAW, 0);
  root.add(drone.root);
  const key = new THREE.PointLight(0xfff0d8, 0, 160, 2);
  root.add(key);
  hangLamps(root, LAMPS, [{ ...CONSOLE_GLOW, at: v(...CONSOLE_GLOW.at).add(BRIDGE).toArray() }]);

  const [at, aim, facing] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];
  root.userData.play = (t: number) => {
    raiderAt(t, at, aim);
    raider.position.copy(at);
    raider.quaternion.setFromRotationMatrix(facing.lookAt(at, aim, UP));
    const burns = 1 - soft((takeAt(t)[1] - RUN + 0.6) / 0.8);
    for (const drive of drives) drive.scale.setScalar(150 + 210 * burns);
    flash.intensity = 0;
    muzzle.visible = beam.visible = false;
    for (const { spray, glare, at: hit, fired } of shots) {
      const age = t - fired;
      // a take's ice has come down long before the next one, and nothing of the second is there yet
      spray.material.uniforms.age.value = age;
      const heat = age < 0 ? 0 : age < BEAM ? 1 : 0.6 / (1 + 5 * (age - BEAM));
      glare.visible = heat > 0.03;
      glare.scale.setScalar(60 + 360 * heat);
      glare.material.color.setScalar(Math.min(1, heat * 1.6));
      if (heat <= 0.03) continue;
      if (age < BEAM) {
        muzzle.visible = beam.visible = true;
        beam.position.copy(gun.set(0, -14, -300).applyQuaternion(raider.quaternion).add(at));
        beam.lookAt(gun.copy(hit).add(root.position));
        beam.scale.z = beam.position.distanceTo(hit);
      }
      flash.position.copy(glare.position);
      flash.intensity = 4e6 * heat;
    }
    drone.root.visible = !throughDrone(t);
    drone.root.position.copy(DRONE);
    drone.root.position.y += 1.2 * sin(t * 1.7);
    setFromAxisAngle(drone.root.quaternion, NOD, 0.03 * sin(t * 1.1)).premultiply(turned);
    const films = t < LIGHT_OUT;
    drone.sign.color.setScalar(films ? 1 : 0.05);
    drone.ring.color.setRGB(1, 0.93, 0.8).multiplyScalar(films ? 1.15 : 0.06);
    key.position.copy(byDrone(16.5, 0, 0));
    key.intensity = films && drone.root.visible ? 900 : 0;
    const speaks = (t > AGAIN && t < AGAIN + 3) || (t > NEXT_WEEK && t < NEXT_WEEK + 4);
    drone.level.visible = films;
    drone.level.scale.z = speaks ? 0.25 + 0.75 * new Randomizer(SEED + Math.floor(t * 11)).nextFloat() : 0.12;
  };
  return (built = placed(root, HOLDUP, []));
}

/** How long a shot burns (s). */
const BEAM = 0.3;
const UP = new THREE.Vector3(0, 1, 0);
/** A cylinder about y laid along z. */
const ALONG = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
const NOD = new THREE.Vector3(0.3, 0, 1).normalize();

/** The tug's pilot at her window: one hand on the rail before it. */
export const PILOT_HABIT: Habit = { L: { at: [0.2, 0.1, 0.3], fingers: [-0.1, -0.35, 0.95], elbow: [1, -0.3, -0.4], palm: [0, -1, -0.2], grip: 0.7, talking: 1 } };
const WAVE: Gesture = { R: { at: [0.27, 0.62, 0.2], fingers: [0, 1, 0.05], elbow: [0.8, -0.9, 0.1], palm: [0, 0, 1], grip: 0.05, talking: 1, draws: { by: [0.13, -0.02, 0], rate: 1.5, always: true } } };
/** She waves at the drone, the palm to the glass, for as long as the picture is hers. */
export const pilotHands = (t: number): Gesture | null => (t > WAVES + 0.35 && t < PRAISE ? WAVE : null);
