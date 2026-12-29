import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { srgbByte } from '../srgb';
import { hazeUniforms } from '../view/haze';
import { behindAll } from './horizon';
import { Noise } from './noise';
import { Randomizer } from '../random';

/**
 * The faces of the worlds that stand in a place's sky and have no real map in the game: Haumea,
 * Eris and Dysnomia, Lantern, Granary, Charon, Uranus, Neptune and Earth over the Moon. Each is
 * painted once from its seed into a map of its color and one of its relief, laid out by longitude
 * and latitude, the first time its place is entered (see `paintFaces`): a face is a tenth of a
 * second's work, and a Host sees few of them in a session. Looks only.
 */
export interface Face {
  seed: number;
  /** The map's height in texels, twice as wide: about what the body measures on screen. */
  size: number;
  /** Its color at a point of the unit sphere (linear, into `color`), and its height there (a share of its radius). */
  paint: (p: THREE.Vector3, color: THREE.Color) => number;
  /** Craters strewn over it, from `least` to `most` in radius (rad), many small and few large; `fresh` the share with bright rays. */
  craters?: { count: number; least: number; most: number; fresh: number };
  /** The color of the light its air scatters along its lit limb; none without an air. */
  air?: number;
}

/** A crater's bowl is this deep over its radius, and its rim this high over the ground around it. */
const BOWL = 0.16;
const RIM = 0.05;
/** A fresh crater's rays reach this many of its radii. */
const RAYS = 5;

/** A face as painted: its color as sRGB bytes and its normals in the body's own frame as bytes, both RGBA, `width` by `height` texels from the south pole up. */
export interface PaintedFace {
  width: number;
  height: number;
  color: Uint8Array<ArrayBuffer>;
  normal: Uint8Array<ArrayBuffer>;
}

/** Paints a face; `axes` the body's half axes, for the normals of a stretched one. */
export function paintFace(face: Face, axes: THREE.Vector3): PaintedFace {
  const height = face.size;
  const width = height * 2;
  const points = new Float32Array(width * height * 3);
  const heights = new Float32Array(width * height);
  const colors = new Float32Array(width * height * 3);
  const p = new THREE.Vector3();
  const color = new THREE.Color();
  const turns = Array.from({ length: width }, (_, i) => [cos(((i + 0.5) / width) * Math.PI * 2), sin(((i + 0.5) / width) * Math.PI * 2)]);
  // three.js's sphere: u from 0 to 1 is the longitude, x = -cos, z = sin
  for (let j = 0, k = 0; j < height; j++) {
    const latitude = ((j + 0.5) / height - 0.5) * Math.PI;
    const [round, y] = [cos(latitude), sin(latitude)];
    for (let i = 0; i < width; i++, k++) {
      p.set(-turns[i][0] * round, y, turns[i][1] * round);
      heights[k] = face.paint(p, color);
      p.toArray(points, k * 3);
      color.toArray(colors, k * 3);
    }
  }
  if (face.craters) stamp(face.craters, new Randomizer(face.seed), width, height, points, heights, colors);

  const painted: PaintedFace = { width, height, color: new Uint8Array(width * height * 4), normal: new Uint8Array(width * height * 4) };
  const [here, east, north] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const surface = (i: number, j: number, out: THREE.Vector3) => {
    const k = Math.min(height - 1, Math.max(0, j)) * width + ((i + width) % width);
    return out.fromArray(points, k * 3).multiply(axes).multiplyScalar(1 + heights[k]);
  };
  for (let j = 0, k = 0; j < height; j++) {
    for (let i = 0; i < width; i++, k++) {
      surface(i + 1, j, east).sub(surface(i - 1, j, here));
      surface(i, j + 1, north).sub(surface(i, j - 1, here));
      // out of the body: eastward times northward
      east.cross(north).normalize();
      for (let c = 0; c < 3; c++) {
        painted.color[k * 4 + c] = srgbByte(colors[k * 3 + c]);
        painted.normal[k * 4 + c] = Math.round((east.getComponent(c) * 0.5 + 0.5) * 255);
      }
      painted.color[k * 4 + 3] = painted.normal[k * 4 + 3] = 255;
    }
  }
  return painted;
}

/** Strikes the craters into the heights and colors, each over the texels it reaches. */
function stamp(craters: NonNullable<Face['craters']>, r: Randomizer, width: number, height: number, points: Float32Array, heights: Float32Array, colors: Float32Array) {
  const at = new THREE.Vector3();
  for (let n = 0; n < craters.count; n++) {
    const y = r.range(-1, 1);
    const turn = r.range(0, Math.PI * 2);
    const flat = Math.sqrt(1 - y * y);
    at.set(cos(turn) * flat, y, sin(turn) * flat);
    // four times as many of half the size, as a surface is struck over its ages
    const radius = Math.min(craters.most, craters.least / Math.sqrt(r.range(0.0001, 1)));
    const fresh = r.nextFloat() < craters.fresh;
    const spokes = r.range(5, 11);
    const reach = radius * (fresh ? RAYS : 1.8);
    for (let j = 0; j < height; j++) {
      const row = points[j * width * 3 + 1];
      // no texel of a row farther off in latitude than the reach is in it (a chord is at least the height between)
      if (Math.abs(row - y) > reach) continue;
      for (let k = j * width; k < (j + 1) * width; k++) {
        const [dx, dy, dz] = [points[k * 3] - at.x, row - y, points[k * 3 + 2] - at.z];
        const off = Math.sqrt(dx * dx + dy * dy + dz * dz) / radius;
        if (off > reach / radius) continue;
        if (off < 1) heights[k] += radius * (BOWL * (off * off - 1) + RIM);
        else heights[k] += radius * RIM * (1 - THREE.MathUtils.smoothstep(off, 1, 1.8));
        const shade = off < 1 ? 0.88 : 1;
        // the rays: spokes of bright dust thinning out, uneven round the crater
        const ray = fresh ? (1 - off / RAYS) * (0.35 + 0.65 * Math.abs(sin((dx * at.y - dy * at.x + dz) * (spokes / radius)))) * (off < 1 ? 1 : 0.6) : 0;
        for (let c = 0; c < 3; c++) colors[k * 3 + c] = Math.min(1, colors[k * 3 + c] * shade * (1 + 0.7 * ray));
      }
    }
  }
}

const texture = (space: THREE.ColorSpace) => {
  const map = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  map.colorSpace = space;
  map.wrapS = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
};

/** The share of the place's ambient light on a world in its sky. */
const NIGHT = 0.25;

/** A world in a place's sky: `at` in the scene, `axes` its half axes (units), its `face` painted once its place is entered (see paintFaces), drawn behind everything that flies; `order` how its material is put there, where a ring goes round it (see world/horizon, beyondAll). */
export function skyBody(at: THREE.Vector3, axes: THREE.Vector3 | number, face: Face, order = <M extends THREE.Material>(material: M) => behindAll(material)): THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial> {
  const half = typeof axes === 'number' ? new THREE.Vector3(axes, axes, axes) : axes;
  const [map, normalMap] = [texture(THREE.SRGBColorSpace), texture(THREE.NoColorSpace)];
  const material = order(new THREE.MeshStandardMaterial({ map, normalMap, normalMapType: THREE.ObjectSpaceNormalMap, roughness: 1, metalness: 0 }));
  const behind = material.onBeforeCompile;
  const ordered = material.customProgramCacheKey.bind(material);
  const air = face.air === undefined ? null : { value: new THREE.Color(face.air) };
  material.onBeforeCompile = (shader, renderer) => {
    behind.call(material, shader, renderer);
    hazeUniforms(shader, material);
    // nothing near throws light back at a world: its night side is all but black
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= ${NIGHT};`);
    if (!air) return;
    shader.uniforms.airLight = air;
    // the air along the limb: thicker the flatter it is seen, lit where the sun reaches it, a little past the terminator
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 airLight;\nvoid main() {')
      .replace(
        '#include <opaque_fragment>',
        `#if NUM_DIR_LIGHTS > 0
    float airLimb = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    float airDay = clamp((dot(normal, directionalLights[0].direction) + 0.12) / 1.12, 0.0, 1.0);
    outgoingLight = mix(outgoingLight, airLight * directionalLights[0].color * airDay * 0.35, airLimb * airLimb * airLimb * 0.8);
  #endif
  #include <opaque_fragment>`,
      );
  };
  // how it is ordered in depth (behindAll) is part of its shader, and so of its key
  const key = ordered();
  material.customProgramCacheKey = () => `${key}-${air ? 'airy-face' : 'face'}`;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48).scale(half.x, half.y, half.z), material);
  mesh.position.copy(at);
  mesh.userData.shadowless = true;
  mesh.userData.paintFace = () => {
    const painted = paintFace(face, half);
    for (const [which, data] of [[map, painted.color], [normalMap, painted.normal]] as const) {
      // the one texel uploaded so far goes: a texture never grows on the GPU
      which.dispose();
      which.image = { data, width: painted.width, height: painted.height };
      which.needsUpdate = true;
    }
  };
  return mesh;
}

/** Paints the faces of the worlds hanging in `scene` that are not painted yet. */
export function paintFaces(scene: THREE.Object3D) {
  scene.traverse((object) => {
    const paint = object.userData.paintFace as (() => void) | undefined;
    if (!paint) return;
    delete object.userData.paintFace;
    paint();
  });
}

const { smoothstep } = THREE.MathUtils;
const tone = (r: number, g: number, b: number) => new THREE.Color(r, g, b);

/** A body of ice or rock: `light` ground with patches of `dark`, rough all over, cratered. */
function ground(seed: number, size: number, light: THREE.Color, dark: THREE.Color, craters: Face['craters'], options: { patches?: number; rough?: number; mark?: (p: THREE.Vector3, color: THREE.Color) => number } = {}): Face {
  const [patches, rough] = [new Noise(seed + 1), new Noise(seed + 2)];
  const { patches: scale = 2.2, rough: high = 0.012, mark } = options;
  return {
    seed,
    size,
    craters,
    paint: (p, color) => {
      const grain = rough.fractal(p.x * 9, p.y * 9, p.z * 9, 5);
      color.copy(light).lerp(dark, smoothstep(patches.fractal(p.x * scale, p.y * scale, p.z * scale, 5) + grain * 0.12, -0.12, 0.3));
      color.multiplyScalar(1 + grain * 0.35);
      return grain * high + (mark?.(p, color) ?? 0);
    },
  };
}

/** Fine lines where an old shell of ice has cracked: 1 on a line of `noise`'s zero, 0 a little off it. */
const crack = (noise: Noise, p: THREE.Vector3, scale: number, width: number) => 1 - smoothstep(Math.abs(noise.fractal(p.x * scale, p.y * scale, p.z * scale, 3)), 0, width);

/** Haumea: crystalline water ice, bright, dirty in long bands round it, with a dark red spot on the flank towards the field (`spot`, a unit vector). */
export function haumeaFace(spot: THREE.Vector3): Face {
  const edge = new Noise(16021);
  const red = tone(0.24, 0.09, 0.06);
  return ground(16020, 512, tone(0.78, 0.82, 0.86), tone(0.42, 0.44, 0.47), { count: 420, least: 0.012, most: 0.2, fresh: 0.06 }, {
    rough: 0.016,
    mark: (p, color) => {
      const off = p.distanceTo(spot) + 0.22 * edge.fractal(p.x * 5, p.y * 5, p.z * 5, 4);
      color.lerp(red, 0.85 * (1 - smoothstep(off, 0.16, 0.36)));
      return 0;
    },
  });
}

/** Eris: methane frost, as bright as fresh snow, yellowed in wide patches, hardly cratered. */
export const erisFace = (): Face => ground(16120, 512, tone(0.88, 0.88, 0.87), tone(0.56, 0.5, 0.4), { count: 150, least: 0.012, most: 0.12, fresh: 0.12 }, { patches: 1.6, rough: 0.012 });

/** Dysnomia, Eris's moon: dark, old and cratered. */
export const dysnomiaFace = (): Face => ground(16130, 128, tone(0.13, 0.12, 0.11), tone(0.05, 0.05, 0.05), { count: 90, least: 0.05, most: 0.35, fresh: 0.05 }, { rough: 0.03 });

/** Charon: grey water ice, its north pole stained red-brown, a belt of chasms round its middle, smoother south of it. */
export function charonFace(): Face {
  const [belt, edge] = [new Noise(15021), new Noise(15022)];
  const red = tone(0.17, 0.09, 0.065);
  return ground(15020, 256, tone(0.34, 0.33, 0.32), tone(0.19, 0.185, 0.18), { count: 220, least: 0.02, most: 0.18, fresh: 0.12 }, {
    rough: 0.018,
    mark: (p, color) => {
      color.lerp(red, 0.8 * smoothstep(p.y + 0.25 * edge.fractal(p.x * 3, p.y * 3, p.z * 3, 3), 0.62, 0.9));
      const chasm = crack(belt, p, 2, 0.03) * (1 - smoothstep(Math.abs(p.y - 0.12), 0.08, 0.24));
      color.multiplyScalar(1 - 0.45 * chasm);
      return -0.014 * chasm;
    },
  });
}

/** Granary: a small world of old, dirty ice, flooded once in dark plains, struck all over by what the Feeders bring. */
export const granaryFace = (): Face => ground(17120, 384, tone(0.5, 0.52, 0.55), tone(0.2, 0.2, 0.21), { count: 520, least: 0.013, most: 0.26, fresh: 0.09 }, { rough: 0.016 });

/** Bands of cloud round a body's axis: `at` the latitude's sine with the wind's swirl in it. */
function clouds(seed: number, size: number, air: number, paint: (p: THREE.Vector3, at: number, streak: number, color: THREE.Color) => void): Face {
  const [swirl, streaks] = [new Noise(seed + 1), new Noise(seed + 2)];
  return {
    seed,
    size,
    air,
    paint: (p, color) => {
      const at = p.y + 0.035 * swirl.fractal(p.x * 2.5, p.y * 7, p.z * 2.5, 4);
      // drawn out along the wind: fine across the latitudes, long round them
      paint(p, at, streaks.fractal(p.x * 2.2, at * 26, p.z * 2.2, 5), color);
      return 0;
    },
  };
}

/** Neptune: deep blue, faintly banded, with wisps of white methane ice high over it and a dark storm. */
export function neptuneFace(): Face {
  const [deep, pale, storm] = [tone(0.07, 0.17, 0.42), tone(0.17, 0.34, 0.62), tone(0.03, 0.08, 0.24)];
  // on the side towards the field, a little south of its middle
  const eye = new THREE.Vector3(0.72, -0.34, 0.6).normalize();
  const white = tone(0.8, 0.86, 0.95);
  return clouds(14020, 384, 0x86b4ee, (p, at, streak, color) => {
    color.copy(deep).lerp(pale, THREE.MathUtils.clamp(0.45 + 0.3 * sin(at * 11) + 0.6 * streak, 0, 1));
    const across = (p.y - eye.y) / 0.13;
    const round = Math.sqrt((p.x - eye.x) * (p.x - eye.x) + (p.z - eye.z) * (p.z - eye.z)) / 0.27;
    const off = Math.sqrt(across * across + round * round);
    color.lerp(storm, 0.75 * (1 - smoothstep(off, 0.6, 1.1)));
    // the wisps: in two belts, and along the storm's southern rim
    const belts = Math.max(1 - smoothstep(Math.abs(at + 0.55), 0, 0.12), 0.7 * (1 - smoothstep(Math.abs(at - 0.42), 0, 0.1)), across < 0 ? 1 - smoothstep(Math.abs(off - 1.15), 0, 0.22) : 0);
    color.lerp(white, 0.85 * belts * smoothstep(streak, 0.08, 0.4));
  });
}

/** Uranus: pale cyan and all but even, brighter towards its pole, its bands as faint as breath. */
export function uranusFace(): Face {
  const [dim, bright] = [tone(0.15, 0.4, 0.47), tone(0.38, 0.62, 0.66)];
  return clouds(13020, 256, 0xb8ecee, (_, at, streak, color) => {
    color.copy(dim).lerp(bright, THREE.MathUtils.clamp(0.25 + 0.6 * smoothstep(at, 0.1, 0.9) + 0.1 * sin(at * 17) + 0.2 * streak, 0, 1));
  });
}

/** Lantern: black under a thick air of hydrogen, its cloud belts only just told from each other by the starlight. */
export function lanternFace(): Face {
  const [dark, belt] = [tone(0.004, 0.004, 0.005), tone(0.026, 0.021, 0.019)];
  return clouds(17020, 384, 0x6a5a6e, (_, at, streak, color) => {
    color.copy(dark).lerp(belt, THREE.MathUtils.clamp(0.4 + 0.35 * sin(at * 14) + 0.9 * streak, 0, 1));
  });
}

/** Earth over the Moon, small in the sky: seas, land from green to desert, ice at its poles, and its clouds. */
export function earthFace(): Face {
  const [land, dry, cover] = [new Noise(19008), new Noise(19010), new Noise(19009)];
  const [sea, green, sand, white] = [tone(0.012, 0.05, 0.16), tone(0.05, 0.09, 0.03), tone(0.33, 0.24, 0.13), tone(0.85, 0.87, 0.9)];
  return {
    seed: 19008,
    size: 192,
    air: 0x7fb4ff,
    paint: (p, color) => {
      const ground = land.fractal(p.x * 1.7, p.y * 1.7, p.z * 1.7, 5);
      color.copy(sea);
      if (ground > 0.04) color.copy(green).lerp(sand, smoothstep(dry.fractal(p.x * 2, p.y * 2, p.z * 2, 3) + 0.4 - Math.abs(Math.abs(p.y) - 0.38), 0.05, 0.4));
      color.lerp(white, smoothstep(Math.abs(p.y) + 0.08 * ground, 0.86, 0.93));
      color.lerp(white, 0.9 * smoothstep(cover.fractal(p.x * 2.6, p.y * 5, p.z * 2.6, 5), 0.02, 0.32));
      return 0;
    },
  };
}
