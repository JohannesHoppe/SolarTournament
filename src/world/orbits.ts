import * as THREE from 'three';
import { asin, cos, cosh, log, log1p, sin, sinh } from '../detmath';

/**
 * Free flight in a body's gravity, in closed form from a start, so a piece of the field stands
 * wherever the field time puts it, alike on every browser (detmath only):
 *
 * - `kepler`: two bodies, a piece about a massive body's center (the black hole's), on whatever
 *   conic its start gives it (an ellipse, a parabola or a hyperbola), by universal variables.
 * - `hill`: a piece near a reference point on a circular orbit about a planet, in the frame that
 *   rides that point with the planet below (the Satellite Junkyard's, 5,000 km over Earth): the
 *   Clohessy–Wiltshire equations, the relative motion of two orbits that lie close together.
 */

/** Steps at most (Newton's, or a halving of the bracket where one would leave it; a halving a step reaches 1e-12 of a turn within 40 of them), and the share of a step it stops at (both fixed, so every browser stops alike). */
const KEPLER_STEPS = 100;
const KEPLER_TOLERANCE = 1e-12;

/** The Stumpff functions C(z) and S(z) (see kepler), into `stumpff`. */
const stumpff = { c: 0, s: 0 };
function stumpffOf(z: number) {
  if (z > 1e-6) {
    const root = Math.sqrt(z);
    stumpff.c = (1 - cos(root)) / z;
    stumpff.s = (root - sin(root)) / (z * root);
  } else if (z < -1e-6) {
    const root = Math.sqrt(-z);
    stumpff.c = (cosh(root) - 1) / -z;
    stumpff.s = (sinh(root) - root) / (-z * root);
  } else {
    stumpff.c = 1 / 2 - z / 24 + (z * z) / 720;
    stumpff.s = 1 / 6 - z / 120 + (z * z) / 5040;
  }
}

/** Kepler's equation in universal variables (see kepler): the conic's time to `chi`, times √mu, less √mu times `dt`; leaves chi's Stumpff functions in `stumpff`. */
function timeLeft(r0: number, radial: number, rootMu: number, alpha: number, dt: number, chi: number): number {
  stumpffOf(alpha * chi * chi);
  return ((r0 * radial) / rootMu) * chi * chi * stumpff.c + (1 - alpha * r0) * chi * chi * chi * stumpff.s + r0 * chi - rootMu * dt;
}

/**
 * Where a piece starting at `position` with `velocity` (relative to the body's center, units
 * and units/s) is after `dt` seconds about a body of strength `mu` (units³/s², its pull times
 * the square of the distance), and how fast it moves there, into `outPosition` and
 * `outVelocity` (either may be the start's own vector).
 */
export function kepler(mu: number, position: THREE.Vector3, velocity: THREE.Vector3, dt: number, outPosition: THREE.Vector3, outVelocity: THREE.Vector3) {
  const r0 = position.length();
  const rootMu = Math.sqrt(mu);
  const radial = position.dot(velocity) / r0;
  // the inverse of the semi-major axis: positive bound, negative unbound
  const alpha = 2 / r0 - velocity.lengthSq() / mu;
  let chi = rootMu * Math.abs(alpha) * dt;
  if (Math.abs(alpha) < 1e-12) chi = (rootMu * dt) / r0;
  else if (alpha < 0) {
    // a hyperbola: the guess grows with the logarithm of the time, as the hyperbolic anomaly
    // does far out (Vallado's start); the bound one's guess, linear in time, overshoots
    // so far on a clearly unbound conic that Newton's steps run off to infinity
    const a = 1 / alpha;
    const sign = dt < 0 ? -1 : 1;
    const span = (-2 * mu * alpha * dt) / (r0 * radial + sign * Math.sqrt(-mu * a) * (1 - r0 * alpha));
    if (span > 0 && Number.isFinite(span)) chi = sign * Math.sqrt(-a) * log(span);
  }
  // the time the conic takes to chi, less dt, rises with chi (its slope is the distance, never
  // negative): a bracket around its root keeps Newton's steps from running off where the
  // distance comes near zero (a conic falling nearly straight at the center), a step leaving it
  // taken as the bracket's middle. An ellipse's is the whole turn the time lies in, any other's
  // doubled out from zero until it holds the root
  const period = alpha > 0 ? (2 * Math.PI) / (rootMu * alpha * Math.sqrt(alpha)) : Infinity;
  let lo: number;
  let hi: number;
  if (Number.isFinite(period) && Math.abs(dt / period) < 1e6) {
    const lap = (2 * Math.PI) / Math.sqrt(alpha);
    const turns = Math.floor(dt / period);
    lo = turns * lap;
    hi = (turns + 1) * lap;
  } else {
    lo = dt < 0 ? -1 : 0;
    hi = dt < 0 ? 0 : 1;
    for (let k = 0; k < 64 && (dt < 0 ? timeLeft(r0, radial, rootMu, alpha, dt, lo) > 0 : timeLeft(r0, radial, rootMu, alpha, dt, hi) < 0); k++) {
      if (dt < 0) {
        hi = lo;
        lo *= 2;
      } else {
        lo = hi;
        hi *= 2;
      }
    }
  }
  if (!(chi > lo && chi < hi)) chi = (lo + hi) / 2;
  for (let k = 0; k < KEPLER_STEPS; k++) {
    const z = alpha * chi * chi;
    const f = timeLeft(r0, radial, rootMu, alpha, dt, chi);
    if (f === 0) break;
    if (f < 0) lo = chi;
    else hi = chi;
    const slope = ((r0 * radial) / rootMu) * chi * (1 - z * stumpff.s) + (1 - alpha * r0) * chi * chi * stumpff.c + r0;
    let next = chi - f / slope;
    if (!(next >= lo && next <= hi)) next = (lo + hi) / 2;
    const step = chi - next;
    chi = next;
    if (Math.abs(step) <= KEPLER_TOLERANCE * Math.max(1, Math.abs(chi))) break;
  }
  const z = alpha * chi * chi;
  stumpffOf(z);
  const f = 1 - ((chi * chi) / r0) * stumpff.c;
  const g = dt - (chi * chi * chi * stumpff.s) / rootMu;
  const px = f * position.x + g * velocity.x;
  const py = f * position.y + g * velocity.y;
  const pz = f * position.z + g * velocity.z;
  const r = Math.sqrt(px * px + py * py + pz * pz);
  const fDot = (rootMu / (r * r0)) * (z * chi * stumpff.s - chi);
  const gDot = 1 - ((chi * chi) / r) * stumpff.c;
  const vx = fDot * position.x + gDot * velocity.x;
  const vy = fDot * position.y + gDot * velocity.y;
  const vz = fDot * position.z + gDot * velocity.z;
  outPosition.set(px, py, pz);
  outVelocity.set(vx, vy, vz);
}

/** x − sin x (`sign` −1) or sinh x − x (`sign` 1), by its series for small x, where the difference would cancel away. */
function anomalyRest(x: number, sign: 1 | -1): number {
  if (Math.abs(x) >= 0.5) return sign < 0 ? x - sin(x) : sinh(x) - x;
  const x2 = x * x;
  let term = (x * x2) / 6;
  let sum = term;
  for (let k = 4; k <= 14; k += 2) {
    term *= (sign * x2) / (k * (k + 1));
    sum += term;
  }
  return sum;
}

/** A conic's shape as inboundIn reads it: the body's strength, e² − 1, e, 1/a (positive bound, negative unbound) and its parameter h²/mu. */
const shape = { mu: 0, e2m1: 0, e: 0, alpha: 0, p: 0 };

/** How long (s) the conic of `shape` takes from distance `r` on its way in to its periapsis (r at least the periapsis's distance). */
function toPeriapsis(r: number): number {
  const { mu, e2m1, e, alpha, p } = shape;
  if (alpha > 0) {
    if (e === 0) return 0;
    // 1 − cos E = (r/a − (1 − e)) / e, E the eccentric anomaly, taken as a half angle's sine
    const versine = Math.min(2, Math.max(0, (r * alpha + e2m1 / (1 + e)) / e));
    const anomaly = 2 * asin(Math.sqrt(versine / 2));
    return ((-e2m1 / (1 + e)) * anomaly + e * anomalyRest(anomaly, -1)) / (Math.sqrt(mu) * alpha * Math.sqrt(alpha));
  }
  if (alpha < 0) {
    // cosh F − 1 = (r/|a| − (e − 1)) / e, F the hyperbolic anomaly, taken as a half angle's sinh
    const half = Math.sqrt(Math.max(0, (-r * alpha - e2m1 / (e + 1)) / e) / 2);
    const anomaly = 2 * log1p(half + (half * half) / (1 + Math.sqrt(1 + half * half)));
    return ((e2m1 / (e + 1)) * anomaly + e * anomalyRest(anomaly, 1)) / (Math.sqrt(mu) * -alpha * Math.sqrt(-alpha));
  }
  // a parabola (Barker's equation); a straight fall where it has no angular momentum
  if (p === 0) return (Math.SQRT2 * r * Math.sqrt(r)) / (3 * Math.sqrt(mu));
  const d = Math.sqrt(Math.max(0, (2 * r) / p - 1));
  return 0.5 * Math.sqrt((p * p * p) / mu) * (d + (d * d * d) / 3);
}

/**
 * How long (s) a piece at `position` with `velocity` about a body of strength `mu` (see kepler)
 * takes until its conic next comes in to `radius` from the body's center, or to its periapsis
 * where that lies farther out: from the anomalies in closed form, an ellipse within a period, a
 * hyperbola and a parabola only while they still fall in (Infinity once they fly away; 0 for a
 * piece inside `radius` on its way in). Written for a conic close to a parabola too (1 − e,
 * e − 1 and the anomaly's rest taken without subtracting nearly equal numbers); Infinity where
 * the numbers give none.
 */
export function inboundIn(mu: number, position: THREE.Vector3, velocity: THREE.Vector3, radius: number): number {
  const r0 = position.length();
  const radial = position.dot(velocity) / r0;
  const energy = velocity.lengthSq() / 2 - mu / r0;
  const hx = position.y * velocity.z - position.z * velocity.y;
  const hy = position.z * velocity.x - position.x * velocity.z;
  const hz = position.x * velocity.y - position.y * velocity.x;
  const h2 = hx * hx + hy * hy + hz * hz;
  shape.mu = mu;
  shape.e2m1 = (2 * energy * h2) / (mu * mu);
  shape.e = Math.sqrt(Math.max(0, 1 + shape.e2m1));
  shape.alpha = (-2 * energy) / mu;
  shape.p = h2 / mu;
  if (shape.alpha <= 0 && radial >= 0) return Infinity;
  // the next periapsis: ahead on the way in, round the apoapsis on the way out
  const periapsis = radial < 0 ? toPeriapsis(r0) : (2 * Math.PI) / (Math.sqrt(mu) * shape.alpha * Math.sqrt(shape.alpha)) - toPeriapsis(r0);
  const nearest = shape.p / (1 + shape.e);
  const time = periapsis - (radius > nearest ? toPeriapsis(radius) : 0);
  return Number.isFinite(time) ? Math.max(0, time) : Infinity;
}

/**
 * The frame riding a circular orbit (see hill): `rate` its mean motion (rad/s), `up` away from
 * the planet's center, `ahead` along the orbit's flight, `normal` square to the orbit's plane
 * (up × ahead); all unit length and square to each other, in the arena's coordinates.
 */
export interface HillFrame {
  rate: number;
  up: THREE.Vector3;
  ahead: THREE.Vector3;
  normal: THREE.Vector3;
}

/**
 * Where a piece starting at `position` with `velocity` (in the frame riding the reference
 * orbit, from its reference point) is after `dt` seconds, and how fast it moves there, into
 * `outPosition` and `outVelocity` (either may be the start's own vector). Up and down it swings
 * once an orbit; a piece higher than the reference falls behind it, a lower one pulls ahead
 * (3/2 of the rate times its height, on average); one whose speed along the orbit is twice the
 * rate times its height less circles the reference point on an ellipse twice as long along the
 * orbit as high, once an orbit; across the orbit's plane it swings once an orbit.
 */
export function hill(frame: HillFrame, position: THREE.Vector3, velocity: THREE.Vector3, dt: number, outPosition: THREE.Vector3, outVelocity: THREE.Vector3) {
  const n = frame.rate;
  const x0 = position.dot(frame.up);
  const y0 = position.dot(frame.ahead);
  const z0 = position.dot(frame.normal);
  const u0 = velocity.dot(frame.up);
  const v0 = velocity.dot(frame.ahead);
  const w0 = velocity.dot(frame.normal);
  const angle = n * dt;
  const c = cos(angle);
  const s = sin(angle);
  const x = (4 - 3 * c) * x0 + (s / n) * u0 + (2 / n) * (1 - c) * v0;
  const y = 6 * (s - angle) * x0 + y0 - (2 / n) * (1 - c) * u0 + ((4 * s - 3 * angle) / n) * v0;
  const z = c * z0 + (s / n) * w0;
  const u = 3 * n * s * x0 + c * u0 + 2 * s * v0;
  const v = -6 * n * (1 - c) * x0 - 2 * s * u0 + (4 * c - 3) * v0;
  const w = -n * s * z0 + c * w0;
  outPosition.copy(frame.up).multiplyScalar(x).addScaledVector(frame.ahead, y).addScaledVector(frame.normal, z);
  outVelocity.copy(frame.up).multiplyScalar(u).addScaledVector(frame.ahead, v).addScaledVector(frame.normal, w);
}

/**
 * The tide a body at `position` feels in the frame riding the reference orbit (see hill), all
 * that is left of the planet's gravity once the frame's own fall takes out the rest (units/s²),
 * added into `target`: 3 rate² times its height up, and rate² times its distance across the
 * orbit's plane back towards it.
 */
export function hillTide(frame: HillFrame, position: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 {
  const n2 = frame.rate * frame.rate;
  target.addScaledVector(frame.up, 3 * n2 * position.dot(frame.up));
  return target.addScaledVector(frame.normal, -n2 * position.dot(frame.normal));
}

/** The frame's turn once an orbit as a body flying at `velocity` feels it (Coriolis: twice the rate times its velocity, turned a quarter about the orbit's axis; units/s²), added into `target`. */
export function hillTurn(frame: HillFrame, velocity: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 {
  const twice = 2 * frame.rate;
  target.addScaledVector(frame.up, twice * velocity.dot(frame.ahead));
  return target.addScaledVector(frame.ahead, -twice * velocity.dot(frame.up));
}
