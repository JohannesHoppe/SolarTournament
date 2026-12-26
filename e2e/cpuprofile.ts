import type { CDPSession, Page } from '@playwright/test';

/**
 * Where the page's own work goes, function by function: Chromium's sampling profiler, summed up
 * as shares of the time the script ran. A busy machine stretches every function alike, so the
 * shares hold where the milliseconds do not.
 */

/** The time between two samples (µs): fine enough for a frame's parts, coarse enough to cost little. */
const INTERVAL = 500;

/** What of Chromium's profile is read (DevTools protocol, Profiler.Profile). */
export interface CpuProfile {
  nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] }[];
  samples?: number[];
  timeDeltas?: number[];
}

/** A function's share of the script's time: its own lines, and with everything it calls. */
export interface FunctionCost {
  name: string;
  self: number;
  total: number;
}

/** What the profiler calls the time no script ran. */
const RESTING = new Set(['(idle)', '(program)', '(root)']);

/** What the browser did for the page per frame besides its script, and in all (DevTools protocol, Performance.getMetrics). */
export interface FrameWork {
  /** How often a frame laid the page out and computed its styles: more than once is asked for by the script. */
  layouts: number;
  styles: number;
  /** Milliseconds a frame: laying out, computing styles, the script, everything on the page's thread. */
  layoutMs: number;
  styleMs: number;
  scriptMs: number;
  taskMs: number;
}

/** Starts the profiler; `stop` ends it and returns the profile and the work per frame. */
export async function startProfile(page: Page): Promise<{ stop: () => Promise<{ profile: CpuProfile; work: FrameWork }> }> {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: INTERVAL });
  await cdp.send('Performance.enable');
  await page.evaluate(() => {
    const shown = window as unknown as { framesShown: number };
    shown.framesShown = 0;
    const count = () => {
      shown.framesShown++;
      requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
  });
  /** Chromium's running totals by their names, with the frames shown so far. */
  const totals = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const frames = await page.evaluate(() => (window as unknown as { framesShown: number }).framesShown);
    return new Map([...metrics.map(({ name, value }) => [name, value] as const), ['frames', frames] as const]);
  };
  const before = await totals();
  await cdp.send('Profiler.start');
  return {
    stop: async () => {
      const { profile } = await cdp.send('Profiler.stop');
      const after = await totals();
      const spent = (name: string) => (after.get(name) ?? 0) - (before.get(name) ?? 0);
      const each = (name: string, scale = 1) => (spent(name) * scale) / (spent('frames') || 1);
      const work = { layouts: each('LayoutCount'), styles: each('RecalcStyleCount'), layoutMs: each('LayoutDuration', 1000), styleMs: each('RecalcStyleDuration', 1000), scriptMs: each('ScriptDuration', 1000), taskMs: each('TaskDuration', 1000) };
      return { profile, work };
    },
  };
}

/** Every function's share of the time the script ran, the garbage collector's included, the resting time left out. */
export function functionCosts(profile: CpuProfile): FunctionCost[] {
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const parents = new Map<number, number>();
  for (const node of profile.nodes) for (const child of node.children ?? []) parents.set(child, node.id);
  const nameOf = (id: number) => {
    const { functionName, url, lineNumber } = nodes.get(id)!.callFrame;
    const file = url.replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*$/, '');
    return `${functionName || '(anonymous)'}${file ? ` ${file}:${lineNumber + 1}` : ''}`;
  };
  const spent = new Map<number, number>();
  profile.samples?.forEach((id, i) => spent.set(id, (spent.get(id) ?? 0) + Math.max(0, profile.timeDeltas?.[i] ?? 0)));

  const costs = new Map<string, FunctionCost>();
  let ran = 0;
  for (const [leaf, time] of spent) {
    if (RESTING.has(nodes.get(leaf)!.callFrame.functionName)) continue;
    ran += time;
    // a function that calls itself counts once a sample
    const seen = new Set<string>();
    for (let id: number | undefined = leaf; id !== undefined; id = parents.get(id)) {
      if (RESTING.has(nodes.get(id)!.callFrame.functionName)) continue;
      const name = nameOf(id);
      let cost = costs.get(name);
      if (!cost) costs.set(name, (cost = { name, self: 0, total: 0 }));
      if (id === leaf) cost.self += time;
      if (!seen.has(name)) cost.total += time;
      seen.add(name);
    }
  }
  return [...costs.values()].map(({ name, self, total }) => ({ name, self: self / (ran || 1), total: total / (ran || 1) }));
}

/** The costliest functions as two plain-text tables: with what they call, and by their own lines. */
export function formatCosts(costs: FunctionCost[], rows = 60): string {
  const table = (title: string, by: 'self' | 'total') =>
    [title, ...[...costs].sort((a, b) => b[by] - a[by]).slice(0, rows).map((cost) => `${(cost[by] * 100).toFixed(1).padStart(6)} %  ${cost.name}`)].join('\n');
  return `${table("share of the script's time, with what it calls", 'total')}\n\n${table("share of the script's time, its own lines", 'self')}`;
}

/** The work per frame as a line. */
export const formatWork = (work: FrameWork) =>
  `per frame: ${work.layouts.toFixed(2)} layouts (${work.layoutMs.toFixed(2)} ms), ${work.styles.toFixed(2)} style passes (${work.styleMs.toFixed(2)} ms), script ${work.scriptMs.toFixed(1)} ms, the page's thread ${work.taskMs.toFixed(1)} ms in all`;
