import * as THREE from 'three';
import { inSky } from './insky';
import { dysnomiaFace, erisFace, haumeaFace, skyBody } from './face';

/**
 * The Long Ladder (the campaign's chapter 16, see docs/campaign/): the Ministry's chain of fuel
 * depots out past Pluto, its rungs. Two of them are flown, both in open space, their fields of
 * ice what drifts there: Haumea's ring, a thin band of water ice around the dwarf planet, the
 * elongated body itself in the ring's plane, spinning once in four hours; and Eris, one of the
 * brightest bodies known, its depot in orbit over it, its moon Dysnomia beside it. Where things are and how
 * they look.
 */

/**
 * Haumea seen from its ring: an ellipsoid of HAUMEA_AXES (units; its 2,322 by 1,704 by 1,026 km),
 * in the ring's plane as a body stands in its own ring's, some 50° long from 2,287 km off, ahead of
 * whoever arrives. Its long axis lies across the sky.
 */
const HAUMEA_DISTANCE = 220000;
export const HAUMEA_AT = inSky(-2.8, 0, HAUMEA_DISTANCE);
const HAUMEA_AXES = new THREE.Vector3(1, 0.44, 0.73).multiplyScalar(93000);

/** Eris beneath its depot: a ball ERIS_SIZE in radius (units), below and ahead of whoever arrives, bright as fresh snow; Dysnomia, its moon, small over it. */
const ERIS_DISTANCE = 200000;
export const ERIS_AT = inSky(-2.9, -0.46, ERIS_DISTANCE);
const ERIS_SIZE = 70000;
export const DYSNOMIA_AT = inSky(3.05, 0.22, ERIS_DISTANCE * 1.2);
const DYSNOMIA_SIZE = 6000;

/** The depot at Eris (Rung Two): where a fuel barge's lane ends, on the field's edge. */
export const DEPOT_AT = new THREE.Vector3(-50000, 4000, -30000);

/** Haumea's sky: the elongated body in its ring's plane, its flank with the red spot towards the field. */
export function haumea(): THREE.Group {
  const spot = new THREE.Vector3(0.35, 0.2, 1).normalize();
  const body = skyBody(HAUMEA_AT, HAUMEA_AXES, haumeaFace(spot));
  // its long axis (x) across the sky, its flank (z) towards the field
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), HAUMEA_AT.clone().negate().normalize());
  return new THREE.Group().add(body);
}

/** Eris's sky: the bright ball beneath the depot, Dysnomia over it. */
export function eris(): THREE.Group {
  return new THREE.Group().add(skyBody(ERIS_AT, ERIS_SIZE, erisFace()), skyBody(DYSNOMIA_AT, DYSNOMIA_SIZE, dysnomiaFace()));
}
