import * as THREE from 'three';
import { cos, exp, sin } from '../detmath';
import type { Randomizer } from '../random';
import { paneGlass } from '../view/glass';
import { hazeUniforms } from '../view/haze';
import { Noise } from './noise';

/**
 * A biodome of the world ship, shattered: a cupola of glass in a frame of struts on a plated
 * collar, broken in where something went through it, and inside its garden as it froze when the air
 * left: earth in furrows with a path between the beds, the crop's stalks, dead trees, shards on
 * the ground, all under rime. Looks only. Its measures are shares of its radius.
 */

const RIME = new THREE.Color(0.6, 0.67, 0.76);
const EARTH = new THREE.Color(0.085, 0.055, 0.035);
const PATH = new THREE.Color(0.2, 0.19, 0.18);
const BARK = new THREE.Color(0.12, 0.09, 0.07);
const STALK = new THREE.Color(0.17, 0.17, 0.08);
const STEEL = new THREE.Color(0.3, 0.31, 0.33);
/** The collar's lip, where the cupola stands, and how far the earth reaches in under it. */
const LIP = 0.06;
const EARTH_EDGE = 0.96;
/** The garden's grid: cells across it; a furrow's width; half the path's. */
const CELLS = 34;
const FURROW = 0.13;
const PATH_HALF = 0.07;

/** Triangles with normals and colors, put together by hand. */
class Shape {
  private readonly at: number[] = [];
  private readonly out: number[] = [];
  private readonly tint: number[] = [];

  corner(at: THREE.Vector3, out: THREE.Vector3, color: THREE.Color) {
    this.at.push(at.x, at.y, at.z);
    this.out.push(out.x, out.y, out.z);
    this.tint.push(color.r, color.g, color.b);
  }

  /** A straight limb from `a` to `b`, `ra` and `rb` thick, rime lying on its upper side. */
  limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, color: THREE.Color, sides = 4) {
    const way = b.clone().sub(a).normalize();
    const across = new THREE.Vector3(way.y, -way.x, 0);
    if (across.lengthSq() < 0.01) across.set(0, way.z, -way.y);
    across.normalize();
    const over = way.clone().cross(across);
    const ring = Array.from({ length: sides }, (_, k) => {
      const angle = (k / sides) * Math.PI * 2;
      const out = across.clone().multiplyScalar(cos(angle)).addScaledVector(over, sin(angle));
      return { out, tint: color.clone().lerp(RIME, 0.25 + 0.6 * Math.max(0, out.y)) };
    });
    for (let k = 0; k < sides; k++) {
      const [p, q] = [ring[k], ring[(k + 1) % sides]];
      const [pa, qa, pb, qb] = [a.clone().addScaledVector(p.out, ra), a.clone().addScaledVector(q.out, ra), b.clone().addScaledVector(p.out, rb), b.clone().addScaledVector(q.out, rb)];
      for (const [at, { out, tint }] of [[pa, p], [qa, q], [qb, q], [pa, p], [qb, q], [pb, p]] as const) this.corner(at, out, tint);
    }
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of [['position', this.at], ['normal', this.out], ['color', this.tint]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
    return geometry;
  }
}

/** A dead branch and what grows out of it, `deep` forks yet to come. */
function branch(shape: Shape, r: Randomizer, from: THREE.Vector3, way: THREE.Vector3, length: number, thick: number, deep: number) {
  const to = from.clone().addScaledVector(way, length);
  shape.limb(from, to, thick, thick * 0.55, BARK, deep > 1 ? 5 : 3);
  if (!deep) return;
  const forks = deep > 1 ? 4 : 3;
  for (let k = 0; k < forks; k++) {
    // the last one carries the branch on, the others leave it on the way
    const on = k === forks - 1;
    const spread = on ? 0.35 : 0.95;
    const next = way.clone().add(new THREE.Vector3(r.range(-spread, spread), r.range(-0.1, 0.35), r.range(-spread, spread))).normalize();
    branch(shape, r, from.clone().lerp(to, on ? 1 : r.range(0.45, 0.95)), next, length * r.range(0.5, 0.75), thick * (on ? 0.55 : 0.4), deep - 1);
  }
}

/**
 * A biodome of `radius` on the deck at (x, y, z), rising `rise` of its radius. Its panes go to
 * `glass`, its collar to `parts`, its frame and garden to `garden`.
 */
export function biodome(r: Randomizer, x: number, y: number, z: number, radius: number, rise: number, glass: THREE.BufferGeometry[], parts: THREE.BufferGeometry[], garden: THREE.BufferGeometry[]) {
  const rough = new Noise(Math.floor(r.nextFloat() * 1e6));
  const shape = new Shape();
  const lay = (geometry: THREE.BufferGeometry) => geometry.scale(radius, radius, radius).translate(x, y, z);

  const collar = new THREE.LatheGeometry([[1.06, -0.03], [1.03, LIP], [0.94, LIP], [0.9, -0.03]].map(([out, up]) => new THREE.Vector2(out, up)), 32).toNonIndexed();
  collar.computeVertexNormals();
  parts.push(lay(collar));

  // where it was struck: the panes round it are gone, the struts broken off
  const around = r.range(0, Math.PI * 2);
  const struck = new THREE.Vector3(cos(around) * 0.62, 0.6 * rise, sin(around) * 0.62);
  const shell = new THREE.IcosahedronGeometry(1, 2).getAttribute('position');
  const panes: number[] = [];
  const pane = (...corners: readonly THREE.Vector3[]) => corners.forEach((corner) => panes.push(corner.x, corner.y, corner.z));
  const struts = new Map<string, [THREE.Vector3, THREE.Vector3]>();
  const name = (at: THREE.Vector3) => at.toArray().map((share) => Math.round(share * 500)).join();
  for (let f = 0; f < shell.count; f += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(shell, f + k));
    if (a.y + b.y + c.y <= 0) continue;
    for (const corner of [a, b, c]) corner.set(corner.x * 0.985, LIP + Math.max(0, corner.y) * (rise - LIP), corner.z * 0.985);
    for (const [from, to] of [[a, b], [b, c], [c, a]]) struts.set([name(from), name(to)].sort().join(' '), [from, to]);
    const middle = a.clone().add(b).add(c).divideScalar(3);
    if (r.nextFloat() > 0.16 + exp(-6 * middle.distanceToSquared(struck))) pane(a, b, c);
    // a blown pane leaves a splinter or two in its corners
    else for (const [tip, p, q] of [[a, b, c], [b, c, a]]) if (r.nextFloat() < 0.6) pane(tip, tip.clone().lerp(p, r.range(0.15, 0.55)), tip.clone().lerp(q, r.range(0.1, 0.4)));
  }
  for (const [from, to] of struts.values()) {
    const near = exp(-14 * from.clone().lerp(to, 0.5).distanceToSquared(struck));
    if (r.nextFloat() < near * 0.6) continue;
    shape.limb(from, r.nextFloat() < near ? from.clone().lerp(to, r.range(0.2, 0.7)) : to, 0.009, 0.009, STEEL);
  }

  // the earth: hummocks, furrows on both sides of the path, rime thick in the hollows
  const bed = (pz: number) => Math.min(1, Math.max(0, (Math.abs(pz) - PATH_HALF) * 25));
  const height = (px: number, pz: number) =>
    0.012 + bed(pz) * (0.012 + 0.014 * sin((pz / FURROW) * Math.PI * 2) + 0.05 * Math.max(0, rough.fractal(px * 3 + 20, 5, pz * 3 + 20, 3)));
  const ground = (px: number, pz: number) => new THREE.Vector3(px, height(px, pz), pz);
  const step = (2 * EARTH_EDGE) / CELLS;
  const lean = (px: number, pz: number) => new THREE.Vector3(height(px - 0.02, pz) - height(px + 0.02, pz), 0.04, height(px, pz - 0.02) - height(px, pz + 0.02)).normalize();
  const tone = (px: number, pz: number) =>
    PATH.clone().lerp(EARTH, bed(pz)).lerp(RIME, Math.min(0.85, Math.max(0.06, 0.3 + 0.9 * rough.fractal(px * 6 + 50, 9, pz * 6 + 50, 3) - 14 * bed(pz) * (height(px, pz) - 0.024))));
  for (let i = 0; i < CELLS; i++) for (let j = 0; j < CELLS; j++) {
    const [px, pz] = [i, j].map((k) => -EARTH_EDGE + k * step);
    if ((px + step / 2) * (px + step / 2) + (pz + step / 2) * (pz + step / 2) > EARTH_EDGE * EARTH_EDGE) continue;
    for (const [u, w] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
      const [cx, cz] = [px + u * step, pz + w * step];
      shape.corner(ground(cx, cz), lean(cx, cz), tone(cx, cz));
    }
  }

  /** A place in the garden `most` of the radius out at the farthest. */
  const spot = (most: number) => {
    const angle = r.range(0, Math.PI * 2);
    const out = most * Math.sqrt(r.nextFloat());
    return ground(cos(angle) * out, sin(angle) * out);
  };
  // the crop as it stood in its furrows: withered stalks, many of them snapped
  for (let k = 0; k < 90; k++) {
    const at = spot(0.84);
    if (Math.abs(at.z) < PATH_HALF * 1.5) continue;
    const foot = ground(at.x, (Math.round(at.z / FURROW - 0.25) + 0.25) * FURROW);
    for (let n = 0; n < 3; n++) shape.limb(foot, foot.clone().add(new THREE.Vector3(r.range(-0.035, 0.035), r.range(0.02, 0.075), r.range(-0.035, 0.035))), 0.004, 0.001, STALK, 3);
  }
  // the trees, leaning as they froze, low enough for the cupola over them
  for (let k = 0; k < 6; k++) {
    const at = spot(0.62);
    const room = (rise - LIP) * Math.sqrt(1 - at.x * at.x - at.z * at.z);
    branch(shape, r, at.setY(at.y - 0.01), new THREE.Vector3(r.range(-0.18, 0.18), 1, r.range(-0.18, 0.18)).normalize(), room * r.range(0.3, 0.42), r.range(0.013, 0.02), 3);
  }
  // shards where the panes came down
  for (let k = 0; k < 26; k++) {
    const at = spot(0.8).lerp(new THREE.Vector3(struck.x, 0, struck.z), 0.35);
    at.y = height(at.x, at.z) + 0.006;
    pane(at, ...[0, 1].map(() => at.clone().add(new THREE.Vector3(r.range(-0.07, 0.07), r.range(0, 0.02), r.range(-0.07, 0.07)))));
  }

  const cupola = new THREE.BufferGeometry();
  cupola.setAttribute('position', new THREE.Float32BufferAttribute(panes, 3));
  cupola.computeVertexNormals();
  glass.push(lay(cupola));
  garden.push(lay(shape.build()));
}

/** The glass of the domes: clear, faintly blue, seen from both sides. */
export const domeGlass = () => paneGlass({ color: 0x8fb0c8, opacity: 0.16, side: THREE.DoubleSide });

/** The frozen gardens and their frames in the colors they are built in, crumbs of earth and crystals of rime breaking up every face. */
export function frozenGarden(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGarden;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGarden = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vGarden;
        float crumbHash( vec3 p ) { return fract( sin( dot( p, vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.5 ); }
        float crumbs( vec3 p ) {
          vec3 i = floor( p ), f = fract( p );
          f = f * f * ( 3.0 - 2.0 * f );
          return mix(
            mix( mix( crumbHash( i ), crumbHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( crumbHash( i + vec3( 0, 1, 0 ) ), crumbHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
            mix( mix( crumbHash( i + vec3( 0, 0, 1 ) ), crumbHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( crumbHash( i + vec3( 0, 1, 1 ) ), crumbHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // each size of crumb fades out once it is finer than a pixel
        float across = length( fwidth( vGarden ) );
        float crumb = 0.5 + ( crumbs( vGarden * 0.7 ) - 0.5 ) * ( 1.0 - smoothstep( 0.4, 1.4, across ) ) + 0.7 * ( crumbs( vGarden * 2.6 ) - 0.5 ) * ( 1.0 - smoothstep( 0.1, 0.4, across ) );
        diffuseColor.rgb *= 0.45 + 1.1 * crumb;
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.72, 0.79, 0.88 ), 0.45 * smoothstep( 0.62, 0.85, crumb ) );`,
      );
  };
  material.customProgramCacheKey = () => 'frozen-garden';
  return material;
}
