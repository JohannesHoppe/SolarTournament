# TODO

## Roadmap

Worked through from top to bottom. Every finished item is also documented in the README.

### 1. Playable for new players

- [x] Gamepad controls
- [x] Touch controls for phones and tablets with nipplejs (fixed stick left, dynamic stick right, protection against stuck sticks)
- [x] Flight school: guided tutorial for thrust, drifting, flip-and-burn, impact warning, heat in the shadow

### 2. Multiplayer

- [x] Peer-to-peer multiplayer without a server (Trystero), tournament link to share, bots fill free places
- [x] The shooter decides about hits, the owner applies the damage; prediction and smooth correction of remote ships
- [x] TURN relay for players behind strict firewalls: Cloudflare TURN through the Pages Function `/turn` (first 1,000 GB a month free); needs the TURN key in the Pages project's environment
- [x] Sync wreckage over the network: pieces fly from where the owner saw the ship break up, shot or rammed pieces burst everywhere, newcomers get the pieces in flight
- [ ] What the security audit of 2026-12-08 left open (its report: `~/security-audit-skill/solartournament/run-1/`):
  - A peer id is whatever a peer writes into its signaling (Trystero), so a modified client can answer a newcomer as another Host or the lead; a key per page and a signed handshake bound to both ids, the room and the connection's DTLS fingerprints, the key's hash as the session's identity.
  - Check in Cloudflare's dashboard that a rate-limiting rule covers `/turn` (the README relies on it), and what D1 counts for the subscribe path's `COUNT(*)`.

### 3. The tournament as a show

- [x] Spectator mode: broadcast with an automatic director camera
- [x] Slow-motion replay of kills (kill cam)
- [x] Radio 2584: generative music with Tone.js, in sync for all pilots
- [x] Radio 2584: an announcer cutting in after kills, crashes and the round's big moments, a crowd on the broadcast
- [x] Radio 2584: jingles and samples as in Johannes' inscription experiments (`haushoppe/deconstructed-inscriptions`): the stammer of a sampled cut and the station's jingle, the glitch's bursts of noise; to be judged by ear
- [x] Radio 2584: a cheerful key, French house in mixolydian, kept for the campaign's cheerful scenes (never in the tournament's rotation)
- [x] Glitch of the link to the clone on hits, impacts and death

### 4. Arenas with their own physics

- [x] Every round in another arena; tournaments walk through all of them in an order of their own
- [x] Rings of Saturn: chunks of ice in a thin sheet
- [x] Kessler field: debris of a destroyed station on crossing orbits
- [x] Gas giant: strong gravity, swing-by as a weapon
- [x] Corona: close to the sun, radiators barely cool, solar storms blind the sensors
- [x] Event horizon: a black hole that pulls everything in, with a gravitational lens
- [x] The derelict: a broken world ship as the only cover

### 4b. The arenas, more beautiful

Each arena gets a look of its own, recognized at first glance, cheap on phones (few draw calls, effects scaled by the quality ladder, no flicker).

- [x] Saturn: the real Saturn and ring textures in their real colors, the planet's shadow on the ring and the ring's on the planet, every object shadowing the ring material near it, a little glitter of ice in the rings; the gas giant with the real Jupiter map
- [x] Rings of Saturn: the ring as a thin, dense layer of glittering ice through the arena's middle, open space above and below; flying through it, the grains rush past and sparkle in the sun
- [x] Comets faster but playable (about 400 m/s, the warning growing with it), and the README naming the deviation from real comets (5 to 25 km/s)
- [x] The Belt: the Rockborn's mining (rigs with work lights, cutting lasers, dust from drill holes, half-mined rocks with smooth cuts and glowing tunnels), beacon buoys, neon graffiti, dust lit against the sun
- [x] Kessler field becomes The Satellite Junkyard (de: Satellitenschrottfeld), the junk field of the Orbital Freedom Network; Earth below is its fixed reference, seen from its night side in beautiful images, far more lit cities than today (the 26th century's humanity), the terminator and the airglow at its rim; the junk field of the Orbital Freedom Network ("Internet for everyone, junk forever"): a mega-constellation owned by a billionaire friend of the President, rotting in low orbit around Earth; thousands of flat satellites with their single long solar wing, many still in strings, some shredded, some tumbling, between them burnt-out upper stages, fairings and clouds of fragments; Earth below at night with city lights, now and then a satellite burning up in its air; panels flashing in the sun as they tumble; the README names the deviation (real debris meets at up to 10 km/s, here at 25 m/s)
- [x] The gas giant becomes Jupiter, and its cloud deck runs through the arena's middle: above it open space, the planet's real map as the curved horizon (bands, the Great Red Spot); below it the atmosphere, denser with depth: haze and cloud layers in the clouds' own colors cutting the view from kilometers to a few hundred meters, drag that slows a ship and lets it turn sharply at the cost of speed and heat (too deep and too fast overheats it), shorter radar and laser reach, lightning lighting the clouds from inside, and the first sound from outside in the game (wind and thunder, since there is air); a fight changes level, diving to shake a chaser, climbing to gain speed against the pull; height fog computed in the shaders and a few translucent cloud layers, cheap on phones; auroras at the poles and a moon or two
- [x] Corona: prominences arcing over the limb and falling back as coronal rain, sunspots drifting, ships' radiators glowing red (no heat shimmer)
- [x] Event horizon: the classic image of a black hole, a flat accretion disk around the round shadow, its far side bent over and under the shadow by the lens, the thin bright ring of light grazing it; the disk as smooth glowing gas, white-hot to peach and orange, in soft clumps turning the way the rocks circle, its near side a bright band across the shadow, its far side a broad halo over and under it, the side streaming towards us much brighter, never shimmering
- [x] The derelict is the PAAA 01, "Per aspera ad astra", a world ship from a long-gone, more hopeful age: no sponsors and no neon on it (the Victory Cola sign goes), its name and motto painted on the hull like a ship's lettering, weathered, chipped and scratched, with a faded registry and the emblem of a united Earth; its dead drifting frozen around the break, crew and settlers blown out when it broke, in work suits and everyday clothes, rimed with frost, turning slowly (low poly, never gory); rows of windows with emergency light flickering here and there, shattered biodomes with frozen gardens, red beacons, frost on its shadow side, crystal mist at the break pattering on a hull flying through
- [x] Every arena its own light and color mood and nebula: Saturn cool silver and gold, the Corona orange-white, the Belt dusty and warm, the Event horizon deep violet
- [x] Grounds that show they have been walked and worked on: patches of fine dust beside bare rock, and on airless worlds the traces of people that stay for millennia (bootprints, rover and crawler tracks, sled ruts, scars of ships that slid along, landers' blast rings), thick round depots, stations and claims and thinning out into the wilds; a ship scraping the ground leaves its own mark (`src/world/traces.ts`)

### 5. Game modes

- [x] Race: three laps through eight gates, lasers on; rooms play deathmatch, race, or both in turn
- [x] Last Clone Standing: three clones a round, a ship whose last clone dies is out until the next round (with a solar flare driving everyone into a corner)
- [x] Capture the Flag (two sides, Orange and Blue, with sponsor cores) and the President's Fleet (everyone on one side against his battleship)

### 6. Tactics

- [x] Torpedoes: few shots, homing, can be shot down with the laser
- [x] Items: sponsor probes with a twin laser, plating, torpedoes, overdrive or repair; a dead clone's fly out again
- [x] Silent running: a cold ship without drive is harder to detect
- [x] Decoys: a decoy a torpedo locks on instead of the ship

### 7. Spreading the game

- [x] Kill clip as a short video to share: the death in the sponsor break, recorded in the browser and shared through the device

## Ideas

Ideas Johannes has named that are not built yet, with the day they came up. One goes in the moment it is named and not built at once, and out once it is built (then the README has it) or dropped.

- 2026-12-18 (designed): The clone's kit: cheap printed suit at first; boots, gloves, a proper pressure suit (a small real gain) and a bottle of good spirits bought at Rask's, Pim's and the Gullet. Alcohol is banned by the Ministry and drunk anyway, so a good bottle is worth a lot in trade. Kit dies with the clone, but the dead clone stays a while where it died, marked on the HUD; the Host may fly up and strip it of what survived (a laser, torpedo, rock or ram holes the suit; boots often survive; g-load, heat, cold, air or a well leave everything; a self-destruct or nova nothing). The Host wants only the loot, never the body.
- 2026-12-18 (designed): The reclamation drone: nothing is left lying in space. A small, very quick PrintMe Bodies drone, seen flying in, latching on and towing the body away to the nearest printer to be rendered into biomass; that is why the system is clean of bodies (the Derelict lies outside every route). Looting the own corpse is a race, usually winnable, sometimes the body drifts a long while, and once or twice the drone snatches it in front of the Host's nose. The drone is taboo: shooting or ramming it brings a stiff fine on the debt and Rask's fury; it cannot be destroyed.
- 2026-12-18 (designed): Macabre gags: Spare wears the very boots a drone once snatched from the Host's corpse (Nicole: "Host… are those your boots?"); PrintMe's loyalty card (a stamp per death, every tenth print free, a gift basket at the hundredth); back-room prints that come out wrong for one life (left-handed, hiccups, a slight squint, a sixth finger); the clone's last words from how it died, the best replayed by Nicole and kept in a logbook on Pim's shelf; a death album (a card per cause of death, full rows pay); stunt deaths for Bellamy Crisp's ad shoot (paid to die, the print booked anyway); the neighbours' couches in Rask's cellar, now and then one empty. Not sponsored obituaries.
- 2026-12-19 (being built): Rooms lived in, never sterile: junk in corners, a patched pressure suit waiting for repair, tools, extinguishers (one dented and empty), first-aid kits (one torn open), a dangling cable sparking that nobody minds; Rask's computer with a lever-arch file beside it (paper never dies), a dead houseplant, a PrintMe pin-up calendar; the Gullet full of glasses and bottles, idle and drunk bystanders; waiters with trays of champagne flutes and guests in the Ballroom; a commissioner dresses in discreet grey.
- 2026-12-19 (designed): Biomass and rats, a light running gag. Anything of flesh lying about is biomass and recycled without scruple ("biomass" used now and then for a dead clone); a dead plant is nobody's biomass. Rats came to every place in ships' holds and eat everything dead: clones (so the drone hurries), paper (Rask guards his binders), cardboard (a gift-wrapped bottle's box "won't last the night") and each other; a drone takes a dead rat too. They are shy and clever: never near a healthy armed person, at once on a wounded or motionless one. Spacers' proverb: many dead rats lying or floating in a sector mean danger (no air, gas, radiation), since normally they would have eaten each other, like the miners' canary. A Rockborn side job vents a rat-infested sector by opening its vent valves, with realistic physics: the room empties over tens of seconds to minutes by its volume and the opening, a draft near the opening only, the rats stay where they lie and die of the lack of oxygen.
- 2026-12-18 (cause unknown): In a playtest of Cold Boot the brake held at 12 m/s in bay 3 left the hull drifting backwards at 4 m/s for some 18 s, seen once. The job harness's flight computer with the scrap hull, braking at 12 m/s in the bay with and without the autopilot, along the lane and slanting down into it, the nose along the flight or turned away, never drifts back (in free drift the brake leaves a creep of 1 m/s forwards). Not reproduced; the next time it is seen, `game.recorder.download()` keeps the flight for a test.
- 2026-11-12 (designed: `docs/worlds/`): Races that are fun: flown low over a world's ground under its gravity, the hover field keeping every ship gliding over any world's ground (no clone dies of a floor, the campaign's too), lift in air, tracks from one place to another with branches, a crash costing seconds, the overdrive putting the ship onto the crosshair's line whatever lies there and a boost with a risk in races, a strong sense of speed; deathmatches half in free space, half over worlds.
- 2026-11-04 (begun: Rask's office at the end of chapter 1, Rask and Hedda in the flesh, see campaign/scenes): The campaign's people in person: for the moments that count the clone climbs out of the cockpit, short scenes through its own eyes (Rask's office in the depot, later Patience's galley), the people there in the flesh; in flight and in the clamps they call as holograms (see docs/campaign/STORY.md).
- 2026-11-04 (far future): the `WebGPURenderer` of three.js, with its `MeshletDrawingPipeline` (meshlets of 64 triangles, culled and simplified per cluster on the GPU, indirect draws), an experimental addon whose gains are largest in raw scenes bound by vertices and smaller in scenes that already have their own levels of detail and culling. The game draws with the `WebGLRenderer`, its own shaders and the `EffectComposer`; moving means TSL node materials and their post-processing, a rewrite of every shader. Worth it only if a measurement on a real GPU (`?fps`, `?bench`) shows the frames bound by the CPU (draw calls), where WebGPU helps, rather than by the GPU's fill.
- 2026-11-02: A solo campaign: a story through the solar system (exploring, bounties on bandits, escorts, wild races and fights) in which the Host earns the fame to be admitted to the President's Games, and a fourth ship to unlock.
  - Solo only: online rounds stay fair and alike for everyone, the campaign changes nothing there.
  - The ship starts as scrap without even a laser; menial jobs pay for the first laser, which mines rock, then the first missions (escorting a freighter); the torpedoes, the hook and the overdrive come later. Nicole is aboard from the start; upgrades of her too (her voice changing, say). Everything the tournament ship has is earned on the way.
  - The fourth ship: the campaign's own, built up from scrap to mighty, as strong as the Sovereign.
  - 2026-11-04: Its name is **Lot 7731**; the title screen shows it in the making until the first slice (`docs/campaign/STORY.md`, section 10) is playable.
  - Places, not the arenas: planets, moons, asteroids and stations in orbit around them (around Pluto, say), as they really are; beyond Pluto the bodies found there and imagined ones (a ninth, tenth and eleventh planet), with trading stations and outposts everywhere. No travel to other stars: humanity is still bound to the solar system and what lies around it. The black hole is a primordial one not far beyond the solar system, its way there still to be explained. The worlds look grand.

## Domains

- `solartournament.games` (main address) and `solar-tournament.games` (redirects to it) are registered at GoDaddy, DNS at Cloudflare.
- `solartournament.com` is not registered; it was available on 2026-10-18. `solartournament.org` belongs to someone else (paid until 2027-01-28).
- `.game` is too expensive at around $300/year; `.games` costs only a few euros.

## Ads in the sponsor break

- Connect a real ad network: a class implementing `AdProvider` from `src/game/sponsors.ts` replaces `SatireAds` (`src/game/satire-ads.ts`).
- **Johannes' rules for any ad network, not negotiable:**
  - Ads stay inside the small sponsor slot (`#ad-slot`). No full-screen ads of any kind: no interstitials, no vignettes, no rewarded video that takes over the screen, no anchor or side-rail overlays, no Auto ads.
  - No misleading ads (fake download or play buttons, fake system warnings, bait). Serious advertising only.
  - A network that breaks these rules is removed.
- Candidates checked on 2026-10-19:
  - Google AdSense **H5 Games Ads** (Ad Placement API): out. Its interstitial and rewarded formats are full-screen.
  - Google AdSense **display unit** (fixed size in `#ad-slot`, Auto ads off, vignette and anchor off): the only candidate open to a small site. Blocking controls exist (advertiser URLs, general and sensitive categories, Ad review center for single ads). Risk: Google forbids ads "on screens without publisher-content" or used "for … behavioral purposes"; a pure waiting screen may count as one. The sponsor break would need real content around the ad (Nicole's line, the round so far, who killed the clone). Needs the Google-certified CMP (Google offers its own) for personalized ads in the EEA, UK and Switzerland.
  - EthicalAds (no tracking, one small ad): developer sites with 50k+ pageviews a month only. Carbon Ads: hand-picked tech sites. Neither fits a game today.
  - AppLixir (rewarded video, 5,000 daily active users minimum) and AdinPlay/Venatus: built around video and full-screen formats; check against the rules above before considering them.
  - Direct sponsors in the slot, sold by hand: fits the lore and the rules best, needs an audience first.
- Ad networks forbid rewarding clicks on the ad itself; the clone boots from a button of its own, never from a click on the ad. Check the chosen network's policies before connecting it.
- Privacy: consent banner (GDPR) as soon as personalized ads are served.
- Privacy policy (`datenschutz.html`, section 6 "Werbung"): it states that only satire ads run and no ad network is connected. Before the first real ad is shown, analyze the chosen network exactly (what it collects, cookies and storage, third-country transfers, consent) and take over its own privacy wording for section 6: name, processed data, legal basis, consent.

## Later: a youth edition for Poki

Long term, not on the roadmap yet. First learn with SolarTournament what works (flight feel, rounds, bots, multiplayer); then, maybe, monetize it as a separate, colorful edition on [Poki](https://poki.com), the curated web games portal. This game stays as it is.

**Poki in short** (checked on 2026-10-20, from sdk.poki.com and its deals and quality guideline pages):

- Curated: every game is chosen by hand; Poki for Developers is a closed beta, games are submitted through a form. A free playtesting tool can be used before any deal, with no obligation to publish.
- Technical: first download under 8 MB, 16:9 canvas, Poki SDK mandatory. Only Poki's own ads; any other ad network, tracker or external service needs Poki's written consent. Soft release before the full launch.
- Money: ad revenue share. Players Poki brings: 50/50. Players the game brings itself (direct, bookmarks, search, own community): 100 % to the developer.
- Deals: web exclusive by default (Poki's pages say 5 years in one place, 7 in another; check the actual contract). Steam, app stores and consoles stay free; Discord and YouTube Playables count as web and would break exclusivity. Alternative: non-exclusive, a one-time flat license fee, no revenue share.
- Content: safe and inclusive for all ages. Mildly inappropriate content (light dating mechanics, suggestive jokes, violent scenes) must be removed or reframed. No look-alikes of known IPs.
- Chat or user-generated content only with Poki's approval and Poki's moderation tools.
- Multiplayer tools, free: Netlib (`@poki/netlib`, peer-to-peer over WebRTC datachannels, Poki hosts signaling and STUN/TURN; beta, contact Poki before going live) and AUDS (a data store for levels, leaderboards, turn-based play).

**What already fits:** a static site of about 3.3 MB, touch, gamepad, fullscreen on phones, bots that fill free places, tournament links, no free chat, the respawn break as the natural ad moment.

**What a youth edition would have to change:**

- Setting: no Orange President, no United Solar States, no deportations, no "die for the President", none of the announcer's racist satire lines. A neutral, cheerful sci-fi tournament instead.
- Nicole: a friendly flight computer, not flirting, not "a little indecent".
- Death: respawn without remembered pain and rotting souls. Cartoon explosions, no blood (there is none now either).
- Satire sponsors and the ad blocker scolding: out; Poki's ads only.
- Trystero and the public Nostr relays: replaced by Netlib (which also brings the TURN server from roadmap item 2).
- Onboarding: fun within seconds. The flight school shrinks to a few drills or becomes optional; the autopilot stays the default.
- Look: bright, colorful, "quietschebunt" (Johannes' word).
- Licensing: the game is AGPL and runs on solartournament.games. A web exclusive deal would need a separate license from Johannes as rights holder for the youth edition's own code and assets, and the edition must not appear on another web portal. Otherwise only the non-exclusive deal with a flat fee remains.

**Open conflict with the ad rules above:** Poki's SDK shows its own full-screen breaks (commercial breaks between rounds or after a death, rewarded breaks the player opts into). Johannes' rules for this game forbid every full-screen ad. For a youth edition on Poki, decide first whether those rules apply there too; if they do, Poki is out.
