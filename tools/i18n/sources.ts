import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { allLines, CAST_NAMES, STRANGERS } from '../../src/music/lines.ts';
import { licensedPage } from '../licenses/footer.ts';
import { I18N_ATTRIBUTES, I18N_TEXT, PREVIEW_ALT } from '../seo/pages.ts';

/**
 * Every English text of the game that is translated (see src/i18n/i18n.ts), with where it is
 * used: the first argument of every t() and msg() in the code (a string without ${}), the
 * texts and attributes the pages mark with data-i18n and data-i18n-attr, what the link preview's
 * picture shows (tools/seo/pages.ts), and the lines the
 * flight computer and the announcer speak (their voices are rendered in every language).
 */
export function sources(root: string): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const add = (text: string, where: string) => {
    const key = text.trim();
    if (key) found.set(key, [...(found.get(key) ?? []), where]);
  };
  for (const file of walk(join(root, 'src'))) {
    if (!file.endsWith('.ts') || file.endsWith('.test.ts') || file.includes('/i18n/')) continue;
    const code = readFileSync(file, 'utf8');
    for (const match of code.matchAll(/\b(?:t|msg)\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
      if (match[1] === '`' && match[2].includes('${')) continue;
      add(unescape(match[2]), relative(root, file));
    }
  }
  for (const page of ['index.html', 'radio.html', 'handbook.html', 'about.html']) {
    // with the foot the build writes into it; its texts do not depend on the commit
    const html = licensedPage(readFileSync(join(root, page), 'utf8'), basename(page, '.html'), '0'.repeat(40));
    for (const match of html.matchAll(I18N_TEXT)) add(match[3].replace(/\s+/g, ' '), page);
    for (const match of html.matchAll(I18N_ATTRIBUTES)) {
      const attributes = match[1] + match[3];
      for (const name of match[2].split(' ')) {
        const value = attributes.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
        if (value) add(value, page);
      }
    }
  }
  add(PREVIEW_ALT, 'tools/seo/pages.ts (what the link preview\'s picture shows)');
  for (const line of allLines('sys')) add(line, 'src/music/lines.ts (flight computer)');
  for (const line of allLines('mod')) add(line, 'src/music/lines.ts (announcer)');
  for (const line of allLines('rask')) add(line, 'src/music/lines.ts (yardmaster)');
  for (const line of allLines('pim')) add(line, 'src/music/lines.ts (welder)');
  for (const line of allLines('hedda')) add(line, 'src/music/lines.ts (captain)');
  for (const line of allLines('saw')) add(line, 'src/music/lines.ts (claim-jumpers)');
  for (const line of allLines('tally')) add(line, 'src/music/lines.ts (debt collector)');
  for (const line of allLines('navy')) add(line, 'src/music/lines.ts (Navy officer)');
  for (const line of allLines('jack')) add(line, 'src/music/lines.ts (Hollow Jack, chief of the bandits)');
  for (const line of allLines('crisp')) add(line, 'src/music/lines.ts (sponsor executive)');
  for (const line of allLines('perihelion')) add(line, 'src/music/lines.ts (Perihelion, the Ministry\'s hunter)');
  for (const line of allLines('vey')) add(line, 'src/music/lines.ts (Admiral Vey of the Navy)');
  for (const line of allLines('quill')) add(line, 'src/music/lines.ts (Commissioner Quill of the Ministry)');
  for (const line of allLines('spare')) add(line, 'src/music/lines.ts (Spare, the Host\'s lost clone)');
  for (const line of allLines('kesh')) add(line, 'src/music/lines.ts (Kesh, keeper of a Rockborn dive, dry and earthy)');
  for (const line of allLines('double')) add(line, 'src/music/lines.ts (the Host’s own clone, taken for dead, living it up at the bar in the Host’s name)');
  for (const line of allLines('velvet')) add(line, 'src/music/lines.ts (Velvet, a robot hostess in a run-down bar, friendly by its settings)');
  for (const line of allLines('satin')) add(line, 'src/music/lines.ts (Satin, the other robot hostess, the same model but drier)');
  for (const line of allLines('fresh')) add(line, 'src/music/lines.ts (a clone a few hours old, printed for a dead Host: simple, polite sentences, no self-pity, never a joke)');
  for (const line of allLines('hotline')) add(line, 'src/music/lines.ts (BodyPress’s contract line: a friendly service voice that hears nothing)');
  for (const line of allLines('lanes')) add(line, 'src/music/lines.ts (the director of Lanes Watch, a bounty show, to a robber in the middle of a robbery: delighted and polite)');
  for (const line of allLines('walt')) add(line, 'src/music/lines.ts (an old settler to his wife, before a black window: calm, few words)');
  for (const line of allLines('ada')) add(line, 'src/music/lines.ts (his wife, directing him where to hold the brochure; about to write a letter home)');
  for (const line of allLines('keeper')) add(line, 'src/music/lines.ts (the old keeper of a fuel depot handing over to his own next clone: dry, tired, short)');
  for (const line of allLines('relief')) add(line, 'src/music/lines.ts (the depot keeper’s next clone, an hour old: polite, a little lost)');
  for (const line of allLines('bandit')) add(line, 'src/music/lines.ts (an actor hired as a bandit, dying at a rehearsal, hopelessly overdone)');
  for (const line of allLines('tanker')) add(line, 'src/music/lines.ts (the pilot of an ice tanker, tired, on the radio to Captain Kroll, asking after the Host as an escort)');
  for (const line of allLines('abel')) add(line, 'src/music/lines.ts (Abel, an old dock clerk on his birthday, polite and tidy, never complaining, never a joke)');
  for (const line of allLines('osk')) add(line, 'src/music/lines.ts (Osk, an old Rockborn miner whose rigs keep getting stolen, past being angry)');
  for (const line of allLines('yelka')) add(line, 'src/music/lines.ts (Yelka, an old Rockborn mother, gentle and plain, never a joke)');
  for (const line of allLines('toma')) add(line, 'src/music/lines.ts (Toma, her dead son, on his answering machine)');
  for (const line of allLines('president')) add(line, 'src/music/lines.ts (the Orange President in person, bombastic)');
  add(CAST_NAMES.president, 'src/music/lines.ts (the President\'s title beside his lines)');
  for (const who of ['keeper', 'relief', 'bandit', 'navy'] as const) add(CAST_NAMES[who], 'src/music/lines.ts (somebody known by what they are, and by a number)');
  for (const name of Object.values(STRANGERS)) add(name, 'src/music/lines.ts (who somebody looks like before the name falls)');
  return found;
}

function* walk(directory: string): Generator<string> {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}

/** The text a string literal stands for. */
const unescape = (text: string) => text.replace(/\\(['"`\\])/g, '$1').replace(/\\n/g, '\n');

/** The placeholders of a text, sorted: a translation keeps the same. */
export const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
