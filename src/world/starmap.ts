import * as THREE from 'three';
import { asin, sin } from '../detmath';
import { celestial, eclipticDirection } from './celestial';
import type { StarList } from './starfile';
import { hazeUniforms } from '../view/haze';

/**
 * The real sky of the arenas in the solar system: the bright stars as Wikidata
 * knows them (see tools/sky, public/assets/sky/README.md), nearly every star the eye sees under a dark sky, as
 * points sharp at any size of the screen, and the Milky Way generated in code along the real
 * galactic plane (see world/milkyway) as a cube map behind them. From anywhere in the solar
 * system the stars stand where they stand seen from Earth: only the sun and the planets wander
 * among them.
 */

/** A body's north pole: right ascension and declination (degrees, ICRF, J2000). */
export interface Pole {
  ra: number;
  dec: number;
}

/**
 * Saturn's north pole (IAU WGCCRE 2015, Archinal et al. 2018, as NAIF's pck00011 holds it; its
 * drift of 0.04° a century left out): the ring lies in Saturn's equator, so the Rings of
 * Saturn's reference plane (its horizon, the world's y = 0) is square to it.
 */
export const SATURN_POLE: Pole = { ra: 40.589, dec: 83.537 };
/** Mercury's north pole (the same report; its drift of 0.03° a century left out). */
export const MERCURY_POLE: Pole = { ra: 281.0103, dec: 61.4155 };
/**
 * Europa's north pole (the same report; its drift of 0.009° a century and its nodding with
 * Jupiter's other moons, at most 1.086° in right ascension and 0.468° in declination, left out).
 */
export const EUROPA_POLE: Pole = { ra: 268.08, dec: 64.51 };

/** A planet's orbit as far as the sun's place seen from it goes: its inclination to the ecliptic and its ascending node's ecliptic longitude (degrees, J2000). */
export interface Orbit {
  inclination: number;
  node: number;
}

/**
 * The orbits of the planets the arenas lie at, J2000 mean elements from JPL's "Keplerian Elements
 * for Approximate Positions of the Major Planets" (Table 1, 1800 to 2050), their rates left out.
 */
export const MERCURY_ORBIT: Orbit = { inclination: 7.00497902, node: 48.33076593 };
export const JUPITER_ORBIT: Orbit = { inclination: 1.30439695, node: 100.47390909 };
export const SATURN_ORBIT: Orbit = { inclination: 2.48599187, node: 113.66242448 };

/** Degrees to radians. */
const DEG = Math.PI / 180;

/**
 * The ecliptic latitude (degrees) of the sun seen from a planet when it stands at ecliptic
 * longitude `longitude`: the sun seen from a planet wanders along that planet's orbital plane,
 * tilted by its inclination against the ecliptic about its line of nodes, so it stands at
 * asin(sin i · sin(λ − Ω)) (the planet at λ + 180° on the far side, as far below as the sun is
 * above).
 */
export function sunLatitude(orbit: Orbit, longitude: number): number {
  return asin(sin(orbit.inclination * DEG) * sin((longitude - orbit.node) * DEG)) / DEG;
}

/** The sun's direction in the celestial frame seen from a planet when it stands at ecliptic longitude `longitude` (see sunLatitude). */
export function sunInSky(orbit: Orbit, longitude: number, out = new THREE.Vector3()): THREE.Vector3 {
  return eclipticDirection(longitude, sunLatitude(orbit, longitude), out);
}

/**
 * The ecliptic longitude of the arenas' sun seen from Saturn near which sunLongitude looks: the
 * sun from Saturn in the middle of 2023 (JPL Horizons), when the ring stood open to it by 8 to 10°.
 */
const SUN_LONGITUDE = 151.69;

/** How far apart two longitudes lie (degrees, 0 to 180). */
const apart = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/**
 * The ecliptic longitude (degrees, 0 to 360) of the sun seen from Saturn for a sun in `sun` (a
 * direction of the world, whose up is Saturn's pole): where the sun on Saturn's orbital plane
 * (sunInSky) stands as high over Saturn's equator as `sun` over the world's plane, the one
 * nearest SUN_LONGITUDE. The sun's latitude changes with its longitude, so the height is found
 * by bisection between the degrees where it crosses; a sun higher or lower than the sun ever
 * stands over the ring (some 27°) gets the longitude where it comes nearest.
 */
export function sunLongitude(sun: THREE.Vector3): number {
  const pole = celestial(SATURN_POLE.ra, SATURN_POLE.dec);
  const height = sun.y / sun.length();
  const direction = new THREE.Vector3();
  const off = (l: number) => pole.dot(sunInSky(SATURN_ORBIT, l, direction)) - height;
  let best = SUN_LONGITUDE;
  let bestScore = Infinity;
  for (let l = 0; l < 360; l++) {
    let lo = l;
    let hi = l + 1;
    if (off(lo) * off(hi) > 0) {
      // no crossing within this degree: the nearest it comes, should no degree cross
      const score = 1000 + Math.abs(off(lo));
      if (score < bestScore) [best, bestScore] = [lo, score];
      continue;
    }
    for (let n = 0; n < 60; n++) {
      const mid = (lo + hi) / 2;
      if (off(lo) * off(mid) <= 0) hi = mid;
      else lo = mid;
    }
    const root = (lo + hi) / 2;
    if (apart(root, SUN_LONGITUDE) < bestScore) [best, bestScore] = [root, apart(root, SUN_LONGITUDE)];
  }
  return best % 360;
}

/**
 * A place on a body's ground whose sky is turned to it: the world's up is the local zenith. The
 * body's north pole, the place's latitude (degrees, north positive), the orbit of the planet the
 * body circles or is (its sun stands on that plane, see sunLatitude) and the sun's ecliptic
 * longitude seen from it (any date the place's story allows), and on which side of the sky its
 * sun stands: rising in the east, `morning`, or setting in the west.
 */
export interface Ground {
  pole: Pole;
  latitude: number;
  orbit: Orbit;
  longitude: number;
  morning: boolean;
}

/**
 * The zenith of a place (a unit direction in the celestial frame) whose sun stands in `sun` (a
 * direction of the world, y up): the direction that stands 90° − latitude from the body's pole
 * and 90° − the sun's height from the sun. Of the two such directions, the one that puts the sun
 * on the place's side of the sky (east of the meridian in the morning); null where none is (a sun
 * higher than it ever climbs at that latitude and date).
 */
export function zenith(ground: Ground, sun: THREE.Vector3): THREE.Vector3 | null {
  const pole = celestial(ground.pole.ra, ground.pole.dec);
  const toSun = sunInSky(ground.orbit, ground.longitude);
  const c = pole.dot(toSun);
  const toPole = sin(ground.latitude * DEG);
  const toSunHeight = sun.y / sun.length();
  // the zenith as a·pole + b·toSun + h·across: a + b·c = sin(latitude), a·c + b = sin(height)
  const a = (toPole - c * toSunHeight) / (1 - c * c);
  const b = (toSunHeight - c * toPole) / (1 - c * c);
  const rest = 1 - (a * a + b * b + 2 * a * b * c);
  if (rest < 0) return null;
  const across = pole.clone().cross(toSun).normalize();
  const inPlane = pole.clone().multiplyScalar(a).addScaledVector(toSun, b);
  for (const side of [1, -1]) {
    const up = inPlane.clone().addScaledVector(across, side * Math.sqrt(rest));
    // east at the place is the pole across the zenith; the morning sun stands east of the meridian
    const east = pole.clone().cross(up);
    if (east.dot(toSun) > 0 === ground.morning) return up.normalize();
  }
  return null;
}

/** The turn from a frame given by two directions (the first exact, the second within the plane they span) into another such frame. */
function frameTurn(fromUp: THREE.Vector3, fromSide: THREE.Vector3, toUp: THREE.Vector3, toSide: THREE.Vector3): THREE.Matrix4 {
  const basis = (up: THREE.Vector3, side: THREE.Vector3) => {
    const a = up.clone().normalize();
    const b = side.clone().addScaledVector(a, -side.dot(a)).normalize();
    return new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b));
  };
  return basis(toUp, toSide).multiply(basis(fromUp, fromSide).transpose());
}

/**
 * The turn from the celestial frame into the world for a sun in `sun` (a unit direction of the
 * world). In free space (every arena without `ground`), the world's up is Saturn's north pole and
 * the sun stands on Saturn's orbital plane at the longitude sunLongitude finds: the Rings of
 * Saturn's sky, which the other arenas take too (they have no pole of their own to turn by:
 * Jupiter's deck is the top of its clouds, square to the planet's radius, not to its axis; Earth
 * below the Satellite Junkyard is seen from the side). On a place's ground, the world's up is
 * its zenith (see zenith). Both directions match the world's exactly, so the turn is wholly fixed
 * and never mirrors.
 */
export function skyTurn(sun: THREE.Vector3, ground?: Ground): THREE.Matrix4 {
  const up = new THREE.Vector3(0, 1, 0);
  if (ground) {
    const top = zenith(ground, sun);
    if (!top) throw new Error('No zenith puts the sun where the place has it');
    return frameTurn(top, sunInSky(ground.orbit, ground.longitude), up, sun);
  }
  return frameTurn(celestial(SATURN_POLE.ra, SATURN_POLE.dec), sunInSky(SATURN_ORBIT, sunLongitude(sun)), up, sun);
}

/**
 * A star's light on screen (see starVertex) is its brightness (starfile's magnitudeFlux, by
 * Pogson's ratio) times this: a star of the sixth magnitude about 0.7, the limit of the
 * dark-adapted eye kept just visible; the faintest real ones about 0.11 (barely seen), a star
 * of the first magnitude 70, Sirius about 670.
 */
const STAR_GAIN = 0.7;
/**
 * The light (STAR_GAIN times the flux) at which a star's disk has grown to its full eight pixels
 * and its middle is well past the screen's white, about the magnitude 1.4: a screen shows no more
 * of it as brightness. What a star has beyond this is drawn as glare, as the eye sees a bright
 * star: a halo around the point that grows by GLARE_GROWTH of the disk's size for every doubling
 * of the light, up to GLARE_SIZE pixels (Sirius, some thirteen times past it, about 13), and holds
 * GLARE_LIGHT of the disk's light for each of them: the eye takes light by its doublings, and
 * drawn in full Sirius would stand in the sky as a second sun.
 */
const SATURATION = 50;
const GLARE_GROWTH = 0.17;
const GLARE_SIZE = 14;
const GLARE_LIGHT = 0.18;
/** The Milky Way's glow, as bright as its cube map holds it times this: its brightest star clouds (the map's 1) a dim 0.22, under the brightest stars. */
const GLOW_GAIN = 0.22;

/**
 * GLSL: the sky lies at infinity, on the far plane (clip depth 1), so everything drawn into the
 * depth buffer hides it, a far body drawn behind all that flies too (see behindAll in
 * world/horizon, a hair nearer): the stars' sphere follows the camera at a finite radius, nearer
 * than such a body would be.
 */
const AT_INFINITY = 'gl_Position.z = gl_Position.w;';

/** A built-in material of the sky (the stars generated in code, a nebula, the sun's glare) drawn at infinity (see AT_INFINITY). */
export function atInfinity<M extends THREE.Material>(material: M): M {
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.vertexShader = shader.vertexShader.replace('#include <logdepthbuf_vertex>', `${AT_INFINITY}\n  #include <logdepthbuf_vertex>`);
  };
  return material;
}

const starVertex = /* glsl */ `
  attribute vec3 tint;
  attribute float flux;
  uniform float brightness;
  uniform float pixelRatio;
  varying vec3 vColor;
  varying vec3 vGlare;
  varying float vCore;
  #include <fog_pars_vertex>
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    ${AT_INFINITY}
    // a star's light spread over a soft disk: the faint ones under two pixels, the bright ones up
    // to eight, so a bright star shows larger as well as brighter, as the eye takes it
    float light = flux * brightness;
    float core = min(light, ${SATURATION.toFixed(1)});
    float coreSize = clamp(1.6 + 0.9 * sqrt(core), 1.6, 8.0);
    // the light past the screen's white as glare around the disk, the wider the brighter the star
    float doublings = log2(max(light, 1e-6) / max(core, 1e-6));
    float glare = core * ${GLARE_LIGHT} * doublings;
    float size = min(coreSize * (1.0 + ${GLARE_GROWTH} * doublings), ${GLARE_SIZE.toFixed(1)});
    gl_PointSize = size * pixelRatio;
    vCore = size / coreSize;
    // the disk holds the star's light up to SATURATION (its bell over the square of its own size
    // holds 0.3 of it), the glare its own (its falloff over the point's square holds 0.052 of it)
    vColor = tint * core / (0.3 * coreSize * coreSize);
    vGlare = tint * glare / (0.052 * size * size);
    #include <fog_vertex>
  }
`;

const starFragment = /* glsl */ `
  varying vec3 vColor;
  varying vec3 vGlare;
  varying float vCore;
  #include <fog_pars_fragment>
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    vec2 q = p * vCore;
    float fall = exp(-2.5 * dot(q, q));
    float halo = max(1.0 - length(p), 0.0);
    halo *= halo;
    gl_FragColor = vec4(vColor * fall + vGlare * halo * halo, 1.0);
    #include <fog_fragment>
  }
`;

const glowVertex = /* glsl */ `
  uniform mat3 toCelestial;
  varying vec3 vCelestial;
  #include <fog_pars_vertex>
  void main() {
    vCelestial = toCelestial * position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    ${AT_INFINITY}
    #include <fog_vertex>
  }
`;

const glowFragment = /* glsl */ `
  uniform samplerCube glow;
  uniform float brightness;
  varying vec3 vCelestial;
  #include <fog_pars_fragment>
  void main() {
    gl_FragColor = vec4(textureCube(glow, vCelestial).rgb * brightness, 1.0);
    #include <fog_fragment>
  }
`;

/**
 * The real sky, at `radius` around the camera (it follows the camera with the sky, see Space):
 * the stars of `stars` as points and the glow of `glow` (a cube map in the celestial frame) on a
 * sphere inside them, both turned by `turn` from the celestial frame into the world, added to
 * the arena's space.
 */
export class Starmap {
  readonly group = new THREE.Group();
  private readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly sphere: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;

  constructor(stars: StarList, glow: THREE.CubeTexture, turn: THREE.Matrix4, radius: number) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(stars.directions.map((d) => d * radius), 3));
    geometry.setAttribute('tint', new THREE.BufferAttribute(stars.colors, 3));
    geometry.setAttribute('flux', new THREE.BufferAttribute(stars.fluxes, 1));
    this.points = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { brightness: { value: STAR_GAIN }, pixelRatio: { value: 1 } },
        vertexShader: starVertex,
        fragmentShader: starFragment,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        fog: true,
      }),
    );
    this.points.onBeforeRender = (renderer) => (this.points.material.uniforms.pixelRatio.value = renderer.getPixelRatio());
    this.points.frustumCulled = false;

    this.sphere = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.97, 48, 24),
      new THREE.ShaderMaterial({
        uniforms: { glow: { value: glow }, brightness: { value: GLOW_GAIN }, toCelestial: { value: new THREE.Matrix3() } },
        vertexShader: glowVertex,
        fragmentShader: glowFragment,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        side: THREE.BackSide,
        fog: true,
      }),
    );
    this.sphere.frustumCulled = false;
    // the glow first, the stars over it; the group drawn with the sky's (see Space), before
    // everything else of the transparent pass, so a planet drawn behind all (Earth below the
    // Satellite Junkyard) hides them as it hides the rest of the sky
    this.sphere.renderOrder = -2;
    this.points.renderOrder = -1;
    this.group.renderOrder = -1;
    this.group.add(this.sphere, this.points);
    this.turn(turn);
  }

  /** Turns the sky by `turn` from the celestial frame into the world (an arena's own sun, see skyTurn). */
  turn(turn: THREE.Matrix4) {
    this.points.quaternion.setFromRotationMatrix(turn);
    this.sphere.material.uniforms.toCelestial.value.setFromMatrix4(turn).transpose();
  }

  /** How bright the sky shows (1 in the dark; a near sun's glare drowns it), the stars and the glow alike. */
  setBrightness(share: number) {
    this.points.material.uniforms.brightness.value = STAR_GAIN * share;
    this.sphere.material.uniforms.brightness.value = GLOW_GAIN * share;
  }

  /** Shows the glow from another cube map (see Space.setDetail). */
  setGlow(glow: THREE.CubeTexture) {
    this.sphere.material.uniforms.glow.value = glow;
  }
}
