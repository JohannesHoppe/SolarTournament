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
  - Without the server's receipts (`src/net/receipt.ts`: its function down, or its secret not set) two tabs of a modified client can take a small room's lead: a late lead with as many followers as the room and a forged older join goes ahead (`largerGroup` in `src/net/session.ts`; needed so that two honest groups that met late become one). With receipts, one who was in the same room before and comes back with a changed client still holds the old time.
  - What D1 counts for the subscribe path's `COUNT(*)`, and a rate limit for `/receipt` and `/push` (`/turn` has one, checked by hand with `npm run verify:limits`; the free plan's rule would have to name all three).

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

### 8. The story

- [x] Lot 7731, the solo campaign (`docs/campaign/STORY.md`): one nobody's road from a scrapyard on Psyche to the President's Games, flown alone from the title screen, with its own ship built up from scrap to the Magpie, Nicole restored module by module, the people in person and the places as they really are; solo only, nothing of it counting online but the Magpie

## Ideas

Ideas Johannes has named that are not built yet, with the day they came up. One goes in the moment it is named and not built at once, and out once it is built (then the README has it) or dropped.

- 2026-12-28 (begun: the Gullet is built, see README "Talk and touch in the Gullet"): Answers in the scenes in person, as in a point-and-click adventure: at two or three beats of a scene the Host picks one of two or three short answers (plain, cheeky, a flirt or an insult), by key, stick or tap; the answer is text, the reply is spoken. Every answer leads back to the story, none is a dead end; what differs is the reply, and now and then a small consequence remembered later (a price, a drink on the house or none, a line chapters on), kept like the campaign's choices. Flirts and insults in the vein of the bawdy adventures of the eighties: innuendo and quick comebacks, the Host usually the butt of the joke, the other always free to turn it down; only between adults (Pim is fifteen: with her never a flirt, never an innuendo, not even beside her), insults at a person's deeds and vanity (a man who is an ass is told so), never at what someone is. Sex is an ordinary part of life out here: crews are months under way with nothing to do, they sleep with each other and talk about it as plainly as about the food. Said frankly, wanted by both, and now and then the Host does not get turned down: then the hatch closes and the picture cuts to the morning after; the act itself is never shown nor described. The link makes its own joke of it: whatever the clone feels, the Host feels too, and Nicole has been listening all along. First in the Gullet, then Rask's office. No answer picked for a while: the scene goes on with the plain one.
- 2026-12-28 (begun: the Gullet is built, see README "Talk and touch in the Gullet"): Things to touch in the scenes in person, as in a point-and-click adventure, and people who scold the clone for it: whatever the clone looks at within its arm's reach is marked, the trigger touches it. In the Gullet a bottle pushed off the counter: under Ceres's 0.029 g it takes some 2.7 s for the metre to the floor and lands at 0.75 m/s, as if dropped from 3 cm on Earth, so it does not break, it bounces, and Kesh has watched it all the way down; thrown at the rock it breaks, and is put on the tab. In Rask's office the calendar, the binders, the tube lamp to set swinging, the cigar; in the galley the logbook and the death album. The same thing touched again gets a sharper line each time, the third time a consequence (a few Solar Coins, no more drinks). Never needed to go on with the story, never in the way of a line being spoken.
- 2026-12-28 (decided: we try it; Johannes signs up through his business and pays the fee himself): The campaign on Steam for a small price, the tournament free in the browser for everyone; the story's button on the site leads to Steam, the Steam version plays the whole campaign and the online tournament with the browser's players. A soft lock only. The order to try it in: the prologue and chapter 1 free in the browser first (costs nothing), then, if people like it, Steam's fee ($100 an app, before anything can be shown there, a demo included), the game's page as coming soon with the demo on it, wishlists gathered, and the sale last (the page up two weeks at least, 21 days after the fee; Steam's documentation, read 2026-12-28). The Steam version is for desktops (Windows and Linux first, the Steam Deck with them, a Mac later): the campaign is built and measured for those, mouse and keyboard or gamepad. Phones and tablets stay supported for the online tournament in the browser, and its arenas and race worlds keep their frame rate goal there. Open: the price, how much of the story the browser plays as a taste, the shell around the game (a new dependency, needs Johannes' yes), builds kept at the site's protocol version, saves carried over, and before the fee is paid the licenses of everything shipped read for paid distribution. Read so far (2026-12-28): the figures (MIT, CC0), Saturn's maps (CC BY 4.0, commercial use named), the voice models (Apache 2.0, MIT) and NASA's pictures (commercial use without any endorsement implied) allow it; the voice files spoken by espeak-ng go out under the GPL with their notice, beside the code, in the Steam version too. Open: the star catalogue, whose distributor speaks of scientific use only and does not own the copyright (another source with clear terms, or the generated sky); the invented brands' names, looked up on 2026-12-28 by a web search alone (US marks mostly; an office's own register, EUIPO's and DPMA's among them, still to be asked before the sale). Taken, so the game does not use them: PrintMe, Space Burger, DreamLink, Oxygen+, also Galaxy Burgers and Burger Universe (both applied for), Big Bang Burger (another game's). Nothing found against BodyPress, Andromeda Burger, NapCaster, CarrierCare, Orange Steaks; none against Victory Cola either, though VICTORY is a brewery's mark for soda. The oxygen company is called Oxygen, nothing more (Johannes: so banal that it says what a time it is in which even that is sold): the plain word for the thing it sells, without the plus of the real company Oxygen Plus. ESA's Hipparcos catalogue is no way out for the stars, its license is non-commercial (CC BY-NC 3.0 IGO). Being tried: Wikidata (CC0), which answers with the stars' places and magnitudes, though every band mixed (the visual one has to be told by its qualifier) and hardly a color index (a color would come from the spectral type); whether its bright stars are complete is not known yet. Steam's survey asks for everything made with AI that players see or hear: artwork, sound, story and translations, not the voice alone.
- 2026-12-28 (begun: the drunk's bottle and the bottle the drone leaves adrift are built, see README "The bottle adrift"): The bottle put to more uses: besides the bribe to whoever holds the debt, the round for Patience's crew and the night at Kesh's, a payment or a small favor offered as an answer in the later scenes.
- 2026-12-28 (next; Quill’s, Hedda’s and Kesh’s are built, see campaign/talks; the list approved by Johannes): Every character has a need the Host can find out and, if it wants to, meet; it makes them people. Three steps, none of them marked on the HUD: a hint (a thing in the room, a half sentence), a question among the answers, then the need met by something the game already has (a bottle, a detour on a job, a thing found, time spent listening). A need may be a small side mission of its own, flown with what the game has (Kesh's cave: a mining charge set in the rock behind her bar; Pim's name: painted where it stays, under a searchlight's nose; Hollow Jack's name: found in a wreck's log; Spare's present: fetched from a place only he remembers); it shows on the job board only once the Host has found the need out, under the person's name, and pays no coins but the scene. Never needed for the story, never a list of tasks to work off; what it brings is a scene and a small thing remembered later, never a purchase of affection. First sketch: Pim, to exist somewhere, her name on something that lasts; Rask, one guest who comes without owing him; Kesh, the bigger cave her husband wanted; Crisp, one honest opinion of his cola; Hollow Jack, to be called by his own name; Perihelion, someone to talk to who does not cheer; Vey, someone who listens to the same story once more; Spare, something that is his and not the Host's; Ma Tally, her own books balanced; the President, applause, which never fills him: the one need in the game that cannot be met (Johannes: this person will never be happy). In the Ballroom the Host may clap, and clap again; each time he glows for a moment, then asks for more, louder, longer, compared with the last time, and the only way out is to stop. No scene of thanks, nothing remembered: he has forgotten the Host by the next guest.
- 2026-12-28 (being decided with Johannes): the Host's own needs in the campaign, four of them, falling by the jobs flown and shown on the job board: thrill (falls fastest: races, the Pit, stunts), food and drink (the galley's soup, a drink at Kesh's), company (talks, visits, favors), tenderness (a dance, an evening, a night). Neglected, they never touch the flying or the ratings; what they cost has to come from the Host himself (proposed: he helps himself in the most stupid way, on the player's coins; he goes on strike once all four are empty; a small reward while all are met). Never online.
- 2026-12-28 (part of the needs): after Hedda's evening (built, see campaign/talks) she is the captain again; once, chapters on, she is not: a word or a hand on the shoulder at Pluto, the night before the Ladder.
- 2026-12-18 (begun: the kit, the body, the drone and the gags are built, see README "Biomass, bodies and rats"): the clone's kit shown where the Host sees it, on the title screen's pad and on the clone's hands and feet in a scene in person; the logbook of last words and the death album as things on the galley's shelf (they stand on the job board); the neighbours' couches seen in Rask's cellar, not only named.
- 2026-12-19 (being built): Rooms lived in, never sterile: junk in corners, a patched pressure suit waiting for repair, tools, extinguishers (one dented and empty), first-aid kits (one torn open), a dangling cable sparking that nobody minds; Rask's computer with a lever-arch file beside it (paper never dies), a dead houseplant, a BodyPress pin-up calendar; the Gullet full of glasses and bottles, idle and drunk bystanders; waiters with trays of champagne flutes and guests in the Ballroom; a commissioner dresses in discreet grey.
- 2026-12-19 (begun: biomass, the proverb and Pest Control are built, see README "Biomass, bodies and rats"): rats gnawing at a body that lies where there is air to breathe (no place flown in the campaign has any yet, so no body lies there), the drone hurrying the more for it.
- 2026-12-18 (cause unknown): In a playtest of Cold Boot the brake held at 12 m/s in bay 3 left the hull drifting backwards at 4 m/s for some 18 s, seen once. The job harness's flight computer with the scrap hull, braking at 12 m/s in the bay with and without the autopilot, along the lane and slanting down into it, the nose along the flight or turned away, never drifts back (in free drift the brake leaves a creep of 1 m/s forwards). Not reproduced; the next time it is seen, `game.recorder.download()` keeps the flight for a test.
- 2026-11-12 (designed: `docs/worlds/`): Races that are fun: flown low over a world's ground under its gravity, the hover field keeping every ship gliding over any world's ground (no clone dies of a floor, the campaign's too), lift in air, tracks from one place to another with branches, a crash costing seconds, the overdrive putting the ship onto the crosshair's line whatever lies there and a boost with a risk in races, a strong sense of speed; deathmatches half in free space, half over worlds.
- 2026-11-04 (far future): the `WebGPURenderer` of three.js, with its `MeshletDrawingPipeline` (meshlets of 64 triangles, culled and simplified per cluster on the GPU, indirect draws), an experimental addon whose gains are largest in raw scenes bound by vertices and smaller in scenes that already have their own levels of detail and culling. The game draws with the `WebGLRenderer`, its own shaders and the `EffectComposer`; moving means TSL node materials and their post-processing, a rewrite of every shader. Worth it only if a measurement on a real GPU (`?fps`, `?bench`) shows the frames bound by the CPU (draw calls), where WebGPU helps, rather than by the GPU's fill.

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
