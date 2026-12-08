# docs/truths

What SolarTournament must follow without deciding it itself: laws, protocols, the APIs of the services it runs on, keyboard and gamepad standards, the share links of the networks, the licenses of what it ships, the catalogues and constants of the real sky, the rules of search engines. Each file holds one area's **binding mapping**: what the source demands (with where it says so) and, for every variant it distinguishes, the result the game must give. The code follows these tables; a deviation or a change of a row needs Johannes' explicit yes (see CLAUDE.md, "Foreign truths").

Each table has the columns `ID | Variant | Requirement | Source | Expected | Code`:

- **ID**: the row's id, unique in its file (`DS-01`). A rule that holds alike everywhere has the variant `all`; a rule with variants (a keyboard layout, a stage, a network, a push service) has one row per variant under the same id.
- **Expected**: the result the source demands, as one line in backticks, exactly as the check returns it; or `external: <reason>` where nothing in code can check it (a setting in Cloudflare's dashboard, a legal judgment), which is then checked by hand whenever the source or the code changes.
- **Code**: where the code does it (file:line or function).

The same table stands in code as `src/truths/<area>.truths.ts`: each row with its expected lines and a `check` that runs the production code for a variant (never a copy of its logic) and returns its result as that line. The unit test `src/truths/truths.test.ts` fails when a doc and its code table disagree in any row, variant or expected line, when a row has neither a check nor a reason, and when a check's result differs from the table, so a deviation stops the workflow CI.

What a source leaves open, or what could not be read, is marked **UNBELEGT** in the Source column with the reason, never filled in from memory.

| File | Area |
|---|---|
| `privacy.md` | The privacy policy (`datenschutz.html`, GDPR Art. 13, TDDDG § 25) against every data flow of the code |
| `webpush.md` | Web Push: RFC 8291, 8188, 8292, 8030 against `src/net/webpush.ts`, `functions/push.ts` |
| `cloudflare.md` | Cloudflare's APIs, headers and free-plan limits, Nostr NIP-01 and NIP-66 |
| `input.md` | The W3C standard gamepad, `KeyboardEvent.code` and the keyboard layouts (US, QWERTZ, AZERTY) against the controls and their labels |
| `share.md` | The share links of the networks, `mailto:` (RFC 6068) and the Web Share API |
| `sky.md` | The Yale Bright Star Catalogue's format and the astronomical constants |
| `seo.md` | Google's rules for hreflang, canonical and sitemaps, Open Graph, schema.org |
| `licenses.md` | What the licenses of the shipped assets and code demand of the site, the AGPL's source offer, the Impressum |
