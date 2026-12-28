import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { deployedCommit, licensedPage, sourceAt } from '../../tools/licenses/footer';
import { NOTICES_FILE, shippedPackages, thirdPartyNotices } from '../../tools/licenses/notices';
import { CLONE, COMPUTER_VOICE } from '../../tools/voice/nicole';
import { ALL, type Truth } from './truth';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
/** The hash git gives a file's bytes, the one GitHub lists for the upstream file. */
const gitBlob = (file: string) => {
  const bytes = readFileSync(join(ROOT, file));
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
};

/** The fonts the sponsors' names are drawn with: their files in tools/logos/fonts and the git blobs of google/fonts. */
const LETTERING_FONTS: Record<string, readonly [file: string, blob: string]> = {
  Audiowide: ['Audiowide-Regular.ttf', '8b50bedc0f99bcfcb5686a3dbeb5b51d1c0190d5'],
  Bungee: ['Bungee-Regular.ttf', '59dfddc539f9ebbaf5134c7b272970d88aba0ba9'],
  Cinzel: ['Cinzel[wght].ttf', 'd218a0b9c8879fd5a708872cc0ef357e507b35ca'],
  Comfortaa: ['Comfortaa[wght].ttf', '8b8e5f81bf740a8154bb6cd9f4eee5ac4bda6b18'],
  Monoton: ['Monoton-Regular.ttf', '944605ab00a53341dc7d38d3c63ddfad418c0058'],
  Nunito: ['Nunito[wght].ttf', '2ec1f4b0676c83ef33049db87b311171699e9192'],
  Oswald: ['Oswald[wght].ttf', 'd1a3b9cb1325bf20b3a06ef9849d21c411212a3b'],
  Oxanium: ['Oxanium[wght].ttf', 'ead485c7bf517197db91ef657614ac37d8007775'],
  'Rozha One': ['RozhaOne-Regular.ttf', '5286ff2b047f41783d294c8a32ff355d014e3b21'],
  Shrikhand: ['Shrikhand-Regular.ttf', 'e52b55e45676ec8ad4a78a8dc798a6e0155932bf'],
  Staatliches: ['Staatliches-Regular.ttf', '9795b3a5734975b4d88fb24b2e3661f52ab1e498'],
  Yellowtail: ['Yellowtail-Regular.ttf', '08bd0efc03dc0238d0e85e311c460746d54868a5'],
};

/** A commit to build the pages for, so the table reads the same whatever HEAD is. */
const SAMPLE_COMMIT = '0123456789abcdef0123456789abcdef01234567';

/** The pages every visitor can reach, by the name the build gives them, and their source. */
const PAGES: Record<string, string> = {
  index: 'index.html',
  radio: 'radio.html',
  handbook: 'handbook.html',
  about: 'about.html',
  impressum: 'impressum.html',
  datenschutz: 'datenschutz.html',
  '404': 'public/404.html',
};
/** A page's foot as the build writes it. */
const built = (page: string) => licensedPage(read(PAGES[page]), page, SAMPLE_COMMIT);

/** An item of the about page's credits (`data-credit`), its markup as one line. */
function credit(key: string): string {
  const match = new RegExp(`<li data-credit="${key}"[^>]*>([\\s\\S]*?)</li>`).exec(read('about.html'));
  return match ? match[1].replace(/\s+/g, ' ').trim() : '';
}

/** The words a text must hold, joined as the table writes them, or the first it lacks. */
function holds(text: string, ...phrases: string[]): string {
  const missing = phrases.find((phrase) => !text.includes(phrase));
  return missing === undefined ? phrases.join(', ') : `missing: ${missing}`;
}

/** The link to `url` in a markup or Markdown text, as `<words> <url>`. */
function link(text: string, url: string): string {
  const html = new RegExp(`<a href="${url.replace(/[.?]/g, '\\$&')}">([^<]*)</a>`).exec(text);
  const markdown = new RegExp(`\\[([^\\]]*)\\]\\(${url.replace(/[.?()]/g, '\\$&')}\\)`).exec(text);
  const words = html?.[1] ?? markdown?.[1];
  return words === undefined ? `no link to ${url}` : `${words} <${url}>`;
}

/** A row of the planets' README, by its file. */
const planetRow = (file: string) => read('public/assets/planets/README.md').split('\n').find((line) => line.startsWith(`| \`${file}\``)) ?? '';
/** The README's paragraph of the License section that starts with `**<title>`. */
const licenseParagraph = (title: string) => read('README.md').split('\n').find((line) => line.startsWith(`**${title}`)) ?? '';

/** One row checked in the repository's docs and on the site's credits alike. */
const docsAndSite = (repository: () => string, key: string, ...phrases: string[]) => (variant: string) =>
  variant === 'repository' ? holds(repository(), ...phrases) : holds(credit(key), ...phrases);

/** The JavaScript the build makes of our notice's code and three.js, with the comments vite.config.ts keeps for the page's chunks or the workers. */
const bundles = new Map<string, Promise<string>>();
function bundled(variant: string): Promise<string> {
  if (!bundles.has(variant)) bundles.set(variant, bundle(variant));
  return bundles.get(variant)!;
}
async function bundle(variant: string): Promise<string> {
  const { build, resolveConfig } = await import('vite');
  const config = await resolveConfig({ configFile: join(ROOT, 'vite.config.ts'), logLevel: 'silent' }, 'build');
  const output = variant === 'workers' ? config.worker.rolldownOptions.output : config.build.rolldownOptions.output;
  const comments = (Array.isArray(output) ? output[0] : output)?.comments;
  const result = await build({
    configFile: false,
    root: ROOT,
    logLevel: 'silent',
    build: {
      write: false,
      minify: true,
      lib: { entry: { detmath: join(ROOT, 'src/detmath.ts'), three: join(ROOT, 'node_modules/three/build/three.module.js') }, formats: ['es'] },
      rolldownOptions: { output: { comments } },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]) as { output: { type: string; code?: string }[] }[];
  return outputs.flatMap((r) => r.output.map((chunk) => chunk.code ?? '')).join('\n');
}

/** A notice in the shipped JavaScript or in the notices file. */
async function shipsNotice(variant: string, needle: string | readonly string[], name: string): Promise<string> {
  const text = variant === 'third-party notices' ? thirdPartyNotices(ROOT) : await bundled(variant);
  return (typeof needle === 'string' ? [needle] : needle).every((one) => text.includes(one)) ? `${name} notice kept` : `${name} notice lost`;
}

/** The three notices fdlibm's files carry, each as its first line is written there (src/detmath.ts quotes them whole). */
const FDLIBM_NOTICES = [
  'Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.',
  'Developed at SunPro, a Sun Microsystems, Inc. business.',
  'Developed at SunSoft, a Sun Microsystems, Inc. business.',
  'Copyright (C) 2004 by Sun Microsystems, Inc. All rights reserved.',
  'software is freely granted, provided that this notice',
];

/** Licenses the AGPL takes code under and that allow relicensing (CLAUDE.md, "License"). */
const COMPATIBLE = new Set(['MIT', '0BSD', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0']);

const PACKAGES = {
  three: 'MIT',
  tone: 'MIT',
  trystero: 'MIT',
  nipplejs: 'MIT',
  'standardized-audio-context': 'MIT',
  'automation-events': 'MIT',
  '@babel/runtime': 'MIT',
  tslib: '0BSD',
  '@trystero-p2p/core': 'MIT',
  '@trystero-p2p/nostr': 'MIT',
  '@noble/secp256k1': 'MIT',
};

const perPage = (expected: string) => Object.fromEntries(Object.keys(PAGES).map((page) => [page, expected]));

export const TRUTHS: Truth[] = [
  {
    id: 'LIC-01',
    requirement: 'Saturn and its ring (CC BY 4.0): the creator named and the material linked, on the site itself',
    source: 'CC BY 4.0 §3(a)(1)(A)(i) "identification of the creator(s)", (v) "a URI or hyperlink to the Licensed Material"',
    expected: { repository: 'Solar System Scope <https://www.solarsystemscope.com/textures/>', site: 'Solar System Scope <https://www.solarsystemscope.com/textures/>' },
    check: (variant) => link(variant === 'repository' ? planetRow('saturn-2k.jpg') : credit('saturn'), 'https://www.solarsystemscope.com/textures/'),
  },
  {
    id: 'LIC-02',
    requirement: 'Saturn and its ring (CC BY 4.0): what was changed',
    source: 'CC BY 4.0 §3(a)(1)(B) "indicate if You modified the Licensed Material"',
    expected: { repository: 'scaled down, brightened by 1.6', site: 'Changed: scaled down, brightened' },
    check: (variant) =>
      variant === 'repository' ? holds(planetRow('saturn-2k.jpg') + planetRow('saturn-ring.png'), 'scaled down', 'brightened by 1.6') : holds(credit('saturn'), 'Changed: scaled down', 'brightened'),
  },
  {
    id: 'LIC-03',
    requirement: 'Saturn and its ring: the license named and linked',
    source: 'CC BY 4.0 §3(a)(1)(C) "indicate the Licensed Material is licensed under this Public License, and include the text of, or the URI or hyperlink to, this Public License"',
    expected: { repository: 'CC BY 4.0 <https://creativecommons.org/licenses/by/4.0/>', site: 'CC BY 4.0 <https://creativecommons.org/licenses/by/4.0/>' },
    check: (variant) => link(variant === 'repository' ? planetRow('saturn-2k.jpg') : credit('saturn'), 'https://creativecommons.org/licenses/by/4.0/'),
  },
  {
    id: 'LIC-04',
    requirement: "Saturn and its ring: the licensor's copyright and disclaimer notices kept, if it supplied any",
    source: 'CC BY 4.0 §3(a)(1)(A)(ii), (iv), "if it is supplied by the Licensor"',
    expected: { [ALL]: 'external' },
    external: 'the textures page supplies none (read); the download archive was not read (UNBELEGT), checked by hand when the maps are fetched again',
  },
  {
    id: 'LIC-05',
    requirement: 'Earth (NASA Earth Observatory): NASA acknowledged as the source, on the site itself',
    source: 'https://www.nasa.gov/nasa-brand-center/images-and-media/: "NASA should be acknowledged as the source of the material."',
    expected: { repository: 'credit NASA Earth Observatory', site: 'credit NASA Earth Observatory' },
    check: docsAndSite(() => planetRow('earth-2k.jpg') + planetRow('earth-day-2k.jpg'), 'earth', 'credit NASA Earth Observatory'),
  },
  {
    id: 'LIC-06',
    requirement: "Jupiter (PIA07782): the caption's credit line used with the image, on the site itself",
    source: 'https://www.jpl.nasa.gov/jpl-image-use-policy/: "to use a credit line in connection with images. Unless otherwise noted in the caption information ..."; PIA07782: "Credits: NASA/JPL/Space Science Institute"',
    expected: { repository: 'credit NASA/JPL/Space Science Institute', site: 'credit NASA/JPL/Space Science Institute' },
    check: docsAndSite(() => planetRow('giant-2k.jpg'), 'jupiter', 'credit NASA/JPL/Space Science Institute'),
  },
  {
    id: 'LIC-07',
    requirement: 'The ground of Psyche and Vesta (LROC): the credit tag the LROC terms ask for',
    source: 'https://lroc.im-ldi.com/about/terms: "credit LROC images with the text tag NASA/GSFC/Intuitive Machines"',
    expected: { repository: 'NASA/GSFC/Intuitive Machines', site: 'NASA/GSFC/Intuitive Machines' },
    check: docsAndSite(() => read('public/assets/psyche/README.md') + licenseParagraph('The ground of Psyche'), 'lroc', 'NASA/GSFC/Intuitive Machines'),
  },
  {
    id: 'LIC-08',
    requirement: 'Mars (USGS Viking mosaic): public domain, its maker named',
    source: 'https://astrogeology.usgs.gov/search/map/mars_viking_global_color_mosaic_925m: "Access Constraints public domain ... Use Constraints None"',
    expected: { repository: 'USGS Astrogeology Science Center, public domain', site: 'USGS Astrogeology Science Center, public domain' },
    check: docsAndSite(() => planetRow('mars-2k.jpg'), 'mars', 'USGS Astrogeology Science Center', 'public domain'),
  },
  {
    id: 'LIC-09',
    requirement: 'Michroma (OFL): every copy of the font with its copyright notice and the license',
    source: 'public/assets/fonts/OFL-michroma.txt, condition 2: "provided that each copy contains the above copyright notice and this license"',
    expected: { [ALL]: 'Michroma-Regular.ttf with OFL-michroma.txt' },
    check: () =>
      existsSync(join(ROOT, 'public/assets/fonts/Michroma-Regular.ttf')) && read('public/assets/fonts/OFL-michroma.txt').startsWith('Copyright 2011 The Michroma Project Authors') && read('public/assets/fonts/OFL-michroma.txt').includes('SIL Open Font License, Version 1.1')
        ? 'Michroma-Regular.ttf with OFL-michroma.txt'
        : 'font without its license',
  },
  {
    id: 'LIC-10',
    requirement: 'Michroma (OFL): the font shipped unmodified, so no Reserved Font Name question arises',
    source: 'OFL-michroma.txt conditions 1 and 3; upstream google/fonts ofl/michroma/Michroma-Regular.ttf, git blob 59e8c534349962143f45b48152f80524fe9045bc',
    expected: { [ALL]: '59e8c534349962143f45b48152f80524fe9045bc' },
    check: () => gitBlob('public/assets/fonts/Michroma-Regular.ttf'),
  },
  {
    id: 'LIC-11',
    requirement: 'CC0 works: no duty, credited all the same',
    source: 'Freesound 130568, Openclipart 282180, Quaternius pack page and MakeHuman LICENSE.md: CC0 1.0',
    expected: { rooms: 'Freesound, CC0', thunder: 'Freesound, CC0', crowd: 'benfree, CC0', eagle: 'GDJ, CC0', people: 'MakeHuman, Quaternius, CC0' },
    check: (variant) => ({ rooms: () => holds(credit('rooms'), 'Freesound', 'CC0'), thunder: () => holds(credit('thunder'), 'Freesound', 'CC0'), crowd: () => holds(credit('crowd'), 'benfree', 'CC0'), eagle: () => holds(credit('eagle'), 'GDJ', 'CC0'), people: () => holds(credit('people'), 'MakeHuman', 'Quaternius', 'CC0') })[variant]!(),
  },
  {
    id: 'LIC-12',
    requirement: 'Yale Bright Star Catalogue: its authors and NASA HEASARC named; its legal status claimed nowhere it is not settled',
    source:
      'https://data.nasa.gov/dataset/bright-star-catalog: license "https://www.usa.gov/government-works"; HEASARC, "A Note on Licensing": "does not own the copyright … It is possible that Yale University Observatory and/or the authors … still retain the copyright" (the two disagree: the question stays open for Johannes, docs/truths/sky.md SKY-01)',
    expected: { repository: 'Hoffleit, HEASARC, government works', site: 'Hoffleit, HEASARC, no status claimed' },
    check: (variant) => {
      if (variant === 'repository') return holds(read('public/assets/sky/README.md'), 'Hoffleit', 'HEASARC', 'government works');
      const text = credit('stars');
      const named = holds(text, 'Hoffleit', 'HEASARC');
      return /government|public domain/i.test(text) ? `${named}, a status claimed` : `${named}, no status claimed`;
    },
  },
  {
    id: 'LIC-13',
    requirement: "fdlibm: Sun's notices preserved word for word, each of the three its files carry, in every copy of the code built after them",
    source:
      'FreeBSD lib/msun/src (s_atan.c, e_log.c, e_exp.c …) and musl src/math, e.g.: "Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved. Developed at SunPro, a Sun Microsystems, Inc. business. Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice is preserved."; the same "Developed at SunSoft"; and "Copyright (C) 2004 by Sun Microsystems, Inc. All rights reserved. Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice is preserved."',
    expected: { 'page chunks': 'fdlibm notice kept', workers: 'fdlibm notice kept', 'third-party notices': 'fdlibm notice kept' },
    check: (variant) => shipsNotice(variant, FDLIBM_NOTICES, 'fdlibm'),
  },
  {
    id: 'LIC-14',
    requirement: "musl (MIT): its copyright and permission notice in all copies",
    source: 'src/detmath.ts, quoting musl\'s MIT license: "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software."',
    expected: { 'page chunks': 'musl notice kept', workers: 'musl notice kept', 'third-party notices': 'musl notice kept' },
    check: (variant) => shipsNotice(variant, 'Rich Felker', 'musl'),
  },
  {
    id: 'LIC-15',
    requirement: 'every npm package bundled: its license and license text shipped with the site',
    source: 'MIT: "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software"; node_modules/<package>/package.json "license"',
    expected: Object.fromEntries(Object.entries(PACKAGES).map(([name, license]) => [name, `${license}, notice shipped`])),
    check: (variant) => {
      const pkg = shippedPackages(ROOT).find((p) => p.name === variant);
      if (!pkg) return 'not shipped';
      const notices = thirdPartyNotices(ROOT);
      return `${pkg.license}, ${notices.includes(`${pkg.name} ${pkg.version} (${pkg.license})\n\n${pkg.text}`) && /copyright/i.test(pkg.text) ? 'notice shipped' : 'notice missing'}`;
    },
  },
  {
    id: 'LIC-16',
    requirement: 'every dependency the site ships compatible with the AGPL and allowing relicensing',
    source: 'CLAUDE.md, License: "New dependencies must be compatible with the AGPL"; "Code from outside ... only enters under a license that allows relicensing"',
    expected: { [ALL]: 'all compatible' },
    check: () => {
      const other = shippedPackages(ROOT).filter((p) => !COMPATIBLE.has(p.license));
      return other.length ? `incompatible: ${other.map((p) => `${p.name} (${p.license})`).join(', ')}` : 'all compatible';
    },
  },
  {
    id: 'LIC-17',
    requirement: 'AGPL § 13: every page offers the Corresponding Source of the very version it runs',
    source: 'LICENSE § 13: "your modified version must prominently offer all users interacting with it remotely through a computer network ... an opportunity to receive the Corresponding Source of your version"',
    expected: { ...perPage('https://github.com/JohannesHoppe/SolarTournament/tree/<commit>'), 'Cloudflare build': 'CF_PAGES_COMMIT_SHA', 'other build': 'git HEAD' },
    check: (variant) => {
      if (variant === 'Cloudflare build') return deployedCommit({ CF_PAGES_COMMIT_SHA: SAMPLE_COMMIT }) === SAMPLE_COMMIT ? 'CF_PAGES_COMMIT_SHA' : 'another commit';
      if (variant === 'other build') return deployedCommit({}, ROOT) === execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim() ? 'git HEAD' : 'another commit';
      const all = [...built(variant).matchAll(/href="(https:\/\/github\.com\/JohannesHoppe\/SolarTournament[^"]*)"/g)].map((m) => m[1]);
      // the license's name links its text at the same commit; every other link is the source's
      const license = all.filter((href) => href.endsWith('/LICENSE'));
      const links = all.filter((href) => !href.endsWith('/LICENSE'));
      const pinned = links.filter((href) => href === sourceAt(SAMPLE_COMMIT));
      const licensed = license.length > 0 && license.every((href) => href === `https://github.com/JohannesHoppe/SolarTournament/blob/${SAMPLE_COMMIT}/LICENSE`);
      return licensed && pinned.length && pinned.length === links.length ? sourceAt('<commit>') : `source links: ${all.join(' ') || 'none'}`;
    },
  },
  {
    id: 'LIC-18',
    requirement: 'AGPL § 13: the Corresponding Source complete (Pages Functions, the build\'s tools and inputs)',
    source: 'LICENSE § 13 and § 1 ("Corresponding Source" ... "all the source code needed to generate, install, and ... run the object code")',
    expected: { [ALL]: 'external' },
    external: 'what Cloudflare builds against what the public repository and the release voice-nicole hold is a judgment over the whole build; checked by hand when the build takes a new input',
  },
  {
    id: 'LIC-19',
    requirement: 'the voice tools named as used: Kokoro in the ONNX conversion the tool loads, Chatterbox, eSpeak NG',
    source: 'Hugging Face onnx-community/Kokoro-82M-v1.0-ONNX (license apache-2.0); tools/voice/nicole.ts COMPUTER_VOICE.model and CLONE.code',
    expected: { repository: 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX, https://github.com/resemble-ai/chatterbox', site: 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX, https://github.com/resemble-ai/chatterbox, eSpeak NG' },
    check: (variant) => {
      const kokoro = `https://huggingface.co/${COMPUTER_VOICE.model}`;
      const chatterbox = CLONE.code.replace(/^git\+/, '').replace(/@[0-9a-f]+$/, '');
      return variant === 'repository' ? holds(licenseParagraph('Voices'), kokoro, chatterbox) : holds(credit('voices'), kokoro, chatterbox, 'eSpeak NG');
    },
  },
  {
    id: 'LIC-20',
    requirement: '§ 5 (1) Nr. 1 DDG: name and address of establishment',
    source: 'https://www.gesetze-im-internet.de/ddg/__5.html (1) Nr. 1: "den Namen und die Anschrift, unter der sie niedergelassen sind"',
    expected: { [ALL]: 'HAUS HOPPE – ITS, Johannes Hoppe, Feilgasse 5F, 69181 Leimen-Gauangelloch' },
    check: () => holds(read('impressum.html'), 'HAUS HOPPE – ITS', 'Johannes Hoppe', 'Feilgasse 5F', '69181 Leimen-Gauangelloch'),
  },
  {
    id: 'LIC-21',
    requirement: '§ 5 (1) Nr. 2 DDG: the e-mail address readable, also without JavaScript (out of Cloudflare\'s obfuscation)',
    source: 'https://www.gesetze-im-internet.de/ddg/__5.html (1) Nr. 2: "Angaben, die eine schnelle elektronische Kontaktaufnahme und eine unmittelbare Kommunikation mit ihnen ermöglichen, einschließlich der Adresse für die elektronische Post"; https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/: "Add the following comment in the page HTML code: <!--email_off-->contact@example.com<!--/email_off-->"',
    expected: { [ALL]: 'support@haushoppe-its.de, kept from obfuscation' },
    check: () => {
      const html = read('impressum.html');
      const kept = [...html.matchAll(/<!--email_off-->([\s\S]*?)<!--\/email_off-->/g)].map((m) => m[1]).join(' ');
      const outside = html.replace(/<!--email_off-->[\s\S]*?<!--\/email_off-->/g, '');
      const address = /mailto:([^"]+)"/.exec(kept)?.[1];
      return address && !outside.includes('mailto:') ? `${address}, kept from obfuscation` : 'an address Cloudflare obfuscates';
    },
  },
  {
    id: 'LIC-22',
    requirement: '§ 5 (1) Nr. 4 DDG: the register and its number, where the provider is entered in one',
    source: 'https://www.gesetze-im-internet.de/ddg/__5.html (1) Nr. 4: "die Angabe des Handelsregisters oder ähnlicher Register, in das sie eingetragen sind, und die entsprechende Registernummer"',
    expected: { [ALL]: 'external' },
    external: 'whether HAUS HOPPE – ITS is entered in a register is Johannes\' to answer (UNBELEGT); the Impressum names none',
  },
  {
    id: 'LIC-23',
    requirement: '§ 5 (1) Nr. 6 DDG: the VAT identification number',
    source: 'https://www.gesetze-im-internet.de/ddg/__5.html (1) Nr. 6: "in Fällen, in denen sie eine Umsatzsteueridentifikationsnummer nach § 27a Absatz 1 Satz 1, 2 oder 3 des Umsatzsteuergesetzes ... besitzen, die Angabe dieser Nummer"',
    expected: { [ALL]: 'USt-IdNr. gemäß § 27a UStG: DE 814631089' },
    check: () => holds(read('impressum.html'), 'USt-IdNr. gemäß § 27a UStG: DE 814631089'),
  },
  {
    id: 'LIC-24',
    requirement: '§ 5 (1) DDG: the Impressum directly reachable from every page',
    source: 'https://www.gesetze-im-internet.de/ddg/__5.html (1): "folgende Informationen, die leicht erkennbar und unmittelbar erreichbar sein müssen, ständig verfügbar zu halten"',
    expected: perPage('Impressum linked'),
    check: (variant) => (variant === 'impressum' || /href="\/?impressum(\.html)?"/.test(built(variant)) ? 'Impressum linked' : 'no Impressum'),
  },
  {
    id: 'LIC-25',
    requirement: 'the docs name every third-party asset with its license, their summaries agreeing with their entries',
    source: 'CLAUDE.md, License: "Third-party assets only enter the repo with a clarified license, named in the README"',
    expected: { [ALL]: 'external' },
    external: 'the wording of one doc against another; checked by hand with every asset added (the site\'s credits are checked in code, rows LIC-01 to LIC-12)',
  },
  {
    id: 'LIC-26',
    requirement: "Johannes' ship models and drive sprites not licensed",
    source: 'UNBELEGT as an outside source: the project\'s own decision (README, License, "Ships")',
    expected: { [ALL]: 'external' },
    external: 'a decision of the project, no rule of a source; the README and the asset folders say it',
  },
  {
    id: 'LIC-28',
    requirement: 'Saturn: the creator named as the licensor asks',
    source: 'CC BY 4.0 §3(a)(1)(A)(i) "in any reasonable manner requested by the Licensor"; https://www.solarsystemscope.com/textures/ asks for no form: "Distributed under Attribution 4.0 International license"',
    expected: { [ALL]: 'Solar System Scope' },
    check: () => holds(credit('saturn'), 'Solar System Scope'),
  },
  {
    id: 'LIC-29',
    requirement: '§ 5 DDG binds a business service offered as a rule for pay; a free game may not fall under it',
    source: 'https://www.gesetze-im-internet.de/ddg/__5.html (1): "Diensteanbieter haben für geschäftsmäßige, in der Regel gegen Entgelt angebotene digitale Dienste"',
    expected: { [ALL]: 'external' },
    external: 'a legal judgment; the Impressum gives every detail all the same',
  },
  {
    id: 'LIC-30',
    requirement: 'consumer dispute statement (§ 36 VSBG) and who is responsible for the content (§ 18 (2) MStV)',
    source: 'UNBELEGT: neither VSBG § 36 nor MStV § 18 was read',
    expected: { [ALL]: 'external' },
    external: 'both sources unread (UNBELEGT); the Impressum carries both statements, checked by hand',
  },
  {
    id: 'LIC-31',
    requirement: 'the voice tools (espeak-ng GPL-3.0, Kokoro, Chatterbox) never shipped, only their output',
    source:
      'https://www.gnu.org/licenses/gpl-faq.en.html#WhatCaseIsOutputGPL: "The output of a program is not, in general, covered by the copyright on the code of the program. … The exception would be when the program displays a full screen of text and/or art that comes from the program. Then the copyright on that text and/or art covers the output. Programs that output audio, such as video games, would also fit into this exception." espeak-ng builds recorded samples of its own (phsource/ufric/*.wav, GPL-3.0) into its speech, so the voice files carry GPL-3.0 sounds (see LIC-38)',
    expected: { [ALL]: 'no voice tool shipped' },
    check: () => {
      const tools = shippedPackages(ROOT).filter((p) => /espeak|kokoro|onnx|transformers|phonemizer/i.test(p.name));
      return tools.length ? `shipped: ${tools.map((p) => p.name).join(', ')}` : 'no voice tool shipped';
    },
  },
  {
    id: 'LIC-38',
    requirement:
      'the voice files, which carry eSpeak NG’s recorded sounds, go out under the GPL 3.0 or later: their license named with its full text, their Corresponding Source pointed to, on the site and in the notices; the game’s code apart',
    source:
      'eSpeak NG README: "released under the GPL version 3 or later"; phsource/phonemes plays its recorded sounds (e.g. phoneme s: WAV(ufric/s)) and wavegen.c copies them into the output (WCMD_WAVE → PlayWave), in the Klatt voices (robosoft) too; GPL-3.0 §4–6 (license notice, the license\'s text, Corresponding Source of what is conveyed) and §5 last paragraph ("Inclusion of a covered work in an aggregate does not cause this License to apply to the other parts of the aggregate")',
    expected: { credits: 'GPL 3.0 or later, source named', notices: 'GPL 3.0 or later, full text, source named' },
    check: (variant) => {
      if (variant === 'credits') return holds(credit('voices'), 'GPL 3.0 or later', "the game's source code", "eSpeak NG's").replace(/, the game's source code, eSpeak NG's$/, ', source named');
      const notice = thirdPartyNotices(ROOT);
      return holds(notice, 'GNU General Public License v3.0 or later', 'GNU GENERAL PUBLIC LICENSE', 'Corresponding Source', 'https://github.com/espeak-ng/espeak-ng').replace(
        /^GNU General Public License v3\.0 or later, GNU GENERAL PUBLIC LICENSE, Corresponding Source, https:\/\/github\.com\/espeak-ng\/espeak-ng$/,
        'GPL 3.0 or later, full text, source named',
      );
    },
  },
  {
    id: 'LIC-39',
    requirement: 'the figures of the campaign’s people in person (Microsoft Rocketbox, MIT): its copyright and permission notice in every copy, credited on the site',
    source:
      'Microsoft-Rocketbox LICENSE.md: "Copyright (c) 2020 Microsoft … The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software."',
    expected: { credits: 'Microsoft Rocketbox, Copyright (c) 2020 Microsoft, MIT License', notices: 'Rocketbox notice shipped' },
    check: (variant) =>
      variant === 'credits'
        ? holds(credit('figures'), 'Microsoft Rocketbox', 'Copyright (c) 2020 Microsoft', 'MIT License')
        : ['Copyright (c) 2020 Microsoft', 'The above copyright notice and this permission notice shall be included'].every((one) => thirdPartyNotices(ROOT).includes(one))
          ? 'Rocketbox notice shipped'
          : 'Rocketbox notice lost',
  },
  {
    id: 'LIC-32',
    requirement: "three.js (MIT): its '@license' notice kept in the bundles",
    source: 'node_modules/three/build/three.module.js:1-5: "@license Copyright 2010-2026 Three.js Authors SPDX-License-Identifier: MIT"',
    expected: { 'page chunks': 'three.js notice kept', workers: 'three.js notice kept' },
    check: (variant) => shipsNotice(variant, 'Three.js Authors', 'three.js'),
  },
  {
    id: 'LIC-33',
    requirement: '§ 5 (1) Nr. 6 DDG: the Wirtschafts-Identifikationsnummer, if one was assigned',
    source: 'https://www.gesetze-im-internet.de/ddg/__5.html (1) Nr. 6: "... oder eine Wirtschafts-Identifikationsnummer nach § 139c Absatz 1 der Abgabenordnung besitzen, die Angabe dieser Nummer"',
    expected: { [ALL]: 'external' },
    external: 'whether a W-IdNr has been assigned is Johannes\' to answer (UNBELEGT); the Impressum names none',
  },
  {
    id: 'LIC-34',
    requirement: 'the credits reachable from every page, so the site itself holds what CC BY and the terms ask',
    source: 'CC BY 4.0 §3(a)(2): "it may be reasonable to satisfy the conditions by providing a URI or hyperlink to a resource that includes the required information"',
    expected: perPage('Credits linked'),
    check: (variant) => (/<a href="\/?about(\.html)?#credits"[^>]*>Credits<\/a>/.test(built(variant)) && read('about.html').includes('<section id="credits">') ? 'Credits linked' : 'no credits'),
  },
  {
    id: 'LIC-35',
    requirement: 'no endorsement by NASA, JPL, Caltech or a U.S. agency claimed or implied',
    source: 'JPL Image Use Policy: "the endorsement of any product or service by Caltech, JPL or NASA must not be claimed or implied"; NASA guidelines: "does not imply endorsement"; USAGov government works: "You cannot use government materials in a way that implies endorsement"',
    expected: { [ALL]: 'None of these institutions endorses the game.' },
    check: () => holds(read('about.html'), 'None of these institutions endorses the game.'),
  },
  {
    id: 'LIC-36',
    requirement: 'the third-party notices linked from the site where the credits stand',
    source: 'MIT and fdlibm notices "in all copies" (rows LIC-13 to LIC-15): a notice nobody can find is no notice',
    expected: { [ALL]: `third-party notices <${NOTICES_FILE}>` },
    check: () => link(read('about.html').replace(/\s+/g, ' '), NOTICES_FILE),
  },
  {
    id: 'LIC-40',
    requirement: 'the fonts of the sponsors\' lettering (Yellowtail Apache 2.0, eleven OFL): in the repository each unmodified beside its license, on the site none shipped, only the outlines of the names, credited all the same',
    source:
      'tools/logos/fonts/OFL-*.txt, condition 2: "provided that each copy contains the above copyright notice and this license", condition 3 (Reserved Font Names), preamble: "The requirement for fonts to remain under this license does not apply to any document created using the fonts or their derivatives."; LICENSE-yellowtail.txt, 4 (a): "give any other recipients of the Work or Derivative Works a copy of this License"; upstream google/fonts, compared by git blob',
    expected: { repository: '12 fonts, each unmodified beside its license', site: '12 fonts credited, none shipped' },
    check: (variant) => {
      const fonts = Object.entries(LETTERING_FONTS);
      if (variant === 'site') {
        const shipped = readdirSync(join(ROOT, 'public'), { recursive: true, encoding: 'utf8' }).filter((file) => /\.(ttf|otf|woff2?)$/i.test(file) && fonts.some(([name]) => file.includes(name.replace(/ /g, ''))));
        const named = holds(credit('lettering'), 'Google Fonts', 'Apache License 2.0', 'SIL Open Font License 1.1', ...fonts.map(([name]) => name));
        return named.startsWith('missing') ? named : `${fonts.length} fonts credited, ${shipped.length || 'none'} shipped`;
      }
      const wrong = fonts.filter(([name, [file, blob]]) => {
        const text = `tools/logos/fonts/${name === 'Yellowtail' ? 'LICENSE' : 'OFL'}-${name.replace(/ /g, '').toLowerCase()}.txt`;
        return gitBlob(`tools/logos/fonts/${file}`) !== blob || !read(text).includes(name === 'Yellowtail' ? 'Apache License' : 'SIL Open Font License, Version 1.1');
      });
      return wrong.length ? `changed or without its license: ${wrong.map(([name]) => name).join(', ')}` : `${fonts.length} fonts, each unmodified beside its license`;
    },
  },
];
