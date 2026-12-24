# The look of worlds and rooms

How a place in SolarTournament gets its atmosphere: the rules for every world, building and room, the ones that stand and the ones still to come. Read this before building or changing a place, and hold its pictures against the checklist at the end. The numbers live in the code's constants; the README's section on the light of a world without air says them for players.

A place looks sterile for the same few reasons every time: light from everywhere, so nothing casts a shape; bare smooth surfaces; nothing to judge a size by; things that stand on the ground without touching it; windows that are white tiles. Each rule below removes one of them.

## Light

- **One light leads.** The sun does the work and everything else is far weaker. On a world without air the sky is black and gives almost nothing back: the ground gets a stronger sun and less than half of the sky's light (`BARE_SUN`, `BARE_SKY` in `src/world/space.ts`), and so does a hull in open space (`OPEN_SKY`). When in doubt, a little darker: an evenly bright place has no depth. A thick air is dim too, never daylight all round (the sky and the haze's light in `src/world/highball.ts`, `kraken.ts`, `jupiter.ts`).
- **A shadow is dark, but not empty.** What reaches it is the sky's light, shaped by the ground's small relief (`src/world/soil.ts`), so a shadow still shows form. Where pilots fight in the shade and a planet stands bright over it, the place's sky says so (Callisto's under Jupiter: `ambient` in `src/world/arenas.ts`). Never lift a place that looks too dark with an even glow: turn the sun, or give it a lamp that is there to be seen.
- **The sun stands low** wherever the place allows it. A low sun draws every bump; one overhead flattens everything.
- **No fog and no rays of light in vacuum.** Haze belongs to worlds with air (`src/world/air.ts`, `src/view/haze.ts`); smoke and dust in the air belong to rooms.
- **A thing glows only if it is a lamp**, neon, a screen or hot. A wall that has to be seen in the dark gets a lamp near it, not an emissive color. `src/view/skylight.test.ts` names every file whose materials shine and why; a new one needs its reason there.
- **The sun never blinds in a polish.** A flat plate of lacquer or gold mirrors the sun a thousand times as bright as a white wall, and the bloom washes the whole ship away: its glint is held (`glintHeld` in `src/view/skylight.ts`). Ice lets a little of the sun through its rim, never so much that a chunk looks like a lamp.

## Ground

- **Every ground has small relief**, from footprints to hills: `src/world/soil.ts` lays one tile on at four scales that never line up. A new ground gets it through `reliefGround` or `groundMaterial`, the land beyond it through `moonBeyond` or `horizonMesh` with the same soil, so the two meet unseen.
- **The relief says what made the world.** Choose the soil by its history:
  - `dust`: old rock and old ice (the Moon, Mercury, Phobos, Callisto): craters on craters.
  - `ice`: young, moving ice (Europa, Enceladus, Triton, Pluto's plain): cracks between plates, hardly a crater.
  - `sand`: where volcanoes bury the craters or air stops what falls (Io, Titan): the wind's ripples, no crater.
  - A world none of them fits gets a soil of its own, reckoned from what is known of it.
- **Something to judge a size by.** Stones from 50 cm to 8 m lie in fields, not evenly (`src/world/stones.ts`), and people leave traces (`src/world/traces.ts`). What people cleared stays clear.
- **Regular is wrong.** Cracks, ripples and stones fade out in places and wander; a pattern the eye can follow to its repeat is too strong.

- **A liquid mirrors its sky**, a little seen from above and nearly all of it at a glance, broken up by swells, and above all **it mirrors its shores and what stands in it** (`seaSheet` in `src/world/kraken.ts`): a sheet that mirrors only an even sky reads as sand, however glossy, so the shores stay in it on every tier; its bed lies well below the surface, never level with it.

## Buildings

- **A building touches its ground.** It gets a footing (`src/world/footing.ts`): the shade round its walls and the pools its lamps and windows throw. Every lamp that shines on the ground has its pool there, and craters and cracks stand out in it, lit from the lamp's side: a floodlight over a dark, even ground is a placeholder. A ground lays the footing itself for the buildings named in its `stands` (`reliefGround`).
- **Nothing stands on its ground like a box on a table.** People bank dust and rubble up against their walls, against radiation and cold; wind drives sand against them; a wreck throws the ground up as it ploughs in. Give every building and wreck a `bank` (see `Stand` in `src/world/footing.ts`): some 3 to 5 m high at a building's walls, less at a pad, more at a wreck, let down in front of doors, and check on a picture low over the ground that no edge floats and no straight line runs where wall and ground meet.
- **The shade side shows its surface.** The sky's light on it is taken by the wall's own color, metal's too (`src/view/skylight.ts`), so seams, patches and dents are still there in the shadow. An even glow over everything paints them out.
- **Lettering and signs lie on clear plating.** No port, band or pipe runs through a name or a seal.
- **A hull is built, never a painted box.** A large wall is armor of plates that stand out of it with beveled edges and gaps between them (`src/world/plates.ts`), ports lie in it, frames show as ribs, an opening has a room's depth. That holds for the new ships of the rich too: clean and whole, no rust, no dirt, yet the light catches every edge and tells how large it is. Lines in a texture alone leave a flat box.
- **A spaceship is a spaceship, never a sea ship and never a box.** It has no deck, no keel, no bridge tower and no mast: it is built round its drive, and what it carries (turrets, windows, thrusters) sits on every side of it. Its outline alone, black against the stars, has to say what it is: a long bow, a waist, a drive block, radiators to shed its heat. Look at the outline first; plates and paint never save a box.
- **An object's shape says what it is for.** Before building it, say in one sentence what it does and what follows for its form: a listening post is a dish with a bunker under it, a station on ice stands on legs so it melts nothing, sun miners live in the shade of a sail of gold foil, a city in the clouds is an airship, a drilling rig is a derrick over an open deck with its crew's quarters, cranes and a flare, a beacon tower carries a lantern with a gallery round it. If its outline could be an office block, a tray or a road sign, or the same hut in another paint, it is a placeholder.
- **The sun stands where it shows the form.** On a flat deck or plain a sun near the horizon only grazes the ground, and in a bright sky's light its shadows vanish: such a place gets a sun of its own (`sun.direction` in `src/world/arenas.ts`; Highball's stands 25° up, no higher than the sky's binding rows allow), a dimmer sky, and a matt ground (a mirroring one shows the sky where its shadow should be). Whatever stands on it has to throw a shadow the eye finds at once, seen from close by too.
- **An advertisement sells something.** It says in one look what it is for and makes you want it: the bottle over Highball is the brand's hotel, its rooms lit behind the glass, its fizz climbing in lamps. A product merely standing about is a placeholder.
- **A ship's decks lie across its thrust**, stacked from the drive to the nose, and so do they in a piece torn off it; armor and frames run along the ship.
- **Whatever is solid throws a shadow** (`throwsShadows` in `src/world/shadows.ts`), a hull a job sets out as much as a rock: without it the stones behind it lie in the sun as if it were not there.
- **Gold is a mirror, not orange.** Gold trim is a round moulding or has a bevel, so it catches a line of light; a flat bar of it reads as orange paint.
- **Glass shows what is behind it.** A glass dome or hall has its floor, its lamps and whatever stands in it, seen from outside too; bare ground under a glass roof is a placeholder.
- **A window has a room behind it** (`src/view/windows.ts`), some dark, some lit, no two alike. A flat bright rectangle is a placeholder. From afar, where a pane is a few pixels wide, it is a plain light, so a town still glows. Which windows are lit tells who lives there: none at the dead listening post on Callisto, one at the science station on Europa, whose last scientist keeps looking, most of them at the sun miners' camp. `litWindows` takes how bright a building's rooms are.
- **A tunnel, a gallery or a hangar's door runs back into the dark** (a pane with `tunnel` in `src/view/windows.ts`): walls, ribs and lamps that get smaller with the way in. Frames drawn one inside the other on a flat door are a placeholder.
- **A rock wall is rock**: bays, buttresses and beds, its foot spilling onto the ground, its picture laid on from the side (`steepSides` in `src/world/boneyard.ts`), never the ground's craters on a dead flat wall. Dust and craters lie only on ground level enough to hold them; every face of a ground steeper than about 50° is bare rock with ledges and joints (`rockRead` in `src/world/soil.ts`), a face of bright ice far more faintly (`ICE_BOLD`), or it breaks up into blotches in the sun.
- **Ice breaks like glass**: sheer faces, shallow scoops that meet in sharp ridges, notches from lip to foot, blue where they go deep (`cliff`, `hollowed` in `src/world/rafts.ts`), scree at the foot. A smooth hump or a wall of even steps is no block of ice.
- **What broke fits together**: a sheet of ice, rock or metal cracks into irregular polygons, three to eight sides, small beside large, an edge running along its neighbor's (`breakCell` in `src/world/europa.ts`). Rows of rectangles, all of a size, are never what nature leaves.
- **What nature made shows how it came to be** (`src/world/eroded.ts`): waves and rain wear a cliff into walls, windows, arches, fallen arches, stacks, stumps and blocks in the water, so a place shows several of these ages at once, each running out of its own cliff at a slant, no two alike. One arch alone, square across the way from bank to bank with nothing fallen round it, is a bridge somebody built. Where a world has nothing that could wear rock so (no air, no rain, no sea), it has no arches: its ground breaks, slides and sublimes in ways of its own.
- **A stack is a remnant**: sheer sides along upright joints, beds broken off in steps that differ on every side, a slab gone from its top. A round pillar with even swells is a chess piece.
- **An arch bears by its shape** (`src/world/arch.ts`): its underside curves down into both walls, it is thinnest at the crown and grows from there on into its feet, one shoulder longer than the other, and it is of its walls' own rock or ice. A straight beam laid across is a bridge somebody built; one of even thickness is a log, one that thickens only at its ends a bone.
- **Ice is bright, never a lamp**: bare ice in the low sun stays under the bloom's threshold, so its own surface can be seen.
- **An outpost has what people need to live in it**: a way in with an airlock, tanks, pipes, vents, and no two of the same build with the same ones.
- **Its surface keeps its contrast**: plates, seams, grime and patches at their true scale (`src/view/surfaces.ts`), new and polished only where the elite owns it.

## Rooms

Lamps and their shadows are in `src/world/lamps.ts`, the shade under things in `src/view/contact.ts`, the room's reflections in `src/view/mirror.ts`, the shade in its corners in `src/view/occlusion.ts`, the lamps' cones in the air in `src/world/shafts.ts`, clutter in `src/world/clutter.ts`.

- **Every light in a room has a lamp to see**, with a soft edge, and the room falls off into the dark away from it.
- **Everything that stands casts a shadow** or has contact shade under it.
- **A room is used**: things lie about at their true size, worn, some broken, and somebody is there.
- **Metal, marble and glass mirror the room they stand in** (`src/view/mirror.ts`), never deep space: gold in a hall shows its lamps, and a ceiling gets the light the floor throws back.
- **Corners and creases are darker** (`src/view/occlusion.ts`): under a counter's edge, along a step, behind a locker. If the shade shows a pattern or a dirty rim round people, it is too strong.
- **Used air is seen** (`src/world/shafts.ts`): in a smoky or dusty room a lamp throws a cone with motes in it (`air` on the lamp). A clean room of the elite has none. The cone never veils the face of whoever speaks.
- Planned: bounced light in its surface's color.

## Hulls and buildings in the shade

- **Shade has a side too**: the sky's light from above and what the ground throws back from below differ (`sky` and `ground` of a place's mood), so the walls of a hull in the shade stand apart, steel as well as plating.
- **A big hull shows few patches** (`worn`): the welded patches have the size of a plate on a hut, and strewn over hundreds of meters they read as confetti.
- **A paint is what its owner would choose** (`tone`, `tint`): an outfit's white stays white under its wear.
- **A tiled plating must not show its tile**: each tile starts elsewhere in the texture, scars gather on a few tiles, and the same plating read at five times its size gives a big hull its large tones (`frosted` in `src/world/worldship.ts`).
- **A machine is built of what it does**: an engine block is a frame with tanks, pumps, throats and bells that have an inside, never a box with tubes stuck on.
- **Lattices far away turn into noise**: where a frame carries sheets, it is of solid posts and rails.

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
