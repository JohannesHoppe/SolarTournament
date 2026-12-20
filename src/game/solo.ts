import { ROUND_MODES, type RoundMode } from './race';
import { BOT_NAMES } from '../ship/bots';
import { TOURNAMENT_SIZE } from '../net/session';
import { DEFAULT_ARENA, TOURNAMENT_ARENAS, type ArenaId } from '../world/arenas';
import { storageGet, storageSet } from '../storage';

/** What a solo round plays: a race unless the Host asks for another mode, its arena (the default arena unless the Host asks for another; null: by chance), and the bots it flies against: a full grid unless the Host picks fewer (the rivals chosen set how fast and how hard it is). */
export type SoloChoice = { mode: RoundMode; arena: ArenaId | null; rivals: string[] };
export const SOLO_DEFAULT: Readonly<SoloChoice> = { mode: 'race', arena: DEFAULT_ARENA.id, rivals: ['Laika', 'Sputnik', 'Juno', 'Ceres', 'Kessler', 'Orion', 'Vega'] };

/** The default's rivals, a list of its own to change. */
export const defaultRivals = () => [...SOLO_DEFAULT.rivals];

/** Spare's callsign on the house pilots' roster once the campaign is done (see campaign/campaign, Mission.trial `house`), never translated. */
export const SPARE_NAME = 'Spare';
/** The Games' whole roster of house pilots, all eight, and a ninth among them: Spare (the campaign's first round of the Games). */
export const houseRivals = () => [...BOT_NAMES, SPARE_NAME];

/** The solo choice as the browser kept it, checked: whatever does not fit falls back to the default; the rivals are bots the game has, a grid's worth at most. */
export function soloFrom(text: string | null): SoloChoice {
  try {
    const kept = JSON.parse(text ?? '{}') as Partial<SoloChoice>;
    return {
      mode: kept.mode && ROUND_MODES.includes(kept.mode) ? kept.mode : SOLO_DEFAULT.mode,
      // null is a choice of its own: by chance
      arena: kept.arena === null ? null : TOURNAMENT_ARENAS.some((a) => a.id === kept.arena) ? kept.arena! : SOLO_DEFAULT.arena,
      rivals: Array.isArray(kept.rivals) ? BOT_NAMES.filter((n) => kept.rivals!.includes(n)).slice(0, TOURNAMENT_SIZE - 1) : defaultRivals(),
    };
  } catch {
    return { ...SOLO_DEFAULT, rivals: defaultRivals() };
  }
}

/** The solo round a Host chose last: mode, arena (none: by chance) and rivals. */
export const SOLO_KEY = 'solartournament.solo';

/** The solo choice kept in this browser (see soloFrom). */
export const loadSolo = () => soloFrom(storageGet(SOLO_KEY));

/** Keeps the solo choice in this browser. */
export const keepSolo = (choice: SoloChoice) => storageSet(SOLO_KEY, JSON.stringify(choice));
