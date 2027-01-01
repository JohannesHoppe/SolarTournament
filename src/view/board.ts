import { BLACK_PRINT_PRICE, clonesLost, GOAL_NAMES, goalsOf, startsAtOnce, buyRumor, buySalvage, type Campaign, counterOf, goldOf, hasMedal, hullOf, MISSIONS, type Mission, MODULE_NAMES, nextMission, PART_NAMES, placeBet, PRINT_PRICE, ratingsOf, sideJobAt } from '../campaign/campaign';
import { linking } from './linking';
import { pyramid } from './pyramid';
import { StarMap } from './starmap';
import { againPay, bonusOf, CHAPTERS, placeOf, rankShare, SO_FAR, type JobStar, STAR_NAMES, starsOf, storyCard } from '../campaign/boardrows';
import { holds, knownPlaces, MAP_PLACES, nextPlace } from '../campaign/starmap';
import type { Finds } from '../campaign/drillhost';
import { HUNT_PLACES, TAG_IDS, TAGS_PER_PLACE, type HuntPlace } from '../campaign/finds';
import { BET_ODDS, BET_STAKES, PIT_PURSE, RUMOR_PRICE, RUMORS } from '../campaign/gullet';
import { MEMORY_IDS, memoriesOf } from '../campaign/memories';
import { playedThrough } from '../campaign/progress';
import { ambushAt, CABIN_VISIT, firstJobAt, freeFlight, GALLEY_VISIT, OPENINGS, wantedFriends, wantedName } from '../campaign/missions';
import { deedOf, reasonOf } from '../campaign/reasons';
import type { CampaignRun } from '../campaign/run';
import { salvageById, type Salvage } from '../campaign/salvage';
import type { VisitId } from '../campaign/talks';
import { empty, onHisMind, openWants, struck, WANT_NAMES, waysTo } from '../campaign/wants';
import { SCAR_KINDS, scarTier } from '../campaign/scars';
import { PEOPLE_NAMES, PEOPLES, STANDING_NAMES, standingTier } from '../campaign/standing';
import { coinText, rankText, salvageText, scarText } from '../campaign/texts';
import { t } from '../i18n/i18n';
import { TINTS } from '../ship/tints';
import type { Input } from '../input/input';
import { CAST_COLORS, CAST_NAMES, KESH, PIM, RASK, type Cast, UNSEEN } from '../music/lines';
import { BOTTLE_BRIBE, BOTTLE_STANDING, bribes, buyKit, GEL_EASE, KIT_EFFECTS, KIT_NAMES, KIT_PRICES, KIT_SELLERS, kitOffer, shareBottle, shares, slipBottle, type Kit } from '../campaign/kit';
import { CARD_NAMES, CARDS, COUCH_TURN, emptyCouch, LOYALTY_FREE } from '../campaign/prints';
import type { Speaker } from '../sound/speaker';
import { arenaById, type ArenaId } from '../world/arenas';
import type { HangarPlate } from './hangarplate';
import { MoneyReadout, type MoneySounds } from './money';
import { debtHolder, HOLDER_NAMES, payDown, PAYDOWN_PER_RATING, PAYDOWN_STEPS, paysDown } from '../campaign/debt';
import { Hologram } from './hologram';
import { loadBust, PORTRAIT_SWING, portraitModel } from './products';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', textContent = '') => Object.assign(document.createElement(tag), { className, textContent });

/** A button of the Gullet's kind: its label, a note under it, what a click does. */
function modeButton(label: string, note: string, act: () => void, disabled = false): HTMLButtonElement {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'mode', disabled });
  button.innerHTML = `<span class="mode-name"><span class="mode-label"></span></span><span class="mode-note"></span>`;
  button.querySelector('.mode-label')!.textContent = label;
  button.querySelector('.mode-note')!.textContent = note;
  button.addEventListener('click', act);
  return button;
}

/** Who sells the clone's kit, as the board names them (names stay). */
const SELLER_NAMES = { rask: 'Rask', pim: 'Pim', kesh: 'Kesh' } as const;

/** What the card beside the map shows: a place, the ship, the clone; null is the story's next job. */
type Shown = HuntPlace | 'ship' | 'clone' | null;

/** Something on offer in the card: its name, what it is, its figures, and a button that says what it does and what it costs. */
interface Offer {
  name: string;
  stars?: { medal: JobStar; gold: JobStar; master: JobStar };
  note: string;
  /** Its figures: label and value. */
  facts?: readonly (readonly [string, string])[];
  label: string;
  disabled?: boolean;
  act: () => void;
}

/** What a side job is, in a line, after who needs it and why (see campaign/reasons). */
function jobNote(mission: Mission): string {
  const reason = reasonOf(mission);
  return reason ? `${t(reason)} ${taskOf(mission)}` : taskOf(mission);
}

/** What is to be done in a side job. */
function taskOf(mission: Mission): string {
  if (mission.courier) return t('Fly to six beacons in order, as fast as you can.');
  if (mission.ambush) return [t('A bandit on a client’s lane.'), t('Two bandits on a client’s lane.'), t('Three bandits on a client’s lane.')][ambushAt(mission.ambush).bandits - 1];
  if (mission.mining) return t('Blast rocks open and bring the ore in before the time runs out.');
  if (mission.bounty) return `${wantedFriends(mission) ? t('Wanted: {name}, and friends.', { name: wantedName(mission) }) : t('Wanted: {name}.', { name: wantedName(mission) })} ${t(deedOf(wantedName(mission)))}`;
  if (mission.smuggle) return t('Smuggle cargo past two Ministry patrols with your drive off.');
  if (mission.need) return t('Six boreholes in the cliff beside the Gullet: fill them, get clear, and Kesh has her cave.');
  if (mission.pest) return t('There are rats in an old gallery. Shoot its vent valves open and keep them open until the air is gone.');
  return t('A side trip: fly it whenever you like.');
}

/** What the campaign's plates read of the game, through getters. */
export interface BoardWorld {
  /** The screen shown: the menu's plate steps back for the board only in the menu, the mouse steers only while a round is flown. */
  readonly state: string;
  /** The campaign as the browser keeps it. */
  readonly campaign: Campaign;
}

/** The parts the campaign's plates work with. */
export interface BoardParts {
  readonly run: CampaignRun;
  readonly finds: Finds;
  readonly speaker: Speaker;
  readonly input: Input;
  readonly hangar: HangarPlate;
  readonly sounds: MoneySounds;
  /** The bar's talk and its things, open while the Gullet's plate is (see view/parlor). */
  readonly parlor: { open(): void; talk(who: VisitId): void; close(): void; readonly over: boolean };
}

/**
 * The campaign's plates in the page: the menu's button saying where the story stands, the star map
 * the campaign waits on between its jobs, the Gullet's plate over its scene in person, and a
 * caller's hologram in the comm panel. The map (campaign/starmap, drawn by view/starmap) has one
 * place glowing, the story's next, and Enter always goes on there; plus and minus come closer and draw back. A place reached is pressed and
 * the card beside the map says what it holds now: people to go and see, jobs, jobs to fly again, a
 * free flight. Under the map stand what the Host needs and two buttons, his ship (what is fitted,
 * what is missing, Rask's parts) and his clone (what it wears, what is sold for it, where the next
 * one is printed); the wallet opens the debt, the rank and paying down. A price stands on the
 * button that buys. What the campaign is and pays is campaign/'s, tested; this writes the page's DOM.
 */
export class Board {
  /** The star map is open. */
  open = false;
  /** The Gullet's plate is shown over the scene in person, and the Host left by it since it was shown. */
  gulletOpen = false;
  gulletLeft = false;
  /** A guest's talk is open in a scene in person (see showTalk). */
  talkOpen = false;
  /** Who calls the ship as a hologram right now (see showCaller). */
  caller: Cast | null = null;

  /** The board's wallet and debt, counted as they change (see view/money). */
  private readonly money: MoneyReadout;
  /** What the card beside the map shows. */
  private shown: Shown = null;
  /** The solar system the places stand in. */
  private readonly map = new StarMap({ place: (place) => this.look(place) });

  constructor(
    private readonly world: BoardWorld,
    private readonly parts: BoardParts,
  ) {
    this.money = new MoneyReadout($('board-money'), parts.sounds);
  }

  /** The menu's way to the board, the board's buttons and keys, and the Gullet's way out. */
  bind() {
    // the story's first link starts at once: the board, its debt and its rank mean nothing before Rask has named them in Cold Boot
    $('campaign').addEventListener('click', () => this.openCampaign());
    $('board-back').addEventListener('click', () => this.show(false));
    $('board-go').addEventListener('click', () => this.fly());
    $('board-cabin-button').addEventListener('click', () => this.fly(CABIN_VISIT));
    $('board-wallet').addEventListener('click', () => this.showAccount($('board-account').hidden === true));
    for (const which of ['ship', 'clone'] as const) $(`board-${which}-button`).addEventListener('click', () => this.look(this.shown === which ? null : which));
    $('gullet-leave').addEventListener('click', () => this.leaveGullet());
    // Nicole's voice clean or through the old board's crackle, once her own is back (see Campaign.crackle)
    $('board-voice').addEventListener('click', () => {
      this.parts.run.keep((campaign) => (campaign.crackle = !campaign.crackle));
      this.showVoiceChoice();
    });
    // BodyPress's counter or its back room for the next clones (see campaign/campaign, PRINT_PRICE)
    $('board-print').addEventListener('click', () => {
      this.parts.run.keep((campaign) => (campaign.blackPrint = !campaign.blackPrint));
      this.showPrintChoice();
    });
    window.addEventListener('keydown', (event) => this.onKey(event));
  }

  /**
   * The board's own keys while it is open over the menu: left and right go from place to place on
   * the map, up and down through what the card offers. Enter and Escape are the game's (see
   * Menu.act: confirm, back).
   */
  private onKey(event: KeyboardEvent) {
    if (!this.open || this.world.state !== 'menu' || event.target instanceof HTMLInputElement || event.ctrlKey || event.altKey || event.metaKey) return;
    const zoom = ['+', '='].includes(event.key) ? 2.2 : event.key === '-' ? 1 / 2.2 : 0;
    if (zoom) this.map.zoom(zoom);
    const across = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0;
    const down = event.code === 'ArrowDown' ? 1 : event.code === 'ArrowUp' ? -1 : 0;
    if (!across && !down) return;
    event.preventDefault();
    if (across) {
      const places = knownPlaces(this.world.campaign);
      const from = places.findIndex((place) => place === (this.shown ?? nextPlace(this.world.campaign)));
      const place = places[Math.max(0, Math.min(places.length - 1, from + across))];
      if (!place) return;
      this.look(place, true);
      return;
    }
    const stops = [...$('board-side').querySelectorAll<HTMLElement>('button:not(:disabled), summary'), ...$('board-ways').querySelectorAll('button')].filter((stop) => stop.offsetParent);
    if (!stops.length) return;
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const stop = stops[at < 0 ? 0 : Math.max(0, Math.min(stops.length - 1, at + down))];
    stop.focus();
    stop.scrollIntoView({ block: 'nearest' });
  }

  /** The ship on its pad is in view: the card shows it, and the map steps back. */
  get padShown() {
    return !this.open || this.shown === 'ship';
  }

  /** The story's next job as the Host will fly it: none while he is on strike (see campaign/wants, struck). */
  private next(): Mission | null {
    return struck(this.world.campaign) ? null : nextMission(this.world.campaign);
  }

  /** Flies a job, the story's next one unless told another: the link's screen first where its place is entered for the first time. */
  private fly(mission = this.next()) {
    if (mission) linking(placeOf(mission, this.world.campaign.step), () => this.parts.run.startMission(mission));
  }

  /** Enter on the board: the button reached with the keys is pressed, else the story goes on; a place on the map is only looked at, so there it goes on too. */
  confirm() {
    const at = document.activeElement as HTMLElement | null;
    // the browser unfolds a fold reached with the keys itself
    if (at?.tagName === 'SUMMARY') return;
    if (at?.tagName === 'BUTTON' && at.offsetParent && $('board').contains(at) && !at.dataset.place) at.click();
    else if (this.next()) this.fly();
  }

  /** Escape on the board: the account closes first, then the card goes back to the story, then the board closes. */
  back() {
    if (!$('board-account').hidden) this.showAccount(false);
    else if (this.shown) this.look(null);
    else this.show(false);
  }

  /** Lot 7731 taken from the menu: Cold Boot at once while nothing of the story is done (see startsAtOnce), else the star map. */
  openCampaign() {
    if (startsAtOnce(this.world.campaign)) this.fly();
    else this.show(true);
  }

  /** The story has a next job: until it is flown to its end, the story is the menu's main action. */
  storyOpen() {
    return storyCard(this.world.campaign) !== null;
  }

  /** The campaign's button says where the story stands: the chapter and the next job, or that the story is flown to its end. */
  showCampaign() {
    const campaign = this.world.campaign;
    const card = storyCard(campaign);
    const note = $('campaign').querySelector<HTMLElement>('.mode-note')!;
    note.textContent = !card
      ? t('The story is flown to its end.')
      : startsAtOnce(campaign)
        ? t('Start: Prologue · {job}', { job: t(card.mission.name) })
        : t('Continue: Chapter {n} · {job}', { n: card.chapter ?? '', job: t(card.mission.name) });
  }

  /**
   * The campaign's star map, where the story waits between its jobs (see the class): opened afresh
   * at the story's next job, shown anew while open (a part bought) at what the card shows.
   */
  show(open: boolean) {
    const { hangar } = this.parts;
    const fresh = open && !this.open;
    this.open = open;
    $('menu').hidden = open || this.world.state !== 'menu';
    $('board').hidden = !open;
    // Pim's pad: Lot 7731 stands on it as far as it is fitted while the board is open, the ship of the Games again after
    if (!open) {
      hangar.render();
      return;
    }
    const campaign = this.world.campaign;
    hangar.showcase?.show('magpie', hullOf(campaign), false, TINTS[hangar.tint].hex);
    // drawn anew, the keys stay on the offer they were on, or the last there is
    const offers = () => [...$('board-side').querySelectorAll<HTMLButtonElement>('.board-offer button:not(:disabled)')];
    const focused = fresh ? -1 : offers().indexOf(document.activeElement as HTMLButtonElement);
    this.showAccount(!fresh && !$('board-account').hidden);
    this.showWants();
    this.map.show(campaign, fresh);
    this.look(fresh ? null : this.shown);
    if (fresh) (this.next() ? $('board-go') : ($('board-ways').querySelector('button') ?? $('board-back'))).focus();
    else if (focused >= 0) (offers()[Math.min(focused, offers().length - 1)] ?? $('board-back')).focus();
  }

  /** Turns the card beside the map to a place, the ship or the clone; null, or the story's own place, to its next job. The map flies to a place that does not stand on its own yet; `focus` puts the keys on it. */
  private look(shown: Shown, focus = false) {
    const asked = shown;
    const campaign = this.world.campaign;
    const next = nextPlace(campaign);
    if (shown === next) shown = null;
    this.shown = shown;
    const story = storyCard(campaign);
    const place = shown === 'ship' || shown === 'clone' ? null : (shown ?? next);
    $('board').classList.toggle('pad', shown === 'ship');
    // the story's own card leaves the map where the Host has it; only a place asked for is flown to
    this.map.look(place, focus, asked !== null);
    for (const which of ['ship', 'clone'] as const) {
      $(`board-${which}`).hidden = shown !== which;
      $(`board-${which}-button`).setAttribute('aria-pressed', String(shown === which));
    }
    $('board-next').hidden = !!shown || !story;
    this.showStory();
    this.showPlace(place, !!shown);
    this.showShip();
    this.showClone();
    // his own cabin, once he has been aboard Patience
    $('board-cabin-button').hidden = !campaign.done.includes('rheasilvia');
    $('board-cabin-line').textContent = t('{n} of {total} photographs · {share} % played through', { n: memoriesOf(campaign).length, total: MEMORY_IDS.length, share: playedThrough(campaign) });
    // the way on stands under the story's own card, and under any other names where it goes
    const go = $('board-go');
    go.hidden = !this.next();
    $('board-go-label').textContent = shown && next ? t('Continue: {place}', { place: this.placeName(next) }) : t('Continue');
    if (shown) $('board-side').append(go);
    else $('board-next').after(go);
    $('board-lead').textContent = !story
      ? t('The story is flown to its end.')
      : struck(campaign)
        ? t('Nothing goes on until somebody has been nice to you.')
        : campaign.done.length < 4
          ? t('You owe Rask {bond} ☉. Whoever makes it to the President’s Games goes free.', { bond: coinText(campaign.bond) })
          : next
            ? t('The story goes on: {place}.', { place: this.placeName(next) })
            : '';
  }

  /** The story's next job as a briefing: chapter and place, its name, what happened last, what it is about, its pay, ratings and gold time, Continue. */
  private showStory() {
    const card = storyCard(this.world.campaign);
    if (!card) return;
    const place = card.place ? t(arenaById(card.place)!.name) : '';
    $('board-place').textContent = card.chapter ? t('Chapter {n} · {place}', { n: card.chapter, place }) : place;
    $('board-job').textContent = t(card.mission.name);
    $('board-so-far').textContent = card.chapter === null ? '' : t(SO_FAR[card.chapter] ?? '');
    $('board-goal').textContent = card.mission.goal ? t(card.mission.goal) : '';
    $('board-goal').hidden = !card.mission.goal;
    const facts: [string, string][] = card.pay ? [[t('Pay'), t('{coins} ☉', { coins: coinText(card.pay) })], [t('Ratings'), coinText(card.ratings)]] : [];
    if (card.gold !== null) facts.push([t(STAR_NAMES.gold), t('{seconds} s', { seconds: card.gold })]);
    $('board-figures').replaceChildren(...this.facts(facts));
    $('board-resumed').hidden = !card.resumed;
  }

  /**
   * What the Host himself needs (see campaign/wants): the pyramid, what is on his mind, and for each
   * need that is empty a button that says where to go and goes there. Hidden until the story has
   * opened the first of them.
   */
  private showWants() {
    const campaign = this.world.campaign;
    const open = openWants(campaign);
    $('board-wants').hidden = !open.length;
    if (!open.length) return;
    $('board-pyramid').innerHTML = pyramid(campaign);
    const thought = onHisMind(campaign);
    $('board-thought').hidden = !thought;
    $('board-thought').textContent = thought ? t('“{thought}”', { thought: t(thought) }) : '';
    const ways = open.filter((want) => empty(campaign.wants, want)).flatMap((want) =>
      waysTo(want, campaign).map((way) => {
        const button = Object.assign(element('button', 'board-way'), { type: 'button' });
        button.append(element('span', '', t('{need}: {where}', { need: t(WANT_NAMES[want]), where: t(way.label) })), element('b', '', way.fresh ? t('New') : '›'));
        button.addEventListener('click', () => this.fly(way.to === 'galleyVisit' ? GALLEY_VISIT : MISSIONS.find((mission) => mission.id === way.to)));
        return button;
      }),
    );
    $('board-ways').replaceChildren(...ways);
    $('board-mind').hidden = !thought && !ways.length;
  }

  /** Label and value pairs as a description list's terms. */
  private facts(pairs: readonly (readonly [string, string])[]): HTMLElement[] {
    return pairs.map(([label, value]) => {
      const fact = element('div', 'board-fact');
      fact.append(element('dt', '', label), element('dd', '', value));
      return fact;
    });
  }

  /**
   * The wallet's button: the debt's holder, the rank with its bar, paying the debt down and, once
   * Nicole has named them, the goals of the way out, shown under it or folded away.
   */
  private showAccount(open: boolean) {
    const campaign = this.world.campaign;
    $('board-account').hidden = !open;
    $('board-wallet').setAttribute('aria-expanded', String(open));
    const holder = debtHolder(campaign);
    $('board-holder').textContent = holder === 'free' ? t('No debt') : t('You owe this to: {holder}', { holder: holder === 'held' ? t(HOLDER_NAMES.held) : HOLDER_NAMES[holder] });
    $('board-rank').textContent = rankText(campaign.ratings);
    $('board-rank-bar').querySelector('i')!.style.width = `${100 * rankShare(campaign.ratings)}%`;
    this.showPayDown();
    // once the debt is held, what gets the Host out of the cellar, each ticked once met
    const goals = goalsOf(campaign);
    $('board-goals').hidden = !goals.length;
    $('board-goals').replaceChildren(...goals.map(({ goal, met }) => element('li', met ? 'met' : '', `${met ? '✓' : '○'} ${t(GOAL_NAMES[goal])}`)));
  }

  /** Something on offer (see Offer): what it is on the left, the button that takes it on the right. */
  private offer(offer: Offer): HTMLElement {
    const box = element('div', 'board-offer');
    const text = element('div', 'board-offer-text');
    const name = element('b', '', offer.name);
    const stars = offer.stars ? (['medal', 'gold', 'master'] as const).filter((kind) => offer.stars![kind]) : [];
    if (stars.length) {
      const mark = element('span', 'board-stars');
      mark.append(...stars.map((kind) => Object.assign(element('i', offer.stars![kind]!, offer.stars![kind] === 'won' ? '★' : '☆'), { title: t(STAR_NAMES[kind]) })));
      name.append(' ', mark);
    }
    text.append(name, element('small', '', offer.note));
    // a line breaks between two figures, never within one: no ☉ stands alone, no dot ends a line
    if (offer.facts?.length) {
      const facts = element('small', 'board-offer-facts');
      facts.append(...offer.facts.flatMap(([label, value], i) => [...(i ? [' '] : []), element('span', '', `${label} ${value}`)]));
      text.append(facts);
    }
    const button = Object.assign(element('button', '', offer.label), { type: 'button', disabled: !!offer.disabled });
    button.setAttribute('aria-label', `${offer.label}: ${offer.name}`);
    button.addEventListener('click', offer.act);
    box.append(text, button);
    return box;
  }

  /** A paying job's figures for its detail line: its ratings and gold time (its pay stands in its row). */
  private jobFacts(mission: Mission, pays = true): [string, string][] {
    const facts: [string, string][] = [];
    if (pays && mission.pay) facts.push([t('Ratings'), coinText(ratingsOf(mission, this.world.campaign))]);
    const gold = goldOf(mission);
    if (gold !== null) facts.push([t(STAR_NAMES.gold), t('{seconds} s · {bonus} ☉', { seconds: gold, bonus: coinText(bonusOf(mission)) })]);
    if (hasMedal(mission)) facts.push([t(STAR_NAMES.medal), t('{coins} ☉', { coins: coinText(bonusOf(mission)) })]);
    return facts;
  }

  /** A place's name, as the board writes it. */
  private placeName(place: ArenaId | null): string {
    return place ? t(arenaById(place)!.name) : '';
  }

  /** What a place holds now: the people to go and see, the jobs, a free flight with what it still hides, and the jobs to fly again, folded. */
  private showPlace(place: HuntPlace | null, named: boolean) {
    const campaign = this.world.campaign;
    $('board-here').hidden = !place;
    if (!place) return;
    const first = firstJobAt(place);
    const { visits, jobs, again, free } = holds(place, campaign, !!first && campaign.done.includes(first.id));
    const { world } = MAP_PLACES[place];
    const chapter = CHAPTERS[place];
    $('board-here-head').hidden = !named;
    $('board-here-world').textContent = [chapter ? t('Chapter {n}', { n: chapter }) : '', world ? t(world) : ''].filter(Boolean).join(' · ');
    $('board-here-name').textContent = this.placeName(place);
    const job = (mission: Mission) => this.offer({ name: t(mission.name), stars: starsOf(mission, campaign), note: jobNote(mission), facts: [...(mission.pay ? [[t('Pay'), t('{coins} ☉', { coins: coinText(mission.pay) })] as [string, string]] : []), ...this.jobFacts(mission)], label: t('Fly'), act: () => this.fly(mission) });
    const flown = (mission: Mission) => {
      const pay = againPay(mission, campaign);
      return this.offer({ name: t(mission.name), stars: starsOf(mission, campaign), note: this.againNote(mission), facts: [...(pay ? [[t('Pay'), t('{coins} ☉', { coins: coinText(pay) })] as [string, string]] : []), ...this.jobFacts(mission, false)], label: t('Fly again'), act: () => this.fly(mission) });
    };
    const offers = [...visits.map((mission) => this.offer({ name: t(mission.name), note: t(mission.bar ?? mission.goal ?? ''), label: t('Go there'), act: () => this.fly(mission) })), ...jobs.map(job)];
    if (free) {
      const tags = { n: this.parts.finds.tagsAt(place), total: TAGS_PER_PLACE };
      const hidden = campaign.chips.includes(place) ? t('Black boxes {n}/{total} · chip found', tags) : t('Black boxes {n}/{total} · chip not found', tags);
      offers.push(this.offer({ name: t('Free flight'), note: `${t('No clock, nothing to fail; the pause menu brings you back.')} ${hidden}`, label: t('Fly'), act: () => this.fly(freeFlight(place)) }));
    }
    const scene = Object.values(OPENINGS).find((mission) => mission!.opens === place);
    if (scene && campaign.opened.includes(place)) offers.push(this.offer({ name: t(scene.name), note: t('How the chapter began.'), label: t('Watch'), act: () => this.fly(scene) }));
    if (again.length) {
      const fold = element('details', 'board-again');
      fold.append(element('summary', '', t('Fly a job again ({n})', { n: again.length })), ...again.map(flown));
      offers.push(fold);
    }
    $('board-here').hidden = !named && !offers.length;
    $('board-offers').replaceChildren(...offers);
  }

  /** What a job done pays when it is flown again. */
  private againNote(mission: Mission): string {
    const campaign = this.world.campaign;
    const bonus = coinText(bonusOf(mission));
    // a side job's client pays again; any other job only its medals
    const note = campaign.owed.includes(mission.id)
      ? t('You have not been paid for this job yet. Fly it again and you get {pay} ☉, less the yard’s cut and whatever you lose on the way.', { pay: coinText(mission.pay) })
      : sideJobAt(mission) && !mission.need
        ? `${t('You have been paid for this one. If you fly it again, the client pays another {fee} ☉.', { fee: coinText(againPay(mission, campaign)) })} ${campaign.medals.includes(mission.id) ? t('★ Medal: flown clean.') : t('You get {bonus} ☉ more for the medal: fly it without losing a clone.', { bonus })}`
        : !hasMedal(mission)
          ? t('There is no money for flying it a second time.')
          : campaign.medals.includes(mission.id)
            ? t('There is no money for flying it a second time. ★ Medal: flown clean.')
            : t('You have been paid for this one. Fly it again without losing a clone and you still get its medal: {bonus} ☉.', { bonus });
    const mastery = !hasMedal(mission) ? '' : campaign.masters.includes(mission.id) ? ` ${t('★ Master: clean, untouched and in time.')}` : ` ${t('Master: {bonus} ☉ if you lose no clone, take no hit and beat the gold time.', { bonus })}`;
    return note + mastery;
  }

  /** The Host's ship: what is fitted, Nicole's modules, the scars and standing, her voice, Rask's parts on offer, and up to the galley of the ship that carries it. */
  private showShip() {
    const campaign = this.world.campaign;
    const parts = campaign.parts.map((part) => t(PART_NAMES[part]));
    const modules = campaign.modules.map((module) => t(MODULE_NAMES[module]));
    $('board-hull').textContent = `${parts.length ? t('Fitted: {parts}.', { parts: parts.join(', ') }) : t('Nothing fitted yet: no laser, no torpedoes, a cracked drive bell, one fin.')} ${modules.length ? t('Nicole’s modules: {modules}.', { modules: modules.join(', ') }) : t('Nicole came off the scrap heap. All her modules are missing.')}`;
    $('board-ship-line').textContent = parts.length ? t('Fitted: {parts}.', { parts: parts.at(-1)! }) : t('No laser, one fin');
    $('board-finds').textContent = t('Black boxes {n}/{total} · data chips {chips}/{places}', { n: campaign.tags.length, total: TAG_IDS.length, chips: campaign.chips.length, places: HUNT_PLACES.length });
    $('board-galley').replaceChildren(
      ...(campaign.done.includes('rheasilvia') ? [this.offer({ name: t(GALLEY_VISIT.name), note: t('Hedda is up there, now and then somebody on the screen, and always something in the pot.'), label: t('Go there'), act: () => this.fly(GALLEY_VISIT) })] : []),
    );
    this.showRecord();
    this.showCounter();
    this.showVoiceChoice();
  }

  /** The Host's clone: what it wears and what is sold for it, what dying cheap has left, and where the next one is printed. */
  private showClone() {
    const campaign = this.world.campaign;
    $('board-clone-line').textContent = campaign.kit.length ? campaign.kit.map((kit) => t(KIT_NAMES[kit])).join(', ') : t('Barefoot');
    this.showKit();
    this.showDead();
    this.showPrintChoice();
  }

  /**
   * Paying the debt down from the wallet (see campaign/debt, payDown), while Rask or the Tallymen
   * hold it: a few sums and all the wallet holds, each a rating per PAYDOWN_PER_RATING ☉.
   */
  private showPayDown() {
    const campaign = this.world.campaign;
    const box = $('board-paydown');
    // only with something in the wallet to pay with
    box.hidden = !paysDown(campaign) || campaign.coins <= 0;
    if (box.hidden) return;
    const pay = (label: string, amount: number) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label, disabled: campaign.coins <= 0 || amount <= 0 });
      button.addEventListener('click', () => {
        let paid: ReturnType<typeof payDown> = null;
        this.parts.run.keep((kept) => (paid = payDown(kept, amount)));
        if (paid) this.show(true);
      });
      return button;
    };
    const all = Math.min(campaign.coins, campaign.bond);
    box.replaceChildren(
      element('span', 'plate-label', t('Pay down: a rating for every {coins} ☉', { coins: PAYDOWN_PER_RATING })),
      ...PAYDOWN_STEPS.filter((amount) => amount < all).map((amount) => pay(t('{coins} ☉', { coins: coinText(amount) }), amount)),
      pay(t('All: {coins} ☉', { coins: coinText(all) }), all),
    );
  }

  /** The star map's scars and standing: what the Host learned dying, and who counts the Host as theirs (see campaign/scars, campaign/standing). */
  private showRecord() {
    const campaign = this.world.campaign;
    const scars = SCAR_KINDS.filter((kind) => scarTier(campaign.scars[kind])).map((kind) => scarText(kind, scarTier(campaign.scars[kind])));
    const standing = PEOPLES.filter((people) => standingTier(campaign.standing[people])).map((people) => t('{people}: {tier}', { people: t(PEOPLE_NAMES[people]), tier: t(STANDING_NAMES[standingTier(campaign.standing[people])]) }));
    $('board-record').hidden = !scars.length && !standing.length;
    $('board-record').textContent = [...scars, standing.length ? t('Standing: {list}.', { list: standing.join(', ') }) : ''].filter(Boolean).join(' ');
  }

  /** Rask's counter on the star map: the racks' parts on offer and the peoples' own, each with its price, what it changes and its story in its detail line (see campaign/salvage). */
  private showCounter() {
    const campaign = this.world.campaign;
    const offer = counterOf(campaign);
    const fitted = campaign.salvage.map((id) => salvageById(id)!);
    const part = (salvage: Salvage) => {
      const replaces = fitted.find((other) => other.slot === salvage.slot);
      return this.offer({
        name: t(salvage.name),
        label: t('Buy · {coins} ☉', { coins: coinText(salvage.price) }),
        note: [salvageText(salvage), replaces ? t('Replaces {part}.', { part: t(replaces.name) }) : '', t(salvage.story)].filter(Boolean).join(' '),
        disabled: campaign.coins < salvage.price,
        act: () => {
          let bought = false;
          this.parts.run.keep((kept) => (bought = buySalvage(kept, salvage.id)));
          if (bought) this.show(true);
        },
      });
    };
    $('board-counter').replaceChildren(...offer.map(part));
    $('board-counter-fitted').hidden = !fitted.length;
    $('board-counter-fitted').textContent = t('From the scrapyard: {parts}.', { parts: fitted.map((salvage) => t(salvage.name)).join(', ') });
    $('board-counter-head').hidden = !offer.length;
  }

  /**
   * The clone's kit on the star map (see campaign/kit): what it wears, what Rask, Pim and Kesh
   * sell for it, and the bottle's two uses, slipped to whoever holds the debt or shared with
   * Patience's crew.
   */
  private showKit() {
    const campaign = this.world.campaign;
    const { run, speaker } = this.parts;
    const offer = kitOffer(campaign);
    // every choice here changes the board: it is shown anew after it
    const choice = (offer: Offer) =>
      this.offer({
        ...offer,
        act: () => {
          offer.act();
          this.show(true);
        },
      });
    const effect = (kit: Kit) => t(KIT_EFFECTS[kit], { percent: Math.round((1 - GEL_EASE) * 100) });
    const sold = offer.map((kit) =>
      choice({
        name: t(KIT_NAMES[kit]),
        note: `${effect(kit)}.`,
        facts: [[t('Sold by'), SELLER_NAMES[KIT_SELLERS[kit]]]],
        label: t('Buy · {coins} ☉', { coins: coinText(KIT_PRICES[kit]) }),
        disabled: campaign.coins < KIT_PRICES[kit],
        act: () => {
          let bought = false;
          run.keep((kept) => (bought = buyKit(kept, kit)));
          if (!bought) return;
          // the hull flies with what the clone wears (a pressure suit's gel)
          run.refit();
          if (kit === 'suit') speaker.say(PIM.suit);
          if (kit === 'bottle') speaker.say(KESH.bottle);
        },
      }),
    );
    const bottle = [
      ...(bribes(campaign)
        ? [
            choice({
              name: t('Slip the bottle to {holder}', { holder: HOLDER_NAMES[debtHolder(campaign)] }),
              note: t('{coins} ☉ off the debt. Nobody tells the Ministry.', { coins: coinText(Math.min(BOTTLE_BRIBE, campaign.bond)) }),
              label: t('Hand it over'),
              act: () => {
                const holder = debtHolder(run.campaign);
                run.keep((kept) => slipBottle(kept));
                if (holder === 'rask') speaker.say(RASK.bottle);
              },
            }),
          ]
        : []),
      ...(shares(campaign) ? [choice({ name: t('Share the bottle with Patience’s crew'), note: t('{people} warm to you: +{points} standing.', { people: t(PEOPLE_NAMES.rockborn), points: BOTTLE_STANDING }), label: t('Share it'), act: () => run.keep((kept) => shareBottle(kept)) })] : []),
    ];
    $('board-kit-worn').hidden = !campaign.kit.length;
    $('board-kit-worn').textContent = t('Your clone wears: {kit}.', { kit: campaign.kit.map((kit) => t(KIT_NAMES[kit])).join(', ') });
    $('board-kit').replaceChildren(...bottle, ...sold);
  }

  /**
   * What dying cheap has left (see campaign/prints): BodyPress's loyalty card, the logbook of last
   * words, the death album, and the neighbours in Rask's cellar, a couch of which stands empty now
   * and then (Rask remarks on it once).
   */
  private showDead() {
    const campaign = this.world.campaign;
    const lines: string[] = [];
    if (campaign.stamps) lines.push(t('BodyPress card: {stamps} stamps, the next free print in {left}.', { stamps: campaign.stamps, left: LOYALTY_FREE - (campaign.stamps % LOYALTY_FREE) }));
    if (campaign.lastWords.length) lines.push(t('Logbook: {n} last words, the latest “{words}”', { n: campaign.lastWords.length, words: t(campaign.lastWords.at(-1)!) }));
    if (campaign.album.length) lines.push(t('Death album, {cards} of {total} cards: {names}.', { cards: campaign.album.length, total: CARDS.length, names: campaign.album.map((card) => t(CARD_NAMES[card])).join(', ') }));
    const couch = emptyCouch(campaign.flown);
    if (couch !== null) {
      lines.push(t('Rask’s cellar: couch {couch} stands empty.', { couch }));
      const turn = Math.floor(campaign.flown / COUCH_TURN);
      if (campaign.couchTurn !== turn) {
        this.parts.run.keep((kept) => (kept.couchTurn = turn));
        if (debtHolder(campaign) === 'rask') this.parts.speaker.say(RASK.couch);
      }
    }
    $('board-dead').hidden = !lines.length;
    $('board-dead').textContent = lines.join(' ');
  }

  /** The star map's choice of where the next clones are printed (see Campaign.blackPrint). */
  private showPrintChoice() {
    // nothing to choose before the first clone is lost: the counter or the back room only means something then
    $('board-print').hidden = !clonesLost(this.world.campaign);
    $('board-print').textContent = this.world.campaign.blackPrint
      ? t('New clones: from BodyPress’s back room, {price} ☉ each, with shaky hands', { price: BLACK_PRINT_PRICE })
      : t('New clones: from BodyPress’s shop, {price} ☉ each', { price: PRINT_PRICE });
  }

  /** The star map's choice of Nicole's voice, once her own is back (see Campaign.crackle). */
  private showVoiceChoice() {
    const campaign = this.world.campaign;
    const button = $('board-voice');
    button.hidden = !campaign.modules.includes('voice');
    button.textContent = campaign.crackle ? t('Nicole’s voice: through the old board’s crackle') : t('Nicole’s voice: her own, clean');
  }

  /** One frame of `dt` seconds: the board's wallet and debt counted to what they are now (see view/money). */
  step(dt: number) {
    if (this.open) this.money.step(this.world.campaign, dt);
    else this.money.hide();
  }

  /**
   * The Gullet's plate over the scene in person (see campaign/missions, the Gullet): what the bar
   * offers (`#gullet-offers`) and the way out (Leave, Escape). While it is shown the mouse is a
   * pointer for it; the keys and a gamepad's stick still turn the clone's head.
   */
  showGullet(open: boolean) {
    if (open) this.gulletLeft = false;
    this.gulletOpen = open;
    $('gullet').hidden = !open;
    this.parts.input.steerWithMouse(this.world.state === 'playing' && !open);
    if (open) this.parts.parlor.open();
    else this.parts.parlor.close();
    if (open) {
      this.showGulletOffers();
      $('gullet-leave').focus();
    }
  }

  /**
   * What Kesh offers on the Gullet's plate (see campaign/gullet): a bet in her book on a job done
   * with a gold time (the job, then the stake; with one placed, the job to fly now), a rumor for a
   * drink, and the Pit downstairs with its record.
   */
  private showGulletOffers(word = '') {
    const { run, speaker } = this.parts;
    const campaign = this.world.campaign;
    const button = modeButton;
    const fly = (mission: Mission) => {
      this.showGullet(false);
      this.fly(mission);
    };
    const offers: HTMLElement[] = [];
    const bet = campaign.bet;
    const betOn = bet ? MISSIONS.find((mission) => mission.id === bet.mission)! : null;
    if (bet && betOn) {
      offers.push(button(t('Fly your bet: {mission}', { mission: t(betOn.name) }), t('You bet {stake} ☉ with Kesh. Beat the gold time of {seconds} s and she pays you {coins} ☉.', { stake: coinText(bet.stake), seconds: goldOf(betOn)!, coins: coinText(bet.stake * BET_ODDS) }), () => fly(betOn)));
    } else {
      const timed = MISSIONS.filter((mission) => campaign.done.includes(mission.id) && goldOf(mission) !== null);
      if (timed.length) {
        const select = Object.assign(document.createElement('select'), { id: 'gullet-bet-job' });
        select.setAttribute('aria-label', t('The job to bet on'));
        for (const mission of timed) select.append(Object.assign(document.createElement('option'), { value: mission.id, textContent: [t(mission.name), sideJobAt(mission) ? t(arenaById(sideJobAt(mission)!)!.name) : '', t('gold {seconds} s', { seconds: goldOf(mission)! })].filter(Boolean).join(' · ') }));
        const stakes = Object.assign(document.createElement('div'), { className: 'gullet-stakes' });
        for (const stake of BET_STAKES) {
          const chip = Object.assign(document.createElement('button'), { type: 'button', textContent: `${coinText(stake)} ☉`, disabled: campaign.coins < stake });
          chip.addEventListener('click', () => {
            const mission = MISSIONS.find((m) => m.id === select.value)!;
            let placed = false;
            run.keep((kept) => (placed = placeBet(kept, mission, stake)));
            if (!placed) return;
            speaker.say(KESH.betTaken, 'lesson');
            this.showGulletOffers();
          });
          stakes.append(chip);
        }
        const label = Object.assign(document.createElement('p'), { className: 'plate-label', textContent: t('Bet with Kesh that you beat the gold time. If you do, she pays double') });
        offers.push(label, select, stakes);
      }
    }
    const rumorsLeft = campaign.rumors < RUMORS.length;
    offers.push(
      button(
        t('A rumor for a drink'),
        rumorsLeft ? t('{price} ☉. Kesh knows about secret jobs. She lets you fly them before the people there would trust you.', { price: RUMOR_PRICE }) : t('Kesh has told you all she knows.'),
        () => {
          let told: string | null = null;
          run.keep((kept) => (told = buyRumor(kept)));
          if (!told) return;
          speaker.say(KESH.rumor, 'lesson');
          this.showGulletOffers(told);
        },
        !rumorsLeft || campaign.coins < RUMOR_PRICE,
      ),
    );
    if (word) offers.push(Object.assign(document.createElement('p'), { className: 'plate-note', textContent: t(word) }));
    const pit = MISSIONS.find((mission) => mission.pit)!;
    offers.push(
      button(
        t('Down to the Pit'),
        `${t('Wave after wave, one clone, {purse} ☉ cash a wave.', { purse: PIT_PURSE })} ${campaign.pit ? t('Record: {waves} waves.', { waves: campaign.pit }) : ''}`.trim(),
        () => {
          fly(pit);
        },
      ),
    );
    $('gullet-offers').replaceChildren(...offers);
  }

  /** A guest's talk with the Host in a scene in person (see campaign/talks), its answers pressed on the screen: opened, or put away with null. */
  showTalk(who: VisitId | null) {
    this.talkOpen = !!who;
    this.parts.input.steerWithMouse(this.world.state === 'playing' && !who);
    if (who) this.parts.parlor.talk(who);
    else this.parts.parlor.close();
  }

  /** The talk is over, its last word said. */
  get talkOver() {
    return this.parts.parlor.over;
  }

  /** The mouse is a pointer in the round: over the Gullet's plate, or for a guest's answers. */
  get pointing() {
    return this.gulletOpen || this.talkOpen;
  }

  /** The Host leaves the Gullet by its plate: the mission's drill waiting in the bar is done (see SchoolContext.gulletLeft). */
  leaveGullet() {
    if (!this.gulletOpen) return;
    this.gulletLeft = true;
    this.showGullet(false);
  }

  /**
   * One of the campaign's people calls the ship: their bust as a hologram in the comm panel,
   * their name under it, while their line stands; null ends the call.
   */
  showCaller(who: Cast | null) {
    // nobody ever sees them: their voice alone
    if (who && UNSEEN.includes(who)) who = null;
    if (who === this.caller) return;
    this.caller = who;
    const panel = $('comm');
    const hologram = Hologram.shared();
    panel.hidden = !who || !hologram;
    if (!who || !hologram) {
      if (hologram && panel.contains(hologram.canvas)) hologram.stop();
      return;
    }
    panel.querySelector<HTMLElement>('.comm-name')!.textContent = t(CAST_NAMES[who]);
    const model = portraitModel(who);
    if (model) hologram.show(panel.querySelector<HTMLElement>('.comm-show')!, model, CAST_COLORS[who], PORTRAIT_SWING);
    // a bust not fetched yet: the name stands, the hologram comes on once it is there
    else
      loadBust(who).then(
        () => {
          if (this.caller !== who) return;
          this.caller = null;
          this.showCaller(who);
        },
        (error) => console.warn('Bust failed', error),
      );
  }
}
