import type { Cast } from '../music/lines';

/**
 * How the campaign's other voices sound (see castOf in music/lines): each is played at `rate` of
 * the speed it was rendered at, which lowers or raises its pitch with it (Rask's a fat man's
 * voice at 78 %, Pim's a girl's at 112 %, Hedda's low and worn at 84 %, the Saw Brothers' quick
 * and giggling at 116 %, Ma Tally's even and cool at 92 %, the Navy officer's clipped at 96 %,
 * Spare's as rendered, flat; Quill's bright at 106 %, Admiral Vey's old and slow at 86 %,
 * Perihelion's cool at 98 %, Kesh's dry and low at 90 %, the President's big and pleased with
 * itself at 92 %). `pace` is how fast a line is heard against the rendering: where it differs
 * from the rate, the voice tool (tools/voice/render.ts) shortens or stretches the rendered line
 * by pace / rate without changing its pitch, so a deep voice need not drag (Rask's heard at 92 %
 * of the rendered pace, Hedda's at 95 %). `tremble` is how far (cents) the pitch wavers at
 * TREMBLE_RATE (Hz). Shared by the game's speaker and the voice tool.
 */
export const CAST_VOICES: Record<Cast, { rate: number; pace: number; tremble: number }> = {
  rask: { rate: 0.78, pace: 0.92, tremble: 35 },
  pim: { rate: 1.12, pace: 1.12, tremble: 0 },
  hedda: { rate: 0.84, pace: 0.95, tremble: 25 },
  saw: { rate: 1.16, pace: 1.16, tremble: 45 },
  tally: { rate: 0.92, pace: 0.92, tremble: 0 },
  navy: { rate: 0.96, pace: 0.96, tremble: 0 },
  jack: { rate: 0.88, pace: 0.88, tremble: 20 },
  crisp: { rate: 1.1, pace: 1.1, tremble: 0 },
  spare: { rate: 1, pace: 1, tremble: 0 },
  quill: { rate: 1.06, pace: 1.06, tremble: 0 },
  vey: { rate: 0.86, pace: 0.86, tremble: 30 },
  perihelion: { rate: 0.98, pace: 0.98, tremble: 0 },
  kesh: { rate: 0.9, pace: 0.9, tremble: 0 },
  president: { rate: 0.92, pace: 0.92, tremble: 0 },
};
export const TREMBLE_RATE = 5;

/** How much shorter the voice tool renders a cast member's line than Kokoro or the clone speaks it (see CAST_VOICES): pace / rate, 1 for most. */
export const tempoOf = (cast: Cast): number => CAST_VOICES[cast].pace / CAST_VOICES[cast].rate;
