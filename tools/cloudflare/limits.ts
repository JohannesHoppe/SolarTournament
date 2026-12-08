/**
 * What Cloudflare Pages takes of a site on the free plan (https://developers.cloudflare.com/pages/platform/limits/,
 * "Files"): "up to 20,000 files", and "The maximum file size for a single Cloudflare Pages site
 * asset is 25 MiB." The build checks dist/ against them (`pageShell` in vite.config.ts), so a site
 * that would fail to deploy (a voice sprite grown past the size with its lines) fails the build.
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const MAX_FILES = 20_000;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export interface SiteFile {
  readonly path: string;
  readonly size: number;
}

/** Every file of a built site, with its size in bytes. */
export function siteFiles(directory: string): SiteFile[] {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' }).flatMap((path) => {
    const stat = statSync(join(directory, path));
    return stat.isFile() ? [{ path, size: stat.size }] : [];
  });
}

/** What of a site Cloudflare Pages would not take, one line each; none when it takes all of it. */
export function siteProblems(files: readonly SiteFile[]): string[] {
  const problems = files.filter((file) => file.size > MAX_FILE_BYTES).map((file) => `${file.path}: ${file.size} bytes, Cloudflare Pages takes ${MAX_FILE_BYTES} at most`);
  if (files.length > MAX_FILES) problems.push(`${files.length} files, Cloudflare Pages takes ${MAX_FILES} at most`);
  return problems;
}
