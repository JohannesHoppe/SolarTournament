import { msg } from '../i18n/i18n';
import { type Brand, logoSvg } from '../view/logos';
import type { Product } from '../view/products';

/**
 * The sponsors of 2584: invented brands that advertise in the sponsor break until real
 * sponsors take the slot. Consumer satire in the regime's world: a cola that is proud of a
 * few grams less sugar, burgers from the clone printer, air by subscription. Brands, slogans
 * and fine print are all made up.
 */
export interface SatireAd {
  /** The sponsor's logo (see view/logos), whose neon gives the ad its color. */
  logo: Brand;
  /** A brand name stays as it is in every language; one made of plain words is marked for translation. */
  brand: string;
  slogan: string;
  /** The small print, where the truth hides. */
  fine: string;
  /** The product the sponsor presents as a hologram (see view/products). */
  product: Product;
  /** A small product picture, inline SVG on a 100×100 canvas, shown where no hologram can be drawn. */
  art: string;
}

/**
 * Colateral Cola's red, the one the brand wears everywhere: its lacquer and painted parts (the
 * yacht, the floating city, the cans, the fin its mechanics weld on).
 */
export const COLA_RED = 0xb80d22;

export const ADS: readonly SatireAd[] = [
  {
    brand: 'Colateral Cola',
    logo: 'cola',
    slogan: msg('Now with less sugar than before!*'),
    fine: msg('*Before: 412 g per can. Now: 409 g. You were in the way of refreshment.'),
    product: 'can',
    art: '<rect x="32" y="14" width="36" height="72" rx="8" fill="currentColor"/><rect x="36" y="10" width="28" height="8" rx="3" fill="#d9e3ff"/><path d="M34 44 Q50 34 66 44 L66 56 Q50 46 34 56 Z" fill="#fff"/>',
  },
  {
    brand: 'Andromeda Burger',
    logo: 'burger',
    slogan: msg('Flame-grilled in a fusion drive. 100 % meat-like!*'),
    fine: msg('*Printed fresh in the same printers as your clone. Do not ask which batch.'),
    product: 'burger',
    art: '<path d="M18 46 Q50 10 82 46 Z" fill="currentColor"/><rect x="16" y="50" width="68" height="8" rx="4" fill="#5a2a12"/><rect x="18" y="60" width="64" height="5" rx="2" fill="#7ad86b"/><path d="M18 68 H82 Q82 82 50 82 Q18 82 18 68 Z" fill="currentColor"/>',
  },
  {
    brand: 'Colateral Cola Zero',
    logo: 'zero',
    slogan: msg('Zero sugar. Zero taste. Zero questions.'),
    fine: msg('Approved by the Ministry of War. Asking questions voids the warranty.'),
    product: 'bottle',
    art: '<rect x="32" y="14" width="36" height="72" rx="8" fill="#10131c" stroke="currentColor" stroke-width="3"/><text x="50" y="58" text-anchor="middle" font-size="26" font-family="Michroma, sans-serif" fill="currentColor">0</text>',
  },
  {
    brand: 'BodyPress',
    logo: 'bodypress',
    slogan: msg('Your next body is already warm. Premium Skin: 40 % less pain!*'),
    fine: msg('*Pain is not reduced. Your awareness of it is. Memories stream as usual.'),
    product: 'clone',
    art: '<circle cx="50" cy="28" r="12" fill="currentColor"/><path d="M30 86 Q30 46 50 44 Q70 46 70 86 Z" fill="currentColor"/><path d="M14 90 H86" stroke="currentColor" stroke-width="3" stroke-dasharray="4 4"/>',
  },
  {
    brand: 'Oxygen',
    logo: 'oxygen',
    slogan: msg('Breathe more. Gold plan: 21 % oxygen. Basic plan: 17 %.'),
    fine: msg('Rockborn not eligible. Holding your breath without a plan is a violation of the terms of service.'),
    product: 'oxygen',
    art: '<circle cx="38" cy="58" r="20" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="66" cy="34" r="12" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="72" cy="70" r="7" fill="currentColor"/>',
  },
  {
    brand: msg('Solar Wall Bonds'),
    logo: 'bonds',
    slogan: msg('Invest in the biggest wall in the history of walls. Mars pays the interest!*'),
    fine: msg('*Mars has not agreed. Mars has never agreed. Past returns are fake news.'),
    product: 'bond',
    art: '<g fill="currentColor"><rect x="10" y="62" width="24" height="12"/><rect x="38" y="62" width="24" height="12"/><rect x="66" y="62" width="24" height="12"/><rect x="24" y="46" width="24" height="12"/><rect x="52" y="46" width="24" height="12"/><rect x="38" y="30" width="24" height="12"/></g>',
  },
  {
    brand: 'NapCaster',
    logo: 'napcaster',
    slogan: msg('Sleep through your deaths. Memory filter, now in beta.*'),
    fine: msg('*Beta not available to Hosts. Hosts are reminded that remembering is part of the job.'),
    product: 'headset',
    art: '<path d="M64 18 A34 34 0 1 0 80 70 A28 28 0 1 1 64 18 Z" fill="currentColor"/><circle cx="74" cy="30" r="3" fill="currentColor"/><circle cx="84" cy="46" r="2" fill="currentColor"/>',
  },
  {
    brand: 'Orange Steaks',
    logo: 'steaks',
    slogan: msg('The best steaks. Everybody says so. Tremendous steaks.'),
    fine: msg('Steaks are a serving suggestion. Product contains no steak.'),
    product: 'steak',
    // the very steak of the hologram and the logo (view/ribeye)
    art: logoSvg('steaks', 'icon'),
  },
  {
    brand: 'CarrierCare',
    logo: 'care',
    slogan: msg('Your health care now flies with the President. Proudly!*'),
    fine: msg('*Every hospital closed paid for one golden deck plate. Feeling sick? Print a new clone.'),
    product: 'medkit',
    art: '<path d="M8 62 L92 62 L84 74 L16 74 Z" fill="currentColor"/><rect x="58" y="42" width="12" height="20" fill="currentColor"/><path d="M26 30 h10 v-10 h8 v10 h10 v8 h-10 v10 h-8 v-10 h-10 Z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M20 30 L60 52" stroke="currentColor" stroke-width="3"/>',
  },
];

/** A number and its percent sign stay on one line, in every language: the space before % does not break. */
export const unbroken = (text: string) => text.replace(/ %/g, ' %');

/** The sponsors whose logos hang on the rings of the tournament (see GateKit), in the order of the ads. */
export const sponsorLogos = () => ADS.map((ad) => ad.logo);

/** Seconds a satire ad runs before the clone can boot; a bot's next clone waits as long (see Game). */
export const AD_SECONDS = 6;

/** The product each sponsor presents, in the order of the sponsors. */
export const sponsorProducts = () => ADS.map((ad) => ad.product);
