import { HOLDER_NOTES, RASK_GRUMBLES, TALLY_GRUMBLES } from '../music/lines';
import { recentWindow } from '../sound/chatter';
import type { Holder } from './debt';

/**
 * Whoever holds the debt grumbles about the dying (docs/campaign/STORY.md, "Prints"): a clone lost
 * in a job costs a print, and Rask (later Ma Tally, later the anonymous holder's office, its notes
 * read out by Nicole) says so on the comm. Never every death: at most once each GRUMBLE_GAP
 * seconds, silent GRUMBLE_SILENCE of the time anyway, and never one of the pool's last few lines
 * again. Nobody grumbles once admission settled the debt.
 */
export const GRUMBLES: Record<Holder, readonly string[]> = { rask: RASK_GRUMBLES, tally: TALLY_GRUMBLES, held: HOLDER_NOTES, free: [] };
export const GRUMBLE_GAP = 90;
export const GRUMBLE_SILENCE = 0.4;

export class Grumbles {
  private last = -Infinity;
  private readonly recent = new Map<Holder, string[]>();

  /** `random` in [0, 1): Math.random in the game (a grumble is no shared state), a fixed sequence in tests. */
  constructor(private readonly random: () => number = Math.random) {}

  /** The line the holder grumbles at a clone lost at `now` (s, a clock that runs on), or null when it keeps quiet. A line returned counts as said. */
  line(holder: Holder, now: number): string | null {
    const pool = GRUMBLES[holder];
    if (!pool.length || now - this.last < GRUMBLE_GAP || this.random() < GRUMBLE_SILENCE) return null;
    const recent = this.recent.get(holder) ?? [];
    const open = pool.filter((line) => !recent.includes(line));
    const line = open[Math.floor(this.random() * open.length)];
    recent.push(line);
    // the last half of the pool is never said again
    while (recent.length > recentWindow(pool.length)) recent.shift();
    this.recent.set(holder, recent);
    this.last = now;
    return line;
  }
}
