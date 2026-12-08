import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hill, hillTide, hillTurn, inboundIn, kepler, type HillFrame } from './orbits';

/** Steps a body through a point mass's gravity (leapfrog, small steps): what the closed form must match. */
function stepped(mu: number, position: THREE.Vector3, velocity: THREE.Vector3, seconds: number, step = 1 / 8000) {
  const p = position.clone();
  const v = velocity.clone();
  const a = new THREE.Vector3();
  const pull = (at: THREE.Vector3) => {
    const r = at.length();
    return a.copy(at).multiplyScalar(-mu / (r * r * r));
  };
  const steps = Math.round(seconds / step);
  v.addScaledVector(pull(p), step / 2);
  for (let k = 0; k < steps; k++) {
    p.addScaledVector(v, step);
    v.addScaledVector(pull(p), k === steps - 1 ? step / 2 : step);
  }
  return { p, v };
}

// the Event Horizon's hole: 1 g at 2 km (units: 196.2 units/s² at 40,000 units)
const MU = 196.2 * 40000 * 40000;

describe('a piece on its own conic about the hole', () => {
  it('comes round a circular orbit to where it started, once a period', () => {
    const r = 28000;
    const speed = Math.sqrt(MU / r);
    const period = (2 * Math.PI * r) / speed;
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    kepler(MU, new THREE.Vector3(r, 0, 0), new THREE.Vector3(0, 0, -speed), period, p, v);
    expect(p.distanceTo(new THREE.Vector3(r, 0, 0))).toBeLessThan(1e-3);
    expect(v.distanceTo(new THREE.Vector3(0, 0, -speed))).toBeLessThan(1e-6);
  });

  it('flies an ellipse, a hyperbola and a fall where gravity, stepped finely, takes it', () => {
    const start = new THREE.Vector3(30000, 2500, 0);
    for (const velocity of [new THREE.Vector3(0, 40, -3400), new THREE.Vector3(600, 0, -4300), new THREE.Vector3(-900, 0, -900)]) {
      for (const seconds of [3, 40, 140]) {
        const p = new THREE.Vector3();
        const v = new THREE.Vector3();
        kepler(MU, start, velocity, seconds, p, v);
        const truth = stepped(MU, start, velocity, seconds);
        // a fall passes the hole close: only until it comes near
        if (truth.p.length() < 8000) continue;
        expect(p.distanceTo(truth.p)).toBeLessThan(2);
        expect(v.distanceTo(truth.v)).toBeLessThan(0.1);
      }
    }
  });

  it('flies a clearly unbound conic, as a comet kicks a piece, where gravity takes it for minutes', () => {
    const start = new THREE.Vector3(28000, 0, 0);
    const energy = (p: THREE.Vector3, v: THREE.Vector3) => v.lengthSq() / 2 - MU / p.length();
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    // the orbit's own 3348 units/s and a kick of up to half a comet's speed, out- and inwards; and far beyond
    for (const velocity of [new THREE.Vector3(0, 0, -6000), new THREE.Vector3(0, 0, -8000), new THREE.Vector3(0, 300, -9500), new THREE.Vector3(3000, 0, -7000), new THREE.Vector3(-2500, 0, -7000), new THREE.Vector3(0, 0, -20000)]) {
      const truth = { p: start.clone(), v: velocity.clone(), at: 0 };
      for (const seconds of [2, 60, 140, 300, 600]) {
        kepler(MU, start, velocity, seconds, p, v);
        expect(Number.isFinite(p.x + p.y + p.z + v.x + v.y + v.z)).toBe(true);
        expect(Math.abs(energy(p, v) / energy(start, velocity) - 1)).toBeLessThan(1e-9);
        const leg = stepped(MU, truth.p, truth.v, seconds - truth.at, 1 / 1000);
        Object.assign(truth, { p: leg.p, v: leg.v, at: seconds });
        expect(p.distanceTo(truth.p) / truth.p.length()).toBeLessThan(1e-6);
        expect(v.distanceTo(truth.v)).toBeLessThan(0.1);
      }
    }
  });

  it('flies a conic falling nearly straight at the hole where gravity takes it, and keeps its energy past it', () => {
    const start = new THREE.Vector3(30000, 0, 0);
    const energy = (p: THREE.Vector3, v: THREE.Vector3) => v.lengthSq() / 2 - MU / p.length();
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    // released at rest or with a sliver of sideways speed (a ring's housing knocking a rock to a
    // stop), falling in, and pushed out at less than the escape speed: eccentricities next to 1
    for (const radial of [0, -800, 2000]) {
      for (const across of [1e-6, 1e-3, 0.5, 20]) {
        const velocity = new THREE.Vector3(radial, 0, -across);
        for (const seconds of [2, 5, 8, 30, 90, 400]) {
          kepler(MU, start, velocity, seconds, p, v);
          expect(Number.isFinite(p.x + p.y + p.z + v.x + v.y + v.z)).toBe(true);
          expect(p.length()).toBeLessThan(2 * MU / Math.max(1, -2 * energy(start, velocity)) + 1);
          if (p.length() > 4000) expect(Math.abs(energy(p, v) / energy(start, velocity) - 1)).toBeLessThan(1e-6);
          const truth = stepped(MU, start, velocity, seconds, 1 / 4000);
          if (seconds > 8 || truth.p.length() < 6000) continue;
          expect(p.distanceTo(truth.p)).toBeLessThan(2);
        }
      }
    }
  });

  it('keeps its energy over a round', () => {
    const start = new THREE.Vector3(45000, -1000, 12000);
    const velocity = new THREE.Vector3(-800, 30, 2700);
    const energy = (p: THREE.Vector3, v: THREE.Vector3) => v.lengthSq() / 2 - MU / p.length();
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (const seconds of [1, 77, 300, 1000]) {
      kepler(MU, start, velocity, seconds, p, v);
      expect(Math.abs(energy(p, v) / energy(start, velocity) - 1)).toBeLessThan(1e-9);
    }
  });

  it('comes in to a distance when its conic, flown, first gets there; never once it flies away unbound', () => {
    const start = new THREE.Vector3(30000, 2500, 0);
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    const distance = (velocity: THREE.Vector3, t: number) => (kepler(MU, start, velocity, t, p, v), p.length());
    // an ellipse falling in, one flying out round its apoapsis first, a hyperbola falling in
    for (const velocity of [new THREE.Vector3(-900, 0, -1500), new THREE.Vector3(900, 0, -1500), new THREE.Vector3(-5000, 0, -1500)]) {
      const radius = 8000;
      let t = 0;
      while (distance(velocity, t + 1) > radius && t < 1e5) t++;
      let low = t;
      let high = t + 1;
      for (let k = 0; k < 50; k++) {
        const mid = (low + high) / 2;
        if (distance(velocity, mid) > radius) low = mid;
        else high = mid;
      }
      expect(inboundIn(MU, start, velocity, radius)).toBeCloseTo(high, 6);
    }
    expect(inboundIn(MU, start, new THREE.Vector3(5000, 0, -1500), 8000)).toBe(Infinity);
  });

  it('comes in alike just under, at and just over the speed that escapes, without the numbers cancelling', () => {
    const start = new THREE.Vector3(30000, 2500, 0);
    const escape = Math.sqrt((2 * MU) / start.length());
    const along = (share: number) => new THREE.Vector3(-1, 0, -0.01).setLength(escape * share);
    const parabola = inboundIn(MU, start, along(1), 7000);
    expect(parabola).toBeGreaterThan(0);
    for (const share of [1 - 1e-9, 1 + 1e-9, 1 - 1e-12, 1 + 1e-12]) expect(inboundIn(MU, start, along(share), 7000) / parabola).toBeCloseTo(1, 6);
  });
});

// the Satellite Junkyard's frame: 5,000 km over Earth, once around in 3.35 h
const FRAME: HillFrame = { rate: Math.sqrt(3.986004418e14 / (11371000 * 11371000 * 11371000)), up: new THREE.Vector3(0, 1, 0), ahead: new THREE.Vector3(0, 0, -1), normal: new THREE.Vector3(-1, 0, 0) };

describe('a piece beside the orbit a field rides', () => {
  it('lands where the tide and the frame turning, stepped finely, take it', () => {
    const start = new THREE.Vector3(1200, -800, 2000);
    const velocity = new THREE.Vector3(300, -150, 420);
    const p = start.clone();
    const v = velocity.clone();
    const a = new THREE.Vector3();
    const step = 1 / 100;
    for (let k = 0; k < 600 * 100; k++) {
      hillTurn(FRAME, v, hillTide(FRAME, p, a.set(0, 0, 0)));
      v.addScaledVector(a, step);
      p.addScaledVector(v, step);
    }
    const q = new THREE.Vector3();
    const w = new THREE.Vector3();
    hill(FRAME, start, velocity, 600, q, w);
    expect(q.distanceTo(p)).toBeLessThan(2);
    expect(w.distanceTo(v)).toBeLessThan(0.01);
  });

  it('closes a loop once an orbit; a piece higher up falls behind, a lower one pulls ahead', () => {
    const n = FRAME.rate;
    expect((2 * Math.PI) / n / 3600).toBeCloseTo(3.35, 2);
    // speed along the orbit twice the rate times the height less: a closed loop
    const start = new THREE.Vector3(0, 2000, 0);
    const q = new THREE.Vector3();
    const w = new THREE.Vector3();
    hill(FRAME, start, new THREE.Vector3(0, 0, 2 * n * 2000), (2 * Math.PI) / n, q, w);
    expect(q.distanceTo(start)).toBeLessThan(1e-6);
    // at rest beside the reference, higher: behind it after a while, lower: ahead
    hill(FRAME, start, new THREE.Vector3(), 600, q, w);
    expect(q.dot(FRAME.ahead)).toBeLessThan(0);
    hill(FRAME, start.clone().negate(), new THREE.Vector3(), 600, q, w);
    expect(q.dot(FRAME.ahead)).toBeGreaterThan(0);
  });
});
