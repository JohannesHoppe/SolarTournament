# Share links

The share button (`src/share.ts`) posts the game's or a tournament's link through each network's own share page, an e-mail or the device's share sheet; it loads no network's script. Binding table (see `README.md`); the code table is `src/truths/share.truths.ts`.

Sources: X Web Intent (https://developer.x.com/en/docs/x-for-websites/tweet-button/guides/web-intent), Bluesky intent links (https://docs.bsky.app/docs/advanced-guides/intent-links), WhatsApp click to chat (https://faq.whatsapp.com/5913398998672934), Telegram share (https://core.telegram.org/widgets/share), Reddit submit (UNBELEGT: no current documentation, the endpoint observed to keep url and title), LinkedIn share-offsite (UNBELEGT as documented: LinkedIn documents only its OAuth API and its script; the endpoint observed working), Facebook sharer.php (UNBELEGT as documented: Facebook documents dialog/share, which needs an app id the game does not have; sharer.php observed working), Threads web intents (https://developers.facebook.com/docs/threads/threads-web-intents), RFC 6068 (mailto), W3C Web Share API.

| ID | Variant | Requirement | Source | Expected | Code |
|---|---|---|---|---|---|
| SH-01 | X | the network's share link | X Web Intent: `text`, `url` | `https://x.com/intent/tweet?text=<text>&url=<url>` | `shareTargets` |
| SH-01 | Bluesky | the network's share link | Bluesky intent links: `text` | `https://bsky.app/intent/compose?text=<text url>` | `shareTargets` |
| SH-01 | WhatsApp | the network's share link | WhatsApp click to chat: `wa.me/?text=` | `https://wa.me/?text=<text url>` | `shareTargets` |
| SH-01 | Telegram | the network's share link | Telegram share: `url`, `text` | `https://t.me/share/url?url=<url>&text=<text>` | `shareTargets` |
| SH-01 | Reddit | the network's share link | UNBELEGT (observed) | `https://www.reddit.com/submit?url=<url>&title=<text>` | `shareTargets` |
| SH-01 | LinkedIn | the network's share link | UNBELEGT (observed) | `https://www.linkedin.com/sharing/share-offsite/?url=<url>` | `shareTargets` |
| SH-01 | Facebook | the network's share link | UNBELEGT (observed) | `https://www.facebook.com/sharer/sharer.php?u=<url>` | `shareTargets` |
| SH-01 | Threads | the network's share link | Threads web intents: `www.threads.com/intent/post?text=` | `https://www.threads.com/intent/post?text=<text url>` | `shareTargets` |
| SH-02 | all | mailto with encoded values, CR LF line breaks | RFC 6068 §2, §5 ("MUST be encoded with '%0D%0A'") | `mailto:?subject=SolarTournament&body=<text>%0D%0A%0D%0A<url>` | `mailLink` |
| SH-03 | touch, share and canShare true | the share sheet where the browser takes the link | Web Share API, canShare() | `sheet` | `sheetFirst` |
| SH-03 | touch, canShare false | the own menu where the sheet would refuse | Web Share API, canShare() | `menu` | `sheetFirst` |
| SH-03 | touch, no share | the own menu without a share sheet | Web Share API | `menu` | `sheetFirst` |
| SH-03 | mouse, share | the own menu on a desktop | the game's choice: a desktop's sheet is a detour | `menu` | `sheetFirst` |
| SH-04 | all | an empty sheet falls back to the menu | Web Share API, share(): AbortError | external: a browser that rejects an empty sheet with AbortError looks like a Host closing it; only a device shows which it does (UNBELEGT per browser) | `ShareButton.share` |

`<text>` and `<url>` stand for the shared text and link, each encoded with `encodeURIComponent`; `<text url>` for both joined by a space, encoded as one.
