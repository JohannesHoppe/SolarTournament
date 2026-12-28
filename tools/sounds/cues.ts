/**
 * The mixes of the big moments (see render.ts): which recorded sounds each is made of, when each
 * strikes, how loud and how fast it plays. A sound is named by a part of its file's name that only
 * it has. Times are seconds of the mix; the start's are the round's own seconds, its hit on the
 * moment the clamps let go (START_AT in src/game/opening.ts).
 */
export interface Layer {
  sound: string;
  /** When it plays (s): its loudest moment, unless `from` says otherwise. */
  at: number;
  /** Its level (dB). */
  db: number;
  /** What lies at `at`: the sound's loudest moment (`peak`, the default), its beginning (`start`), or its loudest moment with everything before it cut off (`cut`). */
  from?: 'peak' | 'start' | 'cut';
  rate?: number;
  /** -1 left to 1 right. */
  pan?: number;
  /** Only so much of it (s). */
  length?: number;
  fadeIn?: number;
  fadeOut?: number;
}

export interface Cue {
  length: number;
  layers: readonly Layer[];
  /** A stretch of dead silence (s, from and to), the breath before the hit. */
  silence?: readonly [number, number];
}

const layer = (sound: string, at: number, db: number, rest: Omit<Layer, 'sound' | 'at' | 'db'> = {}): Layer => ({ sound, at, db, ...rest });

export const CUES = {
  /** A round's start: the hum of a hall, the clamps, one single pull, silence, the hit. */
  start: {
    length: 13,
    silence: [7.55, 7.99],
    layers: [
      layer('AMBIENCE-Hanger Bay', 0, -15, { from: 'start', length: 7.55, fadeIn: 1.2, fadeOut: 0.05 }),
      layer('GESTURES-Cargo Door Close', 1.2, -9, { pan: -0.35 }),
      layer('GESTURES-Cargo Door Close', 1.75, -10, { pan: 0.35, rate: 0.92 }),
      layer('SYSTEMS-Machines Rise', 7.4, -5),
      layer('ENERGY MOVEMENT-Warp In', 7.5, -3, { rate: 0.8 }),
      layer('LOW END SWEETENER-Photon Charge', 7.5, -3, { rate: 0.7 }),
      layer('IMPACT SWEETENER-Bass Drop 04', 8, 0, { from: 'cut' }),
      layer('HITS-Sub Surface Detonation', 8, -1, { from: 'cut' }),
      layer('IMPACT SWEETENER-Metallic Hall', 8, -4, { from: 'cut' }),
      layer('HITS-Ionic Beam', 8.05, -7, { from: 'cut' }),
      layer('ENERGY MOVEMENT-Magentic Drive On', 8.35, -5, { from: 'start' }),
    ],
  },
  /** An own torpedo locked on. */
  lock: { length: 1.6, layers: [layer('HITS-Lock And Load', 0.5, -5)] },
  /** An own torpedo leaves its tube. */
  launch: { length: 2.6, layers: [layer('HITS-Single Shot', 0.1, -3, { from: 'cut' }), layer('WHOOSH-Agent_', 0.45, -7)] },
  /** The own hull is hit: by a laser, lightly, and hard. */
  hit: { length: 1.4, layers: [layer('IMPACT-Crispy', 0.02, -4, { from: 'cut' })] },
  hitDirt: { length: 1.6, layers: [layer('IMPACT-Top Dirt', 0.02, -4, { from: 'cut' })] },
  hitHard: { length: 2.6, layers: [layer('IMPACT-Handheld Cannon', 0.02, -2, { from: 'cut' }), layer('IMPACT SWEETENER-Metal Ring', 0.02, -7, { from: 'cut' })] },
  /** The overdrive's shove. */
  shove: { length: 2.4, layers: [layer('ENERGY MOVEMENT-Surge', 0.15, -4, { from: 'cut' }), layer('SIMPLE WHOOSH-Transition Whoosh 16', 0.3, -6)] },
  /** A rival brought down by the own ship. */
  kill: {
    length: 4,
    layers: [
      layer('HITS-Neutron Cannon', 0.02, -1, { from: 'cut' }),
      layer('IMPACT SWEETENER-Bass Drop 02', 0.02, -3, { from: 'cut' }),
      layer('HITS-Drive Backfire', 0.9, -8, { pan: 0.4 }),
    ],
  },
  /** A nova core taken aboard: it hums, and everything is drawn into it. */
  novaCharge: {
    length: 3.6,
    layers: [
      layer('AMBIENCE LOW-Core', 0, -14, { from: 'start', length: 3.5, fadeIn: 0.5, fadeOut: 0.05 }),
      layer('HITS-Plasmatic Implosion', 3.45, -1),
      layer('GESTURES-Minigun Charge', 3.4, -8, { rate: 0.7 }),
      layer('LOW END SWEETENER-Shaker', 3.45, -5),
    ],
  },
  /** A nova going off: the deepest blow of the game. */
  nova: {
    length: 6.7,
    layers: [
      layer('IMPACT SWEETENER-Bass Drop 04', 0.02, 2, { from: 'cut', rate: 0.8 }),
      layer('HITS-Turing Impact', 0.02, -1, { from: 'cut' }),
      layer('HITS-Defensive Artillery', 0.02, -4, { from: 'cut' }),
      layer('ENERGY MOVEMENT-Hadron', 0.04, -3, { from: 'cut', rate: 0.8 }),
      layer('TEXTURED MOVEMENT-Residual Sparking', 1.9, -17, { from: 'start', length: 4.8, fadeIn: 0.8, fadeOut: 2 }),
    ],
  },
} satisfies Record<string, Cue>;
