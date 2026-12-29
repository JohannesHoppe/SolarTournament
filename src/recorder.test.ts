import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { type InputFrame, InputRecorder, shipState } from './recorder';

const frame = (t: number) => ({ t, dt: 1 / 60 }) as InputFrame;

afterEach(() => vi.unstubAllGlobals());

describe('the input recorder', () => {
  it('keeps the last minute, oldest first, and gives its last seconds', () => {
    const recorder = new InputRecorder();
    for (let k = 0; k < 3700; k++) recorder.add(frame(k / 60));
    expect(recorder.frames()).toHaveLength(3600);
    expect(recorder.frames()[0].t).toBeCloseTo(100 / 60);
    expect(recorder.recording(1).frames).toHaveLength(61);
    expect(recorder.recording()).toMatchObject({ version: 1 });
    recorder.clear();
    expect(recorder.recording(5).frames).toEqual([]);
  });

  it('takes the ship as plain numbers', () => {
    const flight = { position: new THREE.Vector3(1, 2, 3), velocity: new THREE.Vector3(4, 5, 6), orientation: new THREE.Quaternion(), angularVelocity: new THREE.Vector3(0, 1, 0) };
    expect(shipState(flight)).toEqual({ position: [1, 2, 3], velocity: [4, 5, 6], orientation: [0, 0, 0, 1], spin: [0, 1, 0] });
  });

  it('saves the flight as a file and lets go of it only later', () => {
    vi.useFakeTimers();
    const link = { href: '', download: '', click: vi.fn() };
    vi.stubGlobal('document', { createElement: () => link });
    const [make, letGo] = [vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x'), vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined)];
    const recorder = new InputRecorder();
    recorder.add(frame(1));
    recorder.download();
    expect(link.click).toHaveBeenCalledOnce();
    expect(link.download).toMatch(/^flight-.*\.json$/);
    expect(make).toHaveBeenCalledOnce();
    expect(letGo).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(letGo).toHaveBeenCalledWith('blob:x');
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
});
