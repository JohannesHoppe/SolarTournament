import { describe, expect, it } from 'vitest';
import { HEAD_BYTES, Mp3 } from './mp3';
import { PIECE_BYTES, Pieces } from './pieces';

const RATE = 22050;
/** Seconds of a frame of MPEG 2 layer III: 576 samples. */
const FRAME = 576 / RATE;
const FRAMES = 3000;
/** The length of the encoder's tag (bytes). */
const TAG = 182;

/** A sprite as the voice tool encodes it (22,050 Hz, mono, 24 kbit/s): an ID3 tag, the encoder's tag, then frames padded to the bit rate, each carrying its number. */
function sprite(tag = 'Info', id3 = true): Uint8Array {
  const out: number[] = id3 ? [0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 34, ...new Array<number>(34).fill(0)] : [];
  const exact = (72 * 24000) / RATE;
  const frame = (length: number, body: number[]) => {
    const bytes = new Array<number>(length).fill(0x55);
    [0xff, 0xf3, (length > 100 ? 0x70 : 0x30) | (length === 79 ? 2 : 0), 0xc4].forEach((byte, i) => (bytes[i] = byte));
    body.forEach((byte, i) => (bytes[13 + i] = byte));
    out.push(...bytes);
  };
  const word = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  // the tag's own frame comes at 56 kbit/s, as LAME writes it
  frame(TAG, [...[...tag].map((c) => c.charCodeAt(0)), 0, 0, 0, 3, ...word(FRAMES), ...word(999)]);
  let sum = 0;
  for (let k = 0; k < FRAMES; k++) {
    const length = Math.floor((k + 1) * exact) - sum;
    sum += length;
    frame(length, word(k));
  }
  return Uint8Array.from(out);
}

const numberAt = (bytes: Uint8Array, at: number) => new DataView(bytes.buffer, bytes.byteOffset).getUint32(at);

describe('cutting a stretch out of an MP3', () => {
  const file = sprite();
  const open = (bytes: Uint8Array) => new Mp3(bytes.subarray(0, HEAD_BYTES), (from, to) => Promise.resolve(bytes.slice(from, to)));

  it("keeps the encoder's tag, counts the stretch's own frames in it, and starts ten frames early", async () => {
    for (const start of [0, 0.4, 7.123, 41.7, 70]) {
      const { file: cut, offset } = await open(file).cut(start, 1.5);
      const bytes = new Uint8Array(cut);
      expect(String.fromCharCode(...bytes.subarray(13, 17))).toBe('Info');
      const from = Math.max(0, Math.floor(start / FRAME) - 10);
      const count = numberAt(bytes, 21);
      expect(count).toBe(Math.min(FRAMES, Math.ceil((start + 1.5) / FRAME) + 4) - from);
      expect(numberAt(bytes, 25)).toBe(bytes.length);
      // the first frame of sound behind the tag is the one the offset counts from
      expect(numberAt(bytes, TAG + 13)).toBe(from);
      expect(offset).toBeCloseTo(start - from * FRAME, 9);
    }
  });

  it('reads no more than the stretch and ends with the file', async () => {
    const asked: number[] = [];
    const mp3 = new Mp3(file.subarray(0, HEAD_BYTES), (from, to) => {
      asked.push(to - from);
      return Promise.resolve(file.slice(from, to));
    });
    await mp3.cut(30, 2);
    // 24 kbit/s are 3,000 bytes a second
    expect(asked[0]).toBeLessThan(2 * 3000 + 20 * 79);
    const last = await mp3.cut(FRAMES * FRAME - 1, 5);
    expect(numberAt(new Uint8Array(last.file), 21)).toBe(1 / FRAME + 10 > 48 ? FRAMES - (Math.floor((FRAMES * FRAME - 1) / FRAME) - 10) : 0);
  });

  it("refuses what is no MP3, one without the tag of a single bit rate, and one whose frames do not lie where they should", async () => {
    expect(() => open(new Uint8Array(HEAD_BYTES))).toThrow();
    expect(() => open(sprite('Xing'))).toThrow();
    expect(open(sprite('Info', false))).toBeInstanceOf(Mp3);
    const broken = file.slice();
    broken.fill(0, 20000, 40000);
    await expect(open(broken).cut(9, 1)).rejects.toThrow();
  });
});

describe('a file read in pieces', () => {
  const file = Uint8Array.from({ length: PIECE_BYTES * 3 + 100 }, (_, i) => i % 251);
  const server = (whole = false) => {
    const asked: [number, number][] = [];
    let down = false;
    const pieces = new Pieces((first, last) => {
      asked.push([first, last]);
      if (down) return Promise.reject(new Error('offline'));
      return Promise.resolve({ bytes: whole ? file : file.slice(first, last + 1), whole });
    });
    return { asked, pieces, fail: (on: boolean) => (down = on) };
  };

  it('asks for each piece once, missing neighbours together, and hands out exactly the bytes wanted', async () => {
    const { asked, pieces } = server();
    expect(await pieces.read(10, 20)).toEqual(file.slice(10, 20));
    expect(await pieces.read(PIECE_BYTES - 5, PIECE_BYTES * 3 + 50)).toEqual(file.slice(PIECE_BYTES - 5, PIECE_BYTES * 3 + 50));
    expect(asked).toEqual([[0, PIECE_BYTES - 1], [PIECE_BYTES, PIECE_BYTES * 4 - 1]]);
    await pieces.read(0, file.length);
    expect(asked).toHaveLength(2);
  });

  it('keeps the whole file where the server answers with it', async () => {
    const { asked, pieces } = server(true);
    expect(await pieces.read(PIECE_BYTES + 3, PIECE_BYTES + 9)).toEqual(file.slice(PIECE_BYTES + 3, PIECE_BYTES + 9));
    expect(await pieces.read(0, 40)).toEqual(file.slice(0, 40));
    expect(asked).toHaveLength(1);
  });

  it('asks again for a piece that failed', async () => {
    const { pieces, fail } = server();
    fail(true);
    await expect(pieces.read(0, 10)).rejects.toThrow();
    fail(false);
    expect(await pieces.read(0, 10)).toEqual(file.slice(0, 10));
  });
});
