import * as THREE from 'three';
import { cos, sin } from '../detmath';

/**
 * Where a world stands in a place's sky: `turn` round the field (rad, from +x towards +z), `up`
 * over its level (rad), `distance` off (units). A moon keeps one face to its planet, so the planet
 * stands still in the moon's sky, and which way the field lies beneath it is ours to choose: always
 * so that whoever arrives (ArenaProfile's `start`) has it ahead, a little to the side of the sun.
 */
export function inSky(turn: number, up: number, distance: number): THREE.Vector3 {
  return new THREE.Vector3(cos(up) * cos(turn), sin(up), cos(up) * sin(turn)).multiplyScalar(distance);
}
