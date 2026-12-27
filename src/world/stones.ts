import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeVertices, randomDirection } from '../detthree';
import { Randomizer } from '../random';
import { hazeUniforms } from '../view/haze';
import { type GroundGrid, gridHeight } from './groundlod';
import { Noise } from './noise';

/**
 * Stones strewn over a world's ground, thrown out by its impacts or broken off its ice: many as
 * large as a boot locker, few as large as a rover, half sunk into the dust, thick in some
 * stretches and hardly any in others, none where a site was cleared. They give the eye a scale
 * and something to pass by. Looks only (smaller than anything that collides), from a fixed seed,
 * standing on the ground as it is drawn (see world/groundlod), in chunks of a draw call for
 * each of a few shapes, drawn only near enough to show (STONES_REACH).
 */

/** Stones over a place's ground, and the chunks along each edge of it. */
const STONES = 60000;
const CHUNKS = 16;
/** A stone's size (units, 50 cm to 8 m), most of them near the small end. */
const STONE_MIN = 10;
const STONE_MAX = 160;
/** How far a chunk's stones are drawn from the eye (units, 1.5 km): the largest is some 5 px high there. */
const STONES_REACH = 30000;

/** Shapes to choose from, and how many of them lie in a chunk. */
const SHAPES = 8;
const KINDS = 2;
/** How far a chunk shows its stones' fine shapes and their shadows (units, 500 m to its middle); beyond, the coarse ones, without. */
const STONES_NEAR = 10000;
/** Faces that meet at more than this angle (radians, some 37°) keep an edge between them; the rest are worn round. */
const EDGE = 0.65;

/**
 * Broken shapes one unit in radius, each as finely (`detail`) as asked for: a lump, struck off
 * along a few flat faces where it broke out of its bed, its edges worn round since. The same
 * seed gives the same stone at every detail.
 */
function shapes(seed: number, detail: number): THREE.BufferGeometry[] {
  const r = new Randomizer(seed);
  return Array.from({ length: SHAPES }, () => {
    const noise = new Noise(r.nextInt());
    const [wide, high, deep] = [r.range(0.85, 1.2), r.range(0.6, 0.85), r.range(0.75, 1)];
    const faces = Array.from({ length: 5 + (r.nextInt() % 4) }, () => ({ out: randomDirection(new THREE.Vector3(), () => r.nextFloat()), at: r.range(0.5, 0.85) }));
    const ball = new THREE.IcosahedronGeometry(1, detail);
    ball.deleteAttribute('uv').deleteAttribute('normal');
    const shape = mergeVertices(ball);
    const p = shape.getAttribute('position');
    const point = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i);
      let reach = 1 + 0.3 * noise.sample(point.x * 1.1 + 7, point.y * 1.1 + 7, point.z * 1.1 + 7);
      for (const face of faces) {
        const towards = point.dot(face.out);
        if (towards > 0) reach = Math.min(reach, face.at / towards);
      }
      reach += 0.02 * noise.sample(point.x * 4 + 3, point.y * 4 + 3, point.z * 4 + 3);
      p.setXYZ(i, point.x * reach * wide, point.y * reach * high, point.z * reach * deep);
    }
    return toCreasedNormals(shape, EDGE);
  });
}

/**
 * Every ground's stones share one material, each stone's tone its own (see groundStones): darker
 * broken faces under a cap of the ground's dust, mottled and pitted by a noise in the stone
 * itself, and dark at the foot, where the ground takes the sky's light away.
 */
const stone = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0.02 });
const VARYINGS = /* glsl */ `#include <common>
  varying vec3 vGrain;
  varying float vCap;
  varying float vFoot;`;
stone.onBeforeCompile = (shader) => {
  hazeUniforms(shader, stone);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', VARYINGS).replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
    vec3 stoneSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    // the grain is as fine on a large stone as on a small one, and no two stones share it
    vGrain = position * stoneSize / 9.0 + fract(instanceMatrix[3].xyz * 0.0137) * 61.0;
    vCap = normalize(mat3(instanceMatrix) * (normal / (stoneSize * stoneSize))).y;
    vFoot = (mat3(instanceMatrix) * position).y / stoneSize.x;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', /* glsl */ `${VARYINGS}
      float stoneHash(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.zyx + 31.32);
        return fract((p.x + p.y) * p.z);
      }
      float stoneNoise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = p - i;
        f = f * f * (3.0 - 2.0 * f);
        vec4 low = vec4(stoneHash(i), stoneHash(i + vec3(1.0, 0.0, 0.0)), stoneHash(i + vec3(0.0, 1.0, 0.0)), stoneHash(i + vec3(1.0, 1.0, 0.0)));
        i.z += 1.0;
        vec4 high = vec4(stoneHash(i), stoneHash(i + vec3(1.0, 0.0, 0.0)), stoneHash(i + vec3(0.0, 1.0, 0.0)), stoneHash(i + vec3(1.0, 1.0, 0.0)));
        vec4 at = mix(low, high, f.z);
        return mix(mix(at.x, at.y, f.x), mix(at.z, at.w, f.x), f.y);
      }`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float coarse = stoneNoise(vGrain * 0.45);
      // the grain fades where it would be finer than a pixel
      float seen = 1.0 - smoothstep(0.25, 0.9, length(fwidth(vGrain)));
      float fine = mix(0.5, stoneNoise(vGrain * 2.1), seen);
      float cap = smoothstep(0.35, 0.8, vCap + (coarse - 0.5) * 0.5);
      diffuseColor.rgb *= mix(0.5 + 0.35 * coarse + 0.3 * (fine - 0.5), 1.0, cap) * smoothstep(-0.35, 0.35, vFoot + 0.12 * coarse);`)
    .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      {
        // pits and chips: the normal leans down the noise's slope
        vec3 across = dFdx(-vViewPosition);
        vec3 along = dFdy(-vViewPosition);
        float pits = (coarse * 5.0 + fine * 1.6 * seen) * (1.0 - 0.7 * cap);
        vec3 r1 = cross(along, normal);
        vec3 r2 = cross(normal, across);
        float det = dot(across, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(pits) * r1 + dFdy(pits) * r2));
      }`);
};
/** How far a stone's shadow reaches at most (its radii): under a low sun it runs out into the ground's own. */
const SHADE_REACH = 4;
/**
 * The shadow a stone lays on its ground, a sheet of its own since the sun's shadow map is far too
 * coarse for a stone: dark where it touches, drawn out away from the sun the longer the lower the
 * sun stands, softer and fainter towards its end.
 */
const shade = new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
const stoneSun = { value: new THREE.Vector3(0, 1, 0) };
shade.onBeforeCompile = (shader) => {
  hazeUniforms(shader, shade);
  shader.uniforms.stoneSun = stoneSun;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', /* glsl */ `#include <common>
      uniform vec3 stoneSun;
      varying vec2 vLaid;
      varying float vLong;`)
    .replace('#include <begin_vertex>', /* glsl */ `
      vec3 sunHere = normalize(transpose(mat3(instanceMatrix)) * stoneSun);
      vec2 away = -sunHere.xz / max(length(sunHere.xz), 1e-4);
      vLong = min(0.6 * length(sunHere.xz) / max(sunHere.y, 0.02), ${SHADE_REACH.toFixed(1)});
      vLaid = vec2(position.x * 1.4, position.y > 0.0 ? vLong + 1.4 : -1.4);
      vec2 laid = away * vLaid.y + vec2(-away.y, away.x) * vLaid.x;
      vec3 transformed = vec3(laid.x, 0.0, laid.y);`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', /* glsl */ `#include <common>
      varying vec2 vLaid;
      varying float vLong;`)
    .replace('#include <color_fragment>', /* glsl */ `
      float along = clamp(vLaid.y / max(vLong, 0.01), 0.0, 1.0);
      float off = length(vec2(vLaid.x, vLaid.y - clamp(vLaid.y, 0.0, vLong)));
      diffuseColor.a = 0.85 * (1.0 - 0.6 * along) * (1.0 - smoothstep(mix(0.75, 0.2, along), mix(1.2, 1.0, along), off));`);
};
/** The sun the stones' shadows point away from (a unit vector), as a place is entered. */
export const stonesSun = (sun: THREE.Vector3) => void stoneSun.value.copy(sun);
/** The picture's quality (see view/quality, Look.stones): the stones and their shadows drawn or not. */
export function setStones(drawn: boolean) {
  stone.visible = shade.visible = drawn;
}

/** The stones of a ground: hidden whole while the picture's quality leaves them out, so no frame looks through their chunks. */
class StoneField extends THREE.Group {
  constructor() {
    super();
    Object.defineProperty(this, 'visible', { get: () => stone.visible, set: () => {} });
  }
}

/** The stones of a ground drawn on `grid`, from `seed`: in `tone` at their place, none within a cleared round (`x`, `z`, `size`) of `sites`. */
export function groundStones(grid: GroundGrid, seed: number, tone: (x: number, z: number, color: THREE.Color) => void, sites: readonly { x: number; z: number; size: number }[]): THREE.Group {
  const r = new Randomizer(seed);
  const thick = new Noise(seed + 1);
  const [fine, coarse] = [shapes(seed + 2, 2), shapes(seed + 2, 1)];
  const [wide, deep] = [grid.nx * grid.cellX, grid.nz * grid.cellZ];
  const color = new THREE.Color();
  const turn = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const group = new StoneField();
  const sheet = new THREE.PlaneGeometry(2, 2);
  sheet.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12).map((_, k) => +(k % 3 === 1)), 3));
  const [slope, level] = [new THREE.Vector3(), new THREE.Quaternion()];
  const each = Math.round(STONES / (CHUNKS * CHUNKS * KINDS));
  for (let cx = 0; cx < CHUNKS; cx++) {
    for (let cz = 0; cz < CHUNKS; cz++) {
      const middle = new THREE.Vector3(grid.x0 + ((cx + 0.5) / CHUNKS) * wide, 0, grid.z0 + ((cz + 0.5) / CHUNKS) * deep);
      middle.y = gridHeight(grid, middle.x, middle.z);
      const lod = new THREE.LOD();
      lod.position.copy(middle);
      const [near, far] = [new THREE.Group(), new THREE.Group()];
      const laid = new THREE.InstancedMesh(sheet, shade, each * KINDS);
      laid.count = 0;
      for (let kind = 0; kind < KINDS; kind++) {
        const shape = r.nextInt() % SHAPES;
        const mesh = new THREE.InstancedMesh(fine[shape], stone, each);
        let count = 0;
        for (let k = 0; k < each; k++) {
          const x = middle.x + r.range(-0.5, 0.5) * (wide / CHUNKS);
          const z = middle.z + r.range(-0.5, 0.5) * (deep / CHUNKS);
          const rare = r.nextFloat();
          const size = STONE_MIN + (STONE_MAX - STONE_MIN) * rare * rare * rare * rare;
          turn.set(r.range(-0.3, 0.3), r.range(-1, 1), r.range(-0.3, 0.3), r.range(-1, 1)).normalize();
          const flat = r.range(0.6, 1);
          const pale = r.range(0.75, 1.15);
          // strewn in fields: where the noise is low, only a lone one
          if (r.nextFloat() > 0.12 + 2.2 * Math.max(0, thick.fractal(x / 9000, 0.5, z / 9000, 3))) continue;
          if (sites.some((site) => (x - site.x) * (x - site.x) + (z - site.z) * (z - site.z) < site.size * site.size)) continue;
          matrix.compose(new THREE.Vector3(x, gridHeight(grid, x, z) + size * 0.12, z).sub(middle), turn, new THREE.Vector3(size, size * flat, size).multiplyScalar(0.5));
          mesh.setMatrixAt(count, matrix);
          tone(x, z, color);
          mesh.setColorAt(count++, color.multiplyScalar(pale));
          // its shadow lies on the slope it stands on
          const drop = (dx: number, dz: number) => (gridHeight(grid, x - dx, z - dz) - gridHeight(grid, x + dx, z + dz)) / (2 * size);
          level.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, slope.set(drop(size, 0), 1, drop(0, size)).normalize());
          matrix.compose(slope.set(x, gridHeight(grid, x, z), z).sub(middle), level, new THREE.Vector3().setScalar(size * 0.5));
          laid.setMatrixAt(laid.count++, matrix);
        }
        if (!count) continue;
        mesh.count = count;
        // from afar the same stones, coarser
        const small = new THREE.InstancedMesh(coarse[shape], stone, 0);
        small.instanceMatrix = mesh.instanceMatrix;
        small.instanceColor = mesh.instanceColor;
        small.count = count;
        for (const part of [mesh, small]) {
          part.computeBoundingSphere();
          part.receiveShadow = true;
          part.userData.shadowless = true;
        }
        near.add(mesh);
        far.add(small);
      }
      if (!near.children.length) continue;
      laid.computeBoundingSphere();
      if (laid.boundingSphere) laid.boundingSphere.radius += SHADE_REACH * STONE_MAX;
      near.add(laid);
      lod.addLevel(near, 0).addLevel(far, STONES_NEAR).addLevel(new THREE.Object3D(), STONES_REACH);
      group.add(lod);
    }
  }
  return group;
}
