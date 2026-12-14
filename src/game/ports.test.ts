import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { destroyedLog, recordingCabin, recordingSparks, shipFor } from '../test/round';
import { NO_CABIN, NO_SPARKS, type Cabin, type Sparks } from './ports';

const at = new THREE.Vector3(1, 2, 3);
const up = new THREE.Vector3(0, 1, 0);

/** Every call a port takes, once. */
function use(sparks: Sparks, cabin: Cabin) {
  sparks.sparks(at, new THREE.Color(1, 0, 0), 4);
  sparks.explosion(at, 30, up);
  sparks.debris(at, up, 2);
  cabin.flash(5, 'Impact', 1.5);
  cabin.damaged();
  const said = cabin.say('line', 'urgent');
  cabin.linkHit(0.5, 0.4);
  cabin.play('explosion', { volume: 1 });
  cabin.beep(1320, 0.07, 0.15);
  cabin.jolt(0.8);
  return said;
}

describe('ports', () => {
  it('shows nothing and says nothing where nobody watches', () => {
    expect(use(NO_SPARKS, NO_CABIN)).toBe(false);
  });

  it('records what a round asked of the screen and the headset, in order', () => {
    const sparks = recordingSparks();
    const cabin = recordingCabin();
    expect(use(sparks, cabin)).toBe(true);
    expect(sparks.calls.map(([name]) => name)).toEqual(['sparks', 'explosion', 'debris']);
    expect(sparks.calls[0]).toEqual(['sparks', [1, 2, 3], 0xff0000, 4]);
    expect(cabin.calls.map(([name]) => name)).toEqual(['flash', 'damaged', 'say', 'linkHit', 'play', 'beep', 'jolt']);
    expect(recordingCabin(false).say('line')).toBe(false);
  });

  it('keeps every death it is told of', () => {
    const { destroyed, deaths } = destroyedLog();
    const victim = shipFor('victim');
    const killer = shipFor('killer', 'alien', true);
    destroyed(victim, killer, 'ram', 'ship', 400);
    expect(deaths).toEqual([{ victim, killer, cause: 'ram', what: 'ship', impact: 400, note: undefined }]);
    expect(killer.isLocal).toBe(true);
  });
});
