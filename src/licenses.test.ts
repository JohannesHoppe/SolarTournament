import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { deployedCommit, FOOT_MARK, licensedPage, REPOSITORY, sourceAt } from '../tools/licenses/footer';
import { importedPackages, licenseText, ownNotices, shippedPackages, thirdPartyNotices } from '../tools/licenses/notices';

/** A project of its own on disk: package.json, node_modules (one package nested under another) and src. */
const root = mkdtempSync(join(tmpdir(), 'licenses-'));
const texts = join(root, 'texts');
const write = (path: string, text: string) => {
  mkdirSync(join(root, path, '..'), { recursive: true });
  writeFileSync(join(root, path), text);
};
write('package.json', JSON.stringify({ name: 'game', version: '1.0.0', dependencies: { alpha: '1', '@scope/beta': '2' }, devDependencies: { tool: '1' } }));
write('node_modules/alpha/package.json', JSON.stringify({ name: 'alpha', version: '1.2.3', license: 'MIT', dependencies: { gamma: '3' } }));
write('node_modules/alpha/LICENSE', 'Copyright (c) Alpha\nMIT text\n');
write('node_modules/alpha/node_modules/gamma/package.json', JSON.stringify({ name: 'gamma', version: '3.0.0', license: 'ISC' }));
write('node_modules/alpha/node_modules/gamma/LICENSE.md', 'Copyright (c) Gamma, ISC\n');
write('node_modules/@scope/beta/package.json', JSON.stringify({ name: '@scope/beta', version: '2.0.0', license: 'MIT' }));
write('texts/@scope+beta@2.0.0.txt', 'Copyright (c) Beta, kept beside the tool\n');
write('node_modules/tool/package.json', JSON.stringify({ name: 'tool', version: '1.0.0', license: 'GPL-3.0' }));
// the voice tool: never shipped as code, its license stands in the notices for the voice files it renders
write('node_modules/@echogarden/espeak-ng-emscripten/package.json', JSON.stringify({ name: '@echogarden/espeak-ng-emscripten', version: '9.9.9', license: 'GPL-3.0' }));
write('node_modules/@echogarden/espeak-ng-emscripten/COPYING', 'GNU GENERAL PUBLIC LICENSE\nVersion 3\n');
write('src/math.ts', '/**\n * Built after other work (see the notice: a comment opened with /*! below).\n */\n\n/*!\n * Old library: Copyright (C) 1993 Someone. Keep this notice.\n */\nexport const x = 1;\n');
write('src/math.test.ts', '/*!\n * a test is never shipped\n */\n');
// an asset's license the notices carry (ASSET_NOTICES)
write('public/assets/people/LICENSE-rocketbox.txt', 'MIT License\n\nCopyright (c) Figures\n');

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('the third-party notices', () => {
  it('list every runtime dependency and theirs, as installed, nested ones too, never a development dependency', () => {
    expect(shippedPackages(root, texts).map((p) => `${p.name} ${p.version} ${p.license}`)).toEqual(['@scope/beta 2.0.0 MIT', 'alpha 1.2.3 MIT', 'gamma 3.0.0 ISC']);
  });

  it("take a package's own license file, else the text kept for its very version, else stop the build", () => {
    expect(licenseText(join(root, 'node_modules/alpha'), { name: 'alpha', version: '1.2.3' }, texts)).toBe('Copyright (c) Alpha\nMIT text');
    expect(licenseText(join(root, 'node_modules/@scope/beta'), { name: '@scope/beta', version: '2.0.0' }, texts)).toBe('Copyright (c) Beta, kept beside the tool');
    expect(() => licenseText(join(root, 'node_modules/@scope/beta'), { name: '@scope/beta', version: '2.0.1' }, texts)).toThrow(/no license file/);
  });

  it('carry the legal comments our own code opens a line with, not a mention of one, not a test', () => {
    expect(ownNotices(root)).toEqual([{ file: 'src/math.ts', text: 'Old library: Copyright (C) 1993 Someone. Keep this notice.' }]);
  });

  it('hold each package with its version, license and text', () => {
    const notices = thirdPartyNotices(root, texts);
    expect(notices).toContain('alpha 1.2.3 (MIT)\n\nCopyright (c) Alpha\nMIT text\n');
    expect(notices).toContain('Old library: Copyright (C) 1993 Someone.');
    expect(notices).toContain('Microsoft Rocketbox');
    expect(notices).toContain('Copyright (c) Figures');
    expect(notices).not.toContain('tool 1.0.0');
  });

  it("license the voice files under the GPL with eSpeak NG's text and version, as the sounds it plays into them ask", () => {
    const notices = thirdPartyNotices(root, texts);
    expect(notices).toContain('@echogarden/espeak-ng-emscripten 9.9.9');
    expect(notices).toContain('licensed under the GNU General Public License v3.0 or later');
    expect(notices).toContain('GNU GENERAL PUBLIC LICENSE\nVersion 3');
  });

  it('ship a development dependency the pages\' code imports, followed through every module it reaches, not one named in a type or a comment', () => {
    write('index.html', '<script type="module" src="/src/main.ts"></script>');
    write('src/main.ts', "import type { T } from 'typed';\n// import 'commented';\nimport { x } from './math';\nexport const load = () => import('./lazy');\n");
    write('src/lazy.ts', "import { readFileSync } from 'node:fs';\nimport { y } from '@scope/beta/sub';\nimport tool from 'tool';\nnew Worker(new URL('./work.ts', import.meta.url));\n");
    write('src/work.ts', "import 'alpha?inline';\n");
    write('node_modules/tool/LICENSE', 'Copyright (c) Tool\nGPL text\n');
    try {
      expect(importedPackages(root)).toEqual(['@scope/beta', 'alpha', 'tool']);
      expect(shippedPackages(root, texts).map((p) => p.name)).toEqual(['@scope/beta', 'alpha', 'gamma', 'tool']);
    } finally {
      for (const file of ['index.html', 'src/main.ts', 'src/lazy.ts', 'src/work.ts']) rmSync(join(root, file));
    }
  });

  it('stop the build on a package that is not installed', () => {
    write('package.json', JSON.stringify({ name: 'game', version: '1.0.0', dependencies: { missing: '1' } }));
    expect(() => shippedPackages(root, texts)).toThrow(/missing: not installed/);
  });
});

describe("the pages' foot", () => {
  const commit = 'a'.repeat(40);
  const PAGES = ['index', 'about', 'handbook', 'radio', 'impressum', 'datenschutz', '404'];
  const built = (page: string) => licensedPage(FOOT_MARK, page, commit);
  /** The words of a foot, in order. */
  const words = (page: string) => [...built(page).matchAll(/<(?:a|span)[^>]*>([^<]+)</g)].map((match) => match[1]);

  it("points the source at the commit, links the license's text there and the credits after it", () => {
    for (const page of PAGES) {
      expect(built(page)).toContain(`<a href="${sourceAt(commit)}" target="_blank" rel="noopener noreferrer"`);
      expect(built(page)).toContain(`<a href="${REPOSITORY}/blob/${commit}/LICENSE" target="_blank" rel="noopener noreferrer">AGPL-3.0</a>`);
    }
    expect(built('radio')).toContain('<a href="about.html#credits" data-i18n>Credits</a>');
    expect(built('index')).toContain('<a href="about.html#credits" target="_blank" data-i18n>Credits</a>');
    expect(built('404')).toContain('<a href="/about#credits">Credits</a>');
  });

  it('reads the same on every page, the page itself in it as plain text, the game without the way to itself', () => {
    const all = words('404');
    expect(all).toEqual(['Play SolarTournament', 'About the game', "Pilot's Handbook", 'Radio 2584', 'Source code', 'AGPL-3.0', 'Credits', 'Impressum', 'Datenschutz']);
    for (const page of ['about', 'handbook', 'radio']) {
      expect(words(page)).toEqual(all);
      expect(built(page)).not.toContain(`href="${page}.html"`);
      expect(built(page).match(/aria-current="page"/g)).toHaveLength(1);
    }
    expect(words('index')).toEqual(all.slice(1));
    expect(words('impressum')).toEqual(['SolarTournament spielen', 'Über das Spiel', 'Pilotenhandbuch', 'Radio 2584', 'Quellcode', 'AGPL-3.0', 'Credits', 'Impressum', 'Datenschutz']);
    expect(words('datenschutz')).toEqual(words('impressum'));
    expect(built('404')).toContain('<a href="/">Play SolarTournament</a>');
  });

  it('stops a page without a place for its foot, with two, or without a commit', () => {
    expect(() => licensedPage('<p>no foot</p>', 'radio', commit)).toThrow(/0 times/);
    expect(() => licensedPage(`${FOOT_MARK}${FOOT_MARK}`, 'radio', commit)).toThrow(/2 times/);
    expect(() => licensedPage(FOOT_MARK, 'radio', 'main')).toThrow(/no commit/);
  });

  it("takes Cloudflare's commit, refusing one that is none", () => {
    expect(deployedCommit({ CF_PAGES_COMMIT_SHA: commit })).toBe(commit);
    expect(() => deployedCommit({ CF_PAGES_COMMIT_SHA: 'main' })).toThrow(/no commit/);
  });
});
