/**
 * How Cloudflare Pages applies a `_headers` file to a request, as its documentation says and as
 * the stages showed it (https://developers.cloudflare.com/pages/configuration/headers/): a rule's
 * URL pattern is a path, or an absolute URL whose `:placeholder` stands for one label of the host
 * and whose `*` (a splat) for anything; "An incoming request which matches multiple rules' URL
 * patterns will inherit all rules' headers"; "If a header is applied twice in the _headers file,
 * the values are joined with a comma separator". Of two rules with the same pattern the
 * documentation says nothing; on the test stage the later one was seen taking the earlier one's
 * place (its pages went without the Content Security Policy of the first `/*` rule), so this
 * model does the same. The foreign side of the contract, never the site's own logic.
 */
export function appliedHeaders(file: string, url: string): [string, string][] {
  const rules = new Map<string, [string, string][]>();
  let current: [string, string][] | null = null;
  for (const line of file.split('\n')) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) {
      current = [];
      rules.set(line.trim(), current);
      continue;
    }
    const colon = line.indexOf(':');
    current?.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
  }
  const { host, pathname } = new URL(url);
  const sent = new Map<string, [string, string[]]>();
  for (const [pattern, headers] of rules) {
    const absolute = pattern.startsWith('https://');
    const target = absolute ? `https://${host}${pathname}` : pathname;
    const expression = pattern.replace(/[.?+^$()[\]{}|\\]/g, '\\$&').replace(/:\w+/g, '[^./]+').replace(/\*/g, '.*');
    if (!new RegExp(`^${expression}$`).test(target)) continue;
    for (const [name, value] of headers) {
      const key = name.toLowerCase();
      const entry = sent.get(key) ?? [name, []];
      entry[1].push(value);
      sent.set(key, entry);
    }
  }
  return [...sent.values()].map(([name, values]) => [name, values.join(', ')]);
}
