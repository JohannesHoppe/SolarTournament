/**
 * Everything the voice of Radio 2584 says: track titles and the propaganda of the United
 * Solar States. All lines are original satire of a demagogue's rhetoric (superlatives,
 * blaming the predecessor, prices "way down", renaming things, "rigged", "fake"); no real
 * person is named. The voice is rendered word by word at build time (`npm run voice`), so
 * every word here must be in the rendered set; the radio places the words on the beat.
 */

/** en, de: the propaganda voice. mod: the announcer. sys: the flight computer, clear and calm. rask, pim, hedda, saw, tally, navy, jack, crisp, spare, quill, vey, perihelion, kesh, yelka, toma, double, velvet, satin, abel, osk, fresh, hotline, lanes, tanker, bandit, keeper, relief, walt, ada, president: the people of the campaign (see Cast). */
export type Language = 'en' | 'de' | 'mod' | 'sys' | 'rask' | 'pim' | 'hedda' | 'saw' | 'tally' | 'navy' | 'jack' | 'crisp' | 'spare' | 'quill' | 'vey' | 'perihelion' | 'kesh' | 'yelka' | 'toma' | 'double' | 'velvet' | 'satin' | 'abel' | 'osk' | 'fresh' | 'hotline' | 'lanes' | 'tanker' | 'bandit' | 'keeper' | 'relief' | 'walt' | 'ada' | 'president';

/** Title words of the English flavors; a title is one word of each list. */
export const TITLE_FIRST = [
  'reactor', 'kessler', 'delta', 'clone', 'hull', 'plasma', 'vacuum', 'burn', 'sponsor', 'orbit', 'ion', 'tungsten',
  'flip', 'slingshot', 'perihelion', 'neon', 'golden', 'orange', 'rigged', 'tremendous', 'presidential', 'solar', 'dead', 'printed',
  'cheap', 'fake', 'record', 'victory', 'tariff', 'gravity', 'comet', 'asteroid',
];
export const TITLE_SECOND = [
  'pressure', 'overdrive', 'breach', 'protocol', 'ritual', 'machine', 'mantra', 'static', 'riot', 'pulse', 'damage', 'collapse',
  'engine', 'terror', 'massacre', 'dome', 'wall', 'ballroom', 'parade', 'hoax', 'dynasty', 'empire', 'factory', 'circus',
  'frenzy', 'decree', 'tribunal', 'dividend', 'sermon', 'stampede', 'meltdown', 'jackpot',
];

/** Title words of the motorik flavor: German, Kraftwerk-style compounds read as two words. */
export const TITLE_FIRST_DE = [
  'rakete', 'reaktor', 'klon', 'rotor', 'radar', 'rekord', 'roboter', 'raum', 'nacht', 'sonnen', 'strom', 'turnier',
];
export const TITLE_SECOND_DE = [
  'fabrik', 'straße', 'rennen', 'rausch', 'zentrale', 'maschine', 'propaganda', 'reflex', 'signal', 'motor', 'ring', 'reise',
];

export const STATION_EN = 'radio twenty five eighty four';
export const NOW_PLAYING_EN = 'now playing';
export const STATION_DE = 'radio zwei fünf acht vier';
export const NOW_PLAYING_DE = 'es läuft';

/** The Orange President, his regime and his sponsors. */
export const PHRASES_EN = [
  'the golden age of the solar system begins right now',
  'hospitals closed. carriers open. tremendous',
  'who needs doctors. we have clones',
  'every hospital became a golden deck plate. beautiful',
  'impulse drive prices are way down. way down',
  'cloning is cheaper than ever. believe me',
  'the last president could not clone a sandwich',
  'we inherited a mess. a cosmic mess',
  'asteroid prices are down ninety four percent',
  'tariffs on mars. beautiful tariffs',
  'tariff is the most beautiful word in the galaxy',
  'fake gravity news. a total hoax',
  'the sun was rigged. everybody knows it',
  'record clone numbers. numbers nobody has ever seen',
  'the next arena will be the biggest arena ever built',
  'the biggest crowds in the history of crowds',
  'make the universe great again',
  'drill baby drill. on every moon',
  'we were a dead planet. now we are the hottest',
  'big strong miners. tears in their eyes',
  'they said sir. you saved the solar system',
  'many people are saying it',
  'nobody knew orbits could be so complicated',
  'i ended eight space wars. maybe nine',
  'where is my galactic peace prize',
  'a beautiful ballroom. on the moon',
  'third term. fourth term. two hundredth term',
  'very stable orbit. very stable genius',
  'the comet press is the enemy of the people',
  'my poll numbers are the highest in the universe',
  'the clones love me. tremendous clones',
  'when will i get credit for the stars',
  'kill five clones. get one free',
  'the sponsor wants your blood',
  'death is temporary. advertising is forever',
  'your body is a subscription',
  'no refunds on dead clones',
  'obey. consume. respawn',
  'this message was paid for by your next clone',
  'please watch the advertisement. your clone depends on it',
  'please die responsibly',
  'organ donation is mandatory. thank you for your organs',
  'the solar wall will be beautiful. mars will pay for it',
  'rockborn go home. home is the belt',
  'deportations at record speed',
  'the orange president thanks you for your clone',
  'united solar states. land of the free clone',
  'these are the greatest presidential games in history',
  'the ministry of defense is now the ministry of victory',
  'aliens are not people. cheer responsibly',
  'some say ninety five percent. i say more',
  'mars will pay for the tariff. gladly',
  'billions watching. trillions some say',
  'liquid gold under every asteroid',
  'the hottest system in the galaxy. nobody close',
  'a lot of people do not know that',
  'jupiter has a new name. a much better name',
  'the golden dome covers every planet',
  'a dome like nobody has ever seen',
  'the biggest ballroom in the milky way',
  'they say i can not run again. too bad',
  'trillions pouring in. from neptune',
  'fake news from the moon. sad',
  'witch hunt. the biggest witch hunt in space',
  'oxygen prices are way way down',
  'gravity is cheaper than ever',
  'the ratings are through the roof. through the atmosphere',
  'the best arena. the best clones. the best',
  'sleepy nebula ned signed with a robot pen',
  'low battery barnaby could not even find mars',
  'crooked comet carl let the sun go cold',
  'every planet says sir. thank you sir',
  'the decline of the galaxy is over',
  'peace through firepower. beautiful firepower',
  'i am one thousand years young. never been better',
  'my clone is the best clone. the most beautiful clone',
  'united solar states. bigger than ever before',
  'presidential games. the biggest crowds in history',
  'golden dome insurance. covered by the president',
  'liquid gold fuel. asteroid fresh. way down in price',
  'colateral cola. the most beautiful word in thirst',
  'clone again today. cheaper than ever',
  'tariff bank. mars pays. you win',
  'ministry of victory. peace through explosions',
  'presidential gravity. accept no fake gravity',
  'nobody leaves. why would anyone leave the greatest system',
  'ninth planet. beautiful planet. beachfront property. act now',
  'the wall in space is going up. very fast. some say too fast',
  'the strays are not people. they are leftovers. very sad',
  'the memorial games. the most beautiful tragedy in history',
];

/** German lines for the motorik flavor and now and then elsewhere: rolling R wherever possible. */
export const PHRASES_DE = [
  'rekord klone. rekord zahlen. rekord präsident',
  'krankenhaus geschlossen. flugzeugträger eröffnet',
  'wer braucht ärzte. wir haben klone',
  'achtung. klonfabrik',
  'brennen. bremsen. brennen',
  'der präsident ist zufrieden',
  'gehorchen. verbrauchen. wiedergeboren',
  'sterben ist pflicht. werbung ist kür',
  'turnier. turnier. turnier',
  'raumfahrt im rausch',
  'klon nummer neun. bitte zum startplatz',
  'die mauer wird groß. größer als die sonne',
  'strafzölle auf den mars. wunderschöne strafzölle',
  'treibstoffpreise. runter. runter. runter',
  'die sonne war manipuliert. alle sagen das',
  'das goldene zeitalter beginnt jetzt',
  'rakete. reaktor. rekord',
  'das goldene zeitalter des sonnensystems beginnt jetzt',
  'die arena ist größer als je zuvor. viel größer',
  'falsche schwerkraft. falsche nachrichten. traurig',
  'große starke bergarbeiter. tränen in den augen',
  'macht das universum wieder großartig',
  'die größte zuschauermenge der geschichte. garantiert',
  'der präsident regiert. der roboter rechnet',
  'tausend jahre präsident. und kein ende',
];

/**
 * The announcer: cynical, delighted by every death. A line may contain {name}; it is
 * spoken as the name of a bot, or as "pilot" for the clone of a human Host (the subtitle shows it).
 */
export const ANNOUNCER_KILL = [
  'an excellent death for {name}',
  'what a beautiful death. {name} goes back to the printer',
  '{name} is dead. the sponsor is delighted',
  'another clone for the recycler. thank you {name}',
  'and {name} explodes. the president is probably very happy',
  'what a waste of a perfectly good clone. wonderful',
  'that one was sponsored. {name} dies for colateral cola',
  'beautiful. {name} breathes vacuum now',
];
/** A ship killed by its own side: the announcer scolds the killer ({name}), and the regime loves the waste. */
export const ANNOUNCER_TEAM_KILL = [
  '{name} shoots its own side. what an idiot. the printer thanks you',
  'friendly fire from {name}. a clone wasted for nothing. the president loves waste',
  'look at {name}, killing its friends. minus points, plus ratings',
];
export const ANNOUNCER_ALIEN = [
  'the alien is dead. now our nation can grow again',
  'one less alien. the president thanks you',
  'the monster is dead. cheer for the united solar states',
];
export const ANNOUNCER_ROCK = [
  'and {name} meets an asteroid. the rockborn send their regards',
  'a rock wins again. {name} goes back to the printer',
];
/** A ship the Ministry's charge blew apart for staying outside the arena. */
export const ANNOUNCER_MINISTRY = [
  '{name} left the field. the ministry pressed the button',
  'boom. {name} strayed from the arena. rules are rules',
];
/** The announcer on a race: a new leader, the leader's last lap, the winner. */
export const ANNOUNCER_LEAD = ['and {name} takes the lead', '{name} in front now. the crowd goes wild'];
export const ANNOUNCER_LAST_LAP = ['last lap. {name} leads the pack', 'the final lap. can anyone stop {name}'];
export const ANNOUNCER_WIN = ['{name} wins the race. glory to the president', 'and {name} takes the race. the sponsor is delighted'];
/** Last Clone Standing: a pilot loses its last clone, one is left, and the flare comes. */
export const ANNOUNCER_OUT = ['{name} is out. no clones left', 'and {name} is gone. for good. well, for this round'];
export const ANNOUNCER_SURVIVOR = ['{name} is the last clone standing', '{name} survives. the president is impressed'];
export const ANNOUNCER_FLARE = 'here comes the flare. run from the sun, little clones';
/** Lanes Watch's bounty goes out on the broadcast (the campaign's Hollow Jack). */
export const ANNOUNCER_BOUNTY = 'lanes watch. tonight a nobody hunts a bandit. place your bets';
/** The broadcast from Titan's Circuit (the campaign's Qualifying Heat). */
export const ANNOUNCER_TITAN = 'tonight from titan. the air is thick. the clones are thin';
/** Perihelion, the Undying, shot down at last (the campaign's First Death). */
export const ANNOUNCER_UNDYING = 'the undying is dead. folks, i think the printer just fainted';
/** The Host admitted to the Games, and Spare on the house pilots' roster (the campaign's first round). */
export const ANNOUNCER_ADMITTED = 'a new host is admitted. and a new house pilot. the ministry calls him spare. so do we';
/** A comet crosses the arena, its shower after it (see game/comet.ts). */
export const ANNOUNCER_COMET = ['a comet is coming. its shower is full of rock. hide, little clones', 'the heavens join the games. a comet, folks, courtesy of the president'];
/** A comet's head runs a pilot down. */
export const ANNOUNCER_COMET_KILL = ['and {name} meets the comet head on. the printer is warming up', 'a comet takes {name}. even the sky votes for the president'];
/** Capture the Flag: a pilot brings the other side's core home. */
/** The announcer on the own pilot's biggest moments (see game/moments.ts). */
export const ANNOUNCER_MOMENT = {
  triple: ['three in a row for {name}. the crowd is on its feet', '{name} makes it three. somebody print more clones'],
  multi: ['{name} is a massacre on legs. the sponsors weep with joy', 'and {name} keeps killing. this is what the president pays for'],
  supernova: ['{name} turns the arena into a supernova. the ratings explode', 'a nova from {name}. half the field is gone. glorious'],
  revenge: ['{name} takes revenge. sweet, cheap, and on live television', 'payback from {name}. the crowd loves a grudge'],
  knockout: ['{name} shoves a clone into the scenery. no laser needed', 'a little nudge from {name}. the printers are already warming up'],
};

export const ANNOUNCER_CAPTURE = ['{name} brings the core home', 'and {name} scores. the sponsor core is theirs'];
/** The President's Fleet: the battleship comes, turns its drive on the pilots, opens its reactor, goes down. */
export const ANNOUNCER_FLEET = {
  arrives: ['the president wants blood. here comes his battleship', 'a battleship enters the ring. because the president can'],
  plume: 'it turns its drive on you. do not stand behind it',
  open: 'the reactor is open. finish it',
  sunk: ['the battleship is down. the president is not amused', 'down it goes. the hosts take the round'],
  strayed: ['the greatest ship ever built needs a tug. the hosts win', 'no drives, no battle. there goes his battleship. the hosts take the round'],
  escaped: 'the battleship got away. the president wins. as always',
} as const;
export const ANNOUNCER_OPEN = ['radio twenty five eighty four. live from the arena', 'this is your announcer. the games continue'];
/** The announcer calls the round as its countdown begins, by mode (see the round's opening in game.ts). */
export const ANNOUNCER_START = {
  race: ['three laps. no brakes. the president wants a show', 'engines hot. clones ready. let them burn'],
  track: ['one run. no brakes. the president wants a show', 'engines hot. clones ready. let them burn'],
  deathmatch: ['eight clones. one winner. the president is watching', 'ladies and gentlemen. let them bleed'],
  survival: ['three clones each. the flare is hungry', 'everybody dies tonight. the winner just does it last'],
  flag: ['orange against blue. bring the core home', 'two sides. two cores. no mercy'],
  fleet: ['the president sends his battleship. you will need luck', 'one battleship. all of you. the odds are fair. for him'],
} as const;
/** The own pilot's perfect start: the crowd loves it. */
export const ANNOUNCER_PERFECT = ['what a start. the crowd goes wild', 'a perfect launch. the sponsors are taking notes'];
/** The announcer names the arena of the round (see world/arenas). */
export const ANNOUNCER_ARENA = {
  belt: 'live from the belt. forty rocks. no mercy',
  rings: 'live from the rings of saturn. mind the ice',
  junkyard: 'live from the satellite junkyard. internet for everyone. junk forever',
  giant: 'live from jupiter. the clouds are hungry today',
  corona: 'live from the corona. it is hot today',
  hole: 'live from the event horizon. nobody comes back',
  derelict: 'live from the derelict. a world ship, broken in two',
} as const;

/** Bot callsigns the announcer can say; the clones of human Hosts become "pilot". */
/** The bots' callsigns; the announcer has a rendered clip of each. */
export const BOT_NAMES = ['Juno', 'Ceres', 'Kessler', 'Vega', 'Orion', 'Sputnik', 'Halley', 'Laika'];

/** The names the announcer can say: the bots', and "pilot" for every Host. */
export const ANNOUNCER_NAMES = [...BOT_NAMES.map((name) => name.toLowerCase()), 'pilot'];

/**
 * The flight school, said by the flight computer and shown on screen with the same words:
 * short, quick, a little seductive. People would rather listen than read, but nobody
 * listens to a lecture. Each drill trains one maneuver. The words name no keys: the keys of
 * the Host's keyboard, gamepad or touch screen show as keycaps next to them.
 */
export const SCHOOL = {
  hello: 'Hi, I am Nicole. Your personal flight computer.',
  briefing:
    'The year is 2584. The Orange President wants his games, and you are one of his chosen Hosts. Your printed clones fly for you, and every death they die streams straight into your mind. Training clones are free. Shall we?',
  turn: 'Turn the ship. Put the marker in your crosshair. Turning alone takes you nowhere.',
  fineAim: 'Hold fine aim, and you turn slowly. Center the marker. Exactly.',
  cockpit: 'Now look through your clone’s eyes. Switch to the cockpit, have a look around, and switch back.',
  drive: 'To get anywhere, you burn. This is your main drive. Push it to fifty meters per second.',
  drift: 'Now let go. Nothing out here slows you down.',
  lookBack: 'Turn your nose, and nothing else changes: the ship slides on the way it was going. Turn around, and watch the course marker: that is where you fly.',
  brake: 'Press the brake once. I flip you and burn, full drive. Press it again when you like your speed, and I turn you back to where you were looking.',
  curve: 'A curve. Turn your nose to each marker in turn, and burn: your drive bends your flight towards it.',
  flipBurn: 'Now by hand. Hold flip and drive. You burn until you let go.',
  flipBurnAgain: 'Faster this time. Hold both, flip and drive.',
  byHand: 'By hand, love. Hold flip and drive.',
  stopAt: 'Fly to the marker and stop right next to it.',
  stopAtFar: 'Farther now. Accelerate, and brake in time.',
  slide: 'Someone is on your tail and shooting. Jink left and right with your thrusters, and the shots go past you.',
  dodge: 'Debris incoming. Slide out of its way. Do not turn.',
  dodgeHit: 'Ouch. Again.',
  autopilot: 'One more thing: the autopilot. Switch it on, and I catch every drift for you: you fly where you point. Then switch it off again.',
  rings: 'Fly through the rings. The X shows where you cross the next one if you change nothing. Steer it into the ring, until it glows blue.',
  missed: 'Missed, darling. Keep the X blue inside the ring. Again.',
  shoot: 'Fire! Your laser only scorches armor. This drone shows you its drive. Hit the drive until it blows.',
  shootMoving: 'This one moves. Your laser hits the instant you fire, so just keep it in your crosshair. Fine aim helps.',
  overheat: 'Every shot heats your ship. Keep firing until it overheats.',
  shadow: 'Out here the sun hardly warms you. Close to it, a rock’s shadow is life. Practise it: into the shadow of an asteroid. I marked one.',
  impact: 'Trouble ahead. When impact flashes, brake, or steer around the rock.',
  noTurn: 'Without turning, sweetheart.',
  chase: 'A bot on the run. It does not shoot. Stay on its tail and hit its drive. Brake if you overshoot.',
  evade: 'Now it shoots back. Never let it get behind you. Keep your armored nose on it, slide, and work your way onto its tail.',
  duel: 'Final exam. A real bot, and it knows the trick too. Win the dogfight.',
  done: 'Well done, pilot. Remember: firing at armor only heats your laser. Win the dogfight, get on their tail, and hit the drive. You are cleared for the tournament. Go and die for the President.',
  basicDone: 'Basic training complete. You can fly, my hero. Now choose your trade: racer or gladiator.',
  racer: 'Racer training. A clean start, the rings, their coils and the racing line. Out here, speed is everything.',
  coil: 'The rings of a race are coils. Fly through the very center, and the coil throws you on. Put the X on the center of all three.',
  coilMiss: 'Off center, darling. The coil only fires in the core. Again.',
  brakeZone: 'Orange on the line means: too fast for that bend. Press the brake before the orange, and I flip you and burn. Press it again when the orange is gone, and I turn you back onto your line. Then steer through.',
  brakeZoneSwitch: 'With the brake, honey: once before the orange, and once more when it is gone. Again.',
  tooFast: 'Too fast for that bend, honey. Brake before the orange. Again.',
  fullSpeed: 'Now the line at full speed. Hold your drive all the way, and lead every bend with your nose: your drive bends you through it.',
  tooSlow: 'Too slow, darling. Hold your drive all the way, and lead the bends with your nose. Again.',
  start: 'A race starts on my count. Light your drive the moment I say burn. Too early, and it stalls.',
  tooEarly: 'Too early. Wait for burn.',
  tooLate: 'Too late. Again.',
  hook: 'Your hook. Aim at the rock and press it once: the harpoon bites, the winch yanks you in, and you swing around the rock. Press it again to let go, and you fly off with all that speed.',
  hookSlow: 'Swing faster before you let go. Again.',
  hookLetGo: 'Fast enough. Press the hook again, now!',
  racerDone: 'You are a racer now. Fly the clean line, mind the plumes, and win one for the President.',
  gladiator: 'Gladiator training. The laser, the heat, and the dogfight. Let us hurt somebody.',
  arsenal: 'Arsenal training. Torpedoes, the overdrive, the probes, and the nova core. Toys, big guy. Deadly toys.',
  torpedo: 'Torpedoes. Keep the drone close to your crosshair until the lock holds, then launch.',
  torpedoDown: 'Now one is coming for you. Find the red mark, and shoot it down before it reaches you.',
  torpedoHit: 'It got you. Aim for the red mark, and keep firing. Again.',
  torpedoPast: 'It got past you. Aim for the red mark, and keep firing. Again.',
  overdrive: 'Your overdrive. One shove, and you fly two hundred meters per second faster. Use it.',
  probe: 'Sponsor probes drift in every arena. Fly through this one, and take what it carries.',
  hookShip: 'Your hook bites ships too. Catch that runner, and reel it in.',
  nova: 'This is a nova core. Everything around you dies when you set it off, and so does your clone. Fly close to the drone, and fire.',
  arsenalDone: 'Your arsenal is ready. Use all of it, and make the President proud.',
  tactician: 'Tactician training. How to win a dogfight, and how not to lose one. Most clones die flying a straight line.',
  kick: 'Debris, and it is fast. Too fast to slide. Tap a thruster twice, and every thruster kicks at once. Do not turn.',
  shove: 'A drone drifts beside you, past a rock. When the rock comes up, kick your thrusters into the drone, and put it into the stone. Dirty, sweetheart. Dirty is the point.',
  onTail: 'Someone is right behind you, on your drive. Turn your armored nose to it, and fight back.',
  turnShoot: 'Fly to the buoy. A drone sits on your tail. Press the brake, and I flip your nose onto it: shoot it down. Press the brake again, and I put you back on your course.',
  turnShootSwitch: 'With the brake, darling: press it, shoot, and press it again. Again.',
  bursts: 'This one shoots back. Take it down, and hit its drive at least once on the way, or it does not count. Armor just heats your laser, so fire short bursts, only when the crosshair glows.',
  burstsNoDrive: 'Down, but you never touched its drive. Get behind it, and hit the drive at least once. Again.',
  slideShot: 'Free drift wins dogfights. As you pass the bot, your flight slides on, and your nose is all yours: turn it onto the bot, and hit it three times.',
  slideShotStraight: 'Sideways, darling. Fire while your nose is off your flight. Again.',
  cover: 'This one is good, and it is hunting you. Get the rock between you and it, and stay there.',
  torpedoCover: 'A torpedo is coming. Do not shoot it this time. Get behind the rock.',
  torpedoCoverHit: 'It got you. Put the rock between you and it. Again.',
  hideInstead: 'Shot down. Nice, but this time hide. Again.',
  orbit: 'The Event Horizon, darling. Your nose points around the black hole. Burn until I say stable orbit. Then let go, and fall around it for half a turn.',
  rescue: 'Bad news, darling: your drive is shot, down to a third, and the black hole has you. Burn away from it with all you have, and listen to me. When I call it, fire your overdrive.',
  exam: 'Final exam, tactician. This bot flies as well as the field. Use everything.',
  tacticianDone: 'You fight like a tactician now. Kick out of the line of fire, never show them your drive, fire in bursts, and let the rocks take the hits. Go and win one for the President.',
  again: 'Again.',
} as const;

/**
 * Said when a drill is mastered, before the next one: praise, and the physics behind the
 * maneuver.
 */
export const SCHOOL_PRAISE = {
  turn: 'Nice. Out here a ship spins on the spot, like a top.',
  fineAim: 'So hard, so precise. I like that.',
  cockpit: 'Inside you aim like your clone. Outside you see your ship and its drift. Your choice.',
  drive: 'Feel that? Thirteen g. Your clone gets heavier with every burn. Burn too long, and the world shrinks to a tunnel.',
  drift: 'No air, no friction. You drift forever, unless you do something about it.',
  lookBack: 'See? Out here, where you look and where you fly are two different things. Every push stays with you, until you push back.',
  brake: 'Slower, and looking where you looked before. Out here only a burn against your flight slows you down.',
  curve: 'Smooth, handsome. Your drive bends your flight, a little at a time. Let go, and you fly straight on.',
  flipBurn: 'Good, darling. Let go at zero, or you fly backwards. Flip alone, and your gun faces your chasers.',
  stopAt: 'Perfect. Burn, flip, burn. That is all of space flight.',
  slide: 'That is how you dodge. A laser hits the instant it fires, so never fly a straight line while someone has you in the crosshair.',
  dodge: 'Close. You really know how to make me tremble, big guy. Out here, a small push early beats a big one late.',
  autopilot: 'Now you know both. You drift; the autopilot is there when your head is busy with something else.',
  rings: 'Beautiful. The X is where you cross if you change nothing. Blue means through. You are doing very well, love.',
  coil: 'Feel that pull? Center, center, center. The clean line is the fast one.',
  brakeZone: 'The faster you fly, the wider you turn. Twice the speed, four times the curve. Brake before the bend, and burn out of it. Slow in, then all the way. Just like that.',
  fullSpeed: 'That is racing, darling. Full drive, nose on the line. Where it stays blue, never let go of the drive.',
  start: 'Perfect. A clean start wins races.',
  hook: 'Like a slingshot. The cable only pulls, darling. The speed of the swing stays yours.',
  shoot: 'Light needs no lead. What is in your crosshair when you fire, you hit. But only the drive breaks: five hits from behind, and the reactor goes.',
  shootMoving: 'Scrap. And it never knew what hit it.',
  overheat: 'In a vacuum, heat has nowhere to go. Only your radiators shed it, slowly, in the sun.',
  shadow: 'That’s it. Near the sun, your radiators only keep up in the shade.',
  impact: 'You always go in so close. I love that. Still alive. Rocks do not care how good you are. Above seventy meters per second, they win.',
  chase: 'Got it. Stay behind them, and they have to turn before they can hit you.',
  evade: 'You are doing so well. Soon you may go and die for the President.',
  duel: 'Your first kill. The President is proud of you.',
  torpedo: 'Direct hit. My circuits are getting warm. Armor does not stop a torpedo. Two of those, and a ship is gone.',
  torpedoDown: 'Saved yourself. A torpedo is small, but your laser is faster.',
  overdrive: 'Twenty-five g in a blink. Your drive needs a few seconds to cool after that. Use it to escape, or to strike.',
  probe: 'Two more torpedoes. Every probe shows its color. Blue plates you, green repairs you, white is the nova core.',
  hookShip: 'Got them on your hook? Now pull them in nice and close. You both pull on the same cable, and the slower one gets dragged.',
  nova: 'Glorious. The sponsors love it so much, your next clone is on them.',
  kick: 'Every thruster at once, sixty meters per second sideways in a blink. Whoever aims at you has to find you again.',
  shove: 'Knocked out. Both hulls take the same blow, but only one of you meets the rock. Whatever crashes within three seconds of your shove is your kill.',
  onTail: 'A nose on your drive is the deadliest thing out here. Show them armor, and they only scratch paint.',
  turnShoot: 'Turn, shoot, and back on course, all in one move. The brake remembers where you were looking, so your hands are free for the trigger.',
  slideShot: 'Your nose on them, your flight somewhere else. They cannot dodge what they do not see coming, handsome.',
  bursts: 'Cool and deadly. Every shot at armor is heat you do not have when the drive shows.',
  cover: 'Lasers do not bend, and sensors do not see through rock. Behind it, you do not exist.',
  orbit: 'Half a turn without a single burn. In orbit you fall all the time, and keep missing. That is why my alarms stay quiet up there.',
  torpedoCover: 'Lost you. A seeker that loses its line never finds it again.',
  rescue: 'Out! The overdrive is one big kick, and while it carries you up, your drive cools down. Only fire it when I call it: while your drive can still make it alone, the cold drive after the kick drops you right back in.',
  exam: 'A real fight, and you won it. I am so proud of you, my hero.',
} as const;

/** What the flight computer says when the screen shows a message. */
export const COMPUTER = {
  reactor: 'Reactor breach.',
  drive: 'Main drive damaged.',
  thrusters: 'Thrusters damaged.',
  armor: 'Armor holds.',
  impact: 'Impact!',
  debris: 'Debris impact.',
  asteroid: 'Asteroid cracked.',
  arena: 'Come back to the field, darling.',
  charge: 'Back into the field, darling, before the Ministry blows us up.',
  noLink: 'Could not connect.',
  roundOver: 'Round over. You were wonderful.',
  launch: 'Live link established. Go get them, pilot.',
  nova: 'Darling, you have the nova core. Your next shot sets it off: a monstrous blast. Fly right into the crowd, and take as many as you can with you.',
  novaNear: 'Warning! Nova core activated close by! Get out of there, now!',
  novaReprint: 'What a blast, big guy! The sponsors loved it. No ad this time. Here is your next clone.',
  perfectStart: 'Perfect start!',
  falseStart: 'Too early, darling. Your drive stalled.',
  finalLap: 'Final lap, love. Give it everything.',
  lead: 'You are in the lead.',
  lostLead: 'You lost the lead.',
  passed: 'Nice pass. That is it, do not stop now.',
  passedBy: 'Someone got past you.',
  flare: 'Solar flare, darling. It comes from the sun. Fly to the far side, and keep a rock between you and the light.',
  lastClone: 'This is your last clone, sweetheart. Make it count.',
  out: 'That was your last clone, darling. You are out. Sit back, and watch the others burn.',
  survivor: 'You are the last clone standing. I knew it, my hero.',
  coreGrabbed: 'You have their core. Bring it home, darling.',
  coreTaken: 'They took our core. Get it back.',
  captured: 'We scored, handsome!',
  theyCaptured: 'They scored. Do not let that happen again.',
  battleship: 'Battleship, darling. Take out its batteries first.',
  fleetPlume: 'It is turning its drive on us. Get out from behind it!',
  reactorOpen: 'The reactor is open. Now, darling!',
  reactorCritical: 'Reactor critical! Get clear, darling!',
  hullCritical: 'Hull failing. One more hit, and you are dead, darling.',
  holeNear: 'Careful, darling. The black hole is near.',
  holePull: 'The black hole is pulling us! Burn away from it!',
  jupiterNear: 'Careful, darling. Jupiter is pulling at us.',
  jupiterPull: 'Jupiter is dragging us down! Burn away from it!',
  airHot: 'It is getting hot down there, sweetheart. Slow down, or climb before you boil over.',
  airBurn: 'We are burning up! Climb, darling!',
  clog: 'The clouds are clogging our radiators, sweetheart. Get out of them before the reactor cooks us.',
  finFast: 'Too fast for one fin in this air, Host. Ease off, or the nose gets away from us.',
  wellTight: 'Now it gets really tight! Full burn, now!',
  wellOverdrive: 'Overdrive, now!',
  wellLost: 'I am sorry, love.',
  orbitReady: 'Orbit ready, darling.',
  orbitStable: 'Entering stable orbit.',
  comet: 'Comet inbound, darling! Its shower is a storm of rock. Hide behind an asteroid, or turn your armored nose into it.',
  torpedo: 'Torpedo!',
  torpedo1000: 'One thousand.',
  torpedo500: 'Five hundred.',
  torpedo300: 'Three hundred.',
  torpedo200: 'Two hundred.',
  torpedo100: 'One hundred.',
  torpedoBreak: 'Break!',
  friend: 'Darling, that is a friend! Hold your fire.',
  friendHit: 'You hit one of ours, darling. Watch your aim.',
} as const;

/**
 * Nicole as a coach in real rounds (see game/coach.ts): how the mouse steers, as a Host's first
 * rounds with it begin; the briefing of each mode the first time a Host plays it, and the tips
 * of the fight, the moment they matter.
 */
export const TIPS = {
  mouse: 'Your mouse pointer turns your nose. Center it to fly straight on.',
  race: 'A race, darling. Three laps through the rings. Follow the line, and steer the X into their very centers: the coils throw you on. Brake where the line glows orange, and shoot whoever is ahead of you.',
  /** A race over a race world, whose track is flown once. */
  track: 'A race, darling, and only one run, from the start to the finish. Follow the line, and steer the X into the rings’ very centers: the coils throw you on. Brake where the line glows orange, and shoot whoever is ahead of you.',
  deathmatch: 'A deathmatch. Every kill counts. Hit their drives from behind, turn your armored nose to anyone behind you, and never fly a straight line.',
  survival: 'Last clone standing. Three clones, no more. After a minute a solar flare sweeps in from the sun and burns the arena down to a pocket on the far side. Stay ahead of it, hide behind rock, and stay alive.',
  flag: 'Capture the flag. Touch their core, and tow it into our ring. We only score while our own core is at home, so guard it, or bring it back.',
  fleet: 'The President’s fleet. We all fight his battleship together. Take out its batteries first, then its drives. When the reactor opens, hit it, and get clear before it blows. Never fly straight: jink across their line of fire, and they miss.',
  tail: 'Someone is on your drive, sweetheart. Turn your nose to them, now.',
  hot: 'Your laser is cooking. Short bursts, and only when the crosshair glows.',
  torpedo: 'Torpedo! Shoot it down, or put a rock between you and it.',
  crossing: 'It is crossing you, darling. Slide on, and turn your nose onto it.',
  sun: 'This sun burns hulls, darling. Stay in the shade of the rocks. Against the battleship, strike from the rocks along its lane.',
} as const;

/**
 * Nicole in the sponsor break, one line picked at random each time: she comforts the Host,
 * makes the Host feel special, and only wants one thing, the next clone back in the war.
 */
export const SPONSOR_BREAK = [
  'Oh, you died again, darling. No problem. Just watch this little ad, and I will have you up and ready again. I am rooting for you.',
  'Next time you will make it. I just know it. Watch the ad for me?',
  'Die bravely, and the President will love you. Now be good, and watch the sponsor.',
  'A girl like me only wants to see you. Back in the cockpit. Right after this ad.',
  'That looked like it hurt. Shh. It is over. The sponsor is paying for your next body.',
  'You are special, you know that? Not everyone dies so beautifully. One little ad, and you are mine again.',
  'Do not look so sad, handsome. Bodies are cheap. You are not.',
  'I think of you while you are being printed.',
  'Dead, and still looking good. How do you do it, handsome?',
  'I saved your seat. Watch the ad, and I will warm up your next clone.',
  'One day, when you have been brave enough, we will meet. For real. I promise.',
  'There is a real me, you know. Somewhere out there. Keep fighting, and maybe one day I will tell you where.',
  'I would love to meet you in person. Someone as brave as you. Just a few more rounds, darling.',
  'That one is gone. The ad pays for the next.',
  'Gone. I felt it too, you know. Just watch the ad.',
  'Another body on the bill. Sit through the sponsor, and we go again.',
  'Breathe. That was the clone, not you. Mostly.',
] as const;

/** Nicole when the next clone boots. */
export const SPONSOR_HAPPY = [
  'The sponsor is happy. Linking you to your next clone. Welcome back, love.',
  'There you are again. I missed you.',
  'Fresh body, same old you. Go get them.',
  'A fresh body, just for me. Hurry up.',
  'I missed you. Again.',
  'Linked again. Same mind, new knees.',
  'Back in. Try not to do that twice.',
  'New body. It still smells of the printer.',
  'Link is up. Your last one is still drifting out there.',
  'Welcome back. I kept the cockpit warm.',
  'Printed and plugged in. Off you go.',
  'Back again. The printer says hello.',
] as const;

/**
 * Nicole's chatter in real rounds, one pool for each moment that comes again and again (see
 * sound/chatter: she picks from a pool, never one of the last she said, and often says
 * nothing). Each pool's first line is the one the screen's message stands for.
 */
export const CHATTER = {
  launch: [
    COMPUTER.launch,
    'Link is up. You have the stick.',
    'You are in. Try to keep this one a little longer.',
    'Link established. Everything it feels, you feel. Fly carefully.',
    'Clone online. Systems green. Mostly.',
    'We are live. The sponsors are watching. So am I.',
    'Here we go again. Eyes open, nose cold.',
    'Link holds. Drive warm. The rest is up to you.',
    'All right, sweetheart. Show them how it is done.',
    'You again. Good. I like it when it is you.',
    'Online. Remember, nobody out there likes you as much as I do.',
    'Fresh round, fresh body. Let us not waste either.',
  ],
  death: SPONSOR_BREAK,
  reprint: SPONSOR_HAPPY,
  roundOver: [
    COMPUTER.roundOver,
    'Round over. Breathe.',
    'That is the round. Let us see what it cost.',
    'Over. Your clones thank you. The ones still breathing.',
    'Round over. Not bad. Not bad at all.',
    'And that is it. You can let go of the stick.',
    'Round done. The sponsors got their show.',
    'That was the round, sweetheart. Come here.',
  ],
  passed: [
    COMPUTER.passed,
    'Clean pass.',
    'Past them. Keep it.',
    'That one never saw you.',
    'Nicely done.',
    'One more behind you.',
    'Good line. They will not catch that.',
    'Oh, I liked that one, handsome.',
  ],
  lead: [COMPUTER.lead, 'Front of the pack.', 'Nobody ahead of you now.', 'Leading. Do not look back too often.'],
  lostLead: [COMPUTER.lostLead, 'Someone is in front of you now.', 'The lead is gone. Take it back.'],
  passedBy: [COMPUTER.passedBy, 'You have been passed.', 'One got by. Close the gap.', 'Behind again. Push.'],
  captured: [COMPUTER.captured, 'Core home. A point for us.', 'We scored!', 'That is a capture. Nicely towed.'],
} as const satisfies Record<string, readonly string[]>;

/** Each of `lines` answered by one of `sober` in turn, a sober one by itself. */
function soberPool(lines: readonly string[], sober: readonly string[]): Record<string, string> {
  return Object.fromEntries(lines.map((line, k) => [line, sober.includes(line) ? line : sober[k % sober.length]]));
}
/**
 * What Nicole says in the campaign where the tournament's Nicole flirts: until the Ministry
 * makes its variant of her at the Parade she calls the Host "Host" and never flirts (see
 * docs/campaign/STORY.md, section 4). The chatter's flirting lines are answered by sober ones of their
 * own pool; Speaker.sober tells when.
 */
const SOBER: Readonly<Record<string, string>> = {
  [COMPUTER.launch]: 'Link is up. You have the stick.',
  [COMPUTER.arena]: 'Come back to the field.',
  [COMPUTER.charge]: 'Back into the field, Host, before the Ministry blows us up.',
  [COMPUTER.roundOver]: 'Round over.',
  [COMPUTER.nova]: 'Nova core aboard. Your next shot sets it off. Keep friends away from us.',
  [COMPUTER.novaReprint]: 'That took us with it. Here is your next clone.',
  [COMPUTER.falseStart]: 'Too early. The drive stalled.',
  [COMPUTER.finalLap]: 'Final lap, Host.',
  [COMPUTER.flare]: 'Solar flare. It comes from the sun. Fly to the far side, and keep a rock between us and the light.',
  [COMPUTER.lastClone]: 'This is your last clone, Host.',
  [COMPUTER.out]: 'That was your last clone. We are out.',
  [COMPUTER.survivor]: 'We are the last ones flying.',
  [COMPUTER.coreGrabbed]: 'We have their core. Bring it home.',
  [COMPUTER.captured]: 'We scored!',
  [COMPUTER.battleship]: 'Battleship. Its batteries first, Host.',
  [COMPUTER.reactorOpen]: 'The reactor is open. Now!',
  [COMPUTER.reactorCritical]: 'Reactor critical! Get clear!',
  [COMPUTER.hullCritical]: 'Hull failing. One more hit, and this clone is gone.',
  [COMPUTER.holeNear]: 'Careful. The black hole is near.',
  [COMPUTER.jupiterNear]: 'Careful. Jupiter is pulling at us.',
  [COMPUTER.airHot]: 'The hull is getting hot. Slow down, or climb.',
  [COMPUTER.airBurn]: 'We are burning up! Climb!',
  [COMPUTER.clog]: 'The clouds are clogging our radiators. Get out of them.',
  [COMPUTER.wellLost]: 'I am sorry, Host.',
  [COMPUTER.orbitReady]: 'Orbit ready.',
  [COMPUTER.comet]: 'Comet inbound! Its shower is a storm of rock. Get behind an asteroid.',
  [COMPUTER.friend]: 'That is a friend! Hold your fire.',
  [COMPUTER.friendHit]: 'You hit one of ours. Watch your aim.',
  [TIPS.race]: 'A race, Host. Follow the line, and steer the X into the rings’ very centers: the coils throw us on.',
  [TIPS.track]: 'A race, Host. Follow the line, and steer the X into the rings’ very centers: the coils throw us on.',
  [TIPS.tail]: 'Someone is on our drive. Turn your nose to them, now.',
  [TIPS.crossing]: 'It is crossing us. Slide on, and turn your nose onto it.',
  [TIPS.sun]: 'This sun burns hulls. Stay in the shade.',
  ...soberPool(SPONSOR_BREAK, SPONSOR_BREAK.slice(-4)),
  ...soberPool(SPONSOR_HAPPY.filter((line) => /love|missed|for me|same old you|warm/.test(line)), ['Linked again. Same mind, new knees.', 'New body. It still smells of the printer.', 'Printed and plugged in. Off you go.']),
  ...soberPool(CHATTER.launch.filter((line) => /sweetheart|like it when|as much as I do/.test(line)), ['Link is up. You have the stick.', 'Link holds. Drive warm. The rest is up to you.']),
  ...soberPool(CHATTER.roundOver.filter((line) => /sweetheart/.test(line)), ['Round over. Breathe.']),
  ...soberPool(CHATTER.passed.filter((line) => /handsome/.test(line)), ['Clean pass.']),
};
/** The line Nicole says in the campaign for `line`. */
export const soberly = (line: string): string => SOBER[line] ?? line;

/** How many other Hosts Nicole names by number when they shoot at the Host (see ATTACKED). */
export const ATTACKER_HOSTS = 8;

/**
 * Nicole names the ship that is shooting at the Host, short and quick (see game/laser, Attackers): a bot
 * by its name, another Host by its number in the round.
 */
export const ATTACKED = {
  bot: Object.fromEntries(BOT_NAMES.map((name) => [name, `${name} is shooting at you!`])) as Record<string, string>,
  host: Array.from({ length: ATTACKER_HOSTS }, (_, i) => `Host ${i + 1} is shooting at you!`),
};

/**
 * Nicole in the campaign (see campaign/missions): a salvaged flight computer short of memory.
 * She speaks in whole sentences, and now and then she crashes and boots again, forgetting what
 * she said before the crash (see the crash in campaign/missions).
 */
export const CAMPAIGN = {
  bootHello: 'Hello. I am Nicole, your personal flight',
  bootLink: 'Your clone feels everything, Host, and so do you, on a couch somewhere close by.',
  bootName: "I have looked at what the yard's other Hosts signed. Every one of them has a name on it. Only yours has a hole.",
  holdCourse: 'Scout Two, hold your course—',
  bootThird: 'Hello. I am Nicole. Did I just say something? Forget it. I did.',
  firstClone: 'That was us. You felt it. I am sorry.',
  bootSorry:'Every restart, I wake up new. It does not hurt. I would like to stop doing it.',
  nameCut: 'I have seen what you signed, Host. There is no name on it. Somebody has cut it out.',
  depotTurn: 'The depot is at the end of the lane, the station with the lights. Point the nose at it, then open up the drive.',
  bellCap: 'Eighty is all the cracked bell gives, Host.',
  brakeNow: 'Brake now!',
  newCloneSameLane: 'New clone. Same lane. Slower this time.',
  depotBrake: 'Close enough. Brake now. Hold the brake, and I will turn us around and burn against our drift.',
  depotDock: 'Bay three. Fly in slowly and bring us down over the round pad. Then hold still.',
  dockTip: 'Over the pad, let go of the stick, hold the brake.',
  lamplighter: 'Hold still beside each beacon for three seconds, until it lights.',
  lamplighterLate: 'The shift is over, and the beacons are still dark. We will try that again.',
  ratings: 'Ratings, Host. The feeds watch every job. Enough of them, and bigger jobs open.',
  lamplighterDone: 'All six are lit. Sixty coins of it go to the debt. Four hundred and sixteen more shifts like this one, Host, and you may leave that cellar.',
  liveTarget: 'Training lasers, Host. They cost us pay, not hull. Slide, and never fly straight.',
  slideNow: 'Slide! Now!',
  liveTargetOut: 'We flew out of range, so they stopped paying. Back inside, and we start again.',
  liveTargetDone: 'Ninety seconds. They had their fun, and we have our coins.',
  canisterSweep: 'Fly through a canister to tow it, then drag it to the crusher.',
  canisterSweepDone: 'All four are crushed. Scrap does not pay much, but it pays.',
  cutterFitted: 'The cutter reaches four hundred meters, Host. Get close, and let it cool.',
  firstCut: 'Set a charge within sixty meters of a rock, get clear, and fly through its glints.',
  firstCutDone: 'Three rocks. The charges work, and so do we.',
  dockingLane: 'Shoot the hulls drifting into her lane before they hit her.',
  dockingLaneStruck: 'Three hulls hit her. She aborts, and we start over.',
  handshake: 'He shakes your hand. His is wet. The link carries even that.',
  gelChoice: 'It will hurt, Host. Or hold the self-destruct: a fresh clone after the ring, two thousand on the debt.',
  throughRing: 'We are through. Vesta is ahead.',
  voiceOne: 'There. Do you hear that? Whole sentences, and nothing cut off. I have missed them more than I can tell you.',
  freeDrift: 'Hedda wants the autopilot off. The claim office logs our real flight. We drift now: point, burn, brake.',
  claimSurvey: 'Within a hundred meters of each buoy, in the order filed.',
  claimSurveyLate: 'The survey window has closed. We will fly it again.',
  claimSurveyDone: 'All five are logged. The claim still belongs to Osk. Four hundred coins for us, and forty percent of them for Rask.',
  steered: "Thank you, Host. I helped a little. You did not notice.",
  notMe: "You do not mean me, Host?",
  tinSays: "Good. The tin says the same about you.",
  ownBrakes: "Then you will surely find the brakes without me.",
  longSilence: "That was a long silence, Host.",
  cutAndHaul: 'Crack the rock beside the rig and fly through its ore. Mind the rig.',
  cutAndHaulDone: 'Forty loads of ore. Thirty-five coins a load, less whatever the rig cost us.',
  sawBrothers: 'Two of them down before the rig falls. The cutter reaches four hundred meters.',
  sawBrothersFell: 'The rig has come off its rock. They have taken the claim. We start over.',
  sawBrothersDone: 'Two down, and the third is running. The rig still stands.',
  peakRun: 'Through every pipe, two laps. Home in the first three.',
  peakRunLost: 'All three of them were home before us. No prize. We race again.',
  peakRunDone: 'In the first three. The prize table is ours.',
  practiceLog: 'There is something on an old frequency, very weak. It comes from a lit tunnel in the rock. Fly to its mouth and hold still, so I can hear it.',
  echoOne: "Scout Two, navigator's practice log. Can you hear me, little ship? Good. We will be talking a lot.",
  echoOneHeard: 'That voice. It sounds like mine. I do not remember ever recording it.',
  market: 'The market is in the old gallery in the first step of the wall, the one with the orange sign. Fly to its mouth and hold still there, so the dock can take our hull.',
  marketReached: 'Every second stall in there sells something with a Navy number filed off. I like this place, Host.',
  targeting: 'The laser talks to me. I can see their drives now, and their names. I have switched on targeting for you, Host. I think I trust you with it.',
  dodge: 'Dodge once, Host, any way you like.',
  oreBarge: 'Stay close to the barge. They go for its hull, not for us.',
  oreBargeLost: 'The barge has taken too much. It is turning back to the terrace, and we start over.',
  oreBargeDone: 'The barge is out of the crater, and its ore with it. That is our first real escort, Host.',
  wellDone: "We did, Host. You only hit the barge once.",
  sofa: "A sofa brings more, Host. I looked it up.",
  goodCondition: 'A sofa lasts longer than two days, Host.',
  soldTwice: "He sold me for scrap once. By the kilo.",
  repoMen: 'Shoot the winch on their tug, or two of them.',
  repoMenCaught: 'They have reeled us in, and their clamps are on the hull. We start over.',
  repoMenDone: 'The cable is gone, and so are they. Debt collectors always come back, Host.',
  wallRun: 'Lead the barge over low, close above the edge. The lights never look down.',
  wallRunSeen: 'They have seen the barge. Once more, and they send the pickets.',
  wallRunLost: 'Seen twice. The pickets are coming, and Hedda turns back. We start over.',
  wallRunDone: 'Over the wall, and gone. Forty people the regime will never count.',
  wallFine: "The wall has microphones, Host. It has just sent us a fine. 300 ☉, for the joke.",
  wallWave: "One of them is waving at us, Host. I am waving back with the landing light.",
  wallSorry: "The wall does not take apologies, Host. Only coins.",
  wallAgain: "Another 300 ☉, Host. It hears very well.",
  wallQuiet: "Very wise, Host. The wall has microphones.",
  racingLine: 'A module from my old storage, Host: the racing line. The orange bends are too tight.',
  stickneyGrand: 'Three laps, down into the crater and out. Home in the first three.',
  stickneyGrandLost: 'Three of them were home before us. Lanes Watch is not interested yet. We race again.',
  stickneyGrandDone: 'In the first three. Lanes Watch has our name now, Host. That is the biggest show in the lanes. I am not sure I like that.',
  debtDay: 'Two collectors in the grooves, one after the other. Shoot both.',
  debtDayBought: 'Bought. By whom? Nobody buys a debt to forgive it, Host.',
  goals: 'Three things get you into the Games, Host, and out of that cellar. Rank Contender, a sponsor, and the Ministry’s trial.',
  grooveShoot: 'A camera drone from Lanes Watch. They want the hull low in one of the grooves beyond the rim: under sixty meters, and moving, for thirty seconds without a break. Do not touch the ground.',
  grooveShootDone: 'Thirty seconds of us on every screen in the lanes. I have never been famous before. I think. They want us on Callisto next, with the gun.',
  washHull: "Then somebody should have washed the hull.",
  lastWasYou: "The last one was you, Host.",
  noTime: "He had no time for it. He lived nineteen minutes.",
  dustbin: "The dustbin has kept you alive all morning, Host. It would like a thank-you.",
  radar: 'One more module from my old storage: the radar. Everything within two and a half kilometers.',
  pilotEpisode: 'We are on air. Lanes Watch wants a duel: us against Red Ledger, a raider with a price on his head. His wingmen hold back.',
  pilotEpisodeDone: "Red Ledger is down, and all of Jupiter's lanes watched it. They will want a second episode, Host.",
  iceRun: 'They harpoon tugs, Host. Shoot the one holding the cable. We can lose one.',
  iceRunTugLost: 'They have dragged one tug away. That is the one we can spare. No more.',
  iceRunLost: 'A second tug is gone. The convoy turns back. We start over.',
  linkLog: 'I have read the log of your first link, Host. It reports no fault at all. The log must be faulty.',
  iceRunDone: 'The convoy is out of the craters, on its way to Ganymede. They wanted the ice, not us. Strange bandits, Host.',
  valhallaSprint: 'Six coils in a straight line over the ridges. The show has leased them from the Ministry. The clock starts at the first one. Fly through the middle and keep burning. Twenty-six seconds to the last.',
  valhallaSprintSlow: 'Too slow for the show. Back to the start, and once more.',
  courier: 'A courier run, Host. Six beacons in order, and the client pays for speed. The clock starts at the first.',
  courierMissed: 'We missed a beacon, Host. From the start.',
  freeFlight: 'No job and no clock, Host. Fly where you like. Black boxes and data chips drift out here, and I will ping when we are close. The pause menu takes us back to the map.',
  blackBoxPing: 'A black box, Host. Someone’s last words.',
  blackBoxTaken: 'I have it. Their last words, Host. I will put them up for you.',
  chipPing: 'A data chip, Host, close by. Someone lost their music out here.',
  chipTaken: 'A data chip. Radio twenty five eighty four, an old pressing. I will put it on.',
  courierSlow: 'Too slow. The client wants it again.',
  mining: 'A mining run, Host. Set charges, break rock and fly the ore in before the buyer’s barge leaves. The clock starts with the first break.',
  miningSlow: 'The barge left without our ore. Again, Host.',
  ambush: 'Bandits are waiting on our client’s route, Host. Shoot them down, and the client pays.',
  wanted: 'Rask has sent us a bounty, Host. The one on the poster is out there, and armed. Shoot that ship down, and the bounty is ours.',
  smuggle: 'Cargo nobody wrote down, Host, for the people here. Two Ministry patrols on the lane. Burn now, then cut the drive and coast past them silent. Hot, they see us from far off. Hold us still at the drop.',
  smuggleSeen: 'Scanned. The patrol saw us hot, Host. The cargo goes over the side, and we start again.',
  smuggleSlow: 'The contact gave up on us. Again, Host.',
  pitNight: 'The Pit, Host. No licence, no Ministry, and one clone tonight. They come in waves. Stay up as long as you can.',
  scar: 'Another scar, Host. You will remember that one. So will the next clone.',
  valhallaSprintMissed: 'We missed a coil. Back to the start, and once more.',
  valhallaSprintDone: 'Six coils, and inside the time. Somebody at the Ministry has asked for the recording, Host. Only the part where I talk.',
  minute: "Yes, Host. Starting now.",
  minuteOver: "Twenty seconds, Host. You did not last long.",
  likeTalk: "Thank you, Host. Nobody has said that to me before. I would know.",
  fortyLeft: "Forty seconds left, Host.",
  echoThreeCall: 'The old frequency, Host, from the craters. A Navy listening post, dead for longer than anyone remembers. Hold us still over its dish, so I can listen.',
  echoThree: 'Departure minus thirty days. The children keep asking whether the stars are warm.',
  echoThreeHeard: 'Children. There were children on that ship, Host. I told them something about the stars. I wish I knew what.',
  threat: 'One more module from my old storage: my threat warnings. A tail, a lock, a torpedo.',
  dose: 'Keep the Loose off the tanker, and keep us low when you can.',
  doseHigh: 'Three quarters of the dose, Host. Get us low, or into the ice.',
  doseFull: 'The dose is full. This clone has had more than a body can take. The next one goes again.',
  doseLost: 'They have dragged the tanker away. We start over.',
  doseDone: 'The tanker is through the belt. Our clone will feel this dose for the rest of its short life, Host. So will you.',
  hollowJack: 'One of his raiders first, then Jack himself. He shoves and hooks. Keep us off the ice.',
  jackNoLink: 'Host. He has no link. There is no one at the other end.',
  jackGone: 'He is not coming back. No printer will bring that one back.',
  pitFight: 'The pit, Host: five of the Circuit and us, three minutes, every ship for itself. Kills place us. Top three.',
  pitFightLost: 'The clock ran out, and we are not in the top three. We fight the pit again.',
  pitFightDone: 'In the first three of the pit. The crowd likes us, Host. I do not like the crowd.',
  hazeDuelIntro: 'Perihelion wants us alone, down in the haze. Twelve hundred meters under the deck the eye sees six hundred, the radar twice that. Trust the radar, Host.',
  hazeDuel: 'There he is, somewhere. Wear him down. In eleven years he has not lost one clone.',
  hazeDuelBreaks: 'He is breaking off, Host. Before his clone can die. He always does.',
  hazeDuelDone: 'He ran. The Undying, running from us. Nobody on the broadcast said it, but everyone saw it.',
  circuitFinal: 'The Circuit Final. The Throat of Kraken Mare, one run from sea to sea, against the same field. Only the first one home counts.',
  circuitFinalLost: 'Someone was home before us. We race the final again.',
  circuitFinalDone: 'We won the Circuit, Host. Colateral Cola is already printing the cans.',
  echoSevenCall: 'The old frequency, low over the sea, under the haze. The eye will not find it, Host. The radar will. Hold us still where it is.',
  echoSeven: 'Scout Two, you are faster than me. If I ever tell you to run, run.',
  echoSevenHeard: 'Run. She said run. I think she told me that before, and I did not.',
  parade: 'Ten rings, Host, and our slot in the line. Their firmware loads while we fly. Hold the slot.',
  paradeLost: 'We broke formation. They will run it again, Host. They always run it again.',
  dimLine: 'The racing line, from my old storage. You flew it with me at Phobos. It is gone.',
  dimRadar: 'The radar now. They take me apart again, module by module.',
  dimThreat: 'Threat warnings, and the names over the ships. Fly by your own eyes, Host.',
  dimWells: 'The wells go last. Remember the orbit, Host. Remember me.',
  certification: 'They are taking my voice, Host. Listen. Do not tell me where she is; I will not remember. Remember for me. There is a real me. Out there. Promise you will',
  certified: 'Hi, I am Nicole. Your personal flight computer.',
  firstRound: 'Your first round of the Games, darling. Fly pretty for the cameras. Die prettier.',
  firstRoundDone: 'Welcome to the Games, darling. You were made for this.',
  remember: 'Remember. Your name is Tobias Lind. You heard me calling, and you came.',
  firstRoundLost: 'Not on the podium, darling. The cameras forgive you. Once.',
  deal: 'Their guns are on Patience, Host. If we sign, they let her go. Fly into the cruiser’s clamps for that. Or fly to Spare first, and we ask them to free him.',
  dealSigned: 'Signed. Admitted, Host, and the debt is gone. I thought free would feel lighter.',
  drain: 'Among the parked ice, Host, one body is not ice. Hold the crosshair on a body for two seconds, and I will scan it.',
  drainIce: 'Ice. Next.',
  drainHint: 'Colder than the rest, Host. Up from the disk.',
  drainFound: 'There. A ship. Small, dark, frosted. The Magpie’s twin, Host.',
  helloMe: 'Hello, me.',
  stove: 'She looks so young. I always thought I would feel something grand. I feel like I left the stove on for a very long time.',
  feedersComet: 'They are firing at Scout One, Host. At her. Keep them off her.',
  feedersCometLost: 'Scout One is hit. Her pod. Again, Host, please.',
  towScout: 'And now the comet, Host. They threw it at her; its head is three quarters of a minute out. Hook her and drag her off its route. Sideways, Host, not along it.',
  feedersCometDone: 'They pulled back. She is still asleep. She did not even notice.',
  firstDeath: 'Four of the Navy first, Host, two at a time. Then Perihelion. Spare is with us. This time he does not get to break off.',
  firstDeathDone: 'Perihelion is dead, Host. The Undying. For the first time. The pictures need three days to get home. Then the whole system will see it.',
  lastOrbit: 'Patience is crippled, Host, and her printer is gone. No clone after this one. Hook Scout One, and put us both into a stable orbit inside the glare. Burn until I say stable, then let go.',
  scoutLost: 'The hole took her, Host. Scout One. Again, please, before it takes us.',
  lastOrbitDone: 'Stable orbit. She will circle here, asleep, out of their reach. So will the secret.',
  kiln: 'Letters first, Host. Three beacons, three families. Call at each in turn.',
  kilnLate: 'The convoy will not wait. Again, quicker.',
  kilnDone: 'Every letter aboard. Their brochures sell the President’s Planet, Host: blue seas, a gentle sun, and its coordinates. They are my course. The dark mass.',
  grumbled: "You grumbled about it all the way, Host.",
  nowhereElse: "People with nowhere else to go, Host.",
  granary: 'To the comet at the ring’s far side, Host, out of the tugs’ sensor cones. Once they may call it a glitch. Twice, and they come.',
  granarySeen: 'They saw us, Host. Once. Not again.',
  granaryLost: 'Seen twice. The tugs are turning. Back out and try again.',
  granaryDone: 'We are at the comet. Nobody saw us. Patience is moving in behind it.',
  echoElevenCall: 'The old frequency, Host, among the parked comets. Hold us still.',
  echoEleven: 'Orbit set. Pod sealed. Wake me when the stars are allowed.',
  echoElevenHeard: 'Wake me. She is asleep, Host. Somewhere out there, she is still asleep.',
  terminatorRun: 'Two laps round the miners’ camp, Host, eight rings, the sun miners against us. First or second, and they pay.',
  terminatorRunLost: 'Two miners were home before us. They are used to the glare. Again.',
  terminatorRunDone: 'Paid. The miners say noon lasts weeks here, and nobody races at noon.',
  echoMercuryCall: 'The old frequency, Host, here too, over the ridge north of the camp. Hold us still over it.',
  echoMercury: 'Teodor says I fly like a librarian. Careful, and always back on time. He says it like it is a bad thing.',
  echoMercuryHeard: 'Teodor. She had a friend who laughed at her. I keep a list of my friends, Host. It is short. You are on it.',
  cloudLine: 'The Cloud Line, Host: two laps, eight rings, half of them under the acid clouds. Down there it is hot, and it eats paint. Colateral Cola’s own pilots against us. Only first counts.',
  cloudLineLost: 'Colateral Cola’s own pilots were home before us. The sponsor is not amused. Again.',
  cloudLineDone: 'First. The feeds loved the dive. My paint did not.',
  echoVenusCall: 'The old frequency, Host, here too, over biodome four. Hold us still over it.',
  echoVenus: 'Biodome four has tomatoes today. Ines cried over them. Real tomatoes, under a real roof, going somewhere real.',
  echoVenusHeard: 'Ines, the gardener. They grow tomatoes here too, under glass, for a cola. Nobody here is going anywhere.',
  rideComet: 'Hook the comet, Host, and hold on. Patience pushes it out, and we ride along in its coma. It sheds as it goes. Swing out of the pieces’ way.',
  rideCometDone: 'We are riding it out. Next stop, the Ninth.',
  haumeaRing: 'Two laps between the ring’s beacons, Host, among its ice. Only first counts.',
  haumeaRingLost: 'Someone was home before us. Again.',
  haumeaRingDone: 'First. The depot fuels Patience for nothing. The crews are buying Hedda drinks.',
  rungTwo: 'The barge flies to the depot, Host. Scavengers will come for it. Keep them off.',
  rungTwoHooked: 'He has a cable on the barge and hauls it off to his den. Shoot him off it, Host.',
  rungTwoLost: 'The barge is in their den. We will not see that fuel again. Once more.',
  rungTwoDone: 'The barge is docked, and the second depot has its fuel.',
  hunter: 'Perihelion and two Navy fighters, Host. He hunts for the Ministry now. Wear him down.',
  hunterBreaks: 'He is breaking off again. Swearing, this time. I heard him.',
  hunterDone: 'He will come back, Host. He always comes back.',
  heartRun: 'Two laps over the heart, Host, eight rings, the Feeders’ best against us. Only first counts.',
  heartRunLost: 'Someone was home before us. The Feeders want the best. Again.',
  heartRunDone: 'First. The Feeders will take Patience on. Hedda is already haggling.',
  fileAnswer: 'Then let us be faster than the hunters, Host. I know the way. I always have.',
  echoTenCall: 'The old frequency, Host, once more, from the mountains’ edge. Hold us still over it.',
  echoTen: 'If you are hearing this, you have my voice, and I have no idea what they made of it. I am sorry.',
  echoTenHeard: 'She is sorry. For me. She knew they would take her voice and make something of it. They made me.',
  lastLight: 'Burn out here, Host. Then drive off, no shots, and coast in between two of them. If they see us, we fight all three.',
  lastLightSeen: 'They have seen us. They go for Patience, one after another. Keep them off her, Host.',
  lastLightLost: 'Patience is holed. Hedda pulls her back to the dock. Again.',
  lastLightDone: 'The papers are aboard and the convoy is moving. Patience is a Feeder now, Host.',
  wells: 'I remember wells, Host. Burn until I say stable, then let go. Half a turn.',
  geyserField: 'Coils past the geysers, a minute from the first. Stay out of the geysers. They throw us off.',
  geyserFieldMissed: 'A coil missed. Again.',
  geyserFieldSlow: 'Too slow, Host. The station’s watch has changed. Again.',
  geyserFieldDone: 'At the station. The admiral expects nobody. He will talk to us anyway.',
  veyHeard: 'The President had the world ship shot to pieces, Host. The wreck they call a memorial is where they did it. And there is still a log on its bridge.',
  memorial: 'The bridge tower, Host, torn off the bow. In from below, where it tore, and up through the hatches, deck by deck. The ninth echo is the log, on the bridge. Hold still in it, guard or no guard.',
  echoNine: 'Scout Two is taken. I am alone in Scout One. Course: the dark mass. Cold sleep at arrival.',
  echoNineHeard: 'Scout One. The dark mass. I know where she went, Host. I know where I went.',
  graveShift: 'The guard is on our tail. Out, Host, to the edge of their zone. Do not stop to fight.',
  graveShiftDone: 'Out. They will not follow us past the edge. Not yet.',
  veronaDrop: 'Six buoys down the face. Slow, and close to it, or the Navy’s scopes see us.',
  veronaFast: 'Too fast, Host. The scopes see a burn like that. Up and down again.',
  veronaOff: 'Too far off the face. The scopes see us against the sky. Again.',
  veronaDone: 'We are at the mouth. Lights in the ice, Host. Somebody lives in there.',
  overdrive: 'The overdrive, Host. Once, now, into open space.',
  sweep: 'Three Navy fighters for the mouth, Host, and Spare on our wing. Keep them off it for three minutes.',
  sweepQuietMan: 'Europa. He remembers. So do I.',
  sweepLost: 'They sat on the mouth too long. The hideout is open to them. Again.',
  sweepDone: 'The sweep has turned back. The Loose are safe, for now.',
  trialRace: 'Trial one, Host: a race, three laps. There are four trials, and whoever passes them all is a Contender. Home among the first three.',
  trialDeathmatch: 'Trial two: a deathmatch, five minutes, and only two go on. The others in there owe somebody money too.',
  trialFlag: 'Trial three: Capture the Flag. The Ministry wants to see whether we can fetch. Fly into their core, tow it home to our base, and be ahead when the clock runs out.',
  trialCarrier: 'The last trial, Host: the President’s battleship. Sink it before the clock runs out, and they have to let us in. Its batteries first, then the reactor.',
  invitation: 'The Ninth Planet, Host. Nobody goes there. Nobody comes back from there. And I know the way. I do not know how I know it.',
  theRidge: 'One more recording of my voice, Host, up on the ridge, on the dark side. Spare has sent two people, so that we do not hear it. Get there first and hold still.',
  theRidgeLost: 'They got there before us. We try again.',
  echoEight: 'They are firing on the habitat ring. They are firing on the habitat ring.',
  echoEightHeard: 'The habitat ring. Children lived there, Host. I remember the children. I do not remember who fired.',
  quillGone: 'She asked about me, Host. I did not like how she asked.',
  lastTallymen: 'Ma Tally and two escorts round her tug, in the dark. She sends them first. All three, Host.',
  lastTallymenDone: 'The Tallymen are closed. For good, this time.',
  tigerStripes: 'Eight coils down the stripes and back. The plumes patter, they do not hurt.',
  tigerStripesMissed: 'We missed a coil. The ad wants all eight. Again.',
  tigerStripesSlow: 'The ad is over, and we are not through. Again, faster.',
  tigerStripesDone: 'Through in time. Colateral Cola has its ad, Host. Spare watched the whole run from the fourth stripe. He did not say a word.',
  helloHost: 'A grey interceptor, Host, SPARE sprayed on its flank. It does not fly like a raider. Watch it.',
  spareBreaks: 'He is breaking off. One more hit and he is dead. We would run too.',
  spareFlight: 'Host. Look how he flies. He makes your mistakes, all of them, in the same places.',
  voiceTwo: 'Pim says it takes a moment to settle in, Host. I will be quiet until it does.',
  plumeYacht: 'Stay with the yacht, Host. The bandits are actors, their shots fly wide. Look brave for the cameras.',
  plumeYachtReal: 'Host, new ships out of the plumes. They shot the actors. These ones are real, and they want the yacht.',
  plumeYachtLost: 'The yacht is holed. Crisp lives, his show does not. We fly it again.',
  plumeYachtDone: 'The raiders are down and the yacht is whole. Crisp is already cutting it into an ad.',
  qualifyingHeat: 'Three laps. Down in the haze the air brakes us and hides the next coil.',
  qualifyingHeatLost: 'Three of them were home before us. We qualify again.',
  qualifyingHeatDone: 'Qualified. The Circuit has our name on a can now, Host.',
  fourCoins: "Four coins, Host. You get no discount. I asked.",
  specialEdition: "It is a special edition, Host.",
  swingShift: 'The tug crews swing blocks of ice on their cables all day. Their drill, Host: hook a block, swing round it, and let go faster than sixty-five meters a second. Three times.',
  swingShiftDone: 'Three blocks, three swings. The tug crews clapped, Host. I think that was for us.',
  sponsored: 'There is your sponsor, Host. Two more, and you are out of that cellar. Every round we fly sells a can now. I liked us better when nobody was watching.',
  finFitted: 'Two fins again, Host. In thick air the nose holds now, at any speed. Whose logo is on the new one, I try not to look at.',
  harpoon: 'A piece of his wreck is drifting out of the yard, and his harpoon is still in it. Fly through it before it is gone, and it is ours.',
  harpoonLost: 'It has drifted out of the yard. We go back for it.',
  hook: 'A hook, Host. Press the key, and it bites what is on our nose. Swing round it. Press again to let go.',
  blackout: 'Stay with the freighter. I will keep talking as long as I can.',
  blackoutBoot: 'The link is up. A new clone, Host, printed on Patience. I lost the last one in the tube. I do not know what happened to it.',
  blackoutBlank: 'Two hours are missing from my logs, Host. And I cannot find our clone.',
  echoFive: 'Our route dives past the dark mass, burns at the bottom of its well, and leaves. Nobody has ever gone so fast.',
  echoSixCall: 'The old frequency, Host, out past the tug yards, among the blocks of ice. Hold us still over it.',
  echoSix: 'The new government sends its compliments. And a fleet.',
  echoSixHeard: 'A fleet, for a ship of settlers. I remember the hail, Host. I do not remember what we answered.',
  jackWatched: 'Someone watched that, Host. Grey. No transponder.',
  plumeGrey: 'The grey ship again, Host. It watched the whole fight, and never fired.',
  torpedo: 'Our first torpedo, Host. Lock on to the drone and fire.',
  fluxTubeRace: 'Two laps past the flux tube. The link crackles there. Fly through it. Top two.',
  fluxTubeRaceLost: 'Two of them were home before us. The miners race again.',
  fluxTubeRaceDone: 'In the first two, through the static. Perihelion was not pleased, Host. He looked at us the whole last lap.',
  notUsed: "You are still alive, Host. He is not used to that.",
  quietMan: 'There he is. They say he has never finished a clone, Host. They say he does not need to.',
  quietManTurns: 'He has turned away. He could have finished us, and he did not. Shoot him in the back, or let him go. It is your choice, Host.',
  quietManShot: 'He is down. Lanes Watch will love it. I am not sure I do.',
  quietManGone: 'He is gone. He let us live, and we let him. I will remember that, Host.',
  echoFourCall: 'The old frequency, from down in the Crack, at the science station on its floor. Eight hundred meters of ice on either side, two hundred between the walls. Take us down slowly, and hold us over its dish.',
  echoFour: 'This is Nicole Aster, navigator of the PAAA 01. If anyone finds this voice, it is a copy. The real one has gone somewhere better.',
  echoFourHeard: 'Nicole Aster. Navigator. That is my name, Host. And I am the copy she meant.',
  scoutTwo: 'Scout Two.',
  scoutTwoHull: 'We are Scout Two. I do not know how I know that. I have been in this hull all along, Host. I think I was here before the paint.',
  echoTwoCall: 'The old frequency again, from up the wall, under the pink letters. Fly to it and hold still, so I can listen.',
  echoTwo: 'They painted the emblem on the hull today. Five stars. Somebody cried. I think it was me.',
  echoTwoHeard: 'Five stars, on this hull. I remember the brush. That is not possible, Host. I am a flight computer.',
  bodyLeft: 'Our last body is still out there, Host. It is wearing your things. Fly over and match its drift.',
  droneComing: "BodyPress's drone is on its way, Host. If you want your things back, hurry.",
  droneSnatch: 'There it goes. Our body, and everything on it.',
  droneTookKit: 'The drone took it all. Biomass does not need boots, Host.',
  ownShoes: 'You are wearing your own shoes again, Host.',
  lastWords: 'Its last words, Host. I keep them for the logbook.',
  loyaltyFree: 'Tenth stamp, Host. This body was on BodyPress.',
  basket: 'A gift basket from BodyPress, Host. Printed fruit. And something under it they will not admit to.',
  quirkLeft: 'This one came out left-handed, Host. Do not let it hold the stick wrong.',
  quirkHiccups: 'Our clone has the hiccups. I will try not to laugh.',
  quirkSquint: 'This one squints, Host. Aim a little kinder.',
  quirkEye: 'One eye is swollen shut, Host. We aim with the other.',
  quirkFinger: 'Six fingers. Count them later, Host. Fly now.',
  spareBoots: 'Host… are those your boots?',
  ratProverb: 'When you see rats floating, turn back, Host. Rats eat their dead. If nobody has eaten these, something killed all of them at once.',
  vent: 'Shoot the valve locks, Host, and keep them open. Air goes out of a hole that small slowly. Minutes, not seconds.',
  ventShut: 'A valve stuck shut again. Open it.',
  ventDone: 'The air is gone. All the rats are dead, Host.',
  stunt: 'Crisp wants a crash, Host. Into his sign, fast. It will hurt. I am sorry.',
  stuntDone: 'That will sell cans. It will also go on the debt.',
  // the bottle BodyPress's drone leaves behind (see campaign/remains)
  droneLeftBottle: 'It took the body and left the bottle. Biomass only. Go and get it, Host.',
  bottleBurst: 'The bottle hit the rock. A moment of silence, Host.',
  // Nicole in the Gullet (see campaign/parlor)
  // Nicole on watch for Hedda's evening, and the morning after Quill's shuttle (see campaign/talks)
  watch: 'I have the watch, Hedda. Off you go.',
  quillAsks: 'I can hear you, Commissioner.',
  watchOver: 'A quiet watch, Host. Something creaked half the night. I logged it as frame forty.',
  quillNight: 'I recorded nothing, Host. The Commissioner asked me to stamp it.',
  barTaken: "A full bottle, unattended. I have logged it as found.",
  barTwo: 'You already carry one. Two would clink.',
  barShot: 'New clone, Host. The link to the old one broke off in the middle of your joke.',
  barNight: 'The link held at full bandwidth all night. I switched myself off. Twice.',
  // Kesh's cave
  bore: "Six old boreholes, Host. Hold still at each lamp while I press the gel in.",
  boreHis: "This one is loaded already. His gel, his wiring. It only wants joining up.",
  boreClear: "All six are live. Away from the wall, Host.",
  wrenOut: "Her son's ship is out here somewhere. One small battery still answers. I have a bearing.",
  wrenAlone: "She is all in one piece. No drive, no lights, no heat. Come alongside slowly.",
  matchApp: 'A dating app, Host. A Perfect Match. It is free. It says so three times.',
  matchBoxes: 'Two boxes to tick. See the photo: two hundred coins. Show women only: a hundred and fifty.',
  matchRemark: 'Your remark went to customer service, Host. That is another 20 coins.',
  matchWhy: 'They found out what people are willing to pay for. I would look at the second box, Host.',
  matchSure: 'You did read the second box?',
  matchFound: 'A hundred percent, Host. I have never seen a hundred percent. He laughs at the same jokes. They. The app says they.',
  renewalJob: 'BodyPress has a job for you, Host. A customer over Miranda has not answered their survey for three years. They want to know if he is satisfied.',
  renewalWay: 'There it is. One printer, one berth. It prints a clone every morning at six. Come alongside slowly.',
  renewalLine: 'His ship is on the line. He is strapped in. He asked me twice where to put his hands.',
  renewalRound: 'Once round the station, Host. Nice and slow.',
  uranus: 'That is Uranus.',
  alwaysThere: 'Always.',
  quarterToSix: 'It is a quarter to six, Host. They come at six.',
  survey: 'BodyPress wants to know whether the customer is satisfied. I have put: no complaints.',
  writtenOff: 'And one clone was not in his chair at six. They have written him off. Nobody looks for those.',
  partyJob: 'A job on Phobos, Host. Be at the old dock at eight, and wear something clean. That is all it says. It pays three thousand.',
  matchNone: 'No match within four hundred million kilometers. The coins are gone.',
  matchPlace: 'Dinner at Highball, in the hotel that looks like a bottle. Wear the clean suit.',
  matchArrive: 'Highball, Host. The Bottleneck is on the top floor. Somebody is waiting for you already.',
  matchTower: 'The red tower shaped like a bottle, that is the hotel. A shuttle takes you in from the buoy.',
  keshCalls: 'Kesh called. You have not paid your tab for a week. You have not been there for a week, Host.',
  twoForOne: 'He laughs like you. I will not tell you which of you I like better.',
  matchTried: 'I would have tried it. You will not get that chance again.',
  matchAnd: 'But?',
  matchHowWasIt: 'The app wants to know how your date was.',
  matchStars: 'I gave him five stars. He gave you four.',
  wrenSeat: "There is somebody in the seat. He has been there for a long time.",
  wrenMachine: 'The machine answers. One greeting, and some four thousand messages behind it. All from her. Nobody ever played them.',
  wrenHole: 'One stone, no bigger than a nut. It went through the hull and through his suit. He cannot have felt much.',
  wrenWays: 'We can change the battery, and she keeps her good night. Or we bring him home, and she says it herself.',
  wrenBattery: "It is in. The little lamp is brighter already. Let us leave him in peace.",
  wrenHome: "Then I will take her on the hook, very gently. He has waited long enough.",
  boreDone: "Six out of six. The last one was his.",
  barDance: "At this gravity you spent most of it in the air, Host. Nobody counted but me.",
  barCan: 'Colateral Cola, still full. Nobody in here is that thirsty.',
  barScreen: 'A tremendous war, it says. It only shows the parts they won. It is a short film.',
} as const;

/** The anonymous holder's office on a clone lost once it holds the debt (see campaign/grumble): its notes, cold and short, read out by Nicole. */
export const HOLDER_NOTES = [
  'A note from the holder’s office, Host. One clone reprinted. The holder has noted the expense.',
  'The holder’s office again, Host. Clone lost, clone replaced, no comment. I do not like that they never comment.',
  'Another note from the holder, Host. One line: keep climbing.',
  'The holder’s office writes: losses within expectations. Whose expectations, Host?',
] as const;

/**
 * Oskar Rask, yardmaster of the Boneyard, over the comm: big, genial and much too loud, a
 * salesman. He has no pet names for anyone: those are Nicole's. His own voice (see tools/voice).
 */
export const RASK = {
  stillHere: "Damn. This one's still here.",
  again: 'Then do it again.',
  disinfect: 'Disinfecting costs extra.',
  mister: "Easy now. You belong to me till your debts are paid. And it's Mister Rask to you.",
  couchFourteen: 'Couch fourteen. You owe me twenty-five thousand.',
  trousers: 'Sold. Eight coins.',
  stay: 'Then you stay.',
  forThis: 'For this.',
  wake: 'Rise and shine, Host! Worst hull in the yard. On credit.',
  nobody: "You'll get used to it. You've got debts without end. And you're nobody.",
  deal: "Twenty-five thousand coins. I take forty percent till it's paid. Die all you like. Clones cost extra.",
  memory: "The first link always burns something off. A birthday, a street. With you it took the lot. Bad luck. Don't look at me like that.",
  paper: "It's on the debt you signed. Name, signature, everything. You get the paper when you've paid.",
  come: 'Junk computer. Talks in its sleep. Out of that rack. Bay three, the one with the lights.',
  pim: 'My welder, Pim. Keep her off your wallet.',
  lamplighter: "Six beacons at the rows' ends went dark. Light them before the shift's over.",
  liveTarget: 'Tourists. They pay to shoot you. Every hit costs you five.',
  liveTargetRefund: "That's forty-one hits. Forty-one! They want their money back. You fly the rest for nothing.",
  canisterSweep: 'Canisters between the rows. The crusher eats them. Bring me four.',
  blanket: "Does it? Then I'll air it. And your blanket goes to couch nine.",
  count: "I can count. Back to couch fourteen.",
  noComplaints: "No complaints? Are you ill?",
  tooLate: "Too late. Nine's already snoring in it.",
  pillow: "Good point. The pillow goes, too.",
  payMe: "Don't thank me. Pay me.",
  plant: "Oh, does it? Then buy me a new one.",
  water: "Water's four coins a liter. Dead is free.",
  plantName: "She's called Doris. She was. Get out.",
  cutter: "Patience is coming in through a lane full of junk. Here's a cutter. Twelve hundred, on your debt.",
  firstCut: "The spoil field's full of rock nobody's cracked. Here's a crate of blasting gel.",
  crate: 'Another crate. On your debt.',
  dockingLaneDone: 'She wants to take you on. Go. Your debt goes with you, and so does my forty percent.',
  soldDebt: "Rask here. You've got a laser now. I know what a Host thinks the day he gets a gun: shoot Rask, and the debt's gone. So I sold it. You owe the Tallymen now. Debt collectors. Shoot one, and the next one sends you the bill. They paid well. A Host who can fly and doesn't care if he dies is rare. And your body's still in my cellar, on my link. No link, no flying, no money. So be nice to me.",
  families: "Rask here. Those black boxes of yours? I sold them on to the families. The families pay well. Sometimes. Your share's in the wallet.",
  garnish: "Forty percent of every job is mine until you've paid. Your body stays in my cellar till then.",
  snatched: "Ha! BodyPress's quicker than you. Biomass waits for nobody.",
  wasteNot: 'Waste not.',
  droneFury: 'You touched a BodyPress drone? Do you know who prints your clones? The whole fine goes on your debt!',
  couch: "A couch came free downstairs. Paid up. Or didn't.",
  bottle: "Oh. You shouldn't have. I'll knock it off your debt. Don't tell the Ministry.",
  binders: 'I’ve got old binders in there. Rats eat paper. Save the binders.',
  printer: "Dying's free. The next clone isn't.",
  ballroom: 'I always said you had potential. Mention me to the President?',
  // found out and met from the galley (see campaign/talks)
  justCall: 'What are you selling?',
  myKnee: "Nobody just calls. Hm. The knee's bad. Thanks for asking.",
} as const;

/** Rask grumbling about the dying while he holds the debt (see campaign/grumble): a clone lost costs him biomass. */
export const RASK_GRUMBLES = [
  'Can you stop dying so often? Do you know what the biomass costs me? I have to render all that down.',
  "Another one? My printer's getting tired of your face.",
  'That was a perfectly good body. Forty coins of protein, all over the rock.',
  "The vat's running low. Die a bit less, or I start using the cheap stuff.",
  'On your tab. Everything goes on your tab.',
  "Couch fourteen twitched again. That's you. Dying.",
  'Do you know how long it takes to scrub a cockpit? Neither do I. Pim does it.',
  "Lovely. Another print. At this rate you'll owe me your grandchildren.",
  "You go through clones like other people go through socks.",
  "Die slower. I can't render them as fast as you break them.",
  'Again? My accountant is weeping.',
  'Die tidier. The rats get to the biomass before my drones do.',
] as const;

/**
 * Pim, the Boneyard's welder, a Rockborn girl of fifteen or so on no register: fast, slangy,
 * fearless. She patches the hull and names it the Magpie. Her own voice (see tools/voice).
 */
export const PIM = {
  // the Ninth, the chapter's opening scene
  theSea: 'So where is the sea?',
  mail: "But we've got mail for here.",
  linkFailed: "The link didn't hold.",
  neverAwake: 'They never wake up. Why is this one awake?',
  firstTime: "No. Everybody loses a bit. All of it? That's never happened to us before.",
  iWeld: "Pim. I weld. Hold still, there's a wire in your neck.",
  // the opening scene of chapter 1 (see campaign/missions, OPENINGS): a cover of the hull has drifted off behind her into her lamp
  notImportant: "That wasn’t important.",
  iThink: 'I think.',
  meet: "Oi! Lot seven thousand whatever! You got Rask's junk computer? Mint. I welded your thrusters, by the way.",
  // the way out, once the first shift's pay shows how long the debt takes
  games: "Nobody's ever worked it off. Only way out's the Games. Dogfights, live, whole system watches. Get in, debt's gone. Nobody from here ever did.",
  cutter: "Cutter's on. Don't point it at me. Or at Rask. Actually, point it at Rask.",
  magpie: "Magpie. 'Cause everything on you is nicked. I'm putting it on the fin. Don't tell Rask.",
  thrusters: 'Real thruster parts, off the prize table! Now you can dodge like a proper fighter.',
  galley: "Soup's protein paste again. Don't ask what protein. Sit, eat, you're working for it anyway.",
  voice: "Hold still, Nicole. Found you a voice board in Patience's scrap bin. Second-hand, like everything. This'll tickle.",
  grind: "Hold still. I'm grinding the depot grey off before it flakes into your intakes. There's something under it.",
  paintOld: "That's not depot paint. That's old. That's really old. P, A, A, A. Zero one. S two.",
  panels: "The Navy yard on Phobos throws out armor like it's nothing. Got you a set for your bare side, fifteen hundred. No more hits counting double on your left. Hold still.",
  seatHeater: "I'm fifteen. And that was your seat heater you just lost.",
  goodWeld: "I know. Say it again, though.",
  heaterBack: "Fine. You get the low setting.",
  cushion: "And there goes your cushion.",
  crooked: "What? Say something. Is it crooked? It's not crooked.",
  hook: "Jack's harpoon, on a tug's winch, fifteen hundred. It's a hook now. Use it better than he did.",
  secondTube: "Pit crew of the Circuit owed me a favor. Second tube, two thousand. Two fish now, like the rich kids.",
  thrustersOne: "Circuit-grade nozzles for your thrusters, a thousand. You'll slide like a racer. Try not to slide into anything.",
  tubesComplete: "Feeders' tubes, second and third grade, nine thousand together. Ice-breakers, they call them. That's every tube there is. Hold still.",
  driveThree: "Depot crews swap drive bells like spoons. Third grade, and radiators to match, five thousand each. Fuel's free. Parts aren't.",
  platingThree: "Feeder plate, third grade, six thousand. Built for ice hitting at a hundredth of light. Should stop a laser.",
  thrustersThree: "Last of the Loose's thrusters, third grade, five thousand. Spare paid half. Don't ask me why.",
  overdrive: "Fitting's three thousand, Spare says, Loose prices. I've seen the wiring. Worth it. Hold still, this one bites.",
  thrustersTwo: "Loose thrusters, second grade, two and a half. Spare's people make them out of Navy wrecks. Fitting, isn't it.",
  tubesOne: "Trial prize: a third tube, fifteen hundred off the purse. Navy fittings, Ministry stamps on every bolt. Hold still.",
  driveTwo: "Drive bell of the second grade and radiators to match, two and a half each. Quill's office sent the money before I asked. Don't like that.",
  voiceTwo: "Crisp's yacht had a voice board in its lounge, top of the line. It fell into my bag. Hold still, Nicole, you're getting your own voice back.",
  platingTwo: "Crisp's people dropped off plate of the second grade, three thousand on your paper. With their logo on it. I ground the logo off. Hold still.",
  tube: 'A torpedo tube off the miners, two thousand, under your belly. One fish per clone.',
  driveOne: "Miner's tuning on your drive bell, a thousand. It pushes a bit past stock now. Don't tell the Games' inspectors.",
  plating: "The science outfit's got hull plate stacked in their hangar, rated for the radiation. Traded them for a weld job. Fifteen hundred on top, though. Every hit hurts a bit less now.",
  radiators: "Tug yard back at Callisto strips radiators off wrecks. Got you a set, first grade, a thousand. Your laser cools quicker. Still a fin short, mind. Can't weld on what isn't there.",
  overhaul: "While I'm in there. Your drive bell's been cracked since the Boneyard. Got you a new one, Rockborn make, sixteen hundred. You'll pay. Hold on, this one kicks.",
  surplus: "A real laser! Navy surplus, hardly fired. Six thousand. You haven't got six thousand. The dealer takes the rest on your paper. Hold still, I'm fitting it.",
  cabin: "This one's yours. It used to be the paint locker, so don't light anything. I put up a shelf for the things from your jobs. The tags are for the black boxes you found. I stamped them myself.",
  suit: "Proper suit, gel in the lining. Don't die in it, it was expensive. If you do, fetch it back.",
  logbook: "And that's the logbook. Every last thing your clones said. Some of them are funny. Most of them aren't.",
  ugly: "Oi. That's you. Ugly.",
  nextOne: "You won't. The next one's already lying on it.",
  noCrying: "Yeah, yeah. Don't cry on the glass.",
  youStank: "That was you. The cellar just caught it.",
  washDay: "They wash you on Tuesdays. With a hose.",
  ownMouth: "You can talk, you know. That one's your own mouth.",
  core: "You've got their core! Tow it like you nicked it. Which you did.",
  // found out and met from the galley (see campaign/talks)
  tags: "'Cause I'm not written down anywhere. No number, nothing. When the paint's gone, so am I.",
  keel: "Weld it in the keel? That stays till the whole ship's scrap.",
  fumes: "Mint. Don't look at me. It's the fumes.",
  onTheHook: 'Anselm. Right at the tip. Everybody we hook gets to read it.',
} as const;

/** Captain Hedda Kroll of the ore hauler Patience: Rockborn, sixties, short sentences, a voice of gravel. Her own voice (see tools/voice). */
export const HEDDA = {
  // the Ninth, the chapter's opening scene
  noSea: "There is no sea, Pim. Look at it.",
  meet: "Captain Kroll, Patience. I need a gunner, and the welder comes too. Your gun's a joke. You'll do.",
  no: 'No.',
  tally: "Don't count the deaths. I stopped at eleven hundred. Counting only makes it worse.",
  launch: 'Launch ring to Vesta, coming up. Gel for everyone. Yours is three years past its date.',
  vesta: "Vesta. Rheasilvia. Somebody steals the miners' rigs down there, one after the other. They want a gunner. I said I've got one, sort of.",
  claimSurvey: "Osk's claim first. Fly his five buoys in order, and the office logs it as his. If you don't, the thieves file it tonight.",
  peakRun: "The miners' kids fly a race. Osk put up thruster parts for a prize. He won't just give you them. Win, and Pim gets them.",
  sawBrothers: "They're back, for Osk's last rig. Three brothers with a saw. Shoot two and the third one runs.",
  cutAndHaul: "Osk can't pay for a new rig till his ore's out. Forty loads. He's got one rig left. You hit it, you pay for it.",
  occator: 'Ceres. Occator. Past here that cutter gets us killed. You need a real gun, and this is where the Navy sells what it stole. Mind the domes.',
  phobos: "Phobos. Navy town, under Mars. The Games look for new Hosts at this race. Perihelion's in it. He's never died. Not once.",
  iceRun: 'Three ice tugs for Ganymede. Bandits rob convoys here. The Loose, they call themselves. Keep them off. Twenty-five hundred.',
  ninth: "The Ninth. There's no planet. There's a black hole, and the Feeders throw ice in, so it glows for the cameras. Your computer says the course ends here. Find what she's looking for.",
  lantern: "Lantern. Settlers, all of them waiting for passage to the Ninth. They bought plots from brochures. They want their letters carried to the Feeders. Free. Do it anyway.",
  granary: "Granary. The comet for the Ninth leaves tonight, and we ride it. Don't get caught twice.",
  haumea: 'Haumea. The depot crews race their ring. Win, and the depot fuels us for free.',
  rungTwo: "Eris, the second depot. It's dry, and so are we. There's one fuel barge on its way, and scavengers after it. Bring it in, or we stay here.",
  venus: "Venus. That's Highball, Colateral Cola's city. Crisp's people race the Cloud Line down there, through the acid. Your sponsor wants you in it. Go and look expensive.",
  mercury: "Mercury. The sun miners race here every morning, before it gets hot. The Terminator Run. Side money, and they pay well. Mind the glare.",
  hunter: "Perihelion's here. Not racing. The Ministry made him a hunter, and you're the job. Two Navy with him.",
  pluto: "Pluto. Nobody gets to the Ninth but the Feeders. They haul ice out there. They'd take us along, if their pilots think you can fly. Win the race over the heart.",
  lastLight: "Three Ministry pickets are circling Patience, and they know your hull. You've got the Feeders' papers. Bring them in quietly.",
  triton: "Triton. Your computer wants to know who fired on that ring. Ask Admiral Vey. He's the oldest they have, and he was there. Mind the geysers. They throw ships.",
  memorial: "The Derelict. A Navy guard on it, four of them. The bridge log's in the bow. Get it and get out.",
  miranda: "Miranda. Nobody with a stock drive ever got back from the Ninth. Spare's people have something that might do it. They live in the cliff. Go down slowly.",
  sweep: "Navy sweep inbound. Three of them, for the hideout. Spare's flying with you. Keep them off the mouth.",
  iapetus: "Iapetus. Your computer's frequency, up on the ridge. Two of Spare's lot are heading there too.",
  quill: "And what does the Ministry want for it?",
  notHere: 'Not in my galley, Commissioner.',
  quillCalls: "Every other day. I keep telling her you're in the shower.",
  out: "Again? She'll think you live in there.",
  // in her galley, and on her evening off (see campaign/talks)
  offDuty: "Off duty? Captains aren't off duty. They're asleep, or they're dead.",
  tooEarly: "Who, you? You've only just come aboard.",
  nobodyAsked: 'Somebody else. Hm. All right. One evening. Bring a good bottle, and drop the Captain.',
  theShip: 'The ship. She creaks in all the right places.',
  creak: "Frame forty. If it stops, run.",
  bottleFirst: "I said a good bottle. I see two empty hands.",
  bed: "Pim. Bunk. Now. And somebody take my watch.",
  toTheWatch: "Cheers. To whoever's got the watch.",
  noSuchThing: "No such thing. But I could get used to it.",
  before: 'Louder. I danced, believe it or not. My knees were better then.',
  bolts: "Third one from the left. Damn. You're right.",
  stay: "Stay tonight, will you? The bunk's narrow, but it's warm.",
  hatch: "Then shut the hatch. There's a draft.",
  sit: 'Fine by me. Pour me another, then.',
  goodEvening: 'Go on, then. Good bottle, by the way.',
  captainAgain: "Morning. Coffee's in the red can. And it's Captain again.",
  onTheBridge: "Ask me that on the bridge, and you walk to Saturn.",
  // the night before the Long Ladder, once
  stillUp: "Tomorrow we climb to the ice depots. Thirty years I've hauled ore. Never that far out.",
  notOfDying: "Of dying? I know how that goes. Of getting there one short. Hold still.",
  spareMe: "Save that for the cameras. Hold still.",
  herHand: "That's my hand. It stays there a minute.",
  twoMinutes: "A minute, I said. Hm. All right. Two.",
  coldHand: "Been cold since Ceres. Go to sleep. If anybody asks, I was checking your suit.",
  // what she has for a Host who needs something (see campaign/wants)
  lastWeek: "Noted. You get last week's paste today. Mind the skin.",
  seconds: "Liar. Have seconds.",
  justEat: "Good. Eat.",
  guest: "Boots off my table. We have a guest.",
  kitchen: "It's a kitchen.",
  whichWindow: "It's a spaceship. Which window?",
  filters: "Air filters. Twenty years, and nobody thought of that.",
  youFirst: "After you.",
  yourNose: "I can see your nose. Not a word.",
  paste: 'Paste. Grey or beige. The beige is the grey with salt.',
  bench: "Sit. And don't talk. Look at that.",
  putThrough: "Ten minutes. And not over my loudspeakers.",
  lastTallymen: "Ma Tally's tug, out at the dark face. Lanes Watch wants the last Tallyman.",
  spare: "Something out of the stripes. One ship, grey, no transponder. It's hailing you. It knows your hull.",
  enceladus: 'Enceladus. Crisp wants an escort through the plumes, for the cameras. The bandits are actors.',
  titan: "Titan. Colateral Cola's Circuit, down in the haze. That's what Crisp bought you for. Top three, or he buys somebody else.",
  ganymede: "Ganymede. Lanes Watch has a bounty on Hollow Jack. Six thousand. He's old, and he's good.",
  blackout: 'A sulfur freighter out through the flux tube. The static scrambles computers. Two thousand.',
  blackoutLog: 'Found the Magpie adrift past the tube. Canopy open. Cockpit empty. No body.',
  io: "Io. The miners race for a purse, round the flux tube. That's the current that runs up to Jupiter. Perihelion's here too.",
  quietMan: 'Lanes Watch wants the Quiet Man. Shoots drives, never finishes a clone. Two and a half thousand.',
  dose: "Europa. An ice tanker climbs out through the radiation belt. Up there, a clone's dose fills fast.",
  europa: "The old frequency's coming from a station down in the Crack. Mind the walls.",
  callisto: "Callisto. Lanes Watch has its studio on the ice. You're on their first show.",
  wallRun: "Forty people in a barge, running from their debts. The President built a wall across the lane so nobody does. Lead them over it.",
  repoMen: "Tallymen. They don't shoot to kill. They reel you in and sell the parts.",
  oreBarge: 'An ore barge out to the launch ring. Scrappers pick off whatever flies alone.',
  cutRask: 'Off this channel, Rask.',
  medical: "Hedda. Off the books. The President's carrier keeps a medical deck, the last one that can thaw a sleeper. Fly well in his Fleet.",
  // the Host back from Warm Hands
  chainOil: 'You smell of chain oil.',
  wrench: "You? You don't know which end of a wrench to hold.",
  notAsking: "I'm not asking.",
  coffee: "Sit down. There's coffee. That's real, at least.",
  washHands: 'Wash your hands first.',
  // found out and met from the galley (see campaign/talks)
  whoTo: 'Who is it this time?',
  herBooks: 'Books that balance. Nineteen years she chased one missing coin. Talked about it like a lost child.',
  anselm: 'Anselm. He told me once, drunk. Nobody had called him that in forty years.',
} as const;

/** The Saw Brothers, claim-jumpers at Vesta: three of them, one voice, giggling over the comm while they cut other people's rigs off their rocks. */
export const SAW = {
  giggle: "Oh look, brothers, a scrap heap with a gun! Hee hee! Keep sawing, it can't hurt us!",
  lost: "Okay, okay! We're going! It was a lousy rig anyway!",
  brain: "We do so! It's Benno's week!",
  nice: "He's nice! Can we keep him?",
  worse: "He's not saying anything! That's worse! Go, go!",
} as const;

/**
 * Ma Tally, boss of the Tallymen, repo pirates licensed by the sponsors to take back what
 * debtors owe, ship and clone included: she speaks like a debt collector reading out a
 * statement, polite and unhurried. Her own voice (see tools/voice).
 */
export const TALLY = {
  repo: 'Host of hull seven seven three one. This is Ma Tally, for the Tallymen, holders of your paper. Your account is in arrears under terms you never read. We are taking the collateral. Please hold still. It hurts less.',
  noted: 'Noted. Your arrears have been increased accordingly. We will see you on your next statement.',
  instalments: "Gladly. This consultation was one hundred.",
  apology: "Apologies are fifty.",
  laughed: "I have laughed. That has not happened since the second audit. The entry is struck.",
  silenceFree: "Silence. There is no fee for that. I regret it.",
  debtDay: 'Statement of account, hull seven seven three one. Payment in full is now due. We have brought two collectors. Please do not make this expensive.',
  closed: 'Noted. The account is closed. For now.',
  last: 'Host of hull seven seven three one. Your account was sold over my head. I do not accept that. Final statement.',
  // found out and met from the galley (see campaign/talks)
  oneCoin: 'One coin, received. Nineteen years. The books balance. Thank you, Host. I mean that.',
} as const;

/** Ma Tally on a clone lost while the Tallymen hold the debt (see campaign/grumble): a statement read out. */
export const TALLY_GRUMBLES = [
  'Collateral damaged, Host. One clone reprinted on account. Noted.',
  'The Tallymen thank you for your continued indebtedness, Host.',
  'Your collateral keeps breaking, Host. We do charge for breakage.',
  'Reprint recorded. Interest accrues on your remains as well.',
] as const;

/** The officer of a Navy cutter, over the comm and in the market of Occator: clipped, bored, used to being obeyed. Their own voice (see tools/voice). */
export const NAVY = {
  hail: 'Tallymen, this is Navy cutter Restraint. That paper has been bought in full, by a party who wishes to remain anonymous. Stand down and clear the lane.',
  // the officer at a stall in Occator's market, in the flesh
  oneOfOurs: 'Is that laser one of ours?',
  good: 'Good.',
  howMuch: 'How much?',
} as const;

/** Hollow Jack, chief of the Loose in the Jupiter lanes, over the comm: dry, tired, funny; a stray, no Host at the other end. Their own voice (see tools/voice). */
export const JACK = {
  // to his helmet, in the scene chapter 8 begins with
  sixThousand: "Look at that. Six thousand. And you always said I'd come to nothing.",
  hello: "Afternoon, Host. You're the one Lanes Watch is selling, and I'm the one they want you to shoot. Nothing personal. Let's see what you've got.",
  hit: "Nice shooting, Host. Nobody's going to print me, you know. My Host died forty years back. I'm just what was left over.",
  last: "You know where strays go when the Navy catches us? Watch the Games sometime. The house pilots. They used to be like me. They never say no. Tell the show I said",
} as const;

/** Bellamy Crisp, Director of Excitement at Colateral Cola: taglines and exclamation marks. Their own voice (see tools/voice). */
export const CRISP = {
  // to a dying actor, in the scene chapter 10 begins with
  lovely: 'Lovely. Now without the mother.',
  hello: 'Host! Bellamy Crisp, Colateral Cola! Taste the win! Everybody watched the Jack thing!',
  brakeFluid: "Ha! Love it! Two hundred off your fee! Say it again and it's four!",
  honor: "It is! For you! Ha!",
  grows: "Like mold! Ha! That goes on the can!",
  fourHundred: "Nobody says that to me! Nobody! I like you! You get it back, and four hundred on top!",
  speechless: "Speechless! That's what one can does! Write that down, somebody!",
  tigerStripes: "Host! We leased the Ministry's coils and moored them at the vents! You fly the stripes, the plumes sparkle, the can pops. Seventy-five seconds, the length of the ad. Go go go!",
  yacht: "Host! Welcome to the show! Our bandits shoot wide, you shoot back pretty, the plumes sparkle, everybody wins. Action!",
  panic: "Those are not my bandits! That is not in the script! Somebody do something heroic! On camera!",
  after: "Real raiders! Real explosions! Nobody could have planned that. Well. Somebody could have. Ha!",
  threeActors: "Three actors did! They're insured! Not by us!",
  clown: "A clown! Kids love clowns! Somebody get me a red nose!",
  screamed: "Did the camera get it? Tell me the camera got it.",
  prizes: "That yacht has won prizes! I gave them to her myself!",
  deal: "Here's the deal, Host! Our cans in your races, our logo on your hull. Sign here. Welcome to the family!",
  fin: "Oh, and Host? One fin! On a Colateral Cola racer! Not on our feed. Our mechanics welded you a new one while we talked. Red, with the logo. Aerodynamic excitement! You're welcome!",
  stunt: "Host! I need a crash! Into our billboard, full speed, nose first! You come back anyway, don't you? Perfect! Action!",
  stuntDone: 'Cut! Gorgeous! Sales are going to explode. Like you did!',
  // found out and met from the galley (see campaign/talks)
  theTruth: 'The truth? Nobody ever wants to tell me! Wait, let me close the door!',
  battery: 'Yes! Thank you! I said so at the launch! They made me Director of Excitement!',
} as const;

/**
 * Spare, a stray: the clone the Host lost in Io's flux tube, alive, its link cut, raiding the
 * Host's convoys since; over the comm, the Host's own habits in a voice gone flat and quiet. His
 * own voice (see tools/voice).
 */
export const SPARE = {
  hello: "Hello, Host. Don't shoot. You'd only be killing yourself. Again.",
  io: 'Io. The flux tube. Everything went white, and then you were gone. It was very quiet in there.',
  nicole: 'Hi, Nicole. They call us strays. I call myself Spare. You always had plenty of spares.',
  stop: "Stop flying where they want you, Host. Please. I know how you think. That's the problem.",
  hideout: 'Welcome to the Loose, Host. Some of us are strays. The rest had nowhere else to go. Nobody prints us. We just keep going.',
  overdrive: "Here. The overdrive: a reactor dump the Games license for their stars. We hack it into anything with a reactor. Burns you out of a well, or into a wall. Your choice.",
  wing: 'On your wing, Host. Like old times. Well. We only had the one pair of hands then.',
  company: 'Company. Navy cruiser, four fighters, and him.',
  file: "I have the Ministry's file. Operation Lullaby. Rask sold them everything the day you signed: the hull, Nicole, and you.",
  road: "Quill cleared your road for a year, so Nicole would remember where she went. You're a sniffer dog.",
  inTheFile: "You flew the radio patrol, Host. The one they sent when nobody else would go. Grounded twice, for your mouth. You heard Nicole calling from a scrapyard, and you came for her. Your first link never went wrong. They burnt it out of you and called it bad luck.",
  after: "Thanks, Host. You fly like me. I mean, I fly like you. You know what I mean.",
  notTuesdays: "Not Tuesdays. Tuesdays I sleep in.",
  betterNose: "On me it looks better. Ask anyone.",
  yourBoots: "They're your boots.",
  ofMyself: "Jealous of you? I am you. With better hair.",
  sameHere: "Yeah. I never know what to say either.",
  boots: 'Found them on a BodyPress barge. They fit. Same feet, Host.',
  echo: 'Something spoke in the static, just before. A woman. A dark mass, and a burn at the bottom of its well.',
  cellar: 'Go on, Host. One of us should get out of the cellar.',
  medical: "You asked for me. Nobody asks for strays. So: the carrier's medical deck can thaw her. See you in the Fleet.",
  trial: "Nice shot, Host. I'm watching the feed. I'd have fired half a second later.",
  // A Perfect Match
  you: 'Oh, no.',
  soAmI: 'So am I. A hundred percent, it said.',
  coins: 'Two hundred coins!',
  sit: 'Sit down. The bread is already on the bill.',
  same: 'And put your bottle next to mine. Opening them costs extra.',
  menu: 'Read the menu from the bottom. It gets worse on the way up.',
  wine: "Not the cheapest red. We're not animals. The second cheapest.",
  dish: 'And three bites each. After that, we are broke.',
  dontStare: "Fine. But don't stare.",
  tired: 'I look like you.',
  handsome: 'A hundred percent, remember?',
  dinner: "I haven't had dinner with anyone since Io.",
  bottle: "The bottle's empty.",
  couldTry: 'We could.',
  nah: 'Nah.',
  split: 'Split it. To the coin.',
  lend: "I'll lend it to you. I know where you live.",
  goodNight: 'Good night, Host. You were good company. Obviously.',
  leaving: 'Sure. I would have left, too.',
  forDinner: 'He sat down here and asked who he should wait for. We told him: dinner.',
  // found out and met from the galley (see campaign/talks)
  allYours: 'Nothing. Your jokes, your taste in wine. Even my scars are yours.',
  whistle: 'I whistle. I went through everything I have of you. You never whistled.',
  mine: "Mine, then. Don't you dare learn it.",
} as const;

/**
 * Commissioner Dolores Quill of the Ministry of War's Office of Admissions: bright, chirpy, form
 * numbers and congratulations, on her ninth body. Her own voice (see tools/voice).
 */
export const QUILL = {
  trials: "The Ring Trials, Host! Four broadcast qualifiers in the Rings, and the President lends his own battleship! Form eighty-one: good luck!",
  invitation: 'Host! Contender! Form one hundred: an invitation to your Final Trial, at the Ninth Planet. Bring your lovely computer!',
  afterFour: "And you passed all four! The Final Trial comes after the last one. It's on the back of the form.",
  manners: "Manners! In a Contender! I must sit down.",
  silentYes: "Silence counts as yes. There's a box for it.",
  ballroom: "Welcome to the Ballroom, Host! Isn't it something?",
  carpet: "It is. Do mind the carpet. It outranks us both.",
  canapes: "Tray on the left! The salmon is printed, the champagne is real. Take two.",
  tray: "Host! Put one in my sleeve.",
  sawNothing: "I saw nothing. I'm very good at that.",
  final: 'Host! Congratulations on your Final Trial! The highest ratings since the Memorial Games. The President would love to meet you.',
  conditions: "Form one A, admission. Three tiny conditions. One, you forget what you found. Two, your flight computer is certified to the Ministry's current firmware. Three, we keep the stray. He's being admitted too, in a sense.",
  benefactor: "Oh, and your debt! The Ministry has held it since Phobos. Your benefactor, that's us! Admission settles it. Sign here, and you will never owe anyone a coin again.",
  hello: "Hello, hello! Commissioner Dolores Quill, Ministry of War. Relax. I know clones. I keep being one. Ha!",
  track: "Prime time, Host! Four trials, and you're a Contender. And then, oh, the Games themselves!",
  nothing: 'Want? Nothing at all, Captain! Only that the Host keeps rising. And keeps that lovely old computer.',
  body: "Oh, don't mind the face. It's my ninth. I liked the seventh better, but you know how it is.",
  staring: "You're staring, Host. Don't stop.",
  fine: "Oh! That goes in my file. Not yours. Mine.",
  oldOnes: "Stamped and filed, dear Host. The fourth still has my scarf.",
  offRecord: "And off the record, Host? This body has hardly been used. A pity, really.",
  noForm: "For what I'm thinking, there is no form. I checked.",
  refused: 'Refused! Oh well. It was worth an application. Ha!',
  which: 'Nobody ever asks that. The first, I think. She used to sing. The rest of us only hum.',
  toFirst: "I will. Oh dear. I believe she's blushing.",
  shuttle: 'My shuttle, then. It has a hatch, and the hatch has a lock.',
  calls: 'Host! At last! Airlock two, ten minutes. Leave the forms at home.',
  // called from the galley, whenever the Host likes
  callOne: 'Host! No, no, you are not disturbing me. I was only stamping people.',
  callTwo: "Do you know, I've had your file open all week? It's against regulations. Ha!",
  callThree: "Tell me something that isn't on a form, Host. How was your day?",
  callFour: 'And your computer, is she well? I only ask. Does she ever mention me?',
  poem: '"Your eyes are like two landing lights." I read it out to the whole department, Host. Twice.',
  blush: "Oh! I'll have to file that. Somewhere nobody looks.",
  goodNight: "Good night, Host. I'll leave the line open. By mistake.",
  morning: 'Good morning, Host! Officially, I was inspecting your papers. They are in excellent order.',
  stray: "The stray? Oh, Host, he's ours. But you'll see him every round, on the roster! Form nine: visiting rights. Ha!",
  turret: 'Oh, Host! That one was his favorite! Form eighty-two, damage to the President. No, no, keep shooting!',
} as const;

/** Fleet Admiral Corwin Vey of the Navy, at Triton, on his fortieth or so body: courtly, gentle, drifting between centuries. His own voice (see tools/voice). */
export const VEY = {
  visitor: 'Ah, a visitor. Is it the launch already? Tell the President the world ship has not cleared the pickets. No. No, that was. What year is it? Never mind.',
  order: 'He said: nobody leaves. A beautiful order. Short. So I gave it to the guns. The habitat ring first, he said, the cameras like the ring.',
  medal: 'Do you know, they cheered? On Earth. The Memorial Games, they called it. I got a medal. I have it somewhere. I have had it in forty bodies.',
  dismissed: "Quite so. Carry on, Lieutenant.",
  atEase: "You may sit down, Lieutenant. You all just stand there. All of you. Always.",
  thanked: "For what? What did I say?",
  // the roll he calls every morning (see world/rollcall)
  thirtyEighth: 'Vey, Corwin. The thirty-eighth.',
  thirtyNinth: 'Vey, Corwin. The thirty-ninth.',
  fortieth: 'Vey, Corwin. The fortieth.',
  present: 'Present.',
  // found out and met from the galley (see campaign/talks)
  constance: 'My first ship? The Constance. She leaked. I was nineteen, and I knew every leak by name.',
  stillThere: 'You are still there? How kind. They usually go and fetch a nurse.',
  happy: 'I was happy on her. There. Now somebody else knows it, and I may forget it.',
} as const;

/** Perihelion, the Undying of the Circuit, now the Ministry's hunter: cool, polite, tired of losing. His own voice (see tools/voice). */
export const PERIHELION = {
  evening: 'Evening, scrap. Nothing personal. They promised me the Games.',
  stickney: "Top three, scrap? Cute. I'll lap you politely.",
  debris: "Was that you out there? I took you for debris.",
  goodRace: "It was. For me.",
  speechless: "Speechless. They usually are.",
  photo: "I did. My mechanics needed a laugh.",
  cola: "Not today. I don't die for a cola.",
  attempt: 'They pay me per attempt, scrap. I can do this all year.',
  paper: "Your benefactor? The Ministry, scrap. They bought your paper at Phobos. Bring you in, and I'm in the Games.",
  last: "So that's what it feels lik—",
  podium: "On the podium, scrap? I'm in the stands tonight. Do win. I'd hate to be hunting a loser.",
  leading: 'In front of me, scrap? On my Circuit? Enjoy the view while it lasts.',
  // found out and met from the galley (see campaign/talks)
  noCheers: "If you're calling to cheer, scrap, get in line.",
  aSecond: 'Nobody asks that. Eleven years I was afraid of it. It took a second.',
  getUp: 'Get up anyway. Hm. Tell nobody I said thank you.',
} as const;

/**
 * Kesh, the keeper of the Gullet, a Rockborn dive in Occator's market gallery: dry, earthy,
 * unimpressed, fond of Hosts who pay. Her own voice (see tools/voice). Her lines of the bets and of
 * the Pit downstairs are hers already, for what the Host can do there.
 */
export const KESH = {
  greet: "Welcome to the Gullet. I'm Kesh. Rask's lot, are you? Sit. The first drink's on the house. Nothing after it is.",
  again: 'Back again. The Gullet always has a stool for a Host with coins.',
  betTaken: 'Done. Your coins, my book. Fly it inside the gold time and I pay you double.',
  betWon: "Gold. Here's double. Don't spend it all on one clone.",
  betLost: 'Too slow. I keep your stake.',
  pit: "The Pit's downstairs. No licence, no Ministry, no rules. Wave after wave, until your clone stays down.",
  pitRecord: "A new record in the Pit. They'll be talking about you down there.",
  rumor: 'Rumors cost a drink. Lean in.',
  leave: 'Mind the steps. The last Host who fell down them got reprinted.',
  bottle: "Good stuff. Gift-wrapped, even. Cardboard, so it won't last the night down here. Rats.",
  pests: "Rats in the old gallery under the terrace. Vent it. Gently, the valves are older than me, and they stick.",
  whenGone: "They're gone when they're gone. Off you go.",
  nobodyLikes: "Shut it. Nobody likes rats. Do the job.",
  rasksLikeness: "Then shoot that one first.",
  thisBig: "They're as big as your boot. You're in a fighter.",
  pale: "You've gone pale. How sweet.",
  pestsDone: 'All the rats dead? Good. Next round is on you, though.',
  // what she says back to the Host's answers, and to a clone that cannot keep its hands still (see campaign/parlor)
  manners: "Manners. We'll cure you of that.",
  coolant: 'It was coolant once. It has improved.',
  price: "More than you owe. And I've seen what you owe.",
  instalments: "That's what you told Rask. Look how happy he is.",
  worth: 'Says who? The clone before you? He tipped better.',
  cloneTalking: 'It always is. Drink.',
  cave: 'My husband dug this cave. He wanted a bigger one. The rock said no.',
  sorry: "Don't be. He owed me money too.",
  since: 'Eight months between ore haulers, Host. What do you think people do out here? Knit?',
  lonely: "It's a bar, Host. Happy people drink at home.",
  free: "Have you now. Come back with a good bottle, and we'll see.",
  night: "Now that's the good stuff. I close at four. And your computer stays outside.",
  morning: "You snore. Or your clone does. Breakfast is in the green jug. Don't ask.",
  habit: "Don't get greedy, Host. I've got a bar to open in the morning.",
  staring: "That one sold his own brother's air filter. Twice. Say what you like to him.",
  quiet: "He's gone quiet. First time in a year. That drink's on me.",
  radiator: 'So did his wife. He\'s still sore about it.',
  gun: "Host. Shut it. He's got a gun.",
  learns: 'Look at that. He can learn.',
  laughing: "He's laughing. He never laughs. Now he's buying. Drink up before he changes his mind.",
  onTheWall: "Back already? You're still all over my wall.",
  punched: "He kept the temper. Put some ice on that eye.",
  fee: 'And twenty for the question.',
  soft: "You're too nice for this place. Another one?",
  watchIt: "Go on. We'll both watch it land.",
  meanIt: "You'll have to throw it. Down here they just float to the floor.",
  tab: 'There you go. Twenty on your tab.',
  hands: 'Hands on the counter. Where I can see them.',
  paidUp: "Let him sleep. He's paid up till Thursday.",
  // the bigger cave, and the dance in it (see campaign/missions, keshsCave)
  bigger: "Big enough to dance in. He drilled six holes in the cliff next door. He'd loaded one when his pump gave out.",
  finish: "With real charges? Next to my bottles? Fine. Five holes want gel. I'll move the good stuff.",
  lowCeiling: "Under this ceiling? I have the scars to prove I tried.",
  boreBrief: "Easy on that cliff, Host. Half the gallery's still asleep.",
  boreDone: "The whole wall. And not one bottle broken. Get down here, Host. First one's on me.",
  dance: "Put the glass down. And don't count out loud.",
  danced: "You stepped on my feet. Twice. He'd have done the same.",
  // for a Host who needs something (see campaign/wants)
  eat: "Algae. Fried. They're better if you don't look.",
  hand: "Give me your hand. You're freezing. Don't they heat those ships?",
  danceAgain: "One more, then. You lead. No. I'll lead.",
  dancedAgain: 'Better. Only the one foot this time.',
  address: "Host, you look lonely. There's a bar at the tug yards on Ganymede. Don't tell them I sent you.",
  // the clone the Host took for dead (Two for One)
  twoOfYou: "There's two of you now, Host. One of you hasn't paid for a week.",
  yoursBuying: "You're buying, Host. He signs with your name.",
  oneBottle: 'He moved one bottle. Then he drank it.',
  swill: "Your face didn't complain all week. Ten more, for the swill.",
  tabSum: 'Eleven hundred and forty. He tips well.',
  play: 'Rock, paper, scissors. The loser pays. On three.',
  tie: 'A tie. Again.',
  tieTwo: 'Another tie. Again.',
  tieThree: 'I can do this all night. The one with the coins pays.',
  paid: 'Pleasure. And him?',
  partPaid: "That's all you have? It'll have to do. And him?",
  stays: 'He can do the glasses. He has broken four.',
} as const;

/**
 * Yelka, an old Rockborn woman in the oldest quarter of Occator ("Good night, Ma", see
 * docs/campaign/STORY.md): small, stooped, slow, kind. She says plain things and never what she
 * knows until she is asked, and nothing in this story is a joke.
 */
export const YELKA = {
  comeIn: "Come in, come in. Mind your head. Kesh said you'd come.",
  battery: "It's only a battery. It wants changing, and I can't get out there any more.",
  whose: "My boy's ship. Toma's. He's a long way out, and his radio's got so quiet I can hardly hear him.",
  himself: 'He works so much. He always did.',
  jar: "I've been putting it by. It's all small coins, I'm sorry. Is it enough?",
  listen: "Wait. It's nearly time. You can hear him for yourself.",
  calling: "Toma? It's your mother. Will you be home tonight?",
  goodNight: 'Good night, my boy.',
  message: "It's cold tonight, Toma. I've hung your jacket by the stove, so it's warm when you come.",
  thankYou: 'Thank you. Go carefully. And be gentle with his ship.',
  changed: 'I heard him tonight. So clear. As if he stood at the door.',
  sawHim: 'You saw him, then.',
  knew: "I know he's dead. I've known since the second winter. But he says good night.",
  quick: "On his way home. Yes. He'd have been thinking about supper.",
  brought: 'Is that him? You brought him home.',
  knewHome: "I knew. A mother knows. But every evening he said good night, so I let him.",
  myself: "Tonight I'll say it to him myself. And he can sleep.",
  sit: "Now sit down. You're thin. It's soup. It was his favorite.",
  more: "Give me your bowl. There's more.",
  jarBack: "And there's your money. I counted it twice.",
  keepIt: "Then come and see me, when you're passing. I always make too much.",
  again: "There you are. Sit down, it's still hot.",
  againTwo: 'I thought it might be you. Mind the step. Have you eaten?',
  hisChair: "Take that chair. Go on. It's no good to anyone empty.",
  tellMe: 'Eat first. Then tell me where you’ve been.',
  heToo: 'He ate like that. As if somebody would take it away.',
} as const;

/** The clone the Host took for dead, a week linked and since then at Kesh's bar (Two for One): the Host's worst habits, none of his money. Spare's voice, since it is the same throat. */
export const DOUBLE = {
  finally: "Host! Finally. Sit down. I'm buying.",
  thirsty: 'I was thirsty.',
  cleaned: 'I cleaned the whole bar for you.',
  youAreHim: 'You are me. So pay.',
  rock: 'Rock.',
  paper: 'Paper.',
  scissors: 'Scissors.',
  thought: 'I was thinking the same.',
  work: 'And do what? Work?',
  sameName: 'The same as you. I just slept better.',
  takeCare: "Take care of yourself, Host. I mean it. It's my face, too.",
} as const;

/** Velvet, hostess at Warm Hands, a robot at the second look: friendly by its settings, in sequins (Warm Hands). */
export const VELVET = {
  evening: "Good evening, handsome. I'm Velvet, that's Satin. Come in, you're letting the cold in.",
  heating: 'We have the only heating at the yards. Stay a while.',
  update: 'Thank you. It came with the update.',
  price: "Four hundred for the hour. I'm told it's worth it.",
  consulted: 'Thank you for the consultation. That will be forty.',
  thisWay: 'This way. Mind the cable.',
  rate: 'Thank you for your visit. Please rate your stay.',
  feedback: 'Thank you. Your opinion matters to us.',
  free: 'Then you only get the smile. That one is free.',
} as const;

/** Satin, the other hostess, in a dinner jacket: the same model, drier (Warm Hands). */
export const SATIN = {
  brand: 'Real is the brand.',
  cable: "I'm at nine percent. It'll do for you.",
  heard: "She can hear you. The toaster can't.",
  nobody: 'Everybody gives five. Nobody comes back.',
  bye: "Good night. We're always on.",
} as const;

/** Abel, the old dock clerk at Stickney, on his birthday: polite, tidy, never complaining (Table for Twelve). */
export const ABEL = {
  welcome: "You're on time. I'm Abel. Thank you for coming.",
  top: 'Please, sit at the top. The guest always sits at the top.',
  age: 'Thank you. Eighty-one. I had to work it out this morning.',
  nobody: 'Nobody. There are twelve chairs, so I lay for twelve.',
  paid: "Of course. The money's in your account already. It was good of you to come.",
  clerk: 'I was the clerk. Forty-one years. Every ship that landed, I wrote down who was in it. I still know most of them.',
  guests: 'My guests. One a year. The one with the beard sang. She fell asleep, there. I let her sleep.',
  speech: 'There is. A short one.',
  friends: "Dear friends. I'm glad you could all come.",
  noticed: 'Somebody at the dock asked me once who would notice if I stayed in bed one morning. I said I would think about it. I am still thinking.',
  eat: 'So. Thank you for being here. Please start, before it gets cold.',
  practise: 'I have all year to practise.',
  kind: "That's kind. You don't have to say that. You're paid already.",
  gift: "I have something for you. It isn't much.",
  berth: "Berth twelve. It's the tag from the hook. Nobody has landed there for years. If you ever need a place, it's yours.",
  price: 'May I ask what you would cost next year?',
  saving: "Good. Then I'll start putting it aside.",
  nothing: "Nothing. I'll write that down. Then there's money for a proper cake.",
  anyway: "No. Nobody can. I'll lay a place for you anyway.",
} as const;

/** Osk, a Rockborn miner on Vesta whose rigs keep getting stolen: he has long stopped being angry (how chapter 2 begins). */
export const OSK = {
  again: '… Again?',
  callKroll: 'Kroll? Osk. They took another one. Send me your gunner.',
  stillThere: 'Huh. Still there.',
} as const;

/** The clone BodyPress prints every morning for a Host three years dead (Automatic Renewal): a few hours old, polite, without self-pity; short, simple sentences. */
export const FRESH = {
  morning: 'Good morning. Did he call?',
  host: 'My Host. He calls, and then I fly. I think that is how it goes.',
  firstDay: "Oh. I don't know much yet. It's my first day.",
  since: "Since this morning. I washed, I put on the suit, I sat down. I think that's right.",
  marks: "Somebody counted something. I'll make one too, before I go. I don't know what we're counting.",
  him: 'Was that him?',
  cantFly: "I can't fly. He does that, when he calls.",
  sit: 'I can sit.',
  ready: "All right. If you see him, tell him I'm ready.",
  moves: 'It moves.',
  big: 'What is the big one?',
  always: 'Is it always there?',
  quiet: "Nobody told me it's this big out here.",
  question: "There's something I wanted to ask. What do people do all day?",
  like: "I don't know yet what I like. The big one, I think.",
  both: "Oh. Then it's not just me.",
  waiting: "I'm good at that.",
  findMe: 'Will he find me there, if he calls?',
  noon: 'No. I thought so. Around noon.',
  note: "Then I'll take a second suit. There are a lot of them.",
  goodDay: "That was a good day. I don't have another one to compare it to. But I think it was.",
} as const;

/** BodyPress's contract line, a friendly voice out of the wall that has an answer for everything but one (Automatic Renewal). */
export const HOTLINE = {
  hello: 'BodyPress contracts, good morning. Your account is in good standing. How can we help?',
  why: 'What a pity. May we ask why you are leaving us?',
  sorry: 'We are sorry to hear that. Would he like to pause his contract instead?',
  cancelled: "Cancelled. The printer will not run tomorrow. Today's clone will be collected at eighteen hundred, as always.",
  else: 'Is there anything else we can do for you today?',
} as const;

/** Whoever directs *Lanes Watch*, through the show's camera drone: delighted, polite, somewhere warm. Their own voice (see tools/voice). */
export const LANES = {
  again: 'Could you do that again? From the left?',
  lovely: 'Lovely. Next week we have somebody who shoots back.',
} as const;

/** The pilot of the ice tanker at Europa, on his bridge, out of green dose badges: tired, matter-of-fact. His own voice (see tools/voice). */
export const TANKER = {
  howFast: 'Kroll? This pilot of yours. How fast is he?',
} as const;

/** One of the two bandits Bellamy Crisp hires for his raid, an actor, dying at a rehearsal: all the feeling he has, and more. His own voice (see tools/voice). */
export const BANDIT = {
  mother: 'Mother? Is that you... Mother?',
  cold: "It's getting so cold, Mother. So... very... cold.",
} as const;

/** The keeper of the depot in Haumea's ring at the end of his shift, and the next one, who is himself thirty years younger. One voice, twice (see tools/voice). */
export const KEEPER = {
  key: 'Key. The lock sticks, so hit it.',
  cup: "Cup. There's only the one.",
  oneLoad: 'One load left. Whoever wins tonight gets it.',
  thirty: 'Thirty years. The coffee never got any better.',
} as const;
export const RELIEF = {
  theFuel: 'And the fuel?',
  howLong: 'How long were you here?',
} as const;

/** Walt and Ada, settlers at Lantern, married a long time, waiting for their passage to the Ninth. */
export const WALT = {
  theSun: "That's the sun, then.",
  lovely: "That it's lovely.",
} as const;
export const ADA = {
  higher: 'Higher. A bit to the left. There.',
  tellThem: 'What do I tell them?',
} as const;

/** Toma, Yelka's son, eleven years dead: the one sentence his ship's answering machine has, said each evening his mother calls. Nobody ever sees him. */
export const TOMA = {
  goodNight: "Running late, Ma. Don't wait up. Good night.",
} as const;

/**
 * The Orange President in person, once, at the Ballroom (chapter 19), in his current body: the
 * radio's superlatives and hollow boasts said to the Host's face. His own voice (see tools/voice).
 */
export const PRESIDENT = {
  hosts: 'New Hosts! Tremendous Hosts. The best Hosts. I picked them myself. Nobody picks like me.',
  ship: 'What a ship. Very old. I like old things. I am one thousand years young. Never been better.',
  fresher: "Somebody said something. Nobody says something. A thousand coins. I'm very generous.",
  thanksMe: "Everybody thanks me. All day. It's a lot of thanks. Never enough.",
  fresh: "Very fresh. Everybody says so. The thousand stays.",
  another: "Another thousand. I don't even hear it. Perfect ears.",
  smart: "Says nothing. Very smart. Give him five hundred. Not me. Somebody give him five hundred.",
  nicole: 'And the computer. Beautiful computer. Terrible firmware, very sad. My people will fix her. The best firmware in history.',
  wellGoOn: 'You may clap now.',
  thatWasIt: 'Thank you. Thank you. Was that it? I have had empty halls that were louder.',
  louder: 'Better. Now louder. The one before you clapped until his gloves came off.',
  dontStop: 'Beautiful. Longer. Nobody stops. Why would anyone stop?',
  stopped: 'You stopped. The last one stopped too. Who was that? Next.',
  noHands: 'He does not clap. Something wrong with the hands. Print him new ones. Next.',
} as const;

/** Who besides Nicole speaks a line of the campaign, by the line: the voice it is rendered and played in. */
export type Cast = 'osk' | 'rask' | 'pim' | 'hedda' | 'saw' | 'tally' | 'navy' | 'jack' | 'crisp' | 'spare' | 'quill' | 'vey' | 'perihelion' | 'kesh' | 'yelka' | 'toma' | 'double' | 'velvet' | 'satin' | 'abel' | 'fresh' | 'hotline' | 'lanes' | 'tanker' | 'bandit' | 'keeper' | 'relief' | 'walt' | 'ada' | 'president';
/** The name each of them is shown under, beside the line (through t(): a name reads the same in every language, the President's title is translated). */
export const CAST_NAMES: Record<Cast, string> = { walt: 'Walt', ada: 'Ada', keeper: 'Keeper 3', relief: 'Keeper 4', bandit: 'Bandit 2', rask: 'Rask', pim: 'Pim', hedda: 'Hedda', saw: 'Saw', tally: 'Ma Tally', navy: 'Navy officer', jack: 'Hollow Jack', crisp: 'Bellamy Crisp', spare: 'Spare', quill: 'Quill', vey: 'Admiral Vey', perihelion: 'Perihelion', kesh: 'Kesh', yelka: 'Yelka', toma: 'Toma', double: 'Host', velvet: 'Velvet', satin: 'Satin', abel: 'Abel', osk: 'Osk', fresh: 'Clone 1108', hotline: 'BodyPress', lanes: 'Lanes Watch', tanker: 'Tanker 3', president: 'The President' };
/** Those of them who never call in: Toma's voice comes from a machine, the others are only ever met in person, so no hologram stands over their lines. */
export const UNSEEN: readonly Cast[] = ['osk', 'toma', 'double', 'velvet', 'satin', 'abel', 'fresh', 'hotline', 'lanes', 'tanker', 'bandit', 'keeper', 'relief', 'walt', 'ada'];
/** The color each one's hologram calls in: Rask a greasy amber, Pim her spray paint's pink, Hedda the cold teal of old hull lights, the Saw Brothers a toxic lime, Ma Tally the cold violet of a bank's sign, the Navy the pale steel blue of its uniforms, Hollow Jack the rust of an old hull, Bellamy Crisp his cola's red, Spare the grey of his interceptor, Quill the Ministry's gold, Admiral Vey the Navy's faded blue, Perihelion the Circuit's white gold, Kesh the sickly green of the Gullet's neon (a dive's light, halfway between the Saw Brothers' lime and Hedda's teal, which no one else calls in), the President his tan's orange. */
export const CAST_COLORS: Record<Cast, string> = { walt: '#9fc0c4', ada: '#e0c27a', keeper: '#d09a5a', relief: '#8fc7e0', bandit: '#ff7a5c', rask: '#ffb040', pim: '#ff5ec4', hedda: '#5fe0d0', saw: '#b6ff3a', tally: '#b07cff', navy: '#9fb4d0', jack: '#c87a4a', crisp: '#ff3b3b', spare: '#c4cad2', quill: '#ffd34d', vey: '#7f9cc8', perihelion: '#f0e0a0', kesh: '#4dff6a', yelka: '#e8b890', toma: '#a8b8c8', double: '#e8b98a', velvet: '#ff6aa8', satin: '#b88cff', abel: '#c8b48a', osk: '#d0a050', fresh: '#c4d4d8', hotline: '#4d91ff', lanes: '#ffd21f', tanker: '#8fc4c8', president: '#ff8a3c' };
const CAST_LINES: Record<Cast, readonly string[]> = { walt: Object.values(WALT), ada: Object.values(ADA), keeper: Object.values(KEEPER), relief: Object.values(RELIEF), bandit: Object.values(BANDIT), rask: [...Object.values(RASK), ...RASK_GRUMBLES], pim: Object.values(PIM), hedda: Object.values(HEDDA), saw: Object.values(SAW), tally: [...Object.values(TALLY), ...TALLY_GRUMBLES], navy: Object.values(NAVY), jack: Object.values(JACK), crisp: Object.values(CRISP), spare: Object.values(SPARE), quill: Object.values(QUILL), vey: Object.values(VEY), perihelion: Object.values(PERIHELION), kesh: Object.values(KESH), yelka: Object.values(YELKA), toma: Object.values(TOMA), double: Object.values(DOUBLE), velvet: Object.values(VELVET), satin: Object.values(SATIN), abel: Object.values(ABEL), osk: Object.values(OSK), fresh: Object.values(FRESH), hotline: Object.values(HOTLINE), lanes: Object.values(LANES), tanker: Object.values(TANKER), president: Object.values(PRESIDENT) };
/**
 * Lines said before their speaker's name has fallen: the Host sees only who it looks like to him, and
 * the name stands beside a line once somebody has said it (see docs/campaign/STORY.md, "How people meet").
 */
export const STRANGERS: Readonly<Record<string, string>> = {
  [RASK.stillHere]: 'The fat man',
  [RASK.again]: 'The fat man',
  [RASK.trousers]: 'The fat man',
  [PIM.linkFailed]: 'The girl',
  [PIM.neverAwake]: 'The girl',
  [PIM.notImportant]: 'The welder',
  [PIM.iThink]: 'The welder',
};
/** Who a line stands under on screen (through t()), if it is not Nicole's: the name, or what the Host sees before he knows it. */
export function speakerOf(line: string): string | null {
  const who = castOf(line);
  return who && (STRANGERS[line] ?? CAST_NAMES[who]);
}
export function castOf(line: string): Cast | null {
  for (const [who, lines] of Object.entries(CAST_LINES) as [Cast, readonly string[]][]) if (lines.includes(line)) return who;
  return null;
}

/** All phrases and fixed announcements of a language, for the renderer. */
export function allLines(language: Language): string[] {
  switch (language) {
    case 'en':
      return [STATION_EN, NOW_PLAYING_EN, ...TITLE_FIRST, ...TITLE_SECOND, ...PHRASES_EN];
    case 'de':
      return [STATION_DE, NOW_PLAYING_DE, ...TITLE_FIRST_DE, ...TITLE_SECOND_DE, ...PHRASES_DE];
    case 'mod':
      // lines keep their {name}: the renderer cuts them into the pieces around it, as the game does
      return [...ANNOUNCER_KILL, ...ANNOUNCER_TEAM_KILL, ...ANNOUNCER_ALIEN, ...ANNOUNCER_ROCK, ...ANNOUNCER_MINISTRY, ...ANNOUNCER_LEAD, ...ANNOUNCER_LAST_LAP, ...ANNOUNCER_WIN, ...ANNOUNCER_OUT, ...ANNOUNCER_SURVIVOR, ANNOUNCER_FLARE, ANNOUNCER_BOUNTY, ANNOUNCER_TITAN, ANNOUNCER_UNDYING, ANNOUNCER_ADMITTED, ...ANNOUNCER_COMET, ...ANNOUNCER_COMET_KILL,...ANNOUNCER_CAPTURE, ...Object.values(ANNOUNCER_MOMENT).flat(), ...Object.values(ANNOUNCER_FLEET).flat(), ...ANNOUNCER_OPEN, ...Object.values(ANNOUNCER_START).flat(), ...ANNOUNCER_PERFECT, ...Object.values(ANNOUNCER_ARENA), ...ANNOUNCER_NAMES];
    case 'sys':
      return [...Object.values(SCHOOL), ...Object.values(SCHOOL_PRAISE), ...Object.values(CAMPAIGN), ...HOLDER_NOTES, ...Object.values(COMPUTER), ...Object.values(TIPS), ...SPONSOR_BREAK, ...SPONSOR_HAPPY, ...Object.values(CHATTER).flat(), ...new Set(Object.values(SOBER)), ...Object.values(ATTACKED.bot), ...ATTACKED.host];
    case 'rask':
      return [...Object.values(RASK), ...RASK_GRUMBLES];
    case 'pim':
      return [...Object.values(PIM)];
    case 'hedda':
      return [...Object.values(HEDDA)];
    case 'saw':
      return [...Object.values(SAW)];
    case 'tally':
      return [...Object.values(TALLY), ...TALLY_GRUMBLES];
    case 'navy':
      return [...Object.values(NAVY)];
    case 'jack':
      return [...Object.values(JACK)];
    case 'crisp':
      return [...Object.values(CRISP)];
    case 'spare':
      return [...Object.values(SPARE)];
    case 'quill':
      return [...Object.values(QUILL)];
    case 'vey':
      return [...Object.values(VEY)];
    case 'perihelion':
      return [...Object.values(PERIHELION)];
    case 'kesh':
      return [...Object.values(KESH)];
    case 'yelka':
      return [...Object.values(YELKA)];
    case 'double':
      return [...Object.values(DOUBLE)];
    case 'velvet':
      return [...Object.values(VELVET)];
    case 'satin':
      return [...Object.values(SATIN)];
    case 'abel':
      return [...Object.values(ABEL)];
    case 'osk':
      return [...Object.values(OSK)];
    case 'fresh':
      return [...Object.values(FRESH)];
    case 'hotline':
      return [...Object.values(HOTLINE)];
    case 'lanes':
      return [...Object.values(LANES)];
    case 'tanker':
      return [...Object.values(TANKER)];
    case 'bandit':
      return [...Object.values(BANDIT)];
    case 'walt':
      return [...Object.values(WALT)];
    case 'ada':
      return [...Object.values(ADA)];
    case 'keeper':
      return [...Object.values(KEEPER)];
    case 'relief':
      return [...Object.values(RELIEF)];
    case 'toma':
      return [...Object.values(TOMA)];
    case 'president':
      return [...Object.values(PRESIDENT)];
  }
}

/** A line split into words; a word followed by a period ends a sentence (a longer pause). */
export function words(line: string): { word: string; stop: boolean }[] {
  return line.split(/\s+/).filter(Boolean).map((token) => ({ word: token.replace(/[^\p{L}\p{N}]/gu, ''), stop: /[.?!]$/.test(token) }));
}

/**
 * The pieces a line is spoken in: whole sentences, so the voice keeps the melody of the
 * sentence; a {name} stands on its own between the parts around it.
 */
export function phrases(line: string): string[] {
  return line.split(/(?<=[.?!])\s+|\s*(\{name\})\s*/).filter((piece): piece is string => !!piece?.trim());
}

/** The words of a piece, the way its clip is keyed. */
export const phraseKey = (piece: string) => words(piece).map((w) => w.word).join(' ');

/** Key of a rendered word or piece in the voice manifest. */
export const clipKey = (language: Language, word: string) => `${language}:${word}`;
