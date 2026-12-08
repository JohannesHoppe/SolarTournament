import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Language, localizePage, type Page } from '../../tools/seo/pages';
import { HANDBOOK_NUMBERS } from '../handbook/numbers';
import { CATALOGS, writtenNumbers } from '../i18n/i18n';

/** The repository's root. */
export const ROOT = resolve(import.meta.dirname, '../..');

/** A page's source, as the repository holds it (`index`, `about`, `impressum`, …). */
export const source = (page: string) => readFileSync(resolve(ROOT, `${page}.html`), 'utf8');

/** A text in a language, as the build translates it. */
export const translator = (language: Language) => (text: string) => (language === 'en' ? text : (CATALOGS[language][text] ?? text));

/** A page as the build writes it out in a language (tools/seo/pages.ts), from its source. */
export const written = (page: Page, language: Language) =>
  localizePage(source(page), page, language, translator(language), page === 'handbook' ? writtenNumbers(HANDBOOK_NUMBERS, language) : {});
