import { AGAIN_SHARE, BLACK_PRINT_PRICE, bars, clonesLost, GOAL_NAMES, goalsOf, startsAtOnce, buyRumor, buySalvage, type Campaign, counterOf, goldOf, hasMedal, hullOf, keepsStep, MEDAL_SHARE, MISSIONS, type Mission, MODULE_NAMES, nextMission, PART_NAMES, placeBet, PRINT_PRICE, rankOf, ratingsOf, sideJobAt, sideTrips } from '../campaign/campaign';
import type { Finds } from '../campaign/drillhost';
import { HUNT_PLACES, TAG_IDS, TAGS_PER_PLACE, type HuntPlace } from '../campaign/finds';
import { BET_ODDS, BET_STAKES, PIT_PURSE, RUMOR_PRICE, RUMORS } from '../campaign/gullet';
import { ambushAt, firstJobAt, freeFlight, GALLEY_VISIT, wantedFriends, wantedName } from '../campaign/missions';
import type { CampaignRun } from '../campaign/run';
import { salvageById, type Salvage } from '../campaign/salvage';
import { SCAR_KINDS, scarTier } from '../campaign/scars';
import { PEOPLE_NAMES, PEOPLES, STANDING_NAMES, standingTier } from '../campaign/standing';
import { coinText, rankText, salvageText, scarText } from '../campaign/texts';
import { t } from '../i18n/i18n';
import type { Input } from '../input/input';
import { CAST_COLORS, CAST_NAMES, KESH, PIM, RASK, type Cast } from '../music/lines';
import { BOTTLE_BRIBE, BOTTLE_STANDING, bribes, buyKit, GEL_EASE, KIT_EFFECTS, KIT_NAMES, KIT_PRICES, KIT_SELLERS, kitOffer, shareBottle, shares, slipBottle, type Kit } from '../campaign/kit';
import { CARD_NAMES, CARDS, COUCH_TURN, emptyCouch, LOYALTY_FREE } from '../campaign/prints';
import type { Speaker } from '../sound/speaker';
import { arenaById } from '../world/arenas';
import type { HangarPlate } from './hangarplate';
import { MoneyReadout, type MoneySounds } from './money';
import { debtHolder, HOLDER_NAMES, payDown, PAYDOWN_PER_RATING, PAYDOWN_STEPS, paysDown } from '../campaign/debt';
import { Hologram } from './hologram';
import { loadBust, PORTRAIT_SWING, portraitModel } from './products';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** A button of the board's kind: its label, a note under it, what a click does. */
function modeButton(label: string, note: string, act: () => void, disabled = false): HTMLButtonElement {
  const element = Object.assign(document.createElement('button'), { type: 'button', className: 'mode', disabled });
  element.innerHTML = `<span class="mode-name"><span class="mode-label"></span></span><span class="mode-note"></span>`;
  element.querySelector('.mode-label')!.textContent = label;
  element.querySelector('.mode-note')!.textContent = note;
  element.addEventListener('click', act);
  return element;
}

/** Who sells the clone's kit, as the board names them (names stay). */
const SELLER_NAMES = { rask: 'Rask', pim: 'Pim', kesh: 'Kesh' } as const;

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
}

/**
 * The campaign's plates in the page: the menu's button saying where the story stands, the job
 * board (the place, the wallet, the debt and the rank, the next job, the bars, side trips and
 * side jobs, the free flights and the finds, the jobs done to fly again, the hull and Nicole, the
 * scars and standing, Rask's counter, where clones are printed, Nicole's voice), the Gullet's
 * plate over its scene in person, and a caller's hologram in the comm panel. What the campaign
 * is and pays is campaign/'s, tested; this writes the page's DOM.
 */
export class Board {
  /** The job board is open. */
  open = false;
  /** The Gullet's plate is shown over the scene in person, and the Host left by it since it was shown. */
  gulletOpen = false;
  gulletLeft = false;
  /** Who calls the ship as a hologram right now (see showCaller). */
  caller: Cast | null = null;

  /** The board's wallet and debt, counted as they change (see view/money). */
  private readonly money: MoneyReadout;

  constructor(
    private readonly world: BoardWorld,
    private readonly parts: BoardParts,
  ) {
    this.money = new MoneyReadout($('board-money'), parts.sounds);
  }

  /** The menu's way to the board, the board's buttons and the Gullet's way out. */
  bind() {
    // the campaign is in the making: playable on the address with ?campaign while it is built
    if (new URLSearchParams(location.search).has('campaign')) $<HTMLButtonElement>('campaign').disabled = false;
    // the story's first link starts at once: the board, its debt and its rank mean nothing before Rask has named them in Cold Boot
    $('campaign').addEventListener('click', () => this.openCampaign());
    $('board-back').addEventListener('click', () => this.show(false));
    $('gullet-leave').addEventListener('click', () => this.leaveGullet());
    // Nicole's voice clean or through the old board's crackle, once her own is back (see Campaign.crackle)
    $('board-voice').addEventListener('click', () => {
      this.parts.run.keep((campaign) => (campaign.crackle = !campaign.crackle));
      this.showVoiceChoice();
    });
    // PrintMe's counter or its back room for the next clones (see campaign/campaign, PRINT_PRICE)
    $('board-print').addEventListener('click', () => {
      this.parts.run.keep((campaign) => (campaign.blackPrint = !campaign.blackPrint));
      this.showPrintChoice();
    });
  }

  /** Lot 7731 taken from the menu: Cold Boot at once while nothing of the story is done (see startsAtOnce), else the job board. */
  openCampaign() {
    if (startsAtOnce(this.world.campaign)) this.parts.run.startMission();
    else this.show(true);
  }

  /** The campaign's button says where the story stands: the next mission and the wallet, or that all that is built is flown. */
  showCampaign() {
    const campaign = this.world.campaign;
    const button = $<HTMLButtonElement>('campaign');
    if (button.disabled) return;
    const next = nextMission(campaign);
    const note = button.querySelector<HTMLElement>('.mode-note')!;
    const where = next && { mission: t(next.name), coins: coinText(campaign.coins), bond: coinText(campaign.bond), rank: t(rankOf(campaign.ratings)) };
    note.textContent = where
      ? campaign.held
        ? t('Next: {mission} · {coins} ☉ · debt held · {rank}', where)
        : t('Next: {mission} · {coins} ☉ · you owe {bond} ☉ · {rank}', where)
      : t('All that is built is flown. More of the story is in the making.');
  }

  /**
   * The campaign's job board, where the story stands between its jobs: the place, the wallet,
   * the debt and the rank, the next job (Enter takes it), the jobs done to fly again for nothing,
   * and what the hull and Nicole have come to.
   */
  show(open: boolean) {
    const { run, hangar } = this.parts;
    this.open = open;
    $('menu').hidden = open || this.world.state !== 'menu';
    $('board').hidden = !open;
    // Pim's pad: Lot 7731 stands on it as far as it is fitted while the board is open, the ship of the Games again after
    if (!open) {
      hangar.render();
      return;
    }
    const campaign = this.world.campaign;
    hangar.showcase?.show('magpie', hullOf(campaign), false);
    const next = nextMission(campaign);
    // where the next job goes on: the drill reached in it, as the Host comes back to it
    const place = arenaById(next?.drills[Math.min(campaign.step, next.drills.length - 1)].arena ?? next?.drills[0].arena ?? [...MISSIONS].reverse().find(keepsStep)?.drills[0].arena ?? '');
    $('board-place').textContent = place ? t(place.name) : '';
    const wallet = { coins: coinText(campaign.coins), bond: coinText(campaign.bond), rank: rankText(campaign.ratings) };
    $('board-wallet').textContent =
      campaign.bond <= 0
        ? t('{coins} ☉ in the wallet · no debt · {rank}', wallet)
        : campaign.held
          ? t('{coins} ☉ in the wallet · your debt of {bond} ☉ is held, nobody takes a cut · {rank}', wallet)
          : t('{coins} ☉ in the wallet · you owe {bond} ☉ · {rank}', wallet);
    const holder = debtHolder(campaign);
    $('board-holder').textContent = holder === 'free' ? '' : t('Held by: {holder}', { holder: holder === 'held' ? t(HOLDER_NAMES.held) : HOLDER_NAMES[holder] });
    this.showPayDown();
    // once the debt is held, what gets the Host out of the cellar, each ticked once met
    const goals = goalsOf(campaign);
    $('board-goals').hidden = !goals.length;
    $('board-goals').replaceChildren(...goals.map(({ goal, met }) => Object.assign(document.createElement('li'), { className: met ? 'met' : '', textContent: `${met ? '✓' : '○'} ${t(GOAL_NAMES[goal])}` })));
    const job = (mission: Mission, note: string) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'mode' });
      button.innerHTML = `<span class="mode-name"><span class="mode-label"></span></span><span class="mode-note"></span>`;
      button.querySelector('.mode-label')!.textContent = t(mission.name);
      button.querySelector('.mode-note')!.textContent = note;
      button.addEventListener('click', () => run.startMission(mission));
      return button;
    };
    const goldNote = (mission: Mission) => {
      const time = goldOf(mission);
      return time === null ? '' : ` ${t('Gold time: {seconds} s, for {bonus} ☉.', { seconds: time, bonus: coinText(Math.round(mission.pay * MEDAL_SHARE)) })}`;
    };
    const pays = (mission: Mission) => (mission.pay ? t('Pays {pay} ☉ before the yard’s cut, {ratings} ratings.', { pay: coinText(mission.pay), ratings: ratingsOf(mission, campaign) }) + goldNote(mission) : t('Pays nothing.'));
    // a story job says what it is about first; one that pays nothing says only that
    const offer = (mission: Mission) => (mission.goal ? (mission.pay ? `${t(mission.goal)} ${pays(mission)}` : t(mission.goal)) : pays(mission));
    $('board-next').replaceChildren(next ? job(next, campaign.step ? `${offer(next)} ${t('Taken up where you left it.')}` : offer(next)) : Object.assign(document.createElement('p'), { className: 'plate-note', textContent: t('All that is built is flown. More of the story is in the making.') }));
    // the bars the Host can go to in person, whenever and however often it likes (see Mission.bar)
    const inPerson = bars(campaign);
    $('board-bar-label').hidden = !inPerson.length;
    $('board-bar').replaceChildren(...inPerson.map((mission) => job(mission, t(mission.bar!))));
    const trips = sideTrips(campaign);
    $('board-side-label').hidden = !trips.length;
    // a side job names its place, for every place has its own
    const placeOf = (mission: Mission) => t(arenaById(sideJobAt(mission)!)!.name);
    const tripNote = (mission: Mission) =>
      mission.courier
        ? `${t('Six beacons in order against the clock.')} ${pays(mission)}`
        : mission.ambush
          ? `${[t('A bandit on a client’s lane.'), t('Two bandits on a client’s lane.'), t('Three bandits on a client’s lane.')][ambushAt(mission.ambush).bandits - 1]} ${pays(mission)}`
          : mission.mining
            ? `${t('Rock broken and its ore flown in against the clock.')} ${pays(mission)}`
            : mission.bounty
              ? `${wantedFriends(mission) ? t('Wanted: {name}, and friends.', { name: wantedName(mission) }) : t('Wanted: {name}.', { name: wantedName(mission) })} ${pays(mission)}`
              : mission.smuggle
                ? `${t('Cargo past two Ministry patrols, running silent.')} ${pays(mission)}`
                : mission.pest
                  ? `${t('Rats in an old gallery: shoot its vent valves open and keep them open until the air is gone.')} ${pays(mission)}`
                  : `${pays(mission)} ${t('A side trip: fly it whenever you like.')}`;
    // the side trips first, then the side jobs place by place, each place under its name
    const places = [...new Set(trips.map((mission) => sideJobAt(mission)).filter((place) => place !== null))];
    $('board-side').replaceChildren(
      ...trips.filter((mission) => !sideJobAt(mission)).map((mission) => job(mission, tripNote(mission))),
      ...places.map((place) => {
        const group = Object.assign(document.createElement('div'), { className: 'board-group' });
        group.append(Object.assign(document.createElement('p'), { className: 'plate-label', textContent: t('At {place}:', { place: t(arenaById(place)!.name) }) }), ...trips.filter((mission) => sideJobAt(mission) === place).map((mission) => job(mission, tripNote(mission))));
        return group;
      }),
    );
    // a free flight at every place the story has reached, with what it still hides; and Patience's galley once she has taken the Host aboard
    const reached = HUNT_PLACES.filter((place) => {
      const first = firstJobAt(place);
      return !!first && campaign.done.includes(first.id);
    });
    const hidden = (place: HuntPlace) => {
      const tags = { n: this.parts.finds.tagsAt(place), total: TAGS_PER_PLACE };
      return campaign.chips.includes(place) ? t('Black boxes {n}/{total} · chip found', tags) : t('Black boxes {n}/{total} · chip not found', tags);
    };
    const visits = campaign.done.includes('rheasilvia') ? [job(GALLEY_VISIT, t('Climb up and look round: the shelf keeps what the road has left, the rail a tag for every black box found.'))] : [];
    $('board-free-label').hidden = !reached.length;
    $('board-free').replaceChildren(
      ...reached.map((place) => {
        const button = job(freeFlight(place), `${hidden(place)}. ${t('No clock, nothing to fail; the pause menu brings you back.')}`);
        button.querySelector('.mode-label')!.textContent = t('Free flight: {place}', { place: t(arenaById(place)!.name) });
        return button;
      }),
      ...visits,
    );
    $('board-finds').hidden = !reached.length;
    $('board-finds').textContent = t('Black boxes {n}/{total} · data chips {chips}/{places}', { n: campaign.tags.length, total: TAG_IDS.length, chips: campaign.chips.length, places: HUNT_PLACES.length });
    const done = MISSIONS.filter((mission) => campaign.done.includes(mission.id));
    $('board-done-label').hidden = !done.length;
    const again = (mission: Mission) => {
      const bonus = coinText(Math.round(mission.pay * MEDAL_SHARE));
      // a side job's client pays again; any other job only its medals
      const note = campaign.owed.includes(mission.id)
        ? t('Its pay is still owed: flown again, it pays {pay} ☉ before the yard’s cut, less what is lost on it.', { pay: coinText(mission.pay) })
        : sideJobAt(mission)
        ? `${t('Flown again, the client pays {fee} ☉.', { fee: coinText(Math.round(mission.pay * AGAIN_SHARE)) })} ${campaign.medals.includes(mission.id) ? t('★ Medal: flown clean.') : t('Its medal: {bonus} ☉ for a clean run, not one clone lost.', { bonus })}`
        : !hasMedal(mission)
          ? t('Flown again, it pays nothing.')
          : campaign.medals.includes(mission.id)
            ? t('Flown again, it pays nothing. ★ Medal: flown clean.')
            : t('Flown again, it pays only its medal: {bonus} ☉ for a clean run, not one clone lost.', { bonus });
      const mastery = !hasMedal(mission) ? '' : campaign.masters.includes(mission.id) ? ` ${t('★ Master: clean, untouched and in time.')}` : ` ${t('Master: {bonus} ☉ for a run clean, untouched and in time.', { bonus })}`;
      const time = goldOf(mission);
      if (time === null) return note + mastery;
      return (campaign.golds.includes(mission.id) ? `${note} ${t('★ Gold time: {seconds} s, flown.', { seconds: time })}` : `${note}${goldNote(mission)}`) + mastery;
    };
    $('board-done').replaceChildren(...done.map((mission) => job(mission, sideJobAt(mission) ? `${t('At {place}.', { place: placeOf(mission) })} ${again(mission)}` : again(mission))));
    const parts = campaign.parts.map((part) => t(PART_NAMES[part]));
    const modules = campaign.modules.map((module) => t(MODULE_NAMES[module]));
    $('board-ship').textContent = `${parts.length ? t('Fitted: {parts}.', { parts: parts.join(', ') }) : t('Nothing fitted yet: no laser, no torpedoes, a cracked drive bell, one fin.')} ${modules.length ? t('Nicole’s modules: {modules}.', { modules: modules.join(', ') }) : t('Nicole is a salvaged unit, none of her modules installed.')}`;
    this.showRecord();
    this.showCounter();
    this.showKit();
    this.showDead();
    this.showPrintChoice();
    this.showVoiceChoice();
    (next ? $('board-next').querySelector('button')! : $('board-back')).focus();
  }

  /** One frame of `dt` seconds: the board's wallet and debt counted to what they are now (see view/money). */
  step(dt: number) {
    if (this.open) this.money.step(this.world.campaign, dt);
    else this.money.hide();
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
      Object.assign(document.createElement('span'), { className: 'plate-label', textContent: t('Pay down: a rating for every {coins} ☉', { coins: PAYDOWN_PER_RATING }) }),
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

  /** Rask's counter on the job board: the racks' parts on offer and the peoples' own, each with what it changes and its price (see campaign/salvage). */
  private showCounter() {
    const campaign = this.world.campaign;
    const offer = counterOf(campaign);
    $('board-counter-label').hidden = !offer.length && !campaign.salvage.length;
    const fitted = campaign.salvage.map((id) => salvageById(id)!);
    const part = (salvage: Salvage) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'mode' });
      button.innerHTML = `<span class="mode-name"><span class="mode-label"></span></span><span class="mode-note"></span>`;
      button.querySelector('.mode-label')!.textContent = t(salvage.name);
      const replaces = fitted.find((other) => other.slot === salvage.slot);
      button.querySelector('.mode-note')!.textContent = [t(salvage.story), salvageText(salvage), t('{price} ☉ from the wallet.', { price: coinText(salvage.price) }), replaces ? t('Replaces {part}.', { part: t(replaces.name) }) : ''].filter(Boolean).join(' ');
      button.disabled = campaign.coins < salvage.price;
      button.addEventListener('click', () => {
        let bought = false;
        this.parts.run.keep((kept) => (bought = buySalvage(kept, salvage.id)));
        if (bought) this.show(true);
      });
      return button;
    };
    const holding = fitted.length ? Object.assign(document.createElement('p'), { className: 'plate-note', textContent: t('From the racks: {parts}.', { parts: fitted.map((salvage) => t(salvage.name)).join(', ') }) }) : null;
    $('board-counter').replaceChildren(...offer.map(part), ...(holding ? [holding] : []));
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
    const button = (label: string, note: string, disabled: boolean, act: () => void) =>
      modeButton(
        label,
        note,
        () => {
          act();
          this.show(true);
        },
        disabled,
      );
    const effect = (kit: Kit) => t(KIT_EFFECTS[kit], { percent: Math.round((1 - GEL_EASE) * 100) });
    const sold = offer.map((kit) =>
      button(t(KIT_NAMES[kit]), `${effect(kit)}. ${t('{price} ☉ from the wallet, from {seller}.', { price: coinText(KIT_PRICES[kit]), seller: SELLER_NAMES[KIT_SELLERS[kit]] })} ${t('Dies with the clone; its body can be stripped.')}`, campaign.coins < KIT_PRICES[kit], () => {
        let bought = false;
        run.keep((kept) => (bought = buyKit(kept, kit)));
        if (!bought) return;
        // the hull flies with what the clone wears (a pressure suit's gel)
        run.refit();
        if (kit === 'suit') speaker.say(PIM.suit);
        if (kit === 'bottle') speaker.say(KESH.bottle);
      }),
    );
    const bottle = [
      ...(bribes(campaign) ? [button(t('Slip the bottle to {holder}', { holder: HOLDER_NAMES[debtHolder(campaign)] }), t('{coins} ☉ off the debt. Nobody tells the Ministry.', { coins: coinText(Math.min(BOTTLE_BRIBE, campaign.bond)) }), false, () => {
        run.keep((kept) => slipBottle(kept));
        speaker.say(RASK.bottle);
      })] : []),
      ...(shares(campaign) ? [button(t('Share the bottle with Patience’s crew'), t('{people} warm to you: +{points} standing.', { people: t(PEOPLE_NAMES.rockborn), points: BOTTLE_STANDING }), false, () => run.keep((kept) => shareBottle(kept)))] : []),
    ];
    const worn = campaign.kit.length ? Object.assign(document.createElement('p'), { className: 'plate-note', textContent: t('Your clone wears: {kit}.', { kit: campaign.kit.map((kit) => t(KIT_NAMES[kit])).join(', ') }) }) : null;
    $('board-kit-label').hidden = !sold.length && !bottle.length && !worn;
    $('board-kit').replaceChildren(...(worn ? [worn] : []), ...bottle, ...sold);
  }

  /**
   * What dying cheap has left (see campaign/prints): PrintMe's loyalty card, the logbook of last
   * words, the death album, and the neighbours in Rask's cellar, a couch of which stands empty now
   * and then (Rask remarks on it once).
   */
  private showDead() {
    const campaign = this.world.campaign;
    const lines: string[] = [];
    if (campaign.stamps) lines.push(t('PrintMe card: {stamps} stamps, the next free print in {left}.', { stamps: campaign.stamps, left: LOYALTY_FREE - (campaign.stamps % LOYALTY_FREE) }));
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
      ? t('Prints: PrintMe’s back room, {price} ☉ a clone, booted ragged', { price: BLACK_PRINT_PRICE })
      : t('Prints: PrintMe’s counter, {price} ☉ a clone', { price: PRINT_PRICE });
  }

  /** The job board's choice of Nicole's voice, once her own is back (see Campaign.crackle). */
  private showVoiceChoice() {
    const campaign = this.world.campaign;
    const button = $('board-voice');
    button.hidden = !campaign.modules.includes('voice');
    button.textContent = campaign.crackle ? t('Nicole’s voice: through the old board’s crackle') : t('Nicole’s voice: her own, clean');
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
      run.startMission(mission);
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
          speaker.say(KESH.pit, 'lesson');
          fly(pit);
        },
      ),
    );
    $('gullet-offers').replaceChildren(...offers);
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
