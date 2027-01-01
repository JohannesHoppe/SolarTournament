import * as THREE from 'three';
import { Randomizer } from '../random';

/** How many short lines a fan of sparks is. */
const SPARKS = 90;

/** Where hot metal is thrown off, and when (s of its film). */
export interface Shower {
  seed: number;
  /** The world's pull (units/s²). */
  fall: number;
  /** From when until when metal is thrown off. */
  starts: number;
  stops: number;
  /** A welder's pauses: every `every` s, thrown off only for the first `burns` of them; none, and it never pauses. */
  pauses?: { every: number; burns: number };
}

/**
 * Sparks of an arc or a cutting beam in vacuum: short lines flying out straight in a fan
 * (3 to 13 m/s, most of them slow, towards +z and all round), white-hot to a dull red, sinking as slowly as the
 * world pulls. Reckoned in the shader from the film's time (`uniforms.time`), so they play alike
 * every time.
 */
export function sparks({ seed, fall, starts, stops, pauses = { every: 1, burns: 1 } }: Shower): THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const r = new Randomizer(seed);
  const [flight, own]: number[][] = [[], []];
  for (let k = 0; k < SPARKS; k++) {
    const way = new THREE.Vector3(r.range(-1, 1), r.range(-0.7, 1), r.range(-0.1, 1.3)).normalize().multiplyScalar(60 + 200 * r.nextFloat() * r.nextFloat());
    const mine = [r.nextFloat(), r.range(0.3, 1.1)];
    for (const tail of [0, 1]) {
      flight.push(way.x, way.y, way.z);
      own.push(...mine, tail);
    }
  }
  const geometry = new THREE.BufferGeometry();
  // each spark's place is reckoned in the shader; its flight stands in for one
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(flight, 3));
  geometry.setAttribute('own', new THREE.Float32BufferAttribute(own, 3));
  const lines = new THREE.LineSegments(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, burning: { value: new THREE.Vector2(starts, stops) }, pauses: { value: new THREE.Vector2(pauses.every, pauses.burns) }, pull: { value: fall / 2 } },
      vertexShader: /* glsl */ `
        uniform float time;
        uniform vec2 burning;
        uniform vec2 pauses;
        uniform float pull;
        attribute vec3 own;
        varying vec3 vHeat;
        void main() {
          float share = fract(time / own.y + own.x);
          float age = share * own.y;
          float born = time - age;
          float lit = step(burning.x, born) * step(born, burning.y) * step(mod(born, pauses.x), pauses.y);
          vec3 at = position * max(0.0, age - own.z * 0.018);
          at.y -= pull * age * age;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
          vHeat = mix(vec3(1.0, 0.88, 0.66), vec3(1.0, 0.22, 0.03), smoothstep(0.1, 0.75, share)) * lit * (1.0 - share) * (3.0 - 2.0 * own.z);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vHeat;
        void main() { gl_FragColor = vec4(vHeat, 1.0); }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  lines.frustumCulled = false;
  return lines;
}
