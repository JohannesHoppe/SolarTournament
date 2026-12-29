import { BLACK_PRINT_PRICE, bars, clonesLost, GOAL_NAMES, goalsOf, startsAtOnce, buyRumor, buySalvage, type Campaign, counterOf, goldOf, hasMedal, hullOf, MISSIONS, type Mission, MODULE_NAMES, nextMission, PART_NAMES, placeBet, PRINT_PRICE, ratingsOf, sideJobAt } from '../campaign/campaign';
import { linking } from './linking';
import { againPay, bonusOf, doneJobs, placeOf, rankShare, sideGroups, type JobStar, STAR_NAMES, starsOf, storyCard } from '../campaign/boardrows';
import type { Finds } from '../campaign/drillhost';
import { HUNT_PLACES, TAG_IDS, TAGS_PER_PLACE, type HuntPlace } from '../campaign/finds';
import { BET_ODDS, BET_STAKES, PIT_PURSE, RUMOR_PRICE, RUMORS } from '../campaign/gullet';
import { ambushAt, firstJobAt, freeFlight, GALLEY_VISIT, wantedFriends, wantedName } from '../campaign/missions';
import type { CampaignRun } from '../campaign/run';
import { salvageById, type Salvage } from '../campaign/salvage';
import type { TalkId } from '../campaign/talks';
import { SCAR_KINDS, scarTier } from '../campaign/scars';
import { PEOPLE_NAMES, PEOPLES, STANDING_NAMES, standingTier } from '../campaign/standing';
import { coinText, rankText, salvageText, scarText } from '../campaign/texts';
import { t } from '../i18n/i18n';
import { TINTS } from '../ship/tints';
import type { Input } from '../input/input';
import { CAST_COLORS, CAST_NAMES, KESH, PIM, RASK, type Cast } from '../music/lines';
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

/** What the arrow keys stop at in an open list: its rows, those of a folded place aside, and the places' own lines, which unfold them. */
const BOARD_STOPS = '.board-row:not(:disabled):not(details:not([open]) *), summary';
/** The board's lists, each opened by its button under the story's card (`#board-tab-<list>`) into its panel (`#board-panel-<list>`). */
const LISTS = ['side', 'done', 'free', 'counter', 'kit', 'ship'] as const;
type List = (typeof LISTS)[number];

/** A row of one of the board's lists: its name, its place, its figure, its stars, and what its detail line says once it is chosen. */
interface Row {
  name: string;
  where?: string;
  figure?: string;
  stars?: { medal: JobStar; gold: JobStar; master: JobStar };
  /** The row's note: what the job or the part is, in a sentence or two. */
  note: string;
  /** Its figures beyond the row's: label and value. */
  facts?: readonly (readonly [string, string])[];
  disabled?: boolean;
  act: () => void;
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
  readonly parlor: { open(): void; talk(who: TalkId): void; close(): void; readonly over: boolean };
}

/**
 * The campaign's plates in the page: the menu's button saying where the story stands, the job
 * board, the Gullet's plate over its scene in person, and a caller's hologram in the comm panel.
 * The board is a briefing: the wallet and the debt over the story's next job (its chapter, place,
 * what it is about, its pay, Continue); the debt's holder, the rank and paying down open from the
 * wallet, and everything else from a row of buttons under the card, one short list at a time: the
 * side jobs at the place the story stands at (other places' folded), the jobs done to fly again,
 * the free flights and Patience's galley, the Gullet, Rask's counter, the clone's kit, and Lot
 * 7731's hull, scars, standing and prints. A row shows its name, place, pay and stars; its note and
 * the rest of its figures stand in its list's detail line once it is chosen (pointed at, reached
 * with the keys, or tapped once on a touch screen; a click, Enter or a second tap flies it). What
 * the campaign is and pays is campaign/'s, tested (the rows' figures in campaign/boardrows); this
 * writes the page's DOM.
 */
export class Board {
  /** The job board is open. */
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
  /** The list opened under the card, if any; none each time the board is opened. */
  private list: List | null = null;
  /** The row chosen in the open list, and what each row's detail line says. */
  private chosen: HTMLButtonElement | null = null;
  private readonly details = new WeakMap<HTMLElement, Row>();
  /** The last press came from a finger: a row's first tap chooses it, the second flies it. */
  private touching = false;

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
    $('board-wallet').addEventListener('click', () => this.showAccount($('board-account').hidden === true));
    for (const list of LISTS)
      $(`board-tab-${list}`).addEventListener('click', () => {
        this.openList(this.list === list ? null : list);
        // on a low screen the list opens below the fold: the board scrolls to it
        if (this.list) $(`board-panel-${list}`).scrollIntoView({ block: 'nearest' });
      });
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
    $('board').addEventListener('pointerdown', (event) => (this.touching = event.pointerType === 'touch'));
    window.addEventListener('keydown', (event) => this.onKey(event));
  }

  /**
   * The board's own keys while it is open over the menu: the arrows up and down move through the
   * Continue button and the open list's rows, and the keys printing 1 to 9 (bound by what they
   * print, so their marks on the buttons hold on every layout) open the lists in the order of
   * their buttons. Enter and Escape are the game's (see Menu.act: confirm, back).
   */
  private onKey(event: KeyboardEvent) {
    if (!this.open || this.world.state !== 'menu' || event.target instanceof HTMLInputElement || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.code === 'ArrowDown' || event.code === 'ArrowUp') {
      const stops = [$('board-go'), ...(this.list ? [...$(`board-panel-${this.list}`).querySelectorAll<HTMLElement>(BOARD_STOPS)] : [])].filter((stop) => stop.offsetParent && !(stop as HTMLButtonElement).disabled);
      if (!stops.length) return;
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const next = at < 0 ? 0 : Math.max(0, Math.min(stops.length - 1, at + (event.code === 'ArrowDown' ? 1 : -1)));
      stops[next].focus();
      stops[next].scrollIntoView({ block: 'nearest' });
      event.preventDefault();
      return;
    }
    const digit = /^[1-9]$/.test(event.key) ? Number(event.key) : 0;
    if (!digit || event.repeat) return;
    const tab = this.tabs()[digit - 1];
    if (!tab) return;
    event.preventDefault();
    tab.click();
    // a list opened from the keys starts at its first row
    if (this.list) $(`board-panel-${this.list}`).querySelector<HTMLElement>(BOARD_STOPS)?.focus();
  }

  /** The buttons under the card that are shown, in their order (the lists and the bars). */
  private tabs(): HTMLButtonElement[] {
    return [...$('board-tabs').querySelectorAll<HTMLButtonElement>('button')].filter((tab) => !tab.hidden);
  }

  /** Flies a job, the story's next one unless told another: the link's screen first where its place is entered for the first time. */
  private fly(mission = nextMission(this.world.campaign)) {
    if (mission) linking(placeOf(mission, this.world.campaign.step), () => this.parts.run.startMission(mission));
  }

  /** Enter on the board: the row chosen with the keys flies, else the story's next job. */
  confirm() {
    // a place's line reached with the keys: the browser unfolds it
    if (document.activeElement?.tagName === 'SUMMARY') return;
    const row = this.chosen;
    if (row && document.activeElement === row && row.offsetParent) row.click();
    else if (nextMission(this.world.campaign)) this.fly();
  }

  /** Escape on the board: an open list or the account closes first, then the board. */
  back() {
    if (this.list) this.openList(null);
    else if (!$('board-account').hidden) this.showAccount(false);
    else this.show(false);
  }

  /** Lot 7731 taken from the menu: Cold Boot at once while nothing of the story is done (see startsAtOnce), else the job board. */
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
   * The campaign's job board, where the story stands between its jobs: the wallet and the debt,
   * the story's next job (Enter takes it), and the buttons to the lists of everything else.
   */
  show(open: boolean) {
    const { hangar } = this.parts;
    // opened afresh, every list and the account start folded; shown anew while open (a part bought), the list stays
    const fresh = open && !this.open;
    this.open = open;
    $('menu').hidden = open || this.world.state !== 'menu';
    $('board').hidden = !open;
    // Pim's pad: Lot 7731 stands on it as far as it is fitted while the board is open, the ship of the Games again after
    if (!open) {
      hangar.render();
      return;
    }
    if (fresh) {
      this.list = null;
      $('board-account').hidden = true;
    }
    // the rows are drawn anew: the keys stay on the row they were on, or the next that can be taken
    const rows = () => (this.list ? [...$(`board-panel-${this.list}`).querySelectorAll<HTMLButtonElement>('.board-row')] : []);
    const focused = fresh ? -1 : rows().indexOf(document.activeElement as HTMLButtonElement);
    const campaign = this.world.campaign;
    hangar.showcase?.show('magpie', hullOf(campaign), false, TINTS[hangar.tint].hex);
    this.showStory();
    this.showAccount(!$('board-account').hidden);
    this.showSide();
    this.showDone();
    this.showFree();
    // the bars the Host can go to in person, whenever and however often it likes (see Mission.bar): a button each, beside the lists'
    $('board-bar').replaceChildren(
      ...bars(campaign).map((mission) => {
        const button = Object.assign(element('button', 'board-tab'), { type: 'button' });
        button.append(element('span', '', t(mission.name)), element('span', 'board-note', t(mission.bar!)));
        button.addEventListener('click', () => this.fly(mission));
        return button;
      }),
    );
    this.showShip();
    this.showCounter();
    this.showKit();
    this.openList(this.list);
    if (fresh) (nextMission(campaign) ? $('board-go') : $('board-back')).focus();
    else if (focused >= 0) {
      const now = rows();
      (now.slice(focused).find((row) => !row.disabled) ?? now.slice(0, focused).reverse().find((row) => !row.disabled) ?? $('board-back')).focus();
    }
  }

  /** The story's next job as a briefing: chapter and place, its name, what it is about, its pay, ratings and gold time, Continue. */
  private showStory() {
    const card = storyCard(this.world.campaign);
    $('board-go').hidden = !card;
    $('board-end').hidden = !!card;
    for (const id of ['board-place', 'board-job', 'board-goal', 'board-figures']) $(id).hidden = !card;
    if (!card) return;
    const place = card.place ? t(arenaById(card.place)!.name) : '';
    $('board-place').textContent = card.chapter ? t('Chapter {n} · {place}', { n: card.chapter, place }) : place;
    $('board-job').textContent = t(card.mission.name);
    $('board-goal').textContent = card.mission.goal ? t(card.mission.goal) : '';
    $('board-goal').hidden = !card.mission.goal;
    const facts: [string, string][] = card.pay ? [[t('Pay'), t('{coins} ☉', { coins: coinText(card.pay) })], [t('Ratings'), coinText(card.ratings)]] : [[t('Pay'), '—']];
    if (card.gold !== null) facts.push([t(STAR_NAMES.gold), t('{seconds} s', { seconds: card.gold })]);
    $('board-figures').replaceChildren(...this.facts(facts));
    $('board-resumed').hidden = !card.resumed;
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
   * the debt is held, the goals of the way out, shown under it or folded away.
   */
  private showAccount(open: boolean) {
    const campaign = this.world.campaign;
    $('board-account').hidden = !open;
    $('board-wallet').setAttribute('aria-expanded', String(open));
    const holder = debtHolder(campaign);
    $('board-holder').textContent = holder === 'free' ? t('No debt') : t('Held by: {holder}', { holder: holder === 'held' ? t(HOLDER_NAMES.held) : HOLDER_NAMES[holder] });
    $('board-rank').textContent = rankText(campaign.ratings);
    $('board-rank-bar').querySelector('i')!.style.width = `${100 * rankShare(campaign.ratings)}%`;
    this.showPayDown();
    // once the debt is held, what gets the Host out of the cellar, each ticked once met
    const goals = goalsOf(campaign);
    $('board-goals').hidden = !goals.length;
    $('board-goals').replaceChildren(...goals.map(({ goal, met }) => element('li', met ? 'met' : '', `${met ? '✓' : '○'} ${t(GOAL_NAMES[goal])}`)));
  }

  /** Opens one of the board's lists under the card (or none): its button lit, the others' panels folded, nothing chosen in it yet. */
  private openList(list: List | null) {
    this.list = list;
    for (const each of LISTS) {
      const tab = $(`board-tab-${each}`);
      tab.classList.toggle('selected', each === list);
      tab.setAttribute('aria-expanded', String(each === list));
      $(`board-panel-${each}`).hidden = each !== list;
    }
    this.choose(null);
  }

  /** A list's button: shown only with something in its list, with how many. */
  private tab(list: List, count: number | null) {
    const tab = $(`board-tab-${list}`);
    tab.hidden = count === 0;
    tab.querySelector('.board-count')!.textContent = count ? String(count) : '';
    if (count === 0 && this.list === list) this.list = null;
  }

  /** A row of a list (see Row): a click flies or buys it, pointing at it or reaching it with the keys shows its detail line. */
  private row(row: Row): HTMLButtonElement {
    const button = Object.assign(element('button', 'board-row'), { type: 'button', disabled: !!row.disabled });
    const stars = row.stars ? (['medal', 'gold', 'master'] as const).filter((kind) => row.stars![kind]) : [];
    const mark = element('span', 'board-row-stars');
    mark.append(...stars.map((kind) => Object.assign(element('i', row.stars![kind]!, row.stars![kind] === 'won' ? '★' : '☆'), { title: t(STAR_NAMES[kind]) })));
    // the note and the figures the detail line shows stay in the row for a screen reader
    const said = [row.note, (row.facts ?? []).map(([label, value]) => `${label} ${value}`).join(' · ')].filter(Boolean).join(' ');
    button.append(element('span', 'board-row-name', row.name), element('span', 'board-row-where', row.where ?? ''), element('span', 'board-row-figure', row.figure ?? ''), mark, element('span', 'board-note', said));
    this.details.set(button, row);
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') this.choose(button);
    });
    button.addEventListener('focus', () => {
      if (!this.touching) this.choose(button);
    });
    button.addEventListener('click', () => {
      // on a touch screen the first tap shows what the row is, the second takes it
      if (this.touching && this.chosen !== button) {
        this.choose(button);
        return;
      }
      row.act();
    });
    return button;
  }

  /** The row chosen in the open list (or none): lit, its note and figures in the list's detail line. */
  private choose(button: HTMLButtonElement | null) {
    this.chosen?.classList.remove('chosen');
    this.chosen = button;
    if (!this.list) return;
    const detail = $(`board-panel-${this.list}`).querySelector<HTMLElement>('.board-detail')!;
    const row = button && this.details.get(button);
    if (!button || !row) {
      detail.replaceChildren();
      return;
    }
    button.classList.add('chosen');
    const facts = element('dl', 'board-facts');
    facts.append(...this.facts(row.facts ?? []));
    detail.replaceChildren(element('p', 'board-detail-note', row.note), ...(row.facts?.length ? [facts] : []));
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

  /** The side jobs and side trips on offer: the place the story stands at open, every other place folded under its name. */
  private showSide() {
    const campaign = this.world.campaign;
    const next = nextMission(campaign);
    const here = next ? placeOf(next, campaign.step) : null;
    const groups = sideGroups(campaign, here);
    const what = (mission: Mission) =>
      mission.courier
        ? t('Six beacons in order against the clock.')
        : mission.ambush
          ? [t('A bandit on a client’s lane.'), t('Two bandits on a client’s lane.'), t('Three bandits on a client’s lane.')][ambushAt(mission.ambush).bandits - 1]
          : mission.mining
            ? t('Rock broken and its ore flown in against the clock.')
            : mission.bounty
              ? wantedFriends(mission)
                ? t('Wanted: {name}, and friends.', { name: wantedName(mission) })
                : t('Wanted: {name}.', { name: wantedName(mission) })
              : mission.smuggle
                ? t('Cargo past two Ministry patrols, running silent.')
                : mission.need
                  ? t('Six boreholes in the cliff beside the Gullet: fill them, get clear, and Kesh has her cave.')
                  : mission.pest
                  ? t('Rats in an old gallery: shoot its vent valves open and keep them open until the air is gone.')
                  : t('A side trip: fly it whenever you like.');
    const row = (mission: Mission, where: string) =>
      this.row({ name: t(mission.name), where, figure: mission.need ? '' : t('{coins} ☉', { coins: coinText(mission.pay) }), stars: starsOf(mission, campaign), note: what(mission), facts: this.jobFacts(mission), act: () => this.fly(mission) });
    $('board-side').replaceChildren(
      ...groups.map(({ place, missions }) => {
        // the trips that name no place stand open on top, each with its place in the row
        if (!place) return this.looseGroup(missions.map((mission) => row(mission, this.placeName(placeOf(mission)))));
        const group = Object.assign(element('details', 'board-group'), { open: place === here || groups.length === 1 });
        const summary = element('summary', '', this.placeName(place));
        summary.append(element('span', 'board-count', String(missions.length)));
        group.append(summary, ...missions.map((mission) => row(mission, '')));
        return group;
      }),
    );
    this.tab('side', groups.reduce((sum, group) => sum + group.missions.length, 0));
  }

  /** The trips that name no place, in a group of their own that never folds. */
  private looseGroup(rows: HTMLElement[]): HTMLElement {
    const group = element('div', 'board-group board-loose');
    group.append(...rows);
    return group;
  }

  /** The jobs done, to fly again for their stars, a side job's client's fee, or a pay still owed. */
  private showDone() {
    const campaign = this.world.campaign;
    const done = doneJobs(campaign);
    const again = (mission: Mission) => {
      const bonus = coinText(bonusOf(mission));
      // a side job's client pays again; any other job only its medals
      const note = campaign.owed.includes(mission.id)
        ? t('Its pay is still owed: flown again, it pays {pay} ☉ before the yard’s cut, less what is lost on it.', { pay: coinText(mission.pay) })
        : sideJobAt(mission) && !mission.need
          ? `${t('Flown again, the client pays {fee} ☉.', { fee: coinText(againPay(mission, campaign)) })} ${campaign.medals.includes(mission.id) ? t('★ Medal: flown clean.') : t('Its medal: {bonus} ☉ for a clean run, not one clone lost.', { bonus })}`
          : !hasMedal(mission)
            ? t('Flown again, it pays nothing.')
            : campaign.medals.includes(mission.id)
              ? t('Flown again, it pays nothing. ★ Medal: flown clean.')
              : t('Flown again, it pays only its medal: {bonus} ☉ for a clean run, not one clone lost.', { bonus });
      const mastery = !hasMedal(mission) ? '' : campaign.masters.includes(mission.id) ? ` ${t('★ Master: clean, untouched and in time.')}` : ` ${t('Master: {bonus} ☉ for a run clean, untouched and in time.', { bonus })}`;
      return note + mastery;
    };
    $('board-done').replaceChildren(
      ...done.map((mission) => {
        const pay = againPay(mission, campaign);
        return this.row({ name: t(mission.name), where: this.placeName(placeOf(mission)), figure: pay ? t('{coins} ☉', { coins: coinText(pay) }) : '', stars: starsOf(mission, campaign), note: again(mission), facts: this.jobFacts(mission, false), act: () => this.fly(mission) });
      }),
    );
    this.tab('done', done.length);
  }

  /** A free flight at every place the story has reached, with what it still hides; and Patience's galley once she has taken the Host aboard. */
  private showFree() {
    const campaign = this.world.campaign;
    const reached = HUNT_PLACES.filter((place) => {
      const first = firstJobAt(place);
      return !!first && campaign.done.includes(first.id);
    });
    const hidden = (place: HuntPlace) => {
      const tags = { n: this.parts.finds.tagsAt(place), total: TAGS_PER_PLACE };
      return campaign.chips.includes(place) ? t('Black boxes {n}/{total} · chip found', tags) : t('Black boxes {n}/{total} · chip not found', tags);
    };
    const visits = campaign.done.includes('rheasilvia') ? [this.row({ name: t(GALLEY_VISIT.name), where: this.placeName('rheasilvia'), note: t('Climb up and look round: the shelf keeps what the road has left, the rail a tag for every black box found.'), act: () => this.fly(GALLEY_VISIT) })] : [];
    $('board-free').replaceChildren(
      ...reached.map((place) => this.row({ name: t('Free flight: {place}', { place: this.placeName(place) }), figure: hidden(place), note: t('No clock, nothing to fail; the pause menu brings you back.'), act: () => this.fly(freeFlight(place)) })),
      ...visits,
    );
    $('board-finds').textContent = t('Black boxes {n}/{total} · data chips {chips}/{places}', { n: campaign.tags.length, total: TAG_IDS.length, chips: campaign.chips.length, places: HUNT_PLACES.length });
    this.tab('free', reached.length + visits.length);
  }

  /** Lot 7731 itself: what is fitted, Nicole's modules, the scars and standing, what dying cheap has left, where the clones are printed and Nicole's voice. */
  private showShip() {
    const campaign = this.world.campaign;
    const parts = campaign.parts.map((part) => t(PART_NAMES[part]));
    const modules = campaign.modules.map((module) => t(MODULE_NAMES[module]));
    $('board-ship').textContent = `${parts.length ? t('Fitted: {parts}.', { parts: parts.join(', ') }) : t('Nothing fitted yet: no laser, no torpedoes, a cracked drive bell, one fin.')} ${modules.length ? t('Nicole’s modules: {modules}.', { modules: modules.join(', ') }) : t('Nicole is a salvaged unit, none of her modules installed.')}`;
    this.showRecord();
    this.showDead();
    this.showPrintChoice();
    this.showVoiceChoice();
    this.tab('ship', null);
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

  /** The job board's scars and standing: what the Host learned dying, and who counts the Host as theirs (see campaign/scars, campaign/standing). */
  private showRecord() {
    const campaign = this.world.campaign;
    const scars = SCAR_KINDS.filter((kind) => scarTier(campaign.scars[kind])).map((kind) => scarText(kind, scarTier(campaign.scars[kind])));
    const standing = PEOPLES.filter((people) => standingTier(campaign.standing[people])).map((people) => t('{people}: {tier}', { people: t(PEOPLE_NAMES[people]), tier: t(STANDING_NAMES[standingTier(campaign.standing[people])]) }));
    $('board-record').hidden = !scars.length && !standing.length;
    $('board-record').textContent = [...scars, standing.length ? t('Standing: {list}.', { list: standing.join(', ') }) : ''].filter(Boolean).join(' ');
  }

  /** Rask's counter on the job board: the racks' parts on offer and the peoples' own, each with its price, what it changes and its story in its detail line (see campaign/salvage). */
  private showCounter() {
    const campaign = this.world.campaign;
    const offer = counterOf(campaign);
    const fitted = campaign.salvage.map((id) => salvageById(id)!);
    const part = (salvage: Salvage) => {
      const replaces = fitted.find((other) => other.slot === salvage.slot);
      return this.row({
        name: t(salvage.name),
        figure: t('{coins} ☉', { coins: coinText(salvage.price) }),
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
    $('board-counter-fitted').textContent = t('From the racks: {parts}.', { parts: fitted.map((salvage) => t(salvage.name)).join(', ') });
    this.tab('counter', offer.length || (fitted.length ? null : 0));
  }

  /**
   * The clone's kit on the job board (see campaign/kit): what it wears, what Rask, Pim and Kesh
   * sell for it, and the bottle's two uses, slipped to whoever holds the debt or shared with
   * Patience's crew.
   */
  private showKit() {
    const campaign = this.world.campaign;
    const { run, speaker } = this.parts;
    const offer = kitOffer(campaign);
    // every choice here changes the board: it is shown anew after it
    const choice = (row: Row) =>
      this.row({
        ...row,
        act: () => {
          row.act();
          this.show(true);
        },
      });
    const effect = (kit: Kit) => t(KIT_EFFECTS[kit], { percent: Math.round((1 - GEL_EASE) * 100) });
    const sold = offer.map((kit) =>
      choice({
        name: t(KIT_NAMES[kit]),
        where: SELLER_NAMES[KIT_SELLERS[kit]],
        figure: t('{coins} ☉', { coins: coinText(KIT_PRICES[kit]) }),
        note: `${effect(kit)}.`,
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
              act: () => {
                const holder = debtHolder(run.campaign);
                run.keep((kept) => slipBottle(kept));
                if (holder === 'rask') speaker.say(RASK.bottle);
              },
            }),
          ]
        : []),
      ...(shares(campaign) ? [choice({ name: t('Share the bottle with Patience’s crew'), note: t('{people} warm to you: +{points} standing.', { people: t(PEOPLE_NAMES.rockborn), points: BOTTLE_STANDING }), act: () => run.keep((kept) => shareBottle(kept)) })] : []),
    ];
    $('board-kit-worn').hidden = !campaign.kit.length;
    $('board-kit-worn').textContent = t('Your clone wears: {kit}.', { kit: campaign.kit.map((kit) => t(KIT_NAMES[kit])).join(', ') });
    $('board-kit').replaceChildren(...bottle, ...sold);
    this.tab('kit', sold.length + bottle.length || (campaign.kit.length ? null : 0));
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

  /** The job board's choice of where the next clones are printed (see Campaign.blackPrint). */
  private showPrintChoice() {
    // nothing to choose before the first clone is lost: the counter or the back room only means something then
    $('board-print').hidden = !clonesLost(this.world.campaign);
    $('board-print').textContent = this.world.campaign.blackPrint
      ? t('Prints: BodyPress’s back room, {price} ☉ a clone, booted ragged', { price: BLACK_PRINT_PRICE })
      : t('Prints: BodyPress’s counter, {price} ☉ a clone', { price: PRINT_PRICE });
  }

  /** The job board's choice of Nicole's voice, once her own is back (see Campaign.crackle). */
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
      offers.push(button(t('Fly your bet: {mission}', { mission: t(betOn.name) }), t('{stake} ☉ in Kesh’s book. Inside the gold time of {seconds} s she pays {coins} ☉.', { stake: coinText(bet.stake), seconds: goldOf(betOn)!, coins: coinText(bet.stake * BET_ODDS) }), () => fly(betOn)));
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
        const label = Object.assign(document.createElement('p'), { className: 'plate-label', textContent: t('A bet in Kesh’s book: inside the gold time she pays double') });
        offers.push(label, select, stakes);
      }
    }
    const rumorsLeft = campaign.rumors < RUMORS.length;
    offers.push(
      button(
        t('A rumor for a drink'),
        rumorsLeft ? t('{price} ☉. Kesh hears what the jobs under the counter are before the people trust you with them.', { price: RUMOR_PRICE }) : t('Kesh has told you all she knows.'),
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
  showTalk(who: TalkId | null) {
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
