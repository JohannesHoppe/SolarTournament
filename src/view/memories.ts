import type { Campaign } from '../campaign/campaign';
import { wallFull, MEMORY_IDS, MEMORY_WARMTH, MEMORIES, type MemoryId, memoriesOf } from '../campaign/memories';
import { playedThrough } from '../campaign/progress';
import { t } from '../i18n/i18n';
import type { Sound } from '../sound/audio';
import { photoOf } from '../world/bunk';

const $ = (id: string) => document.getElementById(id)!;

/** How long a memory won stands on the screen (ms), and the chord that comes with it (Hz, each a little after the last). */
const STANDS = 7000;
const CHORD = [392, 494, 587, 784] as const;

const text = (tag: string, words: string, className = '') => Object.assign(document.createElement(tag), { textContent: words, className });
/** A memory as an instant photograph with its name written under it. */
const picture = (id: MemoryId) => {
  const frame = text('span', '', 'photo-picture');
  frame.append(Object.assign(document.createElement('img'), { src: photoOf(id), alt: '' }), text('em', t(MEMORIES[id].name)));
  return frame;
};

/** The memory just won, large in the middle of the screen, one after the other (see campaign/memories). */
export class MemoryCard {
  private readonly waiting: { id: MemoryId; count: number; full: boolean; through: boolean }[] = [];
  private standing = false;

  constructor(private readonly sound: Pick<Sound, 'beep'>) {}

  won(id: MemoryId, campaign: Campaign) {
    this.waiting.push({ id, count: memoriesOf(campaign).length, full: wallFull(campaign), through: playedThrough(campaign) === 100 });
    if (!this.standing) this.next();
  }

  private next() {
    const card = this.waiting.shift();
    this.standing = !!card;
    $('memory').hidden = !card;
    if (!card) return;
    const { memory } = MEMORIES[card.id];
    $('memory').replaceChildren(
      picture(card.id),
      text('p', t('A good memory'), 'memory-kind'),
      text('p', t('“{thought}”', { thought: t(memory) }), 'memory-thought'),
      text('p', t('Photograph {n} of {total} for your cabin', { n: card.count, total: MEMORY_IDS.length }), 'memory-count'),
      text('p', card.full ? t('All of them! The good feeling stays for good now.') : t('Hunger, boredom and loneliness come {share} % more slowly from now on.', { share: Math.round(MEMORY_WARMTH * card.count * 100) }), 'memory-gain'),
      ...(card.through ? [text('p', t('And that was the last one. You have played it all.'), 'memory-gain')] : []),
    );
    for (const [k, tone] of CHORD.entries()) this.sound.beep(tone, 0.5, 0.09, k * 0.11);
    setTimeout(() => this.next(), STANDS);
  }
}
