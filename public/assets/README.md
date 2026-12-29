# public/assets

The few files the game loads that are not generated in code. Asteroids, the Milky Way, particles, sound effects and music are all generated in code; only these come from files.

- [`models/`](models/): Johannes' own interceptor models (not licensed).
- [`textures/`](textures/): their drive flames.
- [`fonts/`](fonts/): Michroma, the display font (OFL).
- [`sounds/`](sounds/): the crowd's roar, a CC0 recording.
- [`planets/`](planets/): the maps of Saturn (and its ring), of the gas giant (Jupiter), of Earth by night and by day and of Mars, from Solar System Scope (CC BY 4.0), NASA (JPL Image Use Policy; NASA's Images and Media Usage Guidelines) and the USGS (public domain).
- [`psyche/`](psyche/): the ground of the Boneyard's crater on Psyche and of the flank under Rheasilvia's claims on Vesta, a photograph of the Moon by the Lunar Reconnaissance Orbiter from NASA's Planetary Data System (public domain).
- [`people/`](people/): the campaign's people, their busts for their holograms, their figures in the flesh for the scenes in person and the frozen dead of the Derelict, made by `tools/people`: the eight met in person (their busts, the motions they move in and the silent figures beside them too) from avatars of Microsoft Rocketbox (MIT), the other busts and the dead from figures of MakeHuman (CC0 assets), the suits from Quaternius's astronaut and SWAT figure (CC0).
- [`sky/`](sky/): the stars of the real sky of the arenas in the solar system, packed by `npm run sky` from the Yale Bright Star Catalogue (as NASA's HEASARC distributes it; the stars' places, magnitudes and colors, scientific data that Johannes judged free to use with the catalogue credited); the Milky Way is generated in code.
- `voice/`: the rendered voices, made by `npm run voice` at build time and never committed (see `tools/voice/`).
