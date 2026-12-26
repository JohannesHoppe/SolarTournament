/**
 * Checks from outside that Cloudflare's rate limit guards `GET /turn`, on both of the game's
 * domains: a rule in the zone's dashboard that no code can read, and that the README and
 * `functions/turn.ts` rely on (five answers per ten seconds an address). A few more requests than
 * that go out at once, each marked as coming from a foreign site, so the function refuses it and
 * no credentials are ever made; once the limit holds, Cloudflare answers 429 instead.
 *
 * Only Johannes starts it, by hand, with `npm run verify:limits` (some seconds); the exit code is not zero when a domain lets every
 * request through.
 */

/** Answers let through per ten seconds and address, as the rule is set. */
const ALLOWED = 5;
/** The limit counts a moment late: so many more go out before it is called missing. */
const MORE = 7;
const SITES = ['https://solartournament.games', 'https://test.solartournament.games'];

/** The status of each request to a site's /turn, in order, until the first 429. */
async function probe(site: string): Promise<number[]> {
  const answers: number[] = [];
  while (answers.length < ALLOWED + MORE && !answers.includes(429)) {
    const answer = await fetch(`${site}/turn`, { headers: { 'sec-fetch-site': 'cross-site' }, signal: AbortSignal.timeout(10_000) });
    await answer.body?.cancel();
    answers.push(answer.status);
  }
  return answers;
}

export {};

const results = await Promise.all(SITES.map(async (site) => ({ site, answers: await probe(site) })));
for (const { site, answers } of results) {
  const held = answers.includes(429);
  console.log(`${held ? 'pass' : 'FAIL'}  ${site}/turn  ${answers.join(' ')}`);
  if (!held) process.exitCode = 1;
}
