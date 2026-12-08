// with its extension: the build's config loads this file through Node as well as Vite
import type { Locale } from './i18n.ts';

/**
 * The addresses of the site's pages a search can land on, in every language, as Cloudflare Pages
 * serves the built site: `/` and `/handbook` in English, `/de` and `/handbook-de` in German (see
 * tools/seo/pages.ts, which writes them). The build points every link of a page at its address
 * in the page's language, and a page puts its translated texts back the same way, so a link
 * always leads to the canonical address in the language read, never to a `.html` file that only
 * redirects to the English one.
 */
export type SitePage = 'index' | 'about' | 'handbook' | 'radio';

/** The name of a page's file without its extension, as Cloudflare Pages serves it. */
export function stem(page: SitePage, language: Locale): string {
  if (language === 'en') return page === 'index' ? '' : page;
  return page === 'index' ? language : `${page}-${language}`;
}

/** The links of a text to the site's pages, in a language and at their final addresses. */
export function pointLinks(html: string, language: Locale): string {
  return html
    .replace(/href="(about|handbook|radio)\.html/g, (_, page: SitePage) => `href="${stem(page, language)}`)
    .replace(/href="(impressum|datenschutz)\.html/g, 'href="$1')
    .replace(/href="\.\/"/g, `href="./${stem('index', language)}"`);
}

/**
 * Where a link to a page leads from the page the Host reads: on the built site its address in the
 * language, on the dev server (which serves only the English sources) its source file.
 */
export function pageHref(page: Exclude<SitePage, 'index'>, language: Locale, built: boolean): string {
  return built ? stem(page, language) : `${page}.html`;
}
