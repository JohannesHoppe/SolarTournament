import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { headersFile } from '../../tools/cloudflare/headers';
import { I18N_TEXT, type Language, LANGUAGES, type Page, PAGES, pageUrl, PREVIEW, PREVIEW_ALT, SITE, sitemap } from '../../tools/seo/pages';
import { shellNotFound, shellPage } from '../../tools/shell/shell';
import { pageLocale, pageText, setLocale } from '../i18n/i18n';
import { pageHref } from '../i18n/links';
import { ROOT, source, translator, written } from '../test/site';
import { appliedHeaders } from './pagesheaders';
import { ALL, type Truth } from './truth';

/** A commit for the pages' foot, as the build names the one it builds. */
const COMMIT = 'a'.repeat(40);

const NAME: Record<Language, string> = { en: 'English', de: 'German', es: 'Spanish', fr: 'French' };
/** Every page in every language, as the build writes it. */
const ALL_PAGES = () => PAGES.flatMap((page) => LANGUAGES.map((language) => ({ page, language, html: written(page, language) })));

const head = (html: string) => html.slice(0, html.indexOf('</head>'));
const meta = (html: string, property: string) => new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)"`).exec(html)?.[1];
const alternates = (html: string) => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(([, code, href]) => ({ code, href }));
const canonicals = (html: string) => [...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map(([, href]) => href);
const title = (html: string) => /<title[^>]*>([^<]*)<\/title>/.exec(html)![1];
const jsonLd = (html: string) => /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)?.[1];
const plain = (value: string) => value.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** Each page's lines of a kind, alike on every page or the first that differs. */
const alike = (lines: string[]) => (new Set(lines).size === 1 ? lines[0] : `differs: ${[...new Set(lines)].join(' / ')}`);

/**
 * The links of a text to the site's own pages that miss their final address in `language` (a
 * `.html` file, which only redirects, or a page in another language); none: `own language, final
 * addresses`. Anchors and other sites are left aside.
 */
function linksOff(html: string, language: Language): string {
  const own = (page: string) => (language === 'en' ? page : `${page}-${language}`);
  const off = [...html.matchAll(/\shref="([^"]*)"/g)]
    .map(([, href]) => href.split(/[?#]/)[0])
    .filter((href) => href && !/^[a-z]+:/.test(href))
    .filter((href) => {
      if (href.endsWith('.html')) return true;
      if (href.startsWith('./')) return href !== `./${language === 'en' ? '' : language}`;
      const page = /^(about|handbook|radio)(-[a-z]{2})?$/.exec(href)?.[1];
      return !!page && href !== own(page);
    });
  return off.length ? `off: ${[...new Set(off)].join(', ')}` : 'own language, final addresses';
}

/** The texts of the pages with a link in them, as their keys (the English text). */
const linkedTexts = () =>
  PAGES.flatMap((page) => [...source(page).matchAll(I18N_TEXT)].map((match) => match[3].replace(/\s+/g, ' ').trim())).filter((key) => key.includes('href='));

/** The page's texts as the page's own script puts them back on the built site, in a language. */
function rendered(language: Language): string {
  setLocale(language);
  try {
    return linkedTexts().map((key) => pageText(key, undefined, true)).join('\n');
  } finally {
    setLocale('en');
  }
}

export const TRUTHS: Truth[] = [
  {
    id: 'SEO-01',
    requirement: 'every language version lists itself and every other one (hreflang), with x-default',
    source: 'Google, localized versions, "Guidelines for all methods": "Each language version must list itself as well as all other language versions."',
    expected: Object.fromEntries(LANGUAGES.map((language) => [language, 'en, de, es, fr, x-default on every page'])),
    check: (variant) =>
      alike(
        PAGES.map((page) => {
          const links = alternates(written(page, variant as Language));
          const right = links.every(({ code, href }) => href === pageUrl(page, code === 'x-default' ? 'en' : (code as Language)));
          return right ? `${links.map(({ code }) => code).join(', ')} on every page` : `${page}: a link off its address`;
        }),
      ),
  },
  {
    id: 'SEO-02',
    requirement: 'return links: a page that names a sibling is named by it',
    source: 'Google, localized versions, "Common Mistakes": "Missing return links: If page X links to page Y, page Y must link back to page X."',
    expected: { [ALL]: 'every sibling names the same set' },
    check: () => {
      const sets = PAGES.map((page) => new Set(LANGUAGES.map((language) => JSON.stringify(alternates(written(page, language))))).size);
      return sets.every((size) => size === 1) ? 'every sibling names the same set' : 'the siblings differ';
    },
  },
  {
    id: 'SEO-03',
    requirement: 'alternate and canonical URLs fully qualified, with the scheme, on production',
    source:
      'Google, localized versions: "Alternate URLs must be fully-qualified, including the transport method (http/https)"; canonical: "Use absolute paths rather than relative paths with the rel="canonical" link element" (a relative one "can cause problems ... if you unintentionally allow your testing site to be crawled")',
    expected: { [ALL]: 'every one absolute, on https://solartournament.games/' },
    check: () => {
      const urls = ALL_PAGES().flatMap(({ html }) => [...alternates(html).map(({ href }) => href), ...canonicals(html)]);
      return urls.every((url) => url.startsWith(`${SITE}/`)) && SITE === 'https://solartournament.games' ? `every one absolute, on ${SITE}/` : 'a relative or foreign one';
    },
  },
  {
    id: 'SEO-04',
    requirement: 'language codes of ISO 639-1',
    source: 'Google, localized versions, "Supported language and region codes": "Only language codes listed in ISO 639-1 and region codes listed in ISO 3166-1 Alpha 2 are supported"',
    expected: { [ALL]: 'en, de, es, fr' },
    check: () => [...new Set(ALL_PAGES().flatMap(({ html }) => alternates(html).map(({ code }) => code)))].filter((code) => code !== 'x-default').join(', '),
  },
  {
    id: 'SEO-05',
    requirement: 'x-default names the page for languages no version matches',
    source: 'Google, localized versions, "Use the x-default value for unmatched languages": "This value is recommended for specifying the fallback page for users whose language settings don\'t match any of your site\'s localized versions."',
    expected: { [ALL]: 'x-default: the English page' },
    check: () =>
      ALL_PAGES().every(({ page, html }) => alternates(html).find(({ code }) => code === 'x-default')?.href === pageUrl(page, 'en')) ? 'x-default: the English page' : 'x-default elsewhere',
  },
  {
    id: 'SEO-06',
    requirement: 'the link tags inside a well-formed <head>',
    source: 'Google, localized versions, "HTML tags": "The <link> tags must be inside a well-formed <head> section of the HTML."; canonical: "The rel="canonical" link element is only accepted if it appears in the <head>"',
    expected: { [ALL]: 'inside <head>' },
    check: () => (ALL_PAGES().every(({ html }) => alternates(head(html)).length === 5 && canonicals(head(html)).length === 1 && !/<body/.test(head(html))) ? 'inside <head>' : 'outside <head>'),
  },
  {
    id: 'SEO-07',
    requirement: 'hreflang by one method; the sitemap method needs every variant as xhtml:link',
    source: 'Google, localized versions: "The three methods are equivalent from Google\'s perspective"; "Sitemap": "Each <url> element must have a child element <xhtml:link ...> that lists every alternate version of the page, including itself."',
    expected: { [ALL]: 'hreflang in the HTML; the sitemap without xhtml:link' },
    check: () => (sitemap().includes('xhtml:link') ? 'the sitemap with xhtml:link' : 'hreflang in the HTML; the sitemap without xhtml:link'),
  },
  {
    id: 'SEO-08',
    requirement: 'a sitemap in UTF-8, urlset 0.9, absolute URLs on its own host, entity-escaped, at most 50,000',
    source: 'sitemaps.org protocol: "The file itself must be UTF-8 encoded."; "This URL must begin with the protocol"; "all URLs listed in the Sitemap must ... reside on the same host as the Sitemap"; "All data values in a Sitemap must be entity-escaped"; "no more than 50,000 URLs"',
    expected: { [ALL]: 'UTF-8; urlset 0.9; 16 URLs, absolute, on solartournament.games, escaped' },
    check: () => {
      const map = sitemap();
      const urls = [...map.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, url]) => url);
      const own = urls.every((url) => new URL(url).host === 'solartournament.games' && url.startsWith('https://'));
      const escaped = urls.every((url) => !/[&<>"']/.test(url));
      return [
        map.startsWith('<?xml version="1.0" encoding="UTF-8"?>') ? 'UTF-8' : 'no encoding',
        map.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">') ? 'urlset 0.9' : 'no urlset',
        `${urls.length} URLs, ${own ? 'absolute, on solartournament.games' : 'foreign'}, ${escaped ? 'escaped' : 'unescaped'}`,
      ].join('; ');
    },
  },
  {
    id: 'SEO-09',
    requirement: 'the sitemap names the canonical URLs, and canonical and sitemap agree',
    source: 'Google, canonical: "Pick a canonical URL for each of your pages and submit them in a sitemap."; "Don\'t specify different URLs as canonical for the same page using different canonicalization techniques"',
    expected: { [ALL]: 'the sitemap is the set of canonicals' },
    check: () => {
      const listed = [...sitemap().matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, url]) => url).sort();
      const canonical = ALL_PAGES().flatMap(({ html }) => canonicals(html)).sort();
      return JSON.stringify(listed) === JSON.stringify(canonical) ? 'the sitemap is the set of canonicals' : 'they differ';
    },
  },
  {
    id: 'SEO-10',
    requirement: 'robots.txt names the sitemap',
    source: 'sitemaps.org, "Specifying the Sitemap location in your robots.txt file": "simply add the following line including the full URL to the sitemap: Sitemap: http://www.example.com/sitemap.xml"',
    expected: { [ALL]: 'Sitemap: https://solartournament.games/sitemap.xml' },
    check: () => readFileSync(resolve(ROOT, 'public/robots.txt'), 'utf8').split('\n').find((line) => line.startsWith('Sitemap:')) ?? 'missing',
  },
  {
    id: 'SEO-11',
    requirement: 'one canonical per page, in its own language',
    source: 'Google, canonical: "If you\'re using hreflang elements, make sure to specify a canonical page in the same language"',
    expected: Object.fromEntries(LANGUAGES.map((language) => [language, 'one canonical, its own language'])),
    check: (variant) =>
      PAGES.every((page) => JSON.stringify(canonicals(written(page, variant as Language))) === JSON.stringify([pageUrl(page, variant as Language)])) ? 'one canonical, its own language' : 'another canonical',
  },
  {
    id: 'SEO-12',
    requirement: "links within the site lead to the canonical URL: the page in the reader's language at its final address (static HTML)",
    source: 'Google, canonical: "When linking within your site, link to the canonical URL rather than a duplicate URL."',
    expected: Object.fromEntries(LANGUAGES.map((language) => [language, 'own language, final addresses'])),
    check: (variant) => alike(PAGES.map((page) => linksOff(written(page, variant as Language).split('<body')[1], variant as Language))),
  },
  {
    id: 'SEO-13',
    requirement: "links within the site lead to the canonical URL, also as the page's script puts its texts back (rendered DOM)",
    source: 'Google, canonical: "When linking within your site, link to the canonical URL rather than a duplicate URL."',
    expected: { ...Object.fromEntries(LANGUAGES.map((language) => [language, 'own language, final addresses'])), 'now playing: en': 'radio', 'now playing: de': 'radio-de' },
    check: (variant) => {
      if (variant.startsWith('now playing')) return pageHref('radio', variant.slice(-2) as Language, true);
      return linksOff(rendered(variant as Language), variant as Language);
    },
  },
  {
    id: 'SEO-14',
    requirement: 'a page kept out carries noindex, and robots.txt blocks nothing, so the rule can be read',
    source: 'Google, robots meta tag: "Any rule that can be used in a robots meta tag can also be specified as an X-Robots-Tag"; canonical: "Don\'t use the robots.txt file for canonicalization purposes. Google may still index URLs that are disallowed in robots.txt"',
    expected: { [ALL]: 'legal pages and 404 noindex, not in the sitemap; robots.txt disallows nothing' },
    check: () => {
      // the pages as the build's shell writes them (tools/shell/shell.ts), before Vite takes them
      const noindex = (html: string) => /<head>[\s\S]*<meta name="robots" content="noindex[^"]*">[\s\S]*<\/head>/.test(html);
      const legal = ['impressum', 'datenschutz'].every((page) => noindex(shellPage(source(page), `${page}.html`, COMMIT)));
      const findable = PAGES.some((page) => noindex(shellPage(source(page), `${page}.html`, COMMIT)));
      const notFound = noindex(shellNotFound(readFileSync(resolve(ROOT, 'public/404.html'), 'utf8'), COMMIT));
      const listed = /impressum|datenschutz|404/.test(sitemap());
      const blocked = /^Disallow:\s*\S/m.test(readFileSync(resolve(ROOT, 'public/robots.txt'), 'utf8'));
      return `${legal && notFound && !findable ? 'legal pages and 404 noindex' : findable ? 'a findable page noindex' : 'a page without noindex'}, ${listed ? 'in the sitemap' : 'not in the sitemap'}; robots.txt ${blocked ? 'disallows' : 'disallows nothing'}`;
    },
  },
  {
    id: 'SEO-15',
    requirement: 'every stage but production out of the index; production indexable',
    source: 'Google, robots meta tag: "X-Robots-Tag: noindex" instructs crawlers not to index a page; the game\'s rule (tools/seo/README.md): only production is found',
    expected: { 'production: solartournament.games': 'indexable', 'test stage: test.solartournament.games': 'noindex', 'production: solartournament.pages.dev': 'noindex' },
    check: (variant) => {
      const [branch, url] = { 'production: solartournament.games': ['stage_prod', 'https://solartournament.games/de'], 'test stage: test.solartournament.games': ['stage_test', 'https://test.solartournament.games/de'], 'production: solartournament.pages.dev': ['stage_prod', 'https://solartournament.pages.dev/de'] }[variant]!;
      return appliedHeaders(headersFile(branch), url).find(([name]) => name === 'X-Robots-Tag')?.[1] ?? 'indexable';
    },
  },
  {
    id: 'SEO-16',
    requirement: 'the four required Open Graph properties; og:url the canonical URL',
    source: 'ogp.me, "Basic Metadata": "The four required properties for every page are: og:title ... og:type ... og:image ... og:url - The canonical URL of your object"',
    expected: Object.fromEntries(LANGUAGES.map((language) => [language, 'og:title = title, og:type, og:image absolute, og:url = canonical'])),
    check: (variant) =>
      alike(
        PAGES.map((page) => {
          const html = written(page, variant as Language);
          return [
            meta(html, 'og:title') === title(html) ? 'og:title = title' : 'og:title off',
            meta(html, 'og:type') ? 'og:type' : 'no og:type',
            meta(html, 'og:image')?.startsWith('https://') ? 'og:image absolute' : 'og:image off',
            meta(html, 'og:url') === canonicals(html)[0] ? 'og:url = canonical' : 'og:url off',
          ].join(', ');
        }),
      ),
  },
  {
    id: 'SEO-17',
    requirement: 'og:locale as language_TERRITORY, og:locale:alternate the other locales',
    source: 'ogp.me, "Optional Metadata": "og:locale - The locale these tags are marked up in. Of the format language_TERRITORY."; "og:locale:alternate - An array of other locales this page is available in."',
    expected: { en: 'en_US; de_DE, es_ES, fr_FR', de: 'de_DE; en_US, es_ES, fr_FR', es: 'es_ES; en_US, de_DE, fr_FR', fr: 'fr_FR; en_US, de_DE, es_ES' },
    check: (variant) =>
      alike(
        PAGES.map((page) => {
          const html = written(page, variant as Language);
          return `${meta(html, 'og:locale')}; ${[...html.matchAll(/<meta property="og:locale:alternate" content="([^"]*)">/g)].map(([, locale]) => locale).join(', ')}`;
        }),
      ),
  },
  {
    id: 'SEO-18',
    requirement: 'og:image:width and og:image:height in pixels, as the picture is',
    source: 'ogp.me, "Structured Properties": "og:image:width - The number of pixels wide. og:image:height - The number of pixels high."',
    expected: { [ALL]: '1200 × 630, as the file' },
    check: () => {
      const file = readFileSync(resolve(ROOT, `public${PREVIEW.path}`));
      // a JPEG's size stands in its frame header (SOF0 to SOF2): height, then width
      let at = 2;
      while (at < file.length && !(file[at + 1] >= 0xc0 && file[at + 1] <= 0xc2)) at += 2 + file.readUInt16BE(at + 2);
      const [height, width] = [file.readUInt16BE(at + 5), file.readUInt16BE(at + 7)];
      const html = written('index', 'en');
      const named = `${meta(html, 'og:image:width')} × ${meta(html, 'og:image:height')}`;
      return named === `${width} × ${height}` ? `${named}, as the file` : `${named}, the file ${width} × ${height}`;
    },
  },
  {
    id: 'SEO-19',
    requirement: 'og:image:alt with every og:image, in the page\'s language',
    source: 'ogp.me, "Structured Properties": "og:image:alt - A description of what is in the image (not a caption). If the page specifies an og:image it should specify og:image:alt."',
    expected: { en: 'in English on every page', de: 'in German on every page', es: 'in Spanish on every page', fr: 'in French on every page' },
    check: (variant) => {
      const language = variant as Language;
      return alike(
        PAGES.map((page) => {
          const alt = meta(written(page, language), 'og:image:alt');
          if (!alt) return 'missing';
          const translated = plain(alt) === translator(language)(PREVIEW_ALT) && (language === 'en' || plain(alt) !== PREVIEW_ALT);
          return translated ? `in ${NAME[language]} on every page` : 'not in the page\'s language';
        }),
      );
    },
  },
  {
    id: 'SEO-20',
    requirement: 'a card type; title, description, image and its alt fall back to the Open Graph tags',
    source:
      'X Cards markup, archived (https://web.archive.org/web/20231229075931/https://developer.twitter.com/en/docs/twitter-for-websites/cards/overview/markup; the live page answers 404): "The table in this section explains the OpenGraph fallback behavior for each Twitter tag" (twitter:title → og:title, twitter:description → og:description, twitter:image → og:image, twitter:image:alt → og:image:alt)',
    expected: { [ALL]: 'summary_large_image; the rest from og:' },
    check: () =>
      alike(ALL_PAGES().map(({ html }) => `${meta(html, 'twitter:card')}; ${/name="twitter:(title|description|image)"/.test(html) ? 'twitter: tags of their own' : 'the rest from og:'}`)),
  },
  {
    id: 'SEO-21',
    requirement: 'twitter:site, the website\'s account',
    source: 'X Cards markup, archived (as SEO-20): "twitter:site @username of website. Either twitter:site or twitter:site:id is required."',
    expected: { [ALL]: '@JohannesHoppe' },
    check: () => alike(ALL_PAGES().map(({ html }) => meta(html, 'twitter:site') ?? 'missing')),
  },
  {
    id: 'SEO-22',
    requirement: 'a card title of at most 70 characters (og:title, which twitter:title falls back to)',
    source: 'X Cards markup, archived (as SEO-20): "twitter:title Title of content (max 70 characters)"',
    expected: Object.fromEntries(LANGUAGES.map((language) => [language, 'every title within 70 characters'])),
    check: (variant) => {
      const longest = Math.max(...PAGES.map((page) => title(written(page, variant as Language)).length));
      return longest <= 70 ? 'every title within 70 characters' : `a title of ${longest} characters`;
    },
  },
  {
    id: 'SEO-23',
    requirement: 'a card description of at most 200 characters',
    source: 'X Cards markup, archived (as SEO-20): "twitter:description Description of content (maximum 200 characters)"',
    expected: Object.fromEntries(LANGUAGES.map((language) => [language, 'every description within 200 characters'])),
    check: (variant) => {
      const longest = Math.max(...PAGES.map((page) => plain(meta(written(page, variant as Language), 'og:description') ?? '').length));
      return longest <= 200 ? 'every description within 200 characters' : `a description of ${longest} characters`;
    },
  },
  {
    id: 'SEO-24',
    requirement: 'a card picture under 5 MB in JPG, PNG, WEBP or GIF',
    source: 'X Cards markup, archived (as SEO-20): "Images must be less than 5MB in size. JPG, PNG, WEBP and GIF formats are supported"',
    expected: { [ALL]: 'JPEG under 5 MB' },
    check: () => {
      const file = resolve(ROOT, `public${PREVIEW.path}`);
      const jpeg = readFileSync(file).subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
      return `${jpeg ? 'JPEG' : 'not JPEG'} ${statSync(file).size < 5_000_000 ? 'under' : 'over'} 5 MB`;
    },
  },
  {
    id: 'SEO-25',
    requirement: 'a software app: its name, and offers.price 0 when it is free',
    source: 'Google, Software App structured data, "Required properties": name; offers.price "If the app is available without payment, set offers.price to 0"',
    expected: Object.fromEntries(LANGUAGES.map((language) => [language, 'name SolarTournament; price 0'])),
    check: (variant) => {
      const game = (JSON.parse(jsonLd(written('index', variant as Language))!) as { '@type': unknown; name: string; offers: { price: string } }[]).at(-1)!;
      return `name ${game.name}; price ${Number(game.offers.price)}`;
    },
  },
  {
    id: 'SEO-26',
    requirement: "a Software App rich result needs a rating or a review",
    source:
      'Google, Software App structured data, "Rating or review": "You must include one of the following properties: aggregateRating ... review"; the game\'s rule (tools/seo/README.md): "Nothing here claims a rating: Google shows a rich result for an app only with real ones."',
    expected: { [ALL]: 'no rating claimed, no rich result' },
    check: () => (/aggregateRating|ratingValue|"review"/.test(written('index', 'en')) ? 'a rating claimed' : 'no rating claimed, no rich result'),
  },
  {
    id: 'SEO-27',
    requirement: 'applicationCategory of the supported list, and operatingSystem',
    source: 'Google, Software App structured data, "Recommended properties": applicationCategory "The value must be a supported app type" (GameApplication among them); operatingSystem',
    expected: { [ALL]: 'GameApplication; Any (web browser)' },
    check: () => {
      const game = (JSON.parse(jsonLd(written('index', 'en'))!) as { applicationCategory: string; operatingSystem: string }[]).at(-1)!;
      return `${game.applicationCategory}; ${game.operatingSystem}`;
    },
  },
  {
    id: 'SEO-28',
    requirement: 'VideoGame co-typed with another app type',
    source: 'Google, Software App structured data, "Extended properties for app subtypes": "Google doesn\'t show a rich result for Software Apps that only have the VideoGame type ... co-type the VideoGame type with another type."',
    expected: { [ALL]: 'VideoGame, WebApplication' },
    check: () => alike(LANGUAGES.map((language) => ((JSON.parse(jsonLd(written('index', language))!) as { '@type': string[] }[]).at(-1)!['@type']).join(', '))),
  },
  {
    id: 'SEO-29',
    requirement: 'WebSite structured data only on the home page at the domain\'s root, its url the canonical home page',
    source: 'Google, site names, "Technical guidelines": "The WebSite structured data must be on the home page of the site. By home page, we mean the domain or subdomain level root URI"; url: "Set this to the canonical home page"',
    expected: { 'home: en': 'WebSite at https://solartournament.games/, VideoGame', 'home: de': 'VideoGame', 'home: es': 'VideoGame', 'home: fr': 'VideoGame', 'about, handbook, radio': 'none' },
    check: (variant) => {
      if (variant === 'about, handbook, radio') return (['about', 'handbook', 'radio'] as Page[]).some((page) => LANGUAGES.some((language) => jsonLd(written(page, language)))) ? 'structured data' : 'none';
      const data = JSON.parse(jsonLd(written('index', variant.slice(-2) as Language))!) as { '@type': string | string[]; url: string }[];
      return data.map((entry) => (entry['@type'] === 'WebSite' ? `WebSite at ${entry.url}` : [entry['@type']].flat()[0])).join(', ');
    },
  },
  {
    id: 'SEO-30',
    requirement: 'the JSON-LD stays one parseable script',
    source: "UNBELEGT: Google's general structured data guidelines were not read; a script's text ends at the first </script>, so the build writes < escaped",
    expected: { [ALL]: 'parses on every home page' },
    check: () => {
      try {
        for (const language of LANGUAGES) JSON.parse(jsonLd(written('index', language))!);
        return 'parses on every home page';
      } catch {
        return 'broken';
      }
    },
  },
  {
    id: 'SEO-31',
    requirement: 'the site name alike in WebSite, og:site_name and the home page\'s title',
    source: 'Google, site names: "Make sure whatever you use as the site name in structured data is consistent with how you refer to your site in other sources on your home page" (it names og:site_name and <title>)',
    expected: { [ALL]: 'SolarTournament in all three' },
    check: () => {
      const html = written('index', 'en');
      const site = (JSON.parse(jsonLd(html)!) as { name: string }[])[0].name;
      return site === meta(html, 'og:site_name') && title(html).startsWith(`${site}:`) ? `${site} in all three` : 'names differ';
    },
  },
  {
    id: 'SEO-32',
    requirement: 'a URL of its own per language, each address speaking its one language whatever the browser or an earlier choice',
    source:
      'Google, managing multi-regional sites: "Google recommends using different URLs for each language version of a page rather than using cookies or browser settings to adjust the content language on the page." (Google\'s crawler reads each language at its own URL; the English one in English)',
    expected: {
      'a page in its language (/de), browser in French': 'de',
      'English address, English browser': 'en',
      'English address, browser in German': 'en',
      'English address after a visit to /de': 'en',
      'dev server source, ?lang=fr': 'fr',
    },
    check: (variant) => {
      const addressed = variant.startsWith('a page in its language') ? /data-locale="(\w+)"/.exec(written('index', 'de'))?.[1] : undefined;
      const browser = variant.includes('French') ? ['fr-FR'] : variant.includes('browser in German') || variant.includes('/de') ? ['de-DE', 'en'] : ['en-US'];
      const dev = variant.startsWith('dev server');
      return pageLocale(addressed, !dev, dev ? 'fr' : null, browser);
    },
  },
  {
    id: 'SEO-33',
    requirement: 'no automatic redirect to another language version',
    source: 'Google, managing multi-regional sites: "Avoid automatically redirecting users from one language version of a site to a different language version of a site."',
    expected: { [ALL]: 'external' },
    external: 'what a page does at load shows only in a browser; the game moves to another language address only when the Host picks a language (chooseLocale in src/i18n/i18n.ts), never by itself',
  },
  {
    id: 'SEO-34',
    requirement: 'JavaScript never changes the canonical link',
    source: 'Google, canonical: "specify the canonical URL in the HTML source code and make sure that JavaScript doesn\'t change the canonical link element"',
    expected: { [ALL]: 'external' },
    external: 'what the scripts do to a head shows only in a browser; the canonical is written by the build (tools/seo/pages.ts) and no script of the game writes a link element (chooseLocale only reads the hreflang links)',
  },
  {
    id: 'SEO-35',
    requirement: 'duplicate addresses (.html, a trailing slash) redirect to the canonical one',
    source: 'Google, canonical: "Redirects: A strong signal that the target of the redirect should become canonical."; "use redirects to send traffic from the other URLs to your preferred URL"',
    expected: { [ALL]: 'external' },
    external: 'Cloudflare Pages answers /index.html, /de.html, /about.html and /de/ with 308 to the clean address (observed 2026-12-08); no code of the game does it',
  },
  {
    id: 'SEO-36',
    requirement: 'title and description in the page\'s language',
    source: "UNBELEGT as an external rule: the game's own (CLAUDE.md, \"Search engines\"): a page found in a language speaks it",
    expected: { de: 'translated', es: 'translated', fr: 'translated' },
    check: (variant) =>
      PAGES.every((page) => {
        const html = written(page, variant as Language);
        return title(html) !== title(source(page)) && meta(html, 'description') !== meta(source(page), 'description');
      })
        ? 'translated'
        : 'English left',
  },
];
