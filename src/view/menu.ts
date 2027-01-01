import type { Broadcast } from '../game/broadcast';
import type { Earned } from '../game/hangar';
import { ROUND_MODES } from '../game/race';
import { OWN_LINES, type SchoolCourse } from '../game/school';
import { MODE_NAMES } from '../game/tournament';
import { pageHref } from '../i18n/links';
import { builtSite, chooseLocale, currentLocale, LOCALE_NAMES, LOCALES, t } from '../i18n/i18n';
import { CONFIRM_LOCK_MS, type Action, type Command, type Device, type Input } from '../input/input';
import { fillSheet, SHEET_TABS } from '../input/sheet';
import { bindVolume, type Radio } from '../music/radio';
import type { Song } from '../music/songs';
import { roomFromFragment, type Room } from '../net/room';
import { cleanName } from '../net/validate';
import { storageGet, storageSet } from '../storage';
import type { Board } from './board';
import { speakerOf } from '../music/lines';
import type { Graphics } from './graphics';
import type { HangarPlate } from './hangarplate';
import type { RoundPlate, SchoolPlate, SoloPlate } from './plates';
import { TIER_NAMES, TIERS, type Quality } from './quality';
import type { TournamentsPlate } from './tournaments';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** The label of a menu mode button: the text of its first line, without the Enter key. */
const modeName = (id: string) => $(id).querySelector<HTMLElement>('.mode-label')!;

/** The Host's callsign, as typed last. */
const CALLSIGN_KEY = 'solartournament.callsign';

/** The screens of the game: the menu, a round flown, its pause menu, the scoreboard at its end. */
export type State = 'menu' | 'playing' | 'paused' | 'results';

/** What the menu reads of the game, through getters. */
export interface MenuWorld {
  readonly state: State;
  /** Online tournament this browser takes part in, or null offline. */
  readonly online: object | null;
}

/** The parts and plates the menu works with. */
export interface MenuParts {
  readonly input: Input;
  readonly radio: Radio;
  readonly broadcast: Broadcast;
  readonly graphics: Graphics;
  readonly owned: Earned;
  readonly tournaments: TournamentsPlate;
  readonly solo: SoloPlate;
  readonly school: SchoolPlate;
  readonly hangar: HangarPlate;
  readonly board: Board;
  readonly round: RoundPlate;
}

/** What only the game does from the menu's buttons and keys. */
export interface MenuCues {
  /** The menu's online button: into the invited tournament, else the list of tournaments. */
  openOnline(): void;
  /** The solo round chosen starts. */
  launchSolo(): void;
  /** A course of the flight school starts. */
  startSchool(course: SchoolCourse): void;
  /** The page left its fullscreen: a round flown pauses. */
  leftFullscreen(): void;
  /** Back from the pause menu into the round. */
  resume(): void;
  /** The round is left from the pause menu. */
  endRound(): void;
  /** Back to the menu. */
  showMenu(): void;
  /** The failed trial's round flown again at once (see campaign/run, again). */
  retryTrial(): void;
  /** The round pauses. */
  pause(): void;
  /** What the controls sheet strikes through (see campaign/run, lacking). */
  lacking(): Set<Command>;
}

/**
 * The room of an invitation link (#t=code&n=name…). It travels in the fragment, so it never
 * reaches the web server's logs or another site's Referer header.
 */
export const invitedRoom = (): Room | null => roomFromFragment(location.hash);

/**
 * The game's menu and the page around a round: the callsign, the languages, the picture's
 * quality, the modes' buttons, which of the Games Enter leads with, a notice of what went wrong,
 * fullscreen, the radio's box (its title, its switch, its volume, its link to the radio page), the
 * controls sheet, the screens shown and hidden, and what a key does on the menu's screens and
 * plates, the pause menu and the scoreboard. Writes the page's DOM.
 */
export class Menu {
  /** When the current screen came up (performance.now, ms). */
  private screenSince = 0;
  private radioTitleTimer = 0;

  constructor(
    private readonly world: MenuWorld,
    private readonly parts: MenuParts,
    private readonly cues: MenuCues,
  ) {}

  /** The callsign, the languages, each named in itself, and the picture's quality. */
  bindSettings() {
    const callsign = $<HTMLInputElement>('callsign');
    callsign.value = storageGet(CALLSIGN_KEY) ?? '';
    callsign.placeholder = t('Host');
    // the languages, each by its code, named in itself to a screen reader and under the pointer
    $('languages').append(
      ...LOCALES.map((locale) => {
        const button = Object.assign(document.createElement('button'), { type: 'button', textContent: locale.toUpperCase(), title: LOCALE_NAMES[locale], lang: locale });
        button.setAttribute('aria-label', LOCALE_NAMES[locale]);
        button.classList.toggle('selected', locale === currentLocale());
        button.addEventListener('click', () => chooseLocale(locale));
        return button;
      }),
    );
    // the picture's quality: auto (the governor) or a tier pinned by hand
    $('quality').append(
      ...(['auto', ...TIERS] as const).map((choice) => {
        const button = Object.assign(document.createElement('button'), { type: 'button' });
        button.dataset.value = choice;
        button.addEventListener('click', () => {
          this.parts.graphics.choose(choice);
          this.showQuality();
        });
        return button;
      }),
    );
    this.showQuality();
  }

  /** The modes to choose from, for a solo round, for a room and for a new round, each a button with its name; `chosen` marked. */
  bindModes(chosen: string) {
    for (const [choice, modes] of [['solo-mode', ROUND_MODES], ['room-mode', [...ROUND_MODES, 'mixed']], ['new-round-mode', [...ROUND_MODES, 'mixed']]] as const) {
      document.querySelector(`[data-choice="${choice}"]`)!.append(
        ...modes.map((mode) => {
          const button = Object.assign(document.createElement('button'), { type: 'button', textContent: t(MODE_NAMES[mode]) });
          button.dataset.value = mode;
          button.classList.toggle('selected', mode === chosen);
          return button;
        }),
      );
    }
  }

  /** The menu's online button. */
  bindOnline() {
    $('online').addEventListener('click', () => this.cues.openOnline());
  }

  /** The pause menu's buttons and the controls sheet. */
  bindPause() {
    $('resume').addEventListener('click', () => this.cues.resume());
    $('quit').addEventListener('click', () => this.cues.endRound());
    this.buildControlsSheet();
  }

  /** The scoreboard's buttons, the radio's box, fullscreen, and the menu's lead. */
  bindRadio(share: () => void) {
    $('again').addEventListener('click', () => this.cues.showMenu());
    $('retry').addEventListener('click', () => this.cues.retryTrial());
    $('invite').addEventListener('click', share);
    $('radio').addEventListener('click', () => this.toggleRadio());
    // the radio page opens in this tab, so the game is left and only the radio page plays; a
    // click on the title while a round is flown (a shot aimed into the corner) pauses the round
    // instead, and from the pause menu the click leaves
    $('now-playing-link').addEventListener('click', (event) => {
      if (this.world.state !== 'playing' || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      this.cues.pause();
    });
    bindVolume($<HTMLInputElement>('radio-volume'));
    // the slider hands the focus back once let go, so Enter and Space go to the game again
    $('radio-volume').addEventListener('change', () => $('radio-volume').blur());
    for (const id of ['fullscreen', 'fullscreen-pause']) {
      $(id).hidden = !document.fullscreenEnabled;
      $(id).addEventListener('click', () => this.toggleFullscreen());
    }
    // the menu's is a sign in its row of settings, named to a screen reader and under the pointer; the pause menu's says it
    const fullscreenName = () => {
      const name = document.fullscreenElement ? t('Leave fullscreen') : t('Fullscreen');
      $('fullscreen-pause').textContent = name;
      $('fullscreen').title = name;
      $('fullscreen').setAttribute('aria-label', name);
    };
    fullscreenName();
    document.addEventListener('fullscreenchange', () => {
      fullscreenName();
      // Escape leaves the fullscreen without reaching the page: the round pauses as at any other Escape
      if (!document.fullscreenElement) this.cues.leftFullscreen();
    });
    this.showRadioState();

    this.nameOnline();
    // a tournament's link pasted into the open page: the menu offers what Enter does now
    window.addEventListener('hashchange', () => !$<HTMLButtonElement>('online').disabled && this.nameOnline());
  }

  /** The online button says what it does, by the page's address, and the menu's main action is marked. */
  private nameOnline() {
    modeName('online').textContent = invitedRoom() ? t('Join tournament') : t('Online tournament');
    this.markLeadMode();
  }

  /** The Host's callsign as typed, cleaned as every peer cleans it (so no callsign leaves nothing visible), shown and kept. */
  callsign(): string {
    const callsign = cleanName($<HTMLInputElement>('callsign').value) || 'Host';
    $<HTMLInputElement>('callsign').value = callsign;
    storageSet(CALLSIGN_KEY, callsign);
    return callsign;
  }

  /**
   * The main action of the menu, started by Enter: joining when invited, the story until it is
   * flown to its end, then the flight school until its basic training is complete, then the solo round.
   */
  private leadMode(): 'online' | 'campaign' | 'school' | 'start' {
    if (invitedRoom()) return 'online';
    // the story, until it is flown to its end
    if (this.parts.board.storyOpen()) return 'campaign';
    return this.parts.owned.coursesDone.has('basic') ? 'start' : 'school';
  }

  /** The menu's main action marked, with the Enter key. */
  markLeadMode() {
    const lead = this.leadMode();
    for (const id of ['campaign', 'school', 'start', 'online'] as const) {
      $(id).classList.toggle('primary', id === lead);
      $(id).querySelector('kbd')?.remove();
    }
    $(lead).querySelector('.mode-name')!.append(Object.assign(document.createElement('kbd'), { textContent: 'Enter' }));
  }

  /** The online button while a tournament's connection is set up (`on`), and after: what it does now. */
  connecting(on: boolean) {
    $<HTMLButtonElement>('online').disabled = on;
    if (on) {
      modeName('online').textContent = t('Connecting…');
      this.notice('');
      return;
    }
    this.nameOnline();
  }

  /** The tournament is left: the online button names the list again. */
  leftOnline() {
    modeName('online').textContent = t('Online tournament');
  }

  /**
   * Fullscreen: the browser's bars cost a phone much of its screen. On touch devices a round
   * goes fullscreen by itself, in landscape where the browser allows it to hold it; the menu
   * and the pause menu have a button for everyone. Browsers without fullscreen for pages
   * (the iPhone's) get it by adding the game to the home screen (manifest.webmanifest).
   */
  enterFullscreen() {
    const root = document.documentElement;
    if (document.fullscreenElement || !root.requestFullscreen) return;
    root
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => {
        // not allowed here, or no orientation lock: the game plays on as it is
      });
  }

  private toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else this.enterFullscreen();
  }

  /** A line in the menu for what went wrong; empty hides it. */
  notice(text: string) {
    $('menu-notice').textContent = text;
    $('menu-notice').hidden = !text;
  }

  /** The Host's best score under the menu, if there is one. */
  showBest(best: number) {
    $('best-score').textContent = best ? t('Personal best: {points} pts', { points: best }) : '';
  }

  /** The quality's buttons: the choice lit, and on auto the tier the governor is on marked faintly. */
  showQuality() {
    const graphics = this.parts.graphics;
    const choice: Quality['choice'] = graphics.quality.choice;
    for (const button of $('quality').querySelectorAll<HTMLButtonElement>('button')) {
      const value = button.dataset.value as Quality['choice'];
      button.classList.toggle('selected', value === choice);
      button.classList.toggle('governed', choice === 'auto' && value === graphics.tier);
      button.textContent = value === 'auto' ? t('Auto') : t(TIER_NAMES[value]);
    }
  }

  private toggleRadio() {
    this.parts.radio.toggle();
    this.showRadioState();
  }

  private showRadioState() {
    const radio = this.parts.radio;
    $('radio').classList.toggle('off', !radio.enabled);
    $('now-playing').classList.toggle('off', !radio.enabled);
    if (!radio.enabled) $('radio-title').textContent = t('Radio off');
    else if (radio.song) $('radio-title').textContent = radio.song.title;
  }

  /** Now playing: the title (the track's seed) stays in view; a new one lights up for a few seconds. */
  announceSong(song: Song) {
    $('radio-title').textContent = song.title;
    $('radio-style').textContent = `${song.flavor} · ${song.bpm} bpm`;
    $<HTMLAnchorElement>('now-playing-link').href = `${pageHref('radio', currentLocale(), builtSite())}?title=${encodeURIComponent(song.title)}`;
    const box = $('now-playing');
    box.classList.add('fresh');
    clearTimeout(this.radioTitleTimer);
    this.radioTitleTimer = window.setTimeout(() => box.classList.remove('fresh'), 6000);
  }

  /** The controls sheet's tabs (one per device), its close button and the pause menu's way to it. */
  private buildControlsSheet() {
    const tabs = $('quicksheet-tabs');
    for (const [device, name] of SHEET_TABS) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.dataset.device = device;
      tab.textContent = t(name);
      tab.addEventListener('click', () => this.showControlsSheet(true, device));
      tabs.append(tab);
    }
    $('quicksheet-close').addEventListener('click', () => this.showControlsSheet(false));
    $('pause-controls').addEventListener('click', () => this.showControlsSheet(true));
  }

  /** An open controls sheet names its keys anew, at the tab it shows (the keyboard's layout became known or changed). */
  relabelSheet() {
    const sheet = $('quicksheet');
    if (!sheet.hidden) this.showControlsSheet(true, sheet.dataset.device as Device);
  }

  /** The overlay naming a hangar edited by hand (see game/hangar, Earned), shown or gone. */
  tampered(cheated: boolean) {
    $('tampered').hidden = !cheated;
  }

  /** The radio's box silent (the flight school has no radio); the share button stays in its corner. */
  silent(on: boolean) {
    $('now-playing').classList.toggle('silent', on);
  }

  /** The pause menu's handbook link opens at `section` (the handbook's sections are named after the modes). */
  handbookAt(section: string) {
    ($('pause-handbook') as HTMLAnchorElement).hash = section;
  }

  /** The pause menu's transcript: the lines of the flight school or the job flown so far, each with who said it (see FlightSchool.heard); hidden without any. */
  transcript(lines: readonly string[]) {
    $('pause-transcript').hidden = !lines.length;
    $('pause-lines').replaceChildren(
      ...lines.map((line) => {
        const who = speakerOf(line);
        return Object.assign(document.createElement('li'), { textContent: who ? t('{who}: {line}', { who: t(who), line: t(line) }) : OWN_LINES.has(line) ? t('You: “{line}”', { line: t(line) }) : t(line) });
      }),
    );
  }

  /** Enter resumes, so the keyboard's focus starts on the pause menu's resume button. */
  focusResume() {
    $('resume').focus();
  }

  /** The scoreboard's line on what comes next (a trial's verdict) and its buttons: back to the hangar, and with `retry` (a trial failed) its round once more, which Enter then does. */
  results(next: string, retry: boolean) {
    $('results-next').textContent = next;
    this.offerRetry(retry);
    $('again').innerHTML = `${t('Back to hangar')} <kbd>${retry ? 'Esc' : 'Enter'}</kbd>`;
  }

  /** The scoreboard's button for a failed trial's round, the one Enter leads with while it is shown. */
  private offerRetry(retry: boolean) {
    $('retry').hidden = !retry;
    $('again').classList.toggle('primary', !retry);
  }

  /** Whether the scoreboard is on screen. */
  get resultsShown(): boolean {
    return $('results').hidden !== true;
  }

  /** The scoreboard taken off the screen (a new round of the tournament). */
  hideResults() {
    $('results').hidden = true;
  }

  /** Shows the controls sheet at a device's tab (the one the Host steered with last), or hides it. */
  showControlsSheet(open: boolean, device: Device = this.parts.input.device) {
    const sheet = $('quicksheet');
    sheet.hidden = !open;
    if (!open) return;
    const tabs = $('quicksheet-tabs').children as HTMLCollectionOf<HTMLElement>;
    for (let i = 0; i < tabs.length; i++) {
      const tab = tabs[i];
      // in the language chosen now
      tab.textContent = t(SHEET_TABS[i][1]);
      const selected = tab.dataset.device === device;
      tab.classList.toggle('selected', selected);
      tab.setAttribute('aria-selected', String(selected));
    }
    fillSheet($('quicksheet-list'), device, this.cues.lacking());
    sheet.dataset.device = device;
  }

  /** The page's screens for `state` (the menu, the pause menu, the scoreboard), coming from `previous`; the plates over the pause menu closed. */
  screen(state: State, previous: State) {
    if (state !== previous) this.screenSince = performance.now();
    $('menu').hidden = state !== 'menu';
    $('crest').hidden = state !== 'menu';
    $('pause').hidden = state !== 'paused';
    this.parts.round.close();
    $('results').hidden = state !== 'results';
    // an online round's scoreboard lies over the running game and has no trial to fly again
    if (state !== 'results') this.offerRetry(false);
    // a phone held upright is asked to turn sideways while a round is flown (see #turn-phone)
    document.body.classList.toggle('playing', state === 'playing');
    $('invite').hidden = !this.world.online;
  }

  /**
   * What a key or button does besides flying: the radio and the controls sheet on any screen, and
   * on the menu's screens and plates, the pause menu and the scoreboard what each asks; true when
   * it was handled here, false for a round flown (see Game.onAction).
   */
  act(action: Action): boolean {
    const { input, broadcast, tournaments, solo, hangar, board, school, round } = this.parts;
    const cues = this.cues;
    const state = this.world.state;
    if (action === 'radio' || action === 'songBack' || action === 'songNext') {
      // the gamepad's d-pad flies the ship (hook, decoy, self-destruct) and works the radio only off the flight
      if (input.device === 'gamepad' && state === 'playing') return true;
      if (action === 'radio') this.toggleRadio();
      else broadcast.djKey(action === 'songNext' ? 1 : -1);
      return true;
    }
    // F1 lays the controls over any screen, the running game included
    if (action === 'help') {
      this.showControlsSheet($('quicksheet').hidden !== false);
      return true;
    }
    // a confirm right after a screen change is a key or button still held from before (the
    // fire button A, Enter for the last screen), not a choice on the new screen
    if (action === 'confirm' && performance.now() - this.screenSince < CONFIRM_LOCK_MS) return true;
    switch (state) {
      case 'menu':
        // on the list of tournaments Enter starts one and Escape goes back
        if (tournaments.browsing) {
          if (action === 'confirm') tournaments.create();
          if (action === 'back' || action === 'pause') tournaments.show(false);
          break;
        }
        // on the solo round's choices Enter launches it and Escape goes back
        if (solo.open) {
          if (action === 'confirm') cues.launchSolo();
          if (action === 'back' || action === 'pause') solo.show(false);
          break;
        }
        if (hangar.open) {
          if (action === 'back' || action === 'pause') hangar.show(false);
          break;
        }
        // on the campaign's star map Enter takes the next job (or the row reached with the keys), Escape folds an open list first
        if (board.open) {
          if (action === 'confirm') board.confirm();
          if (action === 'back' || action === 'pause') board.back();
          break;
        }
        // on the flight school's plate Enter starts the next course
        if (school.open) {
          if (action === 'confirm') cues.startSchool(school.next());
          if (action === 'back' || action === 'pause') school.show(false);
          break;
        }
        if (action === 'confirm') {
          const lead = this.leadMode();
          if (lead === 'online') cues.openOnline();
          else if (lead === 'campaign') board.openCampaign();
          else if (lead === 'school') school.show(true);
          else solo.show(true);
        }
        break;
      case 'playing':
        return false;
      case 'paused':
        // on the plate of a new round Enter starts it and Escape goes back
        if (round.choosingRound) {
          if (action === 'confirm') round.start();
          if (action === 'back' || action === 'pause') round.show(false);
          break;
        }
        // on the DJ's plate Escape goes back (Enter in its title words plays them, see RoundPlate.bind)
        if (round.choosingSong) {
          if (action === 'back' || action === 'pause') round.showDj(false);
          break;
        }
        if (action === 'confirm' || action === 'pause' || action === 'back') cues.resume();
        if (action === 'quit') cues.endRound();
        break;
      case 'results':
        if (action === 'confirm' && !$('retry').hidden) cues.retryTrial();
        else if (action === 'confirm' || action === 'back' || action === 'pause') cues.showMenu();
        break;
    }
    return true;
  }
}
