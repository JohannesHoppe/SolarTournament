import type { Flags } from '../game/flags';
import type { Fleet } from '../game/fleet';
import { type Course, lapOf } from '../game/race';
import { PERIHELION, PIM, QUILL, SPARE } from '../music/lines';
import type { Ship } from '../ship/ship';
import type { Mission } from './campaign';

/** A trial's round as its story beat reads it: the own clone, the order it stands in, the cores and the battleship. */
export interface BeatWorld {
  readonly me: Ship | null;
  readonly flags: Pick<Flags, 'carrying'> | null;
  readonly fleet: Pick<Fleet, 'zones' | 'broken'> | null;
  readonly course: Pick<Course, 'track' | 'count'> | null;
  standings(): readonly Ship[];
}

/** The lap of Trial I from which its beat may come: on the first one the pack is still sorting itself out off the grid. */
const BEAT_LAP = 2;
/** And on a track flown once (the Circuit Final), the share of its gates from which it may come. */
const BEAT_GATES = 0.4;

/**
 * The story inside a trial's round (see Mission.trial): one line of someone who watches the
 * broadcast, tied to what the Host just did, or null while it has not happened. Perihelion once the
 * Host races on the podium (in the Circuit Final, which he flies himself, once the Host leads it), Spare at the first kill, Pim with a core in tow, Quill at the first
 * part shot off the President's battleship. The first round of the Games has its beats at its end
 * (see CampaignRun.judgeTrial).
 */
export function trialBeat(trial: NonNullable<Mission['trial']>, world: BeatWorld): string | null {
  const { me, flags, fleet } = world;
  if (!me || trial.house) return null;
  switch (trial.mode) {
    case 'race': {
      const track = world.course?.track ? world.course : null;
      if (track ? me.gates < track.count * BEAT_GATES : lapOf(me.gates) < BEAT_LAP) return null;
      const place = world.standings().indexOf(me);
      if (place < 0 || place >= trial.podium) return null;
      return trial.rivals ? PERIHELION.leading : PERIHELION.podium;
    }
    case 'deathmatch':
      return me.kills > 0 ? SPARE.trial : null;
    case 'flag':
      return flags && flags.carrying(me.id) >= 0 ? PIM.core : null;
    case 'fleet':
      if (fleet) for (let i = 0; i < fleet.zones.length; i++) if (fleet.broken(i)) return QUILL.turret;
      return null;
    default:
      return null;
  }
}
