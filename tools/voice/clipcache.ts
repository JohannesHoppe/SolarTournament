/**
 * The build cache's clips (see render.ts): every clip a render made, kept under a key of
 * everything that decides its samples (its recipe, see clips.ts, and the version of what makes
 * it: the code of clips.ts, the speech engines' versions, ffmpeg's hash), so a render after a
 * change of a few lines makes only the clips whose key is new and takes the others from here.
 * A clip is its 16-bit samples, gzipped (gzip's checksum turns away a damaged file), written whole
 * or not at all, in a folder of its own per first two hex digits of its key.
 *
 * The cache is bounded by use: a render marks the clips it used (their modification time), and
 * once it is done, the clips none of the last few renders used are removed. The cache is a help,
 * never a need: a clip that cannot be read is made again, one that cannot be written is not kept.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { writeWhole } from '../pinned.ts';
import type { Recipe } from './clips.ts';

/** The record of the renders that used the cache: when each began (ms since the epoch), the oldest first. */
const RENDERS = 'renders.json';

export class ClipCache {
  /** When this render began, a little early: every clip it uses is marked later, on a file system that keeps whole seconds too. */
  private readonly started = Date.now() - 2000;
  /** Clips taken from the cache and clips made, for the render's log. */
  hits = 0;
  made = 0;

  /** The cache in `dir`, its keys made with `version` (what makes the clips, see the file's comment); `dir` null keeps nothing. */
  private readonly dir: string | null;
  private readonly version: string;
  constructor(dir: string | null, version: string) {
    this.dir = dir;
    this.version = version;
  }

  /** A clip's key: its recipe under the version of what makes it. */
  key(recipe: Recipe): string {
    return createHash('sha256').update(this.version).update('\u0000').update(JSON.stringify(recipe)).digest('hex');
  }

  private file(key: string): string {
    return join(this.dir!, key.slice(0, 2), `${key}.pcm.gz`);
  }

  /** The clip of `recipe`: from the cache, or made by `make` and kept (null from `make` is passed on and kept nowhere). */
  async clip(recipe: Recipe, make: () => Promise<Int16Array | null>): Promise<Int16Array | null> {
    const key = this.key(recipe);
    const kept = this.read(key);
    if (kept) {
      this.hits++;
      return kept;
    }
    const made = await make();
    if (made) {
      this.made++;
      this.write(key, made);
    }
    return made;
  }

  /** A kept clip, marked as used by this render; null where there is none or it cannot be read (a damaged file is removed). */
  private read(key: string): Int16Array | null {
    if (!this.dir) return null;
    const file = this.file(key);
    try {
      const bytes = gunzipSync(readFileSync(file));
      const now = new Date();
      utimesSync(file, now, now);
      // copied into a buffer of its own, aligned for 16-bit samples
      return new Int16Array(new Uint8Array(bytes).buffer, 0, bytes.byteLength >> 1);
    } catch {
      if (existsSync(file)) rmSync(file, { force: true });
      return null;
    }
  }

  private write(key: string, samples: Int16Array) {
    if (!this.dir) return;
    try {
      const file = this.file(key);
      mkdirSync(join(this.dir, key.slice(0, 2)), { recursive: true });
      writeWhole(file, gzipSync(Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength), { level: 1 }));
    } catch (error) {
      console.warn('Voice clip not kept:', (error as Error).message);
    }
  }

  /**
   * Once the render is done: records it among the last `renders` renders and removes every clip
   * none of them used (marked before the oldest of them began). A render running beside this one
   * may lose a clip it wanted; it makes it again.
   */
  finish(renders: number) {
    if (!this.dir) return;
    try {
      const record = join(this.dir, RENDERS);
      let begun: number[] = [];
      try {
        begun = (JSON.parse(readFileSync(record, 'utf8')) as number[]).filter((time) => typeof time === 'number');
      } catch {
        // no record yet, or a damaged one: this render begins it
      }
      begun = [...begun, this.started].sort((a, b) => a - b).slice(-renders);
      writeWhole(record, Buffer.from(JSON.stringify(begun) + '\n'));
      const oldest = begun[0];
      for (const shard of readdirSync(this.dir)) {
        const folder = join(this.dir, shard);
        if (shard === RENDERS || !statSync(folder).isDirectory()) continue;
        for (const entry of readdirSync(folder)) {
          const file = join(folder, entry);
          if (statSync(file).mtimeMs < oldest) rmSync(file, { force: true });
        }
      }
    } catch (error) {
      console.warn('Voice clip cache not pruned:', (error as Error).message);
    }
  }
}
