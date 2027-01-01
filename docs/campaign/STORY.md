# The campaign: story and design bible

> **Spoilers, all of them.** This file holds every twist of the solo campaign. Johannes plays it first and wants to be surprised: he does not read past this box until he has flown it to the end.

The campaign is the road of one nobody from a scrapyard in the asteroid belt to the President's Ballroom on the Moon, where the Hosts of the Presidential Games are admitted. It is solo only. Online rounds stay fair and alike for everyone: nothing earned here counts online beyond what the tournament hangar already allows (see section 5, "Online").

Built (`src/campaign/`, flown from the title screen's story button, which is the menu's Enter until the story is flown to its end): the whole story, the prologue and chapters 1 to 19 with every story mission of section 3, from Cold Boot in the Boneyard on Psyche to the Host's first round of the Games after the Ballroom on the Moon, each place with its ground, its scenery and its people (section 6); the side trips to Mercury and Venus; the side jobs at every place (courier runs, ambushes and mining runs, and under Rask's counter the bounties and smuggling runs), the Gullet with its bets, rumors and the Pit, Pest Control and Stunt Double, the free flights and the visits to Patience's galley; the black boxes and data chips of every place and the galley's shelf. Under the story: the campaign's state and save, the mission runner on the flight school's drills (one brief, then fly), the pay with its medals, gold times and master's runs, the debt with its holders and their cut, the prints and BodyPress's back room, the clone's kit, its last body and the reclamation drone, the loyalty card, the logbook and the death album, the scars, Rask's counter, standing with the peoples, the ratings and their ranks, Nicole's restoration module by module and her voice stage by stage, the Magpie stage by stage to the tournament, and the scenes in person (Rask's office, Patience's galley, the Gullet, the President's Ballroom, the Host deck of the Ministry's tournament ship). Not built yet, and marked where they stand: what the rating ranks open, the rig's drive bell, the tally marks and a price for Nicole's modules (section 4); Lanes Watch's studio on Callisto, Io's plumes and miners' bunkers, the picket boats at the Wall, the grandstands and neon cans of the Titan Circuit, the Ministry's barges and screens at the Ring Trials, the bar on Charon and the turning of Haumea (section 6); Odile, the epilogue's calls and some words the characters are sketched with (section 7); the announcer on Hollow Jack's death (section 9) and a sound of their own for the places after Callisto (section 6, "Music"). The places' airless ground keeps what people did on it (world/traces): the crawlers' ruts down the Boneyard's lane and along every aisle between the racks, the depot's landers' blast rings and the rack hands' prints; the Rockborn's tracks between their claims on Vesta's flank; the tracks round Callisto's listening post, Europa's science station, Mercury's sun miners' camp, Triton's Memorial Station, Miranda's hideout and the Ballroom's dome; old landing sites and lone lines of prints at Stickney, Two Faces and Last Light (Last Light's softened by Pluto's frost), and at the Plumes only lone lines of prints, the plumes' snow burying anything older; none on Io, whose volcanoes bury them, nor under Titan's air. Section 10 maps the design onto the game's machinery.

---

## 1. Premise and arc

### The pitch

A Host with a debt, a hull without a gun and a flight computer the yard calls junk works its way out of the Boneyard on Psyche, its clones flying through the Belt, the moons of Jupiter and Saturn, past Pluto and out into the dark beyond the planets, to be admitted to the Presidential Games. Menial jobs pay for a mining cutter, the cutter pays for a laser, the laser buys the first escort contracts, and the escorts buy the ratings. On the way the ship turns from scrap into the fourth ship of the game, and the broken voice in the cockpit turns back into someone.

Tone: the universe's satire (sponsors, ratings, a demented President, a regime that renames everything) over a warm heart. The jokes are the regime's; the feelings belong to the Host, Nicole and the people who help them. Every chapter has one wild thing to fly (a race, a brawl, a dive), one quiet thing to find, and one turn of the story.

Size: a prologue and nineteen chapters in five acts, about seventy missions, some twenty-three places (two more as side trips). For a Host who plays every story mission and a fair share of the side jobs, some fifteen to twenty hours.

### The rules of the campaign's world

These follow from the universe as the README tells it and hold everywhere in the campaign.

- **The Host never flies.** The clone in the cockpit is the pilot; the Host lies in a link couch and lives everything it lives. The Host is silent: others talk to the Host, the Host answers by flying.
- **The Host stays; only the clones travel.** The Host's body lies in couch 14 of the couch cellar under the Boneyard's depot on Psyche, among the couches of Rask's other debtors, fed by tubes, and it stays there through the whole campaign, bound by the debt, under the hand of whoever holds it. Clones are printed wherever the work is: by the yard's printer on Psyche, later by Patience's printer aboard. The link is radio, and radio is slow, which does not matter: the clone in the cockpit decides everything itself anyway, and its life reaches the Host as fast as light allows, as it happens on Psyche, some forty minutes late from Jupiter, hours late from the outer planets, nearly three days late from the black hole of section 8. The HUD shows the link's delay; Nicole, in the cockpit, is always with the clone, without delay. Broadcasts of far places reach their audiences as late as light allows too. A Host dies at Jupiter and lives the death forty minutes later in a couch in a cellar. Getting out of that couch, out of that cellar, is the oldest wish the Host has. (The Games keep their Hosts close: their couches ride with the Ministry's tournament ships to every arena, so a round's deaths are lived as they happen.)
- **A dead clone, a living hull.** In the campaign a clone's death kills the cockpit, not the ship: the canopy bursts, the drive shuts itself down, and a tug brings the hull back to its dock (the yard's bay, later Patience's clamp), where it is patched and the next clone climbs in. The ship is the one hull the Host has; it survives every death.

- **Holograms in flight, people in person.** Whoever calls the ship while it flies or waits in its clamps comes in as a hologram over the console (see `src/view/hologram.ts`): a projector, a cone of light, a see-through bust in one color, scanlines and flicker, torn by every hit. Each character has a silhouette of its own, recognizable at a glance: Rask fat and greasy, double chin, cigar, gold tooth, a bald head. For the moments that count the clone climbs out: short scenes through its own eyes (Rask's office in the depot, later the galley of Patience and Kesh's bar at Occator, the Gullet, at the end the President's Ballroom), the people there in the flesh, and whatever the clone feels there (a sweaty handshake, a slap on the back) reaches the Host as everything else does.
- **Magnetic boots** (built). The rooms of the campaign lie in a pull of hundredths of a g (Psyche 0.013 g, Ceres 0.03 g, less aboard Patience): a step taken as on Earth carries a body to the ceiling, so everyone in a scene in person stands in magnetic boots, the clone too: ordinary laced work boots, a straight shaft to mid-shin with eyelets and speed hooks, a toe cap and a heel counter, a lugged rubber sole with its heel's step, and under it two slim iron plates and the magnet's drum across the heel, which lock onto the deck. The rooms are kept for it: drinks lidded with spouts, bottles behind rails, the galley's pot strapped down, and smoke that hangs where it was breathed out, since warm air hardly rises (Rask's cigar wears a ball of it round the tip; the Gullet's hangs at the drinkers' heads). The Ballroom's guests keep the boots on under the Moon's sixth of a g, to dance.
- **Clones outside the Games cost.** In the Games the sponsors pay for every body: the ad in the sponsor break buys it. Outside them a body costs. A print is no fortune, but costly enough that the choice weighs: anyone short of money picks pain over a new print where it can. A debtor's next clone goes on its debt; the Host's on the debt, whose printing contract covers every print of the yard's cheap printer and later of Patience's ("Die all you like. Clones cost extra."), so that every death lengthens the debt without anyone saying so. The sponsor break still runs before every print, as on every printer in the system, but outside the Games the ad buys nothing. And prints differ by price: the rich have their clones printed sturdy and resilient; a cheap print, a nobody's, the Host's, wears out and breaks down after a fairly short time, and a broken body means a new print, and a new print more debt. That is the spiral the debt is built on.
- **Transfer copies flaws.** A mind can be transferred again and again, without limit, but errors can creep in as when data is copied; they need not. A sound mind (a good life, little stress) copies cleanly; a battered one copies with flaws, and the flaws multiply faster with every copy, and it seems they cannot be repaired. In the end it always leads to madness, but when and how is as uncertain as with cell division: the President went mad over his thousand years, Admiral Vey's confusion is copied along into his fortieth body, Quill on her ninth seems untouched. A Host who dies cheap and often, in misery, is the kind of mind that frays.
- **The rich travel; the poor endure.** The rich take a short trip by launch ring with painless gel and a day or two of induced sleep, and arrive rested; a long one, if they can afford it, by giving up the body and having a new clone printed at the destination, the link carrying the mind at the speed of light (to Jupiter some forty minutes instead of weeks). The poor have no such choice. The Host's own body never travels at all.
- **A clone is printed into its suit.** Every pilot wears the same thin pressure suit and helmet: a fighter in a fight is holed and decompresses, and the suit keeps the clone alive in thin air or none for minutes, never in open space for long. The PAAA 01's crew wore the ship's light emergency suits of the same kind when its hull began to leak and they tried to patch it from inside; they died in them when it broke apart, and drift at the Derelict's torn ends among the settlers.
- **A clone is awake and almost empty.** It has no past and does not know what it lacks, so it does as it is meant to. Printed into it is only what brings it to its place: washing, dressing, eating, a little speech, the way to the cockpit or to wherever else it was ordered for, where it sits and waits. The company keeps it that little on purpose: whoever wants nothing does not rebel. It cannot fly. Treated well and taught, it grows a personality, one soon, another late; now and then one is an anomaly from the start. If its Host never calls, the company fetches it in the end; what happens then is never told, and whoever asks gets no answer. It fetches only what it still has on its books: a clone written off as dead is nobody's, and the drones take bodies, never the living. BodyPress calls clones "biomass with reflexes". Nobody in the story preaches about it; the player is left to think of it. One comfort holds: a linked clone's death is remembered by its Host, an unlinked one's by nobody.
- **Host and clone are one while the link holds.** The Host's mind leads: its will and skill are the clone's. What the Host thinks, the clone thinks with it, and a memory the Host calls up, the clone sees too. The rest of the Host's past never crosses, and nothing presses it across at once, no static and no broken link. What rubs off stays for good and grows with the time linked: the character first, then what was thought and remembered together. The other way goes everything the clone lives through, its death included. So a clone linked for long and then cut off is much like its Host, with gaps, and one never linked has only its own day.
- **Clones have numbers** (built). The printer stamps every body it prints. The HUD shows the clone's number with every new link ("Establishing live link to clone 0031…"), and it counts the Host's real deaths: 0031 is the first, every print counts one on (`cloneNumber` in `src/campaign/campaign.ts`). This looks like flavor for twelve chapters. It is not: the clone whose link cut in Io's flux tube keeps its number, the one printed on Patience after it counts one more, and when Spare's grey interceptor comes out of the stripes at Enceladus, the HUD's mark on it reads his number ("Spare · clone 0047 · hull 100 %"): one the Host has already lived.
- **Rings are the state's.** Two kinds (README, The universe, "The rings"). The small tournament rings (a race's gates, the coils) are a spectacle of the Presidential Games: launch rings modified for the Games, smaller and far weaker than the large ones but the same technology, physically harmless, they throw a ship on by about 40 m/s, the regime's way of spicing up its Games; expensive, maintained, anchored as a launch ring is, run by the Ministry. Nobody else builds them for their own races: a sponsor's show off the Games leases the Ministry's coils, and everyone else flies through buoys, beacons or old pipe (the Rockborn kids race through sections of an old ore line). The large launch rings are the state's infrastructure everywhere in the system, even at its remotest places: they throw ships into their long voyages, and without them trade and travel would still be possible, but far slower. They are the regime's apparatus of power: whoever controls the rings controls everything, and a place that rebels is cut off by switching its ring off. Their passengers are strapped into a seat and get the gel, a green, thick slime, injected into a vein in the neck against the g-forces: painless for the rich, painful for the poor (old gel, rusted injectors).
- **The gel of a nobody** (built for the journey from Psyche to Vesta: 20 seconds to choose, 6 seconds of agony, a print on the debt of ☉ 2,000; every later journey is to have its own). Between the places Patience travels by launch ring, and every body aboard is strapped in and gets the gel. A Host in debt gets the last of it: expired, from an injector rusted at the needle, so the clone goes through the boost in agony, and the Host feels every second of it over the link. Nobody dies of it. But another way is on offer: let the clone die before the ring (the self-destruct, a hatch), and Patience's printer prints the next one once the boost is over. That costs one more death to remember, and the new body goes on the debt, a cheap print that will break down before long. Anyone short of money picks the gel, painful as it is; the Host chooses each time: the gel, or one more death and one more print on the debt. Nicole names both and never chooses for the Host; Hedda takes the gel every time; Pim, who can never be printed, has no choice at all.
- **The Games keep their walls with a charge** (built). Every hull flown in the Games carries the Ministry's charge, as much a part of the tournament as the start's clamps: it arms the moment a ship leaves the arena, and a ship still outside after 20 seconds is blown apart ("Blown up by the Ministry · left the field"), harming nothing around it; Nicole begs the Host back in "before the Ministry blows us up", and the announcer mocks the clone it cost. The trials and the Games' rounds of the campaign (Act V) are flown under it; the places of the campaign have no edge and no charge, and the flight school's trainers hold it back to 9.4 km out.
- **Ratings are fame.** The regime measures everyone by ratings, so fame in the campaign is ratings: earned by work that is broadcast, and by style (the moments the game already knows: streaks, a perfect start, a knockout, a supernova).
- **Rats went everywhere** (built). They came along in ships' holds to every place people live, and now and then one lies dead in a corner: behind the crates in Patience's galley, in a corner of the Gullet, under a cabinet in Rask's office. Never in the President's Ballroom.

### Who the Host is at the start

The Host has no name, and no memory of one: only a license number. All he learns of himself at first is what he signed: a **debt** with Yardmaster Oskar Rask of the Psyche Boneyard. For 25,000 Solar Coins Rask provided the Host license, a couch in his cellar, a printing contract on his yard's cheap printer, and a hull from his stock: **Lot 7731**, the worst fighter in a yard of forty thousand. The holder of the debt takes 40 % of every payout until it is paid, and what the yard fits on credit goes on it. The Host does not remember signing, nor anything before it.

**Why he remembers nothing, and who he was.** Two answers, the first of them a lie:

- **What he is told, and believes until Heart Run:** bad luck, his first link went wrong. Everyone's burns something off, a birthday, a street; with him it took the lot ("Bad luck. Don't look at me like that."), in a cellar nobody disinfects. Pim believes it and says so honestly: it never happened before. Rask says it because he was told to, and paid. Every line up to the crack below has to work as plain bad luck, and nobody hints or winks.
- **The crack** (Nicole, at the end of Ice Run, long before the answer): "I have read the log of your first link, Host. It reports no fault at all. The log must be faulty." She thinks no more of it.
- **What it was:** the Ministry had it done, as told below. Nothing the Host learns later contradicts a word said earlier; only who said it, and why, looks different.

Who he was:

- He was **Tobias Lind**, a pilot of the lanes' radio patrol, the best they had, grounded twice for his mouth. On an old frequency he heard a woman's voice calling from a scrapyard: the old computer in rack 7731, which talks in its sleep (Rask says so within the first minutes). He went to the Boneyard to find her, and of forty thousand hulls he asked for that one, on credit. The night before his link he sat with her in the rack and told her his name.
- Rask noticed him for two things: he flies well, and he has next to no instinct for self-preservation. He loved risk long before anybody printed him, and that can pay. The other Hosts are all sorts, as people are everywhere: some are idiots, some fly badly, most simply botch things, and hardly anybody cares to risk his life that massively all the time. Somebody who always did is the one to put on a link and print again and again, for the dirty work above all. It is a throwaway arrangement, and that was clear from the start: Rask rants when a clone dies, and the next one is already in the printer. That the Host lived long enough to sign is a wonder (Rask owns up to it only when he sells the paper, and because it raised the price). And nobody asks for the worst hull of a yard by its number, so Rask looked at it closely; he recognized it and sold hull, computer and Host to the Ministry the day the Host signed. The Ministry had the first link burn out everything he knew, so that nobody was left who knew of her, had his name cut from the paper, and had Rask call it bad luck.
- **The trail:** Rask's "With you it took the lot" (the cellar); "It's on the debt you signed. Name, signature, everything. You get the paper when you've paid" and Nicole, who has seen that the name is cut out (Cold Boot's end, the cliffhanger: to get rid of the debt is to get the name); every other paper of the yard has its name (Canister Sweep); the file Spare brings says what he was and that the bad luck was none: it was burnt out of him, all but the flying, which sits in the hands and not in the memory (Heart Run); and at the end of the first round of the Games the old Nicole breaks through the Ministry's variant once and gives him his name.
- He forgot everything for her sake, and she kept his name; at the certification she asks him to remember for her. Each holds what was taken from the other. His face he knows only from his clones ("the face you only knew from your clones"), until he sees it in the lid's glass; whose it was, his family and home stay open, for later questions.

The Host asks both questions himself before he flies a meter: *how do I get out of this debt, and who am I?*

Lot 7731 has no laser, a cracked drive bell, thrusters at half strength, no armor panels on one flank and a flight computer short of memory, which crashes and boots again in the middle of a sentence. It flies. Barely.

What drives the Host on at first is plain: the debt, and the way out of it, out of couch 14 and the cellar under the depot. Every Host admitted to the Presidential Games goes free of its debts ("Freedom through Games", the posters say), and admission makes a Host famous. From chapter 4 on the debt is held by an anonymous benefactor who asks for no payments, only that the Host keeps rising, and admission is the price at which the holder lets the Host go free. Later the drive changes: the voice in the cockpit has a past, and someone is waiting at the end of it.

### The road to admission

The Ministry of War admits a Host to the Games when it has three things: the rating rank **Contender**, a **sponsor**, and a pass of the Ministry's **Final Trial**. The Final Trial is held where the Ministry chooses. For this Host, it chooses the Ninth Planet.

### The twists, in the order the Host learns them

1. **Lot 7731 is no depot fighter.** Under the depot paint lies an off-white band with a dark blue stripe, and a stencil: PAAA 01 · S2. The hull is **Scout Two**, one of the two scouts of the world ship PAAA 01, taken after the battle that broke it. The Navy rebuilt it long ago into a fighter of the line: its pod hump and sensor mast cut away, its fuselage reshaped into the interceptor's form, which is why it flies like one. Under the depot paint its original plating stayed on the fuselage, and it has lain in the Boneyard ever since. (End of Act I.)
2. **The salvaged flight computer is Scout Two's own.** Every voice of the PAAA 01 carried the voice and mind of its navigator, **Nicole Aster**: the voice that was to guide the settlers to another star. The computer was always in the hull; Rask, who recognized hull and computer, tells the Host it is "a junk computer fished out of a bin", and Pim believes him. What exactly she is stays unclear: a copy of Nicole Aster's voice and mind in Scout Two's computer, older than anything in the Games, and she guards what she knows: her memories open only to a Host she trusts. The flirting Nicole of the tournament's cockpits is a variant the Ministry modified to keep the pilots going; how that came about, whether she does it willingly, and how much of the original Nicole is left in that variant is the campaign's great question, and these pages do not answer it. (Grows through Act II; certain at Europa.)
3. **Some of the bandits of the Lanes are strays.** The bandits call themselves **the Loose**: outcasts of every kind, debtors on the run, deserters, people with nowhere else to go, and some of them lost clones. Nobody there asks who was born and who was printed. A clone whose link breaks without dying goes on living: a person with its Host's character and with whatever the two thought, remembered and lived through together while linked, and no Host. The regime calls such clones strays and hunts them. A stray's death is final, as everyone's among the Loose is. And the Games' house pilots, the eight callsigns every Host fights, are strays the Navy caught and linked to the Ministry. (Ganymede, Act II.)
4. **One stray is the Host.** At Io the link cut in the flux tube; the screen froze, Nicole said they had lost the clone, the printer printed the next. Two hours later Patience found the Magpie adrift, its canopy open, its cockpit empty. That clone lived. It calls itself **Spare**, and it has been raiding the Host's convoys since. (Reveal at Enceladus, Act III.)
5. **The world ship did not break by accident.** The President's first order, at the very start of his reign, was "Nobody leaves." The Navy stopped the PAAA 01 at the edge of the system and broke it; the broadcast called it a tragedy, and the first Presidential Games, the Memorial Games, were fought around the wreck. The Derelict is not a memorial. It is the scene of the crime. (Triton and the Derelict, Act IV.)
6. **The Host's rise was arranged.** Rask recognized the hull and the computer and sold the secret to the Ministry. Commissioner Dolores Quill of the Admissions Office has been clearing the Host's way ever since (the debt bought at Phobos by an "anonymous benefactor", which was the Ministry, the fast-tracked trials), so that the old Nicole would come to trust a pilot and lead the Ministry to the last witness of the Memorial Games. Spare has known for a long time; he raided the Host to stop the Host from rising, and watched it fight before he ever hailed it (the grey hull without a transponder at Hollow Jack's bounty and the Plume Yacht). (Pluto, Act IV; the benefactor's name gloated by Perihelion at Eris, The Hunter, and confirmed by Quill at the deal.)
7. **The Ninth Planet is a black hole, and it is fed.** Everyone knows the Ninth is a black hole, long taken for the unknown ninth planet; the regime sells plots on it all the same, as "the President's Planet", warm seas and beachfront property, to settlers who take the brochure for the truth. There is no planet and there are no plots: only the hole, which the Ministry feeds comets to make it glow for the broadcast, and whatever that glow hides. (Act IV's end.)
8. **Nicole Aster is alive.** She fled the battle in Scout One, flew to the only place the Navy did not guard, set the scout into an orbit around the hole and went into the cold sleep. She is still there. (The Ninth.)
9. **The price of admission.** The Host is admitted, by acclaim: the last fight at the hole went out on the broadcast, three days late as light allows, and broke every rating. The conditions: the Host forgets what it found, the Magpie's Nicole is certified to the Ministry's firmware, and the Ministry keeps Spare. What has he got that’s his?

### The ending, and how it hooks into the tournament

Admission is the price the Ministry, holder of the debt since Phobos, named for letting the Host go free (built: the Host signs by flying into the clamps of Quill's cruiser at the Ninth, or asks for Spare first; the debt burns to zero on the payday card), and it lets it go out of the cellar: after the parade, for the first time in the campaign, the Host wakes in its own body, carried out of couch 14 under the depot to couch 14 of the Ministry's tournament ship, the last scene in person and the only one through its own eyes. Its face it sees only as a glare in the lid's glass, which it does not know; the campaign never shows it. (In the Games, a Host's couch rides with the tournament; a clone's life is lived as it happens.)

Over the Ballroom on the Moon the Ministry installs its firmware while the parade flies: at every second ring one of the aids Nicole earned on the road goes dark. Nicole's last free words are for the Host: remember the orbit, remember me. Then a voice everyone who ever played the flight school knows: "Hi, I am Nicole. Your personal flight computer."

The campaign ends where the game begins. The Host's first round of the Games is a deathmatch of the tournament in the Rings, flown in the Magpie, now unlocked for every mode, and lost below fourth place. On the roster of house pilots a ninth callsign stands among the eight: **Spare**, in his grey, flying the Host's habits; the announcer names him. At the round's end the certified Nicole's picture breaks up once, and a voice that is not the tournament's says "Remember."

What the Host carries into the Games, nobody else knows. Nicole's line in the sponsor break, "There is a real me, you know. Somewhere out there. Keep fighting, and maybe one day I will tell you where", was always the product talking. Now the Host knows it is true, and knows where. And there is one place left in the system that could thaw a sleeper after so long: the medical deck of the President's own carrier, paid for by every hospital he closed (built: a word smuggled in at the first round's end names it, Spare's if the Host asked for him at the deal, Hedda's otherwise). Every round of the President's Fleet is now a round against the one ship the Host needs to get aboard. That is the door to whatever comes after the campaign.

---

## 2. Acts and chapters

| Act | Chapter | Place | Story | Earned |
|---|---|---|---|---|
| Prologue | 0 Lot 7731 | Psyche, the Boneyard | The link boots at 31 % into a wreck in a rack of forty thousand. Rask explains the debt. Nicole crackles. | The hull; Nicole: navigation |
| **I Debt** | 1 The Boneyard | Psyche | Menial jobs for Rask's cut. Pim, the yard's undocumented kid welder, patches the hull and names it the Magpie. The mining cutter, on the debt. Hedda Kroll's Patience docks and takes the Magpie on, its clones printed aboard from then on. | Mining cutter; thrusters patched |
| | 2 Rheasilvia | Vesta | Rockborn claims on the slopes of the giant central peak. Claim-jumpers, the Saw Brothers, saw rigs off their rocks; the cutter is a poor weapon. The first echo of Nicole's past. | Thrusters to stock, the dodge; Nicole's voice repaired (whole sentences) |
| | 3 Occator | Ceres | The Rockborn capital among the bright spots. The military laser from Navy surplus; the first real escort. Rask sells the debt to the Tallymen, repo pirates, who take the cut from then on. The Wall Run: Hedda smuggles Rockborn refugees over the Solar Wall. Pim strips the paint: PAAA 01 · S2. | Laser; main drive to stock; Nicole: targeting |
| **II Lanes** | 4 Stickney | Mars, Phobos | Navy town under the red planet. The Phobos race: the rival Perihelion, who has never died. The Tallymen come to repossess the Magpie; mid-fight a Navy cutter announces the debt is bought by "an anonymous benefactor". The debt changes hands: from then on nobody takes a cut, the holder asks for no payments, only that the Host keeps rising, and the Host's body stays on its couch under the holder's hand. | Armor panels; Nicole: racing line; rank Regional Feed |
| | 5 Valhalla | Callisto | Jupiter fills the sky. *Lanes Watch*, a bounty show on the bandits of the Jupiter lanes, signs the Host. The Loose rob convoys but never kill a clone. | Radiators I; Nicole: radar |
| | 6 Lineae | Europa | An ice tanker through the radiation belt. A dive into a crack of the ice shell finds a science station and Nicole's voice saying her own name: Nicole Aster, navigator. | Plating I; Nicole: threat warnings |
| | 7 Flux | Io | The flux-tube race. Torpedoes. An escort through the tube; the link cuts. The Magpie is found adrift, cockpit empty, Nicole's logs blank for two hours. | Torpedo tube; drive I |
| | 8 Hollow Jack | Ganymede | The bounty on the Loose's chief. He dies for good: a stray, no printer. The truth about strays and house pilots. His harpoon. Colateral Cola signs the Host. | The hook; rank Sponsored |
| **III Ratings** | 9 The Circuit | Titan | The Colateral Cola Circuit: air races in Titan's orange haze over the methane seas, pit fights under the announcer, Perihelion again. Sponsor probes start appearing. | Second torpedo; thrusters I; neon trim |
| | 10 Plumes | Enceladus | Escorting the sponsor's yacht through the plumes; a staged bandit attack, then a real one. Spare: "Hello, Host." | Plating II; Nicole's voice fully restored; rank Prime Time |
| | 11 Two Faces | Iapetus | A cache on the great ridge; Spare tries to get there first. Commissioner Quill comes aboard Patience with a fast track to the trials. | Drive II; radiators II |
| | 12 The Ring Trials | Saturn's rings | The broadcast qualifiers: race, deathmatch, Capture the Flag, and the President's battleship itself. The Ministry's invitation to the Final Trial at the Ninth Planet. | Torpedo tubes I; rank Contender |
| **IV The Dark** | 13 Verona | Uranus, Miranda | Down the tallest cliff in the system to the Loose's hideout. Spare's people. A Navy sweep. The overdrive. | Overdrive; thrusters II |
| | 14 Memorial | Neptune, Triton; the Derelict | Through Triton's geysers to the Navy's oldest admiral, who tells the truth because he no longer knows what year it is. The Derelict's bridge holds the last log. | Thrusters III; Nicole's memory: Scout One's course |
| | 15 Last Light | Pluto and Charon | The last station before the dark. Spare shows the Ministry's file: the Host was used. The Host's clone flies on anyway. Patience signs on as a Feeder. | Plating III |
| | 16 The Long Ladder | Haumea, Eris | The depots ("rungs") on the way out. A race inside Haumea's ring. Perihelion, now the Ministry's hunter, at Eris. | Drive III; radiators III |
| | 17 Lantern and Granary | Planets X and XI (the game's own) | The settlers who bought plots on the Ninth. The Feeders' store of ice. The Magpie and Patience ride a comet out. | Torpedo tubes II and III; the Magpie complete |
| | 18 The Ninth | The primordial black hole | No planet: a hole, fed to glow. Scout One, and Nicole Aster asleep. The Ministry comes. Perihelion's first death, broadcast to the system three days late. The last tow, with Patience's printer wrecked. Quill's deal. | Admission |
| **V The Games** | 19 The Ballroom | The Moon, Earth | The parade over the President's Ballroom. The certification. The first round of the Games. | The Magpie for the tournament |

Side trips (optional, from Act II on): **Mercury** (sun miners in the Caloris basin; the Terminator Run, a race along the line between day and night) and **Venus** (Colateral Cola's cloud city, a race through the acid cloud deck). They pay coins and ratings and hold one echo each, so a completionist hears all of Nicole's past. The star map offers them at their places once Pilot Episode (5.1) is done, on top of the places' side jobs; they are flown whenever the Host likes, always from their start, and leave the drill reached in the story's next job as it was.

Built: Mercury. **Terminator Run** (☉ 4,000 · 300): Hedda briefs it ("Mercury. The sun miners race here every morning, before it gets hot. The Terminator Run. Side money, and they pay well. Mind the glare."), Nicole calls it ("Two laps round the miners' camp, Host, eight rings, the sun miners against us. First or second, and they pay."): two laps of eight rings on an ellipse round the sun miners' camp, 300 m over the plain and its ridges, against five sun miners (Glare, Noonday, Sunspot, Scorch, Dazzle; skill 0.15 to 0.3); first or second home. Lost: "Two miners were home before us. They are used to the glare. Again." Won: "Paid. The miners say noon lasts weeks here, and nobody races at noon." Then **Mercury Echo** (· 40), over the wrinkle ridge north of the camp: "The old frequency, Host, here too, over the ridge north of the camp. Hold us still over it." The echo: "Teodor says I fly like a librarian. Careful, and always back on time. He says it like it is a bad thing." Nicole: "Teodor. She had a friend who laughed at her. I keep a list of my friends, Host. It is short. You are on it." The race is flown on the terminator itself: Caloris has a sun of its own (`MERCURY_SUN`), its middle on the horizon over the camp, the plain in its first light, the ridges and the craters' rims lit on their sunward faces and their shadows reaching out over the dark ground; seen from the race's 300 m the whole disc stands just over the plain, 2.6 times as wide as from Earth.

Built: Venus, offered once Colateral Cola has signed the Host (Swing Shift's sponsor night, 8.3). **Cloud Line** (☉ 5,000 · 400): Hedda briefs it ("Venus. That's Highball, Colateral Cola's city. Crisp's people race the Cloud Line down there, through the acid. Your sponsor wants you in it. Go and look expensive."), Nicole calls it ("The Cloud Line, Host: two laps, eight rings, half of them under the acid clouds. Down there it is hot, and it eats paint. Colateral Cola's own pilots against us. Only first counts."): two laps of eight rings round Highball, the four on its eastern side 150 m under the deck, the four on its western side over it, against five of Colateral Cola's pilots (Fizz, Sparkle, Syrup, Bubbles, Caramel; skill 0.4 to 0.6); only first home. Lost: "Colateral Cola's own pilots were home before us. The sponsor is not amused. Again." Won: "First. The feeds loved the dive. My paint did not." Then **Venus Echo** (· 40), over biodome four's roof: "The old frequency, Host, here too, over biodome four. Hold us still over it." The echo: "Biodome four has tomatoes today. Ines cried over them. Real tomatoes, under a real roof, going somewhere real." Nicole: "Ines, the gardener. They grow tomatoes here too, under glass, for a cola. Nobody here is going anywhere."

---

## 3. Mission catalogue

Every mission names its type, its goal and how it fails in game terms, what it pays (coins ☉ before Rask's cut, and ratings) and what it is built from. "School" means the flight school's drill machinery (`src/game/school.ts`): markers, rings, buoys, debris, drones, sparring bots of a set skill, success and failure conditions, Nicole's lines and repetitions. A mission fails and repeats like a drill: Nicole says why, and the attempt starts over. Bot skills are the bots' skill values (0 to 1; the Games' middling bot is 0.5).

Story missions run once in the story's order and stay on the star map to be flown again (full pay the first time; flown again they pay only their medal, see section 4, "Medals"); a side job pays a fifth of its pay on every flight again.

### One brief, then fly

The Host flies; the story is told while it does (built, `Drill.flying`, `Drill.lead`, `Drill.asides` in `src/game/school.ts`).

- **One brief per job, said in flight.** The job counts the moment its words begin: whoever gives it says why in about fifteen words, in character (Rask, Hedda, Pim, Crisp, Quill), then Nicole says how in about twelve. The numbers (beacons, hits, laps, seconds) stand in the HUD's mark, never in a line.
- **Lore in flight.** What the story tells besides the job (the link, the missing name, Nicole's restarts, Pim's fittings, her modules, Jack's last words, the admiral's confession, the deal) is said while the Host flies, at a beat of the job (the second beacon lit, the first canister in tow, the first ring passed) or as soon as the voice is free; what a job had not told by its end is told in the next one's flight.
- **A place's approach.** A chapter's first job at a new place (Phobos, Callisto, Europa) begins with the Host flying 1.2 km in to the job, or in to the start, while Hedda names the place and Pim what she fitted; the job's brief follows once they have spoken. The admiral talks while the Host flies 2 km out past his station, Nicole sees herself while the Host comes alongside Scout One.
- **No job is a fitting.** A part bought between jobs goes on as the next job begins, the one that uses it, and Pim names it in that job's flight. A part that brings a key of its own is tried at once, its keys shown large: the dodge before Practice Log, the first torpedo at a drone before Blackout, the overdrive into open space before the Sweep (20 s each; used in time, 10 ratings more; never failed). The hook's first use is Swing Shift itself, the cutter's the Docking Lane, the laser's the Ore Barge. A scene of words alone plays at the end of the job before it (Office Hours after the Ridge, the File after the Heart Run, the certification after the Parade, Sponsor Night after Swing Shift).
- **Few words held.** No stretch of words without flying is longer than about 25 s in the prologue and chapter 1 (the deal after the dock is two sentences), and the unit test `src/campaign/missions.test.ts` holds every mission and every pair of missions run one into the next to a ceiling of words.

### Prologue and Act I: Debt

| # | Mission | Type | Goal / failure | Pays | Built from |
|---|---|---|---|---|---|
| 0.1 | Cold Boot | story | The Host wakes for a moment on couch 14 in Rask's cellar, asks who he is and gets the lever; Rask wakes him in the hull on credit, he protests, Rask tells him he is nobody, and he asks himself how he gets out; Nicole boots, crashes and boots again; at the bay Rask tells the deal: the debt, worked off job by job. Out of rack 7731, down the lane to the depot, the cracked bell held by Nicole to 80 m/s until Pim's welds, brake below 10 m/s where the brake still stops the hull well short of the hall's door (1.2 km out at the least, farther at a speed whose stop takes more), into bay 3, where the pad's clamps catch the hull within 40 m of its middle across, no higher than 50 m and slower than 5 m/s, and draw it down onto the pad over 2 s (the pad's ring azure, orange over the pad, white once clamped; the mark "Pad · 34 m · 3 m/s", orange near the pad while too fast or too high). Nicole calls "Brake now!" whenever the hull, faster than 10 m/s and not braking, would reach the door or strike anything within 6 s, so a Host who holds the drive all the way docks without losing a clone; a clone lost between the rack and the pad flies the lane again from the approach. On a keyboard and mouse Nicole first says how the mouse steers. Her HUD boots with the bare few: speed, the hull, the waypoint and the drill's mark. Lot 7731 taken from the menu flies it at once; the star map comes after it. Pim welds the thrusters up to 70 %. Cannot fail. | — | School: turn, drive, brake, stopAt |
| 1.1 | Lamplighter | menial | Relight six dead row beacons, the haulers' marks into the yard, each a mast with a dead lamp at a row's end: hold within 40 m of one for 3 s and its lamp flickers into life, lights with a flare and blinks orange from then on; all six before the shift ends (6 min), the depot's side first, nearest the pad, then the far side from its outer row in, the way across led round the rows' ends, never along a row; the mark reads "Beacon 2/6 · 640 m · 312 s". Fails when the shift ends; the beacons a lost clone lit stay lit. Flown with the autopilot, as every job of chapter 1 is: it holds the ship against Psyche's faint pull. | ☉ 150 · 10 | School: stopAt, markers |
| 1.2 | Live Target | menial | A sponsor's "Hunt a Hull" experience: paying tourists fire red shots at the Magpie, 2.5 a second from three gunners round the yard (the first 10 s only one, 0.8 a second). Their sights show the hull as it was 1 s ago and lead it along the flight it had then: a ship sitting still or flying straight is hit by nearly every shot, a jink with the thrusters (the welded ones move the hull 35 m off its line in that second, twice the hit radius) or a turn makes them miss. Survive 90 s inside a 1.5 km sphere round the yard's middle (the racks, the lane and the depot's bay with the pad it starts on); every hit costs, and the 41st hit has the tourists want their money back: the whole pay, and the job is flown to its end for nothing (never failed by hits); its pay stays owed, paid when it is flown again, less what that run loses. The keys shown are the slide and the turn: the autopilot keeps the hull moving along the nose at 30 m/s without the drive's key, and on the first hit Nicole calls "Slide! Now!" with the slide's keys large on the panel for 4 s. Out of the zone, the yard's middle is marked until the hull is back inside; an attempt begun more than 3 km out starts on the pad. The sphere's wire lights up within 300 m of its edge (a caution, YARD EDGE, while the ship flies outwards there); out of it, the wire turns orange and a warning counts down 3 s to fly back in before it starts over. The mark reads "Stay alive: 90 s · hits 0/40 · ☉ 0 off the pay". Every hit takes ☉ 5 off the pay, kept with the job when the Host leaves it and comes back. A death ends it with what was earned. In the job harness a middling Host jinking about the yard takes 19 to 33 hits, the same legs flown without the slide keys some 170, a ship at rest is out after some 17 s. | up to ☉ 300 · 15 | School: the slide drill's gunner, three of them, leading |
| 1.3 | Canister Sweep | menial | Four salvage canisters drifting between the rows, each flown through to take it in tow (15 m behind and 4 m below the stern on a cable) and brought to the crusher's hopper behind the hall. | ☉ 200 · 10 | Probe pickup; new: one towed piece of cargo |
| 1.5 | First Cut | mining | Rask hands over a crate of the Rockborn's blasting gel, eight charges: break three rocks of the spoil field with them and fly through 20 ore glints (seven from each rock broken). Each charge is set close to a rock (the key held, 60 m off its surface at most), goes off 6 s later and hurts a hull still within 150 m; the cutter only scorches rock. The HUD's mark counts the charges left, and the key held farther off flashes how much closer ("CLOSER · 25 m"). Charges run out short of the job (a rock still to break, or too few glints out there), and 8 s after the last one Rask sends another crate, ☉ 200 on the debt ("Another crate. On your debt."). Cannot fail. Pim names the hull: the Magpie. | ☉ 400 · 20 | Rock breaking with mining charges; new: ore glints, getting clear of a blast |
| 1.6 | Docking Lane | escort | Rask sells the mining cutter as the job begins and puts its ☉ 1,200 on the debt; Pim fits it, and its reach of 400 m is named. Patience moored over the yard; shoot six loose hulls drifting at her at 40 m/s before they strike. The mark says how far the next hull is and whether the cutter reaches it ("Hull 2/6 · 520 m · close in", orange until "in reach"). Three strikes on her hull fail it. Then the first scene in person: Rask's office, his wet handshake, Captain Kroll takes the Magpie on. | ☉ 600 · 40; Patience takes the hull on | School: debris; new: the hauler as a solid body |
| 2.0 | Rheasilvia | story | Patience lines up for the launch ring to Vesta: the gel, three years past its date, or the self-destruct held and a fresh clone printed after the boost (☉ 2,000 on the debt), chosen while the hull flies; then the galley, and Captain Kroll names the work. | — | The launch ring's choice; a scene |
| 2.1 | Claim Survey | exploration | Pim fits Nicole a second-hand voice board over the comm while the Host flies the first leg: from then on her memory holds, and she speaks without crashing. Fly past five claim buoys on the central peak's flanks, within 100 m of a mark 75 m out from each, clear of its rock, in the order the claims are filed. Fails after 8 min; the claims a lost clone logged stay logged, only the window opens again. | ☉ 400 · 20 | Markers; the Belt's buoys |
| 2.2 | Cut and Haul | mining | Crack a claimed rock beside a working rig with 24 mining charges (a big rock takes several, by its volume) and mine 40 ore from it, eleven glints from each break (its smallest pieces crumble to dust before long), the ore a lost clone hauled staying hauled; every beam on the rig costs ☉ 50. | ☉ 35 per ore · 25 | Rock breaking with charges; the Belt's rigs |
| 2.3 | Saw Brothers | fight | Three claim-jumpers (skill 0.05, one side, flying mining cutters as the Host's and no torpedoes) take turns at the rig nearest the claims' middle: one brother at a time saws at it, 400 m off it, until a ship comes within 800 m, then fights, and once he is down the next takes the saw. Shoot two of them down with the cutter. If the rig falls (at 120 of their hits), the attempt starts over. A clone lost finds the brothers it shot down gone. | ☉ 1,200 · 80 | Bots on the battleship's siege; new: a rig's health |
| 2.4 | The Peak Run | race | The Rockborn kids' race: six sections of old ore pipe round the claims, 300 m over the flank (no rings: those are the state's; a pipe throws nobody on), two laps, from a start on the loop a stretch before the first pipe, lined up with its bore, three rivals (skill 0.2: Nix, Bean, Spark, flying their claims' cutters and no torpedoes, and never finishing a clone: a hull or a drive they wore down only scorches). A top-three finish wins; later, the race is flown again. Pim fits the thruster parts: thrusters to stock, the dodge. | ☉ 800 · 60; Pim's thruster parts | Race; a new course |
| 2.5 | Practice Log | exploration | First the Peak Run's thruster parts tried: the dodge, once, its keys shown large (20 s; used in time, 10 ratings more; never failed). Then something on an old frequency, from the face of a cut rock: hold still before the mouth of its lit tunnel (within 40 m, slower than 2 m/s, for 3 s), and Nicole hears echo 1. | 20 | Mining's tunnels; markers |
| 3.0 | Occator | story | Patience moors over Occator; Captain Kroll names the place. Down to the market terrace and before the mouth of the market's gallery in the wall's first cliff: held within 60 m of its dock, 80 m before the mouth, slower than 2 m/s for 2 s, and the dock takes the hull. Cannot fail. | — | Markers; the place (built) |
| 3.2 | Ore Barge | escort | As it begins, Pim fits a Navy surplus laser (☉ 6,000) from the market: what the wallet holds pays for it, the rest goes on the debt; on the way Rask calls (he has sold the debt to the Tallymen) and Nicole switches on targeting. Escort a Rockborn ore barge (318 m, cages of ore round its girder) on its lane out of Occator, from before the market over the terrace and out over the crater floor and up, 3.5 km at 20 m/s. 25 s after it sets out the scrappers come one after the other, the second once the first is down: Rust (skill 0.1) and Grit (0.15); each holds 500 m off the barge and fires at its hull until a ship comes within 800 m of it, then fights. The barge at its lane's end with both down wins; 300 of their hits on its hull (one left alone lands about 1.3 a second) fail it, and the attempt starts over. A clone lost on the way finds the barge waiting where it was and the scrappers it shot down gone; the next comes 25 s after the new clone. The music turns to the fight when they come. (built) | ☉ 2,000 · 120 | New: an escorted ship on a lane, the raiders of Saw Brothers |
| 3.3 | Repo Men | fight | The Tallymen, holders of the debt, come for the Magpie. Their tug (dark, the firm's stencils, a winch drum on its stern) lies 1.5 km off over the crater; 4 s in, its harpoon bites the hull and the winch reels it in at 12 m/s, the cable as long as the way was and shortening, the hull held on it whatever its drive does. Three guards (Docket, Lien, Arrears; skill 0.15) fight round the tug. Eight beams on the winch (within 25 m of its drum) snap the cable, or two guards shot down make them give up; reeled within 100 m of the winch, the hull is theirs and the attempt starts over. (built) | ☉ 1,500 · 150 | Raiders as guards; a cable reeled in |
| 3.4 | Wall Run | escort | Lead Hedda's barge of forty Rockborn refugees, bound for the inner system, over the finished stretch of the Solar Wall. The barge follows the hull's way 400 m behind it at up to 25 m/s. Fifteen searchlights stand on the wall's top edge, 400 m apart, each a cone 14° wide on either side reaching 3 km, sweeping across the lane by up to 76° over 24 s and along the wall at a pace of its own: they look up and out, never down at their own feet, so a barge led over within some 50 m of the edge mostly stays under them, and one led high over it is seen. A light that holds the barge (bow, middle or stern) for 3 s sees it, the time adding up while it is lit and fading at half that pace while it is not; seen twice fails it. 1 km beyond the wall it is through. (built) | ☉ 1,000 · 200 | Escort; new: searchlight cones |
| 3.5 | Scout Two | story | In Patience's workshop Pim grinds the depot's grey off the hull, and the scout's old livery shows: PAAA 01, S2, five stars. Nicole knows the name. Then something on the old frequency again, from before the wall's second cliff under the neon NO WALL IN SPACE: the hull held before it (within 40 m, slower than 2 m/s, 3 s), and Nicole hears echo 2. The hull wears the livery from then on, on the pad too. (built) | 20 | Lines; markers; a look on the hull |

### Act II: Lanes

| # | Mission | Type | Goal / failure | Pays | Built from |
|---|---|---|---|---|---|
| 4.1 | Stickney Grand | race | The clone is printed some 1.5 km back along the loop and flies in to the start while Captain Kroll names the place (Phobos, the Navy town under Mars) and Pim names what she fitted: the drive's bell, cracked since the Boneyard, replaced by a new one of Rockborn make (☉ 1,600, from the wallet as far as it holds, the rest on the debt), the main drive to stock. Nicole installs her racing line module from her old storage, and names it once the first ring is passed. Eight rings of the Games on an ellipse 4.4 by 3.2 km that dives from over Stickney's rim down into the crater and out again, each 300 m over the ground beneath it; three laps against Perihelion (skill 0.4), who has never died, and four others (Vasquez and Kade 0.35, Moth and Dray 0.3), lined up on the loop before the first ring. Top three goes to *Lanes Watch*; later, the race is flown again. Perihelion speaks to the Host for the first time as the race begins: "Top three, scrap? Cute. I'll lap you politely." (built: the race, the module) | ☉ 2,500 · 250 | Race; the place on a moon's relief (built) |
| 4.2 | Debt Day | fight | Ma Tally reads out the statement of account, and two of her collectors (Docket and Lien; skill 0.2) come for the hull over Phobos's grooves beyond Stickney's rim one after the other, the second once the first is down, fighting every ship they see. Shoot both. At the second, the Navy cutter Restraint hails: the debt is bought by an anonymous benefactor; the Tallymen leave ("The account is closed. For now."). (built) | ☉ 2,000 · 200; the debt changes hands, and the cut stops (this mission's pay already kept in full) | Raiders as guards; the debt held |
| 4.3 | Groove Shoot | exploration | A camera drone of *Lanes Watch* films the Magpie flying a groove of the land beyond Stickney's rim, under 60 m over the ground and faster than 20 m/s, for 30 s without a break. (built) | ☉ 1,200 · 150 | The moon's relief (built) |
| 5.1 | Pilot Episode | bounty | The Host flies 1.2 km out from where the clone is printed while Captain Kroll names the place (Callisto, where *Lanes Watch* wants the Host on its first show) and Pim names the panels from Phobos's Navy yards welded over the bare left flank (☉ 1,500, from the wallet as far as it holds, the rest on the debt): a beam from that side no longer counts double. Nicole installs her radar module from her old storage and names it in the fight. On air, a duel: the Tallyman "Red Ledger" (skill 0.1) comes alone, his two wingmen Carbon and Copy holding back off camera, and fights every ship he sees over Valhalla's craters; Red Ledger shot down ends it. (built: on air, its moments pay twice their ratings from style) | ☉ 3,000 · 300 | Raiders as guards; a named target; moments |
| 5.2 | Ice Run | escort | Three ice tugs for Ganymede, 400 m apart in a line across Valhalla at 30 m/s, 150 m over the highest ground under their lane. 15 s in, two of the Loose (Driftwood and Salvo; skill 0.35) come for the frontmost tug still free, one after another, the next once the one before is down, holding 250 m off it; they never fire beams at a tug, only harpoons, one each, and they fight a ship that comes near. A harpooned tug is dragged off its lane at 15 m/s while its raider lives and glides back once that raider is shot down; 800 m off its lane, it is lost. One tug lost is allowed, a second fails it and the run starts over. A clone lost costs only the clone: the convoy flies on from where it was, a tug lost stays lost, a raider shot down stays down, and the next comes 15 s later. (built: the Loose spare the Magpie's drive, holding their fire while it faces them) | ☉ 2,500 · 200 | Escort; raiders with harpoons |
| 5.3 | Valhalla Sprint | race | Six Ministry coils that *Lanes Watch* leases for the show, in a straight line over the rings of the Valhalla basin, 1 km apart and level 100 m over the highest ground beneath them, at the speed limit, against the clock: from rest 1 km before the first, the clock starts at the first coil, and the last within 26 s wins; a coil missed or the clock run out starts it over. (built: its gold time 22 s) | ☉ 1,500 · 150 | School: the full-speed course |
| 5.4 | Callisto Echo | exploration | Echo 3, in an old Navy listening post among the craters: a sloped bunker dug into the ground, a great dish on its roof turned up at the sky, a second one fallen beside it, all solid. The hull held still over the dish. (built) | 30 | Markers |
| 6.1 | Dose | escort | The Host flies 1.2 km out while Captain Kroll names the job and Pim the radiators of the first grade off a wreck (☉ 1,000). Escort an ice tanker out through Jupiter's radiation belt: it climbs along the Crack 500 m below the plain, out of it and away over the ice. A dose meter fills while the clone flies over the ice, none in the Crack, the full rate from 300 m over the plain on, where 240 s fill it; full, the clone has had more than it can take and the attempt starts over. One of the Loose comes for the tanker with his harpoon once it is out of the Crack; dragged 800 m off its lane, it is lost and the attempt starts over. A clone lost on the way leaves the tanker where it was, and the next one starts without a dose. Nicole installs her threat warnings. (built) | ☉ 3,500 · 250 | Escort; new: the dose (a hazard like heat) |
| 6.2 | Under the Lineae | exploration | Fly down a crack of the ice shell, 200 m wide and 800 m deep, to a science station on its floor, and hold at its dish: echo 4. (built) | ☉ 1,000 · 100 | Surface as a canyon; markers |
| 6.3 | The Quiet Man | bounty | A Loose raider (skill 0.5) who never finishes a clone: a hull he has worn down to 30 of 100 only scorches under his beam. 40 s into the fight, or once he has worn the hull down that far, he turns away and flies off; shoot him down, or let him go (fewer ratings; the campaign remembers it, for Nicole later). (built: he fires only into a drive, holding his fire while the armor is on his nose) | ☉ 2,500 · 250 or · 100 | Duel; a choice |
| 7.1 | Flux Tube Race | race | Pim names the plating of the first grade, rated for radiation, from Europa's science outfit (☉ 1,500), fitted as the race begins. The sulfur miners' race, eight marks on an ellipse over Io's plain, one side running past the flux tube. The nearer the flux tube, the more the link glitches (the picture breaks up as on a hit). Two laps; Perihelion again (skill 0.35) and four miners. Top two. (built: the miners' beacon buoys, a pair to each mark, and the plasma torus, a faint violet band across Io's sky through Jupiter) | ☉ 4,000 · 350 | Race; the link glitch |
| 7.3 | Blackout | story escort | As it begins, the first torpedo tube (☉ 2,000), fitted by Io's sulfur miners (one torpedo a clone), and Main Drive I (☉ 1,000), the miners' tuning on the drive's bell; the tube tried at once on a drone 600 m ahead, the keys shown large (20 s; never failed, 10 ratings more if fired in time). Then escort a sulfur freighter through the tube. Where its lane comes nearest the tube's axis the link cuts: the picture white, no datamosh, LINK LOST, for 5 s. A new clone boots on Patience's printer; the freighter made it alone. Then Patience's log: the Magpie recovered adrift, canopy open, cockpit empty; Nicole's logs blank for two hours. Cannot fail. (built) | ☉ 2,000 · 150 | Escort; new: the link cut |
| 8.1 | Hollow Jack | bounty | One of the Loose (Driftwood, skill 0.2) first, then Hollow Jack himself (skill 0.3) once it is down, among Ganymede's ice, fighting every ship they see. Kill Jack; his ratings lift the Host to Sponsored. (built: Jack with a Games bot's gear, hooking and shoving as their bots do, and the announcer calling the bounty) | ☉ 6,000 · 600 | Raiders as guards; a named target |
| 8.2 | The Harpoon | salvage | Fly through the piece of Jack's wreck that holds his harpoon, within 50 m, before it drifts out of the arena, while his last words come over the comm, and the grey hull that watched the bounty from the radar's edge leaves. (built) | — | A drifting prop |
| 8.3 | Swing Shift | skill | Pim has put the harpoon on a tug's winch (☉ 1,500): the hook, fitted as the job begins. In a tug yard, hook three blocks of ice in turn and let go faster than 65 m/s each time. Then Sponsor Night: Bellamy Crisp of Colateral Cola signs the Host, now ranked Sponsored (in person: Crisp in Patience's galley, Hedda at the table), and by the next job his mechanics have welded the missing left fin on, in the brand's red. (built) | ☉ 1,000 · 100 | School: the hook drill; a scene; the left fin |
| 8.4 | Ganymede Echo | exploration | Before Patience leaves Ganymede, the sixth echo, out past the tug yards among the fallen ice, some 1.8 km off the yards' middle and 500 m over the ground: fly to it and hold still. (built) | · 40 | Markers |

### Act III: Ratings

| # | Mission | Type | Goal / failure | Pays | Built from |
|---|---|---|---|---|---|
| 9.1 | Qualifying Heat | race | Colateral Cola's fin goes on as the race begins, and Crisp and Nicole name it in flight. Three laps through Titan's haze over Kraken Mare, eight coils whose loop runs 150 m over the deck on one side and dips 300 m into the thick air on the other; Perihelion, holding back on the sponsor's own Circuit (skill 0.3), and four of the Circuit (0.2 to 0.3). Top three. (built) | ☉ 4,000 · 400 | Race; Jupiter's air on Titan |
| 9.2 | Pit Fight | arena | A three-minute deathmatch in the haze, five of the Circuit and the Host, every ship for itself, placed by kills, a tie counting for the rival. Place top three. (built) | ☉ 4,000 · 500 | Deathmatch; air |
| 9.3 | Haze Duel | duel | Perihelion alone, in air where the eye sees 600 m and the radar twice that: a sharp shot (aim 0.8) with quick reflexes (0.9) who takes few risks his clone could die of (daring 0.6), with a Games bot's gear. Win. He breaks off at 12 % of his hull, before his clone dies (he always does): "Not today. I don't die for a cola." (built) | ☉ 3,000 · 400 | Duel; the senses in haze |
| 9.4 | Circuit Final | race | The final is a whole race round down the Throat of Kraken Mare, one run from the northern basin to the southern one, against the Qualifying Heat's racers flying harder (Perihelion racing for the win at skill 0.78, four of the Circuit of 0.4 to 0.6), whose skill sets their pace (172 to 202 m/s): win it. Lost, it is flown again at once from the results. (built) | ☉ 6,000 · 800 | A race round in the Throat |
| 9.5 | Methane Echo | exploration | Echo 7, low over the methane sea, where the haze hides it from the eye but not from the radar. (built) | 40 | Markers; radar |
| 10.1 | Plume Yacht | escort | As it begins, the Circuit's second tube (☉ 2,000) and its thruster nozzles (Thrusters I, ☉ 1,000), named by Pim in flight. Escort Crisp's yacht through the plumes. Staged "bandits" fire to miss, for the cameras. Then real raiders shoot the actors and go for the yacht. (built: three raiders of skill 0.4, one after another, the next once the one before is down; 400 of their hits on the yacht fail it; while they come, a grey hull without a transponder keeps pace with the yacht at the radar's edge and never fires) | ☉ 5,000 · 500 | Escort; scripted waves |
| 10.2 | Hello, Host | story duel | As it begins, the voice board out of Crisp's yacht (Nicole's own voice, free) and his people's plating of the second grade (☉ 3,000), named by Pim in flight. A grey interceptor with "SPARE" sprayed on its flank fights exactly like the Host, with a bot's gear of the Games, and breaks off at a tenth of his hull. His hail. (built: a bot with the Host's own aim and daring from its fights until Io, see section 10) | · 300 | Duel; new: a bot flying the Host's habits (see section 10) |
| 10.3 | Tiger Stripes | race | A time trial down the four stripes, through Ministry coils leased for a Colateral Cola ad and moored at the vents. Through all eight coils within the ad's 75 s. (built) | ☉ 2,500 · 300 | Race against the clock; the plumes as drill dust |
| 11.1 | The Ridge | exploration | Fly the equatorial ridge low and find the cache (echo 8) before Spare's two wingmen do (skill 0.2; they set out 26 s in). Then Office Hours: Commissioner Quill aboard Patience, the fast track (in person, in the galley). (built) | ☉ 2,000 · 300 | Surface; markers; bots racing to a point; a scene |
| 11.3 | Last of the Tallymen | bounty | As it begins, Main Drive II and Radiators II (☉ 2,500 each, Quill's office paying first), named by Pim in flight. Ma Tally's last tug at the dark face. Kill her (skill 0.5) and her two escorts (skill 0.35): she sends them first, one after the other, and comes herself once they are down. (built) | ☉ 5,000 · 500 | Deathmatch |
| 12.1 | Trial I: the Race | Games | A race in the Rings of Saturn. Top three. (built: a whole round of the Games after its briefing, in the campaign's hull) | ☉ 5,000 · 1,000 | The existing arena and mode |
| 12.2 | Trial II: the Deathmatch | Games | A deathmatch in the Rings. Top two. (built) | ☉ 5,000 · 1,200 | Existing |
| 12.3 | Trial III: Capture the Flag | Games | Win it: the Host's side leads when the clock runs out. (built) | ☉ 5,000 · 1,200 | Existing |
| 12.4 | Trial IV: the Battleship | Games | The President lends his battleship to the trials: the President's Fleet. Sink it. (built) | ☉ 8,000 · 1,600 | Existing |

### Act IV: The Dark

| # | Mission | Type | Goal / failure | Pays | Built from |
|---|---|---|---|---|---|
| 13.1 | Verona Drop | exploration | Rank Contender: Quill's invitation to the Final Trial at the Ninth Planet comes over the comm as the descent begins, with the trials' prize, a third tube (☉ 1,500), fitted. Down the face of Verona Rupes to a hangar in the cliff: under 150 m/s (250 m/s is every ship's limit), never more than 300 m off the face, through six buoys. (built) | · 300 | Surface; markers |
| 13.3 | The Sweep | defense | Spare welcomes the Host among the Loose; their overdrive (☉ 3,000), a reactor dump the Games license and the Loose hack in, goes on and is fired once into open space at once, its key shown large (20 s; never failed, 10 ratings more if fired in time). Then a Navy sweep (three at skill 0.5) comes in for the hideout's mouth; Spare flies as the Host's wingman. The Quiet Man, if he was let go over Europa, flies on the Host's other wing for its first 20 s, without a word and without a shot, then burns away. Keep the mouth clear for 3 min. (built: one of them 20 s in a row within 300 m of the mouth fails it; all three down wins early) | ☉ 6,000 · 500 | Deathmatch with an ally (Capture the Flag's sides) |
| 14.1 | Geyser Field | race | The Loose's Thrusters II (☉ 2,500) fitted as it begins. Through Triton's nitrogen geysers to the Navy's Memorial Station; a geyser's column shoves a ship it catches. Then The Old Admiral: Fleet Admiral Vey's confession over the comm while the Host flies 2 km out past his station. (built: a time trial past the geysers, each column pushing 6 g up, more than the thrusters) | ☉ 3,000 · 300 | Race; new: columns that shove |
| 14.3 | The Memorial | exploration | The Derelict: into the bow's torn end and up the bridge tower's decks to its log (echo 9), past the Navy's guard (two of its four, at skill 0.35, one of them out at a time, the second once the first is down; at Grave Shift the other two, at 0.2, wait round the tower's foot). (built: the bridge tower torn off the bow and drifting before its torn end, four decks of 80 m, in from below where it tore and up through each deck's hatch, 60 m a side on alternate sides, to the log on the bridge, held still there) | ☉ 4,000 · 400 | The existing Derelict arena |
| 14.4 | Grave Shift | fight | Out from under the bridge tower between the Navy's other two guards (skill 0.2, 250 m round its foot), who give chase; reach the arena's edge, some 2.2 km off. (built) | ☉ 3,000 · 300 | Deathmatch; the edge as the goal |
| 15.1 | Heart Run | race | Thrusters III (☉ 5,000) fitted as it begins. The Feeder pilots' race over the nitrogen plain of Pluto's heart. Win it, and the Feeders take Patience on. Then The File: Spare comes aboard Patience unarmed (in person, in the galley). (built) | ☉ 5,000 · 500 | Race; surface; a scene |
| 15.3 | Last Light | stealth or fight | Patience joins a Feeder convoy past Charon; the Ministry's pickets (skill 0.5) check every ship. (built: her Feeder papers brought to Patience where the convoy forms up, three pickets circling her: silent through a gap between them without a shot, or, once they have seen the ship, a fight in which they go for her one after another, the next once the one before is down) | ☉ 6,000 · 400 | Smuggling run, escort |
| 16.1 | Haumea's Ring | race | The Feeders' plate of the third grade (☉ 6,000) fitted as it begins. The depot crews' race between beacons on Haumea's ring while the elongated body turns in its middle once in four hours. Win. (built) | ☉ 6,000 · 600 | Race; ice of the Rings |
| 16.2 | The Second Depot | tug-of-war | A fuel barge to the depot at Eris. (built: a tug-of-war: three scavengers, skill 0.45, 0.5 and 0.55, one after another harpoon the barge and haul it off to their den until they are shot down; they fight a ship near them, but break off for the barge once it is more than 1 km away; free, it flies on for the depot from where it is) | ☉ 6,000 · 400 | Escort, the Ice Run's harpoons |
| 16.3 | The Hunter | duel | Perihelion and two Navy fighters at Eris. Win; he breaks off again, swearing, and gloats who the benefactor is: the Ministry, which bought the debt at Phobos and promised him the Games for the Host. (built) | ☉ 5,000 · 600 | Duel |
| 17.1 | Granary | story, stealth | Main Drive III and Radiators III from the Ladder's depot (☉ 5,000 each) fitted as it begins. The way leads by Kiln, over Lantern, where the settlers who bought plots on the Ninth wait with their brochures: their letters to the Feeders are collected at three of its six beacons, in turn, within two minutes. Their brochures of "the President's Planet" give its coordinates, which Nicole knows as her own course. Then into the Feeders' store of ice, out of the tugs' sensor cones, to the comet bound for the Ninth; seen twice fails it, and only that part is flown again, each attempt from 500 m over the store's near side, above the cones, which look down from their tugs: the way leads over them. (built) | · 600 | A courier run between buoys; searchlight cones again |
| 17.2 | Ride the Comet | story | Hook the comet's nucleus and hold on in its coma while it is pushed out; its shower is the danger. (built: hooked and held 30 s; while it hangs on the hook, every 1.6 s a piece of 3 m breaks off the comet's face towards the hull at 80 m/s, aimed where the hull will be give or take 30 m, and strikes as hard as a piece of the Games' shower) | · 500 | Comets; the hook |

### Act IV's end: The Ninth

| # | Mission | Type | Goal / failure | Pays | Built from |
|---|---|---|---|---|---|
| 18.1 | The Drain | exploration | The "planet" is the hole. The Feeders' tubes II and III (☉ 3,000 and 6,000) and Nicole's wells go on, and she shows the wells at once: half a turn about the hole in a stable orbit, in free drift, by the flight school's rule ("Burn until I say stable, then let go"). Then find Scout One among the ice the Feeders parked: hold the crosshair on a body for 2 s to scan it (a body of ice scanned is called ice, "Ice. Next.", and the mark counts the bodies scanned; 45 s into the search Nicole narrows it: "Colder than the rest, Host. Up from the disk."); and come alongside her, within 200 m, while Nicole sees herself ("Hello, me."). (built) | · 500 | The Event Horizon's field; the orbit drill; new: the scan |
| 18.3 | The Feeders' Comet | defense | Spare calls the company in (a Navy cruiser, four fighters, and Perihelion, who greets the Host). The Ministry throws a comet at Scout One. Hook Scout One and drag it out of the route before the head arrives, then shoot the shower's pieces near it. (built: Scout One moored where the hole's ice never comes by; begun 600 m off her, every clone printed there; two Navy fighters (skill 0.45) firing at Scout One one after the other, the second once the first is down and the hull is back within 600 m of her, kept off her; then the comet's head 45 s out, coming at 100 m/s, and Scout One, once hooked, free of her moorings and dragged on the cable, at least 75 m off its route when it passes; from 10 s to 32 s into the tow its shower runs ahead of it, a piece of 3 m every 1.5 s at 160 m/s down the route within 45 m of it, striking her or the hull as hard as the Games' shower) | · 800 | Comets aimed at the hole (they are already); hook towing a body |
| 18.4 | First Death | duel | Four Navy fighters (skill 0.5), two at a time, then Perihelion (0.75) alone once they are down; Spare beside the Host's clone. Kill Perihelion. His first death, on every screen in the system three days later, as light allows. (built) | · 1,500 | Duel with an ally |
| 18.5 | Orbit | final | Patience is crippled and her printer wrecked: no clone comes after this one. A death goes black, without an ad, and the mission restarts at its checkpoint; three days later, in the cellar on Psyche, the Host lives whatever happened. Tow Scout One on the hook into a stable orbit inside the disk's glare until the orbit readout says STABLE ORBIT, then let go. Scout One in the hole, or the orbit leaving the arena, fails it. (built: the Magpie flown into a stable orbit, a death black for 4 s with no ad before the attempt starts over; and Scout One drifting 150 m ahead on the hull's flight, a light scout of 12 t with only the pod in her, a fifth of an interceptor: the start falls into the hole within some 8 s, so she is hooked first, and towed she takes a sixth of the drive's push; the orbit counts only with her on the hook, and the hole taking her starts it over) | · 2,000 | Orbit readout; the hook towing; new: no printer |
| 18.6 | The Deal | choice | Quill on the Ministry's channel while the Host flies 1.5 km to her cruiser (Clemency, holding station 1.1 km over the hole's disk): her congratulations, the three conditions and the benefactor, which the Ministry confirms. Sign by flying into the clamps of its near flank (within 300 m of them on that side, slower than 30 m/s: the arms draw the hull in), or first ask for Spare, held in the Navy's clamps on its far flank, by holding within 150 m of him for 2 s (Quill: visiting rights; remembered at the first round's end). It never fails. Admission: the debt settled, its bar burning to zero on the payday card. (built) | admission | A hull of boxes; a choice flown |

### Act V: The Games

| # | Mission | Type | Goal / failure | Pays | Built from |
|---|---|---|---|---|---|
| 19.1 | The Parade | formation | First the President in person on the Ballroom's floor, Quill a step below him; Rask's call cut off by Hedda as the clone climbs back in. Then fly with the other new Hosts' clones through ten of the Ministry's rings over the Ballroom's dome, Earth hanging above, staying within 60 m of the Magpie's slot marker, while the Ministry's firmware loads: past every second ring one of Nicole's aids goes dark (the racing line through the rings, the radar, the threat warnings and the marks over the ships, the wells' gauge and orbit) and she says her last words; her voice at the ninth; the certified Nicole at the line's end. (built: the slot moving along the rings, the other new Hosts' clones, Kestrel, Halcyon, Vireo and Jackdaw, flying in a diamond 120 m round it; 3 s out of the slot breaks formation and runs it again, every aid back). Then the Host wakes, in its own body, on couch 14 of the Ministry's ship (a scene in person, through its own eyes, about 20 s). | · 500 | Rings; a moving marker; a scene |
| 19.3 | Your First Round | Games | A round of the Games in the Magpie, against the house pilots' whole roster and Spare. What has he got that’s his? (built: a deathmatch in the Rings, as the Ring Trials are flown, against all eight house pilots and Spare in his grey with the Host's habits; among the first four, or it waits on the star map; passed, Nicole's word "Remember." and the medical deck named) | the Magpie unlocked | The tournament |

### Side jobs at every place

Each place adds three repeatable contracts drawn from its missions' machinery: a **mining run** (ore against the clock), a **courier run** (buoys or beacons in order, a gold time) and an **ambush** (a wave of the place's bandits).

Built besides them: a bar to go to in person between the jobs, the Gullet at Occator (section 9, "The Gullet"), offered from Occator on, every time.

Every contract has somebody who needs it, named on the map's card before the job's own line and at no two places alike (`src/campaign/reasons.ts`): Osk has run out of coffee and calls it an emergency; the bandits at Pluto open the settlers' letters and keep the money; the smuggled dose meters at Europa go past yellow, which the Ministry's never do. A wanted face's poster says what it has done: Gravel Mae sold the same mine four times.

Built: the courier runs, at 17 places (every place of the story with a start of its own but the Boneyard, whose racks block the way, and Miranda, whose way runs out of the arena), offered on the star map as "Courier Run" once the place's first job is done: six of the Ministry's coils in order from the place's start, the first 800 m ahead along the way it faces and the next 700 m on each, weaving up to 250 m to either side (seeded by the place), at the start's height, each lifted in steps of 50 m until clear of the place's ground and rock; flown as a time trial ("A courier run, Host. Six beacons in order, and the client pays for speed. The clock starts at the first."), its limit by the course's length at 140 m/s (26 to 27 s), its gold time the place's own (15 to 21 s, between what a middling bot and a sharp one fly there), ☉ 800 and 60 ratings the first time, its medal and its gold once each. Built too: the ambushes, at the same places and offered as their courier runs are, "Ambush": bandits of skill 0.2 (Rook, Jinx, Moth): two at Haumea, the Tug Yards, Enceladus, Iapetus, Triton and Granary, one at Rheasilvia, Occator, Phobos, Callisto, Europa, Io and Titan, where the Host's hull is still young, and at Pluto, Eris and the Lantern, where raiders shove a hull into a spin, two of 0.1 at the Ballroom; the map says how many ("Three bandits on a client’s lane.", "Two …", "A bandit …"), lying in wait 300 m round the courier course's first beacon, fighting every ship they see ("Bandits are waiting on our client’s route, Host. Shoot them down, and the client pays."); all of them down wins, ☉ 1,000 and 80 ratings the first time, its medal once. Built too: the mining runs, "Mining Run", at the six places where loose rock or ice drifts near the start (Rheasilvia, Occator, the Tug Yards, Haumea, Eris and Granary), offered as their courier runs are ("A mining run, Host. Set charges, break rock and fly the ore in before the buyer’s barge leaves. The clock starts with the first break."): rock broken sheds its glints of ore as in First Cut, and twelve of them flown through within 90 s of the first break win it; with every charge gone and no rock broken, so that no clock runs, the job hands over a crate more ("The barge left without our ore. Again, Host." starts it over), ☉ 900 and 60 ratings the first time, its medal once. Mercury and Venus offer the **Terminator Run** and the **Cloud Line**, and Earth's orbit, once reached, the existing Satellite Junkyard as a scrapping job for the Orbital Freedom Network ("Junk forever. Your shift starts now.").

Built too, under Rask's counter: the **bounties**, "Bounty", three wanted faces at each place of the courier runs (one at the Ballroom, whose guests count nobody, so no standing opens a second), each offered once the one before is done, the first with the place's courier run, the second once its people count the Host as Known, the third as Trusted ("Rask has sent us a bounty, Host. The one on the poster is out there, and armed. Shoot that ship down, and the bounty is ours."). The face and its escorts guard the courier course's third beacon 600 m round it, fighting every ship they see; the face shot down ends it. The first: the face of skill 0.45 and one escort of 0.4 (☉ 1,500, 100 ratings); the second: 0.5 and two of 0.35 (☉ 2,500, 150); the third: 0.55 with a bot's gear of the Games, the hook and the nanobots, and three of 0.4 (☉ 4,000, 250). Where the Host's hull is still young the faces fly weaker and with fewer friends: at Rheasilvia and Occator, flown with the mining cutter, the face alone, of 0.2, 0.3 and 0.3 at Rheasilvia and 0.2, 0.3 and 0.4 at Occator; at Phobos 0.1, 0.15 and 0.2 with one escort each, of 0.1, 0.1 and 0.15; at Callisto 0.3 with one escort of 0.2, then 0.35 and 0.4 alone; at Europa 0.35 alone, then 0.4 with one of 0.15, the third 0.45 alone; at Io 0.4, 0.4 and 0.45, each alone; at Titan the second and third 0.45 with one escort of 0.3 each in the haze; at Iapetus the second 0.45 with one of 0.3; the third at the Tug Yards and at Iapetus 0.45 with two of 0.3, and at the Lantern, in its empty space, 0.45 and two of 0.35. At Titan, in the haze, a face keeps one escort fewer: its gang cannot hold formation where it cannot see itself. The faces are named, three a place (at Rheasilvia Gravel Mae, Scrapjaw and Saint Abrasive; at Occator Twitch Okono, the Dowager and Lucky Pell; …), on the map as "Wanted: {name}, and friends.", a face alone as "Wanted: {name}." And the **smuggling runs**, "Smuggling Run", at the same places but the Ballroom, once their people count the Host as Known: cargo for the courier course's last beacon, the drop ("Cargo nobody wrote down, Host, for the people here. Two Ministry patrols on the lane. Burn now, then cut the drive and coast past them silent. Hot, they see us from far off. Hold us still at the drop."). Two of the Ministry's patrol cutters (Patrol Vigil and Patrol Census) circle 400 m round points 1.6 km beside the straight lane, at 55 % and 90 % of its way, once a minute, half a turn apart, their drives lit, so that the HUD marks them from the start of the lane wherever no rock hides them, and so that a ship on the lane passes them farther than 1 km (where a silent ship shows) and nearer than 2 km (where a hot one does), and the start lies out of their sight; a patrol within 2 km of the ship while it runs hot (its drive burning, or fired within 2 s), or within 1 km while it runs silent, sees it ("Scanned. The patrol saw us hot, Host. The cargo goes over the side, and we start again."), and the run starts again from the lane's start, at rest. Held within 300 m of the drop slower than 10 m/s for 3 s, the cargo is handed over, within 4 minutes ("The contact gave up on us. Again, Host."); ☉ 1,400 and 60 ratings. Every side job of the map (courier runs, ambushes, mining and smuggling runs, bounties) pays a fifth of its pay on every flight again (the client hires whoever is there), less the yard's cut while the debt is unpaid, besides its medals; the map offers each side job at its place.

Built for every fight of several against the Host (the ambushes, the bounties, the waves round a hull, the story's fights with raiders): only two of them press the Host with their full skill, the two nearest when a place falls free; the rest fight on held back, at half their skill and only now and then a single shot, and step up as the others go down. The last two are the hardest, so clearing them all feels earned. The raiders keep within 2.5 km of the place they raid.

### Something to collect

Built: beside the story, every place its jobs fly in (the 22 places of the campaign and the Rings, the Event Horizon and the Derelict) hides three **black boxes of the dead** and one **data chip**, the same on every visit, laid on the place's field from its seed: in the lee of a rack, a rock, a wreck or a structure, or low over the ground in a hollow or a crevasse (adrift in the open at Kiln, where nothing else is), at least 10 m clear of anything, never under the ground nor in a well's grip, at least 600 m apart and 750 m from wherever the clones start (the place's own start and every job's there: a pad, a race's grid, a lane; `src/campaign/hunt.ts`). A black box is a recorder case in worn hazard paint with an orange beacon blinking on it; a chip a small grimy casing with a strip of azure light. Within 1.5 km the HUD marks one faintly (a dashed diamond, "Black box", "Data chip", and the distance), and Nicole names it once a visit: "A black box, Host. Someone’s last words." or "A data chip, Host, close by. Someone lost their music out here." Flown within 60 m, in any job at that place or in a free flight there, it is taken.

A black box: Nicole says "I have it. Their last words, Host. I will put them up for you.", and the screen shows the pilot's name, what they were and their last words, never spoken (75 lines in four languages would grow the voice every Host downloads by about a tenth, for lines most Hosts read once). The dead are the system's nobodies: clone pilots of the Games, Rockborn miners, haulers, smugglers, Navy pilots, the Loose, Feeders, settlers who bought plots on the Ninth; at the Boneyard "Rask says the next print is free. He said that about the last one too.", at the Wall "They said the lights keep the bad people out. Nobody said which side they were on.", at Memorial "We fired on the big ship because we were told to. I want that on the record.", at the Ninth "Where are the warm seas? Where are the—" (all of them in `src/campaign/finds.ts`). A place's third black box brings the families' reward once, ☉ 300 less the yard's cut while the debt is unpaid, with Rask on the comm: "Rask here. Those black boxes of yours? I sold them on to the families. The families pay well. Sometimes. Your share's in the wallet."

A data chip holds a track of Radio 2584, its title made of the station's own words and chosen for the place (Dead Factory at the Boneyard, Solar Wall at the Wall, Orange Massacre at the Derelict, Gravity Collapse at the Ninth, Presidential Ballroom at the Ballroom). Nicole: "A data chip. Radio twenty five eighty four, an old pressing. I will put it on."; the screen names the track, and the campaign plays it next, from its start to its end, unless a scene has music of its own. The radio page lists the chips found as a set of their own, "Found on data chips", each tuned in with a click.

Once a place's first job is done, the star map offers a **free flight** there: no job, no clock, nothing to fail ("No job and no clock, Host. Fly where you like. Black boxes and data chips drift out here, and I will ping when we are close. The pause menu takes us back to the map."), left through the pause menu for the map, which shows per place what it still hides ("Black boxes 1/3 · chip found") and the count of all ("Black boxes 7/75 · data chips 3/25").

**The Host is a man, and he wants somebody.** His own body lies in a cellar on a tube, and whatever he tastes or touches comes over the link. So a no is never a triumph: he was shy, or proud, or did not know what to say, and he kicks himself for it (a thought, written in italics, never spoken), once more as the next clone is printed: “Freshly printed, and still the same idiot. I should have gone with her.” / “A brand-new body, and I turned down a warm bunk with the last one. Well done.” Every offer comes again on a visit to the galley (`Campaign.missed`): Hedda's for another bottle; Quill's by “Has the Commissioner called again?” *Every other day. I keep telling her you're in the shower.* “Put her through.” *Host! At last! Airlock two, ten minutes. Leave the forms at home.* and the morning after; or “Tell her I’m out.” *Again? She'll think you live in there.* At Kesh's bar, after “That sounds lonely.”, he thinks: That was a hint. A hint the size of Ceres. And I say it sounds lonely.

**What people need** (`src/campaign/talks.ts`, kept as `Campaign.needs`). Everyone the Host meets needs something, and it is never coins. The Host finds it out by asking and meets it if it wants to: never needed for the story. Each one met is a good memory, a photograph for his wall (see "The wall of photographs"), so he sees that he has done something, and how many are still to be had. Built: Quill's (to be asked which of her nine bodies was she, see "Office Hours"), Hedda's and Kesh's, and in a few words each, asked in Patience's galley, those of eight others (below).

**The cabin (built).** He woke up without a past, so he makes himself a new one, and he does it in a room of his own aboard Patience (`src/world/bunk.ts`, `src/campaign/cabin.ts`): the old paint locker, no window, a bad narrow bed, a desk with an old laptop and a lamp, a shelf, a door that shuts. Pim shows him in, once: "This one's yours. It used to be the paint locker, so don't light anything. I put up a shelf for the things from your jobs. The tags are for the black boxes you found. I stamped them myself." · "And that's the logbook. Every last thing your clones said. Some of them are funny. Most of them aren't." He thinks: "A room of my own. It smells of paint thinner. I love it." Its things are touched as in the bar, and the eye goes close to each; everything he has collected is kept there with its total. What he thinks on his bed goes by the photographs over it: none, "No name, and a mattress like a sack of bolts. But the door shuts, and I get to shut it."; from the first, "There’s something on the wall now. And I even remember how it was."; from six, "I still don’t know who I was. But I know everybody in these pictures."; all fifteen, "Fifteen pictures. Whoever I was, he never had a wall like that."

**The wall of photographs (built; the pictures themselves are to come).** Every good deed is an instant photograph with a name under it and a thought of his (`src/campaign/memories.ts`; numbers in the README, "Good memories"), taped to the wall over his bed; a missing one is a pencilled frame there.

**The others' needs (built).** On a visit to the galley, each from the job on that gives the Host a reason to ask. The other answer passes over it, and it can be asked again on the next visit. Each does the Host good too: company, and the good feeling.

- **Pim**, from Pilot Episode on: her name on something that lasts. "Pim, why do you tag everything?" *'Cause I'm not written down anywhere. No number, nothing. When the paint's gone, so am I.* "Then put your name where no paint comes off." *Weld it in the keel? That stays till the whole ship's scrap.* "Exactly there." *Mint. Don't look at me. It's the fumes.*
- **Hollow Jack**, after his death: his own name. "What was Hollow Jack’s real name?" Hedda: *Anselm. He told me once, drunk. Nobody had called him that in forty years.* "Pim, can you put it on his harpoon?" Pim: *Anselm. Right at the tip. Everybody we hook gets to read it.*
- **Ma Tally**, after hers: books that balance. "What did Ma Tally ever want?" Hedda: *Books that balance. Nineteen years she chased one missing coin. Talked about it like a lost child.* "Send her one of mine." (☉ 1.) One of her clones, still calling in: *One coin, received. Nineteen years. The books balance. Thank you, Host. I mean that.*

The others are raised over Hedda's set: "Can you put me through to somebody?" *Who is it this time?*

- **Rask**, once his debt is sold and bought (Debt Day): somebody who calls and wants nothing. *What are you selling?* "Nothing. How are you, you old crook?" *Nobody just calls. Hm. The knee's bad. Thanks for asking.*
- **Crisp**, from Swing Shift on: the truth about his cola. *The truth? Nobody ever wants to tell me! Wait, let me close the door!* "It tastes like a wet battery." *Yes! Thank you! I said so at the launch! They made me Director of Excitement!*
- **Spare**, from The Sweep until the Navy takes him: something only his. *Nothing. Your jokes, your taste in wine. Even my scars are yours.* "There must be something that’s only yours." *I whistle. I went through everything I have of you. You never whistled.* "That one is yours." *Mine, then. Don't you dare learn it.*
- **Admiral Vey**, from The Memorial on: somebody who stays on the line. *My first ship? The Constance. She leaked. I was nineteen, and I knew every leak by name.* "I’ve got time. Go on." *You are still there? How kind. They usually go and fetch a nurse. I was happy on her. There. Now somebody else knows it, and I may forget it.*
- **Perihelion**, after his first death: somebody who does not cheer. *If you're calling to cheer, scrap, get in line.* "No. How are you?" *Nobody asks that. Eleven years I was afraid of it. It took a second.* "It never gets better. You get up anyway." *Get up anyway. Hm. Tell nobody I said thank you.*

**Hedda's evening (built).** On a visit to the galley the Host can talk with Hedda, Pim at the counter.

- "When were you last off duty, Captain?" *Off duty? Captains aren't off duty. They're asleep, or they're dead.* "And if somebody else took the watch?" Before Swing Shift: *Who, you? You've only just come aboard.* After it: *Somebody else. Hm. All right. One evening. Bring a good bottle, and drop the Captain.* / 'Who do you talk to up there all night?' *The ship. She creaks in all the right places.*
- "What is that creaking?" *Frame forty. If it stops, run.*
- "About that evening off …" with no bottle: *I said a good bottle. I see two empty hands.* With one: "I brought the bottle. Who has the watch?" *Pim. Bunk. Now. And somebody take my watch.* Nicole: 'I have the watch, Hedda. Off you go.'

*The galley, empty but for her. A bottle and two glasses on the corner of the table.* **HEDDA**: *Cheers. To whoever's got the watch.*

- "To the captain, off duty." *No such thing. But I could get used to it.* / "Who were you before Patience?" *Louder. I danced, believe it or not. My knees were better then.* / "You’re listening to the bolts again." *Third one from the left. Damn. You're right.* Then she makes the move herself: *Stay tonight, will you? The bunk's narrow, but it's warm.*
- "I’d like that." *Then shut the hatch. There's a draft.* The picture goes black: the next morning. *Morning. Coffee's in the red can. And it's Captain again.* Nicole: 'A quiet watch, Host. Something creaked half the night. I logged it as frame forty.'
- 'Let’s just sit here a while.' *Fine by me. Pour me another, then.* / "I’d better go, Hedda." *Go on, then. Good bottle, by the way.* The Host, to himself: She asks me to stay. And I go to bed. Alone. Unbelievable.

She has had her evening whichever it was; a Host who went to bed alone may bring another bottle. On later visits: "Slept well, Captain?" *Ask me that on the bridge, and you walk to Saturn.*

**The night before the Ladder (built).** From then on she is the captain, but for one night, chapters on: Patience at Pluto's last dock, Last Light flown, Haumea still ahead. Only a Host who had her evening finds her so, and only once. Nicole says nothing, and no picture goes black.

- "You’re still up, Hedda." *Tomorrow we climb to the ice depots. Thirty years I've hauled ore. Never that far out.*
- "Are you afraid?" *Of dying? I know how that goes. Of getting there one short. Hold still.* / "We’ll make it." *Save that for the cameras. Hold still.* Then: *That's my hand. It stays there a minute.*
- "Leave it there." *A minute, I said. Hm. All right. Two.* / "Your hand’s cold." *Been cold since Ceres. Go to sleep. If anybody asks, I was checking your suit.*

**Kesh's cave (built).** Her husband dug the Gullet and wanted it bigger. Once she has told the Host so, it can ask:

- "How much bigger a cave?" *Big enough to dance in. He drilled six holes in the cliff next door. He'd loaded one when his pump gave out.* / "Then let’s finish it." *With real charges? Next to my bottles? Fine. Five holes want gel. I'll move the good stuff.* / "Do you dance?" *Under this ceiling? I have the scars to prove I tried.*

"Kesh’s Cave" then stands among Occator's side jobs, for no coins. Kesh: *Easy on that cliff, Host. Half the gallery's still asleep.* Nicole: "Six old boreholes, Host. Hold still at each lamp while I press the gel in." At the sixth: "This one is loaded already. His gel, his wiring. It only wants joining up." Then "All six are live. Away from the wall, Host.", and they go off one after the other, his last. "Six out of six. The last one was his." Kesh: *The whole wall. And not one bottle broken. Get down here, Host. First one's on me.*

In the Gullet the wall opposite the counter stands open into the cave. "Shall we dance?" *Put the glass down. And don't count out loud.* The picture goes black, and after: *You stepped on my feet. Twice. He'd have done the same.* Nicole: "At this gravity you spent most of it in the air, Host. Nobody counted but me."

**The Host's cabin** keeps the souvenirs of the jobs ("Your cabin" on the star map, from Rheasilvia on; see "The cabin"). On two boards a memento of each of ten jobs once it is done: a Saw Brothers' saw blade (Saw Brothers), the cracked lens of a Wall searchlight (Wall Run), Lanes Watch's ON AIR light (Pilot Episode), a cluster of Io's sulfur crystals (Flux Tube Race), the tip of Hollow Jack's harpoon (Hollow Jack), a Colateral Cola bottle (Sponsor Night), Ma Tally's ledger (Last of the Tallymen), a shard of the President's battleship, polished and gilded (Trial IV), a settler's brochure of "The President's Planet" (Granary) and Perihelion's cracked visor (First Death). Beside them, under a hand-painted NOT FORGOTTEN, a rail of stamped tags, one for every black box found.

### The clone's kit and its last body (built)

A clone is printed into a thin pressure suit and printed slippers. What more it wears the Host buys on the star map (`src/campaign/kit.ts`): boots and gloves over Rask's counter from Lamplighter on (120 ☉ and 80 ☉; the boots ordinary, a little chunky, with an iron sole; the gloves steady a back-room clone's trembling hands to half), a proper pressure suit from Pim once Patience's crew is met (600 ☉, its gel lining takes a tenth off every push the clone feels; Pim: "Proper suit, gel in the lining. Don't die in it, it was expensive. If you do, fetch it back."), and a bottle of good spirits from Kesh once the Host has been to the Gullet (400 ☉; Kesh: "Good stuff. Gift-wrapped, even. Cardboard, so it won't last the night down here. Rats."). Alcohol is banned in space by the Ministry and drunk anyway, so a bottle is worth more than it costs: slipped to whoever takes the garnish it knocks 600 ☉ off the debt (Rask: "Oh. You shouldn't have. I'll knock it off your debt. Don't tell the Ministry."), shared with Patience's crew it earns the Rockborn's standing. Kit dies with the clone.

But the body stays where it died, drifting, and the HUD marks it ("Your last clone"). As the next clone's link comes up: "Our last body is still out there, Host. It is wearing your things. Fly over and match its drift." Flown alongside it, the velocities matched, it is stripped of whatever survived the death: a beam, a warhead, rock or a ram holes it and bloodies the suit, the boots mostly survive; heat, air, g or a well leave it whole; a self-destruct or a nova leaves nothing. "You are wearing your own shoes again, Host." Rask: "Waste not." The Host never wants the body or the biomass, only the kit; the stripped body is left for the drone.

### The reclamation drone (built)

Nothing lies about in the system for long: BodyPress' reclamation drones fetch every body and tow it to the nearest printer to be rendered back into biomass. That is why the system is clean of bodies; the Derelict's dead are the exception, the world ship lying outside every reclamation route, a crime scene nobody services. A while after a clone dies (Nicole: "BodyPress's drone is on its way, Host. If you want your things back, hurry.") a small, very quick drone comes from the place's printer (`src/view/reclaim.ts`: a sleek lens of white lacquer, polished as the rich keep their machines, BodyPress's azure neon bent round its rim, thrusters puffing, slim grab arms), latches on ("BodyPress: Biomass secured. Thank you for dying with BodyPress!") and tows the body away until it is out of sight, with whatever it still wears ("The drone took it all. Biomass does not need boots, Host."), all but a bottle: BodyPress has no use for spirits, so it cuts the bottle loose and leaves it adrift where the body was ("It took the body and left the bottle. Biomass only. Go and get it, Host."), marked until the Host fetches it or it bursts on rock ("The bottle hit the rock. A moment of silence, Host."). Usually the Host wins the race; sometimes the drone is late; twice it is scripted to win, darting in from out of sight in front of the Host's nose ("There it goes. Our body, and everything on it." Rask: "Ha! BodyPress's quicker than you. Biomass waits for nobody."): the first body left in its boots, which is how Spare comes to wear them at Enceladus, and the first once the Host has stripped three. The drone is taboo: a beam at it or a ram costs 1,500 ☉ on the debt (Rask: "You touched a BodyPress drone? Do you know who prints your clones? The whole fine goes on your debt!"), and it cannot be destroyed. The numbers are the README's ("Biomass, bodies and rats").

### Dying cheap (built)

Played for black humour, never overdone (`src/campaign/prints.ts`): BodyPress's **loyalty card** (a stamp per print, every tenth free with a jingle, Nicole: "Tenth stamp, Host. This body was on BodyPress."; the hundredth brings a gift basket, "Printed fruit. And something under it they will not admit to."). **Back-room misprints**, one time in three, for one life: left-handed ("Do not let it hold the stick wrong."), hiccups jolting the link, a squint ("Aim a little kinder."), a sixth finger ("Count them later, Host. Fly now."); bots never. The clone's **last words**, from how it died ("It was only a small rock.", "Is that the brake?", "I can explain.", "Which button was the—"), shown as it dies, kept in the logbook Pim shows in the galley ("And that's the logbook. Every last thing your clones said. Some of them are funny. Most of them aren't."), and now and then played back by Nicole ("Its last words, Host. I keep them for the logbook."). The **death album**, a card for each way of dying, a full row paying 500 ☉ and 50 ratings, listed on the star map. **The neighbours in the cellar**: Rask's other debtors' couches, now and then one empty ("A couch came free downstairs. Paid up. Or didn't."). The star map sums both up; in the galley they hang on cords under the shelf's lower board, the logbook with LAST WORDS taped on its cover, the album open on its pages, a card with a skull stuck in for each way of dying collected, a star at a full row.

**Stunt Double** (a side trip once Colateral Cola has signed the Host, at the tug yards): Crisp: "Host! I need a crash! Into our billboard, full speed, nose first! You come back anyway, don't you? Perfect! Action!" Nicole: "Crisp wants a crash, Host. Into his sign, fast. It will hurt. I am sorry." Into Colateral Cola's new billboard, a neon sign between two satellites' solar wings, at 100 m/s or faster; the print is booked anyway and Crisp's lawyers bill the repair. Crisp: "Cut! Gorgeous! Sales are going to explode. Like you did!" Nicole: "That will sell cans. It will also go on the debt."

### Rats and Pest Control (built)

Rats came everywhere in ships' holds; they eat everything dead, paper and cardboard and each other, and the drones hurry because of them (Rask: "Die tidier. The rats get to the biomass before my drones do."). The spacers' proverb, "floating rats, turn back", is said where the PAAA 01's bridge tower is full of them (Memorial). **Pest Control**, Kesh's side job for the Rockborn at Occator: Kesh: "Rats in the old gallery under the terrace. Vent it. Gently, the valves are older than me, and they stick." Nicole: "Shoot the valve locks, Host, and keep them open. Air goes out of a hole that small slowly. Minutes, not seconds." Rask, on the comm: "I’ve got old binders in there. Rats eat paper. Save the binders." The warren is an old gallery module on the terrace; each of its three valves is shot open at its lock, sticks shut again now and then ("A valve stuck shut again. Open it."), and the HUD shows the sector's pressure falling as real air would (README, "Venting a sector"): no explosive suck, no bodies blown out; a draft near the valves only; the rats stay where they lie and die of the thin air a minute after it falls under where they faint. Nicole: "The air is gone. All the rats are dead, Host." Kesh: "All the rats dead? Good. Next round is on you, though."

### A Perfect Match (built)

After Hello, Host the map lists an errand at Venus. It is met once, there is nothing to win or fail in it, and it costs what the evening costs.

Long after midnight the Host sits alone in Patience's galley with a dating app. Nicole reads it out: *A dating app, Host. A Perfect Match. It is free. It says so three times.* / *Two boxes to tick. See the photo: two hundred coins. Show women only: a hundred and fifty.* The Host clicks them away: "Goes without saying. Next." *You did read the second box?* "Yes, yes. Next." *A hundred percent, Host. I have never seen a hundred percent. He laughs at the same jokes. They. The app says they.* Whoever pays for both boxes (350 ☉) finds nobody (*No match within four hundred million kilometers. The coins are gone.*) and may still go on for free.

Dinner is at The Bottleneck, in the neck of the bottle-shaped hotel at Highball, far too fine for either of them: white damask, candles, a violin of light that plays itself over a loudspeaker, a card on which bread costs 640 ☉. At the small table by the glass sits Spare, in his helmet. *Oh, no.* / "You didn't pay for the photo either." / *Two hundred coins!* / "Exactly." / *Sit down. The bread is already on the bill.* / *And put your bottle next to mine. Opening them costs extra.* They read the card from the bottom: *Not the cheapest red. We're not animals. The second cheapest.* / *And three bites each. After that, we are broke.*

"You can't eat with that on." / *Fine. But don't stare.* The Host looks out of the window, and when he looks back Spare's helmet lies on the table. It is the first time the Host sees the face all his clones have: bearded, in his thirties, tired. "You look like shit." / *I look like you.* / *I haven't had dinner with anyone since Io.* / *The bottle's empty.* / "Should we … try it? The two of us?" / *We could.* / *Nah.* / "Nah." The bill is split to the coin, 500 ☉ each; who has less pays what he has, and Spare lends him the rest: *I know where you live.*

Back in the galley Nicole says: *I would have tried it. You will not get that chance again.* / "Yeah. I know." / *But?* / "It's like doing it by yourself. It doesn't count." / *I gave him five stars. He gave you four.*

The Host may also walk out at the table (*Sure. I would have left, too.*); then the app wants to know how his date was. Who stayed has `keptDate` among his choices.

### Two for One (built)

After Hello, Host the map lists an errand at Occator: *Kesh called. You have not paid your tab for a week. You have not been there for a week, Host.* It is met once.

On the stool beside the clone sits another one with the same face and no helmet: a clone the Host took for dead. Its link broke, the next one was printed, and it went to the only place it knew. A week linked was enough to take on the Host's worst habits. Nobody comes for it: it was written off as dead, and the drones take only bodies.

*There's two of you now, Host. One of you hasn't paid for a week.* / *Host! Finally. Sit down. I'm buying.* / *You're buying, Host. He signs with your name.* "I thought you were dead." / *I was thirsty.* "Have you done anything here but get plastered?" / *I cleaned the whole bar for you.* / *He moved one bottle. Then he drank it.* The tab is 1,140 ☉. They throw rock, paper, scissors for it, and whatever the Host shows, the other shows too, three times. *I can do this all night. The one with the coins pays.* The Host pays, or gives what he has.

"You're coming with me." / *And do what? Work?* / "What do I call you?" / *The same as you. I just slept better.* He stays at Kesh's: *He can do the glasses. He has broken four.* "Don't drink so much." / *I was thinking the same.* / *Take care of yourself, Host. I mean it. It's my face, too.* On the way out Nicole says: *He laughs like you. I will not tell you which of you I like better.*

### Table for Twelve (built)

After Groove Shoot the map lists an errand on Phobos: *A job on Phobos, Host. Be at the old dock at eight, and wear something clean. That is all it says. It pays three thousand.* It is met once, and nothing in it is a joke.

In the old dock office a long table is laid for twelve: white paper, a plate, a cup and a paper hat at every place, a cake out of a tin with one candle, a string of colored bulbs with two dead ones. Abel, the dock's clerk for forty-one years, is eighty-one today and wears the red hat. The Host is the only guest. He hires one every year; on the wall hang the photographs, fourteen of them, each time the same table and somebody else beside him, his hair greyer from one to the next.

*You're on time. I'm Abel. Thank you for coming.* / *Please, sit at the top. The guest always sits at the top.* "Who else is coming?" / *Nobody. There are twelve chairs, so I lay for twelve.* "What did you do here?" / *I was the clerk. Forty-one years. Every ship that landed, I wrote down who was in it. I still know most of them.*

He gives his speech to the empty chairs: *Dear friends. I'm glad you could all come.* / *Somebody at the dock asked me once who would notice if I stayed in bed one morning. I said I would think about it. I am still thinking.* / *So. Thank you for being here. Please start, before it gets cold.* "I would notice." / *That's kind. You don't have to say that. You're paid already.*

His present is the tag of berth twelve, off its hook: *Nobody has landed there for years. If you ever need a place, it's yours.* And then: *May I ask what you would cost next year?* "The same as today." / *Good. Then I'll start putting it aside.* "Nothing." / *Nothing. I'll write that down. Then there's money for a proper cake.* "I can't promise I'll be here." / *No. Nobody can. I'll lay a place for you anyway.*

Whoever leaves at once is paid the same: *Of course. The money's in your account already. It was good of you to come.*

### Automatic Renewal (built)

After The Sweep the map lists an errand at Miranda: *BodyPress has a job for you, Host. A customer over Miranda has not answered their survey for three years. They want to know if he is satisfied.* It is met once, pays 1,500 ☉ whatever the Host decides, and nothing in it is a joke at the clone's expense.

The print point is a small white station with the company's neon on it: one printer, one berth, one chair, one window. The customer died three years ago; his account still pays, so the contract renews itself. Every morning at six a clone is printed, washes, puts on the suit from a shelf of the same suits, sits down at the window and waits for the link. Every evening at eighteen hundred the company collects him, and nobody says what happens then. He has never been linked, so he cannot fly and knows nothing (see "A clone is awake and almost empty"). Each one takes himself for the first. Beside the chair there are 1,107 marks on the wall, one a morning.

*Good morning. Did he call?* "Who?" / *My Host. He calls, and then I fly. I think that is how it goes.* "How long have you been waiting?" / *Since this morning. I washed, I put on the suit, I sat down. I think that's right.* "What are the marks on the wall?" / *Somebody counted something. I'll make one too, before I go. I don't know what we're counting.*

The Host calls the company, whose friendly voice comes out of the wall. *Your account is in good standing. How can we help?* / *What a pity. May we ask why you are leaving us?* "He died. Three years ago." / *We are sorry to hear that. Would he like to pause his contract instead?* "Cancel it." / *Cancelled. The printer will not run tomorrow. Today's clone will be collected at eighteen hundred, as always.* "And what happens to him?" / *Is there anything else we can do for you today?* The clone has heard all of it: *Was that him?*

The Host may go now (*All right. If you see him, tell him I'm ready.*) or show him how his ship flies. *I can't fly. He does that, when he calls.* "You only have to sit." / *I can sit.* His ship hangs on the line beside the Host's, once round the station, slowly. *It moves.* / *What is the big one?* / Nicole: *That is Uranus.* / *Is it always there?* / *Always.* / *Nobody told me it's this big out here.*

It is almost evening, and he has a question: *There's something I wanted to ask. What do people do all day?* "Whatever they like." / *I don't know yet what I like. The big one, I think.* "I don't know either." / *Oh. Then it's not just me.* "Wait, mostly." / *I'm good at that.* Nicole: *It is a quarter to six, Host. They come at six.*

"I have to go now." / *That was a good day. I don't have another one to compare it to. But I think it was.* He is making his mark on the wall before the door has closed. Or: "I know people who would take you in." / *Will he find me there, if he calls?* "He won't call any more." / *No. I thought so. Around noon.* "I'll leave him a note." / *Then I'll take a second suit. There are a lot of them.* He leaves the wall as it is: he has not finished yet, he says. The company writes him off, so nobody looks for him, and Spare tells the rest: *He sat down here and asked who he should wait for. We told him: dinner.* One is saved; the thousand before him are not.

Nicole answers the survey: *BodyPress wants to know whether the customer is satisfied. I have put: no complaints.*

### What the Host needs (built)

The Host is a man with four needs, and the player looks after him. They stand on the star map as a pyramid: food and drink, thrill and company, tenderness, and a good feeling at the top that nobody asks for (numbers in the README, "The Host needs something too"). What neglect costs comes from himself, in his own words, written and never spoken.

- He begins to think of it: "I could eat something." "It’s been a bit quiet lately." "I could do with somebody to talk to." "A hand on my shoulder would be nice."
- It is empty: "If I see protein paste once more, something is going to happen." "When did I last feel my own pulse?" "I’ve started saying good night to the coffee machine." "Nobody has touched me in weeks. The seat belt doesn’t count."
- He helps himself: "I only wanted one. It was fourteen. Andromeda Burgers. With everything." "There was a race last night. I was in front. Then there was a wall." "I spent three hours on the BodyPress hotline. Debbie understands me. Debbie costs extra." "I wrote Kesh a poem at three in the morning. By express. She has pinned it up behind the bar." From chapter 11 on the poem goes to the Commissioner, and it has a file number now.
- All four empty: "That’s it. I’m not flying anywhere until somebody is nice to me."
- After a good deed: "Today was a good day."

Only real people meet a need, never the robots of Warm Hands, and they do it again and again:

- **Hedda's galley.** "What’s for dinner?" *Paste. Grey or beige. The beige is the grey with salt.* Then "Smells good." *Liar. Have seconds.*, "Is that food, or did something die in there?" *Noted. You get last week's paste today. Mind the skin.* (it moved, and he ate it anyway), or nothing: *Good. Eat.* After her evening off: "Is there room on the bench?" *Sit. And don't talk. Look at that.*
- **Kesh.** "Can I just sit here for a while?" *Give me your hand. You're freezing. Don't they heat those ships?* "25 ☉ for food? With or without food poisoning?" *Algae. Fried. They're better if you don't look.* Once they have danced: "Another dance?" *One more, then. You lead. No. I'll lead.* … *Better. Only the one foot this time.*
- **Commissioner Quill**, called from the galley from chapter 11 on, whatever he answered her there; she always likes him. "Can you put me through to the Commissioner?" Hedda: *Ten minutes. And not over my loudspeakers.* Then one of four: *Host! No, no, you are not disturbing me. I was only stamping people.* / *Do you know, I've had your file open all week? It's against regulations. Ha!* / *Tell me something that isn't on a form, Host. How was your day?* / *And your computer, is she well? I only ask. Does she ever mention me?* Nicole: *I can hear you, Commissioner.* If she has a poem of his: *"Your eyes are like two landing lights." I read it out to the whole department, Host. Twice.* He: "I was thinking of you." *Oh! I'll have to file that. Somewhere nobody looks.* *Good night, Host. I'll leave the line open. By mistake.*
- **Yelka.** Her soup fills him, and so does her company.

### Warm Hands (built)

After Swing Shift, once the Host's tenderness has run empty for the first time, the map lists an errand at the tug yards over Ganymede, marked as new beside Kesh. Kesh calls: *Host, you look lonely. There's a bar at the tug yards on Ganymede. Don't tell them I sent you.* It is met once, and nobody wins there.

The bar is a low steel module lined with buttoned vinyl, a third of it torn off the walls: a sticky floor, a short counter, a miner on a stool, one asleep over his table, a mirror ball that has lost a fifth of its mirrors and wobbles on a bent hook. Over it the neon sign WARM HANDS with its W dead, so it reads ARM HANDS and gives the metal arms away before the door does; under it REAL GIRLS, the one tube in the place that shines without a flaw. The names on the sign stay English in every language.

The two hostesses, Velvet in a gown of red sequins and Satin in a black dinner jacket, are robots at the second look: bare metal arms, eyes with a lit ring in them, a charging cable from the small of the back to a socket in the wall. Nobody is undressed, nobody dances, and the act is never shown nor told (a black picture).

*Good evening, handsome. I'm Velvet, that's Satin. Come in, you're letting the cold in.* "Warm Hands. Sounds good to me." / *We have the only heating at the yards. Stay a while.* "You have a lovely smile." / *Thank you. It came with the update.* "The sign says real girls." / *Real is the brand.* The hour costs 400 ☉. "Is that a cable in your back?" / *I'm at nine percent. It'll do for you.*

Yes: the picture goes black, and then: *Thank you for your visit. Please rate your stay.* "That was crap." / *Thank you. Your opinion matters to us.* Or: "Five stars. Where are my boots?" / *Everybody gives five. Nobody comes back.* Outside: "Warm hands. Real girls. Two lies on one sign, and I pay for it." He thinks: never again. No: "400 ☉? For a toaster?" / *She can hear you. The toaster can't.* / *Thank you for the consultation. That will be forty.* He keeps the rest and sits alone in his cockpit again.

Either way Hedda is still up when he comes home. *You smell of chain oil.* "I fixed something." / *You? You don't know which end of a wrench to hold.* / *Sit down. There's coffee. That's real, at least.* / *Wash your hands first.* The coffee is the warmest thing that night.

### Good Night, Ma (built)

After The Ridge the map lists an errand at Occator: "An old woman in the old gallery asks for a small favor. She pays with a jar of coins." It is met once. Nothing in it is a joke, and nothing in it is fought.

Yelka is old, small and stooped. She lives in one warm room dug into the crater's wall, a stove with soup on it, a table for two, a jacket hung by the stove. *Come in, come in. Mind your head. Kesh said you'd come.* / *It's only a battery. It wants changing, and I can't get out there any more.* The ship is her son's: *My boy's ship. Toma's. He's a long way out, and his radio's got so quiet I can hardly hear him.* The jar: *I've been putting it by. It's all small coins, I'm sorry. Is it enough?* Before the Host goes, it is time for her call. *Toma? It's your mother. Will you be home tonight?* And he answers, as he has every evening for eleven years: *Running late, Ma. Don't wait up. Good night.* / *Good night, my boy.*

The Wren drifts in the Belt, a prospector's ship of 28 m, painted by hand, her name and a small bird on her side, whole but for a hole no bigger than a nut. The Host comes alongside gently (within 60 m of the hatch, slower than 4 m/s, for 4 s) and the clone goes over. Everything in the cabin lies under frost, his bunk made, his mug in its ring. He lies back in his seat, turned to the answering machine, a low desk unit whose cracked display counts 4018 messages, one for every evening of eleven years; only his suit is ever seen, torn open over the heart, its visor broken open from one point, dark behind the hole. One small lamp is lit. Nicole: "There is somebody in the seat. He has been there for a long time." / "The machine answers. One greeting, and some four thousand messages behind it. All from her. Nobody ever played them." / "One stone, no bigger than a nut. It went through the hull and through his suit. He cannot have felt much." The Host can have her last message played: *It's cold tonight, Toma. I've hung your jacket by the stove, so it's warm when you come.*

"We can change the battery, and she keeps her good night. Or we bring him home, and she says it herself." Neither is wrong, and the choice stands (`Campaign.choices`: `broughtToma`).

With the battery changed she says: *I heard him tonight. So clear. As if he stood at the door.* / *You saw him, then.* / *I know he's dead. I've known since the second winter. But he says good night.* With him brought home: *Is that him? You brought him home.* / *I knew. A mother knows. But every evening he said good night, so I let him.* / *Tonight I'll say it to him myself. And he can sleep.*

Either way she sits the Host down: *Now sit down. You're thin. It's soup. It was his favorite.* The Host: "I had forgotten that food can taste of something." She fills the bowl again without asking and pushes the jar over: *And there's your money. I counted it twice.* It can be left on her table (`leftJar`) or taken, 46 ☉, no cut. *Then come and see me, when you're passing. I always make too much.*

From then on "Soup at Yelka's" stands on the map beside the Gullet, free, as often as the Host likes: *Take that chair. Go on. It's no good to anyone empty.* / *He ate like that. As if somebody would take it away.* The Host leaves with "Good night, Ma.", and she answers *Good night, my boy.*

Whenever the Host is at Occator afterwards, one small light more stands in the crater's wall over the terrace: hers. With the battery changed, a free flight there hears her on the open band after a minute: *Toma? It's your mother. Will you be home tonight?*, his one sentence, and *Good night, my boy.*

### The echoes

Thirteen fragments of Nicole's past, one hidden in each of thirteen places, found by flying to a point and holding still. Each plays in the voice she has at that moment. Found in order they tell her story; missed ones can be found later.

1. Vesta: "Scout Two, navigator's practice log. Can you hear me, little ship? Good. We will be talking a lot."
2. Ceres: "They painted the emblem on the hull today. Five stars. Somebody cried. I think it was me."
3. Callisto: "Departure minus thirty days. The children keep asking whether the stars are warm."
4. Europa: "This is Nicole Aster, navigator of the PAAA 01. If anyone finds this voice, it is a copy. The real one has gone somewhere better."
5. Io (built, in Blackout: through the flux tube's static four seconds before the link cuts, which takes the rest of it from the Host; the lost clone, Spare, heard it whole and quotes it at Enceladus): "Our route dives past the dark mass, burns at the bottom of its well, and leaves. Nobody has ever gone so fast."
6. Ganymede (built, Ganymede Echo, after Swing Shift): "The new government sends its compliments. And a fleet."
7. Titan: "Scout Two, you are faster than me. If I ever tell you to run, run."
8. Iapetus: "They are firing on the habitat ring. They are firing on the habitat ring."
9. The Derelict: "Scout Two is taken. I am alone in Scout One. Course: the dark mass. Cold sleep at arrival."
10. Pluto: "If you are hearing this, you have my voice, and I have no idea what they made of it. I am sorry."
11. Granary: "Orbit set. Pod sealed. Wake me when the stars are allowed."
12. Mercury and Venus: two short ones about the ship's crew, for the completionist. Mercury (built): "Teodor says I fly like a librarian. Careful, and always back on time. He says it like it is a bad thing." Venus (built): "Biodome four has tomatoes today. Ines cried over them. Real tomatoes, under a real roof, going somewhere real."

---

## 4. Progression

### The economy

- **Coins (☉).** The campaign pays in Solar Coins, a cryptocurrency of the future that the solar system has agreed on as its means of payment. The game keeps two wallets apart: the campaign's, which fills and empties and carries the debt, and the tournament hangar's for the online Games. Nothing crosses from one to the other, so no Host enters the tournament in debt, and the tournament's cap, prices and checks stay as they are.
- **The cut.** Until chapter 4 every payout loses 40 % to the holder of the debt (Rask, and after he sells it in chapter 3 the Tallymen), and the cut pays the debt off; what the yard fits on credit goes on it. The debt's balance shows on the star map. **Why Rask sells it:** the Host has just been given a laser, and a debt owed to one man is gone once that man is shot. The Tallymen are a firm: whoever shoots one of them owes the next. Rask loses nothing by it, for he keeps what the Host cannot do without: the body on the couch in his cellar and the link it flies by, so every coin the Host earns is still earned by Rask's leave. At Phobos an anonymous benefactor buys it (the Ministry, through Quill, as twist 6 reveals): the debt does not vanish, it changes hands. From then on no cut is taken and the holder asks for no payments, only that the Host keeps rising; the map shows the debt as held, and admission to the Games is the price at which the holder lets the Host go free. (built) There are no instalments and no clock: the cut is the only repayment besides what the Host pays down of its own free will, and the debt may grow early on (the cutter, a print, a crate of charges), so after chapter 1 the Host owes more than it signed for. Rask explains the cut once, at the first job that pays (Lamplighter's payday): "Forty percent of every job is mine until you've paid. Your body stays in my cellar till then." While Rask or the Tallymen hold the debt the star map offers to pay it down from the wallet (500 ☉, 1,000 ☉, or all of it, as far as the wallet and the debt reach), a rating for every 50 ☉ paid: the feeds like a Host who pays. Admission settles it: The Deal (18.6) sets the debt to zero.
- **Money always in sight (built).** While a job of the campaign is flown (from Lamplighter on, once Rask has named the debt) the HUD's top line shows the wallet and the debt ("☉ 990 · Debt 25,540 ☉", "· held" once it is held), and the star map shows them with the debt's bar against the 25,000 signed for (against the debt itself while it has grown past that) and who holds it ("Held by: Rask", "Ma Tally", "anonymous"). Every change counts on screen over 1.2 s: the debt growing (a print, a fine, a crate) ticks up in red with a jolt, the sum it grew by beside it and a low two-tone from the flight computer; the debt shrinking (the cut, a pay-down) counts down tick by tick.
- **Payday (built).** Every job that pays or rates (and a job flown again that pays a fee or a bonus) ends on a card over the finished job: "Paid 150 ☉ · Rask keeps 60 ☉ · Debt 24,940 ☉" ("Ma Tally keeps" once the Tallymen hold it; "nobody takes a cut" once it is held), the wallet counting up, the debt's bar shrinking (grey and frozen once held, "Held by: anonymous"), the rank's bar to the next rank, three stars for the medal, the gold time and the master's run (an open star the next goal; only on jobs that have them), a rank reached, a people's standing, a goal of the way out met, and "Next: …" with Continue (Enter) and the star map. It counts for 3 s after a breath and goes on by itself after 6 s. At admission the debt's bar burns to zero: "Admission settles the debt: 23,950 ☉ burnt."
- **The holder grumbles (built).** A clone lost in a job (not in the prologue or the Pit) costs its print, shown as it is added, and now and then whoever holds the debt says something about it on the comm, under the print's price: at most once every 90 s, silent four times in ten anyway, never one of the pool's last few lines again. Rask, twelve lines in his voice ("Can you stop dying so often? Do you know what the biomass costs me? I have to render all that down." · "Another one? My printer's getting tired of your face." · "That was a perfectly good body. Forty coins of protein, all over the rock." · "The vat's running low. Die a bit less, or I start using the cheap stuff." · "On your tab. Everything goes on your tab." · "Couch fourteen twitched again. That's you. Dying." · "Do you know how long it takes to scrub a cockpit? Neither do I. Pim does it." · "Lovely. Another print. At this rate you'll owe me your grandchildren." · "You go through clones like other people go through socks." · "Die slower. I can't render them as fast as you break them." · "Again? My accountant is weeping."); Ma Tally, reading out a statement ("Collateral damaged, Host. One clone reprinted on account. Noted." · "The Tallymen thank you for your continued indebtedness, Host." · "Your collateral keeps breaking, Host. We do charge for breakage." · "Reprint recorded. Interest accrues on your remains as well."); and once the debt is held, the holder's office sends notes, cold and short, which Nicole reads out (the clerk is Quill's, which nobody knows yet): "A note from the holder’s office, Host. One clone reprinted. The holder has noted the expense." · "The holder’s office again, Host. Clone lost, clone replaced, no comment. I do not like that they never comment." · "Another note from the holder, Host. One line: keep climbing." · "The holder’s office writes: losses within expectations. Whose expectations, Host?"
- **Ratings.** Paid by missions and by style. The broadcast job (*Lanes Watch*'s Pilot Episode) pays double for moments, as a double kill or a knockout. Ratings are never spent.
- **Prints (built).** Every clone the campaign loses is printed again, and the print is paid: 40 ☉ at BodyPress's counter, from the wallet, what it lacks on the debt while the debt is unpaid and not held (up to its cap of ☉ 100,000; once it is held or paid off, BodyPress prints the rest on the house). The Pit's one clone a night is never printed again: its death ends the night, and costs no print. The star map offers BodyPress's back room instead, 10 ☉ a clone, whose clones boot ragged: their link glitching for 3 s and their hands trembling for 8 s (the stick off by up to a quarter of a full deflection). The map's note says which; the screen says what each print cost. No repair bills: the price of dying stays small, so failing is cheap and trying again quick, but a Host who dies a lot feels it in the wallet.

### Rating ranks

What the ranks open is not built: a rank is shown, and Contender's ratings count as a goal of the way out.

| Rank | Ratings | What it opens |
|---|---|---|
| Unrated | 0 | The Boneyard's jobs |
| Background | 50 | Vesta's claims ("seen in a crowd shot") |
| Local Feed | 250 | Ceres, escort contracts |
| Regional Feed | 1,200 | *Lanes Watch*, bounties, the Jupiter system |
| Sponsored | 3,500 | A sponsor, the Titan Circuit; sponsor probes appear in missions (the sponsors drop them only for rated pilots) |
| Prime Time | 7,000 | The Ring Trials |
| Contender | 12,000 | The Ministry's invitation to the Final Trial |
| Chosen | (by story) | Admission to the Presidential Games |

Ratings from style (built): a big moment of the own pilot in a job flown by drills (a double kill, a streak, a revenge, a knockout, a torpedo kill; the Games' moments) shows its banner with the ratings it earns, 5 for every step of its rank (a double kill, rank 5, 25), twice as many in a job on the broadcast (Lanes Watch's Pilot Episode), paid with the job's ratings the first time it is done. A whole round (the Circuit Final, the trials, Your First Round) shows its moments' banners and pays no ratings from style.

### The ship's equipment, in the order it is earned

The Magpie starts below the Games' stock interceptor in every respect and ends at the top of the tournament hangar's ladder. "Stock" is the interceptor every Host flies before buying anything. Steps I to III are the tournament hangar's upgrades, at its prices.

| When | Equipment | Price ☉ | What changes |
|---|---|---|---|
| Prologue | The hull | (the debt) | Main drive at 60 % push (a cracked bell), thrusters at 50 % and no dodge, one flank without armor panels (hits there count double), no laser, no torpedoes, no hook, no overdrive |
| 1 | Pim's patch | free | Thrusters to 70 % |
| 1 | Mining cutter | 1,200, on the debt | A laser that breaks rock: reach 400 m, every shot 35 % of the heat capacity |
| 2 | Thruster rebuild | Pim's parts, the Peak Run's prize | Thrusters to stock; the dodge |
| 2 | A rig's drive bell (not built) | 800 | Main drive to 80 % |
| 3 | Military laser | 6,000 | The Games' laser |
| 3 | Drive overhaul | 1,600 | Main drive to stock (built: on for the Stickney Grand) |
| 4 | Armor panels | 1,500 | The bare flank closed: stock armor (built: on for Pilot Episode; the bare flank counts beams from its side double until then) |
| 5 | Radiators I | 1,000 | The radiators shed 15 % of a stock ship's more, the hangar's first step, from a tug yard at Callisto; the missing fin's quarter still short (built: on for Dose) |
| 6 | Plating I | 1,500 | Every hit hurts 7 % of it less, the hangar's first step, from the science outfit at Europa (built: on for the Flux Tube Race) |
| 7 | Torpedo tube | 2,000 | One torpedo per clone (built: on for Blackout, tried at once on a drone) |
| 7 | Main drive I | 1,000 | The main drive pushes 5 % of a stock ship's harder, the hangar's first step (built: on for Blackout) |
| 8 | The hook | 1,500 (fitting) | Jack's harpoon and a tug's winch (built: on for Swing Shift, the hook's drill) |
| 9 | Second tube | 2,000 | Two torpedoes, half a ship of the Games' four: torpedoes stay scarce on Lot 7731, and in its jobs every other ship and every probe carries two (built: on for the Plume Yacht) |
| 9 | Thrusters I | 1,000 | The thrusters push 8 % of a stock ship's harder, the hangar's first step (built: on for the Plume Yacht) |
| 10 | Plating II | 3,000 | Every hit hurts two of the hangar's steps less (built: from Crisp's people, on for Hello, Host) |
| 11 | Main drive II, radiators II | 2,500 each | Each the hangar's second step (built: on for the Last of the Tallymen, paid with money Quill's office sent ahead) |
| 12 | Torpedo tubes I | 1,500 | A torpedo more, the hangar's first step at the campaign's lean measure (a ship of the Games gets two) (built: on for the Verona Drop) |
| 13 | The overdrive | 3,000 (fitting) | The Loose's gift (built: on for the Sweep, fired once at once) |
| 13 | Thrusters II | 2,500 | The hangar's second step (built: on for the Geyser Field) |
| 14 | Thrusters III | 5,000 | The hangar's third step (built: on for the Heart Run) |
| 15 | Plating III | 6,000 | The hangar's third step (built: Feeder plate, on for Haumea's Ring) |
| 16 | Main drive III, radiators III | 5,000 each | Each the hangar's third step (built: on for Granary) |
| 17 | Torpedo tubes II, III | 3,000, 6,000 | Complete (built: on for the Drain) |

The looks come from Pim and cost little: neon trim and drive flame on the hangar's three steps each, from chapter 9 on, at its prices. The nova core is the sponsors' and appears only as a probe, from rank Sponsored on.

### Keeping the grind fun

- **Short loops.** A menial job lasts two to four minutes. The cutter is reached in about twenty minutes of play, the laser in about two hours.
- **Every chapter shows on the ship.** Pim fits each part on the pad (the title screen's showcase), and the Magpie looks different afterwards (section 5).
- **Medals.** Each job that pays has a medal for a clean run, worth a bonus once: flown from its first drill to its last without a clone lost, the first time or flown again from the star map, it pays a quarter of the job's pay, less the yard's cut while the debt is unpaid; the map marks it ★ (built; a trial's round has none). Each time trial has a gold time besides, worth the same bonus once (built: Valhalla Sprint 22 s, Tiger Stripes 60 s, Geyser Field 42 s, each between a middling bot's time and a sharp one's, the map marking it ★); the courier runs have theirs (see Side jobs). Speedrunners get their sport; others never need it.
- **Master runs (built).** Beside its medal and its gold time, every job that pays has a master's run, worth the same bonus once: flown clean, untouched (not one hit on the hull from its first drill to its last) and, where it has a gold time, within it. The map marks it "★ Master: no clone lost, no hit taken, gold time beaten." and names the bonus where it is still to win.
- **No help for a lost fight (built).** A fight lost is flown again as it was, until the Host is good enough; the game never makes it easier. So every fight has to be fair to fly as it stands. The story's bounties come in turns, the named target alone and last (Red Ledger alone at once), as every band of the story does.
- **A goal on the card (built).** The star map's card names every story job's goal in a line, in the words of whoever gives it ("Relight six beacons before the shift ends."; Crisp's "Three laps of my Circuit down in Titan’s haze! Top three, or you’re out!").
- **What happened last, on the card (built).** Above the goal the card tells, in a line or two for each chapter, what happened last and why the story goes on, never more than the Host knows by then (`SO_FAR` in `src/campaign/boardrows.ts`): the prologue "You woke up in Rask’s cellar with a debt and without a name. The wreck in rack 7731 is how you pay it off." · 1 "The wreck flies. Now it has to earn, and Rask takes his cut of everything." · 2 "Captain Kroll has taken you aboard. Out here there is better work than Rask’s, and he still wants his money." · 3 "The miners on Vesta kept their rig. And an old recording in the rock had Nicole’s voice. She can’t remember making it." · 4 "Forty people made it over the wall. And your wreck was once a scout of the world ship." · 5 "Somebody has bought your debt and won’t say who they are. They want no money. They only want you to get famous." · 6 "People know your face from the show now. That brings better jobs, and people who shoot at it." · 7 "The voice in the old signals has a name: Nicole Aster. The Nicole aboard is her copy." · 8 "At Io the link to your clone broke off. We found his ship. We didn’t find him." · 9 "Hollow Jack is dead, and a cola pays your bills. In return it wants to see you race." · 10 "You won Crisp’s Circuit. Now he wants you beside his yacht, where the cameras are." · 11 "The grey pilot is your lost clone. He calls himself Spare, and he flies exactly like you." · 12 "The Commissioner has put you on the fast track. Four trials, and the Games are within reach." · 13 "You passed the trials. Before the last one, Spare wants to show you who he lives with." · 14 "The Loose still have their hideout, because you guarded the door. The Navy will remember that." · 15 "The world ship was no accident. The Navy shot it down on orders, and you carry its log." · 16 "Nobody gets this far out without fuel from the depots. And somebody has been helping you all along. Nobody does that for free." · 17 "It was the Ministry that bought your debt. It wants Nicole to show it the way." · 18 "You rode a comet out to the Ninth Planet. Nicole’s old course ends here." · 19 "You signed, and the Games have let you in. Now they want to see you smile."
- **Scars (built).** The Host learns from dying (see "Scars" below): every clone lost counts towards a scar of what killed it, and each scar deepens at 3, 10 and 25 deaths, so progress also comes from losing.
- **Rask's counter (built).** Parts from the racks' dead fighters, a gain bought with a loss, turning after every job (see "Rask's counter" below); and the side jobs pay a fee on every flight again, so coins have a use and a source beside the story.
- **The tally (not built).** Pim stencils a tally mark under the canopy for every clone lost. It is the Host's real count. Hedda glances at it now and then and says something.
- **Nicole grows.** Her modules restore the HUD piece by piece (below), so a Host feels the ship getting smarter, not only stronger.

### Scars

Built. The Host holds every death of every clone; some teach. Each clone the campaign loses (in a job, a trial's round, the Pit) counts towards the scar of what killed it, and at 3, 10 and 25 deaths of a kind the scar deepens a tier (I, II, III); every clone printed from then on flies with it, in the campaign only. Nicole says it as the tier comes ("Another scar, Host. You will remember that one. So will the next clone."), the screen names it, and the star map lists them.

| Scar | What teaches it | A tier |
|---|---|---|
| Stone Memory | rock, wreckage, a ram, a shove into rock | the impact warning 0.5 s earlier |
| Flinch | a beam | every hit 3 % softer |
| Burn Scar | a planet's air, a solar flare, a drive's plume, the battleship's exhaust | the radiators shed 4 % of a stock ship's more |
| Blast Nerves | a torpedo, a blast, a nova, a comet's head or shower, a battery, a self-destruct | the thrusters 3 % of a stock ship's harder |
| Undertow | a massive body's well | the main drive 3 % of a stock ship's harder |

### Rask's counter

Built. On the star map, "Rask's counter": parts pulled from the dead fighters in the racks, each with its quirk and Rask's line on where it came from. Three are on the counter at a time, picked by the jobs flown so far (the first time or again), so the counter turns after every job and shows the same parts after the same jobs; only parts the hull can take are offered (a coil needs the military laser, a drive part the overhauled drive, thrusters the rebuilt ones, plating the armor panels, radiators their first grade, a rack a torpedo tube). A part takes its slot (coil, drive, thrusters, plating, radiators, rack), one a slot; a part bought for a taken slot replaces the other, which goes back to the racks. Paid from the wallet alone, never on the debt.

| Part | Slot | Price ☉ | What changes |
|---|---|---|---|
| A dead Navy pilot's laser coil ("Reaches farther, runs hotter. The dead pilot was the same.") | coil | 900 | laser reach +10 %, heat a shot +25 % |
| A racer's cold coil | coil | 800 | heat a shot −20 %, reach −8 % |
| A racer's cracked injector | drive | 1,200 | drive +6 %, cooling −6 % |
| An ice tug's slow bell | drive | 700 | drive −3 %, thrusters +6 % |
| Ice-tug thruster nozzles | thrusters | 900 | thrusters +8 %, drive −3 % |
| The Loose's hot puffers | thrusters | 1,400 | thrusters +12 %, cooling −5 % |
| Tallyman armor scrap | plating | 1,000 | damage −6 %, thrusters −5 % |
| A slab of the Solar Wall | plating | 1,500 | damage −10 %, drive −5 % |
| Ice-tug radiator fins | radiators | 900 | cooling +8 %, damage +3 % |
| A Feeder's heat sails | radiators | 1,500 | cooling +12 %, thrusters −4 % |
| A hollow-cell torpedo rack | rack | 1,800 | a torpedo more, cooling −6 % |
| A cracked magazine | rack | 1,300 | a torpedo more, damage +5 % |

Each people that counts the Host as Kin (see "Standing") sells its own part there besides, always on the counter for them: the Rockborn a cutter's lens (coil, ☉ 2,500: reach +12 %, heat +5 %), the Navy towns hull plate signed out to nobody (plating, ☉ 3,000: damage −12 %, thrusters −2 %), the lane crews a racer's drive bell (drive, ☉ 3,000: +8 %, cooling −2 %), the Circuit its pit crew's thrusters (☉ 3,000: +14 %, cooling −2 %), the Loose a harpoon rack rebuilt for torpedoes (rack, ☉ 3,500: a torpedo more, cooling −2 %), the Feeders their ice fins (radiators, ☉ 3,000: cooling +15 %, thrusters −1 %).

### Standing

Built. The side jobs are flown for the people of their place, who remember: the Rockborn (Rheasilvia, Occator, Haumea, Eris), the Navy towns (Phobos, Triton), the lane crews of Jupiter (Callisto, Europa, Io, Ganymede), the Circuit round Saturn (Titan, Enceladus, Iapetus), the Loose (Miranda, Pluto) and the Feeders (Lantern, Granary); the Ballroom's guests count nobody. A courier run, an ambush, a mining or smuggling run earns its people 3 standing the first time and 1 on every flight again, a bounty 4. From 6 a people counts the Host as Known (its smuggling runs, a place's second bounty), from 15 as Trusted (a place's third bounty), from 30 as Kin (its own part at Rask's counter). The screen says when a people counts the Host as more; the map lists the standing.

### Nicole's restoration

Nicole starts as a salvaged unit: she can fly the ship (the autopilot, the brake, the impact warning are hers from the start: no Host should die for want of them), but most of what the HUD shows in the Games is missing. Her HUD modules cost salvage parts (a few hundred coins each; the price not built), but she installs one only when the story says she trusts the Host enough: each comes with a chapter. Voice I costs nothing: it is the second-hand voice board Pim finds in Patience's scrap bin.

| Chapter | Module | What returns |
|---|---|---|
| Prologue | Navigation | Markers, the course marker, the X where the flight crosses the next ring's plane |
| 2 | Voice I | Her memory holds: she speaks every sentence to its end, without crashing (the second-hand voice board Pim fits at Vesta) |
| 3 | Targeting | The crosshair glowing over a drive; ships' marks and names |
| 4 | Racing line | The dashed line and its orange bends (built: the Stickney Grand) |
| 5 | Radar | The radar sphere (built: Pilot Episode) |
| 6 | Threat | ON YOUR TAIL, the lock warning, the torpedo countdown (built: Dose) |
| 10 | Voice II | Her own voice, clean (built: from a voice board out of Crisp's yacht; until then she sounds thin, through a narrow band) |
| 18 | Wells | The escape gauge and the orbit readout (built: Wells, on for The Drain) |
| 19 | Ministry certification | The Games' Nicole (the end) |

**Her voice, stage by stage.** It is always the same woman: the same voice model, only a different filter and a different way of speaking. The Host should hear the tournament's Nicole under the static long before understanding why.

- *Salvage* (prologue to chapter 1): a narrow band, bit-crushed; whole sentences, formal, but short of memory: now and then she crashes mid-sentence (NAVIGATION UNIT · MEMORY FAULT · REBOOTING), boots with her greeting and has forgotten what she said before; she calls the Host "Host". At first she is only a salvaged flight computer the Host knows little about.
- *Voice I* (chapters 2 to 9): clean but thin, a faint crackle; whole sentences, dry humor, curious about the Host. Twice she switches the radio's propaganda off herself.
- *Voice II* (chapters 10 to 18): her own, warm and quick and brave, but nothing in her ever asks the Host to die for anyone.
- *Ministry* (chapter 19 on): the tournament's Nicole, as she is: the variant the Ministry modified to keep its pilots going, who flirts and says "darling".

In every stage before the Ministry's she calls the Host "Host", and she never flirts; that holds for the warnings, tips and chatter she shares with the tournament too: where the tournament's Nicole flirts in one, the campaign's says it soberly (`soberly` in `src/music/lines.ts`). The Host should still hear the tournament's Nicole in her, and wonder what the Ministry did to her to make the other one.

After chapter 10 the campaign's hangar lets the Host choose the radio filter of her voice (salvage crackle or clean), as a look only (built: a button on the star map).

---

## 5. The fourth ship: the Magpie

### Its history

The PAAA 01 carried two scouts to fly ahead of it: fast, long-legged ships with room for one pilot in a cockpit and one sleeper in a pod behind it, made to cross the dark before the world ship and report. Scout One was Nicole Aster's. Scout Two was the spare, flown by whoever was on watch, and its computer carried a copy of her voice and mind.

After the battle the Navy took Scout Two from its bay. It rebuilt the scout long ago into a fighter of the line: the pod's hump and the sensor mast cut away, the fuselage reshaped into the interceptor's form, the flight computer left in it. Under the depot paint the scout's original plating remained on the fuselage, with the five stars and PAAA 01 · S2. The fighter served its centuries like any other, was worn to the metal, lost its gun, its stripes and its left strut and fin, and went to the depot on Psyche, where it lay in rack 7731 for longer than anyone remembers, under seven coats of depot paint.

That is why it flies by the same rules as every ship of the Games: it is the human interceptor, with a scout under its skin. Pim keeps it flying with what the Boneyard has in plenty, depot interceptors' drives, thrusters and armor, and in its later stages rebuilds the scout's long nose, its mast and its pod. It is the people's answer to the Sovereign: the Sovereign is the regime's gift, ivory and gold and not a rivet on it; the Magpie is built by hand from stolen parts, and every rivet shows.

It gets its name from Pim in chapter 1: "Magpie. 'Cause everything on you is nicked."

### Stage by stage

1. **Lot 7731** (prologue, built). The human interceptor of the Games worn to the metal and rusted, the yard's stencils on it, without its gun, its tournament stripes and its left strut and fin; one drive bell cracked.
2. **Patched** (chapters 1 to 3; built so far: a crooked band of other steel welded around both ends of each thruster housing). Olive panels from depot fighters, each a slightly different olive; Rockborn plates in yellow and black hazard stripes over the bare flank; the mining cutter's boom under the nose, striped as a moving part; Pim's spray stencil of a magpie on the fin; WE DIG sprayed across a hatch.
3. **Scout Two** (chapters 3 to 8; built so far: the livery on both flanks, from behind the nose's thrusters to over the wing root, 12 m long and 1.5 m tall, an off-white band chipped to the metal, more towards its ends, over a dark blue stripe, the five stars of the united Earth's emblem, PAAA 01 and S2 in letters built from bars). Pim strips the paint off the fuselage: the scout's original plating shows, its old off-white livery with its dark blue stripes above and below (the same band as the Derelict's), the five stars of the united Earth's emblem and the stencil PAAA 01 · S2 in letters built from bars. The military laser's pod; the torpedo tube in a salvaged pod; radiator fins of a Jupiter tug, bronze and copper, tinted by heat.
4. **Rigged** (chapters 8 to 13; built so far: the left fin Colateral Cola welds on after Swing Shift's sponsor night, new in the brand's red with its name stencilled on). The harpoon's winch on the belly; a Colateral Cola decal, as the contract requires (Pim puts it on upside down); neon trim; the tally marks in rows under the canopy.
5. **Magpie** (chapter 13 to the end; built: fitted with the overdrive among the Loose, `Perks.magpie`). The whole livery, hand-brushed: panels in matte black and chalk white, as the bird is colored, every brush stroke showing. The old PAAA band kept on the fuselage, with S2 and the five stars. The scout's long nose and sensor mast rebuilt by Pim. A film of salvaged flip paint along the wing edges that shifts from blue to green as the angle changes, as the bird's feathers do. A neon tube in sun orange, bent by hand into a magpie, on the fin. The overdrive's reactor vents tinted straw and blue. The knot sigil of the Loose, small, behind the cockpit. Behind the canopy the hump of the sleeper pod, rebuilt as the scout carried it. And everything Pim welded on over the campaign stays on, garage work and never factory: twin racing stripes in blue-green neon laid by hand down its top, a little uneven, over the matte black and chalk white, one of them buzzing now and then; radiator fins and tube racks bolted on in mismatched plating, cables run outside; its drive burning the hydrogen mix in its own chalk white and blue-green, fired in bunches, its bells glowing with heat. The Magpie is the souped-up one, the Sovereign the elegant one (built: the Games' Magpie wears all of it, fixed, see README, The hangar).

Its hull is built in code like the others: up to the fourth stage the human interceptor's, from the fifth the interceptor's proportions with the scout's long nose (6.5 m longer, ending in a point 21 m ahead of the middle), a sensor mast 3.5 m tall on the pod's hump behind the cockpit with a crossbar and the sensor's pod on top, both struts and fins, the gun under the nose, two drive bells. Built as stage 5 is: the body, nose, pod, nacelles, plates and fins in matte black, the belly and both struts in chalk white, brushed by hand (the paint's strokes and the bristles' ridges in its surface), chipped to the metal at the edges; the flip paint a film of dark teal along the fins' tops and the plates' leading edges, shifting from blue to green with the angle; the bulkhead's vents straw at their roots and blue at their ends; on each fin's outer face a neon tube in sun orange bent into a magpie flying forward, 5 m long; the Loose's knot, a trefoil in chalk white 80 cm across, on each flank of the pod. Its collider, hit radius and flight model are the interceptor's.

### Online

Built: the Magpie is unlocked for every mode once the campaign ends (Your First Round done): the title screen's arrows show it after the Sovereign, as a hologram in the blue-green of its flip paint until it is earned ("Bring Lot 7731 through the campaign, and it is yours."). It flies like a complete interceptor, as the Sovereign does, with all the gear and every look, and online the tournament's cap holds for it as for every ship (an upgrade counts for one step). It is a trophy, not a better ship. Other Hosts see it in its last stage, from its ship type alone (`magpie`, protocol 7); its pilot is marked in a tint of its own, as the Sovereign's in ivory and gold: chalk white (`MAGPIE_TINT`), as light as the Sovereign's ivory and far from every tint of the palette, with a glow in the blue-green shimmer of its flip paint (`MAGPIE_SHIMMER`) on its marker, its swatch and its radar dot, clear of the HUD's azure.

---

## 6. Worlds

Everything up to Pluto is the real solar system as known; numbers are given only where well established, and where a fact is uncertain the text says less. The sky of every place is the real one (from anywhere in the solar system, and even from the black hole, the stars stand where they stand seen from Earth). The sun shrinks and dims with distance by the square: at Jupiter it gives a 27th of Earth's light, at Pluto in 2584 about a 2,400th (noon there is about as bright as dusk on Earth), at the black hole a point still brighter than the full moon seen from Earth.

A place in the game is a **landmark** (the body in the sky, from real maps where they exist), a **field** a few kilometers across (rock, ice, junk, hull, or a patch of surface), a **mood** (the light and color the arenas already have) and a **station**.

### The Belt

- **Psyche: the Boneyard.** A body about 220 km across on average, in the outer main belt, thought to be rich in metal. The Ministry's depot: on the flat floor of a crater, racks of decommissioned fighters stand in rows to the crater's wall, forty thousand of them, olive gone grey, lit by floodlights on lattice masts. Cranes walk the rows. The yard office is a round, glazed cab on a tower 120 m high, a crane's boom over the yard, with a neon sign, RASK SALVAGE, and EVERY BOLT A BARGAIN on a board over it, a letter of each gone dark; behind the cab's grimy glass his office lies lit: a small, packed room of 7.4 by 5.6 m, since room is a luxury out here, under a bare tube on two cords that sways a little in the draft of the ventilation, with a small lamp on his desk that throws a warm cone on the papers. The sun is small and hard; the rows' shadows are long. Flown: menial jobs among the racks, the spoil field's rocks. Mood: the Belt's dusty warmth, but colder and greyer, steel instead of sand.
- **Vesta: Rheasilvia.** About 525 km across. Its south pole is a basin some 500 km wide, struck so hard that pieces thought to come from that blow still fall on Earth as meteorites; in its middle rises a central peak more than twice as tall as Earth's highest mountain. The Rockborn hold claims on its flanks: rigs, buoys and their neon slogans, as in the Belt arena. The vista: the peak's slope falling away below the field, the curve of the basin's rim on the horizon. Flown: claims, mining, the kids' race around the peak.
- **Ceres: Occator.** About 940 km across, the largest body of the belt and a dwarf planet, about a third of the belt's mass. In the crater Occator, 92 km across, lie bright spots of salt left by brine from below; seen from orbit they shine on the dark surface like two lamps left on. The Rockborn capital is built into Occator's wall (built): the field flies over the market terrace, 60 m below its middle, a shelf of the wall 2.8 km deep and 6 km wide; behind it the wall climbs as such walls slump, in four cliffs of some 300 m, each over a slope of its own scree with a bench of about 1.2 km behind it, to the rim's crest 1.2 km over the terrace. The Rockborn live in nine villages at the foot of the cliffs, the rest of the wall bare rock: habitat domes sunk into the benches (patched plating in the Rockborn's paints, a band of glass lit warm from inside, lamps round their feet, a beacon on top), the cliffs behind them cut with the mouths of old mine galleries and lit windows, the Works on their bench giving every village its power, water and air through mains, the capital's neon on scaffolds (MARKET · NAVY SURPLUS over the market's gallery in the first cliff, NO WALL IN SPACE, ROCKBORN, OCCATOR); before the terrace its edge drops 1.5 km to the crater's dark floor, which runs out some 40 km to the bright salt of Cerealia Facula round the dome in the crater's middle, Vinalia's thinner spots beside it, the far rim beyond. The crater lies towards the sun, low over the far rim, so its light falls on the wall's faces. Ceres pulls with 0.28 m/s², about a 35th of a g, too weak for a ship to feel. Over the crater hangs the Ministry's launch ring, 6 km across and 25 km up, Ceres's link to the rest of the system, which the Ministry can switch off whenever the capital grows restless. The HUD marks Cerealia Facula and the market. Flown: the market, escorts out of the crater, the start of the Wall Run.
- **The Solar Wall.** On the lane from the Belt to Mars hangs the finished stretch of the President's wall: a lattice of girders some 340 km long (built): a fence across the lane 10 m thick, its top edge 200 m over the field's middle, reaching 8 km down and on along the lane out of sight both ways, its posts every 200 m and rails every 400 m down it, braces in the top bays, a mesh of wire hung between them; fifteen searchlights on its top edge by the field, their cones sweeping the lane (in vacuum the light shows only where it lands, so Nicole draws each cone as a warning volume, azure, orange while it holds the hull); red beacons between them; an enormous neon sign THE SOLAR WALL · MARS PAYS in the President's gold on both faces of its middle span; beyond the stretch by the field, the wall runs on as a dark band under a line of lights to its ends. Picket boats wait at its ends (not built). Space around it is open in every direction for millions of kilometers; the only way across inside the arena is over it. Nicole, on the Wall Run: "Lead the barge over low, close above the edge. The lights never look down." Flown: the Wall Run, out of the searchlights' cones.

### Mars

- **Phobos: Stickney.** Mars's larger moon, about 22 km across, a lumpy grey body scored with long grooves, its crater Stickney some 9 km wide. It circles Mars so low and fast that seen from Mars it rises in the west, twice a day, and it is slowly spiraling in: some tens of millions of years from now it will break up or strike Mars. Mars hangs some 40° across in its sky: rust and ochre, the great volcanoes, the canyon system that would span a continent on Earth, a dust storm smearing one hemisphere. In Stickney sits Navy town: barracks, the Wall's construction office, a racetrack of the Ministry's coils around the moon. Flown: the Stickney Grand, the debt fight in the grooves.

### Jupiter

Jupiter's moons lie inside a magnetic field that traps radiation fierce enough to kill an unshielded person in hours near the inner moons; Callisto, the outermost of the four, lies mostly outside the worst of it, which is why the Lanes' traffic gathers there.

- **Callisto: Valhalla.** About 4,820 km across, the most heavily cratered body known, dark, with the multi-ring basin Valhalla on its face like ripples frozen in a pond. Jupiter hangs about eight times as wide as the full moon seen from Earth, banded in cream and rust, the Great Red Spot turning on it. Station: Lanes Watch's studio, a converted ice-tug depot, its neon sign blinking ON AIR. Flown: bounties, convoys, the Valhalla Sprint. (Built: the field over Valhalla's ring zone, its ridges 150 m high and packed closer than the real ones, 1.5 km apart, so a sprint crosses several; some 260 craters of 40 to 700 m in radius; Callisto's eighth of a g, which a ship feels; Jupiter still in the sky, 24° up and 4.4° across, from its Cassini map; the Navy's old listening post among the craters. Still to come: the studio.) The tournament fights over another stretch of the same ring zone (README, Arenas, Valhalla): the furrow where the Navy's battlecruiser **Steadfast** came down in the old wars and lies broken in two, never salvaged; the campaign's Valhalla does not pass it.
- **Europa: the Lineae.** About 3,120 km across, a shell of ice over an ocean, its face crossed by long reddish-brown cracks. Jupiter fills some 12° of its sky. The radiation is intense. A science station clings in a crack, its dish pointing at the ice; nobody has found life down there, and its last scientist keeps looking: a single window is lit, in the gable over the ice. Flown: the tanker through the belt, the dive into the crack. (Built: the field over the Crack, 200 m wide and some 800 m deep with nearly sheer walls, its lips raised into ridges 80 m high, older double ridges across the plain; the science station on the Crack's floor; Jupiter still in the sky, 22° up and 12° across; the radiation belt over the ice, a dose for the clone the higher it flies, none in the Crack.)
- **Io: Flux.** About 3,640 km across, the most volcanic body known: hundreds of active volcanoes, a surface of sulfur yellow, orange and white, plumes rising high above it. Jupiter fills some 19° of its sky. Io sheds a ring of charged gas along its orbit, and between Io and Jupiter runs a current of millions of amperes along the field's lines: the flux tube, where Jupiter's auroras have a spot of their own. In the game the tube shows as a faint violet glow and a rising static on the link. Station: sulfur miners in shielded bunkers. Flown: the Flux Tube Race, the Blackout. (Built: the field over Io's sulfur plain, a patera with its lava lake, a mesa, the flux tube between them; Jupiter still in the sky, 25° up and 19° across. Still to come: the plumes, the miners' bunkers.)
- **Ganymede.** About 5,270 km across, the largest moon in the solar system, larger than Mercury, the only moon with a magnetic field of its own (with auroras of its own); bright grooved ground beside dark old ground. The Loose hide in its tug yards. Flown: Hollow Jack, the harpoon, the hook yard. (Built: the tug yard's blocks of ice, let fall by tugs that were chased or broke down and driven deep into the ground, 200 m under the lane, their rims thrown up round them; its bright grooved bands and dark terrain; Jupiter still in the sky, 23° up and 7.6° across.)

### Saturn

- **Titan: the Circuit.** About 5,150 km across, the second largest moon, wrapped in a nitrogen air thicker than Earth's (about one and a half times the pressure at the ground) and an orange haze that hides the surface. Its gravity is about a seventh of Earth's; at the poles lie seas of liquid methane and ethane, the largest Kraken Mare. Above the haze Saturn hangs ringed and tilted; below it, the world is orange twilight. The Colateral Cola Circuit floats its grandstands on pontoons in the sea (not built), under giant neon cans (not built), and races through Ministry coils the sponsor leases for the show. Flown: races and pit fights in the haze (drag, haze and reach work as in Jupiter's air, with Titan's numbers).
- **Enceladus: the Plumes.** About 500 km across, its surface among the most reflective in the solar system, almost pure white. From four long cracks at its south pole, the "tiger stripes", jets of water vapor and ice grains rise and feed one of Saturn's rings. Saturn fills nearly 30° of its sky. Flown: the yacht escort in the glittering plumes, the stripes' time trial.
- **Iapetus: Two Faces.** About 1,470 km across, one hemisphere dark as soot, the other bright as snow, a ridge up to some 20 km high running along its equator like a seam. Its orbit is tilted, so the rings show opened from it. Flown: the ridge, the cache, Quill's visit.
- **The rings.** The existing Rings of Saturn arena, where the trials are held, with the Ministry's grandstand barges and a sky full of sponsor screens (barges and screens not built).

### The ice giants

- **Uranus: Miranda.** Uranus lies on its side, its axis tipped 98°, a pale cyan ball with faint dark rings, each of its poles in some 42 years of day and then 42 of night. Miranda, about 470 km across, is a patchwork of terrains pieced together, and on it stands Verona Rupes, a cliff thought to be among the tallest in the solar system. Uranus fills over 20° of the sky. The Loose have their hideout in the cliff's face: lights in the ice, a hangar mouth. Flown: the drop, the sweep.
- **Neptune: Triton.** Neptune's true color is only a little bluer than Uranus' pale cyan (the deep blue of old pictures was enhanced); its winds are the fastest measured on any planet. Triton, about 2,700 km across, circles it backwards, which says it was captured from the Kuiper belt; geysers of nitrogen rise from its pinkish surface. The Navy's Memorial Station, oldest of its bases, sits there; the Derelict drifts on its own path some way off. Flown: the geyser field, the admiral, the Derelict.
- **The Derelict.** The existing arena, the world ship PAAA 01, broken in two. In the campaign the bow's torn end leads into its decks.

### Pluto and the Kuiper belt

- **Pluto and Charon: Last Light.** Pluto is about 2,380 km across; Charon about 1,210, more than half its size. Both keep the same face to each other, so Charon hangs fixed in Pluto's sky. Pluto's heart is a plain of nitrogen ice a thousand kilometers wide, broken into slowly overturning cells, edged by mountains of water ice several kilometers high; Charon has a reddish-brown polar cap and a belt of great canyons across its middle. In 2584 Pluto is near the far end of its 248-year orbit, about 49 AU out, and its thin air, which hazed it blue when it was first visited, has largely frozen onto the ground (as astronomers expected it would as Pluto recedes): the game shows fresh frost and only a faint haze. Station: Last Light, on Charon's face towards Pluto, the last place with a bar, kept by Odile (the bar not built). Flown: the Heart Run, the convoy.
- **Haumea.** An elongated dwarf planet, about twice as long as it is wide, spinning once in about four hours, the fastest of the large bodies of the solar system; it has a ring and two small moons, its surface crystalline water ice. The Long Ladder's first rung, a fuel depot, is moored in its ring. Grand: the white egg with its red spot, level ahead in the ring’s plane as a ship races along it (its turning not built).
- **Eris.** About 2,330 km across, nearly Pluto's size and more massive, one of the most reflective bodies known, with a moon, Dysnomia. In 2584 it is again near the far end of its 559-year orbit, about 95 AU out, three times as far from the sun as Neptune. Rung two of the Ladder.
- (Optional on the way: **Arrokoth**, a small red body of two lobes joined at a neck, about 36 km long, the farthest body visited by a spacecraft in the early 21st century; the game's comet nucleus is already shaped like it.)

### Beyond: the game's own

These bodies are invented for the game. They are numbered by when they were found, not by distance, which is why the Ninth lies farthest out.

- **Planet X: Lantern** (about 200 AU). A world about the size of Mars, its thick hydrogen air holding in the heat of its own core, so that under the air lies an ocean of warm, dark water: a real idea about such worlds, made real here. From space it is a black disk against the stars, its night lit by lightning deep in its air and by the flares of the settlers' heat wells. Settlers came for the heat; many now wait for passage to the Ninth, whose plots they bought from brochures. Station: Kiln.
- **Planet XI: Granary** (about 350 AU). A small, cold ice world in a broad ring that is not natural: the Feeders' store of comets, parked in a ring around it, thousands of them, each tagged with a blinking Ministry beacon. The regime calls it Abundance. Station: the Feeders' yard, huge tugs with arms like cranes.
- **The Ninth** (about 500 AU): see section 8. Official name: the President's Planet. Its brochure shows palm trees.

### Inner system

- **The Moon: the Ballroom.** The President's ballroom, as the radio promised: a dome of gold-tinted glass on polished gold ribs on the lunar highlands, Earth standing 17° up, blue and white with the lights of its cities on the night side. Flown: the parade.
- **Earth.** Seen from the Moon, and from the existing Satellite Junkyard.

- *Side:* **Mercury**, where the sun looks two to three times as wide as from Earth, sun miners work in the Caloris basin, and the Terminator Run races along the moving line between day and night. (Built: Caloris, the basin's warm grey floor with craters and two wrinkle ridges, the sun miners' camp at its middle, their solar fields on the plain beyond, the camp on the terminator, the sun on the horizon and 2.6 times as wide as from Earth; the race round the camp.) **Venus**, where some 50 km up the air has Earth's pressure and a bearable temperature; Colateral Cola's cloud city floats there above the sulfuric acid clouds, whose upper layers race around the planet in about four days. (Built: Highball, Colateral Cola's floating city, a round airship in red, white and gold with six glass halls of gardens on its deck; in its middle the brand's hotel and largest advertisement, a bottle 400 m high, its rooms lit behind red glass, lamps climbing it like fizz, a bar under its crown cork; over the acid clouds' deck; the air under it hazes, brakes and heats as Titan's does.)

### Music

Music by situation, never by chance, and background only: no station, no announcer, no voice of the regime. Every mission has its music and keeps it while the situation holds; it turns when the situation does, each track from its start. Built so far (`Mission.music`, `Drill.music` and `Drill.turn`, `SCENE_MUSIC` in `src/campaign/scenes.ts`, `PLACE_MUSIC` in `src/campaign/campaign.ts`, the moods in `src/music/radio.ts`):

- **Calm**, the mission's music unless it asks for another: picking scrap off the Boneyard's racks, the lamps, the canisters, cutting ore on Vesta. The station's sound without a pushing beat: no kick, clap, rumble or fills, the chords, the bass, the bells and the hats flowing on, a soundscape more than a track.
- **Bright**, only where something is cheerful: Bellamy Crisp at table on Patience, who brings his own. French house in the bright key (mixolydian), the one place that key is heard; the tournament's rounds and the flight school never play it.
- **Fight**, when it gets dangerous: the Saw Brothers jumping the claim, the Peak Run against the claims' racers. A round's full arc, voiceless. The music turns mid-drill when the danger comes: the Saw Brothers' claim plays its calm while the brothers saw undisturbed, and turns to the fight once the clone comes within 1.2 km of their rig or one of them is down; it stays the fight for the rest of the attempt, and an attempt started over begins calm again.
- **No music in a room.** Where the clone stands in person, the room is heard itself, a loop of its own (`src/sound/places.ts`): the Gullet's slow night (a few quiet voices, the buzzing tube, a bass far behind the wall), the galley's hum and simmering pot, the workshop behind Rask's office, the Ballroom's waltz and guests, the Host deck's ventilation, breathing machine and heart's monitor.
- **Silence** where a moment wants none: the launch ring's choice between the gel and the switch.
- **Each place its sound**, chosen by hand: the Boneyard's calm drones warm and low over the racks (drive, its pedal bass), its fights in the clang of the yard (industrial); Rheasilvia's calm travels on the steady pulse of the ore lines (motorik), its fights in acid; Occator's calm hums with the chords of a city at night (rave), its fights in schranz; Valhalla's calm marches in EBM, its fights hard. Each mission's track is its own by its name; bright is French wherever it plays.

Not built yet: a sound chosen for each place after Valhalla; their missions play the moods in whatever flavor the track's title picks.

---

## 7. Characters

The Host is silent. Everyone else has a voice; the existing ones keep theirs.

**Nicole** (the flight computer). Section 4 gives her stages. What she knows and when: nothing, at first; she is a navigation unit with gaps. With each module she remembers more, and the echoes are her own logs. Before Europa she suspects; at Europa (chapter 6, echo 4) she knows her name and is certain she is a copy; from chapter 14 she knows what was done to her ship. She never flirts and calls the Host "Host"; the flirting, "darling"-saying Nicole of the tournament is the Ministry's variant, and how it came to be, whether she does it willingly and how much of the original is left in it stay open. Her secret is the Host's goal: the original is alive.

**The Orange President** (the regime's voice on Radio 2584). Unchanged: superlatives, hollow boasts, blaming the predecessor, renaming things. New lines for the campaign's places (section 9). He appears in person once, at the Ballroom, in his current body. He does not remember the world ship, which is worse than if he did.

**The announcer** (Radio 2584). Unchanged: cynical, delighted by every death. He works the Circuit, *Lanes Watch*, the trials and the finale's broadcast.

**Yardmaster Oskar Rask.** Big, genial, loud; owns the Psyche Boneyard and the debt. Talks like a salesman with a proverb for everything ("Every bolt's a debt, every debt's a bolt": not built). He has no pet names for anyone: "darling" is the tournament Nicole's word, never his. Role: the first boss and the first door out. Secret: he recognized Scout Two and the computer in it, told the Host the computer was junk fished out of a bin, and sold the secret to the Ministry. He shows up again in chapter 15's file, and in the epilogue the radio announces his new yard on Ceres, "sponsored by the Ministry of War" (the epilogue's call not built).

**Pim.** A Rockborn girl of fifteen or so, the Boneyard's best welder, not on any register. Fast, slangy, fearless, tags everything she touches, and has dyed her hair, a wild, full mop, the pink of her spray paint. She believes Rask's story of the junk computer. She patches the Magpie, names it, and builds it stage by stage for the rest of the campaign from Patience's workshop. Secret: she is Hedda's granddaughter, smuggled outward as a baby, from a camp in the inner system to the Belt; she has neither a name on any register nor a license number, so she can never be printed. Hers is the only life on board that cannot come back, which is what makes chapter 18 frightening.

**Captain Hedda Kroll.** Rockborn, sixties, captain of the ore hauler *Patience*: 600 m of ore bins on a spine, a ring habitat, a workshop, a printer rented under the debt, a berth for the clones (number 9) and a docking clamp for the Magpie. Short sentences, gravel voice, a rolling R ("Rrright.": the word not built). Was a Host in the Games once: "Don't count the deaths. I stopped at eleven hundred. Counting only makes it worse." Role: home, transport, the voice of experience. Secret: she quit the Games after a death she has never told anyone about; she smuggles Rockborn over the Wall. She tells the Host about the death at Pluto, the night before the Ladder.

**Rennick "Perihelion" Szabo.** A Martian racer, washed out of the Navy, the Circuit's darling, sponsored by everyone. Drawls; calls the Host "scrap". The broadcast calls him "the Undying": in eleven years of racing, not one of his clones has died. Secret: he is terrified of it; he breaks off every fight before his clone can die, and his record is a fear, not a skill. Role: the rival of Acts II and III, then the Ministry's hunter, his admission promised for the Host's head. At the Ninth the Host's clone kills his: his first death, in front of the whole system as soon as light carries it there. He does not come back to the fight. The epilogue's radio has him admitted to the Games anyway; his ratings were tremendous (not built).

**Commissioner Dolores Quill.** Office of Admissions, Ministry of War. Bright, chirpy, speaks in form numbers and congratulations, never threatens and never has to. She is on her ninth body and mentions it like a hairstyle. Role: the Host's helpful patron from chapter 11, the face of the deal at the end. Secret: she runs the search for Scout One (the Ministry's file calls it Operation Lullaby), and she has been steering the Host since chapter 4: she is the anonymous benefactor who bought the debt at Phobos, for the Ministry, and holds it so that the Host keeps rising until its clone brings Scout Two to the Ninth.

**Ma Tally.** Boss of the Tallymen, a firm of repo pirates licensed by the sponsors to take back what debtors owe, ship and clone included. Speaks like a debt collector reading out a statement. Role: the nasty bandits of Acts I to III, the ones it feels good to shoot. Dies in chapter 11. Her clones keep calling in for a while, outraged at the cost. Her hologram (built): a bust in the cold violet of a bank's sign, a woman in her fifties with a bob, reading glasses and an elegant suit; her voice even and cool.

**The Saw Brothers.** Claim-jumpers at Vesta, three of them, giggling over the comm while they cut other people's rigs off their rocks. The first fight.

**Hollow Jack.** Chief of the Loose in the Jupiter lanes. Dry, tired, funny. He robs convoys and never kills a clone ("Clones are people too, Host. Mostly.": not built). He is a stray of a famous Games pilot whose Host died forty years ago. His death in chapter 8 is final, and it is the first death in the game that is. His harpoon becomes the Magpie's hook. His hologram (built): a bust in the rust of an old hull, an old man in a work suit, a knit cap and a scarf; his voice dry and tired.

**Spare. What has he got that’s his?** The Host's clone, lost to the flux tube at Io and living on. He was linked for a long while, all the weeks under way included, so a great deal of the Host rubbed off: the character whole (he fights, jokes and drinks as the Host does), and what they lived through, thought and remembered together, so he knows the Magpie, Nicole, Pim and Hedda. What the Host never thought of in that time he does not know. The static at Io only cut the link; it gave him nothing. And he has lived a year the Host has not. In person he keeps his helmet on, its visor down, scratched and frosted so no face shows through it, and in his hologram too: the Host never sees its own face before the end. His voice is the first time the Host hears its own voice from outside: choose one that has neither Nicole's color nor the announcer's, and put it through a cockpit microphone. He is not the Host's enemy; he raided the Host's convoys to keep the Host from rising, because he read the Ministry's file. At the Ninth he flies beside the Host's clone and covers the escape; the Navy takes him. In the epilogue he is a house pilot of the Games, his link the Ministry's (the epilogue not built). The game's subtitles show his clone number, which is the real number of the clone the Host lost at Io; his lines never speak it.

**Fleet Admiral Corwin Vey.** The Navy's oldest officer, at Triton, on his fortieth or so body; every transfer copied his confusion along. Courtly, gentle, drifting between centuries. He commanded the battle at the world ship and is proud of it; he tells the truth because he no longer knows it is a secret.

**Bellamy Crisp.** Director of Excitement at Colateral Cola. Speaks in taglines and exclamation marks. Sponsors the Host, the Circuit and, as chapter 10 reveals, the bandits on *Lanes Watch* (bandits are great for ratings). His hologram (built): a bust in his cola's red, a sleek man in a dark suit; his voice bright and quick.

**Kesh.** Keeper of the Gullet, a Rockborn dive in Occator's market gallery (built, in person). In her early fifties, she has aged with dignity: a handsome woman who has kept well and knows it, fine lines round her eyes and mouth that nobody would want to miss, her hair gone white with a few grey strands left in it, tied back into a ponytail. Her forearms are scarred from the mines; she wears a dark shirt, its sleeves rolled up, and a dark red apron tied close round her waist. The Host flirts with her, and nobody wonders why. Dry, earthy, unimpressed by Hosts and their ratings, fond of the ones who pay. She keeps a book on anything that flies and, downstairs, the Pit. Her voice dry and low; her color, where one is needed, the sickly green of her bar's neon.

**Odile.** Keeper of Last Light on Charon, the last bar before the dark (she and her bar not built). Old, slow, kind, sings the world ship's departure song when the bar is empty; nobody else alive knows it. She knew Nicole Aster's name before the Host did, and says nothing until asked.

**Navigator Nicole Aster.** The woman the voice was copied from. Navigator of the PAAA 01, who chose its course past the dark mass. She fled the battle in Scout One and has slept in its pod since. She is heard only in the echoes and seen once, through the frosted window of the pod: a woman in a navigator's suit, asleep, the five stars on her shoulder.

---

## 8. The black hole

**What it is.** A primordial black hole: not the remains of a star, but one formed in the first instant of the universe from a dense lump of the early cosmos, small and old. Early in the 21st century, astronomers noticed that the orbits of the most distant bodies beyond Neptune cluster as if something heavy, several times Earth's mass, pulled on them from some hundreds of AU out, and one proposal was that this hidden ninth planet might be a black hole instead. In SolarTournament's universe it was: long taken for the unknown ninth planet, it turned out to be a primordial black hole, captured by the sun, circling it on a wide orbit about 500 AU out (the game's figure), far beyond the planets and the heliopause, at the inner edge of where the sun's hold thins out into the space between stars. It is no secret; everyone in the system knows of it. Its mass is an estimate from the orbits of the distant bodies it herds: a few Earth masses, with wide errors.

**What it would really look like.** A hole of a few Earth masses would have a horizon a few centimeters across: a fist of nothing. Alone, it would be dark: nothing falls into it. Far from it, it pulls exactly as a planet of the same mass would; only close in, where a planet's ground would be, does its pull keep growing beyond anything a planet allows. In the game it is drawn and pulls as in the Event Horizon arena (a horizon of 350 m, 1 g at 2 km): larger than the astronomers' estimate, which in the world is put down to the estimate's errors, and pulling far more gently than a hole of that size would. The README declares both, its size and its pull, as deliberate deviations.

**Why it glows.** Because the Ministry feeds it. Matter falling into a hole heats up and shines, and the Feeders, huge tugs working out of Granary, push comets from the outer system into it for the broadcast. The glowing disk is the President's light show, and the ice the arena's rocks are made of is what the Feeders parked in orbit around it, waiting its turn. The comets that cross the Event Horizon arena and fall in are their deliveries.

**Why nobody comes back.** From 500 AU, light takes nearly three days to reach Earth: whatever a clone there lives reaches its Host three days late, and no word of the inner system reaches it any sooner. A clone there is alone in a way no other clone is. The Games' rounds at the Event Horizon are flown by Hosts whose couches ride on the Ministry's transports parked beside it. The sun is a point of light there, still brighter than the full moon seen from Earth; the stars stand where they always do.

**How one gets there: the Long Ladder.** The Feeders need fuel, so the Ministry built a chain of depots from Pluto outward: Haumea's ring, Eris, Lantern, Granary, and the Feeders' station at the hole. A hauler with a fusion drive far better than anything of the 21st century, burning steadily at a third of a g and turning around halfway to brake, covers the 500 AU in about four months, at a top speed of about 5 % of light's. Patience can do that, barely, as a Feeder pushing a comet; the Magpie rides in her clamp, and the clone aboard sleeps most of the way in a cold berth.

**Why the PAAA 01 meant to go there.** The world ship was never going to stay; it was going to another star. Its navigators had found the dark mass and planned to dive past it, deep into its well, and burn at the bottom: a burn counts for the most where a ship already falls fastest, and the hole's well is deeper than any planet's. It would have flung the world ship out of the system faster than anything ever had. When the Navy broke the ship, Nicole Aster flew the escape the course already held: Scout One to the dark mass, an orbit, the cold sleep.

**Why the Host goes there.**
1. The Ministry holds the Host's Final Trial there (Quill's invitation; in truth the Ministry's way of following Nicole to Scout One).
2. Nicole's restored memory holds Scout One's course and orbit, and she wants to go home.
3. Spare begs the Host not to. The Host sends its clone anyway: if the Ministry is going, someone who wants her alive had better be there first.

**What happens there.** The Host's clone finds Scout One in the glare of the disk, among the parked ice; Nicole Aster sleeps in its pod. The Ministry throws a comet at it; Perihelion and the Navy come for it; the Host's last clone, with no printer behind it, tows Scout One into an orbit inside the disk's glare, where the Ministry's own light show blinds its sensors. As long as the Ministry keeps feeding the hole for the cameras, it cannot find her. The ratings will never let it stop.

---

## 9. Sample dialogue

Lines for the voices are written the way `src/music/lines.ts` writes them: Nicole in whole sentences, the radio's voices in lower case. Stage directions in italics. What is built is quoted as the game speaks it (`CAMPAIGN`, `RASK`, `PIM`, `HEDDA` and `SAW` in `src/music/lines.ts`, the source of truth); the chapters not built yet are sketched.

### The Host's character

He is torn in two, and a decent man under it. Every scene with him holds to this:

- **A big mouth.** He says what he thinks, to everyone, and to the wrong people first. It costs him more than silence would have: whoever he insults hits back harder than the insult was worth (a beating, a fine, a door shut, a worse job). The joke is his, the bill is his too. (Built besides: 500 on the debt for "Kiss my exhaust, Ma."; 20 coins for his remark to the dating app, 40 to Velvet for "For a toaster?", ten for "1,140 ☉ for that swill? I wouldn’t pour it in my radiator.", **KESH**: "Your face didn't complain all week. Ten more, for the swill."; and from **HEDDA**, about her paste: "Noted. You get last week's paste today. Mind the skin." Built at the Gullet: twenty coins for asking what the landlady costs, and a black eye from the regular for "I’ve scraped better company off a radiator", **KESH**: "So did his wife. He's still sore about it. He kept the temper. Put some ice on that eye.") The player sees the bill, and never one that ends the story or shuts the last way to something he needs.

**What he says is the player's choice (built, `src/campaign/retorts.ts`).** Between the jobs of the story somebody says something, and there are three ways to take it, always in this order: the decent answer, his own, and saying nothing. Whoever took his own may often push it once more, take it back, or shut up after all.

- **Nobody can know what comes of it.** A big mouth may cost him coins, a blanket or a beating; it may also be what somebody has waited years to hear (Crisp: *I like you!*), make a debt collector laugh, or get him a drink. Being polite may cost, too (Ma Tally charges for the advice), and silence may pay (the President). A new scene avoids the outcome of the ones before it.
- **It fits the place and the person.** Hedda's food is praised, insulted or eaten in silence; with the Commissioner his own way is charm and never an insult; Vey is too far gone to be insulted. Never with Yelka, Abel or the fresh clone.
- **Saying nothing is a goal once:** the board's goal for The Parade asks for it in so many words.
- The bill goes on the debt, or out of the wallet once it is settled. On a job flown again nobody asks a second time.

- **Canister Sweep: Rask counts his canisters.** *All four are crushed. Scrap does not pay much, but it pays.*
  - "Four canisters, Rask. As ordered." *I can count. Back to couch fourteen.*
  - "Your cellar smells like your armpits, Rask." *Does it? Then I'll air it. And your blanket goes to couch nine.*
  - nothing said *No complaints? Are you ill?*
    - further: "All right, sorry. It smells lovely." *Too late. Nine's already snoring in it.* He thinks: "It was a good blanket. It only had one hole."
    - further: "Give nine your perfume while you’re at it." *Good point. The pillow goes, too.* He thinks: "I had a pillow?"
    - further: nothing said He thinks: "It was a good blanket. It only had one hole."
- **Saw Brothers: the last of the three, on his way out.** *Okay, okay! We're going! It was a lousy rig anyway!*
  - "Go home, boys. Nobody else gets hurt today." *He's nice! Can we keep him?*
  - "Three brothers, and not one brain between you!" *We do so! It's Benno's week!*
  - nothing said *He's not saying anything! That's worse! Go, go!*
- **Repo Men: Ma Tally, her cable cut.** *The cable is gone, and so are they. Debt collectors always come back, Host.*
  - "Can we talk about instalments, Ma?" *Gladly. This consultation was one hundred.*
  - "Kiss my exhaust, Ma." *Noted. Your arrears have been increased accordingly. We will see you on your next statement.*
  - nothing said *Silence. There is no fee for that. I regret it.*
    - further: "Sorry. That slipped out." *Apologies are fifty.*
    - further: "And when you’re done, the other nozzle." *I have laughed. That has not happened since the second audit. The entry is struck.*
    - further: nothing said He thinks: "500 ☉ for four words. I should learn to shut up. I won’t."
- **Wall Run: the President’s wall, which listens.** *Over the wall, and gone. Forty people the regime will never count.*
  - "Forty people. Not bad for one night." *One of them is waving at us, Host. I am waving back with the landing light.*
  - "Nice wall. Has nobody told him you can just fly round it?" *The wall has microphones, Host. It has just sent us a fine. 300 ☉, for the joke.*
  - nothing said *Very wise, Host. The wall has microphones.*
    - further: "Hey, wall! That was a joke!" *The wall does not take apologies, Host. Only coins.*
    - further: "It’s ugly, too. And it’s crooked." *Another 300 ☉, Host. It hears very well.*
    - further: nothing said
- **Stickney Grand: Perihelion, who meant to lap the Host.** *In the first three. Lanes Watch has our name now, Host. That is the biggest show in the lanes. I am not sure I like that.*
  - "Good race, Perihelion." *It was. For me.*
  - "Hey, Perihelion! Weren’t you going to lap me?" *Was that you out there? I took you for debris.*
  - nothing said *Speechless. They usually are.*
- **Pilot Episode: Pim’s new plates have held.** *Red Ledger is down, and all of Jupiter's lanes watched it. They will want a second episode, Host.*
  - "That’s a good weld, Pim." *I know. Say it again, though.*
  - "Pim, were you drunk when you welded that?" *I'm fifteen. And that was your seat heater you just lost.*
  - nothing said *What? Say something. Is it crooked? It's not crooked.*
    - further: "All right! It’s a beautiful weld!" *Fine. You get the low setting.*
    - further: "A rat with a lighter welds better." *And there goes your cushion.* He thinks: "My arse is freezing. It’s a good weld, too."
    - further: nothing said He thinks: "My arse is freezing. It’s a good weld, too."
- **Valhalla Sprint: the show has cut Nicole’s talk out of the recording, and asked for it.** *Six coils, and inside the time. Somebody at the Ministry has asked for the recording, Host. Only the part where I talk.*
  - "I like it when you talk, Nicole." *Thank you, Host. Nobody has said that to me before. I would know.*
  - "Nicole, can you shut up for one minute?" *Yes, Host. Starting now.* He thinks: "She’s really doing it. God, it’s quiet in here."
  - nothing said He thinks: "What does the Ministry want with her voice?"
    - further: "Nicole? I didn’t mean it." *Twenty seconds, Host. You did not last long.*
    - further: "Can you do that all day?" *Forty seconds left, Host.*
    - further: nothing said *Twenty seconds, Host. You did not last long.*
- **Sponsor Night: Bellamy Crisp in the galley, a can in his hand.** *Host! Bellamy Crisp, Colateral Cola! Taste the win! Everybody watched the Jack thing!*
  - "An honor, Mister Crisp." *It is! For you! Ha!*
  - "Taste the win? It tastes like brake fluid." *Ha! Love it! Two hundred off your fee! Say it again and it's four!*
  - nothing said *Speechless! That's what one can does! Write that down, somebody!*
    - further: "It grows on you." *Like mold! Ha! That goes on the can!*
    - further: "Old brake fluid." *Nobody says that to me! Nobody! I like you! You get it back, and four hundred on top!*
    - further: nothing said
- **Office Hours: the Commissioner, whom the Host likes on sight; there is no rude answer here, only a clumsy one.** *Oh, don't mind the face. It's my ninth. I liked the seventh better, but you know how it is.*
  - "I haven’t seen the seventh. The ninth is doing fine." *Oh! That goes in my file. Not yours. Mine.* He thinks: "Behave. Just this once, behave."
  - "And what do you do with the old ones?" *Stamped and filed, dear Host. The fourth still has my scarf.*
  - nothing said *You're staring, Host. Don't stop.*
- **The invitation to a trial nobody had mentioned.** *Host! Contender! Form one hundred: an invitation to your Final Trial, at the Ninth Planet. Bring your lovely computer!*
  - "Thank you, Commissioner." *Manners! In a Contender! I must sit down.*
  - "Another trial? You said four!" *And you passed all four! The Final Trial comes after the last one. It's on the back of the form.*
  - nothing said *Silence counts as yes. There's a box for it.*
- **Geyser Field: Admiral Vey and his medal. Nobody is left in him to be insulted.** *Do you know, they cheered? On Earth. The Memorial Games, they called it. I got a medal. I have it somewhere. I have had it in forty bodies.*
  - "Thank you, Admiral. That’s all I needed." *For what? What did I say?*
  - "Shove your medal, you old butcher." *Quite so. Carry on, Lieutenant.* He thinks: "He didn’t even hear it. That’s worse."
  - nothing said *You may sit down, Lieutenant. You all just stand there. All of you. Always.*
- **The Parade: the President. The one place where the board asks the Host to keep his mouth shut, and pays for it.** *What a ship. Very old. I like old things. I am one thousand years young. Never been better.*
  - "Thank you, Mister President." *Everybody thanks me. All day. It's a lot of thanks. Never enough.*
  - "Never been better? I’ve seen fresher corpses." *Somebody said something. Nobody says something. A thousand coins. I'm very generous.*
  - nothing said *Says nothing. Very smart. Give him five hundred. Not me. Somebody give him five hundred.*
    - further: "I said you look fresh." *Very fresh. Everybody says so. The thousand stays.*
    - further: "And they smelled better." *Another thousand. I don't even hear it. Perfect ears.*
    - further: nothing said

- **Rask’s office: the plant on the crate, dead for years.** *She wants to take you on. Go. Your debt goes with you, and so does my forty percent.*
  - "Thanks, Rask." *Don't thank me. Pay me.*
  - "Your plant looks like shit. Ever watered it?" *Oh, does it? Then buy me a new one.*
  - nothing said
    - further: "Water would do. The wet stuff." *Water's four coins a liter. Dead is free.*
    - further: "Did it die of the smell?" *She's called Doris. She was. Get out.*
    - further: nothing said
- **Claim Survey: what the Host thinks of the ship, and who feels meant.** *All five are logged. The claim still belongs to Osk. Four hundred coins for us, and forty percent of them for Rask.*
  - "Nice flying, us two." *Thank you, Host. I helped a little. You did not notice.*
  - "What a piece of junk this is." *You do not mean me, Host?*
  - nothing said
    - further: "Not you. The tin around you." *Good. The tin says the same about you.*
    - further: "If the boot fits." *Then you will surely find the brakes without me.*
    - further: nothing said *That was a long silence, Host.*
- **Groove Shoot: what the seat smells of.** *Thirty seconds of us on every screen in the lanes. I have never been famous before. I think. They want us on Callisto next, with the gun.*
  - "You’re famous now, Nicole." *Then somebody should have washed the hull.*
  - "The seat pinches, and it stinks of the last one in here." *The last one was you, Host.*
  - nothing said
    - further: "Then he should have washed." *He had no time for it. He lived nineteen minutes.*
    - further: "It’s a flying dustbin." *The dustbin has kept you alive all morning, Host. It would like a thank-you.*
    - further: nothing said
- **Sponsor Night: the first breath of Patience’s galley.** *Boots off my table. We have a guest.*
  - "Cozy, your place." *It's a kitchen.*
  - "God, it stinks in here. Somebody should air the place." *It's a spaceship. Which window?*
  - nothing said *I can see your nose. Not a word.*
    - further: "Ever heard of air filters?" *Air filters. Twenty years, and nobody thought of that.*
    - further: "The hatch would do." *After you.*
    - further: nothing said He thinks: "It’s the socks. It has to be the socks."
- **The Parade’s end: the Host awake on the Ministry’s ship, and it is clean there.** *Oi. That's you. Ugly.*
  - "Hey, Pim. Good to see you." *Yeah, yeah. Don't cry on the glass.*
  - "It’s nice here! The last place was a dump, and it stank." *That was you. The cellar just caught it.*
  - nothing said *You can talk, you know. That one's your own mouth.*
    - further: "Smell that! Soap!" *They wash you on Tuesdays. With a hose.*
    - further: "I’m never lying on that mattress again." *You won't. The next one's already lying on it.*
    - further: nothing said
- **Ore Barge: Rask has just sold the Host’s debt over the comm.** *The barge is out of the crater, and its ore with it. That is our first real escort, Host.*
  - "We did well, Nicole." *We did, Host. You only hit the barge once.*
  - "Rask sold me. Like an old sofa." *A sofa brings more, Host. I looked it up.*
  - nothing said
    - further: "What does he get for you?" *He sold me for scrap once. By the kilo.*
    - further: "I’m in better condition than any sofa." *A sofa lasts longer than two days, Host.*
    - further: nothing said
- **Flux Tube Race: Perihelion has looked at the Host for a whole lap.** *In the first two, through the static. Perihelion was not pleased, Host. He looked at us the whole last lap.*
  - "What’s his problem?" *You are still alive, Host. He is not used to that.*
  - "Hey, Perihelion! Take a picture!" *I did. My mechanics needed a laugh.*
  - nothing said
- **Qualifying Heat: the Host’s name on a can of Colateral Cola.** *Qualified. The Circuit has our name on a can now, Host.*
  - "Do we get one for free?" *Four coins, Host. You get no discount. I asked.*
  - "Great. My name on a can of piss." *It is a special edition, Host.*
  - nothing said
- **Plume Yacht: Crisp, who has just been shot at in earnest.** *Real raiders! Real explosions! Nobody could have planned that. Well. Somebody could have. Ha!*
  - "As long as nobody got hurt." *Three actors did! They're insured! Not by us!*
  - "You nearly got us killed, you clown!" *A clown! Kids love clowns! Somebody get me a red nose!*
  - nothing said
    - further: "You should have heard yourself scream." *Did the camera get it? Tell me the camera got it.*
    - further: "And your yacht’s ugly." *That yacht has won prizes! I gave them to her myself!*
    - further: nothing said
- **The Sweep: Spare, who looks like the Host and thinks like him.** *Thanks, Host. You fly like me. I mean, I fly like you. You know what I mean.*
  - "Any time." *Not Tuesdays. Tuesdays I sleep in.*
  - "I had no idea my nose looks like that." *On me it looks better. Ask anyone.*
  - nothing said *Yeah. I never know what to say either.*
    - further: "You’re just jealous." *Jealous of you? I am you. With better hair.*
    - further: "Your boots stink, too." *They're your boots.*
    - further: nothing said
- **Granary: the settlers’ letters, carried for nothing. His mouth is wrong here, and he knows it.** *Every letter aboard. Their brochures sell the President’s Planet, Host: blue seas, a gentle sun, and its coordinates. They are my course. The dark mass.*
  - "At least we took the letters for free." *You grumbled about it all the way, Host.*
  - "Who buys a beach from a brochure? Idiots." *People with nowhere else to go, Host.* He thinks: "Right. That was shitty of me."
  - nothing said
- **Pest Control: Kesh’s job, and what the Host thinks of rats.** *Rats in the old gallery under the terrace. Vent it. Gently, the valves are older than me, and they stick.*
  - "Consider them gone." *They're gone when they're gone. Off you go.*
  - "Rats? Rats are disgusting." *Shut it. Nobody likes rats. Do the job.*
  - nothing said *You've gone pale. How sweet.*
    - further: "And if one of them looks like Rask?" *Then shoot that one first.*
    - further: "Do I get danger money?" *They're as big as your boot. You're in a fighter.*
    - further: nothing said He thinks: "Those little hands. Ugh."
- **The Parade: the Host’s first steps into the Ballroom, and he is impressed in spite of himself.** *Welcome to the Ballroom, Host! Isn't it something?*
  - "It’s beautiful, Commissioner." *It is. Do mind the carpet. It outranks us both.*
  - "Wow. Are there salmon canapés? Bet there are. But first, champagne." *Tray on the left! The salmon is printed, the champagne is real. Take two.*
  - nothing said He thinks: "My boots are leaving marks on the marble."
    - further: "Two? I’ll take the tray." *Host! Put one in my sleeve.*
    - further: "These go in my pocket. For Pim." *I saw nothing. I'm very good at that.*
    - further: nothing said He thinks: "One glass here costs more than my old blanket. Tastes better, too."

- **He has a nose, and eyes.** What stinks, looks like shit or was never cleaned disgusts him, and he says so, dryly, wherever he comes in: the plant, the air, the paste, the seat, the ship. In this world that is his misfortune, since he lives in its filthiest corner; and the people who live there have heard it all before and answer drier than he does. Where it is clean he notices at once and is happy as a child. With somebody he likes he finds nothing wrong at all: Yelka's wall is damp and her chair wobbles, and he likes it there.
- **He talks as it comes, by default.** He has no wish to please anybody: short, rude, slang, swearing, never a polite phrase out of habit. Most people are put out at first and say so, and he gets told off for it. He behaves only with a good reason: an old woman at her table, a man alone on his birthday, a job that hangs on it; then he can be professional, even courtly.
- **Whom he likes is settled in the first seconds,** and he is simple about it. He likes the Commissioner on sight, finds her sexy, and is suddenly all charm ("For you I’d fill in any form. Which one is it?"). Hedda frightens him a little, and he thinks she has held up well; to her he is cheeky and stays within reach of the door. Rask, the Tallymen, BodyPress and everybody who sells something get the mouth. He can change his mind once he knows somebody, and then says that no more politely.
- **He wants to be seen.** Under the mouth he doubts himself, and he needs to hear that he is somebody: that is why he races, why ratings mean something to him, why praise stops him in mid-sentence and he answers it with a joke. "You're nobody" is the worst thing Rask could have said to him.
- **Tenderness is where he looks for it most.** A hand on his shoulder weighs more than a prize. He would never say so; he thinks it.
- **Wiser afterwards, always.** He turns down an offer, or talks himself out of one, and is annoyed with himself the whole way back (`brood` in `src/campaign/talks.ts`). The regret is his own thought, never somebody's sermon.
- **No loser.** He is a damned good pilot, and he goes through the wall where the others back out: that is what he is known for, and it is his strength and his folly at once. People who know flying say so, seldom and grudgingly. He loves risk and hardly thinks of his own skin. The other Hosts are all sorts, idiots and bad pilots among them; incompetence is the commonest trouble, as in life. In the end he makes it, and by what he is: he flies, and he does not shut up when it counts.
- **A good man when it matters.** With the weak, the old and the lost he puts the mouth away without being asked (Yelka, Abel, the clone of Automatic Renewal). He helps, and makes little of it.

### How people meet, and the Host's temper

- **Nobody is known before the name has fallen.** The Host asks, or they say it themselves, or somebody else names them; until then the caption says what he sees ("The fat man", "The girl", `STRANGERS` in `src/music/lines.ts`). A new character gets a line in which the name falls before it stands beside any line.
- **He is in a foul mood, and he has every reason.** He wakes without a memory, a cable in his neck, owned by a stranger. In the prologue and chapter 1 he likes nobody, says so, and gives in to nothing: he insults Rask, trusts no one, asks why nobody asks him. No jokes with them, no thanks.
- **It thaws by deeds, one person at a time,** never by itself: Pim first (she gives the wreck a name), then Hedda (her table), then those he helps. Rask never. From Patience's galley on he can be kind; what stays is his dry tongue.

### How each of them talks

One rule each, held to in every language; a line that anyone else could say is rewritten.

- **Nicole (the campaign's):** whole sentences without contractions ("I have", never "I've"), calls him Host, never flirts. **Nicole (the Ministry's variant):** pet names; "darling" and its like are hers alone. The one other who says such a word is Velvet, a machine with a phrase out of its box.
- **Rask:** loud, short, everything is a price. **Pim:** slang, "nicked", "mint", never sentimental without taking it back. **Hedda:** the fewest words of all, no adverts, no explanations. **Kesh:** says "I", dry, unimpressed, no pet names.
- **Ma Tally:** a statement read out, "please", no contractions. **Quill:** exclamation marks, forms, congratulations. **Crisp:** taglines, everything is a show. **Vey:** old courtesy, loses the thread. **Perihelion:** polite contempt, "scrap". **Jack:** tired, funny. **Spare:** the Host's own humour, quieter.
- **What is known about Perihelion stays exact:** in eleven years he has not lost a clone, until the Ninth.

### How a chapter begins

A chapter begins with a scene of its own before its first job there (`OPENINGS` in `src/campaign/missions.ts`): ten to twenty seconds at its place, seen from outside (`src/view/film.ts`), in which one thing happens to somebody there and which leads into the job. Each has to answer three questions: why now, what is different afterwards, and does somebody who has read nothing understand it? The camera stands still while something happens and cuts hard to the next picture; it moves only where the move itself tells something (from the strokes on a wall to the man who drew them, past somebody to what she did not look at), never to look lively. Never a lecture: nobody explains the place or the plot. Nothing is flown and nothing can be missed; Enter (A, a tap on the panel) cuts it short. It plays once, and from then on it can be watched again from the star map, at its place. Light and dark carry it: a shape known by its edges first, one leading color, and no picture that goes black. Built: chapter 1 (Not Important, `src/world/weldbay.ts`): Pim welds at the Host's ship at night. Behind her a cover comes off the hull, drifts past and knocks her lamp out. She turns round. **PIM**: That wasn't important. The lamp comes back askew, on the bare place the cover left, and the picture goes past her to it: older paint, off-white, a blue stripe, an emblem with five stars. **PIM**: I think. The Host sees here first what Pim grinds free in chapter 3 (Scout Two). Chapter 2 (Again, `src/world/claimhut.ts`): on Vesta somebody's ship hangs over a derrick, and one leg after the other is cut through. In the hut behind, from thirteen strokes of chalk on the wall, one for every rig he lost, to Osk the miner, who drinks his coffee with his back to the window. The derrick is torn off and gone. He turns round. **OSK**: … Again? He drinks. **OSK**: Kroll? Osk. They took another one. Send me your gunner. The gunner is the Host: the chapter's jobs save his claim, dig the ore for a new rig and keep the thieves off the last one he has, and at the end of Saw Brothers he says: Huh. Still there. Chapter 3 (One of Ours, `src/world/stall.ts`): a stall in the market's gallery of Occator. A dealer files the number off a Navy laser, from the last digit on, until somebody stands in his light. The word NAVY is all that is left of it, and over it stands a Navy officer, the one of the cutter Restraint. **OFFICER**: Is that laser one of ours? The dealer looks up, looks down at the word, and shakes his head. **OFFICER**: Good. The picture goes from one gun on the rack with a bright place where its number was to the whole rack of them, and the two at the counter. **OFFICER**: How much? The file goes on. The Host comes here for a gun, and has seen where the guns come from. Chapter 4 (Night Shift, `src/world/printroom.ts`): the racers' print room at Stickney at night, one clone printer for every pilot of the Stickney Grand along the wall, each with a screen that says how many clones it has printed: VASQUEZ 212, MOTH 340, KADE 96, DRAY 158. All of them are at work. Moth's lets off its vapor, and its screen goes to 341. The last printer stands dark under a sheet. The cleaner draws the sheet aside and dusts the screen: PERIHELION, 0. She lets the sheet fall. Nobody says a word. The chapter's first job is the race against him, and Hedda's word on the way there (He's never died. Not once.) says what the Host has just seen. Chapter 5 (From the Left, `src/world/holdup.ts`): an ice tug rides low over Valhalla's ice, Jupiter behind it. A raider slides in from the right, shoots into the ice before its bow and stops nose to window with it. A cut, and the picture before was somebody's: *Lanes Watch*'s camera drone hangs there, ON AIR. **LANES WATCH**: Could you do that again? From the left? The raider turns its nose to the drone, and does it again, from the left. In the tug's window the pilot waves. **LANES WATCH**: Lovely. Next week we have somebody who shoots back. The drone's light goes out. The Host is next week's show, and knows before the first duel what the show makes of both sides. Chapter 6 (The Last Green One, `src/world/tanker.ts`): the bridge of an ice tanker on Europa. The badge on the pilot's chest turns from green to yellow to red. He looks down at it, takes it off and drops it into a bucket, on top of all the other red ones, reaches into the carton beside it (DOSE BADGES, 100 PIECES, 1 BADGE = 1 YEAR) and takes out the last green one. He puts it on. It turns yellow. He looks out at Jupiter. **TANKER 3**: Kroll? This pilot of yours. How fast is he? The Host flies this tanker's cover through the belt, and has seen what the dose is and who pays for a slow trip. Chapter 7 (Dinner, `src/world/dinner.ts`): on the shore of a lava lake on Io a sulfur miner in his suit holds a tin over the lava on a long pole. He draws it in and opens it: black. It lands on a heap of black tins. Behind him stands the board of the miners' race, RACE TODAY, with coins lying by every name but the last. He takes out one coin and lays it beside LOT 7731, 40:1. Then he hangs the next tin over the lava. Nobody says a word. The Host flies that race next, and knows that somebody has bet his dinner on him. Chapter 8 (Six Thousand, `src/world/notice.ts`): an old man at a table in an old hull, before a screen with his own wanted notice; on the wall behind him hang the earlier ones, 150, 400, 900, each sum higher than the last. HOLLOW JACK, 5,000. It goes up to 6,000. He looks round for somebody to show it to. There is an empty chair. So he lays his hand on the helmet that lies on the table, turns it until its visor faces the screen, and says to it: *Look at that. Six thousand. And you always said I'd come to nothing.* The Host flies for that sum next, and has seen who is behind it; that it is his own Host he talks to, forty years dead, Jack tells only when he is shot down. Chapter 9 (Vacant, `src/world/vacant.ts`): the wall of drivers at Colateral Cola's Circuit, gold frames on wine lacquer. A sign painter rolls white over a driver's face, the eyes last, and letters VACANT on it. Beside it hangs a new portrait, a helmet with the visor shut, its name still running: LOT 7731. She takes the lid for her pot of white, holds it over the pot, looks at the new one, and puts the lid aside again. Nobody says a word. The Host flies in that field next, and has seen what the wall does with whoever leaves it. Chapter 10 (Without the Mother, `src/world/rehearsal.ts`): the lounge of Crisp's yacht, Saturn in the window. Two hired bandits in costume suits rehearse being shot. One lies dead on the carpet and looks at his watch; the other is still falling, stiff as a board, as slowly as anything falls over Enceladus. **BANDIT 2**: Mother? Is that you... Mother? **BANDIT 2**: It's getting so cold, Mother. So... very... cold. He lands, and lifts off once more. **BELLAMY CRISP**: Lovely. Now without the mother. The last picture is the call sheet: RAID ON THE YACHT, BANDITS: 2, ACTORS, HERO: LOT 7731, NOBODY GETS HURT. The Host knows the raid is played, and by whom, so the first real shot surprises him as much as it does Crisp. Chapter 11 (One Page, `src/world/onepage.ts`): the grey ship from inside, over the line between Iapetus's dark face and its bright one; it is Commissioner Quill's. Walls of drawers, a file for everybody, some as thick as bricks. She opens the one that says HOST: one page. NAME: unknown. BORN: presumably. DIED: often. She turns it over. The back is empty. She takes her stamp, and stamps VISIT on it. Nobody says a word. The Host learns who has been following him and that the Ministry knows as little of him as he does; her visit is what the stamp says. Chapter 12 (Sold Out, `src/world/soldout.ts`): grandstand C at the Ring Trials, full to the last place, roaring. One man in the front row bites into a sandwich. The roar is cut off in the middle: a loudspeaker was tested. From behind, the others are cardboard, SPECTATOR stenciled on their backs. The last one stands beside him, turned to him, and holds up a sign: LOT 7731. He looks at it. Then he lays the sandwich down and turns it to the track. The Host learns that nobody comes to the trials but the cameras; and that somebody took the trouble all the same. Chapter 13 (The Other Boot, `src/world/otherboot.ts`): the sill of the Loose's door in Verona Rupes. One stands on watch; a newcomer sits on a crate, a boot on his left foot and none on his right. Both look up. His other boot came off at the cliff's edge, 1.8 km up, three and a half minutes ago, and Miranda pulls gently: it goes by at 17 m/s, and on down, and they look after it for a long time. The one on watch looks at the foot. Beside the door stands a rack of odd boots; he takes one off its hook and gives it to him. It does not match. Then the next one falls by. The Host learns how one gets in there, how deep it is, and that the Loose take in whoever comes as they come. Chapter 14 (Roll Call, `src/world/rollcall.ts`): the hall of the Memorial Station on Triton, forty chairs, one old man in dress uniform at the lectern. *Vey, Corwin. The thirty-eighth.* He waits, nods, ticks it off. *Vey, Corwin. The thirty-ninth.* A card stands on every chair, and on every card is his own name: they are the bodies he has had. One chair he has taken out of the first row and set beside the lectern. *Vey, Corwin. The fortieth.* He looks at the chair. Nobody. Then he straightens. *Present.* The Host learns that the man who gave the order at the world ship mourns nobody there but himself, and that he is not well. Chapter 15 (No Reply, `src/world/lastpost.ts`): the post counter of Last Light on Pluto. A clerk stamps a letter, *For Grandpa, 12 Beach Road, The Ninth*, and drops it into the sack for the Ninth without looking after it. The sack has no bottom. The letter comes out below and slides onto a heap as high as she is. Then she turns round to the pigeonholes of what has come in: Haumea, Eris, Triton, Lantern and Granary have letters in them. She puts her hand into the one that says The Ninth, as she does every day, and looks at the dust on her fingers. She stamps the next one, *For Mum, 3 Lagoon Lane*. The Host learns that nobody has ever written back from where the course leads. Chapter 16 (Change of Shift, `src/world/shift.ts`): the depot in Haumea's ring. The keeper hands over to the next one, and the next one is himself, thirty years younger, printed an hour ago. **KEEPER 3**: *Key. The lock sticks, so hit it. Cup. There's only the one.* **KEEPER 4**: *And the fuel?* The needle lies on its pin. **KEEPER 3**: *One load left. Whoever wins tonight gets it.* He lies down on the print bed; PRINT / TAKE BACK stands on its side. **KEEPER 4**: *How long were you here?* **KEEPER 3**: *Thirty years. The coffee never got any better.* The ring runs along the bed. The young one stands where the old one stood, and drinks, and the bed is empty. The Host learns what the race is for, and what becomes of a clone that does its duty. Chapter 17 (Sea View, `src/world/seaview.ts`): the settlers' waiting room at Lantern, two of eight folding chairs taken, a window onto nothing. Walt holds the brochure up against it. **ADA**: *Higher. A bit to the left. There.* The printed sun lies in the ring somebody drew on the glass, where the Ninth is. **WALT**: *That's the sun, then.* He throws a coin into the box between them, SUN 1 COIN, and a heat lamp shines on their faces. **ADA**: *What do I tell them?* **WALT**: *That it's lovely.* She writes on the brochure's back: *It is lovely here. The sun is out. Do come soon.* Beside the empty chairs stands a tray, LETTERS HOME, full of the same brochures. The coin is used up, and they sit in the dark. The Host is the one who comes for the letters, and knows what is in them. Chapter 18 (The Sea, `src/world/ninth.ts`): the Ninth. Patience comes in over the hole's disk, very small. **PIM**: *So where is the sea?* The picture rides along behind her bridge, the hole over her bow. **HEDDA**: *There is no sea, Pim. Look at it.* A block of the Feeders' ice falls past and goes up as a spark: that is what shines here. Then Patience from ahead, nothing behind her but the dark. **PIM**: *But we've got mail for here.* Chapter 19 (One More for Dinner, `src/world/cover.ts`): the President's Ballroom, empty. A waiter squeezes a ninth cover in at a table for eight, measures its gap with a rule and moves the knife by a hair. Every plate has a card with a name, printed for tonight. The ninth he takes out of his jacket: OUR NEW HOST, yellowed, creased, a glass's ring on it. He sets it on the plate and goes. The chair behind it is from the kitchen. There has always been a new Host, and nobody has ever needed his name.

### Every scene answers "so what?"

Before a scene, a line or a turn goes in, and whenever one is changed, three questions are put to it: **Why now?** What the Host just did or lost makes it happen ("therefore" or "but", never "and then"). **What does it change?** After it somebody wants, knows, owes or has lost something they did not before. **Does the player get it** who has read none of these pages? What cannot answer is given an answer or taken out. The thread that holds it together, said aloud at each stage:

| When | What the player knows then |
|---|---|
| The cellar, the first dock | He owes 25,000 and lies in a cellar until it is paid. |
| After the first shift | Working it off takes 417 shifts like this one. The only other way out is the Games: whoever they take is free of the debt (Pim). |
| Chapter 2 | He can do something that matters to somebody: Osk's last rig stands. |
| Chapter 3 | Out here he needs a real gun; it costs him his debt being sold to worse people. His ship is not what Rask sold him. |
| The Stickney Grand | Three things get him into the Games: rank, sponsor, trial. The Games watch this race. |
| Valhalla Sprint | Somebody at the Ministry wants the recording, and only the part where Nicole talks. |
| Swing Shift | The sponsor: one of three. |
| Enceladus, Iapetus | Somebody who should know warns him off, and tries to keep the next recording from him. |
| Miranda, Triton, Pluto | The way to the Ninth takes a drive that comes back, the truth about who fired, and the Feeders' papers. |
| The deal | The guns are on Patience: signing lets her go. |

### The opening: Lot 7731 (built, Cold Boot)

**First the Host's own eyes** (built, `awake` in `src/campaign/missions.ts`, `cellar` in `src/campaign/talks.ts`, `src/world/cellar.ts`). The Host is a man on a bunk before he is a clone in a cockpit: the player has to know whose debt this is. He is not meant to be awake; the link did not hold. Five answers and the lever is thrown, by Enter alone in a few seconds. The cellar is what the Host deck of the last scene is not: hewn rock, old mattresses, screens that say what each sleeper owes.

*Black. A heartbeat. Two voices close by.*

**RASK** *(in the room)*: Damn. This one's still here.

**PIM**: The link didn't hold.

**RASK**: Then do it again.

*The eyes open, shut, open. A low cellar, a swaying tube, others asleep; Rask far too close, Pim at the foot of the couch beside a box with a lever. The Host picks what he asks:*

- *Who are you, you fat bastard?* **RASK**: Easy now. You belong to me till your debts are paid. And it's Mister Rask to you.
- *Where are my trousers?* **RASK**: Sold. Eight coins.
- *Let me out of here.* **PIM**: They never wake up. Why is this one awake?

*The name has fallen. Then:*

- *What debts? I can't remember a thing.* **RASK**: The first link always burns something off. A birthday, a street. With you it took the lot. Bad luck. Don't look at me like that.
- *And who is the girl?* **PIM**: Pim. I weld. Hold still, there's a wire in your neck.

*Then, one after the other:*

- *Oh, shit. Seriously? Is that normal? Does everybody get that?* **PIM**: No. Everybody loses a bit. All of it? That's never happened to us before.
- *I think it’s because this place is filthy. Did you disinfect anything at all?* **RASK**: Disinfecting costs extra. Couch fourteen. You owe me twenty-five thousand.

*And last:*

- *And if I don't pay?* **RASK**: Then you stay.
- *What for?* **RASK**: For this.

*The lever comes down. White. The link boots.*

From here quick to the flying: Rask's word, the Host's protest, Rask's answer and what the Host thinks of it, Nicole and one crash, and the hull is the Host's to fly well within a minute of the lever; Rask calls it up to the depot while it already flies. The crash leaves the first question nobody answers: a second voice under the static, clean, calling a ship that is not this one (twists 1, 2 and 6 begin here; Practice Log and Scout Two pay it off). What the Host has to learn besides (the deal, Pim, the link, the missing name, Nicole's restarts) comes in two sentences at the bay and in flight in the first jobs.

*The link boots into the hull in rack 7731 ("Establishing live link to clone 0031…"). Outside, under floodlights on lattice masts, racks of dead fighters run to the crater's wall, row after row.*

**RASK** *(comm, warm, much too loud)*: Rise and shine, Host! Worst hull in the yard. On credit.

**THE HOST** *(text, like everything he says)*: Hey! What have you done to me? Why am I in here?

**RASK**: You'll get used to it. You've got debts without end. And you're nobody.

*The music stops. What he thinks stands alone in the middle of the picture, in italics:*

**THE HOST** *(a thought)*: I’m nobody? Then who am I? What is going on here? And how do I get out of this shit?

*This is the question the whole campaign answers, and it is asked before he flies a meter: Pim names the way out after Lamplighter, and he makes up his mind there.*

**NICOLE** *(salvage)*: Hello. I am Nicole, your personal flight

*NAVIGATION UNIT · MEMORY FAULT · REBOOTING: the picture torn, her voice cut off, a falling tone. Under the static, a woman's voice, clean, not through the salvaged board:*

**A VOICE**: Scout Two, hold your course—

**NICOLE**: Hello. I am Nicole. Did I just say something? Forget it. I did.

*The approach counts from here: the bay's mark is up, and the Host flies while the rest is said.*

**RASK**: Junk computer. Talks in its sleep. Out of that rack. Bay three, the one with the lights.

**NICOLE**: The depot is at the end of the lane, the station with the lights. Point the nose at it, then open up the drive.

*On a keyboard and mouse:*

**NICOLE**: Your mouse pointer turns your nose. Center it to fly straight on.

*Out of the rack and down the lane. Once the cracked bell gives no more:*

**NICOLE**: Eighty is all the cracked bell gives, Host.

**NICOLE** *(the depot close enough)*: Close enough. Brake now. Hold the brake, and I will turn us around and burn against our drift.

*Whenever the hull flies at the door or anything solid, under 6 s from it:*

**NICOLE**: Brake now!

*A clone lost between the rack and the pad wakes in the rack again:*

**NICOLE**: New clone. Same lane. Slower this time.

*The first clone the campaign loses, wherever it is lost, gets its own words, once (no grumble beside them):*

**NICOLE**: That was us. You felt it. I am sorry.

**RASK** *(while he holds the debt)*: Dying's free. The next clone isn't.

*The next link says the next number: "Establishing live link to clone 0032…".*

**NICOLE** *(at the bay)*: Bay three. Fly in slowly and bring us down over the round pad. Then hold still.

*Still in the bay half a minute later:*

**NICOLE**: Over the pad, let go of the stick, hold the brake.

*The clamps reach out and draw the hull down onto its pad.*

**RASK** *(hologram)*: Twenty-five thousand coins. I take forty percent till it's paid. Die all you like. Clones cost extra.

**THE HOST** *(text)*: And my name?

**RASK**: It's on the debt you signed. Name, signature, everything. You get the paper when you've paid.

**NICOLE**: I have seen what you signed, Host. There is no name on it. Somebody has cut it out.

*Chapter 1 begins with its scene (Not Important, see "How a chapter begins"): bay 3 at night, an arc flickering at the hull's stern. Pim on a scaffold in her pressure suit, welding. Behind her a cover comes off the hull and drifts past, turning, and she does not see it. It meets her lamp. Dark. She stops, and turns round. The lamp comes back, askew, on what the cover hid: older paint, a blue stripe, five stars.*

**PIM** *(on the comm)*: That wasn’t important.

*The picture goes past her, to what she did not look at.*

**PIM**: I think.

*Lamplighter begins on the pad at once, its brief in flight:*

**RASK**: Six beacons at the rows' ends went dark. Light them before the shift's over.

**NICOLE**: Hold still beside each beacon for three seconds, until it lights.

**RASK**: My welder, Pim. Keep her off your wallet.

**PIM**: Oi! Lot seven thousand whatever! You got Rask's junk computer? Mint. I welded your thrusters, by the way.

*The second beacon lit:*

**NICOLE**: Your clone feels everything, Host, and so do you, on a couch somewhere close by.

*Live Target, in flight from its first word:*

**RASK**: Tourists. They pay to shoot you. Every hit costs you five.

**NICOLE**: Training lasers, Host. They cost us pay, not hull. Slide, and never fly straight.

*The limit stands in the HUD's mark ("hits 0/40"). The 41st hit takes the pay with Rask's "That's forty-one hits. Forty-one! They want their money back. You fly the rest for nothing." On the first hit Nicole calls "Slide! Now!"*

*Canister Sweep:*

**RASK**: Canisters between the rows. The crusher eats them. Bring me four.

**NICOLE**: Fly through a canister to tow it, then drag it to the crusher.

*The first canister in tow:*

**NICOLE**: I have looked at what the yard's other Hosts signed. Every one of them has a name on it. Only yours has a hole.

*The third canister in tow:*

**NICOLE**: Every restart, I wake up new. It does not hurt. I would like to stop doing it.

*First Cut:* **RASK**: "The spoil field's full of rock nobody's cracked. Here's a crate of blasting gel." **NICOLE**: "Set a charge within sixty meters of a rock, get clear, and fly through its glints." Out of charges short of the job, **RASK**: "Another crate. On your debt."

*Docking Lane, the cutter sold and fitted as it begins:* **RASK**: "Patience is coming in through a lane full of junk. Here's a cutter. Twelve hundred, on your debt." **NICOLE**: "Shoot the hulls drifting into her lane before they hit her." Then, in flight, **PIM**: "Cutter's on. Don't point it at me. Or at Rask. Actually, point it at Rask." and **NICOLE**: "The cutter reaches four hundred meters, Host. Get close, and let it cool."

### Nicole in the first missions (salvage voice, built)

Her lines say how a job is flown in a sentence and what it paid, for example: "Hold still beside each beacon for three seconds, until it lights." · "All six are lit. Sixty coins of it go to the debt. Four hundred and sixteen more shifts like this one, Host, and you may leave that cellar." In Rask's office she tells what the clone feels: "He shakes your hand. His is wet. The link carries even that."

The feeds' first ratings paid, she says once what they are for: "Ratings, Host. The feeds watch every job. Enough of them, and bigger jobs open." The map shows the rank with how far the next is ("Local Feed (790/1,200)").

Claim Survey is flown in free drift; after Hedda's brief, in flight: "Hedda wants the autopilot off. The claim office logs our real flight. We drift now: point, burn, brake." In every job of the campaign whose drill switches the autopilot off, the panel shows the autopilot's key, and beside a fight's trigger the keys of what the hull carries (torpedoes and decoys while it holds some, the hook and the overdrive once fitted).

When Pim fits her voice board at Vesta, over the comm while the Host flies Claim Survey's first leg (chapter 2, built): "There. Do you hear that? Whole sentences, and nothing cut off. I have missed them more than I can tell you."

### Pim (built)

**PIM** *(Lamplighter, the thrusters welded)*: Oi! Lot seven thousand whatever! You got Rask's junk computer? Mint. I welded your thrusters, by the way.

**PIM** *(Lamplighter done, after Nicole's four hundred and sixteen more shifts)*: Nobody's ever worked it off. Only way out's the Games. Dogfights, live, whole system watches. Get in, debt's gone. Nobody from here ever did.

**THE HOST** *(a thought)*: Then I’ll be the first. I’m getting out of here.

**PIM** *(later, spray can in hand)*: Magpie. 'Cause everything on you is nicked. I'm putting it on the fin. Don't tell Rask.

**THE HOST** *(a thought)*: She has given the wreck a name. I don’t even have one.

**PIM** *(Vesta)*: Hold still, Nicole. Found you a voice board in Patience's scrap bin. Second-hand, like everything. This'll tickle.

**PIM** *(Practice Log, the Peak Run's prize fitted)*: Real thruster parts, off the prize table! Now you can dodge like a proper fighter. **NICOLE**: "Dodge once, Host, any way you like."

### Hedda (built)

**HEDDA** *(Rask's office, in the flesh)*: Captain Kroll, Patience. I need a gunner, and the welder comes too. Your gun's a joke. You'll do.

**HEDDA** *(the launch ring, in flight)*: Launch ring to Vesta, coming up. Gel for everyone. Yours is three years past its date. **NICOLE**: "It will hurt, Host. Or hold the self-destruct: a fresh clone after the ring, two thousand on the debt."

**HEDDA** *(Vesta, back in the cockpit after the galley)*: Vesta. Rheasilvia. Somebody steals the miners' rigs down there, one after the other. They want a gunner. I said I've got one, sort of.

Her briefs of chapter 2 and 3, each said in flight as the job begins: "Osk's claim first. Fly his five buoys in order, and the office logs it as his. If you don't, the thieves file it tonight." · "Osk can't pay for a new rig till his ore's out. Forty loads. He's got one rig left. You hit it, you pay for it." · "They're back, for Osk's last rig. Three brothers with a saw. Shoot two and the third one runs." · "The miners' kids fly a race. Osk put up thruster parts for a prize. He won't just give you them. Win, and Pim gets them." · "Ceres. Occator. Past here that cutter gets us killed. You need a real gun, and this is where the Navy sells what it stole. Mind the domes." · "An ore barge out to the launch ring. Scrappers pick off whatever flies alone." · "Tallymen. They don't shoot to kill. They reel you in and sell the parts." · "Forty people in a barge, running from their debts. The President built a wall across the lane so nobody does. Lead them over it."

**HEDDA** *(in Patience's galley over Vesta, looking at the tally under the canopy)*: Don't count the deaths. I stopped at eleven hundred. Counting only makes it worse.

### The Saw Brothers (built)

**SAW** *(three of them, one giggling voice, one of them at the saw at a time)*: Oh look, brothers, a scrap heap with a gun! Hee hee! Keep sawing, it can't hurt us!

**SAW** *(two shot down)*: Okay, okay! We're going! It was a lousy rig anyway!

**NICOLE**: Two down, and the third is running. The rig still stands.

**OSK**: Huh. Still there.

### Occator (built)

**HEDDA**: Ceres. Occator. Past here that cutter gets us killed. You need a real gun, and this is where the Navy sells what it stole. Mind the domes.

**NICOLE**: The market is in the old gallery in the first step of the wall, the one with the orange sign. Fly to its mouth and hold still there, so the dock can take our hull.

**NICOLE** *(docked)*: Every second stall in there sells something with a Navy number filed off. I like this place, Host.

*The Ore Barge begins with the laser fitted; its brief, then in flight:*

**HEDDA**: An ore barge out to the launch ring. Scrappers pick off whatever flies alone.

**NICOLE**: Stay close to the barge. They go for its hull, not for us.

**PIM**: A real laser! Navy surplus, hardly fired. Six thousand. You haven't got six thousand. The dealer takes the rest on your paper. Hold still, I'm fitting it.

**RASK** *(over the comm, from Psyche)*: Rask here. You've got a laser now. I know what a Host thinks the day he gets a gun: shoot Rask, and the debt's gone. So I sold it. You owe the Tallymen now. Debt collectors. Shoot one, and the next one sends you the bill. They paid well. A Host who can fly and doesn't care if he dies is rare. And your body's still in my cellar, on my link. No link, no flying, no money. So be nice to me.

**NICOLE**: The laser talks to me. I can see their drives now, and their names. I have switched on targeting for you, Host. I think I trust you with it.

### The Gullet (chapter 3 on, built)

Kesh's bar in the market gallery of Occator, a dive in a low cave cut into the rock of the wall's first cliff, behind the market's mouth. Once Occator is reached, the star map offers it at Occator, "The Gullet" ("Kesh’s bar in Occator’s market: bets on your time trials, rumors for a drink, and the Pit downstairs."), every time, however often the Host has been there: a visit, never a job, so it pays nothing, never counts as done and leaves the story's next job where it was. The clone climbs out ("Patience lies at Occator’s market. Your clone climbs out and goes down the gallery to the Gullet, Kesh’s bar.") and stands on the guests' side a step behind the stools, Kesh in the flesh behind her counter. The room (built): walls and ceiling lined with the Rockborn's patched plating, girders under the ceiling with cables run between them and hanging slack, a long counter of welded hull plate in red primer with a scratched steel top and a plate welded over a hole in its front, stools before it (one knocked over), three shelves of bottles behind it lit from below, the bar's name THE GULLET in sickly green neon over them, flickering now and then; on one side wall the Rockborn's THE ROCK REMEMBERS in magenta, on the other a Colateral Cola sign, every tube lit, as the brand keeps all its signs; two old screens running the Ministry's propaganda ("A TREMENDOUS WAR", "PRINT. FLY. WIN."); three tables with their stools; a long night's leavings everywhere, dozens of lidded glasses and bottles on the counter, the tables and the floor, some knocked over, full ashtrays, crates of empties stacked by the counter's end and in the corner; the night's drinkers, silent over their drinks: a miner on a stool at the counter, a regular leaning on it with her glass, a hauler at a table, one slumped asleep over another, one lying on the floor by the wall where he went down, one leaning at the wall beside the Ministry's screen, a sole against it; smoke hanging in the light; and past the counter's end, in the floor along the wall, a stair going down to a heavy door under hazard paint, THE PIT over it in red neon, its red light rising out of the stairwell. No sun reaches in; four lamps of its own (the bar's green over the counter, a warm bulb over the tables, the Pit's red, the slogan's magenta) and the neon light it. The music is Occator's calm, the chords of a city at night.

**KESH** *(the first time)*: Welcome to the Gullet. I'm Kesh. Rask's lot, are you? Sit. The first drink's on the house. Nothing after it is.

**KESH** *(every time after)*: Back again. The Gullet always has a stool for a Host with coins.

**How people talk.** Every line is one a person would say to another across a table: they tease, dodge, change the subject, talk about the coffee. Nobody explains what they feel, why they do something or how decent it is, and nobody speaks a rule of this document: that nobody is taken advantage of shows in what happens, never in what is said. A line is read aloud in every language before it goes in; what sounds like a saying or a statement of intent is written again.

**Every text is read by somebody who did not write it.** A new or changed text (a spoken line, a briefing, a sign, a card) goes first in English to a reader who knows nothing of how it came about and strikes whatever is only sound; then its translations go to one who reads each language on its own. A translation has the bite of the original and is fun to read by itself, German above all: a joke that dies in it gets a new one. Both read for these:

1. The first sentence says who and what. No pronoun before its noun, no riddle.
2. No place with fragments after it ("Miranda, a door in the cliff."). A line that paints a picture has a verb.
3. No lists of three for the rhythm.
4. No closing wisdom.
5. An instruction is an imperative.
6. An idiom or a pun is never translated word for word.
7. What the Host owes is „Schulden“ in German, the paper a „Schuldschein“.
8. One word for one thing, everywhere.
9. No thought twice.
10. English strings of participles become main clauses in German.

**Talking back (built, `src/campaign/parlor.ts`).** The Host answers Kesh, one of two or three short answers at a time; she speaks, the Host's words are text. Said once, a thing stays said. Kesh is a widow who likes her own company and picks it herself: she turns the Host down with pleasure, and once, for a good bottle, she does not.

- The first drink: "A drink, then. And thank you." *Manners. We'll cure you of that.* / "On the house? What’s wrong with it?" *It was coolant once. It has improved.* / "And what does the landlady cost?" *More than you owe. And I've seen what you owe.* After that: "I could pay in instalments." *That's what you told Rask. Look how happy he is.* / "I’m told I’m worth it." *Says who? The clone before you? He tipped better.* / "Sorry. That was the clone talking." *It always is. Drink.*
- "How does anybody end up in a hole like this?" *My husband dug this cave. He wanted a bigger one. The rock said no.* "I’m sorry." *Don't be. He owed me money too.* / "And since then?" *Eight months between ore haulers, Host. What do you think people do out here? Knit?* "That sounds lonely." *It's a bar, Host. Happy people drink at home.* / "I’ve got a night free." *Have you now. Come back with a good bottle, and we'll see.*
- With a bottle on the hip: "I brought a good bottle." *Now that's the good stuff. I close at four. And your computer stays outside.* The picture goes black: the next morning. *You snore. Or your clone does. Breakfast is in the green jug. Don't ask.* Nicole: "The link held at full bandwidth all night. I switched myself off. Twice." Asked again: *Don't get greedy, Host. I've got a bar to open in the morning.* But she holds a hand and dances whenever he needs it (see "What the Host needs").
- "What’s that old soak staring at?" *That one sold his own brother's air filter. Twice. Say what you like to him.* "Does your brother know you’re drinking his air?" *He's gone quiet. First time in a year. That drink's on me.* / "I’ve scraped better company off a radiator." *So did his wife. He's still sore about it.* / 'Forget him. He’s not worth the trouble.' *You're too nice for this place. Another one?*

- On a later visit, once the man who stares is known: "Hey, filter salesman! What did you get for your mother?" *Host. Shut it. He's got a gun.* Then "All right, all right. I take it back." *Look at that. He can learn.* Or "Whatever it was, he should have asked for more." *He's laughing. He never laughs. Now he's buying. Drink up before he changes his mind.* Or "Him? He couldn’t hit his own foot." The man shoots him dead, black in the same instant; the next clone opens its eyes, paid for as any print, whatever it wore gone: *Back already? You're still all over my wall.* Nicole: "New clone, Host. The link to the old one broke off in the middle of your joke." He thinks: fuck, he overdid it there; good thing they print him again. The line is in the logbook as his last words. Once a campaign.

**Touching things (built).** A bottle pushed off the counter falls so slowly that everyone watches it: *Go on. We'll both watch it land.* It bounces. The second: *You'll have to throw it. Down here they just float to the floor.* The third the clone throws at the rock: *There you go. Twenty on your tab.* From then on: *Hands on the counter. Where I can see them.* By the man asleep over his table some evenings a full bottle of good spirits stands, and nobody minds who takes it (Nicole: "A full bottle, unattended. I have logged it as found."; with one on the hip already: "You already carry one. Two would clink."); on the other evenings Kesh says: *Let him sleep. He's paid up till Thursday.* Nicole on the can on the counter: "Colateral Cola, still full. Nobody in here is that thirsty.", and on the Ministry's screen: "A tremendous war, it says. It only shows the parts they won. It is a short film."

Then the bar's plate stands in a corner of the picture, "The Gullet", "Kesh’s bar in Occator’s market: bets on your time trials, rumors for a drink, and the Pit downstairs.", her offers, and Leave (Esc); the clone stays as long as the Host likes, its head turned by the keys or a gamepad's stick while the mouse is a pointer for the plate.

**KESH** *(on leaving)*: Mind the steps. The last Host who fell down them got reprinted.

Then the star map again. Her offers on the plate (built):

- **A bet in Kesh's book**, "Bet with Kesh that you beat the gold time. If you do, she pays double": a job done that has a gold time, picked from a list, and a stake of ☉ 100, 250, 500 or 1,000, taken from the wallet at once; one bet at a time ("Done. Your coins, my book. Fly it inside the gold time and I pay you double."). With a bet in the book the plate offers to fly it now ("Fly your bet: …"). The job flown again within its gold time pays the stake back twice ("Gold. Here's double. Don't spend it all on one clone."), flown slower the book keeps it ("Too slow. I keep your stake."), and so it does the moment another job is taken.
- **A rumor for a drink**, ☉ 60 ("Rumors cost a drink. Lean in."): eight rumors, told in order, each opening a job under Rask's counter before its people would trust the Host with it: Occator's and Rheasilvia's smuggling runs, Occator's second bounty, the smuggling runs of Stickney and Valhalla, Rheasilvia's second bounty, Titan's and Europa's smuggling runs. Her word on each stands on the plate ("A Rockborn family on the third step needs cargo nobody counts. I told them you don’t count either." · "The Dowager drinks here on Sundays. Not this Sunday. She owes everyone." · …).
- **Down to the Pit** ("The Pit's downstairs. No licence, no Ministry, no rules. Wave after wave, until your clone stays down."): a night in the Pit is flown over Occator's crater floor round the courier course's fourth beacon ("The Pit, Host. No licence, no Ministry, and one clone tonight. They come in waves. Stay up as long as you can."): wave n brings n fighters, at most five (Gristle, Molar, Nine Lives, Cinder, Ratchet), of skill 0.3 + 0.06 n, at most 0.85, every one against the Host, the next wave the moment the last fighter is down ("Wave 2 · 2 left"); the clone's death ends the night, and back on the map Kesh's purse pays ☉ 150 cash a wave cleared, no cut taken ("The Pit: 4 waves, a new record. 600 ☉ from Kesh’s purse."); the most waves of a night are the Pit's record, on the plate ("A new record in the Pit. They'll be talking about you down there."). Its one clone a night costs no print: its death ends the night.

### Repo Men (built)

*In flight from the first word; 4 s in the harpoon bites:*

**HEDDA**: Tallymen. They don't shoot to kill. They reel you in and sell the parts.

**NICOLE**: Shoot the winch on their tug, or two of them.

**MA TALLY** *(over the comm, even and cool)*: Host of hull seven seven three one. This is Ma Tally, for the Tallymen, holders of your paper. Your account is in arrears under terms you never read. We are taking the collateral. Please hold still. It hurts less.

**THE HOST** *(the cable gone)*: Kiss my exhaust, Ma.

**MA TALLY** *(☉ 500 on the debt)*: Noted. Your arrears have been increased accordingly. We will see you on your next statement.

**THE HOST** *(thinks)*: 500 ☉ for four words. I should learn to shut up. I won’t.

**NICOLE**: The cable is gone, and so are they. Debt collectors always come back, Host.

### Wall Run (built)

**HEDDA**: Forty people in a barge, running from their debts. The President built a wall across the lane so nobody does. Lead them over it.

**NICOLE**: Lead the barge over low, close above the edge. The lights never look down.

**NICOLE** *(seen once)*: They have seen the barge. Once more, and they send the pickets.

**NICOLE** *(through)*: Over the wall, and gone. Forty people the regime will never count.

### Debt Day (chapter 4, built)

**MA TALLY**: Statement of account, hull seven seven three one. Payment in full is now due. We have brought two collectors. Please do not make this expensive.

**NICOLE**: Two collectors in the grooves, one after the other. Shoot both.

**NAVY CUTTER RESTRAINT** *(a clipped, bored officer)*: Tallymen, this is Navy cutter Restraint. That paper has been bought in full, by a party who wishes to remain anonymous. Stand down and clear the lane.

**MA TALLY**: Noted. The account is closed. For now.

**NICOLE**: Bought. By whom? Nobody buys a debt to forgive it, Host.

*In flight at the Groove Shoot:*

**NICOLE**: Three things get you into the Games, Host, and out of that cellar. Rank Contender, a sponsor, and the Ministry’s trial.

*The star map lists the three from then on, each ticked once met: the rank of Contender, a sponsor (Colateral Cola's deal at Swing Shift's end), the Ministry's trial (its invitation on the Verona Drop).*

### Pilot Episode (chapter 5, built)

*Chapter 5 begins with its scene (From the Left, see "How a chapter begins"): an ice tug low over the ice of Valhalla. A raider slides across its bow from the right, one shot into the ice, and stops before its window. The picture was a camera drone's, ON AIR.*

**LANES WATCH** *(through the drone)*: Could you do that again? From the left?

*The raider's nose turns to the drone. Then it does it again, from the left. The tug's pilot waves at the camera.*

**LANES WATCH**: Lovely. Next week we have somebody who shoots back.

*The drone's light goes out. Pilot Episode begins:*

*The Host flies 1.2 km out while Hedda and Pim speak:*

**HEDDA**: Callisto. Lanes Watch has its studio on the ice. You're on their first show.

**PIM**: The Navy yard on Phobos throws out armor like it's nothing. Got you a set for your bare side, fifteen hundred. No more hits counting double on your left. Hold still.

**NICOLE**: We are on air. Lanes Watch wants a duel: us against Red Ledger, a raider with a price on his head. His wingmen hold back.

**NICOLE** *(in the fight)*: One more module from my old storage: the radar. Everything within two and a half kilometers.

**NICOLE**: Red Ledger is down, and all of Jupiter's lanes watched it. They will want a second episode, Host.

### Valhalla Sprint (chapter 5, built)

**NICOLE**: Six coils in a straight line over the ridges. The show has leased them from the Ministry. The clock starts at the first one. Fly through the middle and keep burning. Twenty-six seconds to the last.

**NICOLE** *(too slow)*: Too slow for the show. Back to the start, and once more.

**NICOLE** *(a coil missed)*: We missed a coil. Back to the start, and once more.

**NICOLE**: Six coils, and inside the time. Somebody at the Ministry has asked for the recording, Host. Only the part where I talk.

### Dose (chapter 6, built)

*Before it, the chapter's opening scene (The Last Green One): the tanker's pilot, his badge gone yellow a second time.*

**TANKER 3**: Kroll? This pilot of yours. How fast is he?

*The Host flies 1.2 km out while Hedda and Pim speak:*

**HEDDA**: Europa. An ice tanker climbs out through the radiation belt. Up there, a clone's dose fills fast.

**PIM**: Tug yard back at Callisto strips radiators off wrecks. Got you a set, first grade, a thousand. Your laser cools quicker. Still a fin short, mind. Can't weld on what isn't there.

**NICOLE**: Keep the Loose off the tanker, and keep us low when you can.

**NICOLE** *(in flight)*: One more module from my old storage: my threat warnings. A tail, a lock, a torpedo.

**NICOLE** *(at three quarters)*: Three quarters of the dose, Host. Get us low, or into the ice.

**NICOLE** *(the dose full)*: The dose is full. This clone has had more than a body can take. The next one goes again.

**NICOLE**: The tanker is through the belt. Our clone will feel this dose for the rest of its short life, Host. So will you.

### Under the Lineae (chapter 6, built)

**HEDDA**: The old frequency's coming from a station down in the Crack. Mind the walls.

**NICOLE**: The old frequency, from down in the Crack, at the science station on its floor. Eight hundred meters of ice on either side, two hundred between the walls. Take us down slowly, and hold us over its dish.

**ECHO 4**: This is Nicole Aster, navigator of the PAAA 01. If anyone finds this voice, it is a copy. The real one has gone somewhere better.

**NICOLE**: Nicole Aster. Navigator. That is my name, Host. And I am the copy she meant.

### Blackout (chapter 7, built)

*First the miners' torpedo tube, tried at once on a drone 600 m ahead:*

**PIM**: A torpedo tube off the miners, two thousand, under your belly. One fish per clone.

**NICOLE**: Our first torpedo, Host. Lock on to the drone and fire.

**PIM**: Miner's tuning on your drive bell, a thousand. It pushes a bit past stock now. Don't tell the Games' inspectors.

**HEDDA**: A sulfur freighter out through the flux tube. The static scrambles computers. Two thousand.

**NICOLE**: Stay with the freighter. I will keep talking as long as I can.

*Four seconds before the tube's static cuts the link, the old frequency comes through it, and the cut takes the rest of the line from the Host (the clone it loses hears it to its end; Spare quotes it at Enceladus):*

**ECHO 5**: Our route dives past the dark mass, burns at the bottom of its well, and leaves. Nobody has ever gone so fast.

*(The link cuts. White. LINK LOST.)*

**NICOLE**: The link is up. A new clone, Host, printed on Patience. I lost the last one in the tube. I do not know what happened to it.

**HEDDA**: Found the Magpie adrift past the tube. Canopy open. Cockpit empty. No body.

**NICOLE**: Two hours are missing from my logs, Host. And I cannot find our clone.

### One fin in the air (built)

As long as the hull lacks its left fin, the air drags its nose round towards the fin it keeps, by its density and the speed squared. In any air, Jupiter's and Titan's above all, the flight computer reckons the fastest its thrusters hold the nose with half of them left to steer (with the scrap's thrusters 61 m/s under Jupiter's deck, 19 m/s by Titan's sea; with Pim's welded ones 72 and 23 m/s), and past it the HUD shows ONE FIN · SAFE with that speed, orange where the nose gets away; in a race the racing line glows orange where it runs into air thicker than that speed allows. The hull flies so until Colateral Cola signs the Host (Swing Shift's sponsor night, chapter 8) and its mechanics weld the left fin on, on the hull from the Qualifying Heat: the Cloud Line and the Circuit's races in Titan's haze are flown with both fins. Nicole says it once each time:

**NICOLE**: Too fast for one fin in this air, Host. Ease off, or the nose gets away from us.

### Qualifying Heat (chapter 9, built)

*Before it, the chapter's opening scene (Vacant): a face goes off the wall of drivers, and the Host's goes up.*

**HEDDA**: Titan. Colateral Cola's Circuit, down in the haze. That's what Crisp bought you for. Top three, or he buys somebody else.

**NICOLE**: Three laps. Down in the haze the air brakes us and hides the next coil.

*In flight, the fin's story:* **CRISP**: "Oh, and Host? One fin! On a Colateral Cola racer! Not on our feed. Our mechanics welded you a new one while we talked. Red, with the logo. Aerodynamic excitement! You're welcome!" **NICOLE**: "Two fins again, Host. In thick air the nose holds now, at any speed. Whose logo is on the new one, I try not to look at."

**NICOLE** *(home among the first three)*: Qualified. The Circuit has our name on a can now, Host.

### Pit Fight (chapter 9, built)

**NICOLE**: The pit, Host: five of the Circuit and us, three minutes, every ship for itself. Kills place us. Top three.

**NICOLE** *(among the first three)*: In the first three of the pit. The crowd likes us, Host. I do not like the crowd.

### Haze Duel (chapter 9, built)

**NICOLE**: There he is, somewhere. Wear him down. In eleven years he has not lost one clone.

**NICOLE** *(in flight)*: Perihelion wants us alone, down in the haze. Twelve hundred meters under the deck the eye sees six hundred, the radar twice that. Trust the radar, Host.

**PERIHELION** *(his hull worn down, breaking off)*: Not today. I don't die for a cola.

**NICOLE**: He is breaking off, Host. Before his clone can die. He always does.

**NICOLE**: He ran. The Undying, running from us. Nobody on the broadcast said it, but everyone saw it.

### Circuit Final (chapter 9, built)

**NICOLE**: The Circuit Final. The Throat of Kraken Mare, one run from sea to sea, against the same field. Only the first one home counts.

**PERIHELION** *(the Host leading him, two fifths of the track flown or more)*: In front of me, scrap? On my Circuit? Enjoy the view while it lasts.

**NICOLE** *(not first)*: Someone was home before us. We race the final again.

**NICOLE** *(home first)*: We won the Circuit, Host. Colateral Cola is already printing the cans.

### Methane Echo (chapter 9, built)

**NICOLE**: The old frequency, low over the sea, under the haze. The eye will not find it, Host. The radar will. Hold us still where it is.

**ECHO 7**: Scout Two, you are faster than me. If I ever tell you to run, run.

**NICOLE**: Run. She said run. I think she told me that before, and I did not.

### Second Tube and Thrusters I (chapter 9, built, said in the Plume Yacht's flight)

**PIM**: Pit crew of the Circuit owed me a favor. Second tube, two thousand. Two fish now, like the rich kids.

**PIM**: Circuit-grade nozzles for your thrusters, a thousand. You'll slide like a racer. Try not to slide into anything.

### Flux Tube Race (chapter 7, built)

*Before it, the chapter's opening scene (Dinner): a miner lays his last coin on the Host.*

**HEDDA**: Io. The miners race for a purse, round the flux tube. That's the current that runs up to Jupiter. Perihelion's here too.

**NICOLE**: Two laps past the flux tube. The link crackles there. Fly through it. Top two.

**PIM** *(in flight)*: The science outfit's got hull plate stacked in their hangar, rated for the radiation. Traded them for a weld job. Fifteen hundred on top, though. Every hit hurts a bit less now.

**NICOLE** *(home among the first two)*: In the first two, through the static. Perihelion was not pleased, Host. He looked at us the whole last lap.

### The Quiet Man (chapter 6, built)

**HEDDA**: Lanes Watch wants the Quiet Man. Shoots drives, never finishes a clone. Two and a half thousand.

**NICOLE**: There he is. They say he has never finished a clone, Host. They say he does not need to.

**NICOLE** *(he turns away)*: He has turned away. He could have finished us, and he did not. Shoot him in the back, or let him go. It is your choice, Host.

**NICOLE** *(shot down)*: He is down. Lanes Watch will love it. I am not sure I do.

**NICOLE** *(let go)*: He is gone. He let us live, and we let him. I will remember that, Host.

### Callisto Echo (chapter 5, built)

**NICOLE**: The old frequency, Host, from the craters. A Navy listening post, dead for longer than anyone remembers. Hold us still over its dish, so I can listen.

**ECHO 3**: Departure minus thirty days. The children keep asking whether the stars are warm.

**NICOLE**: Children. There were children on that ship, Host. I told them something about the stars. I wish I knew what.

### The paint comes off (chapter 3, built)

*Patience's workshop. Pim's grinder screams along the fuselage. Grey flakes away, then olive, then an off-white band with a dark blue stripe, five stars, letters made of bars.*

**PIM**: Hold still. I'm grinding the depot grey off before it flakes into your intakes. There's something under it.

**PIM**: That's not depot paint. That's old. That's really old. P, A, A, A. Zero one. S two.

**NICOLE**: Scout Two.

*Then in flight, the echo's call first:*

**NICOLE**: The old frequency again, from up the wall, under the pink letters. Fly to it and hold still, so I can listen.

**NICOLE**: We are Scout Two. I do not know how I know that. I have been in this hull all along, Host. I think I was here before the paint.

**ECHO 2** *(her voice, from long ago)*: They painted the emblem on the hull today. Five stars. Somebody cried. I think it was me.

**NICOLE**: Five stars, on this hull. I remember the brush. That is not possible, Host. I am a flight computer.

### Hollow Jack (chapter 8, built but the announcer's line)

*Before it, the chapter's opening scene (Six Thousand): Jack shows his helmet what he is worth.*

**HEDDA**: Ganymede. Lanes Watch has a bounty on Hollow Jack. Six thousand. He's old, and he's good.

**NICOLE**: One of his raiders first, then Jack himself. He shoves and hooks. Keep us off the ice.

**JACK** *(in flight)*: Afternoon, Host. You're the one Lanes Watch is selling, and I'm the one they want you to shoot. Nothing personal. Let's see what you've got.

*All fight long a grey interceptor without a transponder (no name over it on the HUD) holds still some 2.3 km off, at the radar's edge, watching, never firing: Spare, before the Host knows him.*

*Shot down, he talks on while the Host flies out to his wreck (The Harpoon):*

**JACK**: Nice shooting, Host. Nobody's going to print me, you know. My Host died forty years back. I'm just what was left over.

**JACK**: You know where strays go when the Navy catches us? Watch the Games sometime. The house pilots. They used to be like me. They never say no. Tell the show I said...

**NICOLE** *(Voice I, very quiet)*: Host. He has no link. There is no one at the other end.

*Static. The marker goes out.*

**NICOLE**: He is not coming back. No printer will bring that one back.

*The grey hull leaves, unhurried, away from the yards:*

**NICOLE**: Someone watched that, Host. Grey. No transponder.

**ANNOUNCER**: and the bandit is down. permanently. ladies and gentlemen, the ratings.

### Ganymede Echo (chapter 8, built)

*After Swing Shift's sponsor night, before Patience leaves Ganymede, the sixth echo, out past the tug yards among the fallen blocks of ice, held still over it (· 40):*

**NICOLE**: The old frequency, Host, out past the tug yards, among the blocks of ice. Hold us still over it.

**ECHO 6**: The new government sends its compliments. And a fleet.

**NICOLE**: A fleet, for a ship of settlers. I remember the hail, Host. I do not remember what we answered.

### The Harpoon, Swing Shift, Sponsor Night (chapter 8, built)

**NICOLE**: A piece of his wreck is drifting out of the yard, and his harpoon is still in it. Fly through it before it is gone, and it is ours.

*Swing Shift, the hook on:*

**PIM**: Jack's harpoon, on a tug's winch, fifteen hundred. It's a hook now. Use it better than he did.

**NICOLE**: The tug crews swing blocks of ice on their cables all day. Their drill, Host: hook a block, swing round it, and let go faster than sixty-five meters a second. Three times.

**NICOLE** *(in flight)*: A hook, Host. Press the key, and it bites what is on our nose. Swing round it. Press again to let go.

*Then Sponsor Night, in the galley:*

**BELLAMY CRISP**: Host! Bellamy Crisp, Colateral Cola! Taste the win! Everybody watched the Jack thing!

**BELLAMY CRISP**: Here's the deal, Host! Our cans in your races, our logo on your hull. Sign here. Welcome to the family!

**NICOLE** *(back in the cockpit)*: There is your sponsor, Host. Two more, and you are out of that cellar. Every round we fly sells a can now. I liked us better when nobody was watching.

Crisp's fin line and Nicole's are said in the Qualifying Heat's flight (above). The left fin is the sponsor's, free: the right one mirrored, new from Colateral Cola's stores in the brand's red with its name stencilled on, hardly worn beside the scrap's grey. With it the hull carries both fins' radiators and holds its nose in any air (see One fin in the air).

### Plume Yacht (chapter 10, built)

*Before it, the chapter's opening scene (Without the Mother): two actors die for Crisp in the yacht's lounge, one of them at length.*

**HEDDA**: Enceladus. Crisp wants an escort through the plumes, for the cameras. The bandits are actors.

**NICOLE**: Stay with the yacht, Host. The bandits are actors, their shots fly wide. Look brave for the cameras.

**BELLAMY CRISP** *(in flight)*: Host! Welcome to the show! Our bandits shoot wide, you shoot back pretty, the plumes sparkle, everybody wins. Action!

**NICOLE** *(the raiders come)*: Host, new ships out of the plumes. They shot the actors. These ones are real, and they want the yacht.

**BELLAMY CRISP**: Those are not my bandits! That is not in the script! Somebody do something heroic! On camera!

*While the real raiders come, the grey hull without a transponder keeps pace with the yacht at the radar's edge, high over the plumes. The last raider down, it is gone:*

**NICOLE**: The grey ship again, Host. It watched the whole fight, and never fired.

**NICOLE** *(all of them down)*: The raiders are down and the yacht is whole. Crisp is already cutting it into an ad.

**BELLAMY CRISP**: Real raiders! Real explosions! Nobody could have planned that. Well. Somebody could have. Ha!

### Voice II and Plating II (chapter 10, built, said in Hello, Host's flight)

**PIM** *(Plating II)*: Crisp's people dropped off plate of the second grade, three thousand on your paper. With their logo on it. I ground the logo off. Hold still.

**PIM**: Crisp's yacht had a voice board in its lounge, top of the line. It fell into my bag. Hold still, Nicole, you're getting your own voice back.

**NICOLE** *(Voice I)*: Pim says it takes a moment to settle in, Host. I will be quiet until it does.

### Tiger Stripes (chapter 10, built)

**BELLAMY CRISP**: Host! We leased the Ministry's coils and moored them at the vents! You fly the stripes, the plumes sparkle, the can pops. Seventy-five seconds, the length of the ad. Go go go!

**NICOLE**: Eight coils down the stripes and back. The plumes patter, they do not hurt.

**NICOLE** *(through in time)*: Through in time. Colateral Cola has its ad, Host. Spare watched the whole run from the fourth stripe. He did not say a word.

### The Ridge (chapter 11, built)

*Before it, the chapter's opening scene (One Page): the Commissioner opens the Host's file, and finds next to nothing.*

**HEDDA**: Iapetus. Your computer's frequency, up on the ridge. Two of Spare's lot are heading there too.

**NICOLE**: One more recording of my voice, Host, up on the ridge, on the dark side. Spare has sent two people, so that we do not hear it. Get there first and hold still.

**ECHO 8**: They are firing on the habitat ring. They are firing on the habitat ring.

**NICOLE**: The habitat ring. Children lived there, Host. I remember the children. I do not remember who fired.

### Office Hours (chapter 11, built, at the Ridge's end)

*Patience's galley. Hedda at the head of the table; at the counter, where Pim stands, a woman in a pinstriped blouse, a dark bob, a smile.*

**QUILL**: Hello, hello! Commissioner Dolores Quill, Ministry of War. Relax. I know clones. I keep being one. Ha!

**QUILL**: Oh, don't mind the face. It's my ninth. I liked the seventh better, but you know how it is.

**QUILL**: Prime time, Host! Four trials, and you're a Contender. And then, oh, the Games themselves!

**HEDDA**: And what does the Ministry want for it?

**QUILL**: Want? Nothing at all, Captain! Only that the Host keeps rising. And keeps that lovely old computer.

*Quill's own word with the Host (built, `src/campaign/talks.ts`): she makes the first move, on the story's road, so nobody misses her. The Host answers with one of two or three short answers. A no is taken with a laugh, a yes has to be given twice. Pim is not in the room.*

**QUILL**: And off the record, Host? This body has hardly been used. A pity, really.

- "For you I’d fill in any form. Which one is it?" *For what I'm thinking, there is no form. I checked.* Then "Then we do it without one." **HEDDA**: *Not in my galley, Commissioner.* **QUILL**: *My shuttle, then. It has a hatch, and the hatch has a lock.* The picture goes black: the next morning, back in the galley. *Good morning, Host! Officially, I was inspecting your papers. They are in excellent order.* Nicole: "I recorded nothing, Host. The Commissioner asked me to stamp it."
- "No, thank you, Commissioner.", or "On second thought: no." after the form: *Refused! Oh well. It was worth an application. Ha!* The Host, to himself: “No, thank you, Commissioner.” Did I really just say that? Idiot. (Or, on second thought: She meant it. And I back out. What is wrong with me?)
- "Which of the nine was you?" (her need: nobody asks) *Nobody ever asks that. The first, I think. She used to sing. The rest of us only hum.* Then "Then say hello to her from me." *I will. Oh dear. I believe she's blushing.*, or "And the ninth is nearly unused?", which leads back to the form.

**NICOLE** *(back in the cockpit)*: She asked about me, Host. I did not like how she asked.

### Last of the Tallymen (chapter 11, built)

**HEDDA**: Ma Tally's tug, out at the dark face. Lanes Watch wants the last Tallyman.

**PIM** *(in flight, Drive II)*: Drive bell of the second grade and radiators to match, two and a half each. Quill's office sent the money before I asked. Don't like that.

**MA TALLY**: Host of hull seven seven three one. Your account was sold over my head. I do not accept that. Final statement.

**NICOLE** *(all three down)*: The Tallymen are closed. For good, this time.

### The Ring Trials (chapter 12, built)

*Before them, the chapter's opening scene (Sold Out): a grandstand full of cardboard, and one man who works there.*

**QUILL**: The Ring Trials, Host! Four broadcast qualifiers in the Rings, and the President lends his own battleship! Form eighty-one: good luck!

**NICOLE**: Trial one, Host: a race, three laps. There are four trials, and whoever passes them all is a Contender. Home among the first three.

**NICOLE**: Trial two: a deathmatch, five minutes, and only two go on. The others in there owe somebody money too.

**NICOLE**: Trial three: Capture the Flag. The Ministry wants to see whether we can fetch. Fly into their core, tow it home to our base, and be ahead when the clock runs out.

**NICOLE**: The last trial, Host: the President’s battleship. Sink it before the clock runs out, and they have to let us in. Its batteries first, then the reactor.

*(A Host's first round of a mode opens with Nicole's briefing of it, once a browser; a Host who flew Capture the Flag or the battleship before the trials does not hear it again, so the trials' own lines say how.)*

*(Inside each round one line comes over the comm, the moment the Host has earned it, never a second one. A failed trial offers "Again" on the results screen: its round starts at once, without the map and without the briefing.)*

**PERIHELION** *(trial one, the Host among the first three from the second lap on)*: On the podium, scrap? I'm in the stands tonight. Do win. I'd hate to be hunting a loser.

**SPARE** *(trial two, the Host's first kill)*: Nice shot, Host. I'm watching the feed. I'd have fired half a second later.

**PIM** *(trial three, their core in tow)*: You've got their core! Tow it like you nicked it. Which you did.

**QUILL** *(trial four, the first part shot off the battleship)*: Oh, Host! That one was his favorite! Form eighty-two, damage to the President. No, no, keep shooting!

### The Invitation and Verona (chapters 12 and 13, built)

*Before the drop, the chapter's opening scene (The Other Boot): two of the Loose at their door, and what falls by.*

*The Verona Drop's descent begins with the invitation over the comm, in flight:*

**QUILL**: Host! Contender! Form one hundred: an invitation to your Final Trial, at the Ninth Planet. Bring your lovely computer!

**NICOLE**: Six buoys down the face. Slow, and close to it, or the Navy’s scopes see us.

**NICOLE**: The Ninth Planet, Host. Nobody goes there. Nobody comes back from there. And I know the way. I do not know how I know it.

**HEDDA**: Miranda. Nobody with a stock drive ever got back from the Ninth. Spare's people have something that might do it. They live in the cliff. Go down slowly.

**PIM** *(Torpedo Tubes I)*: Trial prize: a third tube, fifteen hundred off the purse. Navy fittings, Ministry stamps on every bolt. Hold still.

**NICOLE** *(at the mouth)*: We are at the mouth. Lights in the ice, Host. Somebody lives in there.

*The Sweep begins with the overdrive, fired once at once:*

**SPARE**: Welcome to the Loose, Host. Some of us are strays. The rest had nowhere else to go. Nobody prints us. We just keep going.

**NICOLE**: The overdrive, Host. Once, now, into open space.

**SPARE**: Here. The overdrive: a reactor dump the Games license for their stars. We hack it into anything with a reactor. Burns you out of a well, or into a wall. Your choice.

**PIM**: Fitting's three thousand, Spare says, Loose prices. I've seen the wiring. Worth it. Hold still, this one bites.

**HEDDA**: Navy sweep inbound. Three of them, for the hideout. Spare's flying with you. Keep them off the mouth.

**SPARE**: On your wing, Host. Like old times. Well. We only had the one pair of hands then.

**NICOLE** *(the Quiet Man on the Host's wing, if he was let go in chapter 6)*: Europa. He remembers. So do I.

**NICOLE** *(the sweep turned back)*: The sweep has turned back. The Loose are safe, for now.

**SPARE**: Thanks, Host. You fly like me. I mean, I fly like you. You know what I mean.

### Spare (chapter 10, built)

**HEDDA**: Something out of the stripes. One ship, grey, no transponder. It's hailing you. It knows your hull.

**NICOLE**: A grey interceptor, Host, SPARE sprayed on its flank. It does not fly like a raider. Watch it.

**SPARE** *(in flight)*: Hello, Host. Don't shoot. You'd only be killing yourself. Again.

*The HUD's mark on him carries the number his clone was printed with, the one the Host lost at Io: "Spare · clone 0047 · hull 100 %" (whatever number that clone had). In the same flight Pim's voice board goes in (see Voice II) and Nicole's own voice comes back.*

**NICOLE** *(at a tenth of his hull)*: He is breaking off. One more hit and he is dead. We would run too.

*Only once a reclamation drone has snatched a body of the Host's in its boots (see "The reclamation drone"):*

**NICOLE**: Host… are those your boots?

**SPARE**: Found them on a BodyPress barge. They fit. Same feet, Host.

**SPARE**: Io. The flux tube. Everything went white, and then you were gone. It was very quiet in there.

**SPARE**: Something spoke in the static, just before. A woman. A dark mass, and a burn at the bottom of its well.

**NICOLE**: Host. Look how he flies. He makes your mistakes, all of them, in the same places.

**SPARE**: Hi, Nicole. They call us strays. I call myself Spare. What has he got that’s his? You always had plenty of spares.

**SPARE**: Stop flying where they want you, Host. Please. I know how you think. That's the problem.

### Memorial (chapter 14, built)

*Before the Geyser Field, the chapter's opening scene (Roll Call): Admiral Vey and his forty chairs.*

**HEDDA**: Triton. Your computer wants to know who fired on that ring. Ask Admiral Vey. He's the oldest they have, and he was there. Mind the geysers. They throw ships.

**NICOLE**: Coils past the geysers, a minute from the first. Stay out of the geysers. They throw us off.

**NICOLE** *(at the station)*: At the station. The admiral expects nobody. He will talk to us anyway.

*The admiral talks while the Host flies 2 km out past his station (see The admiral, below); then:*

**NICOLE**: The President had the world ship shot to pieces, Host. The wreck they call a memorial is where they did it. And there is still a log on its bridge.

**HEDDA**: The Derelict. A Navy guard on it, four of them. The bridge log's in the bow. Get it and get out.

**NICOLE**: The bridge tower, Host, torn off the bow. In from below, where it tore, and up through the hatches, deck by deck. The ninth echo is the log, on the bridge. Hold still in it, guard or no guard.

*The crew's rats float dead round the tower's hatches, whole. Through the first hatch:*

**NICOLE**: When you see rats floating, turn back, Host. Rats eat their dead. If nobody has eaten these, something killed all of them at once.

**ECHO 9**: Scout Two is taken. I am alone in Scout One. Course: the dark mass. Cold sleep at arrival.

**NICOLE**: Scout One. The dark mass. I know where she went, Host. I know where I went.

**NICOLE**: The guard is on our tail. Out, Host, to the edge of their zone. Do not stop to fight.

**NICOLE** *(at the edge)*: Out. They will not follow us past the edge. Not yet.

**PIM** *(Thrusters III, in the Heart Run's flight)*: Last of the Loose's thrusters, third grade, five thousand. Spare paid half. Don't ask me why.

### The Long Ladder (chapter 16, built)

*Before Haumea's Ring, the chapter's opening scene (Change of Shift): the keeper and the next one.*

**HEDDA**: Haumea. The depot crews race their ring. Win, and the depot fuels us for free.

**NICOLE**: Two laps between the ring’s beacons, Host, among its ice. Only first counts.

**NICOLE** *(first home)*: First. The depot fuels Patience for nothing. The crews are buying Hedda drinks.

**HEDDA**: Eris, the second depot. It's dry, and so are we. There's one fuel barge on its way, and scavengers after it. Bring it in, or we stay here.

**NICOLE**: The barge flies to the depot, Host. Scavengers will come for it. Keep them off.

**NICOLE** *(the first cable on it)*: He has a cable on the barge and hauls it off to his den. Shoot him off it, Host.

**NICOLE** *(hauled into the den)*: The barge is in their den. We will not see that fuel again. Once more.

**NICOLE** *(docked)*: The barge is docked, and the second depot has its fuel.

**HEDDA**: Perihelion's here. Not racing. The Ministry made him a hunter, and you're the job. Two Navy with him.

**NICOLE**: Perihelion and two Navy fighters, Host. He hunts for the Ministry now. Wear him down.

*He breaks off at a third of his hull, and gloats on the way out: the benefactor's name, which Quill only confirms at the Ninth.*

**PERIHELION**: They pay me per attempt, scrap. I can do this all year.

**PERIHELION**: Your benefactor? The Ministry, scrap. They bought your paper at Phobos. Bring you in, and I'm in the Games.

**NICOLE**: He is breaking off again. Swearing, this time. I heard him.

**NICOLE**: He will come back, Host. He always comes back.

**PIM** *(Drive III, on the way by Kiln)*: Depot crews swap drive bells like spoons. Third grade, and radiators to match, five thousand each. Fuel's free. Parts aren't.

### Lantern and Granary (chapter 17, built)

*Before Granary, the chapter's opening scene (Sea View): the letters the Host is about to carry.*

**HEDDA**: Lantern. Settlers, all of them waiting for passage to the Ninth. They bought plots from brochures. They want their letters carried to the Feeders. Free. Do it anyway.

**NICOLE**: Letters first, Host. Three beacons, three families. Call at each in turn.

**NICOLE** *(every letter aboard)*: Every letter aboard. Their brochures sell the President’s Planet, Host: blue seas, a gentle sun, and its coordinates. They are my course. The dark mass.

**HEDDA**: Granary. The comet for the Ninth leaves tonight, and we ride it. Don't get caught twice.

**NICOLE**: To the comet at the ring’s far side, Host, out of the tugs’ sensor cones. Once they may call it a glitch. Twice, and they come.

**NICOLE** *(at the comet)*: We are at the comet. Nobody saw us. Patience is moving in behind it.

**ECHO 11**: Orbit set. Pod sealed. Wake me when the stars are allowed.

**NICOLE**: Wake me. She is asleep, Host. Somewhere out there, she is still asleep.

**NICOLE**: Hook the comet, Host, and hold on. Patience pushes it out, and we ride along in its coma. It sheds as it goes. Swing out of the pieces’ way.

**NICOLE** *(held on)*: We are riding it out. Next stop, the Ninth.

**PIM** *(Torpedo Tubes II and III, in the Drain's flight)*: Feeders' tubes, second and third grade, nine thousand together. Ice-breakers, they call them. That's every tube there is. Hold still.

### The admiral (chapter 14, built, over the comm in three lines while the Host flies out past his station)

**VEY**: Ah, a visitor. Is it the launch already? Tell the President the world ship has not cleared the pickets. No. No, that was. What year is it? Never mind. He said: nobody leaves. A beautiful order. Short. So I gave it to the guns. The habitat ring first, he said, the cameras like the ring. Do you know, they cheered? On Earth. The Memorial Games, they called it. I got a medal. I have it somewhere. I have had it in forty bodies.

### Last Light (chapter 15, built)

*Before the Heart Run, the chapter's opening scene (No Reply): the post for the Ninth.*

**HEDDA**: Pluto. Nobody gets to the Ninth but the Feeders. They haul ice out there. They'd take us along, if their pilots think you can fly. Win the race over the heart.

**NICOLE**: Two laps over the heart, Host, eight rings, the Feeders’ best against us. Only first counts.

**NICOLE** *(first home)*: First. The Feeders will take Patience on. Hedda is already haggling.

*Patience's galley at Pluto's last dock. Hedda at the head of the table; at the counter, Spare, unarmed, the Host's own face gone thin.*

**NICOLE** *(the tenth echo, over the mountains' edge)*: The old frequency, Host, once more, from the mountains’ edge. Hold us still over it.

**ECHO 10**: If you are hearing this, you have my voice, and I have no idea what they made of it. I am sorry.

**NICOLE**: She is sorry. For me. She knew they would take her voice and make something of it. They made me.

**HEDDA**: Three Ministry pickets are circling Patience, and they know your hull. You've got the Feeders' papers. Bring them in quietly.

**NICOLE**: Burn out here, Host. Then drive off, no shots, and coast in between two of them. If they see us, we fight all three.

**NICOLE** *(seen)*: They have seen us. They go for Patience, one after another. Keep them off her, Host.

**NICOLE** *(alongside unseen, or all three down)*: The papers are aboard and the convoy is moving. Patience is a Feeder now, Host.

**PIM** *(Plating III, in the flight of Haumea's Ring)*: Feeder plate, third grade, six thousand. Built for ice hitting at a hundredth of light. Should stop a laser.

### The file (chapter 15, built, in person at the Heart Run's end; Spare's line in two)

**SPARE**: I have the Ministry's file. Operation Lullaby. Rask sold them everything the day you signed: the hull, Nicole, and you. Quill cleared your road for a year, so Nicole would remember where she went. You're a sniffer dog.

**SPARE**: You flew the radio patrol, Host. The one they sent when nobody else would go. Grounded twice, for your mouth. You heard Nicole calling from a scrapyard, and you came for her. Your first link never went wrong. They burnt it out of you and called it bad luck.

**NICOLE** *(Voice II)*: Then let us be faster than the hunters, Host. I know the way. I always have.

### Scout One (chapter 18, built, the stage lines aside)

*Before the Drain, the chapter's opening scene (The Sea): there is none.*

*The Drain begins with the wells: Nicole shows them at once, about the hole.*

**HEDDA**: The Ninth. There's no planet. There's a black hole, and the Feeders throw ice in, so it glows for the cameras. Your computer says the course ends here. Find what she's looking for.

**NICOLE**: I remember wells, Host. Burn until I say stable, then let go. Half a turn.

*Then the scan, and the Host comes alongside her, within 200 m. The disk's glare. Among the parked ice a small ship, dark and frosted, long nose, a hump behind its cockpit: the Magpie's twin. Through the pod's window a woman sleeps, five stars on her shoulder.*

**NICOLE**: Hello, me.

**NICOLE**: She looks so young. I always thought I would feel something grand. I feel like I left the stove on for a very long time.

*The Feeders' Comet begins in flight:*

**SPARE**: Company. Navy cruiser, four fighters, and him.

**PERIHELION**: Evening, scrap. Nothing personal. They promised me the Games.

*First Death: Perihelion shot down at last, his clone dying for the first time, his comm still open:*

**PERIHELION**: So that's what it feels lik—

**NICOLE**: Perihelion is dead, Host. The Undying. For the first time. The pictures need three days to get home. Then the whole system will see it.

### The deal (chapter 18, built, flown: Quill over the comm while the Host flies to her cruiser)

*The Ministry's cruiser Clemency holds station over the hole's disk, fresh from the dock: a warship of space 570 m long, alike above and below: a long sharp bow, a waist, a drive block with three gold bells and four swept radiators glowing a dull red, on both its backs a low armored citadel with a slit of lit windows and three turrets; in the regime's navy blue, clean plate by plate, lined in gold; rows of lit ports and lit hangars behind armored glass, its name and the Ministry of War's seal painted on its flanks under floodlights, the disk's warm light on its rim; on each flank a cradle of two clamp arms lit azure along their inner faces. In the far cradle the Navy holds Spare's grey interceptor. The clone is printed 1.5 km off the near cradle, facing it.*

**QUILL**: Host! Congratulations on your Final Trial! The highest ratings since the Memorial Games. The President would love to meet you.

**NICOLE**: Their guns are on Patience, Host. If we sign, they let her go. Fly into the cruiser’s clamps for that. Or fly to Spare first, and we ask them to free him.

**QUILL**: Form one A, admission. Three tiny conditions. One, you forget what you found. Two, your flight computer is certified to the Ministry's current firmware. Three, we keep the stray. He's being admitted too, in a sense.

**QUILL**: Oh, and your debt! The Ministry has held it since Phobos. Your benefactor, that's us! Admission settles it. Sign here, and you will never owe anyone a coin again.

*Held within 150 m of Spare for two seconds, the Host asks for him; the campaign remembers it (`askedForSpare`):*

**QUILL**: The stray? Oh, Host, he's ours. But you'll see him every round, on the roster! Form nine: visiting rights. Ha!

*Within 300 m of the near cradle on its side and slower than 30 m/s, the arms close on the hull and draw it in: signed. The Navy takes Spare. What has he got that’s his?*

**SPARE**: Go on, Host. One of us should get out of the cellar.

**NICOLE**: Signed. Admitted, Host, and the debt is gone. I thought free would feel lighter.

*The payday card burns the debt to zero.*

### The Ballroom (chapter 19, built, the President in person, then the parade and the certification in flight)

*Before the parade, the chapter's opening scene (One More for Dinner): the ninth cover.*

*The clamps hold the Magpie on the President's pad under the dome. The clone climbs down into his hall: a rotunda of ivory marble a hundred meters across, tall arched windows between fluted columns with gilded capitals, a coffered ceiling with a gold rosette in every coffer, crystal chandeliers with their candles lit, gold torchères before the windows, round tables laid in white damask with gold chairs, the President's gala: some eighty guests, half of them standing round the dais and turned to the President, the others in groups along the carpet and among the tables, in black, midnight, claret, emerald, ivory and gold, the Navy's officers among them, champagne in their hands and lifted to their lips now and then; couples dancing on the cleared floor beside the dais; a string quartet on gold chairs at the dais's left, bowing; waiters in white jackets and white gloves among them with their silver trays of flutes, a few of them taken; the four other new Hosts' clones of the parade, Kestrel, Halcyon, Vireo and Jackdaw, in the clones' pressure suits and helmets, their visors light and mirrored, beside the Host's clone and on the carpet behind it, a floor of ivory and honey marble inlaid with gold, a red carpet up to a round dais of three steps, the President's flags behind it, navy with the sun and stars in gold; through the windows the Moon's grey and, past the dome's gold-tinted glass, Earth. No sun falls in; the hall glows in its own lamps' light. On the dais the President in his current body, fresh from the printer and old all the same: he has every copy printed at the age he had on the day he took office, since nobody ever looked better. His skin is sprayed a tanner's orange with pale rings round his sleepy eyes, his jaw square and heavy, his nose and his pursed mouth small, his hair dyed blond and lacquered into a wave standing out over his brow; his navy coat hangs open and too wide round his belly, and his gold tie, far too long, ends below its hem; Commissioner Quill a step below him.*

**PRESIDENT**: New Hosts! Tremendous Hosts. The best Hosts. I picked them myself. Nobody picks like me.

**PRESIDENT** *(to the Host)*: What a ship. Very old. I like old things. I am one thousand years young. Never been better.

**PRESIDENT**: And the computer. Beautiful computer. Terrible firmware, very sad. My people will fix her. The best firmware in history.

*He looks at the Host and waits.*

**PRESIDENT**: You may clap now.

*The Host claps, or keeps its hands down. Every clap is too little: "Thank you. Thank you. Was that it? I have had empty halls that were louder." · "Better. Now louder. The one before you clapped until his gloves came off." · "Beautiful. Longer. Nobody stops. Why would anyone stop?" It goes on for as long as the Host claps, and ends only when it stops: "You stopped. The last one stopped too. Who was that? Next." Whoever does not clap at all hears: "He does not clap. Something wrong with the hands. Print him new ones. Next." It is the one need in the game nobody can meet; nothing of it is remembered, least of all by him.*

*The clone climbs back into the cockpit. Rask calls in, and Hedda cuts him off:*

**RASK**: I always said you had potential. Mention me to the President?

**HEDDA**: Off this channel, Rask.

*The parade: ten of the Ministry's rings over the dome, the Host's slot in the line, the other new Hosts' clones in a diamond round it, and Nicole's racing line through the rings. The firmware loads while the parade flies, and at every second ring it takes one of the aids she earned on the road, as she says her last words; a broken formation runs the parade, and the loading, again.*

**NICOLE**: Ten rings, Host, and our slot in the line. Their firmware loads while we fly. Hold the slot.

**NICOLE** *(past the second ring, the racing line gone)*: The racing line, from my old storage. You flew it with me at Phobos. It is gone.

**NICOLE** *(the fourth, the radar gone)*: The radar now. They take me apart again, module by module.

**NICOLE** *(the sixth, the threat warnings and the marks over the ships gone)*: Threat warnings, and the names over the ships. Fly by your own eyes, Host.

**NICOLE** *(the eighth, the wells' gauge and orbit gone)*: The wells go last. Remember the orbit, Host. Remember me.

**NICOLE** *(the ninth, the technician's cable already in)*: They are taking my voice, Host. Listen. Do not tell me where she is; I will not remember. Remember for me. There is a real me. Out there. Promise you will...

*At the line's end, the slot held:*

**NICOLE** *(the tournament's)*: Hi, I am Nicole. Your personal flight computer.

### The Host wakes (chapter 19, built, the last scene in person, through the Host's own eyes)

*"Couch 14 opens on the Ministry’s ship. The light is too bright. No clone this time. These are your own eyes." The Host deck of the Ministry's tournament ship: a long low room of the state's pale plating, two rows of link couches under glass lids along its walls, feeding tubes and cables from the walls into every head, the vitals' green on a monitor over each, the ward turned down to a cool night light, a warm lamp over every couch, the Host's own far too bright, a nurses' station under the Ministry's name in gold neon; across the aisle nine Hosts asleep under clear glass lids. The Host lies on couch 14, its back raised, its own body under a Ministry blanket before its eyes, knees and feet drawn in the cloth, its bare chest above the hem, a line in its arm, its lid swung up over its head; the stick turns its head. Its face shows only as a glare in the lid's glass: the campaign never shows who the Host was. Off to its right, out of the first look, Pim stands in the aisle.*

**PIM** *(in the room)*: Oi. That's you. Ugly.

*"These are your own hands. And in the lid’s glass is the face you only knew from your clones." Then: "The link boots into a clone in the Magpie, in the Rings. Your first round of the Games."*

### Your First Round (chapter 19, built)

**NICOLE** *(the tournament's)*: Your first round of the Games, darling. Fly pretty for the cameras. Die prettier.

**ANNOUNCER**: a new host is admitted. and a new house pilot. the ministry calls him spare. so do we

*A deathmatch in the Rings against the Games' whole roster of house pilots, all eight, and a ninth among them: Spare, in his grey, flying the Host's own habits from before Io. Among the first four passes it; below them:*

**NICOLE**: Not on the podium, darling. The cameras forgive you. Once.

*Passed, at the round's end, the certified Nicole's picture breaks up once:*

**NICOLE**: Welcome to the Games, darling. You were made for this.

**NICOLE** *(not the tournament's voice)*: Remember. Your name is Tobias Lind. You heard me calling, and you came.

**NICOLE** *(the tournament's again, cheerfully)*: Hi, I am Nicole. Your personal flight computer.

*Then a word smuggled in on a channel that is not there. If the Host asked for him at the deal:*

**SPARE**: You asked for me. Nobody asks for strays. So: the carrier's medical deck can thaw her. See you in the Fleet.

*Otherwise:*

**HEDDA**: Hedda. Off the books. The President's carrier keeps a medical deck, the last one that can thaw a sleeper. Fly well in his Fleet.

### New radio lines for the campaign

- President: "nobody leaves. why would anyone leave the greatest system", "ninth planet. beautiful planet. beachfront property. act now", "the wall in space is going up. very fast. some say too fast", "the strays are not people. they are leftovers. very sad", "the memorial games. the most beautiful tragedy in history".
- Announcer: "tonight from titan. the air is thick. the clones are thin", "lanes watch. tonight a nobody hunts a bandit. place your bets", "the undying is dead. folks, i think the printer just fainted", "a new host is admitted. and a new house pilot. the ministry calls him spare. so do we". Built, all four: the bounty's as Hollow Jack's goes out, Titan's as the Qualifying Heat starts, the Undying's as Perihelion's first death is told, and the admission's as the Host's first round of the Games begins. The President's five are on Radio 2584 among the regime's lines.

Every new line needs its German, Spanish and French, in the catalogs' voices (section 10).

---

## 10. Building it

### What exists, and what the campaign takes from it

| Campaign need | Existing code | What to add |
|---|---|---|
| Missions as scripted steps with goals, failure and Nicole's lines | `src/game/school.ts`: drills with markers, rings, buoys, debris, drones, sparring bots, `done` and failure conditions, repetitions, praise | A mission runner on the drill machinery: several drills in one place, payouts, ratings, a checkpoint |
| Races in new places | `src/game/race.ts`, `src/game/racingline.ts` | Courses laid out per place; rivals by name and skill |
| Fights, bounties, trials | Deathmatch, Last Clone Standing, Capture the Flag, the President's Fleet; `src/ship/bots.ts` and the bots' skills | A named target; scripted waves; an ally (Capture the Flag's sides already make one) |
| Escorts | `src/game/fleet.ts` flies a big ship on a lane and keeps it clear of heavy pieces | A small escorted ship (barge, tanker, yacht, Patience) on a lane, with health; bots that target it |
| Tow jobs, the hook, Scout One | `src/game/hook.ts`, `src/game/cable.ts`, Capture the Flag's towed core in `src/game/flags.ts` | Towing a body bigger than a core |
| The orbit at the hole | `src/game/orbit.ts` (ORBIT READY, STABLE ORBIT) and the Event Horizon arena | Nothing new: a towed body's orbit read the same way |
| Comets thrown at the hole | `src/game/comet.ts` aims them at the hole already | A comet aimed at a chosen point |
| Thick air (Titan, Venus) | `src/world/air.ts`, `src/view/haze.ts` | A second air with its own numbers |
| Rocks, ice, rigs, buoys, junk, the Derelict | `src/world/asteroids.ts`, `rocks.ts`, `ice.ts`, `mining.ts`, `shapes.ts`, the arenas | New field layouts per place; racks of dead fighters as field pieces |
| Places | `src/world/arenas.ts` (field, landmark, mood, references), `src/world/landmarks.ts`, the real sky in `src/world/starmap.ts` | A landmark per body from real maps under licenses like those already used (see README, License); the mood |
| Pickups (salvage, ore, Jack's harpoon) | Probes in `src/game/items.ts` | Ore glints; a carried canister |
| The shipyard | `src/game/hangar.ts` | A campaign wallet of its own; steps below stock; weapons fitted (cutter, laser, tubes, hook, overdrive) |
| Nicole's modules | The HUD in `src/view/hud.ts`, `radar.ts`, `guide.ts`; tips in `src/game/coach.ts` | Switching HUD pieces and tips off until their module is in |
| Nicole's voice stages | `src/sound/speaker.ts`, the voice pipeline (`tools/voice/`) | A filter per stage on the same voice; new lines rendered and cloned like the others |
| Ratings from style | `src/game/moments.ts`, `src/game/streaks.ts` | Paying ratings for moments |
| Death and the ad | `src/game/sponsors.ts`, `src/game/satire-ads.ts` | The clone number at every link; the cut without a death (Blackout); the last mission's black, without an ad |
| Scenes on the pad | `src/view/showcase.ts` | The Magpie's stages; Pim's fitting scenes |
| The link glitch | `src/view/glitch.ts` | Glitch by nearness to the flux tube |

**New mechanics**, each small and each used several times:
- **A surface**: a patch of a moon's ground a few kilometers across that collides (as a height field), the moon's sphere around it as scenery. Phobos, Europa's crack, Iapetus' ridge, Miranda's cliff, Pluto's heart.
- **Cones** that see: searchlights and sensor cones that spot a ship held in them (Wall Run, Granary).
- **A dose**: a hazard that fills like heat while inside a zone (Jupiter's radiation).
- **A scan**: the crosshair held on a body for 2 s, as a torpedo's lock is (the Ninth).
- **Columns that shove**: Triton's geysers.
- **Spare's flight** (built): Spare fights as the Host fought until Io. In every fight against a mission's raiders until Blackout is done, the game counts the Host's beams and the hits among them, and the seconds of fight and those with the nearest raider within 600 m (`Habits` in `src/campaign/campaign.ts`, kept with the campaign). His aim is 2.25 times the Host's share of hits, his daring 1.2 times its share of fight up close, each between 0.35 and 0.85 so he stays a fair fight; his reflexes are 0.8, and while fewer than 30 shots or 60 s of fight were counted he flies 0.8 throughout. He flies them at Enceladus, on the Host's wing at Verona and at the Ninth.

**Rules that hold for all of it.** The campaign is solo, so nothing of it goes over the network until the Magpie is unlocked (a new ship type others see raises the protocol's version). Bots in the campaign obey the Hosts' rules like every bot. The fields come from seeded randomness and the mathematics from `src/detmath.ts`, as everywhere. Every text the Host sees or hears is written in English and wrapped for translation, with German, Spanish and French in the same commit; Nicole's new lines are cloned like her others. The campaign's save is a new localStorage entry, so the privacy policy names it in the same commit. The README's universe section gets what the campaign makes canon (the strays, the Loose, the Ninth, the Magpie), the handbook gets the rules a Host uses, and both only once built.

### The first slice: the prologue and chapter 1, end to end (built)

The Boneyard on Psyche, from the first link to Patience leaving with the Magpie aboard: missions 0.1 and 1.1 to 1.6, about forty-five minutes of play. It proves the whole loop (job, pay, buy, the ship changes, the story moves) before anything bigger is built.

What it needs:
1. **The campaign's state and save**: chapter, missions done, wallet, the debt's balance, the Magpie's parts, Nicole's modules, the clone count; a menu entry "Campaign" beside the solo round and the flight school.
2. **The hub**: the star map, Rask's counter (the shop) and Pim's pad (the title screen's showcase with the Magpie on it).
3. **The scrap ship**: an interceptor below stock (drive at 60 %, thrusters at 50 % then 70 %, no dodge, a bare flank taking double damage, no weapons), with the HUD pieces of the later modules switched off.
4. **The place**: Psyche as a landmark (a huge, dark, faintly metallic body below the field), a field of racks of dead interceptors (the hull models as static pieces with box colliders) plus the spoil field's rocks; the Belt's mood made colder.
5. **The mission runner** on the school's drills: Lamplighter (stopAt), Live Target (the slide drill's gunners), Canister Sweep (probe pickups and a ring, one canister carried), First Cut (rock breaking, ore glints), Docking Lane (debris, Patience as a solid body with strikes counted).
6. **The mining cutter**: a laser with 400 m of reach and 35 % heat a shot.
7. **Nicole's salvage voice**: the filter, and her new lines for the slice in four languages; Rask's, Pim's and Hedda's lines (new voices, rendered like the announcer's).
8. **The payout and the cut**: coins after Rask's 40 %, ratings to Background.
9. **The Magpie's first two looks**: Lot 7731 and Patched, on the pad.

Then chapter 2 adds the first fights and a race on top of the same parts, and each chapter after it adds one or two of the new mechanics above, in the order the story asks for them.
