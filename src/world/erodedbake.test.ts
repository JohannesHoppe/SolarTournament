import { afterEach, describe, expect, it, vi } from 'vitest';
import { bakeBody, erodedBody, type ErodedJob, keepBody, needsBody } from './eroded';

/** A worker of the test: bakes at once in this thread, or fails on its `failsAt`th body. */
class Bench {
  static failsAt = Infinity;
  static started = 0;
  static sent: ErodedJob[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  private count = 0;
  constructor() {
    Bench.started++;
  }
  postMessage(job: ErodedJob) {
    Bench.sent.push(job);
    const fails = ++this.count >= Bench.failsAt;
    queueMicrotask(() => (fails ? this.onerror?.() : this.onmessage?.({ data: { position: new Float32Array(9), normal: new Float32Array(9) } })));
  }
  terminate() {}
}

/** The bake afresh, its bodies unbaked. */
async function fresh() {
  vi.resetModules();
  Bench.started = 0;
  Bench.sent = [];
  const [bake, eroded] = [await import('./erodedbake'), await import('./eroded')];
  return { ...bake, ...eroded };
}

afterEach(() => {
  Bench.failsAt = Infinity;
  vi.unstubAllGlobals();
});

describe('the eroded bodies baked ahead', () => {
  it('bakes every body once, side by side, and draws the baked one', async () => {
    vi.stubGlobal('Worker', Bench);
    const { bakeErodedBodies, ERODED_JOBS, needsBody, erodedBody } = await fresh();
    await Promise.all([bakeErodedBodies(), bakeErodedBodies()]);
    expect(Bench.started).toBe(2);
    expect(Bench.sent).toHaveLength(ERODED_JOBS.length);
    expect(new Set(Bench.sent).size).toBe(ERODED_JOBS.length);
    expect(ERODED_JOBS.some(needsBody)).toBe(false);
    expect(erodedBody(ERODED_JOBS[0].form, ERODED_JOBS[0].cell).getAttribute('position').count).toBe(3);
  });

  it('goes on where a worker fails, its body left to be baked when it is drawn', async () => {
    vi.stubGlobal('Worker', Bench);
    Bench.failsAt = 2;
    const { bakeErodedBodies, ERODED_JOBS, needsBody } = await fresh();
    await bakeErodedBodies();
    expect(ERODED_JOBS.filter(needsBody).length).toBe(ERODED_JOBS.length - 2);
  });

  it('is over at once where there are no workers', async () => {
    vi.stubGlobal('Worker', undefined);
    const { bakeErodedBodies, ERODED_JOBS, needsBody } = await fresh();
    await bakeErodedBodies();
    expect(ERODED_JOBS.every(needsBody)).toBe(true);
  });
});

it('a body baked ahead is the one baked on the spot, and one drawn is not kept again', () => {
  const job: ErodedJob = { form: { seed: 5, blocks: [[0, 4, 0, 12]] }, cell: 4 };
  const spot = bakeBody(job);
  expect(needsBody(job)).toBe(true);
  keepBody(job, spot);
  expect(needsBody(job)).toBe(false);
  expect(erodedBody(job.form, job.cell).getAttribute('position').array).toBe(spot.position);
  keepBody(job, spot);
  const again = erodedBody(job.form, job.cell).getAttribute('position').array;
  expect(again).not.toBe(spot.position);
  expect(again).toEqual(spot.position);
});
