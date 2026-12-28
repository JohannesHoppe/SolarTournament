import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setFromAxisAngle } from '../detthree';
import { Attitude } from './attitude';

/** A canvas that notes each stroke: its color, its dash and the lines in it. */
function sheet() {
  const strokes: { color: string; dashed: boolean; lines: number }[] = [];
  let lines = 0;
  let dashed = false;
  const noted: Record<string, unknown> = {
    beginPath: () => void (lines = 0),
    lineTo: () => void lines++,
    setLineDash: (dash: number[]) => void (dashed = dash.length > 0),
    stroke: () => void strokes.push({ color: context.strokeStyle as string, dashed, lines }),
    measureText: () => ({ width: 30 }),
  };
  const context: Record<string, unknown> = new Proxy(noted, { get: (own, key: string) => own[key] ?? (() => {}) });
  return { canvas: { getContext: () => context, width: 0, height: 0 } as unknown as HTMLCanvasElement, strokes };
}

/** The attitude's strokes for a camera pitched up by `pitch` (rad), in a planet's air or not. */
function drawn(pitch: number, air = false) {
  const { canvas, strokes } = sheet();
  const attitude = new Attitude(canvas);
  attitude.setViewport(915, 412, 1);
  const camera = new THREE.PerspectiveCamera(75, 915 / 412, 1, 100_000);
  setFromAxisAngle(camera.quaternion, new THREE.Vector3(1, 0, 0), pitch);
  camera.updateMatrixWorld();
  attitude.update(camera, true, false, air ? new THREE.Vector3(0, 1, 0) : null);
  return { strokes, again: () => attitude.update(camera, true, false, air ? new THREE.Vector3(0, 1, 0) : null) };
}

describe('the attitude display', () => {
  it('draws all rungs of a look in one stroke, the hairlines under the lines', () => {
    const { strokes } = drawn(0);
    expect(strokes.map(({ dashed }) => dashed)).toEqual([false, true, false, false, true]);
    expect(new Set(strokes.map(({ color }) => color)).size).toBe(3);
    // the hairline of the solid lines takes in the horizon (two lines, unbent) and the rungs above it
    const [solidShade, dashedShade, horizon, above, below] = strokes.map(({ lines }) => lines);
    expect(horizon).toBe(2);
    expect(above).toBeGreaterThan(0);
    expect(solidShade).toBe(horizon + above);
    expect(dashedShade).toBe(below);
  });

  it('leaves out the looks no rung in view has', () => {
    // far up, every rung in view lies above the horizon
    expect(drawn(1).strokes.map(({ dashed }) => dashed)).toEqual([false, false]);
  });

  it('draws a planet’s horizon by itself, bold over its shade', () => {
    const { strokes } = drawn(0, true);
    expect(strokes.slice(0, 2).map(({ dashed, lines }) => [dashed, lines])).toEqual([[true, 2], [true, 2]]);
    expect(strokes).toHaveLength(6);
  });

  it('keeps its picture while the camera is not turned', () => {
    const { strokes, again } = drawn(0);
    const before = strokes.length;
    again();
    expect(strokes).toHaveLength(before);
  });
});
