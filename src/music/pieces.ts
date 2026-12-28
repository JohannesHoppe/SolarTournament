/** A file is fetched in pieces of this many bytes: some 20 s of speech, a line or two. */
export const PIECE_BYTES = 64 * 1024;

/**
 * A file on the server read in pieces, each fetched the first time it is wanted and kept. Pieces
 * missing side by side come in one request. Where a server answers with the whole file, that is
 * kept and nothing more is asked for; a piece that failed is asked for again when next wanted.
 */
export class Pieces {
  private readonly pieces = new Map<number, Promise<Uint8Array>>();
  private whole: Uint8Array | null = null;

  /** `get` fetches the bytes from the first up to and with the last, and says whether it got the whole file for them. */
  constructor(private readonly get: (first: number, last: number) => Promise<{ bytes: Uint8Array; whole: boolean }>) {}

  /** The bytes from `from` up to `to` (short at the file's end). */
  async read(from: number, to: number): Promise<Uint8Array> {
    this.want(from, to);
    const first = Math.floor(from / PIECE_BYTES);
    const wanted: Promise<Uint8Array>[] = [];
    if (!this.whole) for (let k = first; k * PIECE_BYTES < to; k++) wanted.push(this.pieces.get(k)!);
    const pieces = await Promise.all(wanted);
    if (this.whole) return this.whole.subarray(from, to);
    const bytes = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
    let at = 0;
    for (const piece of pieces) {
      bytes.set(piece, at);
      at += piece.length;
    }
    return bytes.subarray(from - first * PIECE_BYTES, to - first * PIECE_BYTES);
  }

  /** Fetches what is missing between `from` and `to` ahead of its being read. */
  want(from: number, to: number) {
    if (this.whole) return;
    let missing: number[] = [];
    const last = Math.ceil(to / PIECE_BYTES);
    for (let k = Math.floor(from / PIECE_BYTES); k <= last; k++) {
      if (k < last && !this.pieces.has(k)) missing.push(k);
      else if (missing.length) {
        this.fetch(missing);
        missing = [];
      }
    }
  }

  private fetch(run: number[]) {
    const start = run[0] * PIECE_BYTES;
    const answer = this.get(start, start + run.length * PIECE_BYTES - 1).then(({ bytes, whole }) => {
      if (whole) this.whole = bytes;
      return whole ? bytes.subarray(start) : bytes;
    });
    run.forEach((k, i) => {
      const piece = answer.then((bytes) => bytes.subarray(i * PIECE_BYTES, (i + 1) * PIECE_BYTES));
      this.pieces.set(k, piece);
      piece.catch(() => this.pieces.delete(k));
    });
  }
}
