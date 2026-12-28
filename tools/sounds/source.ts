/**
 * Where the recorded sounds come from (see README.md): a checkout of the private repository that
 * holds them. Their license forbids handing them on as files, so they are never in this one.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPOSITORY = 'git@github.com:JohannesHoppe/SolarTournament-Sounds.git';
/** The commit of the private repository the mixes are made from. */
const COMMIT = 'af6c0bf95a04f6b58ac1cc10ceb702043b7fbda9';
/** GitHub's own host key, so the fetch never trusts whoever answers (https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints). */
const HOST_KEY = 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n';

/**
 * Git without the machine's own settings: Cloudflare's build sends every ssh address of GitHub to
 * https (`url.<base>.insteadOf`), where the key counts for nothing and the repository is "not found".
 */
const OWN_CONFIG = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_COUNT: '0' };

/**
 * The folder of the sounds, and what to call once they are read: `SOUNDS_DIR` or the checkout
 * beside this one, else fetched with the read-only key in `SOUNDS_DEPLOY_KEY`; null where neither
 * is had. A key that does not work is an error, never a silent site.
 */
export function openSounds(root: string, env: NodeJS.ProcessEnv = process.env): { folder: string; close(): void } | null {
  const near = env.SOUNDS_DIR ?? join(root, '..', 'SolarTournament-Sounds', 'repo');
  if (existsSync(join(near, 'sounds'))) return { folder: join(near, 'sounds'), close: () => {} };
  if (!env.SOUNDS_DEPLOY_KEY) return null;
  const temporary = mkdtempSync(join(tmpdir(), 'sounds-'));
  const close = () => rmSync(temporary, { recursive: true, force: true });
  try {
    const key = join(temporary, 'key');
    const hosts = join(temporary, 'hosts');
    // a dashboard's field for one line holds the key's line breaks as \n
    writeFileSync(key, env.SOUNDS_DEPLOY_KEY.replaceAll('\\n', '\n').trim() + '\n', { mode: 0o600 });
    writeFileSync(hosts, HOST_KEY);
    const checkout = join(temporary, 'checkout');
    const ssh = `ssh -i "${key}" -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="${hosts}"`;
    const git = (...args: string[]) => {
      const run = spawnSync('git', args, { env: { ...env, ...OWN_CONFIG, GIT_SSH_COMMAND: ssh }, encoding: 'utf8', timeout: 120000 });
      if (run.status !== 0) throw new Error(`The sounds not fetched: git ${args[0]}: ${run.stderr || run.error}`);
    };
    git('init', '-q', checkout);
    git('-C', checkout, 'fetch', '-q', '--depth', '1', REPOSITORY, COMMIT);
    git('-C', checkout, 'checkout', '-q', 'FETCH_HEAD');
    return { folder: join(checkout, 'sounds'), close };
  } catch (error) {
    close();
    throw error;
  }
}
