import { msg } from '../i18n/i18n';
import { Randomizer, textSeed } from '../random';
import type { Campaign } from './campaign';

/**
 * What comes with dying cheap (docs/campaign/STORY.md, "Prints"), played for black humour: BodyPress's
 * loyalty card, the back room's misprints, the clone's last words, the death album, and the
 * neighbours in Rask's cellar. Solo only, and only the own clone's: no bot is stamped, misprinted
 * or remembered.
 */

/**
 * BodyPress's loyalty card: a stamp for every clone printed; every LOYALTY_FREE-th print is on the
 * house, and the LOYALTY_BASKET-th brings a gift basket of printed fruit with a bottle of good
 * spirits hidden in it (see campaign/kit), which nobody at BodyPress will admit to.
 */
export const LOYALTY_FREE = 10;
export const LOYALTY_BASKET = 100;

/**
 * Misprints: a clone from BodyPress's back room (see campaign/campaign, BLACK_PRINT_PRICE) comes out
 * wrong for its one life one time in three (QUIRK_CHANCE): left-handed, hiccupping (a jolt through
 * the link every HICCUP_EVERY seconds), squinting (its stick off by up to SQUINT_SHAKE of a full
 * deflection, as a back-room clone's trembling hands are but a sixth as much, see BLACK_SHAKE), or
 * with a sixth finger. Small and fair: two of them change nothing in flight. The next death ends it.
 */
export type Quirk = 'leftHanded' | 'hiccups' | 'squint' | 'sixthFinger' | 'blackEye';
const MISPRINTS: readonly Quirk[] = ['leftHanded', 'hiccups', 'squint', 'sixthFinger'];
/** The misprints, and what no printer does to a clone: the black eye the Host's mouth earns it at the bar, which aims as a squint does (see campaign/parlor). */
export const QUIRKS: readonly Quirk[] = [...MISPRINTS, 'blackEye'];
export const QUIRK_CHANCE = 1 / 3;
export const HICCUP_EVERY: readonly [number, number] = [5, 9];
export const SQUINT_SHAKE = 0.04;

/** The misprint of a back-room clone, if it comes out wrong (`random` in [0, 1)). */
export function misprint(random: () => number): Quirk | null {
  if (random() >= QUIRK_CHANCE) return null;
  return MISPRINTS[Math.min(MISPRINTS.length - 1, Math.floor(random() * MISPRINTS.length))];
}

/**
 * The clone's last words, from how it died (see game/deaths, DeathCause): shown as it is lost, kept
 * in the logbook in his cabin (see Campaign.lastWords), and now and then played back by Nicole as
 * the next clone boots. Never spoken: they are its own, in nobody's voice.
 */
export type Ending = 'stone' | 'beam' | 'warhead' | 'heat' | 'well' | 'button';
export const LAST_WORDS: Record<Ending, readonly string[]> = {
  stone: [msg('It was only a small rock.'), msg('Is that the brake?'), msg('I had right of way.'), msg('It moved. Rocks don’t move.')],
  beam: [msg('Was that for me?'), msg('I thought we were friends.'), msg('Nice shot. Really. Ow.'), msg('Tell Rask I’m sorry about the paint.')],
  warhead: [msg('What’s that beeping?'), msg('Decoy! Where’s the decoy?'), msg('Oh, that’s a big one.'), msg('I can explain.')],
  heat: [msg('Is it warm in here, or is it me?'), msg('Just one more second in the sun.'), msg('Smells like cooking.'), msg('The radiators said they were fine.')],
  well: [msg('It’s pulling. Why is it pulling?'), msg('I always wanted to see the middle.'), msg('Full burn! Full burn! Fu—'), msg('Oh. That’s what down looks like.')],
  button: [msg('Which button was the—'), msg('Tell my Host I was brave.'), msg('Was that the Ministry?'), msg('Bill it to the sponsor.')],
};
/** The logbook keeps at most LOGBOOK_MOST lines, each once. */
export const LOGBOOK_MOST = 40;
/** Nicole plays a death's last words back to the next clone one boot in LAST_WORDS_REPLAY, never twice within LAST_WORDS_GAP seconds of the clock that runs on. */
export const LAST_WORDS_REPLAY = 4;
export const LAST_WORDS_GAP = 300;

/** The last words of a clone shot in a bar (see campaign/parlor): the joke that got it shot. */
export const SHOT_WORDS = msg('Him? He couldn’t hit his own foot.');

/** How a death ended, for its last words (see LAST_WORDS). */
export function endingOf(cause: string | null, what: string | undefined): Ending {
  switch (cause) {
    case 'rock':
    case 'wreck':
    case 'ram':
    case 'knockout':
      return 'stone';
    case 'air':
    case 'sun':
    case 'flare':
    case 'plume':
    case 'exhaust':
    case 'burnout':
      return 'heat';
    case 'well':
      return 'well';
    case 'blast':
    case 'reactor':
    case 'charge':
    case 'shower':
    case 'comet':
    case 'battery':
      return 'warhead';
    case null:
      return what === 'torpedo' ? 'warhead' : 'beam';
    default:
      return 'button';
  }
}

/** The last words of a death: one of its ending's lines (`random` in [0, 1)). */
export function lastWords(cause: string | null, what: string | undefined, random: () => number): string {
  const lines = LAST_WORDS[endingOf(cause, what)];
  return lines[Math.min(lines.length - 1, Math.floor(random() * lines.length))];
}

/** Last words written into the logbook (once each, the oldest dropped past LOGBOOK_MOST): whether they are new to it. */
export function logWords(book: string[], words: string): boolean {
  if (book.includes(words)) return false;
  book.push(words);
  while (book.length > LOGBOOK_MOST) book.shift();
  return true;
}

/**
 * The death album: a card for each way the campaign's clones die, the first time it happens,
 * kept in his cabin; a full row of ALBUM_ROWS pays ALBUM_ROW_PAY in cash (BodyPress's collectors'
 * club, no cut) and ALBUM_ROW_RATINGS (the feeds love a set). `drone`'s card is the one for
 * shooting at or ramming a reclamation drone (see campaign/remains), which no clone dies of. The Corona's sun, a solar flare and the self-destruct have none: nothing in the campaign kills by them.
 */
export type Card = 'rock' | 'wreck' | 'ram' | 'knockout' | 'laser' | 'torpedo' | 'ownTorpedo' | 'battery' | 'air' | 'burnout' | 'plume' | 'charge' | 'well' | 'blast' | 'nova' | 'reactor' | 'comet' | 'shower' | 'ministry' | 'drone';
export const ALBUM_ROWS: readonly (readonly Card[])[] = [
  ['rock', 'wreck', 'ram', 'knockout'],
  ['laser', 'torpedo', 'ownTorpedo', 'battery'],
  ['air', 'burnout', 'plume', 'charge'],
  ['well', 'blast', 'nova', 'reactor'],
  ['comet', 'shower', 'ministry', 'drone'],
];
export const CARDS: readonly Card[] = ALBUM_ROWS.flat();
export const CARD_NAMES: Record<Card, string> = {
  rock: msg('Rock'),
  wreck: msg('Wreckage'),
  ram: msg('Rammed'),
  knockout: msg('Shoved'),
  laser: msg('Beam'),
  torpedo: msg('Torpedo'),
  ownTorpedo: msg('Own torpedo'),
  battery: msg('Battleship'),
  air: msg('Burnt in air'),
  burnout: msg('Burnout'),
  plume: msg('Drive plume'),
  charge: msg('Mining charge'),
  well: msg('Fell in'),
  blast: msg('Blast'),
  nova: msg('Nova'),
  reactor: msg('Reactor'),
  comet: msg('Comet'),
  shower: msg('Comet grit'),
  ministry: msg('The Ministry'),
  drone: msg('Rammed the drone'),
};
export const ALBUM_ROW_PAY = 500;
export const ALBUM_ROW_RATINGS = 50;

/** The card a death earns (`own`: the clone's own torpedo), or null for one with none (the arena's edge, say). */
export function cardOf(cause: string | null, what: string | undefined, own: boolean): Card | null {
  if (cause === null) return what === 'torpedo' ? (own ? 'ownTorpedo' : 'torpedo') : what === 'laser' ? 'laser' : null;
  if (cause === 'exhaust') return 'plume';
  return (CARDS as readonly string[]).includes(cause) ? (cause as Card) : null;
}

/** A card stuck into the album, if new: whether it is, and the rows it filled (each paid once, see collectCard). */
export function collect(album: Card[], card: Card | null): { fresh: boolean; rows: number } {
  if (!card || album.includes(card)) return { fresh: false, rows: 0 };
  album.push(card);
  const rows = ALBUM_ROWS.filter((row) => row.includes(card) && row.every((each) => album.includes(each))).length;
  return { fresh: true, rows };
}

/** A card into the campaign's album, a row it fills paid at once (ALBUM_ROW_PAY, ALBUM_ROW_RATINGS each); returns the rows filled. */
export function collectCard(campaign: Pick<Campaign, 'album' | 'coins' | 'ratings'>, card: Card | null): number {
  const { rows } = collect(campaign.album, card);
  campaign.coins += rows * ALBUM_ROW_PAY;
  campaign.ratings += rows * ALBUM_ROW_RATINGS;
  return rows;
}

/**
 * The neighbours in Rask's cellar: COUCHES couches of his debtors, the Host's the fourteenth. Every
 * COUCH_TURN jobs flown a couch may stand empty (half the time, from a seed of the turn), paid up
 * or not; the board shows which (see view/board), and Rask remarks on it once.
 */
export const COUCHES = 24;
export const HOST_COUCH = 14;
export const COUCH_TURN = 4;
/** The couch standing empty after `flown` jobs, or null. */
export function emptyCouch(flown: number): number | null {
  if (flown < COUCH_TURN) return null;
  const r = new Randomizer(textSeed(`couch:${Math.floor(flown / COUCH_TURN)}`));
  if (r.nextFloat() < 0.5) return null;
  const couch = 1 + Math.floor(r.nextFloat() * (COUCHES - 1));
  // the Host's own couch is never the empty one: the next is
  return couch >= HOST_COUCH ? couch + 1 : couch;
}
