import { skillScales } from '../campaign/texts';
import type { Broadcast } from '../game/broadcast';
import type { Earned } from '../game/hangar';
import { modeOfRound, type RoomMode, type RoundMode } from '../game/race';
import { COURSE_NAMES, FlightSchool, keepSchoolSteps, SCHOOL_COURSES, schoolSteps, type SchoolCourse } from '../game/school';
import { keepSolo, loadSolo } from '../game/solo';
import { CLONES } from '../game/survival';
import { msg, t } from '../i18n/i18n';
import { isEnter } from '../input/input';
import { DJ_TITLE_MAX, djSong } from '../music/dj';
import { TOURNAMENT_SIZE } from '../net/session';
import type { Room } from '../net/room';
import { BOT_NAMES, skillsOf } from '../ship/bots';
import { botTint } from '../ship/tints';
import { arenasFor, DEFAULT_ARENA, RACE_WORLDS, TOURNAMENT_ARENAS, type ArenaId, type ArenaProfile } from '../world/arenas';
import { swatch } from './marks';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** What each course of the flight school teaches, on its button. */
const SCHOOL_NOTES: Record<SchoolCourse, string> = {
  basic: msg('Turn, aim, burn and brake. Start here.'),
  racer: msg('Rings, coils and the perfect start.'),
  gladiator: msg('The laser, free drift and the dogfight.'),
  arsenal: msg('Torpedoes, overdrive, probes, the hook on a ship and the nova core.'),
  tactician: msg('Win the dogfight: dodge, turn, fire in bursts, take cover.'),
};

/** What each mode of a solo round is, under the solo plate's modes. */
const SOLO_NOTES: Record<RoundMode, string> = {
  race: msg('Three laps through eight gates. Killing your opponents is explicitly allowed.'),
  deathmatch: msg('For the hard pilots: five minutes, every clone for itself.'),
  survival: msg('{clones} clones each. A solar flare sweeps in from the sun and drives everyone to the far side. The last clone standing wins.'),
  flag: msg('Orange against Blue, bots on both sides. Steal their sponsor core, bring it home, keep yours.'),
  fleet: msg('The President wants blood and sends a battleship into the ring. Because he can. Everyone against it: sink it before the time runs out.'),
};

/** What a race over a race world is, whose track is flown once. */
const TRACK_NOTE = msg('One run from the start to the finish, through every gate. Killing your opponents is explicitly allowed.');

/** An arena on the solo menu and the game master's plate: its name and what it is like; a race world stands first and carries its mark (see RACE_WORLDS). */
function arenaButton(arena: ArenaProfile): HTMLButtonElement {
  const raced = RACE_WORLDS.includes(arena);
  const mark = raced ? `<span class="race-world">${t('Race world')}</span>` : '';
  const button = Object.assign(document.createElement('button'), { type: 'button', innerHTML: `${mark}${t(arena.name)}<small>${t(arena.tagline)}</small>` });
  button.classList.toggle('raced', raced);
  return button;
}

/** What a plate reads of the page: the menu's plate steps back for it only in the menu. */
export interface PlateWorld {
  readonly state: string;
}

/**
 * The plate of a solo round's choices: mode, arena (or chance) and rivals, kept in this browser
 * (see game/solo); Enter or its button launches the round (`launch`).
 */
export class SoloPlate {
  /** The plate is open. */
  open = false;
  /** The solo round chosen. */
  solo = loadSolo();

  constructor(
    private readonly world: PlateWorld,
    private readonly launch: () => void,
  ) {}

  /** The menu's button to the plate, and the plate's choices. */
  bind() {
    $('start').addEventListener('click', () => this.show(true));
    const choose = (element: HTMLButtonElement, apply: () => void) =>
      element.addEventListener('click', () => {
        apply();
        keepSolo(this.solo);
        this.render();
      });
    const button = (html: string, apply: () => void) => {
      const element = Object.assign(document.createElement('button'), { type: 'button', innerHTML: html });
      choose(element, apply);
      return element;
    };
    for (const mode of document.querySelectorAll<HTMLButtonElement>('[data-choice="solo-mode"] button[data-value]')) choose(mode, () => (this.solo.mode = mode.dataset.value as RoundMode));
    $('solo-arenas').append(
      button(t('By chance'), () => (this.solo.arena = null)),
      ...TOURNAMENT_ARENAS.map((arena) => {
        const element = arenaButton(arena);
        choose(element, () => (this.solo.arena = arena.id));
        return element;
      }),
    );
    $('solo-bots').append(
      ...BOT_NAMES.map((name) =>
        button(`${swatch(botTint(name)).outerHTML}${name}${skillScales(skillsOf(name))}`, () => {
          const rivals = this.solo.rivals;
          if (rivals.includes(name)) rivals.splice(rivals.indexOf(name), 1);
          else if (rivals.length < TOURNAMENT_SIZE - 1) rivals.push(name);
        }),
      ),
    );
    $('solo-launch').addEventListener('click', () => this.launch());
    $('solo-back').addEventListener('click', () => this.show(false));
    this.render();
  }

  /** Marks the solo round's choices. */
  private render() {
    // an arena the mode does not offer is no choice: the round would start by chance
    if (!arenasFor(this.solo.mode).some((offered) => offered.id === this.solo.arena)) this.solo.arena = null;
    const { mode, arena, rivals } = this.solo;
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-choice="solo-mode"] button[data-value]')) button.classList.toggle('selected', button.dataset.value === mode);
    $('solo-mode-note').textContent = t(mode === 'race' && RACE_WORLDS.some((world) => world.id === arena) ? TRACK_NOTE : SOLO_NOTES[mode], { clones: CLONES });
    // a race world is flown by races alone, a world fought over by deathmatches alone
    [...$('solo-arenas').children].forEach((b, i) => {
      b.classList.toggle('selected', i === 0 ? arena === null : TOURNAMENT_ARENAS[i - 1].id === arena);
      if (i > 0) (b as HTMLElement).hidden = !arenasFor(mode).includes(TOURNAMENT_ARENAS[i - 1]);
    });
    [...$('solo-bots').children].forEach((b, i) => {
      const chosen = rivals.includes(BOT_NAMES[i]);
      b.classList.toggle('selected', chosen);
      b.setAttribute('aria-pressed', String(chosen));
    });
    $('solo-bot-count').textContent = rivals.length ? `· ${rivals.length}` : t('· none: alone against the clock');
  }

  /** Opens the plate over the menu, or closes it. */
  show(open: boolean) {
    const menu = this.world.state === 'menu';
    this.open = open;
    $('menu').hidden = open || !menu;
    $('solo').hidden = !open;
    // the seal steps back for the arena the plate shows
    $('crest').hidden = open || !menu;
    if (!open) return;
    // a new round from the pause menu may have chosen another
    this.render();
    $('solo-launch').focus();
  }
}

/** The flight school's plate: one button per course, each with a way to start it over; a course's button starts it (`start`). */
export class SchoolPlate {
  /** The plate is open. */
  open = false;
  /** The course started last. */
  course: SchoolCourse = 'basic';

  constructor(
    private readonly world: PlateWorld,
    private readonly owned: Earned,
    private readonly start: (course: SchoolCourse) => void,
  ) {}

  /** The menu's button to the plate, the plate's way back, and a button per course. */
  bind() {
    $('school').addEventListener('click', () => this.show(true));
    $('school-back').addEventListener('click', () => this.show(false));
    for (const course of SCHOOL_COURSES) {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'mode', id: `school-${course}` });
      button.innerHTML = `<span class="mode-name"><span class="mode-label">${t(COURSE_NAMES[course])}</span></span><span class="mode-note"></span>`;
      button.addEventListener('click', () => this.start(course));
      const reset = Object.assign(document.createElement('button'), { type: 'button', className: 'quiet', textContent: t('Start {course} over', { course: t(COURSE_NAMES[course]) }) });
      reset.addEventListener('click', () => {
        const steps = schoolSteps();
        delete steps[course];
        keepSchoolSteps(steps);
        this.showProgress();
      });
      $('school-courses').append(button, reset);
    }
  }

  /** Opens the plate over the menu, or closes it. */
  show(open: boolean) {
    this.open = open;
    $('menu').hidden = open || this.world.state !== 'menu';
    $('school-plate').hidden = !open;
    if (open) $(`school-${this.next()}`).focus();
  }

  /** The course Enter starts on the plate: the first one not completed, or the basic training again. */
  next(): SchoolCourse {
    const done = this.owned.coursesDone;
    return SCHOOL_COURSES.find((course) => !done.has(course)) ?? 'basic';
  }

  /**
   * The flight school says where a Host left off in each course, with a way to start it over,
   * and a course once completed says so for good: a Host who made it through keeps the badge.
   * The menu's button sums it up.
   */
  showProgress() {
    const steps = schoolSteps();
    const done = this.owned.coursesDone;
    for (const course of SCHOOL_COURSES) {
      const button = $(`school-${course}`);
      const step = steps[course] ?? 0;
      const cleared = done.has(course);
      const note = button.querySelector<HTMLElement>('.mode-note')!;
      const drill = { n: step + 1, total: FlightSchool.drillsOf(course) };
      if (step > 0) note.textContent = cleared ? t('Continue at drill {n} of {total}. Completed before.', drill) : t('Continue at drill {n} of {total}.', drill);
      else note.textContent = cleared ? t('✓ Completed.') : t(SCHOOL_NOTES[course]);
      button.classList.toggle('cleared', cleared);
      (button.nextElementSibling as HTMLElement).hidden = step <= 0;
      button.classList.toggle('primary', course === this.next() && !cleared);
    }
    const cleared = SCHOOL_COURSES.filter((course) => done.has(course)).length;
    const note = $('school').querySelector<HTMLElement>('.mode-note')!;
    note.textContent =
      cleared === SCHOOL_COURSES.length ? t('✓ All courses completed.') : cleared ? t('✓ {n} of {total} courses completed.', { n: cleared, total: SCHOOL_COURSES.length }) : t('Learn to fly. Training clones are free.');
    $('school').classList.toggle('cleared', cleared > 0);
  }
}

/** What the plates over the pause menu read of the round, through getters. */
export interface RoundPlateWorld {
  readonly online: object | null;
  readonly room: Room | null;
  readonly roundMode: RoundMode;
  readonly venue: ArenaProfile;
  /** The running round's number in the tournament. */
  readonly roundId: number;
}

/** What only the game does from the plates over the pause menu. */
export interface RoundPlateCues {
  /** A solo round of `mode` in `arena` starts at once, the round so far paid out. */
  solo(arena: ArenaId, mode: RoomMode): void;
  /** Online the game master's choice cuts the running round short for everyone (see Tournament.choose), and the round goes on. */
  choose(next: { arena: ArenaId; mode: RoomMode }): void;
  /** A line on the HUD for `seconds`. */
  flash(text: string, seconds: number): void;
}

/**
 * The plates over the pause menu of the game master (online the lead browser's Host, alone the
 * Host itself): a new round in any arena and mode, and the DJ's plate (what is on air, back and
 * forward, title words to type); and the radio's and the HUD's marks of the game master.
 */
export class RoundPlate {
  /** The plate of a new round is open, with the choices on it. */
  choosingRound = false;
  /** The DJ's plate is open. */
  choosingSong = false;
  private roundChoice: { arena: ArenaId; mode: RoomMode } = { arena: DEFAULT_ARENA.id, mode: 'deathmatch' };
  /** This browser's Host was last told it is the game master. */
  private toldGameMaster = false;
  /** The radio shows the game master's buttons (see Broadcast.djReady). */
  private djDeck = false;

  constructor(
    private readonly world: RoundPlateWorld,
    private readonly broadcast: Broadcast,
    private readonly cues: RoundPlateCues,
  ) {}

  /** The plate of a new round (the arenas and the modes to choose from), the DJ's plate and the radio's buttons. */
  bind() {
    $('new-round-arenas').append(
      ...TOURNAMENT_ARENAS.map((arena) => {
        const button = arenaButton(arena);
        button.dataset.value = arena.id;
        button.addEventListener('click', () => {
          this.roundChoice.arena = arena.id;
          this.render();
        });
        return button;
      }),
    );
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-choice="new-round-mode"] button[data-value]')) {
      button.addEventListener('click', () => {
        this.roundChoice.mode = button.dataset.value as RoomMode;
        this.render();
      });
    }
    $('new-round-open').addEventListener('click', () => this.show(true));
    $('new-round-start').addEventListener('click', () => this.start());
    $('new-round-back').addEventListener('click', () => this.show(false));
    $('dj-open').addEventListener('click', () => this.showDj(true));
    $('dj-back').addEventListener('click', () => this.broadcast.djSkip(-1));
    $('dj-next').addEventListener('click', () => this.broadcast.djSkip(1));
    $('dj-play').addEventListener('click', () => this.playDjWords());
    // Enter in the title words plays them at once, however soon after the plate opened (the game's confirm waits out a key held from before)
    $('dj-words').addEventListener('keydown', (event) => {
      if (!isEnter(event) || event.isComposing) return;
      event.stopPropagation();
      this.playDjWords();
    });
    $('dj-close').addEventListener('click', () => this.showDj(false));
    $('np-back').addEventListener('click', () => this.broadcast.djSkip(-1));
    $('np-next').addEventListener('click', () => this.broadcast.djSkip(1));
  }

  /** Marks the choices on the plate of a new round. */
  private render() {
    // a race world is flown by races alone, a world fought over by deathmatches alone: for another mode its choice goes back to the first arena of free space
    // with every mode in turn, the next round's number says which it is
    const offered = arenasFor(this.world.online ? modeOfRound(this.roundChoice.mode, this.world.roundId + 1) : this.roundChoice.mode);
    if (!offered.some((a) => a.id === this.roundChoice.arena)) this.roundChoice.arena = offered[0].id;
    const { arena, mode } = this.roundChoice;
    [...$('new-round-arenas').children].forEach((b, i) => {
      b.classList.toggle('selected', TOURNAMENT_ARENAS[i].id === arena);
      (b as HTMLElement).hidden = !offered.includes(TOURNAMENT_ARENAS[i]);
    });
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-choice="new-round-mode"] button[data-value]')) {
      button.classList.toggle('selected', button.dataset.value === mode);
      // every mode in turn is a rule of a tournament's rounds
      if (button.dataset.value === 'mixed') button.hidden = !this.world.online;
    }
  }

  /** Opens the plate of a new round on what is played now, or goes back to the pause menu. */
  show(open: boolean) {
    const world = this.world;
    this.choosingRound = open;
    $('new-round').hidden = !open;
    $('pause').hidden = open;
    if (open) {
      this.roundChoice = { arena: world.venue.id, mode: world.online ? (world.room?.mode ?? world.roundMode) : world.roundMode };
      $('new-round-note').textContent = world.online ? t('You are the game master (and DJ): the round is cut short for every Host, its points paid out as usual.') : t('The round so far is paid out as usual.');
      this.render();
    }
    $(open ? 'new-round-start' : 'resume').focus();
  }

  /** Starts the round chosen on the plate: alone at once, in a tournament once the running round is cut short for everyone (see Tournament.choose). */
  start() {
    const { arena, mode } = this.roundChoice;
    if (!this.world.online) this.cues.solo(arena, mode);
    else this.cues.choose({ arena, mode });
  }

  /** Both plates closed, as any change of the screen closes them. */
  close() {
    $('new-round').hidden = true;
    this.choosingRound = false;
    $('dj').hidden = true;
    this.choosingSong = false;
  }

  /** The pause menu offers a new round only to the game master, and the DJ's plate only while the radio takes the game master's word (see Broadcast.djReady). */
  offer(gameMaster: boolean, dj: boolean) {
    $('new-round-open').hidden = !gameMaster;
    $('dj-open').hidden = !dj;
  }

  /** A round starts: nobody has been told it is the game master yet. */
  forgetGameMaster() {
    this.toldGameMaster = false;
    $('hud-room').classList.remove('game-master');
  }

  /** The HUD says who decides: it names the game master on this browser (`lead`), and the pause menu offers a new round only there. */
  showGameMaster(lead: boolean) {
    if (lead === this.toldGameMaster) return;
    this.toldGameMaster = lead;
    $('new-round-open').hidden = !lead;
    $('hud-room').classList.toggle('game-master', lead);
    if (lead) this.cues.flash(t('You are the game master (and DJ): the pause menu starts a new round, with any arena and mode, and picks the music'), 8);
    else {
      if (this.choosingRound) this.show(false);
      if (this.choosingSong) this.showDj(false);
    }
  }

  /** The game master's buttons on the radio, back and forward through the programme, while the radio takes its word (`ready`). */
  deck(ready: boolean) {
    if (ready === this.djDeck) return;
    this.djDeck = ready;
    $('now-playing').classList.toggle('dj', ready);
    $('dj-open').hidden = !ready;
  }

  /** The DJ's plate over the pause menu: what is on air, back and forward, and title words to type. */
  showDj(open: boolean) {
    this.choosingSong = open;
    $('dj').hidden = !open;
    $('pause').hidden = open;
    $<HTMLInputElement>('dj-words').value = '';
    $('dj-note').textContent = '';
    if (open) this.renderDj();
    $(open ? 'dj-words' : 'resume').focus();
  }

  /** What the DJ's plate says is on air. */
  renderDj() {
    const { seed, round } = this.broadcast.radioProgramme();
    $('dj-on-air').textContent = djSong(this.broadcast.dj, seed, round, !!this.world.online);
  }

  /** Plays the words typed on the DJ's plate, or says what the radio takes. */
  private playDjWords() {
    const words = $<HTMLInputElement>('dj-words');
    if (this.broadcast.djPlay(words.value)) {
      words.value = '';
      $('dj-note').textContent = '';
    } else $('dj-note').textContent = t('Letters, digits, spaces, hyphens and apostrophes, at most {n} characters', { n: DJ_TITLE_MAX });
  }
}
