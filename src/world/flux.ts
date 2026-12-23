import * as THREE from 'three';
import { reliefGround } from './boneyard';
import { behindAll, moonBeyond } from './horizon';
import { pixelTexture } from '../view/textures';
import { Noise } from './noise';
import { FLUX_AT, FLUX_RADIUS, GROUND_HALF, groundRelief, JUPITER_AT, LAND, PATERA, PATERA_RADIUS, PIT_FLOOR, surfaceHeight } from './io';

/**
 * How Flux on Io looks (where things are in world/io): the ground of the field as the piece it
 * collides as (its relief, see Relief), the crater floor's photograph tinted to Io's sulfur
 * yellow; the lava lake glowing on the patera's floor; the flux tube, a column of faint violet
 * light up into the sky; the plains beyond, in patches of yellow, orange, white and black, and
 * the plasma torus, Io's own sulfur ionized and spread round Jupiter along Io's orbit, which Io
 * flies inside: a faint violet band across the sky through Jupiter, drawn behind everything.
 */

/** The torus's band: a cylinder TORUS_REACH round the field, TORUS_WIDTH of it tall, its middle brightest; violet, faint (TORUS_GLOW), added to the sky. */
const TORUS_REACH = 230000;
const TORUS_WIDTH = 0.3;
const TORUS_GLOW = 0.22;
const TORUS_COLOR = 0xb070ff;

/** The plasma torus as Io sees it from inside: a band across the sky in the plane of Io's orbit, through Jupiter (see world/io, JUPITER_AT). */
function plasmaTorus(): THREE.Mesh {
  const toward = JUPITER_AT.clone().normalize();
  const along = new THREE.Vector3().crossVectors(toward, new THREE.Vector3(0, 1, 0)).normalize();
  const axis = new THREE.Vector3().crossVectors(toward, along).normalize();
  // the cylinder's own axis (y) turned onto the orbit's pole, without trigonometry
  const turn = new THREE.Matrix4().makeBasis(along, axis, new THREE.Vector3().crossVectors(along, axis));
  const fade = pixelTexture(64, (_, y, rgb) => {
    const middle = 1 - Math.abs((y / 63) * 2 - 1);
    rgb[0] = rgb[1] = rgb[2] = middle * middle;
  });
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(TORUS_REACH, TORUS_REACH, TORUS_REACH * TORUS_WIDTH, 128, 1, true).applyMatrix4(turn),
    behindAll(new THREE.MeshBasicMaterial({ color: TORUS_COLOR, map: fade, transparent: true, opacity: TORUS_GLOW, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false })),
  );
  band.userData.shadowless = true;
  return band;
}

/** Io's sulfur lit faintly by Jupiter's glow and the lava's. */
const IO_GLOW = 0x2a2214;

/** The ground of the field in its box's frame (`half` its half extents), on the relief world/io gives, in the plains' tones (see reliefGround). */
export const ioGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, sulfurTone, IO_GLOW, { soil: 'sand' });

/** The lava lake: a crust of dark rock cracked over molten lava, glowing orange through the cracks; a disk on the patera's floor, a little short of its rim. */
const LAVA_GLOW = new THREE.Color(1, 0.36, 0.08).multiplyScalar(1.6);
const LAKE_SHARE = 0.85;
/** The flux tube's glow: violet, faint, its column some 20 km tall, a brighter core within. */
const FLUX_COLOR = new THREE.Color(0.55, 0.3, 1);
const FLUX_HEIGHT = 400000;

/** Io's colors beyond the field: sulfur yellow, orange and white, with black lava flows, in patches. */
const SULFUR = new THREE.Color(0.48, 0.42, 0.18);
const ORANGE = new THREE.Color(0.45, 0.24, 0.08);
const FROST = new THREE.Color(0.55, 0.54, 0.48);
const BASALT = new THREE.Color(0.05, 0.04, 0.035);
const patches = new Noise(7008);
const flows = new Noise(7009);

/** The patera's lava lake and the flux tube, in the field. */
export function fluxScenery(): THREE.Group {
  const group = new THREE.Group();
  // the lake: a cracked crust drawn as a disk whose glow comes through the cracks (a noise texture of veins)
  const cracks = lakeTexture();
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(PATERA_RADIUS * LAKE_SHARE, 64),
    new THREE.MeshBasicMaterial({ map: cracks, color: LAVA_GLOW, toneMapped: false }),
  );
  lake.geometry.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1));
  lake.position.set(PATERA.x, PIT_FLOOR + 20, PATERA.z);
  group.add(lake);
  group.add(fluxTube());
  return group;
}

/** The glow's share at the column's axis in its broad halo and its narrow core, and their widths (units, as gaussians' radii): the halo fading out by the tube's edge. */
const HALO = { strength: 0.05, width: FLUX_RADIUS * 0.45 };
const CORE = { strength: 0.12, width: FLUX_RADIUS * 0.15 };
/** How high the glow rises from the ground before it is full (units, 200 m), and where along its height it fades out into the sky. */
const FOOT = 4000;
const FADE_FROM = 0.5;

/**
 * The flux tube: a column of glowing gas, as bright as the line of sight runs through it, so it
 * has no edge: each pixel's glow summed across the column from how near the line of sight passes
 * its axis (a narrow core in a broad halo, both gaussian), drawn on the column's far side only so
 * every line of sight is counted once; additive, never written to the depth; soft at its foot
 * and fading out high in the sky.
 */
function fluxTube(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      color: { value: FLUX_COLOR },
      axis: { value: new THREE.Vector2(FLUX_AT.x, FLUX_AT.z) },
      halo: { value: new THREE.Vector2(HALO.strength, HALO.width) },
      core: { value: new THREE.Vector2(CORE.strength, CORE.width) },
      rise: { value: new THREE.Vector3(LAND, FOOT, FLUX_HEIGHT) },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform vec2 axis;
      uniform vec2 halo;
      uniform vec2 core;
      uniform vec3 rise;
      varying vec3 vWorld;
      void main() {
        vec2 sight = vWorld.xz - cameraPosition.xz;
        vec2 toAxis = axis - cameraPosition.xz;
        float run = length(sight);
        float miss = run > 1.0 ? abs(toAxis.x * sight.y - toAxis.y * sight.x) / run : length(toAxis);
        float glow = halo.x * exp(-miss * miss / (halo.y * halo.y)) + core.x * exp(-miss * miss / (core.y * core.y));
        float up = vWorld.y - rise.x;
        glow *= smoothstep(0.0, rise.y, up) * (1.0 - smoothstep(rise.z * ${FADE_FROM.toFixed(2)}, rise.z, up));
        gl_FragColor = vec4(color * glow, 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    toneMapped: false,
  });
  const column = new THREE.Mesh(new THREE.CylinderGeometry(FLUX_RADIUS, FLUX_RADIUS, FLUX_HEIGHT, 48, 1, true), material);
  column.position.set(FLUX_AT.x, LAND + FLUX_HEIGHT / 2, FLUX_AT.z);
  column.userData.shadowless = true;
  return column;
}

/** The lava lake's crust: dark plates, the glow coming through the cracks between them (white where it shows, multiplied by the lake's color). */
function lakeTexture(): THREE.CanvasTexture {
  const veins = new Noise(7010);
  return pixelTexture(256, (x, y, rgb) => {
    // a ridged noise is near 1 along its ridges: the cracks
    const glow = Math.max(0, Math.min(1, (veins.fractal(x / 24, 0.5, y / 24, 3, true) - 0.55) * 4));
    rgb.fill(0.06 + 0.94 * glow);
  });
}

/** Io's plains at (x, z): sulfur in yellow, orange and white frost, the black of fresh lava flows in long tongues. */
function sulfurTone(x: number, z: number, color: THREE.Color) {
  const p = patches.fractal(x / 50000, 0.4, z / 50000, 3);
  color.copy(SULFUR).lerp(p > 0.1 ? ORANGE : FROST, Math.min(1, Math.abs(p) * 2));
  const flow = flows.fractal(x / 120000, 0.6, z / 20000, 3);
  if (flow > 0.35) color.lerp(BASALT, Math.min(1, (flow - 0.35) * 5));
}

/** The plains beyond the field's ground, from 3.4 km out to their horizon some 25 km away, drawn behind everything. */
export function io(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, 25 * 20000, surfaceHeight, sulfurTone, IO_GLOW, 'sand').add(fluxScenery(), plasmaTorus());
}
