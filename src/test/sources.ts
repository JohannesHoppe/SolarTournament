import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** The repository's root, which the paths of `tsFiles` are relative to. */
export const ROOT = join(__dirname, '..', '..');

/** Every TypeScript file under `path` (relative to the root), but the test that scans them (`self`), whose examples break its own rules. */
export function tsFiles(path: string, self: string): string[] {
  const full = join(ROOT, path);
  if (statSync(full).isFile()) return path.endsWith('.ts') && path !== self ? [path] : [];
  return readdirSync(full).flatMap((name) => tsFiles(join(path, name), self));
}
