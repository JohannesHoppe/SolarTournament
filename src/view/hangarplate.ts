import type { Assets, ShipType } from '../assets';
import { coinText } from '../campaign/texts';
import { buy, buyGear, type Earned, GEAR, HANGAR_KEY, LEVELS, nextPrice, perksOf, sovereignEarned, UPGRADES, WALLET } from '../game/hangar';
import { msg, t } from '../i18n/i18n';
import { loadTint, saveTint, TINTS, TROPHY_MARKS } from '../ship/tints';
import type { Graphics } from './graphics';
import { Showcase, TITLE_WIDE } from './showcase';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** The ships as the menu names them. */
const SHIP_NAMES: Record<ShipType, string> = { human: msg('Human Interceptor'), alien: msg('Alien Interceptor'), sovereign: msg('The Sovereign'), magpie: 'Magpie' };

/** What the hangar's plate reads of the page. */
export interface HangarPlateWorld {
  /** The screen shown: the menu's plate steps back for the hangar's only in the menu. */
  readonly state: string;
}

/**
 * The ship on show above the logo and the hangar: the pad's ship, its name and what it is, the
 * arrows that step through the ships, the Host's tint, and the hangar's plate with the coins and
 * every upgrade and piece of gear of the ship on show. What the Host owns and has earned is
 * game/hangar's (Earned), tested; this writes the page's DOM.
 */
export class HangarPlate {
  /** The hangar's plate is open. */
  open = false;
  /** The tint the Host chose in the menu, an index into TINTS. */
  tint = loadTint();
  /** The ship on show above the logo (see view/showcase), built with the menu. */
  showcase: Showcase | null = null;

  constructor(
    private readonly owned: Earned,
    private readonly world: HangarPlateWorld,
  ) {}

  /** The tints to choose from, the ship on show and its arrows, the hangar's buttons, the pad's controls placed by the screen's width. */
  bind(assets: Assets, graphics: Graphics) {
    // the Host's tint, one of the palette's
    $('tints').append(
      ...TINTS.map((tint, index) => {
        const button = Object.assign(document.createElement('button'), { type: 'button', title: t(tint.name) });
        button.setAttribute('role', 'radio');
        button.setAttribute('aria-label', t(tint.name));
        button.style.setProperty('--tint', tint.hex);
        button.addEventListener('click', () => {
          this.tint = index;
          saveTint(index);
          this.render();
        });
        return button;
      }),
    );
    this.showcase = new Showcase($<HTMLCanvasElement>('crest'), assets);
    graphics.setShowcase(this.showcase);
    $('ship-prev').addEventListener('click', () => this.turn(-1));
    $('ship-next').addEventListener('click', () => this.turn(1));
    $('hangar').addEventListener('click', () => this.show(true));
    $('hangar-back').addEventListener('click', () => this.show(false));
    this.render();
  }

  /** The ship on show above the logo, its name and what it is; the hangar's note on its button. */
  render() {
    const owned = this.owned;
    const ship = owned.shipShown;
    const locked = !owned.earned(ship);
    this.showcase?.show(ship, perksOf(owned.hangar, ship, false), locked, TINTS[this.tint].hex);
    $('ship-name').textContent = t(SHIP_NAMES[ship]);
    const how = ship === 'magpie' ? t('Bring Lot 7731 through the campaign, and it is yours.') : t('Make both interceptors complete in the hangar, and it is yours.');
    $('ship-note').textContent = locked ? how : ship === owned.selectedShip ? t('Your ship') : '';
    $('hangar-note').textContent = t('{coins} Solar Coins · upgrade your ships', { coins: coinText(owned.hangar.coins) });
    if (this.open) this.renderHangar();
    this.renderTints();
  }

  /** The hangar kept, and the ship on show with it. */
  private save() {
    this.owned.keep(HANGAR_KEY);
    this.render();
  }

  /** Marks the Host's tint in the menu and names it; a trophy (the Sovereign, the Magpie) wears its own colors, so with one on the pad there is nothing to choose and the row is not shown. */
  private renderTints() {
    [...$('tints').children].forEach((button, i) => {
      button.classList.toggle('selected', i === this.tint);
      button.setAttribute('aria-checked', String(i === this.tint));
    });
    $('tint-field').classList.toggle('trophy', this.owned.selectedShip in TROPHY_MARKS);
    $('tint-name').textContent = t(TINTS[this.tint].name);
  }

  /** The next or the previous ship on show; one that is earned is the one the Host flies (see Earned.turn). */
  private turn(step: number) {
    this.owned.turn(step);
    this.render();
  }

  /** The hangar's plate: the coins, and every upgrade of the ship on show with its steps and the price of the next. */
  private renderHangar() {
    const owned = this.owned;
    const hangar = owned.hangar;
    const ship = owned.shipShown;
    const coins = { coins: coinText(hangar.coins) };
    $('hangar-coins').textContent = hangar.coins >= WALLET ? t('{coins} Solar Coins. The wallet is full: rounds pay nothing until you spend.', coins) : t('{coins} Solar Coins. Every point of a round pays one.', coins);
    const list = $('hangar-upgrades');
    if (ship === 'sovereign') {
      list.textContent = sovereignEarned(hangar) ? t('The Sovereign flies with every upgrade and takes no trimmings: it needs none.') : t('The Sovereign is the President’s gift for both interceptors made complete.');
      return;
    }
    if (ship === 'magpie') {
      list.textContent = owned.magpieEarned() ? t('The Magpie flies with every upgrade, and wears everything Pim welded on.') : t('The Magpie is Lot 7731 as Pim finished it, yours once the campaign is done.');
      return;
    }
    // a purchase builds the rows anew: the focus stays on its row, or goes to the next one that can be pressed
    const focused = [...list.children].indexOf(document.activeElement as Element);
    // the ship on show: its gear, then its upgrades
    const gear = GEAR.map((piece) => {
      const own = hangar.gear[ship][piece.id];
      const row = Object.assign(document.createElement('button'), { type: 'button', className: 'upgrade gear' });
      row.disabled = own || piece.price > hangar.coins;
      row.innerHTML = `<span class="upgrade-name">${t(piece.name)}<small>${t(piece.note)}</small></span><span class="upgrade-price">${own ? t('Owned') : `${coinText(piece.price)} ☉`}</span>`;
      row.addEventListener('click', () => {
        if (buyGear(hangar, ship, piece.id)) this.save();
      });
      return row;
    });
    list.replaceChildren(
      ...gear,
      ...UPGRADES.map((upgrade) => {
        const level = hangar.levels[ship][upgrade.id];
        const price = nextPrice(hangar, ship, upgrade.id);
        const row = Object.assign(document.createElement('button'), { type: 'button', className: 'upgrade' });
        row.disabled = price === null || price > hangar.coins;
        row.innerHTML = `<span class="upgrade-name">${t(upgrade.name)}<small>${upgrade.looks ? t('{note} · looks only', { note: t(upgrade.note) }) : t(upgrade.note)}</small></span><span class="pips">${'<i class="on"></i>'.repeat(level)}${'<i></i>'.repeat(LEVELS - level)}</span><span class="upgrade-price">${price === null ? t('Complete') : `${coinText(price)} ☉`}</span>`;
        row.addEventListener('click', () => {
          if (buy(hangar, ship, upgrade.id)) this.save();
          this.showcase?.highlight(upgrade.id);
        });
        // the pad points at the parts the upgrade changes while its row is hovered, focused or tapped
        const point = () => this.showcase?.highlight(upgrade.id);
        const stop = () => this.showcase?.highlight(null);
        row.addEventListener('pointerenter', point);
        row.addEventListener('pointerdown', point);
        row.addEventListener('focus', point);
        // a finger lifted leaves the row at once: its tap's glow fades by itself
        row.addEventListener('pointerleave', (event) => event.pointerType !== 'touch' && stop());
        row.addEventListener('blur', stop);
        return row;
      }),
    );
    if (focused < 0) return;
    const rows = [...list.children] as HTMLButtonElement[];
    [...rows.slice(focused), ...rows.slice(0, focused).reverse()].find((row) => !row.disabled)?.focus();
  }

  /**
   * The ship's arrows and the hangar's button: under the pad on a wide screen (#pad-controls);
   * on a narrow one, where the menu's plate covers the pad, at the head of the menu's plate (or
   * the hangar's, while it is open) and among the Games.
   */
  placePadControls() {
    const showcase = $('showcase');
    const hangar = $('hangar');
    if (window.matchMedia(TITLE_WIDE).matches) {
      $('pad-controls').append(showcase, hangar);
      return;
    }
    if (this.open) $('hangar-plate').insertBefore(showcase, $('hangar-coins'));
    else $('menu').prepend(showcase);
    $('menu-games').append(hangar);
  }

  /** Opens the hangar's plate over the menu, or closes it. */
  show(open: boolean) {
    this.open = open;
    $('menu').hidden = open || this.world.state !== 'menu';
    $('hangar-plate').hidden = !open;
    this.placePadControls();
    this.render();
    if (open) $('hangar-back').focus();
  }
}
