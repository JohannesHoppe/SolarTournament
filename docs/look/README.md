# The look of worlds and rooms

How a place in SolarTournament gets its atmosphere: the rules for every world, building and room, the ones that stand and the ones still to come. Read this before building or changing a place, and hold its pictures against the checklist at the end. The numbers live in the code's constants; the README's section on the light of a world without air says them for players.

A place looks sterile for the same few reasons every time: light from everywhere, so nothing casts a shape; bare smooth surfaces; nothing to judge a size by; things that stand on the ground without touching it; windows that are white tiles. Each rule below removes one of them.

## Before you make anything

**This holds for every object, however small and however briefly asked for.**

1. **Say in one sentence what it is for, who made it and who looks after it.** Its shape follows from the first, its surface from the other two.
2. **Look up its kin in the catalogue below** and build it with the modules named there, by the rules named there. An object like one that stands already obeys the rules that one was made by; it never starts over from a box.
3. **Give it a surface class** from the table below. A plain color is no surface.
4. **Look at its picture alone, at full size**, against the checklist at the end. What does not convince is built anew before anybody sees it.
5. **Write down what was learned.** A new kind of thing gets its row in the catalogue, a new lesson its rule in this guide, in the same commit, and every object of that kind that breaks the rule is mended too.

### The catalogue

| Kind of thing | Built with | An example to follow | What it must have |
|---|---|---|---|
| A world in the sky | its real map (`gas` in `landmarks.ts`), else `face.ts`, stood there by `insky.ts` | Saturn over Enceladus, Eris | a face with a relief, never a plain ball; in view of whoever arrives; a night side all but black |
| A world's ground | `reliefGround`, `soil.ts`, `stones.ts`, `traces.ts` | Callisto, `valhalla.ts` | a soil that tells its history, stones and traces for scale |
| A cliff or a steep wall | `steepSides`, `rafts.ts` | Europa's rift, `lineae.ts` | read from the side, bays and beds, scree at its foot |
| Rock worn by water or air | `eroded.ts` (walls, stacks, blocks) | Titan's strait, `throat.ts` | several ages of it at once, an origin, no two alike |
| Ice eaten by the sun | `eroded.ts` (spires) | Valhalla's spires, `battlefield.ts`, `hulk.ts` | groups of several shapes, runnels, dust at the foot, broken blocks |
| A jet of vapor or dust from the ground | `plumes.ts` (`jets`) | Enceladus's plumes, Triton's geysers | billows without a gap, wisps, a lit and a dark side, grains among them |
| Broken ice | `eroded.ts` (plates), `rafts.ts`, `frost.ts` | the Crack's plates, `crack.ts` | flat faces, stepped edges, rubble, a wall it came from |
| A rock or a chunk of ice adrift | `rocks.ts`, `ice.ts` | the Belt, the Rings | broken faces and worn edges, never a ball (`Facet`), a relief map, a billboard from afar |
| A liquid | `seaSheet` in `kraken.ts` | Kraken Mare | mirrors its shores and what stands in it |
| A building on the ground | `outposts.ts`, `footing.ts`, `windows.ts` | the listening post | a form from its purpose, a footing and a bank, rooms behind its windows, an airlock |
| A town | `ceres.ts`, `occator.ts`, `works.ts` | Occator | natural ground first, quarters where it lets people build, one plant with mains to all of it, ways between the houses, its litter |
| Rubbish round a settlement | `litter.ts`, a site's `litter` and `town` | the Boneyard, Occator | heaps where it was always tipped, single pieces between, thinning outwards; none round the rich |
| A puddle | `puddles.ts` | Occator's glaze, the Host deck's coolant | a source it ran out of, a ragged shore, a mirror |
| Work going on | `yardwork.ts` | the Boneyard's welders | a source for every light, its light on what lies beside it, sparks flying as they do in vacuum |
| A drive's bell | `nozzle.ts` (`bore`, `bores`); a fighter's `bellInside` in `ship/lofts.ts` | the world ship's engines, `shapes.ts` | an injector at the bottom of its throat, cooling tubes down its wall, soot, scorched metal, cracks; hot in the throat while it idles; never an empty bowl or a glowing disk |
| A great ship or a hull of the rich | `plates.ts`, `fleetarmor.ts` | the Clemency, `cruiser.ts` | an outline that says spaceship, armor of plates, radiators, a drive |
| A working hull | `patchedPlating`, `barge.ts` | Patience, `patience.ts` | loads strung along the drive's line, patches, no deck and no mast |
| A load of rock or ice | `load.ts` | the ore barge, the ice tugs, `barge.ts` | the field's own rocks and ice, broken along flat faces, never a smooth many-sided body in one color; ice in the sun stays below white |
| A structure of the Games | `gates.ts` | a race's gate | housings with depth, copper windings, struts, lamps under guards |
| Small gear one flies up to (buoy, probe, core, canister) | `mining.ts`, `items.ts`, `powercore.ts` | the Belt's claim buoys | a body with parts, a lamp with a lens, a surface that catches the sun |
| A hull hundreds of meters long, plain and old | `hullSet` in `shapes.ts` (`frameRing`, `outfit`, `lattice`) | the world ship PAAA 01 | frames as girders with flanges, armor in courses between them, windows in slots, tanks, pods and pipes hung on, a lattice for every spar; a wound is torn through everything it crosses (paint, band, skin, frames) and shows the decks behind (`furrow`), on the flank the sun lights |
| A wreck | `wrecks.ts`, `hulk.ts`, `bridgetower.ts` | the Steadfast | torn edges, frames and decks inside, the ground thrown up round it |
| A sign or a logo | `view/logos.ts`, `richSign`, `wrappedSign` | Highball | the brand's logo, bent to the body it hangs on |
| A room | `cladding.ts`, `fittings.ts`, `fixtures.ts`, `lamps.ts`, `clutter.ts`, `mirror.ts` | Rask's office | lamps to see, shadows, things lying about, somebody there; walls that know their floor and ceiling; a mattress or a blanket from `bedding.ts`, never a box |
| A cupboard, a counter, a desk | `fixtures.ts` on `paintedSteel` | the galley's counter | doors, drawers, hinges, latches, a kick strip, a steel edge |
| A person | `view/stage.ts`, `view/crowd.ts`, `view/personlook.ts`, `tools/people/shade.ts` | Rask in his office | a real posed figure, clothes that fit who they are; its colors in the room's light, a dye or a print never glowing (`personLook`); a face with depth, never a doll's: its own shade in the eye sockets, under nose and chin (`shade.ts`, run after every rebuild), its photograph's creases and pores in relief, blotched skin, wet eyes; single hairs laid over the scalp softly, never cut out; hair lies in locks combed one way, never a smooth cap; a crowd turns to what it came for, in loose ranks with gaps |

### The surface classes

What shines tells who looks after a thing. There are two kinds of surface, worn and dull or kept and polished, and both have to be seen for either to work. The numbers are the final ones, a map's value times its factor; the reflection is `envMapIntensity` with `shine()`; the glint is where `glintHeld` caps the sun's highlight, a white wall in the sun being about 1 and the bloom starting at 0.88. They are the values to start from; the picture decides.

| Class | Roughness | Metalness | Reflection | Clearcoat | Glint | For |
|---|---|---|---|---|---|---|
| Rusted, dusty, sooty, rock | 0.75–0.95 | 0–0.35 | none | none | 0.2 | wrecks, rigs, racks, depots |
| Painted and worn | 0.6–0.75 | 0.2–0.45 | none to 1 | none | 2 | haulers, gates, stations |
| Painted and kept | 0.3–0.4 | 0.1–0.3 | 1 | 0.5 | 4 | fighters' new plates, buoys, torpedoes |
| Bare scraped metal | 0.25–0.45 | 0.85–1 | 0.8–1.1 | none | 2 | edges, tools, canisters |
| Polished metal | 0.15–0.3 | 0.95–1 | 1.2–1.6 | to 0.6 | 3 | cores, copper, the drone's steel |
| The elite's gold | 0.28–0.42 | 0.95 | 2.2–2.6 | 0.5 | 3 | the elite alone |
| The elite's lacquer | 0.24–0.39 | 0.3 | 0.8–1.2 | 0.5–1 | 3, on walls over 50 m 1.6 | yacht, floating city, battleship |
| Glass | 0.04–0.12 | 0 | 0.9–1.5 | to 1 | 2.5 | panes, domes, canopies, bottles |
| Foil | 0.32–0.44 | 0.7 | 1–1.3 | none | 2.5 | satellites, probes, sails |
| Solar cells | 0.22 | 0.35 | 1.2 | none | 2.5 | wings, solar fields |
| Rubber, cloth, paper, stone | 0.7–0.95 | 0 | none | none | free | cables, fabrics, decks |

- What is polished mirrors the place it is in (`shine`, drawn for every arena by `src/view/mirror.ts`): give a material `shine()` and it shows the planet and the ground around it; never paint a mirror picture for one object.
- **What moves shows in a mirror too** (`src/view/shipmirror.ts`): every material with `shine()` shows the ships flying past it by itself; a surface that reckons its mirror in a shader of its own (bare ice, a sea) calls `mirroredShips` there.
- A metalness above 0.6 always has something to mirror, or it is black.
- Glass is never metal. Every pane and dome of a building or a hull is `paneGlass` (`src/view/glass.ts`), a lit window `litWindows` (`src/view/windows.ts`), never a material of its own (the President's golden dome alone is lacquered): both mirror their place and the ships flying past, and a clear pane throws back as much light as a dark one.
- Polished is only what somebody wipes: what the elite owns, and what lives depend on (a buoy, a suit's visor).
- A flat wall is held lower than a curved part: it flashes whole. So are a hull's long flat facets (the Sovereign's nose, the Clemency's slopes, a hangar's floor): the look towards the sun, along the hull, is the picture that shows it.
- A bottle's glass is dark and rich, never milky: hardly any paint, glossy, its color from the light that comes through it, a paper label dull on it (`litGlass` in `src/world/gullet.ts`). A bottle standing about has its label and something left in it (`bottles` in `src/world/clutter.ts`); only one knocked over or back in its crate is empty.
- Ice has its own way with the light, see below.
- A new world of ice names the planet over it in `MIRRORED` (`src/world/landmarks.ts`), so its bare ice mirrors what its sky shows; one without a planet mirrors the black sky. Ice under old dust (Ganymede) is `dusty` in `reliefGround`: it lies bare and glitters only where the land's tone is bright.

## Light

- **One game, one light.** The tournament's arenas and the story's places are the same solar system seen by the same eye: a place's sun follows from the sunlight that reaches it (`sunIn` in `src/world/light.ts`), its colors stay muted, its shadows dark and without a color lifted into them. A mood sets itself apart within those bounds, never beyond them; `src/world/mood.test.ts` fails on one that does.
- **One light leads.** The sun does the work and everything else is far weaker. On a world without air the sky is black and gives almost nothing back: the ground gets a stronger sun and less than half of the sky's light (`BARE_SUN`, `BARE_SKY` in `src/world/space.ts`), and so does a hull in open space (`OPEN_SKY`). When in doubt, a little darker: an evenly bright place has no depth. A thick air is dim too, never daylight all round (the sky and the haze's light in `src/world/highball.ts`, `kraken.ts`, `jupiter.ts`).
- **A glare has no edge.** The light round the sun or a lamp falls off with the distance and runs out into the dark; a halo that ends in a rim looks like a disc stuck onto the sky (`SUN_GLARE` in `src/world/space.ts`).
- **Old white is not white.** What has lain in raw sunlight for centuries is yellowed, grey and stained, its paint reflecting a third of the light at most: a clean white hull in the sun burns out every shade on it and looks like a lamp. Bright white belongs to the elite. A pale object is photographed from the sun's side, from the side and against the sun: against it, it has to be nearly black. What flashes on worn metal, foil or solar cells is held (`glintHeld` in view/skylight, at most about 0.45 on the junk), so a mirror angle gives a flash on the piece and never a halo round it.
- **A shadow is dark, but not empty.** What reaches it is the sky's light, shaped by the ground's small relief (`src/world/soil.ts`), so a shadow still shows form. Where pilots fight in the shade and a planet stands bright over it, the place's sky says so (Callisto's under Jupiter: `ambient` in `src/world/arenas.ts`; more in Valhalla's gorges, whose sunlit walls of pale ice light the shade between them). Never lift a place that looks too dark with an even glow: turn the sun, or give it a lamp that is there to be seen.
- **The sun stands low** wherever the place allows it. A low sun draws every bump; one overhead flattens everything.
- **No fog and no rays of light in vacuum.** Haze belongs to worlds with air (`src/world/air.ts`, `src/view/haze.ts`); smoke and dust in the air belong to rooms. An air's clouds follow its weather: storm towers only where it storms (Jupiter), still flat layers over Titan and Venus (`layered`), never dark columns standing in a calm sky.
- **A thing glows only if it is a lamp**, neon, a screen or hot. A wall that has to be seen in the dark gets a lamp near it, not an emissive color. `src/view/skylight.test.ts` names every file whose materials shine and why; a new one needs its reason there.
- **The sun never blinds in a polish.** A flat plate of lacquer or gold mirrors the sun a thousand times as bright as a white wall, and the bloom washes the whole ship away: its glint is held (`glintHeld` in `src/view/skylight.ts`). Bare ice and a sea are the exceptions (`DAZZLES` in their shader): flown at against a low sun they dazzle for a moment.
- **What is rough never flares.** Every lit material's glint is bound by its roughness (`GLINT_BY_ROUGHNESS` in `src/view/skylight.ts`): 3 for a polish (roughness 0.15 and under) down to 0.2 for rust, dust and rock (0.65 and over). A material's own `glintHeld` only holds it lower.
- **What burns lights what is near it.** An explosion, a hit or a nova that only glows itself looks pasted on: it goes through `Effects.explosion` or `Effects.sparks`, which throw light on the rock and hulls around (`view/blastlight`). It is there in an instant and glows out slowly, white-hot to ember; hits on one spot feed one glow, so nothing strobes. A light on a surface stands off it, towards the eye, or it only grazes the stones. Among pale things (ice, frost) it burns lower, or they go flat white.
- **Dark before the greatest light.** For a nova and the battleship's end alone the picture goes nearly black for a tenth of a second first. Used for anything smaller it wears out.
- **One leading color a scene, on dark.** A shape comes out of the dark by its edges, then light wanders over it. Never while the Host flies: rock ahead is always seen.
- **Rock is dark, and as battered as a moon.** It throws back 5 to 20 % of the light, and it carries what the worlds' ground carries (`rockLayers` in `src/world/rocks.ts`): craters of every size, stones, the tones of a real surface, laid on from three sides by the drawn face's own facing, so no side is smeared. A rock with one soft relief and one tone looks like plastic.
- **A glow is round.** Whatever is as bright as the sun shows the shape of the blur behind its glow; look at it on the low tier too, where each texel of the blur is widest (`src/view/bloom.ts`).
- The picture stays clean and sharp everywhere, the kill cam and the rooms in person too: no film grain, no corners darkened as by a lens, no depth of field (Johannes' decision). What the lens may show is the sun's reflections and the halo in a mist of ice (`src/view/lens.ts`).

## Ground

- **Every ground has small relief**, from footprints to hills: `src/world/soil.ts` lays one tile on at four scales that never line up. A new ground gets it through `reliefGround` or `groundMaterial`, the land beyond it through `moonBeyond` or `horizonMesh` with the same soil, so the two meet unseen.
- **The relief says what made the world.** Choose the soil by its history:
  - `dust`: old rock and old ice (the Moon, Mercury, Phobos, Callisto): craters on craters.
  - `ice`: young, moving ice (Europa, Enceladus, Triton, Pluto's plain): cracks between plates, hardly a crater.
  - `sand`: where volcanoes bury the craters or air stops what falls (Io, Titan): the wind's ripples, no crater.
  - A world none of them fits gets a soil of its own, reckoned from what is known of it.
- **Something to judge a size by.** Stones from 50 cm to 8 m lie in fields, not evenly (`src/world/stones.ts`), each broken along a few large flat faces, never a pyramid of bare triangles, with dust on top and a shadow of its own on the ground (the sun's shadow map is too coarse for so small a thing), and people leave traces (`src/world/traces.ts`). What people cleared stays clear.
- **Regular is wrong.** Cracks, ripples and stones fade out in places and wander; a pattern the eye can follow to its repeat is too strong.

- **A sea has no edge**: where its sheet ends, the land beyond carries it on in the same light out to the horizon (`farSea` in `src/world/kraken.ts`).
- **A light in a mirror is no brighter than the light itself.** What glows on a ship (neon, a drive) is checked in bare polished metal as well as in lacquer: a strength that suits lacquer, which mirrors a twenty-fifth, blazes in chrome (`NEON_LIGHT` in `src/ship/ship.ts`).
- **A liquid mirrors its sky**, a little seen from above and nearly all of it at a glance, broken up by swells, and above all **it mirrors its shores and what stands in it** (`seaSheet` in `src/world/kraken.ts`): a sheet that mirrors only an even sky reads as sand, however glossy, so the shores stay in it on every tier; its bed lies well below the surface, never level with it.

## Buildings

- **A building touches its ground.** It gets a footing (`src/world/footing.ts`): the shade round its walls and the pools its lamps and windows throw. Every lamp that shines on the ground has its pool there, and craters and cracks stand out in it, lit from the lamp's side: a floodlight over a dark, even ground is a placeholder. A ground lays the footing itself for the buildings named in its `stands` (`reliefGround`).
- **Nothing stands on its ground like a box on a table.** People bank dust and rubble up against their walls, against radiation and cold; wind drives sand against them; a wreck throws the ground up as it ploughs in. Give every building and wreck a `bank` (see `Stand` in `src/world/footing.ts`): some 3 to 5 m high at a building's walls, less at a pad, more at a wreck, let down in front of doors, and check on a picture low over the ground that no edge floats and no straight line runs where wall and ground meet.
- **A town grows into its land, the land is never cut to fit the town.** First the ground as nature left it (cliffs that wander, scree, benches, gullies: `src/world/ceres.ts`), then the houses where that ground lets people build: dug into level spots, stacked on ledges, close together in the middle of a quarter and thinning out, never in rows, never windows strewn evenly over a wall. A dead straight wall, a flat top or a level terrace a kilometer long is a placeholder.
- **A large settlement hangs on common works, a small station is its own.** Wherever thousands live there is one place for power, water, oxygen and sewage, and lines from it to every quarter that can be followed with the eye (`src/world/works.ts`); an outpost of a few people carries its tanks, panels and reactor itself. Ask of every building where its air and its power come from.
- **Where many live, their rubbish lies about** (`src/world/litter.ts`): give every busy site of a place's traces its `litter`, `town` where people walk between the houses, 0 where the rich have it carried off.
- **What leaks lies there** (`src/world/puddles.ts`), and every puddle has something it ran out of. In vacuum water boils and freezes to a smooth glaze, so outside only ice and oil made for vacuum lie as mirrors; water and coolant stand in rooms with air.
- **A place shows somebody at work** (`src/world/yardwork.ts`): an arc flickering among the racks, a beacon, a searchlight's pool. Its light has a source one can fly up to, and in vacuum no beam or haze hangs between source and ground; sparks fly straight and only slowly sink.
- **The shade side shows its surface.** The sky's light on it is taken by the wall's own color, metal's too (`src/view/skylight.ts`), so seams, patches and dents are still there in the shadow. An even glow over everything paints them out.
- **Lettering and signs lie on clear plating.** No port, band or pipe runs through a name or a seal.
- **A hull is built, never a painted box.** A large wall is armor of plates that stand out of it with beveled edges and gaps between them (`src/world/plates.ts`), ports lie in it, frames show as ribs, an opening has a room's depth. That holds for the new ships of the rich too: clean and whole, no rust, no dirt, yet the light catches every edge and tells how large it is. Lines in a texture alone leave a flat box.
- **A spaceship is a spaceship, never a sea ship and never a box.** It has no deck, no keel, no bridge tower and no mast: it is built round its drive, and what it carries (turrets, windows, thrusters) sits on every side of it. Its outline alone, black against the stars, has to say what it is: a long bow, a waist, a drive block, radiators to shed its heat. Look at the outline first; plates and paint never save a box.
- **An object's shape says what it is for.** Before building it, say in one sentence what it does and what follows for its form: a listening post is a dish with a bunker under it, a station on ice stands on legs so it melts nothing, sun miners live in the shade of a sail of gold foil, a city in the clouds is an airship, a drilling rig is a derrick over an open deck with its crew's quarters, cranes and a flare, a beacon tower carries a lantern with a gallery round it. If its outline could be an office block, a tray or a road sign, or the same hut in another paint, it is a placeholder.
- **A brand's paint wears its brand's colors.** A stripe, a band or a panel painted by a sponsor takes the brand's own two colors (`brandPaint` in `src/view/logos.ts`), and it is bleached and chipped as the paint around it, never one clean, even stripe on a worn hull.
- **The best view of a place is the first.** What makes a place unlike any other (Saturn over the plumes, Jupiter over the ice, the town on its cliff) stands in the picture the moment a Host arrives, ahead and a little to the side of the sun, half lit so it is round. A moon keeps one face to its planet, so where the planet stands in the field's sky is ours to choose (`inSky`).
- **The sun stands where it shows the form.** On a flat deck or plain a sun near the horizon only grazes the ground, and in a bright sky's light its shadows vanish: such a place gets a sun of its own (`sun.direction` in `src/world/arenas.ts`; Highball's stands 25° up, no higher than the sky's binding rows allow), a dimmer sky, and a matt ground (a mirroring one shows the sky where its shadow should be). Whatever stands on it has to throw a shadow the eye finds at once, seen from close by too.
- **An air is seen through.** A planet's haze is never a wall in one color: it is partly clear, swaths of mist drift through it, darker and lighter, a few in an accent of a color of its own (`hazeAccent` in `src/view/haze.ts`), and it glows towards the sun. Northern lights stand in it (`src/world/veils.ts`), folded, with a bright hem and rays that thin out upwards into a second color; never a glowing cloud. Lightning (`src/world/lightning.ts`) is a crooked, branched bolt with a white-hot channel and a violet-blue glow; it lights the clouds near it and leaves the rest of the world dark, never the whole picture white.
- **A cloud is a volume, and huge.** Billboards heaped together look like broccoli: a cloud is marched (`src/world/stormclouds.ts`), kilometers across, flat and dark at its belly, bulging in its tower, no two alike, its body broken into heaps down to the foot (a smooth dome reads as a hill), dark but for its crown, and in the color of its air whatever lights it: a grey cloud in an orange sky is a foreign body. A strike glows in its heart and leaves the rest dark.
- **A bolt comes out of a cloud**: finely jagged, thin, tapering, its branches fainter than its channel, and its cloud flares up with it.
- **Northern lights are broad and soft before a dark sky**, in the colors the planet's own gas glows in, and what lies under them, cloud, ground and sea, takes their light.
- **A ground takes the light of its own air** (`hazeDeck`, `hazeDeep`), so the floor and the sky of a place are of one color.
- **What nature sounds like is recorded, not synthesized**: thunder made of noise sounds like sheet metal.
- **A brand's color is an accent, its building belongs to its place.** What the rich build wears their color as deep as lacquer in the shade and trims it in bronze; the bright red is the neon's and the lamps'. A large body in a bright house color stands in a world like a toy.
- **A lit house is many rooms.** No two windows are lit alike, and never so sparsely that the pattern reads as letters.
- **What flew ahead for centuries was struck.** A shield, a bow, a leading edge shows its craters and holes; a flat plate is no face for a ship.
- **An advertisement sells something.** It says in one look what it is for and makes you want it: the bottle over Highball is the brand's hotel, its rooms lit behind the glass, its fizz climbing in lamps. A product merely standing about is a placeholder.
- **A ship's decks lie across its thrust**, stacked from the drive to the nose, and so do they in a piece torn off it; armor and frames run along the ship.
- **A shadow has the outline of what throws it.** Near the eye the sun's shadows are fine enough for a ship's fins and a cage's bars (`src/world/sunshadow.ts`); their edges stay hard, since the sun out there is all but a point.
- **Whatever is solid throws a shadow** (`throwsShadows` in `src/world/shadows.ts`), a hull a job sets out as much as a rock: without it the stones behind it lie in the sun as if it were not there.
- **Gold is a mirror, not orange.** Gold trim is a round moulding or has a bevel, so it catches a line of light; a flat bar of it reads as orange paint.
- **A garden is earth, not a disc**: hummocks, furrows, a path, plants that branch, in a frame of struts on a solid collar (`src/world/biodome.ts` dead and frozen, `src/world/highball.ts` alive); a broken dome is broken where something struck it, with splinters in its frame.
- **Glass shows what is behind it.** A glass dome or hall has its floor, its lamps and whatever stands in it, seen from outside too; bare ground under a glass roof is a placeholder.
- **A window has a room behind it** (`src/view/windows.ts`), some dark, some lit, no two alike, and its glass mirrors the place outside, along the wall like a mirror, head on hardly at all. A flat bright rectangle is a placeholder, on a wreck's bridge too (`paneIn` fits a window into a leaning wall). From afar, where a pane is a few pixels wide, it is a plain light, so a town still glows. Which windows are lit tells who lives there: none at the dead listening post on Callisto, one at the science station on Europa, whose last scientist keeps looking, most of them at the sun miners' camp. `litWindows` takes how bright a building's rooms are.
- **A tunnel, a gallery or a hangar's door runs back into the dark** (a pane with `tunnel` in `src/view/windows.ts`): walls, ribs and lamps that get smaller with the way in. Frames drawn one inside the other on a flat door are a placeholder.
- **A rock wall is rock**: bays, buttresses and beds, its foot spilling onto the ground, its picture laid on from the side (`steepSides` in `src/world/boneyard.ts`), never the ground's craters on a dead flat wall. Dust and craters lie only on ground level enough to hold them; every face of a ground steeper than about 50° is bare rock with ledges and joints (`rockRead` in `src/world/soil.ts`), a face of bright ice far more faintly (`ICE_BOLD`), or it breaks up into blotches in the sun.
- **Sunlit ice is white, never a lamp.** The sun's light on a chunk and its broad gloss are held under the bloom (`ICE_KNEE`, `ICE_GLOSS` in `src/world/ice.ts`), so its relief shows on the side turned to the sun; only the single grains of frost dazzle.
- **Nature draws no ruler lines.** Grooves, ridges and terraces that run for kilometers bow and swing (`BOW` in `src/world/ganymede.ts`), and what is pushed up falls away to its plain as a hill with crags (`massifShare` in `src/world/crack.ts`), never as a block set down on it. Nor does a shadow on the ground: the grid that throws it is fine enough for its edge to bend (`RELIEF_CELL` in `src/world/groundlod.ts`), and the edge runs over the ground's small relief (`raggedShadows` in `src/world/soil.ts`).
- **A lamp's light on the ground shows the ground.** Its pool draws the soil's small relief, craters and stones leaning to or from the lamp (`pools` in `src/world/yardwork.ts`, `src/world/footing.ts`), never a smooth disk of light.
- **Light through ice is pale**: what the sun sends through a chunk comes out a cold grey-blue at its thin edges and cracks (`ICE_EXTINCTION`, `ICE_RAMP` in `src/world/ice.ts`), never a pure blue, which turns a block of ice into plastic.
- **Ice breaks like glass**: sheer faces, shallow scoops that meet in sharp ridges, notches from lip to foot, blue where they go deep (`cliff`, `hollowed` in `src/world/rafts.ts`), scree at the foot. A smooth hump or a wall of even steps is no block of ice.
- **Nothing in nature is a marble.** Rock and ice are broken things: flat faces of every size meeting in edges, a few of them fresh (`Facet` in `src/world/rocks.ts`). A smooth, round body with a pattern on it is a toy, on the ground and adrift alike.
- **What is heavy lies in the ground, never on it.** Where a world pulls, nothing hangs over the ground and nothing rests on one point: what fell is driven in by a third to a half of its height, the ground thrown up round it in an uneven rim, fresh ground and shards flung out beside it (`FieldLayout.rest`, `BLOCKS` in `src/world/ganymede.ts`).
- **Ice does more with the light than be pale blue** (`src/world/frost.ts`, on every ground of soil `ice`). It lies in two states side by side. Under frost it is white and dull, and single crystals glitter in the sun, mostly faint, few of them bright. Bare it is a nearly black glass, a trace of blue in its depth, never a middling blue, which lies on the ground like patches of paint (hardly any of it where snow keeps falling, `snowed`, as on Enceladus, the whitest ground there is): one looks into it, at cracks deep under the surface that shift against it as one flies by, and it mirrors the giant planet, the sunlit land and the sun. On a wall the bare ice runs down from lip to foot in long soft streaks, never in blots, which read as camouflage paint. In shadow there is no glint and no sun's path.
- **What nature repeats never matches**: two walls that face each other never show the same crack.
- **What broke fits together**: a sheet of ice, rock or metal cracks into irregular polygons, three to eight sides, small beside large, an edge running along its neighbor's (`breakCell` in `src/world/europa.ts`). Rows of rectangles, all of a size, are never what nature leaves.
- **What nature made shows how it came to be** (`src/world/eroded.ts`): waves and rain wear a cliff into walls, windows, arches, fallen arches, stacks, stumps and blocks in the water, so a place shows several of these ages at once, each running out of its own cliff at a slant, no two alike. One arch alone, square across the way from bank to bank with nothing fallen round it, is a bridge somebody built. Where a world has nothing that could wear rock so (no air, no rain, no sea), it has no arches: its ground breaks, slides and sublimes in ways of its own: Europa's tides crack its cliffs, and plates of ice lean where they fell (`ICE_FORMS` in `src/world/crack.ts`).
- **A stack is a remnant**: sheer sides along upright joints, beds broken off in steps that differ on every side, a slab gone from its top. A round pillar with even swells is a chess piece.
- **A jet from the ground is one body of billows** (`jets` in `src/world/plumes.ts`; Enceladus's plumes, Triton's geysers): they follow each other without a gap, grow with the jet, are torn into wisps and turned each its own way, with fine grains among them, never a string of round dots or a smooth tube. Dust has a lit side and a dark one under the sun; ice throws the light on, so a plume between the eye and the sun shines. A lower quality thins the grains, never the billows.
- **Ice in the sun of an airless world turns to vapor** (`SPIRE_FORMS` in `src/world/battlefield.ts`): what is left are groups of spires, needles beside pairs and stumps, no two alike, their flanks cut by upright runnels, bright above and dark with their own dust at the foot, broken pieces lying round them.
- **Ice is bright, never a lamp**: lit from behind one's back it stays under the bloom's threshold, so its own surface can be seen; only the sun's path on bare ice and a few crystals pass it.
- **An outpost has what people need to live in it**: a way in with an airlock, tanks, pipes, vents, and no two of the same build with the same ones.
- **Its surface keeps its contrast**: plates, seams, grime and patches at their true scale (`src/view/surfaces.ts`), new and polished only where the elite owns it.

## Rooms

Lamps and their shadows are in `src/world/lamps.ts`, the shade under things in `src/view/contact.ts`, the room's reflections in `src/view/mirror.ts`, the shade in its corners in `src/view/occlusion.ts`, the lamps' cones in the air in `src/world/shafts.ts`, clutter in `src/world/clutter.ts`.

- **Every light in a room has a lamp to see**, with a soft edge, and the room falls off into the dark away from it.
- **Everything that stands casts a shadow** or has contact shade under it.
- **Room is a luxury in space.** Every cubic meter was hauled up, sealed, heated and filled with air, so only the elite has any to spare: a room of everyone else is as small as its work allows, low, and packed to the ceiling (Rask's office is 7.4 by 5.6 m and 2.9 m high). An empty stretch of floor or wall in a poor room means the room is too big, not that it needs one more prop. The Ballroom is huge because the President can.
- **The air never stands still.** Where it did, whoever breathes there would suffocate in their own breath, so every room has its ventilation, its ducts and vents in sight, and what hangs loose sways in the draft: very little, slowly, never quite at rest (`lampSway` in `src/world/office.ts`), still where the Host's device asks for reduced motion.
- **Two lights of different color make a poor room**: a cold, tired one overhead and a small warm one where somebody works (the tube and the desk lamp in Rask's office).
- **Cloth lies on what is under it** (`clothOver` in `src/world/bedding.ts`): it is carried by a knee, a belly, a foot, sags between them and falls to what is beside them. A blanket over nobody, or a hump without a body's shape, is seen at once; under it lies a real figure. It is heavy and never floats: it comes down close beside the body, lies on the pad along both sides and its hem's edge touches what it lies on.
- **A room is used**: things lie about at their true size, worn, some broken, and somebody is there.
- **A clean room is worn too.** Enamel has screws, rust runs under them, chips; a polished floor is scratched where the trolleys run, so a lamp's mirror image breaks up in it. A bare smooth wall longer than two meters is a placeholder: ribs, pipes, outlets, ducts and hatches are what a ship's wall is made of (`src/world/ward.ts`).
- **A room's wall is no hull** (`src/world/cladding.ts`). Its picture runs once from the floor to the ceiling: dirt below, smoke above, water run down from the pipes, scuffs at boot height, grease at hand height. A tile that repeats up a wall, a stencil that comes again and again, or the same surface on the walls and the ceiling gives it away at once. A room cut into rock shows the rock.
- **Furniture is built, never a painted box** (`src/world/fixtures.ts`): whatever holds something has doors or drawers to get at it, with hinges, latches and the dark gap round them; a top has an edge, a foot a kick strip or a plate with bolts.
- **What is round is round**: a stool's seat, a glass or a lampshade seen from a meter away has 24 sides or more, and its rim is rounded.
- **No lamp blinds from a table**: worn steel tops, plates and enamel are dull, their glint held (`glintHeld`).
- **Metal, marble and glass mirror the room they stand in** (`src/view/mirror.ts`), never deep space: gold in a hall shows its lamps, and a ceiling gets the light the floor throws back, in the floor's color.
- **Corners and creases are darker** (`src/view/occlusion.ts`): under a counter's edge, along a step, behind a locker. If the shade shows a pattern or a dirty rim round people, it is too strong.
- **Used air is seen** (`src/world/shafts.ts`): in a smoky or dusty room a lamp throws a cone with motes in it (`air` on the lamp). A clean room of the elite has none. The cone never veils the face of whoever speaks.

## Hulls and buildings in the shade

- **Shade has a side too**: the sky's light from above and what the ground throws back from below differ (`sky` and `ground` of a place's mood), so the walls of a hull in the shade stand apart, steel as well as plating.
- **A sunlit ground lights from below** (`throwsBack` of a place's mood): a new world without air gets the color its ground throws back, as bright as that ground really reflects, so a hull's belly is pale over ice and nearly black over dust.
- **A big hull shows few patches** (`worn`): the welded patches have the size of a plate on a hut, and strewn over hundreds of meters they read as confetti.
- **A paint is what its owner would choose** (`tone`, `tint`): an outfit's white stays white under its wear.
- **A tiled plating must not show its tile**: each tile starts elsewhere in the texture, scars gather on a few tiles, and the same plating read at five times its size gives a big hull its large tones (`frosted` in `src/world/worldship.ts`).
- **A machine is built of what it does**: an engine block is a frame with tanks, pumps, throats and bells that have an inside, never a box with tubes stuck on.
- **Lattices far away turn into noise**: where a frame carries sheets, it is of solid posts and rails.
- **Outdoors the dark tones go down** (`CONTRAST` in `src/view/grade.ts`): a world without air has hard light and deep shade, so the picture's darker half is drawn down a little in every world, neon and the HUD left alone, and what lies in shadow already too: a cliff nobody sees is no mood, it is a crash. When a world does not convince, first make it darker and its light harder, then look again.
- **The land beyond is as light as the ground before it.** The far shell takes its color from the near ground's (`SHELL_LIGHT` in `src/world/lineae.ts`); a pale strip along the horizon with an edge gives the seam away.
- **A pattern on a ground lies in space, never on a plane.** Patches of frost, dust or stain are read from noise in all three dimensions, turned out of the world's axes and warped. A plane chosen by the slope (from above on the flat, from the side on a wall) breaks the pattern at every ledge, and a lattice along the axes shows through as squares: a terraced wall turns into a checkerboard.

## Fighters

- **Worn is built, not painted.** An old hull is single plates with gaps, each of its own shade, some of a stranger's paint, over a sooty frame (`clad` in `src/ship/armor.ts`), with patches, straps, pipes and cables standing out of it. The stern comes first: its pilot looks at it all the time.
- **The plating heals the ship.** The more a ship is upgraded, the less of it is broken (`HURT` in `src/ship/armor.ts`): nothing gone, sprung or hanging at the last step. It stays shabby all the same, a whole patchwork of plates, welds and old paint. New damage put on a hull goes by the same share.
- **Nothing hangs by a corner.** Whatever stands off a hull (a fin, a nacelle, a radiator, a pod) is visibly carried: the arm that holds it runs into it along its whole root, a shoe or a flange with its bolts lies where they meet, braces and clamps lead the load back to the frame (`mounts` in `src/ship/models.ts`). A gap, or a touch at one corner, reads as a part that floats or is about to fall off; look at every joint from above and below, never from behind alone. Worn is a joint's paint, never its hold.
- **What the rich wear is sculpted.** An ornament is a map of heights with dark hollows and burnished crests (`goldRelief` in `src/view/surfaces.ts`), and whatever stands out is a solid of its own (mouldings, leaves, rays: `src/ship/regalia.ts`). Lines scratched into a flat face are no ornament.

## What it may cost

- A looks-only effect never touches the shared world: no collider, no `Math.random()` in where things lie, everything from a seed.
- Each costly part has a knob on the quality ladder (`src/view/quality.ts`, `src/view/graphics.ts`) and is off or cheap on the low tier, the phone's. The place has to look right there too: light, soil, windows and footings stay on every tier, stones go.
- What is baked for longer than a blink is baked in a worker, with a plain stand-in until it is done.

## Before a place is done

Take pictures on the machine's GPU, low over the ground and from a distance, towards the sun and away from it, on the high, medium and low tier, and look for:

1. Can the sun's direction be told from any part of the picture?
2. Does a shadow still show form, and is nothing in it evenly grey?
3. Is there something near the camera whose size everyone knows?
4. Does everything that stands on the ground touch it?
5. Does any pattern repeat, or any edge run dead straight through the ground or the sky?
6. Do two surfaces fight (blocks, flicker, holes), above all water over its bed and ground against the land beyond?
7. Does the relief fit the world's history?
8. Is any window, wall or sign a flat bright patch?
