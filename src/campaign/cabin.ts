import { msg, t } from '../i18n/i18n';
import { PIM } from '../music/lines';
import { TAG_IDS, tagOf } from './finds';
import { hinted, MEMORIES, MEMORY_IDS, MEMORY_WARMTH, type MemoryId, memoriesOf, wallFull } from './memories';
import type { ParlorPorts, Spoken, Talk } from './parlor';
import { CARD_NAMES, CARDS } from './prints';
import { playedThrough, progressOf } from './progress';

/**
 * The Host's own cabin aboard Patience (docs/campaign/STORY.md, "The cabin"; the room itself is
 * world/bunk): everything there is to collect in the campaign is kept here, each kind with its
 * total. A thing is touched and the eyes go close to it; the photographs and the souvenirs are
 * looked at one by one. Every step can be given as an answer too, so keys and a gamepad reach all
 * of it.
 */

export type CabinThing = 'photos' | 'shelf' | 'tags' | 'logbook' | 'album' | 'laptop' | 'bed';
/** What can be touched there, by its name on screen. */
export const CABIN_THINGS: Record<CabinThing, string> = {
  photos: msg('Photographs'),
  shelf: msg('Souvenirs'),
  tags: msg('Black boxes'),
  logbook: msg('Logbook'),
  album: msg('Death album'),
  laptop: msg('Laptop'),
  bed: msg('Bed'),
};
const THING_IDS = Object.keys(CABIN_THINGS) as CabinThing[];

/** The souvenirs on the shelf (see world/shelf), by the job each comes from: what it is, and what the Host thinks of it. */
export const SOUVENIRS: Record<string, { name: string; thought: string }> = {
  sawBrothers: { name: msg('The Saw Brothers’ blade'), thought: msg('Three brothers, one saw. Now it’s mine.') },
  wallRun: { name: msg('A lens off the Solar Wall'), thought: msg('Forty people, and it never noticed us.') },
  lastTallymen: { name: msg('Ma Tally’s ledger'), thought: msg('I’m on page nine. Under “Goods”.') },
  swingShift: { name: msg('Crisp’s bottle of Colateral Cola'), thought: msg('Still full. I’m not that thirsty.') },
  pilotEpisode: { name: msg('An ON AIR light'), thought: msg('The whole system was watching. My hair was a mess.') },
  fluxTubeRace: { name: msg('Sulfur crystals from Io'), thought: msg('Pretty. Stinks of rotten eggs. Like some people I know.') },
  hollowJack: { name: msg('The tip of a harpoon'), thought: msg('That was meant for my canopy.') },
  firstDeath: { name: msg('Perihelion’s visor'), thought: msg('Eleven years without a scratch. Then he met me.') },
  trialCarrier: { name: msg('A piece of the President’s battleship'), thought: msg('Real gold on the edge. On a warship. What an idiot.') },
  granary: { name: msg('A brochure of the Ninth'), thought: msg('Warm seas. Sure.') },
};

/** What the Host reads of what it looks at: its name, a word about it, and what is listed there. */
export interface Look {
  title: string;
  text: string;
  /** `count`: how many of how many, shown as a bar. */
  rows?: { name: string; note?: string; count?: readonly [number, number] }[];
}

const LOOK_ROUND: Spoken = { text: msg('Have a look round.'), says: [], to: 'thing' };
const LEAVE: Spoken = { text: msg('Back to the star map.'), says: [], to: 'over' };
const CLOSER: Spoken = { text: msg('Look closer.'), says: [], to: 'item' };
const ONWARD: Spoken = { text: msg('The next one.'), says: [], to: 'next' };
const BACK: Spoken = { text: msg('Step back.'), says: [], to: 'back' };

/** What he thinks lying on his bed, by how many photographs hang on the wall over it (from so many on). */
const LYING: readonly (readonly [number, string])[] = [
  [0, msg('No name, and a mattress like a sack of bolts. But the door shuts, and I get to shut it.')],
  [1, msg('There’s something on the wall now. And I even remember how it was.')],
  [6, msg('I still don’t know who I was. But I know everybody in these pictures.')],
  [MEMORY_IDS.length, msg('Fifteen pictures. Whoever I was, he never had a wall like that.')],
];

/** A visit to the cabin: what he looks at, and where his eyes go from there. */
export class Cabin implements Talk {
  over = false;
  /** What he stands before, and which one of it he looks at; null: he stands at the door, or looks at the whole of it. */
  thing: CabinThing | null = null;
  item: string | null = null;

  constructor(private readonly ports: ParlorPorts) {
    if (ports.campaign.choices.includes('ownCabin')) return;
    // Pim shows him in, once
    ports.keep((campaign) => void campaign.choices.push('ownCabin'));
    ports.say([PIM.cabin, PIM.logbook]);
    ports.think(msg('A room of my own. It smells of paint thinner. I love it.'));
  }

  /** What can be touched now: the books only once something is in them. */
  things(): CabinThing[] {
    const { lastWords, album } = this.ports.campaign;
    return THING_IDS.filter((thing) => (thing === 'logbook' ? lastWords.length : thing === 'album' ? album.length : true));
  }

  /** What of the thing before him can be looked at by itself: every photograph's place on the wall, every souvenir that is there. */
  items(): readonly string[] {
    if (this.thing === 'photos') return MEMORY_IDS;
    if (this.thing === 'shelf') return Object.keys(SOUVENIRS).filter((job) => (this.ports.campaign.done as readonly string[]).includes(job));
    return [];
  }

  answers(): readonly Spoken[] {
    if (this.over) return [];
    if (!this.thing) return [LOOK_ROUND, LEAVE];
    if (this.item) return this.items().length > 1 ? [ONWARD, BACK] : [BACK];
    return this.items().length ? [CLOSER, ONWARD, BACK] : [ONWARD, BACK];
  }

  pick(answer: Spoken) {
    if (!this.answers().includes(answer)) return;
    const after = <T>(all: readonly T[], one: T) => all[(all.indexOf(one) + 1) % all.length];
    if (answer === LEAVE) this.over = true;
    else if (answer === LOOK_ROUND) this.touch(this.things()[0]);
    else if (answer === CLOSER) this.look(this.items()[0]);
    else if (answer === BACK) this.back();
    else if (this.item) this.look(after(this.items(), this.item));
    else this.touch(after(this.things(), this.thing!));
  }

  /** He goes to a thing. */
  touch(thing: CabinThing) {
    if (!this.things().includes(thing)) return;
    this.thing = thing;
    this.item = null;
  }

  /** He looks at one photograph, or takes one souvenir before his eyes. */
  look(item: string) {
    if (this.items().includes(item)) this.item = item;
  }

  private back() {
    if (this.item) this.item = null;
    else this.thing = null;
  }

  /** Nobody spends a night here that the picture goes black for. */
  wake() {}

  /** What stands to read about what he looks at; null at the door. */
  reading(): Look | null {
    const { campaign } = this.ports;
    const thought = (words: string) => t('“{thought}”', { thought: t(words) });
    if (this.item && this.thing === 'photos') {
      const id = this.item as MemoryId;
      const { name, memory, hint } = MEMORIES[id];
      if (memoriesOf(campaign).includes(id)) return { title: t(name), text: thought(memory) };
      return { title: t('Still missing'), text: hinted(id, campaign) ? t(hint) : t('You have not met them yet.') };
    }
    if (this.item) return { title: t(SOUVENIRS[this.item].name), text: thought(SOUVENIRS[this.item].thought) };
    if (!this.thing) return null;
    const title = t(CABIN_THINGS[this.thing]);
    const count = (n: number, total: number) => t('{n} of {total}', { n, total });
    switch (this.thing) {
      case 'photos': {
        const n = memoriesOf(campaign).length;
        const gain = !n
          ? t('Do somebody a good turn, and you get a photograph for your wall.')
          : wallFull(campaign)
            ? t('All of them! The good feeling stays for good now.')
            : t('Hunger, boredom and loneliness come {share} % more slowly.', { share: Math.round(MEMORY_WARMTH * n * 100) });
        return { title, text: `${count(n, MEMORY_IDS.length)}. ${gain}` };
      }
      case 'shelf':
        return { title, text: `${count(this.items().length, Object.keys(SOUVENIRS).length)}. ${t('You bring something home from some jobs.')}` };
      case 'tags':
        return {
          title,
          text: `${count(campaign.tags.length, TAG_IDS.length)}. ${t('The dead you have found, and their last words.')}`,
          rows: campaign.tags.flatMap((id) => {
            const found = tagOf(id);
            return found ? [{ name: `${found.tag.name}, ${t(found.tag.role)}`, note: thought(found.tag.words) }] : [];
          }),
        };
      case 'logbook':
        return { title, text: t('The last words of your clones.'), rows: campaign.lastWords.map((words) => ({ name: thought(words) })) };
      case 'album':
        return {
          title,
          text: `${count(campaign.album.length, CARDS.length)}. ${t('A card for every way to die.')}`,
          rows: CARDS.map((card) => ({ name: campaign.album.includes(card) ? t(CARD_NAMES[card]) : '?' })),
        };
      case 'laptop': {
        const share = playedThrough(campaign);
        return {
          title,
          text: share === 100 ? t('100 %. You have seen it all, Host.') : t('{share} % played through', { share }),
          rows: progressOf(campaign).map(({ name, done, total }) => ({ name: t(name), count: [done, total] as const })),
        };
      }
      case 'bed':
        return { title, text: thought(LYING.filter(([from]) => memoriesOf(campaign).length >= from).at(-1)![1]) };
    }
  }
}
