/**
 * What the site owes the code it ships: the notices of the npm packages bundled into its
 * JavaScript and of the code our own files are built after, written by the build into
 * `dist/third-party-notices.txt` (see `pageShell` in vite.config.ts). The MIT and fdlibm licenses
 * ask for their notice in every copy, and the minified bundle is a copy.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

/** The file the site serves the notices at, linked from the about page's credits. */
export const NOTICES_FILE = 'third-party-notices.txt';

/**
 * The comments the bundler keeps: legal ones (`/*!`, `@license`, `@preserve`), so a notice in a
 * package or in our own code ships in the JavaScript that holds that code. Vite drops them when it
 * minifies unless asked; vite.config.ts asks for the page's chunks and the workers alike.
 */
export const LEGAL_COMMENTS = { legal: true } as const;

/** A package the site ships: its name, version, license, and the text of its license. */
export interface Shipped {
  readonly name: string;
  readonly version: string;
  readonly license: string;
  readonly text: string;
}

/** A file holding a package's license text, by the names packages give it. */
const LICENSE_FILE = /^(licen[cs]e|copying)([.-][\w.-]*)?$/i;

/**
 * License texts of packages whose npm package lacks the file, taken from the package's repository
 * at the very version (see `texts/README.md`): `texts/<name>@<version>.txt`, a scope's slash as `+`.
 */
const TEXTS = join(import.meta.dirname, 'texts');

interface PackageJson {
  name: string;
  version: string;
  license?: string;
  dependencies?: Record<string, string>;
}

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as PackageJson;

/** Where Node finds `name` from a package in `from`: its own node_modules, then each one above it up to the root's. */
function locate(name: string, from: string, root: string): string {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate;
    if (dir === root || dirname(dir) === dir) throw new Error(`${name}: not installed (from ${relative(root, from) || '.'}); run npm ci`);
  }
}

/** The license text of the package in `dir`: its own license file, else the one kept in `texts/`; none stops the build. */
export function licenseText(dir: string, pkg: PackageJson, texts = TEXTS): string {
  const own = readdirSync(dir).filter((file) => LICENSE_FILE.test(file) && statSync(join(dir, file)).isFile()).sort();
  if (own.length) return own.map((file) => readFileSync(join(dir, file), 'utf8').trim()).join('\n\n');
  const kept = join(texts, `${pkg.name.replace('/', '+')}@${pkg.version}.txt`);
  if (existsSync(kept)) return readFileSync(kept, 'utf8').trim();
  throw new Error(`${pkg.name}@${pkg.version}: no license file in the package and none in tools/licenses/texts/; take it from the package's repository at that version`);
}

/** Where the site's code starts: each page's module script (`<script type="module" src="/…">` in the root's pages) and the server's functions (`functions/*.ts`). */
export function siteEntries(root: string): string[] {
  const pages = readdirSync(root).filter((name) => name.endsWith('.html'));
  const scripts = pages.flatMap((page) => [...readFileSync(join(root, page), 'utf8').matchAll(/<script type="module" src="\/([^"]+)"/g)].map((match) => join(root, match[1])));
  const functions = existsSync(join(root, 'functions')) ? readdirSync(join(root, 'functions')).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts')).map((name) => join(root, 'functions', name)) : [];
  return [...scripts, ...functions];
}

/** A module's imports that end up in the bundle: static and dynamic ones and a worker's module (`new URL('…', import.meta.url)`), never `import type`, never in a comment. */
const IMPORTS = /(?:^|[^.\w$])(?:import|export)\s+(?!type\s)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|\bnew URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g;
const uncommented = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');

/**
 * Every package the code reachable from `entries` imports, by name: the module graph the bundler
 * follows, walked through our own TypeScript (an import by a computed name cannot be followed, and
 * none of the site's own does so for a package).
 */
export function importedPackages(root: string, entries = siteEntries(root)): string[] {
  const packages = new Set<string>();
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file) || !/\.[cm]?[jt]s$/.test(file) || !existsSync(file)) return;
    seen.add(file);
    for (const match of uncommented(readFileSync(file, 'utf8')).matchAll(IMPORTS)) {
      const specifier = (match[1] ?? match[2] ?? match[3]).replace(/\?.*$/, '');
      if (specifier.startsWith('.')) {
        const path = join(dirname(file), specifier);
        visit([path, `${path}.ts`, join(path, 'index.ts')].find((candidate) => existsSync(candidate) && statSync(candidate).isFile()) ?? path);
      } else if (specifier.startsWith('/')) visit(join(root, specifier));
      else if (!specifier.startsWith('node:')) packages.add(specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/'));
    }
  };
  for (const entry of entries) visit(entry);
  return [...packages].sort();
}

/**
 * Every package the site may bundle: the runtime dependencies of `root`'s package.json and every
 * package its code imports (`imported`, see importedPackages: a development dependency imported
 * is bundled all the same), and theirs, as installed, by name. Development dependencies that no
 * code of the site imports run only on the developer's machine and in the build, and are not shipped.
 */
export function shippedPackages(root: string, texts = TEXTS, imported = importedPackages(root)): Shipped[] {
  const found = new Map<string, Shipped>();
  const visit = (from: string, dependencies: Record<string, string> = {}) => {
    for (const name of Object.keys(dependencies)) {
      if (found.has(name)) continue;
      const dir = locate(name, from, root);
      const pkg = readJson(join(dir, 'package.json'));
      found.set(name, { name, version: pkg.version, license: pkg.license ?? 'UNKNOWN', text: licenseText(dir, pkg, texts) });
      visit(dir, pkg.dependencies);
    }
  };
  visit(root, { ...readJson(join(root, 'package.json')).dependencies, ...Object.fromEntries(imported.map((name) => [name, '*'])) });
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The legal comments of our own code in `src/` (each opening a line with `/*!`: the notices of code it is built after), with the file each stands in. */
export function ownNotices(root: string): { file: string; text: string }[] {
  const notices: { file: string; text: string }[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.ts') && !name.endsWith('.test.ts')) {
        for (const match of readFileSync(path, 'utf8').matchAll(/^\/\*!([\s\S]*?)\*\//gm)) {
          notices.push({ file: relative(root, path), text: match[1].replace(/^[ \t]*\* ?/gm, '').trim() });
        }
      }
    }
  };
  walk(join(root, 'src'));
  return notices;
}

const RULE = '-'.repeat(78);

/** The assets the site ships whose license asks for its notice in every copy, with the file in the repository that keeps the license's text. */
export const ASSET_NOTICES = [
  { what: 'The figures of the campaign\'s people in person, their busts and their motions (assets/people/<who>.glb, <who>.bin, moves.glb): avatars and motions of Microsoft Rocketbox, https://github.com/microsoft/Microsoft-Rocketbox (MIT)', file: 'public/assets/people/LICENSE-rocketbox.txt' },
] as const;

/** The notices file: our own code's notices, then every shipped package with its version, license and license text. */
export function thirdPartyNotices(root: string, texts = TEXTS): string {
  const own = ownNotices(root).map(({ file, text }) => `${RULE}\n${file}\n\n${text}\n`);
  const packages = shippedPackages(root, texts).map(({ name, version, license, text }) => `${RULE}\n${name} ${version} (${license})\n\n${text}\n`);
  return [
    'SolarTournament: third-party notices\n',
    'The game is free software under the GNU Affero General Public License v3.0 or later; its source code is linked at the foot of every page.',
    'The JavaScript the site serves holds code built after the works below and the npm packages below. Their notices follow, as their licenses ask.\n',
    'Code of the game built after the work of others:\n',
    ...own,
    '\nnpm packages bundled into the site:\n',
    ...packages,
    '\nAssets of others the site ships under a license that asks for its notice:\n',
    ...ASSET_NOTICES.map(({ what, file }) => `${RULE}\n${what}\n\n${readFileSync(join(root, file), 'utf8').trim()}\n`),
    `\n${voiceNotice(root)}`,
  ].join('\n');
}

/** The package whose eSpeak NG renders the radio's and the announcer's lines (see tools/voice/render.ts). */
const ESPEAK = '@echogarden/espeak-ng-emscripten';

/**
 * The voice files' license: eSpeak NG (GPL-3.0-or-later) plays recorded sounds of its own
 * (phsource/ufric/*.wav, the unvoiced consonants) into everything it speaks, so the files it
 * renders into carry them and go out under the GPL 3.0 or later; the code of the game stays apart
 * (an aggregate, GPL § 5). Their source: the lines and the tool in the game's source code, and
 * eSpeak NG's own, at the version the render used.
 */
export function voiceNotice(root: string): string {
  const dir = join(root, 'node_modules', ESPEAK);
  const { version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version: string };
  return [
    RULE,
    'The voice files (assets/voice/voice-*.mp3 and their .json)',
    '',
    `They are rendered when the site is built: the radio's and the announcer's lines by eSpeak NG (${ESPEAK} ${version}, https://github.com/espeak-ng/espeak-ng),`,
    "Nicole's by Kokoro-82M (Apache-2.0) and Chatterbox Multilingual (MIT), some of the campaign's people's by Qwen3-TTS (Apache-2.0). eSpeak NG plays recorded sounds of its own (its phsource/ufric/*.wav) into",
    'what it speaks, so the voice files are licensed under the GNU General Public License v3.0 or later. Their Corresponding Source is the game\'s',
    'source code (the lines in src/music/lines.ts and src/i18n, the tool in tools/voice), linked at the foot of every page, and eSpeak NG\'s source',
    '(https://github.com/espeak-ng/espeak-ng; the build used: https://github.com/echogarden-project/espeak-ng-emscripten).',
    '',
    readFileSync(join(dir, 'COPYING'), 'utf8').trim(),
    '',
  ].join('\n');
}
