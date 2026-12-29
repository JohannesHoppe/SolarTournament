import { SPIRE_CELL, SPIRE_FORMS } from './battlefield';
import { ICE_FORMS } from './crack';
import { type BodyArrays, BODY_CELL, COARSER, type ErodedJob, keepBody, needsBody } from './eroded';
import { EROSIONS } from './throat';

/** Every eroded body the worlds draw, in the order a tournament's worlds are prepared: the fallen ice and the washed-out rock at every level of detail, the spires at their one. */
export const ERODED_JOBS: readonly ErodedJob[] = [
  ...[...ICE_FORMS, ...EROSIONS.map(({ form }) => form)].flatMap((form) => COARSER.map((times) => ({ form, cell: BODY_CELL * times }))),
  ...SPIRE_FORMS.map((form) => ({ form, cell: SPIRE_CELL })),
];
/** As many workers bake side by side. */
const WORKERS = 2;
/** A worker silent for this long over one body (ms) is given up: a phone takes some seconds for the largest. */
const SILENT = 30_000;

let baking: Promise<unknown> | null = null;

/**
 * Bakes the worlds' eroded bodies in background workers, seconds of reckoning that would stop the
 * picture as a world is entered; asked for once the title screen stands. The promise holds once
 * they are done. A body needed before, or one whose worker failed, is baked where it is needed: the
 * workers begin at the list's end, so a Host who joins a tournament at once, its worlds prepared
 * from the front, meets them in the middle and never waits for them.
 */
export function bakeErodedBodies(): Promise<unknown> {
  return (baking ??= bakeAll());
}

function bakeAll(): Promise<unknown> {
  if (typeof Worker === 'undefined') return Promise.resolve();
  const jobs = [...ERODED_JOBS];
  const work = () =>
    new Promise<void>((done) => {
      let worker: Worker;
      try {
        worker = new Worker(new URL('./eroded.worker.ts', import.meta.url), { type: 'module' });
      } catch {
        done();
        return;
      }
      let job: ErodedJob | undefined;
      let silent: ReturnType<typeof setTimeout>;
      const end = () => {
        clearTimeout(silent);
        worker.terminate();
        done();
      };
      const next = () => {
        clearTimeout(silent);
        do job = jobs.pop();
        while (job && !needsBody(job));
        if (!job) return end();
        silent = setTimeout(end, SILENT);
        worker.postMessage(job);
      };
      worker.onmessage = (event: MessageEvent<BodyArrays>) => {
        keepBody(job!, event.data);
        next();
      };
      worker.onerror = worker.onmessageerror = end;
      next();
    });
  return Promise.all(Array.from({ length: WORKERS }, work));
}
