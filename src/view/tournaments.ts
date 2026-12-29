import { announcing, fillListing, listingRow, lobbyWanted, roomNote } from '../game/tournament';
import type { RoomMode } from '../game/race';
import { currentLocale, t } from '../i18n/i18n';
import { Lobby, type Listing } from '../net/lobby';
import { OpenBeat, pausePush, pushKey, pushStatus, setPushFrom, subscribe as subscribePush, unsubscribe as unsubscribePush } from '../net/push';
import { MAX_FROM, snoozeUntil } from '../net/pushtext';
import { newRoom, type Room } from '../net/room';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** What the list of tournaments reads of the game, through getters. */
export interface TournamentsWorld {
  /** The screen shown: the menu's plate steps back for the list only in the menu. */
  readonly state: string;
  readonly time: number;
  /** Online tournament this browser takes part in, or null offline. */
  readonly online: { readonly isLead: boolean; readonly pilots: number } | null;
  /** The tournament this browser is in. */
  readonly room: Room | null;
  /** When the running round ends (game time). */
  readonly roundEndsAt: number;
}

/** What only the game does from the list: joining a tournament. */
export interface TournamentsCues {
  /** Joins `room`, then plays in it; `created` invites friends at once. */
  goOnline(room: Room, created: boolean): void;
}

/** A row of the list of tournaments, kept while its tournament is listed. */
type Row = { item: HTMLLIElement; name: HTMLElement; meta: HTMLElement; join: HTMLButtonElement; listing: Listing };

/** A lobby that could not be reached is tried again after this long (ms): soon enough for a link that was gone a moment, seldom enough to leave the relays alone. */
const LOBBY_RETRY_MS = 5000;

/**
 * The plate of tournaments: the public ones the lobby hears of, the form that starts one (a
 * name, public or private, with or without bots, what its rounds are), and the notification
 * when a public tournament opens; and the lobby itself, open while the list is shown or while
 * this browser leads a public tournament and announces it. What the rows and the form say is
 * game/tournament's, tested; this writes the page's DOM and talks to the lobby and /push.
 */
export class TournamentsPlate {
  /** The list of tournaments is open; the lobby listens meanwhile. */
  browsing = false;
  /** The choices of the form that starts a tournament. */
  roomMode: RoomMode = 'race';
  private roomPublic = true;
  private roomBots = true;
  /** The lobby: open while browsing, or while leading a public tournament (see update). */
  private lobby: Lobby | null = null;
  private lobbyOpening = false;
  /** The lobby could not be reached: when it is tried again (ms on the page's clock); 0 while nothing failed. */
  private lobbyRetryAt = 0;
  /** The own public tournament as the lobby announces it: one listing, brought up to date every frame in place (the lobby keeps it and sends it as it stands). */
  private readonly listing: Listing = { code: '', name: '', hosts: 0, bots: false, mode: 'race', left: 0 };
  /** The rows of the list, by room code (see render). */
  private readonly rows = new Map<string, Row>();
  /** Counts down the time left of the listed tournaments while the list is open. */
  private clock = 0;
  /** The lead browser's word to /push that its public tournament is open; never for one between this browser's tabs (?local=1). */
  private readonly openBeat = new OpenBeat(new URLSearchParams(location.search).has('local'));
  /** The server's VAPID key once asked for (null: no notifications to offer), undefined before. */
  private pushKey: string | null | undefined;

  constructor(
    private readonly world: TournamentsWorld,
    private readonly cues: TournamentsCues,
  ) {}

  /** The form's buttons and switches, the notification's choices, and a notification's way here (#tournaments). */
  bind() {
    $('room-create').addEventListener('click', () => this.create());
    $('tournaments-back').addEventListener('click', () => this.show(false));
    $('push-toggle').addEventListener('click', () => void this.togglePush());
    for (let n = 1; n <= MAX_FROM; n++) {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: String(n) });
      button.dataset.from = String(n);
      button.addEventListener('click', async () => {
        await setPushFrom(n, currentLocale());
        await this.renderPush();
      });
      $('push-from-choice').append(button);
    }
    // a pause of the notifications: an hour, until tomorrow morning, or none any more
    const pause = (until: () => number) => async () => {
      await pausePush(until());
      await this.renderPush();
    };
    $('push-pause-hour').addEventListener('click', pause(() => snoozeUntil('hour', Date.now())));
    $('push-pause-morning').addEventListener('click', pause(() => snoozeUntil('morning', Date.now())));
    $('push-resume').addEventListener('click', pause(() => 0));
    // a notification of an open tournament leads here
    const byAddress = () => {
      if (location.hash !== '#tournaments') return;
      history.replaceState(null, '', location.pathname + location.search);
      if (this.world.state === 'menu') queueMicrotask(() => this.show(true));
    };
    byAddress();
    window.addEventListener('hashchange', byAddress);
    // two pairs of switches: who can find the tournament, and whether bots fill it
    const choose = (on: string, off: string, set: (value: boolean) => void, value: boolean) =>
      $(on).addEventListener('click', () => {
        set(value);
        $(on).classList.add('selected');
        $(off).classList.remove('selected');
        this.describeRoom();
      });
    choose('room-public', 'room-private', (v) => (this.roomPublic = v), true);
    choose('room-private', 'room-public', (v) => (this.roomPublic = v), false);
    choose('room-bots', 'room-nobots', (v) => (this.roomBots = v), true);
    choose('room-nobots', 'room-bots', (v) => (this.roomBots = v), false);
    // the rounds of a room: three choices that keep their value in data-value
    const modes = document.querySelectorAll<HTMLButtonElement>('[data-choice="room-mode"] button[data-value]');
    for (const button of modes) {
      button.addEventListener('click', () => {
        modes.forEach((b) => b.classList.toggle('selected', b === button));
        this.roomMode = button.dataset.value as RoomMode;
        this.describeRoom();
      });
    }
    this.describeRoom();
  }

  /**
   * The plate of tournaments: the public ones the lobby hears of, and a form to start one.
   * While it is open this browser listens in the lobby.
   */
  show(open: boolean) {
    this.browsing = open;
    $('menu').hidden = open || this.world.state !== 'menu';
    $('tournaments').hidden = !open;
    clearInterval(this.clock);
    if (open) {
      this.render(this.lobby?.list() ?? []);
      this.clock = window.setInterval(() => {
        // a lobby that could not be reached is tried again
        this.update();
        this.render(this.lobby?.list() ?? []);
      }, 1000);
      this.notice('');
      $('room-name').focus();
      void this.renderPush();
    }
    this.update();
  }

  /** A line over the list: a tournament being joined, or one that could not be; empty for none. */
  notice(text: string) {
    $('tournaments-notice').textContent = text;
    $('tournaments-notice').hidden = !text;
  }

  /** The plate's notification button: shown only where the browser and the server can do it, saying what a press does. */
  private async renderPush() {
    this.pushKey ??= await pushKey();
    const button = $('push-toggle');
    button.hidden = $('push-note').hidden = !this.pushKey;
    if (!this.pushKey) return;
    const status = await pushStatus();
    const from = status?.from ?? null;
    const on = from !== null;
    const paused = on && status!.snoozed > Date.now() / 1000;
    $('push-paused').hidden = !paused;
    $('push-resume').hidden = !paused;
    if (paused) $('push-paused').textContent = t('Quiet until {time}', { time: new Date(status!.snoozed * 1000).toLocaleTimeString(currentLocale(), { hour: '2-digit', minute: '2-digit' }) });
    button.textContent = on ? t('Notifications on: stop them') : t('Notify me when a public tournament opens');
    button.setAttribute('aria-pressed', String(on));
    $('push-from').hidden = !on;
    for (const choice of $('push-from-choice').children) choice.classList.toggle('selected', (choice as HTMLElement).dataset.from === String(from));
  }

  private async togglePush() {
    if (!this.pushKey) return;
    const button = $<HTMLButtonElement>('push-toggle');
    button.disabled = true;
    if ((await pushStatus()) !== null) await unsubscribePush();
    else if (!(await subscribePush(this.pushKey, currentLocale()))) $('room-note').textContent = t('No notifications: this browser refused them.');
    button.disabled = false;
    await this.renderPush();
  }

  /**
   * Shows the public tournaments. Rows stay the same elements while their tournament is
   * listed and only their texts change, so a click or the keyboard focus on a row survives
   * every update.
   */
  private render(listings: Listing[]) {
    const list = $('tournament-list');
    if (!listings.length) {
      this.rows.clear();
      const text = this.lobby?.settled ? t('No public tournament right now. Start one.') : this.lobbyRetryAt ? t('The list cannot be reached right now. Trying again.') : t('Looking for tournaments…');
      const empty = list.querySelector('li.empty');
      if (empty && list.children.length === 1) {
        if (empty.textContent !== text) empty.textContent = text;
      } else {
        list.replaceChildren(Object.assign(document.createElement('li'), { className: 'empty', textContent: text }));
      }
      return;
    }
    list.querySelector('li.empty')?.remove();
    const rows: HTMLLIElement[] = [];
    for (const listing of listings) {
      let row = this.rows.get(listing.code);
      if (!row) {
        const item = document.createElement('li');
        const info = Object.assign(document.createElement('span'), { className: 'room-info' });
        const name = Object.assign(document.createElement('span'), { className: 'room-name' });
        const meta = Object.assign(document.createElement('span'), { className: 'room-meta' });
        info.append(name, meta);
        const join = Object.assign(document.createElement('button'), { type: 'button' });
        item.append(info, join);
        row = { item, name, meta, join, listing };
        const entry = row;
        join.addEventListener('click', () => this.cues.goOnline({ code: entry.listing.code, name: entry.listing.name, public: true, bots: entry.listing.bots, mode: entry.listing.mode }, false));
        this.rows.set(listing.code, row);
      }
      row.listing = listing;
      const { meta, join } = listingRow(listing);
      if (row.name.textContent !== listing.name) row.name.textContent = listing.name;
      if (row.meta.textContent !== meta) row.meta.textContent = meta;
      if (row.join.textContent !== join) row.join.textContent = join;
      rows.push(row.item);
    }
    const listed = new Set(listings.map((listing) => listing.code));
    for (const [code, row] of this.rows) {
      if (listed.has(code)) continue;
      row.item.remove();
      this.rows.delete(code);
    }
    // the order changes only when it has to, so rows do not move under the pointer
    if (rows.some((row, i) => list.children[i] !== row)) list.append(...rows);
  }

  /** A line under the switches: what the chosen kind of tournament means (see roomNote). */
  private describeRoom() {
    $('room-note').textContent = roomNote(this.roomPublic, this.roomBots, this.roomMode);
  }

  /** Starts a tournament from the form: a name, public or private, with or without bots, and what its rounds are. */
  create() {
    const name = $<HTMLInputElement>('room-name').value;
    this.cues.goOnline(newRoom(name || $<HTMLInputElement>('room-name').placeholder, this.roomPublic, this.roomBots, this.roomMode), true);
  }

  /** The lobby opened or closed as it is wanted (see lobbyWanted), and the own public tournament announced in it while this browser leads it. */
  update() {
    const world = this.world;
    const announces = announcing(world.online, world.room);
    this.openBeat.beat(announces ? world.room!.code : null, performance.now());
    if (!lobbyWanted(this.browsing, announces)) {
      this.lobby?.close();
      this.lobby = null;
      return;
    }
    if (!this.lobby) {
      if (this.lobbyOpening || performance.now() < this.lobbyRetryAt) return;
      this.lobbyOpening = true;
      void Lobby.open(new URLSearchParams(location.search).has('local'))
        .then((lobby) => {
          // the Host may have closed the list while the lobby was opening
          if (!lobbyWanted(this.browsing, announcing(world.online, world.room))) {
            lobby.close();
            return;
          }
          this.lobby = lobby;
          this.lobbyRetryAt = 0;
          lobby.onChange = (listings) => {
            if (this.browsing) this.render(listings);
          };
          if (this.browsing) this.render(lobby.list());
        })
        .catch((error) => {
          console.warn('Lobby unavailable', error);
          this.lobbyRetryAt = performance.now() + LOBBY_RETRY_MS;
        })
        .finally(() => (this.lobbyOpening = false));
      return;
    }
    if (!announces) {
      this.lobby.announce(null);
      return;
    }
    this.lobby.announce(fillListing(this.listing, world.room!, world.online!.pilots, world.roundEndsAt, world.time));
  }
}
