import { coinText } from '../campaign/texts';
import type { Earned } from '../game/hangar';
import type { RoundMode, Course } from '../game/race';
import type { Flags } from '../game/flags';
import type { Fleet } from '../game/fleet';
import { pingReading, RESULTS_SECONDS, standingsCaption, standingsCells, standingsHeads, type StandingsRound } from '../game/tournament';
import { t } from '../i18n/i18n';
import { isLeadHost, type Online } from '../net/online';
import type { Ship } from '../ship/ship';
import { shownTint } from '../ship/tints';
import type { AsteroidField } from '../world/asteroids';
import { markedName, markLead, swatch } from './marks';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** The standings held open with Tab are written anew this often (s, real time). */
const STANDINGS_REFRESH = 0.25;

/** The round as its standings and scoreboard read it, through getters: the round replaces its ships, sides and battleship. */
export interface ScoreboardWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly roundMode: RoundMode;
  readonly flags: Flags | null;
  readonly fleet: Fleet | null;
  readonly field: AsteroidField;
  readonly course: Course | null;
  readonly online: Online | null;
  readonly school: object | null;
  /** A trial of the campaign flown as a round: it pays in the campaign's own coin. */
  readonly trialOf: object | null;
  /** The Host only watched the round. */
  readonly spectating: boolean;
  readonly roundId: number;
  readonly roundEndsAt: number;
  /** The game master cut the round short (see Tournament.roundCut). */
  readonly roundCut: boolean;
  /** The round as it stands this moment, ranked anew (see RacePlay.standings). */
  ranked(): readonly Ship[];
}

/** What only the game does around the scoreboard: the voices, the crowd, the ship on show. */
export interface ScoreboardCues {
  /** The time ran out with the President's battleship still in the fight: the announcer says it got away. */
  escaped(): void;
  /** The round paid coins into the hangar: the ship on show says so. */
  paid(): void;
  /** The stadium cheers the round's end. */
  finale(): void;
  /** Nicole's line at the round's end. */
  roundOver(): void;
}

/**
 * The standings as a table: the scoreboard at the round's end (with the coins it paid), the one
 * Tab holds open over the running game, and an online round's scoreboard over the running game
 * until the next round. What they say is game/tournament's (the columns, the caption, a ship's
 * cells, the ping), tested; this writes the page's DOM.
 */
export class Scoreboard {
  /** When the standings held open with Tab are written next (real time, s). */
  private standingsAt = 0;
  /** Online round whose scoreboard has been shown and announced. */
  shownFor: number | null = null;

  constructor(
    private readonly world: ScoreboardWorld,
    private readonly owned: Earned,
    private readonly cues: ScoreboardCues,
  ) {}

  /** The round as its standings show it. */
  private get round(): StandingsRound {
    const world = this.world;
    return { roundMode: world.roundMode, flags: world.flags, fleet: world.fleet, clock: world.field.clock, course: world.course, online: !!world.online };
  }

  /** The standings as a table: the scoreboard at the round's end, and the one Tab holds open. */
  private fill(table: HTMLTableElement) {
    const round = this.round;
    const online = this.world.online;
    table.innerHTML = `<tr>${standingsHeads(round)
      .map((head) => `<th>${head}</th>`)
      .join('')}</tr>`;
    // Capture the Flag names the sides' captures above the pilots, the President's Fleet who won
    const caption = standingsCaption(round);
    if (caption !== null) table.createCaption().textContent = caption;
    // a race ranks by the finish, Last Clone Standing by the clones left, a deathmatch by the
    // score (see RacePlay.standings), as it stands this moment
    this.world.ranked().forEach((ship, i) => {
      const row = table.insertRow();
      row.classList.toggle('me', ship === this.world.me);
      row.insertCell().textContent = String(i + 1);
      const name = row.insertCell();
      name.append(swatch(shownTint(ship), ship.trophy?.glow ?? null));
      if (online && isLeadHost(ship.id, online.session.leadId)) name.append(markLead());
      name.append(...markedName(ship.kind, ship.name));
      const cells = standingsCells(ship, round);
      if (cells.race !== null) row.insertCell().textContent = cells.race;
      if (cells.clones !== null) row.insertCell().textContent = cells.clones;
      if (cells.side) {
        const side = row.insertCell();
        side.textContent = cells.side.text;
        side.style.color = cells.side.color;
      }
      for (const value of [ship.kills, ship.deaths, ship.score]) row.insertCell().textContent = String(value);
      if (online) row.insertCell().append(this.ping(online, ship));
    });
  }

  /** A Host's reading in the standings' ping column, in the HUD's azure, orange or red (see pingReading); a dash where there is none. */
  private ping(online: Online, ship: Ship): Node {
    const ping = pingReading(online, ship);
    if (ping === null) return document.createTextNode('–');
    const reading = document.createElement('span');
    reading.className = 'ping' + (ping.level ? ` ${ping.level}` : '');
    reading.textContent = ping.text;
    return reading;
  }

  /** The scoreboard at the round's end, and the coins the round paid (see Earned.settle). */
  render() {
    const world = this.world;
    const me = world.me;
    this.fill($<HTMLTableElement>('scoreboard'));
    // the time ran out with the President's battleship still in the fight, its drives burning: it got away
    if (world.fleet?.present(world.field.clock) && !world.fleet.lost) this.cues.escaped();
    // training points from the flight school are no personal best, and pay no coins
    // nor is a trial of the campaign, which pays in the campaign's own coin
    const coins = me ? this.owned.settle(me.score, !world.school && !world.trialOf, world.spectating) : 0;
    if (coins > 0) this.cues.paid();
    $('results-coins').textContent = coins > 0 ? t('+{coins} Solar Coins · {total} in the hangar', { coins: coinText(coins), total: coinText(this.owned.hangar.coins) }) : '';
  }

  /** Tab held in a round (`open`): the standings over the running game, refreshed a few times a second. */
  showStandings(now: number, open: boolean) {
    if ($('standings').hidden === open) $('standings').hidden = !open;
    if (!open || now < this.standingsAt) return;
    this.standingsAt = now + STANDINGS_REFRESH;
    this.fill($<HTMLTableElement>('standings-table'));
  }

  /**
   * Online rounds end for everyone at once: the scoreboard shows over the running game
   * until the lead browser starts the next round. It is announced once per round, and the
   * pause menu covers it while it is open (`playing` false).
   */
  showOnlineResults(playing: boolean) {
    const world = this.world;
    // a browser that started over does not announce the round it was in once more
    if (world.roundId >= 0 && this.shownFor !== world.roundId) {
      this.shownFor = world.roundId;
      this.cues.finale();
      this.render();
      $('again').textContent = t('Leave tournament');
      this.cues.roundOver();
    }
    $('results').hidden = !playing;
    const seconds = Math.ceil(Math.max(0, world.roundEndsAt + RESULTS_SECONDS - world.time));
    const next = world.roundCut ? t('The game master (and DJ) ended the round · next round in {seconds} s', { seconds }) : t('Next round in {seconds} s', { seconds });
    if ($('results-next').textContent !== next) $('results-next').textContent = next;
  }
}
