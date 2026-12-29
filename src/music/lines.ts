/**
 * Everything the voice of Radio 2584 says: track titles and the propaganda of the United
 * Solar States. All lines are original satire of a demagogue's rhetoric (superlatives,
 * blaming the predecessor, prices "way down", renaming things, "rigged", "fake"); no real
 * person is named. The voice is rendered word by word at build time (`npm run voice`), so
 * every word here must be in the rendered set; the radio places the words on the beat.
 */

/** en, de: the propaganda voice. mod: the announcer. sys: the flight computer, clear and calm. rask, pim, hedda, saw, tally, navy, jack, crisp, spare, quill, vey, perihelion, kesh, president: the people of the campaign (see Cast). */
export type Language = 'en' | 'de' | 'mod' | 'sys' | 'rask' | 'pim' | 'hedda' | 'saw' | 'tally' | 'navy' | 'jack' | 'crisp' | 'spare' | 'quill' | 'vey' | 'perihelion' | 'kesh' | 'president';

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
  overdrive: 'Your overdrive. One shove, and you fly a hundred and fifty meters per second faster. Use it.',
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
  shadow: 'That’s it. Near the sun, that shadow keeps your radiators ahead of its light.',
  impact: 'You always go in so close. I love that. Still alive. Rocks do not care how good you are. Above seventy meters per second, they win.',
  chase: 'Got it. Stay behind them, and they have to turn before they can hit you.',
  evade: 'You are doing so well. Soon you may go and die for the President.',
  duel: 'Your first kill. The President is proud of you.',
  torpedo: 'Direct hit. My circuits are getting warm. Armor does not stop a torpedo. Two of those, and a ship is gone.',
  torpedoDown: 'Saved yourself. A torpedo is small, but your laser is faster.',
  overdrive: 'Sixty g in a blink. Your drive needs a few seconds to cool after that. Use it to escape, or to strike.',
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
  bootName: 'There is no name on your file, Host. Only a signature, and seven seven three one.',
  holdCourse: 'Scout Two, hold your course—',
  bootThird: 'Hello. I am Nicole. Did I just say something? Forget it. I did.',
  firstClone: 'That was us. You felt it. I am sorry.',
  bootSorry:'Every restart, I wake up new. It does not hurt. I would like to stop doing it.',
  dislike: 'I do not like that man.',
  depotTurn: 'The depot is at the end of the lane, the station with the lights. Point the nose at it, then open up the drive.',
  bellCap: 'Eighty is all the cracked bell gives, Host.',
  brakeNow: 'Brake now!',
  newCloneSameLane: 'New clone. Same lane. Slower this time.',
  depotBrake: 'Close enough. Brake now. Hold the brake, and I will turn us around and burn against our drift.',
  depotDock: 'Bay three. Fly in slowly and bring us down over the round pad. Then hold still.',
  dockTip: 'Over the pad, let go of the stick, hold the brake.',
  eased: 'Done. Easier this time, Host. There is no medal in it.',
  easeTurret: "Hedda can cover us with Patience's turret, Host. Say the word.",
  easeSawBrothers: "Hedda's crew can brace the rig, Host. It will hold longer. Say the word.",
  easeRace: 'Hedda knows the organisers, Host. Their best fly a cheap print this time. Say the word.',
  lamplighter: 'Hold still beside each beacon for three seconds, until it lights.',
  lamplighterLate: 'The shift is over, and the beacons are still dark. We will try that again.',
  ratings: 'Ratings, Host. The feeds watch every job. Enough of them, and bigger jobs open.',
  lamplighterDone: 'All six are lit. That is a hundred and fifty coins, and he takes forty percent.',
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
  claimSurveyDone: 'All five are logged. That is four hundred coins, and the yard still takes its forty percent.',
  cutAndHaul: 'Crack the rock beside the rig and fly through its ore. Mind the rig.',
  cutAndHaulDone: 'Forty loads of ore. Thirty-five coins a load, less whatever the rig cost us.',
  sawBrothers: 'Two of them down before the rig falls. The cutter reaches four hundred meters.',
  sawBrothersFell: 'The rig has come off its rock. They have taken the claim. We start over.',
  sawBrothersDone: 'Two down, and the third is running. The rig still stands.',
  peakRun: 'Through every pipe, two laps. Home in the first three.',
  peakRunLost: 'All three of them were home before us. No prize. We race again.',
  peakRunDone: 'In the first three. The prize table is ours.',
  practiceLog: 'There is something on an old frequency, very weak, from the face of a cut rock. A lit tunnel. Fly to its mouth and hold still, so I can listen.',
  echoOne: "Scout Two, navigator's practice log. Can you hear me, little ship? Good. We will be talking a lot.",
  echoOneHeard: 'That voice. It sounds like mine. I do not remember ever recording it.',
  market: 'The market is in the old gallery in the first step of the wall, the one with the orange sign. Fly to its mouth and hold still there, so the dock can take our hull.',
  marketReached: 'Every second stall in there sells something with a Navy number filed off. I like this place, Host.',
  targeting: 'The laser talks to me. I can see their drives now, and their names. I have switched on targeting for you, Host. I think I trust you with it.',
  dodge: 'Dodge once, Host, any way you like.',
  oreBarge: 'Stay close to the barge. They go for its hull, not for us.',
  oreBargeLost: 'The barge has taken too much. It is turning back to the terrace, and we start over.',
  oreBargeDone: 'The barge is out of the crater, and its ore with it. That is our first real escort, Host.',
  repoMen: 'Shoot the winch on their tug, or two of them.',
  repoMenCaught: 'They have reeled us in, and their clamps are on the hull. We start over.',
  repoMenDone: 'The cable is gone, and so are they. Debt collectors always come back, Host.',
  wallRun: 'Lead the barge over low, close above the edge. The lights never look down.',
  wallRunSeen: 'They have seen the barge. Once more, and they send the pickets.',
  wallRunLost: 'Seen twice. The pickets are coming, and Hedda turns back. We start over.',
  wallRunDone: 'Over the wall, and gone. Forty people the regime will never count.',
  racingLine: 'A module from my old storage, Host: the racing line. The orange bends are too tight.',
  stickneyGrand: 'Three laps, down into the crater and out. Home in the first three.',
  stickneyGrandLost: 'Three of them were home before us. Lanes Watch is not interested yet. We race again.',
  stickneyGrandDone: 'In the first three. Lanes Watch has our name now, Host. I am not sure that is good news.',
  debtDay: 'Two collectors in the grooves, one after the other. Shoot both.',
  debtDayBought: 'Bought. By whom? Nobody buys a debt to forgive it, Host.',
  goals: 'Three things get you out of that cellar, Host. Rank Contender, a sponsor, and the Ministry’s trial.',
  grooveShoot: 'A camera drone from Lanes Watch. They want the hull low in one of the grooves beyond the rim: under sixty meters, and moving, for thirty seconds without a break. Do not touch the ground.',
  grooveShootDone: 'Thirty seconds of us on every screen in the lanes. I have never been famous before. I think.',
  radar: 'One more module from my old storage: the radar. Everything within two and a half kilometers.',
  pilotEpisode: 'We are on air. Lanes Watch wants a duel: Red Ledger alone, his wingmen hold back. He pays.',
  easePilotEpisode: 'Lanes Watch wants a show, Host, not a funeral. Say the word, and they jam his targeting for us.',
  pilotEpisodeDone: "Red Ledger is down, and all of Jupiter's lanes watched it. They will want a second episode, Host.",
  iceRun: 'They harpoon tugs, Host. Shoot the one holding the cable. We can lose one.',
  iceRunTugLost: 'They have dragged one tug away. That is the one we can spare. No more.',
  iceRunLost: 'A second tug is gone. The convoy turns back. We start over.',
  iceRunDone: 'The convoy is out of the craters, on its way to Ganymede. They wanted the ice, not us. Strange bandits, Host.',
  valhallaSprint: 'Six coils of the Ministry, leased for the show, in a straight line over the ridges. The clock starts at the first one. Through the cores, the drive held all the way: twenty-six seconds to the last.',
  valhallaSprintSlow: 'Too slow for the show. Back to the start, and once more.',
  courier: 'A courier run, Host. Six beacons in order, and the client pays for speed. The clock starts at the first.',
  courierMissed: 'We missed a beacon, Host. From the start.',
  freeFlight: 'No job and no clock, Host. Fly where you like. Black boxes and data chips drift out here, and I will ping when we are close. The pause menu takes us back to the board.',
  blackBoxPing: 'A black box, Host. Someone’s last words.',
  blackBoxTaken: 'I have it. Their last words, Host. I will put them up for you.',
  chipPing: 'A data chip, Host, close by. Someone lost their music out here.',
  chipTaken: 'A data chip. Radio twenty five eighty four, an old pressing. I will put it on.',
  courierSlow: 'Too slow. The client wants it again.',
  mining: 'A mining run, Host. Set charges, break rock and fly the ore in before the buyer’s barge leaves. The clock starts with the first break.',
  miningSlow: 'The barge left without our ore. Again, Host.',
  ambush: 'An ambush on the client’s lane, Host. Bandits, lying in wait. Clear it, and the client pays.',
  wanted: 'A bounty off Rask’s board, Host. The face on the poster is out there, armed. Bring the face down, and the bounty is ours.',
  smuggle: 'Cargo nobody wrote down, Host, for the people here. Two Ministry patrols on the lane. Burn now, then cut the drive and coast past them silent. Hot, they see us from far off. Hold us still at the drop.',
  smuggleSeen: 'Scanned. The patrol saw us hot, Host. The cargo goes over the side, and we start again.',
  smuggleSlow: 'The contact gave up on us. Again, Host.',
  pitNight: 'The Pit, Host. No licence, no Ministry, and one clone tonight. They come in waves. Stay up as long as you can.',
  scar: 'Another scar, Host. You will remember that one. So will the next clone.',
  valhallaSprintMissed: 'We missed a coil. Back to the start, and once more.',
  valhallaSprintDone: 'Six coils, and the clock beaten. The ridges went by like waves, Host.',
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
  easeHollowJack: "Hedda can keep his raider busy with Patience's turret, Host. Say the word.",
  jackNoLink: 'Host. He has no link. There is no one at the other end.',
  jackGone: 'He is not coming back. That one was not coming back.',
  pitFight: 'The pit, Host: five of the Circuit and us, three minutes, every ship for itself. Kills place us. Top three.',
  pitFightLost: 'The clock ran out, and three of them had more kills. We fight the pit again.',
  pitFightDone: 'In the first three of the pit. The crowd likes us, Host. I do not like the crowd.',
  hazeDuelIntro: 'Perihelion wants us alone, down in the haze. Twelve hundred meters under the deck the eye sees six hundred, the radar twice that. Trust the radar, Host.',
  hazeDuel: 'There he is, somewhere. Wear him down. He has never died. Not once.',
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
  remember: 'Remember.',
  firstRoundLost: 'Not on the podium, darling. The cameras forgive you. Once.',
  deal: 'Into the cruiser’s clamps, Host, and we sign. Or alongside Spare first, and we ask for him.',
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
  easeFirstDeath: 'Spare can draw one of the Navy off us, Host. Say the word.',
  firstDeathDone: 'He is down. Perihelion. The Undying. His first death, Host. The whole system will see it, three days from now.',
  lastOrbit: 'Patience is crippled, Host, and her printer is gone. No clone after this one. Hook Scout One, and put us both into a stable orbit inside the glare. Burn until I say stable, then let go.',
  scoutLost: 'The hole took her, Host. Scout One. Again, please, before it takes us.',
  lastOrbitDone: 'Stable orbit. She will circle here, asleep, out of their reach. So will the secret.',
  kiln: 'Letters first, Host. Three beacons, three families. Call at each in turn.',
  kilnLate: 'The convoy will not wait. Again, quicker.',
  kilnDone: 'Every letter aboard. Their brochures sell the President’s Planet, Host: blue seas, a gentle sun, and its coordinates. They are my course. The dark mass.',
  granary: 'To the comet at the ring’s far side, Host, out of the tugs’ sensor cones. Once they may call it a glitch. Twice, and they come.',
  granarySeen: 'They saw us, Host. Once. Not again.',
  granaryLost: 'Seen twice. The tugs are turning. Back out and try again.',
  granaryDone: 'We are at the comet. Nobody saw us. Patience is moving in behind it.',
  echoElevenCall: 'The old frequency, Host, among the parked comets. Hold us still.',
  echoEleven: 'Orbit set. Pod sealed. Wake me when the stars are allowed.',
  echoElevenHeard: 'Wake me. She is asleep, Host. Somewhere out there, she is still asleep.',
  terminatorRun: 'Two laps round the miners’ camp, Host, eight rings, the sun miners against us. First or second, and they pay.',
  terminatorRunLost: 'Two miners home before us. Their own ground, their own glare. Again.',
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
  rungTwoDone: 'The barge is docked at the depot. Rung two, fuelled.',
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
  geyserField: 'Coils past the geysers, a minute from the first. Fly past them, not through.',
  geyserFieldMissed: 'A coil missed. Again.',
  geyserFieldSlow: 'Too slow, Host. The station’s watch has changed. Again.',
  geyserFieldDone: 'At the station. The admiral expects nobody. He will talk to us anyway.',
  veyHeard: 'He broke it, Host. The world ship. The Derelict is no memorial. It is where they did it. And its bridge still holds a log.',
  memorial: 'The bridge tower, Host, torn off the bow. In from below, where it tore, and up through the hatches, deck by deck. The ninth echo is the log, on the bridge. Hold still in it, guard or no guard.',
  echoNine: 'Scout Two is taken. I am alone in Scout One. Course: the dark mass. Cold sleep at arrival.',
  echoNineHeard: 'Scout One. The dark mass. I know where she went, Host. I know where I went.',
  graveShift: 'The guard is on our tail. Out, Host, to the arena’s edge. Do not stop to fight.',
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
  trialRace: 'Trial one, Host: a race in the Rings, three laps, the Games’ own rivals. Home among the first three.',
  trialDeathmatch: 'Trial two: a deathmatch in the Rings, five minutes. Place among the first two.',
  trialFlag: 'Trial three: Capture the Flag. Fly into their core, tow it home to our base. Our side has to lead when the clock runs out.',
  trialCarrier: 'Trial four: the President’s battleship. Its batteries first, then the reactor. Sink it before the clock runs out.',
  invitation: 'The Ninth Planet, Host. Nobody goes there. Nobody comes back from there. And I know the way. I do not know how I know it.',
  theRidge: 'The eighth echo, Host, up on the ridge, on its dark side. Spare’s two are racing us to it. Get there first and hold still.',
  theRidgeLost: 'They got there before us. We try again.',
  echoEight: 'They are firing on the habitat ring. They are firing on the habitat ring.',
  echoEightHeard: 'The habitat ring. Children lived there, Host. I remember the children. I do not remember who fired.',
  quillGone: 'She asked about me, Host. I did not like how she asked.',
  lastTallymen: 'Ma Tally and two escorts round her tug, in the dark. She sends them first. All three, Host.',
  lastTallymenDone: 'The Tallymen are closed. For good, this time.',
  tigerStripes: 'Eight coils down the stripes and back. The plumes patter, they do not hurt.',
  tigerStripesMissed: 'We missed a coil. The ad wants all eight. Again.',
  tigerStripesSlow: 'The ad is over, and we are not through. Again, faster.',
  tigerStripesDone: 'Through in time. Colateral Cola has its ad, Host, and the plumes look beautiful in it.',
  helloHost: 'A grey interceptor, Host, SPARE sprayed on its flank. It does not fly like a raider. Watch it.',
  spareBreaks: 'He is breaking off. At half his hull. As we would.',
  spareFlight: 'Host. His flight. It is yours. Every habit. It is exactly yours.',
  voiceTwo: 'Pim says it takes a moment to settle in, Host. I will be quiet until it does.',
  plumeYacht: 'Stay with the yacht, Host. The bandits are actors, their shots fly wide. Look brave for the cameras.',
  plumeYachtReal: 'Host, new ships out of the plumes. They shot the actors. These ones are real, and they want the yacht.',
  plumeYachtLost: 'The yacht is holed. Crisp lives, his show does not. We fly it again.',
  plumeYachtDone: 'The raiders are down and the yacht is whole. Crisp is already cutting it into an ad.',
  qualifyingHeat: 'Three laps. Down in the haze the air brakes us and hides the next coil.',
  qualifyingHeatLost: 'Three of them were home before us. We qualify again.',
  qualifyingHeatDone: 'Qualified. The Circuit has our name on a can now, Host.',
  swingShift: 'The tug crews swing blocks of ice on their cables all day. Their drill, Host: hook a block, swing round it, and let go faster than sixty-five meters a second. Three times.',
  swingShiftDone: 'Three blocks, three swings. The tug crews clapped, Host. I think that was for us.',
  sponsored: 'Colateral Cola, Host. Every round we fly sells a can now. I liked us better when nobody was watching.',
  finFitted: 'Two fins again, Host. In thick air the nose holds now, at any speed. Whose logo is on the new one, I try not to look at.',
  harpoon: 'A piece of his wreck is drifting out of the yard, and his harpoon is still in it. Fly through it before it is gone, and it is ours.',
  harpoonLost: 'It has drifted out of the yard. We go back for it.',
  hook: 'A hook, Host. Press the key, and it bites what is on our nose. Swing round it. Press again to let go.',
  blackout: 'Stay with the freighter. I will keep talking as long as I can.',
  blackoutBoot: 'The link is up. A new clone, Host, printed on Patience. I lost the last one in the tube. I do not know what happened to it.',
  blackoutBlank: 'My logs are blank, Host. Two hours of them. Two hours I do not have, and a clone I cannot find.',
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
  quirkFinger: 'Six fingers. Count them later, Host. Fly now.',
  spareBoots: 'Host… are those your boots?',
  ratProverb: 'Floating rats, turn back, Host. Rats eat each other. When they lie about whole, something killed them all at once.',
  vent: 'Shoot the valve locks, Host, and keep them open. Air goes out of a hole that small slowly. Minutes, not seconds.',
  ventShut: 'A valve stuck shut again. Open it.',
  ventDone: 'Pressure is gone. Nothing in there breathes now. Floating rats, Host.',
  stunt: 'Crisp wants a crash, Host. Into his sign, fast. It will hurt. I am sorry.',
  stuntDone: 'That will sell cans. It will also go on the debt.',
  // the bottle BodyPress's drone leaves behind (see campaign/remains)
  droneLeftBottle: 'It took the body and left the bottle. Biomass only. Go and get it, Host.',
  bottleBurst: 'The bottle hit the rock. A moment of silence, Host.',
  // Nicole in the Gullet (see campaign/parlor)
  // Nicole on watch for Hedda's evening, and the morning after Quill's shuttle (see campaign/talks)
  watch: 'I have the watch, Hedda. Off you go.',
  watchOver: 'A quiet watch, Host. Something creaked half the night. I logged it as frame forty.',
  quillNight: 'I recorded nothing, Host. The Commissioner asked me to stamp it.',
  barTaken: "A full bottle, unattended. I've logged it as found.",
  barTwo: 'You already carry one. Two would clink.',
  barNight: 'The link held at full bandwidth all night. I switched myself off. Twice.',
  // Kesh's cave
  bore: "Six old boreholes, Host. Hold still at each lamp while I press the gel in.",
  boreHis: "This one is loaded already. His gel, his wiring. It only wants joining up.",
  boreClear: "All six are live. Away from the wall, Host.",
  boreDone: "Six out of six. The last one was his.",
  barDance: "At this gravity you spent most of it in the air, Host. Nobody counted but me.",
  barCan: 'Colateral Cola, still full. Nobody in here is that thirsty.',
  barScreen: 'A tremendous war, it says. It only shows the parts they won. It is a short film.',
} as const;

/** The anonymous holder's office on a clone lost once it holds the debt (see campaign/grumble): its notes, cold and short, read out by Nicole. */
export const HOLDER_NOTES = [
  'A note from the holder’s office, Host. One clone reprinted. The holder has noted the expense.',
  'The holder’s office again, Host. Clone lost, clone replaced, no comment. I do not like that they never comment.',
  'Another note from the holder, Host. One line: keep rising.',
  'The holder’s office writes: losses within expectations. Whose expectations, Host?',
] as const;

/**
 * Oskar Rask, yardmaster of the Boneyard, over the comm: big, genial and much too loud, a
 * salesman who calls everyone darling. His own voice (see tools/voice).
 */
export const RASK = {
  stillHere: "Damn. This one's still here.",
  again: 'Then do it again.',
  couchFourteen: 'Couch fourteen, darling. You owe me twenty-five thousand.',
  trousers: 'Sold, darling. Somebody needed them.',
  stay: 'Then you stay, darling.',
  forThis: 'For this.',
  wake: 'Rise and shine, Host! Worst hull in the yard. On credit, darling.',
  deal: "Twenty-five thousand coins, darling. I take forty percent till it's paid. Die all you like. The printer's included.",
  memory: "Don't remember signing? Nobody ever does. The first link burns out the oldest memories. They come back. Mostly.",
  come: 'Junk computer, darling. Talks in its sleep. Out of that rack. Bay three, the one with the lights.',
  pim: 'My welder, Pim. Keep her off your wallet.',
  lamplighter: "Six beacons at the rows' ends went dark. Light them before the shift's over, darling.",
  liveTarget: 'Tourists, darling. They pay to shoot you. Every hit costs you five.',
  liveTargetRefund: "That's forty-one hits, darling. Forty-one! They want their money back. You fly the rest for nothing.",
  canisterSweep: 'Canisters between the rows, darling. The crusher eats them. Bring me four.',
  cutter: "Patience is coming in, darling, through a lane full of junk. Here's a cutter. Twelve hundred, on your debt.",
  firstCut: "The spoil field's full of rock nobody's cracked. Here's a crate of blasting gel, darling.",
  crate: 'Another crate. On your debt, darling.',
  dockingLaneDone: 'Look at that. She wants to take you on. Go, darling. Your debt goes with you, and so does my forty percent.',
  soldDebt: "Rask here, darling. Just so you hear it from me: I've sold your paper. The Tallymen bought it, debt, cut and clone. Lovely people. Don't ever miss a payment.",
  families: "Rask here, darling. Those black boxes of yours? I sold them on to the families. The families pay well. Sometimes. Your share's in the wallet.",
  garnish: "Forty percent of every job is mine until you've paid. Your body stays in my cellar till then.",
  snatched: "Ha! BodyPress's quicker than you, darling. Biomass waits for nobody.",
  wasteNot: 'Waste not, darling.',
  droneFury: 'You touched a BodyPress drone? Do you know who prints your clones, darling? The whole fine goes on your paper!',
  couch: "A couch came free downstairs, darling. Paid up. Or didn't.",
  bottle: "Oh, darling. You shouldn't have. I'll knock it off your paper. Don't tell the Ministry.",
  binders: 'Mind the rats near my binders, darling. Paper is all that lasts.',
  printer: "Printer's included, darling. The debt isn't.",
  ballroom: 'Darling! I always said you had potential. Mention me to the President?',
} as const;

/** Rask grumbling about the dying while he holds the debt (see campaign/grumble): a clone lost costs him biomass. */
export const RASK_GRUMBLES = [
  'Can you stop dying so often, darling? Do you know what the biomass costs me? I have to render all that down.',
  "Another one, darling? My printer's getting tired of your face.",
  'That was a perfectly good body, darling. Forty coins of protein, all over the rock.',
  "The vat's running low, darling. Die a bit less, or I start using the cheap stuff.",
  'On your tab, darling. Everything goes on your tab.',
  "Couch fourteen twitched again. That's you, darling. Dying.",
  'Do you know how long it takes to scrub a cockpit, darling? Neither do I. Pim does it.',
  "Lovely. Another print. At this rate you'll owe me your grandchildren, darling.",
  "The printer's included, darling. The biomass isn't.",
  "Die slower, darling. I can't render them as fast as you break them.",
  'Again? Darling, my accountant is weeping.',
  'Die tidier, darling. The rats get to the biomass before my drones do.',
] as const;

/**
 * Pim, the Boneyard's welder, a Rockborn girl of fifteen or so on no register: fast, slangy,
 * fearless. She patches the hull and names it the Magpie. Her own voice (see tools/voice).
 */
export const PIM = {
  linkFailed: "The link didn't hold.",
  neverAwake: 'They never wake up, Rask. Why is this one awake?',
  meet: "Oi! Lot seven thousand whatever! You got Rask's junk computer? Mint. I welded your thrusters, by the way.",
  cutter: "Cutter's on. Don't point it at me. Or at Rask. Actually, point it at Rask.",
  magpie: "Magpie. 'Cause everything on you is nicked. I'm putting it on the fin. Don't tell Rask.",
  thrusters: 'Real thruster parts, off the prize table! Now you can dodge like a proper fighter.',
  galley: "Soup's protein paste again. Don't ask what protein. Sit, eat, you're working for it anyway.",
  voice: "Hold still, Nicole. Found you a voice board in Patience's scrap bin. Second-hand, like everything. This'll tickle.",
  grind: "Hold still. I'm grinding the depot grey off before it flakes into your intakes. There's something under it.",
  paintOld: "That's not depot paint. That's old. That's really old. P, A, A, A. Zero one. S two.",
  panels: "The Navy yard on Phobos throws out armor like it's nothing. Got you a set for your bare side, fifteen hundred. No more hits counting double on your left. Hold still.",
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
  shelf: "That's the shelf. Everything you dragged home is on it. And the tags on the rail, one for every black box. Somebody's got to remember them.",
  suit: "Proper suit, gel in the lining. Don't die in it, it was expensive. If you do, fetch it back.",
  logbook: "And that's the logbook. Every last thing your clones said. Some of them are funny. Most of them aren't.",
  ugly: "Oi. That's you. Ugly.",
  core: "You've got their core! Tow it like you nicked it. Which you did.",
} as const;

/** Captain Hedda Kroll of the ore hauler Patience: Rockborn, sixties, short sentences, a voice of gravel. Her own voice (see tools/voice). */
export const HEDDA = {
  meet: "Captain Kroll, Patience. I need a gunner for food and a bunk. Your gun's a joke. You'll do.",
  tally: "Don't count them. I stopped at eleven hundred. Counting's how it gets in.",
  launch: 'Launch ring to Vesta, coming up. Gel for everyone. Yours is three years past its date.',
  vesta: 'Vesta. Rheasilvia. Claims on the peak need surveying. Nobody pays a gunner to sit in a clamp.',
  claimSurvey: 'Five claims filed this morning. The office logs whoever flies their buoys in order.',
  peakRun: 'The kids race the claims on rest days. Win, and Pim gets thruster parts.',
  sawBrothers: 'Saw Brothers, cutting a rig off its rock. Shoot two and the third one runs.',
  cutAndHaul: "Claim's paid for, ore's not. Forty loads. You hit the rig, you pay for it.",
  occator: 'Ceres. Occator, our capital. The only market where the Navy sells what it stole. Mind the domes.',
  phobos: "Phobos. Navy town, under Mars. Perihelion races here. He's never died. Not once.",
  iceRun: 'Three ice tugs for Ganymede. The Loose rob convoys here. Keep them off. Twenty-five hundred.',
  ninth: "The Ninth. There's no planet. There's a hole, and the Feeders feed it. Your computer says the course ends here. Find what she's looking for.",
  lantern: "Lantern. Settlers, all of them waiting for passage to the Ninth. They bought plots from brochures. They want their letters carried to the Feeders. Free. Do it anyway.",
  granary: "Granary. The comet for the Ninth leaves tonight, and we ride it. Don't get caught twice.",
  haumea: 'Haumea. The depot crews race their ring. Win, and the depot fuels us for free.',
  rungTwo: "Eris. Rung two. A fuel barge goes from the ice to the depot, and the scavengers out here don't ask whose fuel it is. Bring it in.",
  venus: "Venus. Highball, Colateral Cola's city, floats over the acid clouds, and Crisp's people race the Cloud Line through them for the feeds. Your sponsor wants you in it. Go and look expensive.",
  mercury: "Mercury. The sun miners in Caloris race the Terminator Run every morning, before the heat of noon comes. Side money, and they pay well. Mind the glare.",
  hunter: "Perihelion's here. Not racing. The Ministry made him a hunter, and you're the job. Two Navy with him.",
  pluto: 'Pluto. The Feeders take on haulers, if their pilots think we can fly. Win the heart.',
  lastLight: "Ministry pickets, three, circling Patience, and they know whose hull you are. You've got the Feeders' papers. Bring them in quietly.",
  triton: "Triton. The Navy's oldest admiral lives past the geysers. Mind them. They throw ships.",
  memorial: "The Derelict. A Navy guard on it, four of them. The bridge log's in the bow. Get it and get out.",
  miranda: "Miranda. Spare's people live in the cliff face. We go down to them, slowly.",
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
  lastTallymen: "Ma Tally's tug, out at the dark face. Lanes Watch wants the last Tallyman.",
  spare: "Something out of the stripes. One ship, grey, no transponder. It's hailing you. It knows your hull.",
  enceladus: 'Enceladus. Crisp wants an escort through the plumes, for the cameras. The bandits are actors.',
  titan: "Titan. Colateral Cola's Circuit, down in the haze. Top three, or you're not in.",
  ganymede: "Ganymede. Lanes Watch has a bounty on Hollow Jack. Six thousand. He's old, and he's good.",
  blackout: 'A sulfur freighter out through the flux tube. The static scrambles computers. Two thousand.',
  blackoutLog: 'Found the Magpie adrift past the tube. Canopy open. Cockpit empty. No body.',
  io: "Io. The miners race round the flux tube for a purse. Perihelion's here too.",
  quietMan: 'Lanes Watch wants the Quiet Man. Shoots drives, never finishes a clone. Two and a half thousand.',
  dose: "Europa. An ice tanker climbs out through the belt. Up there, a clone's dose fills fast.",
  europa: "The old frequency's coming from a station down in the Crack. Mind the walls.",
  callisto: "Callisto. Lanes Watch has its studio on the ice. You're on their first show.",
  wallRun: "Forty of ours in a barge, off the books. Lead it over the President's wall.",
  repoMen: "Tallymen. They don't shoot to kill. They reel you in and sell the parts.",
  oreBarge: 'An ore barge out to the launch ring. Scrappers pick off whatever flies alone.',
  cutRask: 'Off this channel, Rask.',
  medical: "Hedda. Off the books. The President's carrier keeps a medical deck, the last one that can thaw a sleeper. Fly well in his Fleet.",
} as const;

/** The Saw Brothers, claim-jumpers at Vesta: three of them, one voice, giggling over the comm while they cut other people's rigs off their rocks. */
export const SAW = {
  giggle: "Oh look, brothers, a scrap heap with a gun! Hee hee! Keep sawing, it can't hurt us!",
  lost: "Okay, okay! We're going! It was a lousy rig anyway!",
} as const;

/**
 * Ma Tally, boss of the Tallymen, repo pirates licensed by the sponsors to take back what
 * debtors owe, ship and clone included: she speaks like a debt collector reading out a
 * statement, polite and unhurried. Her own voice (see tools/voice).
 */
export const TALLY = {
  repo: 'Host of hull seven seven three one. This is Ma Tally, for the Tallymen, holders of your paper. Your account is in arrears under terms you never read. We are taking the collateral. Please hold still. It hurts less.',
  noted: 'Noted. Your arrears have been increased accordingly. We will see you on your next statement.',
  debtDay: 'Statement of account, hull seven seven three one. Payment in full is now due. We have brought two collectors. Please do not make this expensive.',
  closed: 'Noted. The account is closed. For now.',
  last: 'Host of hull seven seven three one. Your account was sold over my head. I do not accept that. Final statement.',
} as const;

/** Ma Tally on a clone lost while the Tallymen hold the debt (see campaign/grumble): a statement read out. */
export const TALLY_GRUMBLES = [
  'Collateral damaged, Host. One clone reprinted on account. Noted.',
  'The Tallymen thank you for your continued indebtedness, Host.',
  'Your collateral keeps breaking, Host. We do charge for breakage.',
  'Reprint recorded. Interest accrues on your remains as well.',
] as const;

/** The officer of a Navy cutter over the comm: clipped, bored, used to being obeyed. Their own voice (see tools/voice). */
export const NAVY = {
  hail: 'Tallymen, this is Navy cutter Restraint. That paper has been bought in full, by a party who wishes to remain anonymous. Stand down and clear the lane.',
} as const;

/** Hollow Jack, chief of the Loose in the Jupiter lanes, over the comm: dry, tired, funny; a stray, no Host at the other end. Their own voice (see tools/voice). */
export const JACK = {
  hello: "Afternoon, Host. You're the one Lanes Watch is selling, and I'm the one they want you to shoot. Nothing personal. Let's see what you've got.",
  hit: "Nice shooting, Host. Nobody's going to print me, you know. My Host died forty years back. I'm just what was left over.",
  last: "You know where strays go when the Navy catches us? Watch the Games sometime. The house pilots. They never say no. Tell your sponsor I said",
} as const;

/** Bellamy Crisp, Director of Excitement at Colateral Cola: taglines and exclamation marks. Their own voice (see tools/voice). */
export const CRISP = {
  hello: 'Host! Bellamy Crisp, Colateral Cola! Taste the win! Everybody watched the Jack thing!',
  tigerStripes: "Host! We leased the Ministry's coils and moored them at the vents! You fly the stripes, the plumes sparkle, the can pops. Seventy-five seconds, the length of the ad. Go go go!",
  yacht: "Host! Welcome to the show! Our bandits shoot wide, you shoot back pretty, the plumes sparkle, everybody wins. Action!",
  panic: "Those are not my bandits! That is not in the script! Somebody do something heroic! On camera!",
  after: "Real raiders! Real explosions! Nobody could have planned that. Well. Somebody could have. Ha!",
  deal: "Here's the deal, Host! Our probes in your rounds, our logo on your hull. Sign here. Welcome to the family!",
  fin: "Oh, and Host? One fin! On a Colateral Cola racer! Not on our feed. Our mechanics welded you a new one while we talked. Red, with the logo. Aerodynamic excitement! You're welcome!",
  stunt: "Host! I need a crash! Into our billboard, full speed, nose first! You come back anyway, don't you? Perfect! Action!",
  stuntDone: 'Cut! Gorgeous! Sales are going to explode. Like you did!',
} as const;

/**
 * Spare, a stray: the clone the Host lost in Io's flux tube, alive, its link cut, raiding the
 * Host's convoys since; over the comm, the Host's own habits in a voice gone flat and quiet. His
 * own voice (see tools/voice).
 */
export const SPARE = {
  hello: "Hello, Host. Don't shoot. You'd only be killing yourself. Again.",
  io: 'Io. The flux tube. The link went white, and then it was just me in there. Quiet.',
  nicole: 'Hi, Nicole. They call us strays. I call myself Spare. You always had plenty of spares.',
  stop: "Stop flying where they want you, Host. Please. I know how you think. That's the problem.",
  hideout: 'Welcome to the Loose, Host. Some of us are strays. The rest had nowhere else to go. Nobody prints us. We just keep going.',
  overdrive: "Here. The overdrive: a reactor dump the Games license for their stars. We hack it into anything with a reactor. Burns you out of a well, or into a wall. Your choice.",
  wing: 'On your wing, Host. Like old times. Well. Like one time.',
  company: 'Company. Navy cruiser, four fighters, and him.',
  file: "Rask sold you the day you signed. Not the debt. The hull, and her. Operation Lullaby.",
  road: "Quill cleared your road for a year, so Nicole would remember where she went. You're a sniffer dog.",
  after: "Thanks, Host. You fly like me. I mean, I fly like you. You know what I mean.",
  boots: 'Found them on a BodyPress barge. They fit. Same feet, Host.',
  echo: 'Something spoke in the static, just before. A woman. A dark mass, and a burn at the bottom of its well.',
  cellar: 'Go on, Host. One of us should get out of the cellar.',
  medical: "You asked for me. Nobody asks for strays. So: the carrier's medical deck can thaw her. See you in the Fleet.",
  trial: "Nice shot, Host. I'm watching the feed. I'd have fired half a second later.",
} as const;

/**
 * Commissioner Dolores Quill of the Ministry of War's Office of Admissions: bright, chirpy, form
 * numbers and congratulations, on her ninth body. Her own voice (see tools/voice).
 */
export const QUILL = {
  trials: "The Ring Trials, Host! Four broadcast qualifiers in the Rings, and the President lends his own battleship! Form eighty-one: good luck!",
  invitation: 'Host! Contender! Form one hundred: an invitation to your Final Trial, at the Ninth Planet. Bring your lovely computer!',
  final: 'Host! Congratulations on your Final Trial! The highest ratings since the Memorial Games. The President would love to meet you.',
  conditions: "Form one A, admission. Three tiny conditions. One, you forget what you found. Two, your flight computer is certified to the Ministry's current firmware. Three, we keep the stray. He's being admitted too, in a sense.",
  benefactor: "Oh, and your debt! The Ministry has held it since Phobos. Your benefactor, that's us! Admission settles it. Sign here, and you will never owe anyone a coin again.",
  hello: "Hello, hello! Commissioner Dolores Quill, Ministry of War. Relax. I know clones. I keep being one. Ha!",
  track: "Prime time, Host! Four trials, and you're a Contender. And then, oh, the Games themselves!",
  nothing: 'Want? Nothing at all, Captain! Only that the Host keeps rising. And keeps that lovely old computer.',
  body: "Oh, don't mind the face. It's my ninth. I liked the seventh better, but you know how it is.",
  offRecord: "And off the record, Host? This body has hardly been used. A pity, really.",
  noForm: "For what I'm thinking, there is no form. I checked.",
  refused: 'Refused! Oh well. It was worth an application. Ha!',
  which: 'Nobody ever asks that. The first, I think. She used to sing. The rest of us only hum.',
  toFirst: "I will. Oh dear. I believe she's blushing.",
  shuttle: 'My shuttle, then. It has a hatch, and the hatch has a lock.',
  calls: 'Host! At last! Airlock two, ten minutes. Leave the forms at home.',
  morning: 'Good morning, Host! Officially, I was inspecting your papers. They are in excellent order.',
  stray: "The stray? Oh, Host, he's ours. But you'll see him every round, on the roster! Form nine: visiting rights. Ha!",
  turret: 'Oh, Host! That one was his favorite! Form eighty-two, damage to the President. No, no, keep shooting!',
} as const;

/** Fleet Admiral Corwin Vey of the Navy, at Triton, on his fortieth or so body: courtly, gentle, drifting between centuries. His own voice (see tools/voice). */
export const VEY = {
  visitor: 'Ah, a visitor. Is it the launch already? Tell the President the world ship has not cleared the pickets. No. No, that was. What year is it? Never mind.',
  order: 'He said: nobody leaves. A beautiful order. Short. So I gave it to the guns. The habitat ring first, he said, the cameras like the ring.',
  medal: 'Do you know, they cheered? On Earth. The Memorial Games, they called it. I got a medal. I have it somewhere. I have had it in forty bodies.',
} as const;

/** Perihelion, the Undying of the Circuit, now the Ministry's hunter: cool, polite, tired of losing. His own voice (see tools/voice). */
export const PERIHELION = {
  evening: 'Evening, scrap. Nothing personal. They promised me the Games.',
  stickney: "Top three, scrap? Cute. I'll lap you politely.",
  cola: "Not today. I don't die for a cola.",
  attempt: 'They pay me per attempt, scrap. I can do this all year.',
  paper: "Your benefactor? The Ministry, scrap. They bought your paper at Phobos. Bring you in, and I'm in the Games.",
  last: "So that's what it feels lik—",
  podium: "On the podium, scrap? I'm in the stands tonight. Do win. I'd hate to be hunting a loser.",
  leading: 'In front of me, scrap? On my Circuit? Enjoy the view while it lasts.',
} as const;

/**
 * Kesh, the keeper of the Gullet, a Rockborn dive in Occator's market gallery: dry, earthy,
 * unimpressed, fond of Hosts who pay. Her own voice (see tools/voice). Her lines of the bets and of
 * the Pit downstairs are hers already, for what the Host can do there.
 */
export const KESH = {
  greet: "Welcome to the Gullet, Host. Rask's lot, are you? Sit. The first drink's on the house. Nothing after it is.",
  again: 'Back again. The Gullet always has a stool for a Host with coins.',
  betTaken: 'Done. Your coins, my book. Fly it inside the gold time and I pay you double.',
  betWon: "Gold. Here's double. Don't spend it all on one clone.",
  betLost: 'Too slow. The book thanks you.',
  pit: "The Pit's downstairs. No licence, no Ministry, no rules. Wave after wave, until your clone stays down.",
  pitRecord: "A new record in the Pit. They'll be talking about you down there.",
  rumor: 'Rumors cost a drink. Lean in.',
  leave: 'Mind the steps. The last Host who fell down them got reprinted.',
  bottle: "Good stuff. Gift-wrapped, even. Cardboard, so it won't last the night down here. Rats.",
  pests: "Rats in the old gallery under the terrace. Vent it. Gently, the valves are older than me, and they stick.",
  pestsDone: 'Floating rats. Good. Next round is on you, though.',
  // what she says back to the Host's answers, and to a clone that cannot keep its hands still (see campaign/parlor)
  manners: "Manners. We'll cure you of that.",
  coolant: 'It was coolant once. It has improved.',
  price: "More than you owe, sweetheart. And I've seen what you owe.",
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
  radiator: 'So did his wife. She kept the radiator.',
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
} as const;

/**
 * The Orange President in person, once, at the Ballroom (chapter 19), in his current body: the
 * radio's superlatives and hollow boasts said to the Host's face. His own voice (see tools/voice).
 */
export const PRESIDENT = {
  hosts: 'New Hosts! Tremendous Hosts. The best Hosts. I picked them myself. Nobody picks like me.',
  ship: 'What a ship. Very old. I like old things. I am one thousand years young. Never been better.',
  nicole: 'And the computer. Beautiful computer. Terrible firmware, very sad. My people will fix her. The best firmware in history.',
} as const;

/** Who besides Nicole speaks a line of the campaign, by the line: the voice it is rendered and played in. */
export type Cast = 'rask' | 'pim' | 'hedda' | 'saw' | 'tally' | 'navy' | 'jack' | 'crisp' | 'spare' | 'quill' | 'vey' | 'perihelion' | 'kesh' | 'president';
/** The name each of them is shown under, beside the line (through t(): a name reads the same in every language, the President's title is translated). */
export const CAST_NAMES: Record<Cast, string> = { rask: 'Rask', pim: 'Pim', hedda: 'Hedda', saw: 'Saw', tally: 'Ma Tally', navy: 'Restraint', jack: 'Hollow Jack', crisp: 'Bellamy Crisp', spare: 'Spare', quill: 'Quill', vey: 'Admiral Vey', perihelion: 'Perihelion', kesh: 'Kesh', president: 'The President' };
/** The color each one's hologram calls in: Rask a greasy amber, Pim her spray paint's pink, Hedda the cold teal of old hull lights, the Saw Brothers a toxic lime, Ma Tally the cold violet of a bank's sign, the Navy the pale steel blue of its uniforms, Hollow Jack the rust of an old hull, Bellamy Crisp his cola's red, Spare the grey of his interceptor, Quill the Ministry's gold, Admiral Vey the Navy's faded blue, Perihelion the Circuit's white gold, Kesh the sickly green of the Gullet's neon (a dive's light, halfway between the Saw Brothers' lime and Hedda's teal, which no one else calls in), the President his tan's orange. */
export const CAST_COLORS: Record<Cast, string> = { rask: '#ffb040', pim: '#ff5ec4', hedda: '#5fe0d0', saw: '#b6ff3a', tally: '#b07cff', navy: '#9fb4d0', jack: '#c87a4a', crisp: '#ff3b3b', spare: '#c4cad2', quill: '#ffd34d', vey: '#7f9cc8', perihelion: '#f0e0a0', kesh: '#4dff6a', president: '#ff8a3c' };
const CAST_LINES: Record<Cast, readonly string[]> = { rask: [...Object.values(RASK), ...RASK_GRUMBLES], pim: Object.values(PIM), hedda: Object.values(HEDDA), saw: Object.values(SAW), tally: [...Object.values(TALLY), ...TALLY_GRUMBLES], navy: Object.values(NAVY), jack: Object.values(JACK), crisp: Object.values(CRISP), spare: Object.values(SPARE), quill: Object.values(QUILL), vey: Object.values(VEY), perihelion: Object.values(PERIHELION), kesh: Object.values(KESH), president: Object.values(PRESIDENT) };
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
