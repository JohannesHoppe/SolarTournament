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

/**
 * Every package the site may bundle: the runtime dependencies of `root`'s package.json and theirs,
 * as installed, by name. Development dependencies run only on the developer's machine and in the
 * build, and are not shipped.
 */
export function shippedPackages(root: string, texts = TEXTS): Shipped[] {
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
  visit(root, readJson(join(root, 'package.json')).dependencies);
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
  ].join('\n');
}
