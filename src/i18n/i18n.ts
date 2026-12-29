import { DE } from './de';
import { ES } from './es';
import { FR } from './fr';
import { pointLinks } from './links';

/**
 * The languages of the game. English is the source: every text is written in English where it
 * is used, wrapped in t() (or, where it is kept in a table and shown elsewhere, marked with
 * msg()), and the English text is the key of its translation in each catalog (de.ts, es.ts,
 * fr.ts). A text without a translation shows in English; the unit tests make sure there is none.
 * Placeholders in braces ({name}, {n}) are filled in after the translation, so a translation
 * can put them where its language wants them.
 */
export type Locale = 'en' | 'de' | 'es' | 'fr';
export const LOCALES: readonly Locale[] = ['en', 'de', 'es', 'fr'];
/** What the language switcher calls each language, in itself. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', de: 'Deutsch', es: 'Español', fr: 'Français' };

export type Catalog = Readonly<Record<string, string>>;
export const CATALOGS: Record<Exclude<Locale, 'en'>, Catalog> = { de: DE, es: ES, fr: FR };

let locale: Locale = 'en';

/** The language a Host gets: the one it chose, else the first of its browser's languages the game speaks, else English; the built site's addresses choose for it (see pageLocale). */
export function pickLocale(chosen: string | null, browser: readonly string[]): Locale {
  if (LOCALES.includes(chosen as Locale)) return chosen as Locale;
  for (const tag of browser) {
    const language = tag.slice(0, 2).toLowerCase();
    if (LOCALES.includes(language as Locale)) return language as Locale;
  }
  return 'en';
}

export const currentLocale = () => locale;

/** Where the dev server's pages, which have no address per language, take a language from: `?lang=de`. */
const LANG_PARAM = 'lang';

/**
 * The language a page speaks. On the built site every page stands at an address of its own in
 * each language (see tools/seo/pages.ts): it speaks the language of its address (`addressed`,
 * written into the page) and the English address English, whatever the browser says and whatever
 * the Host chose before, so each address has one language, as search engines ask
 * (docs/truths/seo.md, SEO-32). Only the dev server's English sources, which have no siblings,
 * take the language named in the address's query, else the browser's (see pickLocale).
 */
export function pageLocale(addressed: string | undefined, built: boolean, query: string | null, browser: readonly string[]): Locale {
  if (LOCALES.includes(addressed as Locale)) return addressed as Locale;
  return built ? 'en' : pickLocale(query, browser);
}

/** Sets the language at startup (see pageLocale); nothing about it is kept in the browser. */
export function initLocale() {
  const page = typeof document !== 'undefined';
  const query = page ? new URLSearchParams(location.search).get(LANG_PARAM) : null;
  setLocale(pageLocale(page ? document.documentElement.dataset.locale : undefined, builtSite(), query, typeof navigator === 'undefined' ? [] : navigator.languages));
  // a kept language decides nothing: the address does
  try {
    localStorage.removeItem('solartournament.language');
  } catch {
    // storage unavailable: nothing was kept either
  }
}

/**
 * The Host chooses a language: the page starts anew at its address in that language (on this
 * host, the room's code kept), on the dev server with the language in its query. Texts are put in
 * place once (the page's, the marks on the radar, the voices), so a fresh start puts them all in
 * the new language at once.
 */
export function chooseLocale(next: Locale) {
  if (next === locale) return;
  const sibling = document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${next}"]`);
  if (sibling) {
    location.assign(new URL(sibling.href).pathname + location.search + location.hash);
    return;
  }
  const query = new URLSearchParams(location.search);
  query.set(LANG_PARAM, next);
  location.assign(`${location.pathname}?${query}${location.hash}`);
}

export function setLocale(next: Locale) {
  locale = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
}

/** A text in the current language, its placeholders filled in. */
export function t(source: string, params?: Record<string, string | number>): string {
  return fill(locale === 'en' ? source : (CATALOGS[locale][source] ?? source), params);
}

/** Numbers as a language writes them, ready to fill a text's placeholders. */
export function writtenNumbers(numbers: Record<string, number>, language: Locale): Record<string, string> {
  const format = new Intl.NumberFormat(language);
  return Object.fromEntries(Object.entries(numbers).map(([name, value]) => [name, format.format(value)]));
}

/** `value` with `digits` decimals as the current language writes it: only English has a point there. A mere replacement, since the HUD asks for several a frame. */
export function decimals(value: number, digits: number): string {
  const written = value.toFixed(digits);
  return locale === 'en' ? written : written.replace('.', ',');
}

/** Marks a text for translation where it is kept (a table, a constant) and shown elsewhere through t(): it returns the text as it is. */
export const msg = (source: string) => source;

/** Fills the {placeholders} of a text. */
export function fill(text: string, params?: Record<string, string | number>): string {
  return params ? text.replace(/\{(\w+)\}/g, (all, key: string) => (key in params ? String(params[key]) : all)) : text;
}

/** Each sentence of a short text in a span the page keeps on one line where it fits (`.sentence`), so the text breaks between its sentences. */
const sentences = (text: string) =>
  text
    .split(/(?<=[.!?…])\s+/)
    .map((sentence) => `<span class="sentence">${sentence}</span>`)
    .join(' ');

/**
 * Whether the page is one of the built site, written out in every language at its own address
 * (it names its siblings, see tools/seo/pages.ts), rather than an English source on the dev server.
 */
export const builtSite = () => typeof document !== 'undefined' && document.querySelector('link[rel="alternate"][hreflang]') !== null;

/**
 * A page's fixed text as the page shows it: translated, and on the built site its links to the
 * site's pages at their addresses in the current language, as the build wrote them (see links.ts).
 */
export function pageText(key: string, params: Record<string, string | number> | undefined, built: boolean): string {
  const text = t(key, params);
  return built ? pointLinks(text, locale) : text;
}

/**
 * Translates the page's fixed texts: every element with data-i18n (its English text is the
 * key, kept in the attribute the first time), and every attribute named in data-i18n-attr.
 * Placeholders in the texts are filled from `params` (the handbook's numbers).
 */
export function translatePage(root: ParentNode = document, params?: Record<string, string | number>) {
  const built = builtSite();
  for (const element of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    // a text that runs over several lines of the page is keyed as one line, as tools/i18n collects it
    element.dataset.i18n ||= element.innerHTML.replace(/\s+/g, ' ').trim();
    const text = pageText(element.dataset.i18n, params, built);
    element.innerHTML = element.classList.contains('sentences') ? sentences(text) : text;
  }
  for (const element of root.querySelectorAll<HTMLElement>('[data-i18n-attr]')) {
    for (const name of element.dataset.i18nAttr!.split(' ')) {
      const key = `i18n${name.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase())}`;
      element.dataset[key] ||= element.getAttribute(name) ?? '';
      element.setAttribute(name, t(element.dataset[key]!));
    }
  }
}
