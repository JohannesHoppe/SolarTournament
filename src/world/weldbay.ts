import * as THREE from 'three';
import { between } from '../view/film';
import { gripOf } from '../view/grip';
import { rotateX, rotateY, rotateZ, setFromAxisAngle, slerp } from '../detthree';
import { Randomizer } from '../random';
import type { Surface } from '../view/contact';
import { letteringTexture, PAINT_ASPECT } from '../view/lettering';
import { radialTexture } from '../view/textures';
import { lightHall } from './boneyard';
import { cableCoils, Clutter, toolbox, tools } from './clutter';
import { box, deckPlate, FURNITURE_TILE, laid, paintedSteel, placed, roomSteel, sagging, tube, tubeRun } from './fittings';
import { hangLamps, type Lamp } from './lamps';
import { sparks } from './sparks';
import { GROUND, PAD, PSYCHE_FALL } from './yard';

/**
 * Bay 3 at night, where chapter 1 begins (docs/campaign/STORY.md, "How a chapter begins"): the
 * Host's hull on the pad's clamps, a scaffold tower rolled up to its left drive, and Pim on its
 * deck, welding. Behind her a cover comes off the hull's shoulder, and she does not see it; nothing falls fast on Psyche
 * (0.013 g), so it drifts past her for seconds, turning, in silence, and puts out her lamp. The lamp
 * comes back askew, on the place the cover left bare: under it lies older paint, off-white with a blue
 * stripe and an emblem with five stars. Pim takes it for nothing; the Host sees it before anybody else.
 * Built round the hull's middle as the clamps hold it (+x towards the stern, +z off its left
 * flank), everything that moves a function of the film's time, so it plays alike every time.
 */
export const WELDBAY = new THREE.Vector3(PAD.x, PAD.y + 400, PAD.z);
export const inWeldbay = (at: THREE.Vector3) => at.clone().add(WELDBAY);

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SEED = 7732;
const FLOOR = GROUND - WELDBAY.y + 16;

/** The scaffold's deck (units, 6 by 4.5 m, some 19 m up): its middle, half its size. */
const DECK = { x: 205, y: -10, z: 168, hx: 60, hz: 45 } as const;
export const WELD_SPOTS = { pim: v(219, DECK.y, 129) } as const;
/** The seam she welds, on the left nacelle over its bell. */
export const SEAM = v(213, 15, 112);

/** What happens when (s of the film): the cover lets go, it meets the lamp behind her, she stops welding in the dark. */
export const COVER_OFF = 2.2;
export const LAMP_HIT = 8.4;
export const ARC_OUT = 9;
/** She has turned round to her lamp by now (the cut to her face). */
export const TURNED = 10;
/** The picture goes past her to what the cover hid. */
export const SHOWN = TURNED + 3.2;

/** The work lamp on its pole at the deck's corner: where the cover meets it. */
export const LAMP = v(DECK.x - DECK.hx + 4, DECK.y + 52, DECK.z + DECK.hz - 4);
/** Where the cover sits on the hull's left shoulder, over the drive's nacelle, how far that shoulder leans back (rad, up from level), and where the cover's middle is as its edge strikes the lamp. */
export const COVER_FROM = v(168, 64, 42);
const SHOULDER = 0.32;
const COVER_HIT = LAMP.clone().add(v(5, 2, -20));
/** Its size (units, 2.6 by 2 m) and the turn it leaves with (rad/s), and what the lamp leaves it of its flight. */
const COVER = { long: 52, wide: 40 } as const;
const COVER_SPIN = 0.24;
/** What the blow leaves it (units/s): off to the lamp's far side, out of its beam. */
const AFTER = v(-13, 4, -4);
const ALONG = v(1, 0, 0);
const coverAxis = v(0.25, 0.2, -0.9).normalize();
/** The speed it is thrown off with, so it meets the lamp when it does under Psyche's pull. */
const COVER_WAY = COVER_HIT.clone().sub(COVER_FROM).divideScalar(LAMP_HIT - COVER_OFF).add(v(0, (PSYCHE_FALL * (LAMP_HIT - COVER_OFF)) / 2, 0));

/** The cover's middle at `t` (s of the film, in the bay's frame). */
export function coverAt(t: number, out = new THREE.Vector3()): THREE.Vector3 {
  const free = Math.max(0, Math.min(t, LAMP_HIT) - COVER_OFF);
  out.copy(COVER_FROM).addScaledVector(COVER_WAY, free);
  out.y -= (PSYCHE_FALL * free * free) / 2;
  const after = Math.max(0, t - LAMP_HIT);
  out.addScaledVector(AFTER, after);
  out.y -= (PSYCHE_FALL * after * after) / 2;
  return out;
}

/** How bright the arc burns at `t` (0 out): struck again and again as she moves along the seam, out for good once her lamp is; without its flicker where motion is to be reduced. */
export function arcAt(t: number, still: boolean): number {
  if (t > ARC_OUT) return 0;
  const turn = t % 3.1;
  if (turn > 2.65) return 0;
  return still ? 0.8 : 0.62 + 0.38 * new Randomizer(SEED + Math.floor(t * 24)).nextFloat();
}

/** Where the arc burns at `t`: along the seam, a hand's breadth at a time. */
export const arcSpot = (t: number, out = new THREE.Vector3()) => out.copy(SEAM).setX(SEAM.x + 6 - 0.9 * Math.min(t, ARC_OUT));

/** Where she holds the torch's grip at `t`, and how much of her arm obeys it: all of it while she welds, none once she lets it hang. */
export const gripAt = (t: number, out = new THREE.Vector3()) => arcSpot(t, out).add(v(2, 2.4, 9));
export const welding = (t: number) => 1 - THREE.MathUtils.smoothstep(t, ARC_OUT + 0.3, ARC_OUT + 1.6);

/** How bright the work lamp burns at `t`: struck, it flickers twice and is dark, and comes back askew, dimmer and unsteady. */
export const lampAt = (t: number, still: boolean) => {
  const since = t - LAMP_HIT;
  if (since < 0) return 1;
  if (since < 1.5) return !still && ((since > 0.12 && since < 0.2) || (since > 0.42 && since < 0.5)) ? 0.5 : 0;
  return still ? 0.7 : 0.65 + 0.1 * new Randomizer(SEED + Math.floor(t * 9)).nextFloat();
};

const LAMPS: readonly Lamp[] = [
  // the work lamp on its pole, turned to the seam
  { at: [LAMP.x, LAMP.y, LAMP.z], aim: [SEAM.x + 6, SEAM.y - 8, SEAM.z + 8], color: 0xffc98a, level: 2.2, angle: 0.85, penumbra: 0.7, reach: 420, rank: 0 },
];

/** A fresh welding rod's length (units, 35 cm). */
const ROD = 7;

/** The hall's light at night, a share of the day's. */
const NIGHT = 0.12;

/** The scaffold tower: four legs on castors up from the hall's floor, braced crosswise storey by storey, its deck, its rail, a ladder up its outer side. */
function scaffold(root: THREE.Group, frame: THREE.Material) {
  const { x, y, z, hx, hz } = DECK;
  const steel: THREE.BufferGeometry[] = [];
  const rail: THREE.BufferGeometry[] = [];
  const corners = [v(x - hx, 0, z - hz), v(x + hx, 0, z - hz), v(x + hx, 0, z + hz), v(x - hx, 0, z + hz)];
  const at = (corner: THREE.Vector3, high: number) => corner.clone().setY(high);
  const storeys = 5;
  const high = (y - 6 - (FLOOR + 14)) / storeys;
  for (const corner of corners) {
    steel.push(tube(at(corner, FLOOR + 12), at(corner, y), 1.5, 10));
    steel.push(rotateX(new THREE.CylinderGeometry(6, 6, 4, 18), Math.PI / 2).translate(corner.x, FLOOR + 6, corner.z).toNonIndexed(), box(3, 10, 8, corner.x, FLOOR + 9, corner.z));
  }
  corners.forEach((corner, k) => {
    const next = corners[(k + 1) % 4];
    for (let s = 0; s <= storeys; s++) {
      const level = FLOOR + 14 + s * high;
      steel.push(tube(at(corner, level), at(next, level), 0.9));
      if (s < storeys) steel.push((s + k) % 2 ? tube(at(corner, level), at(next, level + high), 0.7) : tube(at(next, level), at(corner, level + high), 0.7));
    }
    // the rail, open towards the hull
    if (k === 0) return;
    for (const level of [11, 21]) rail.push(tube(at(corner, y + level), at(next, y + level), 0.6));
    for (const share of [0, 0.5, 1]) rail.push(tube(at(corner, y).lerp(at(next, y), share), at(corner, y + 21).lerp(at(next, y + 21), share), 0.6));
  });
  for (const side of [-4, 4]) steel.push(tube(v(x + 20 + side, FLOOR, z + hz + 3), v(x + 20 + side, y + 20, z + hz + 3), 0.6));
  for (let rung = FLOOR + 6; rung < y; rung += 6) steel.push(tube(v(x + 16, rung, z + hz + 3), v(x + 24, rung, z + hz + 3), 0.4, 6));
  root.add(laid(steel, frame, 60));
  root.add(laid(rail, paintedSteel(SEED + 1, 0x9a6a14), FURNITURE_TILE));
  root.add(laid([box(hx * 2 + 4, 2.4, hz * 2 + 4, x, y - 1.2, z)], deckPlate(SEED + 2), 40));
  // toe boards, so nothing rolls off the edge
  root.add(laid([box(hx * 2 + 4, 4, 0.8, x, y + 2, z + hz + 1.6), box(0.8, 4, hz * 2, x - hx - 1.6, y + 2, z), box(0.8, 4, hz * 2, x + hx + 1.6, y + 2, z)], paintedSteel(SEED + 1, 0x9a6a14), FURNITURE_TILE));
}

/** The cover: a curved sheet of the hull's skin with its ribs and torn bolts inside, a stencil on its paint. */
function cover(): THREE.Group {
  const radius = 58;
  const span = COVER.wide / radius;
  const bent = (r: number, long: number, x = 0) => rotateZ(new THREE.CylinderGeometry(r, r, long, 20, 1, true, -span / 2, span), Math.PI / 2).translate(x, 0, 0);
  const group = new THREE.Group();
  const paint = paintedSteel(SEED + 3, 0x5c6038, ['NO STEP', 'LOT 7731']);
  const bare = roomSteel(SEED + 4, 0x7c7f80, ['7731']);
  const sheet = laid([bent(radius, COVER.long)], paint, 46);
  const inner = laid([bent(radius - 0.9, COVER.long)], bare.clone(), 46);
  (inner.material as THREE.Material).side = THREE.BackSide;
  const ribs = laid([-20, -7, 7, 20].flatMap((x) => [bent(radius - 1.2, 2.2, x), bent(radius - 4, 0.8, x)]), bare.clone(), 20);
  (ribs.material as THREE.Material).side = THREE.DoubleSide;
  group.add(sheet, inner, ribs);
  // the shell's middle to the origin: it turns about itself; its bulge is where the cylinder faces
  const middle = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3());
  // bent about the way along the hull with its back to +z; on the hull its back is up
  for (const part of [sheet, inner, ribs]) rotateX(part.geometry.translate(-middle.x, -middle.y, -middle.z), SHOULDER - Math.PI / 2);
  return group;
}

/** What the cover hid: the hull's older paint, off-white under a dark blue stripe, the emblem of the ship she once flew from worn into it, in the bent frame the cover was bolted to. */
function oldPaint(): THREE.Group {
  const radius = 56.5;
  const bent = (r: number, long: number, span: number, from = 0) => rotateZ(new THREE.CylinderGeometry(r, r, long, 24, 1, true, Math.PI / 2 + from - span / 2, span), Math.PI / 2);
  const span = COVER.wide / radius;
  const group = new THREE.Group();
  // the frame reaches down to the hull on all four sides, so nothing floats
  const ends = [-1, 1].map((s) => bent(radius - 3, 2.4, span + 0.05).translate((s * COVER.long) / 2, 0, 0));
  const walls = [-1, 1].flatMap((s) => [
    rotateX(new THREE.BoxGeometry(COVER.long + 2.4, 11, 1.2).translate(0, radius - 4.6, 0), s * (span / 2 + 0.01)).toNonIndexed(),
    rotateY(new THREE.RingGeometry(radius - 10, radius + 0.7, 24, 1, Math.PI / 2 - span / 2, span), (s * Math.PI) / 2).translate((s * COVER.long) / 2 + s, 0, 0).toNonIndexed(),
  ]);
  const frame = laid([...ends, ...walls], roomSteel(SEED + 4, 0x4c4e4c, ['7731']).clone(), 20);
  (frame.material as THREE.Material).side = THREE.DoubleSide;
  const emblem = bent(radius + 0.25, 27, 27 / radius);
  // the texture is a strip eight times as long as it is high, the emblem in its middle; along the hull runs the cylinder's height
  const uv = emblem.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (0.5 - uv.getY(i)) / PAINT_ASPECT, uv.getX(i));
  const paint = new THREE.MeshStandardMaterial({ map: letteringTexture({ emblem: true }, SEED + 8), transparent: true, roughness: 0.8, metalness: 0.05, depthWrite: false });
  group.add(laid([bent(radius, COVER.long, span)], paintedSteel(SEED + 7, 0xc9c1ab), 46), laid([bent(radius + 0.12, COVER.long, 3.4 / radius, 0.29)], paintedSteel(SEED + 9, 0x23407a), 46), frame, new THREE.Mesh(emblem, paint));
  for (const part of group.children) (part as THREE.Mesh).geometry.translate(0, -radius, 0);
  setFromAxisAngle(group.quaternion, ALONG, SHOULDER);
  group.position.copy(COVER_FROM);
  return group;
}

let built: THREE.Group | null = null;

/** The bay's scaffold and what is on it, built the first time; its `userData.play` sets it to a moment of the film, its `userData.torch` is what Pim holds. */
export function weldbay(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = roomSteel(SEED, 0x8d9296, ['BAY 3', 'MAX 4 PERS']);
  scaffold(root, frame);

  const clutter = new Clutter();
  toolbox(clutter, v(DECK.x + 38, DECK.y, DECK.z - 18), 0.5);
  tools(clutter, v(DECK.x + 24, DECK.y, DECK.z + 4), 9, 5, SEED);
  cableCoils(clutter, v(DECK.x - 24, DECK.y, DECK.z + 26), 3);
  clutter.build(root);

  // the work lamp: its pole, its cable down the rail, its head, which the cover knocks askew
  const pole = v(LAMP.x, DECK.y, LAMP.z);
  root.add(laid([tube(pole, LAMP, 0.9), box(8, 1, 8, pole.x, DECK.y + 0.5, pole.z), ...tubeRun(sagging(LAMP, v(DECK.x - 24, DECK.y + 1, DECK.z + 26), 14), 0.35, 5)], frame, 30));
  const head = new THREE.Group();
  const shade = laid([box(11, 8, 1, 0, 0, -3), box(11, 1, 6, 0, 4, 0), box(11, 1, 6, 0, -4, 0), box(1, 8, 6, 5.5, 0, 0), box(1, 8, 6, -5.5, 0, 0)], paintedSteel(SEED + 1, 0x9a6a14), 20);
  const glow = new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false });
  head.add(shade, new THREE.Mesh(new THREE.PlaneGeometry(10, 7).translate(0, 0, 1.5), glow));
  head.position.copy(LAMP);
  const aimed = new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), v(SEAM.x + 6, SEAM.y - 8, SEAM.z + 8).sub(LAMP).normalize());
  root.add(head);
  const [work] = hangLamps(root, LAMPS);
  const workLight = work.intensity;

  // the arc: its light on the hull, the deck and her, its glare, its sparks
  const arc = new THREE.PointLight(0x9cc4ff, 0, 1500, 2);
  const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture([[0, 'rgba(255,255,255,1)'], [0.035, 'rgba(226,238,255,0.9)'], [0.08, 'rgba(150,190,255,0.4)'], [0.18, 'rgba(110,160,255,0.14)'], [0.4, 'rgba(80,130,255,0.035)'], [0.7, 'rgba(60,110,255,0.008)'], [1, 'rgba(60,110,255,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  glare.scale.setScalar(34);
  const fan = sparks({ seed: SEED + 5, fall: PSYCHE_FALL, starts: 0, stops: ARC_OUT, pauses: { every: 3.1, burns: 2.65 } });
  root.add(arc, glare, fan);

  // a worn yellow, so the hand's reach to the arc is seen before the dark yard
  const torch = new THREE.Group();
  torch.add(laid([tube(v(0, 0, -1.6), v(0, 0, 2.6), 0.6, 14), tube(v(0, 0, 2.6), v(0, -0.5, 5), 0.36, 12)], paintedSteel(SEED + 6, 0xa8842e), 12));
  // the rod it burns, from the tip to the seam however far her hand is from it
  const rod = new THREE.Mesh(tube(v(0, 0, 0), v(0, 0, 1), 0.22, 8), new THREE.MeshStandardMaterial({ color: 0xa09a8c, roughness: 0.75, metalness: 0.2 }));
  rod.position.set(0, -0.5, 5);
  torch.add(rod);
  root.add(torch);

  // what she welds: a doubler plate over the nacelle's cracked skin, held off it on its stays, its lower half already seamed to the upper one
  const doubler = v(SEAM.x - 3, SEAM.y - 1, SEAM.z);
  root.add(laid([
    box(32, 9.4, 0.8, doubler.x, doubler.y + 5.8, doubler.z - 0.7),
    box(32, 9.4, 0.8, doubler.x, doubler.y - 3.8, doubler.z - 0.7),
    ...[-14, 14].flatMap((dx) => [-6, 8].map((dy) => tube(v(doubler.x + dx, doubler.y + dy, doubler.z - 1), v(doubler.x + dx * 0.9, doubler.y + dy, doubler.z - 26), 0.6, 8))),
  ], roomSteel(SEED + 11, 0x74787a, ['7731']), 24));
  const bead = new Randomizer(SEED + 12);
  root.add(laid(Array.from({ length: 26 }, (_, k) => new THREE.SphereGeometry(bead.range(0.2, 0.28), 8, 6).scale(1.2, 1, 0.6).translate(SEAM.x + 6.4 + k * 0.27, SEAM.y + bead.range(-0.06, 0.06), doubler.z - 0.2).toNonIndexed()), paintedSteel(SEED + 13, 0x5a4a44), 8));

  const loose = cover();
  root.add(loose, oldPaint());
  // the blow turns the lamp on her; then it sags on its joint, to what the cover hid
  const onHer = WELD_SPOTS.pim.clone().add(v(0, 27, 0));
  const facing = (to: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), to.clone().sub(LAMP).normalize());
  const [struck, askew] = [facing(onHer), facing(COVER_FROM)];
  const [turn, off, seamAim] = [new THREE.Quaternion(), new THREE.Vector3(), work.target.position.clone()];
  // the hall on its night shift: a few tubes' worth of light, until the scene is left
  root.userData.left = () => lightHall(1);
  root.userData.play = (t: number) => {
    lightHall(NIGHT);
    const burns = arcAt(t, still);
    arcSpot(t, arc.position);
    glare.position.copy(arc.position);
    fan.position.copy(arc.position);
    // the light stands a little off the metal it falls on
    arc.position.z += 8;
    arc.intensity = burns * 2000;
    glare.visible = burns > 0;
    glare.material.opacity = burns;
    fan.material.uniforms.time.value = t;
    coverAt(t, loose.position);
    const spun = Math.max(0, Math.min(t, LAMP_HIT) - COVER_OFF) * COVER_SPIN - Math.max(0, t - LAMP_HIT) * 0.6;
    setFromAxisAngle(loose.quaternion, coverAxis, spun);
    const lit = lampAt(t, still);
    work.intensity = workLight * lit;
    glow.color.set(0xffd9a0).multiplyScalar(lit ? 1.6 * lit : 0.04);
    const swung = 1 - 1 / (1 + 3 * Math.max(0, t - LAMP_HIT));
    const sagged = between(t, SHOWN - 0.3, SHOWN + 1.4);
    slerp(slerp(head.quaternion.copy(aimed), struck, swung), askew, sagged);
    work.target.position.lerpVectors(seamAim, onHer, swung).lerp(COVER_FROM, sagged);
    work.target.updateMatrixWorld();
  };
  /** The torch in her hand at `grip` (the hand's bone, in the world), pointed at the seam while she welds and hanging with the hand after. */
  root.userData.hold = (t: number, grip: THREE.Object3D) => {
    gripOf(grip, torch.position).sub(WELDBAY);
    off.subVectors(arcSpot(t), torch.position).normalize();
    torch.quaternion.setFromUnitVectors(v(0, 0, 1), off);
    rod.scale.z = Math.min(ROD, Math.max(0.5, arcSpot(t).distanceTo(torch.position) - 5));
    const share = welding(t);
    if (share < 1) slerp(torch.quaternion, turn.setFromUnitVectors(v(0, 0, 1), v(0.2, -0.95, 0.1).normalize()), 1 - share);
  };
  const surfaces: Surface[] = [{ y: DECK.y, rect: [DECK.x - DECK.hx, DECK.z - DECK.hz, DECK.x + DECK.hx, DECK.z + DECK.hz] }];
  return (built = placed(root, WELDBAY, surfaces));
}
