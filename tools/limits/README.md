# tools/limits

- `check.ts` (`npm run verify:limits`, some seconds): checks from outside that Cloudflare's rate limit guards `GET /turn` on both of the game's domains, a rule in the zone's dashboard that no code can read. A dozen requests at most go out to each, marked as coming from a foreign site, so the function refuses them (403) and makes no credentials; a 429 among the answers shows the limit holds, none fails the check.

Only Johannes starts it, by hand: no workflow, no schedule, and Claude only when he asks for that run. `/receipt` and `/push` have no such limit: `/receipt` signs and keeps nothing, `/push` holds itself to daily budgets (README, "Online tournament").
