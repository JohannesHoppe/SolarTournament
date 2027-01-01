import type { ArenaId } from '../world/arenas';
import { msg } from '../i18n/i18n';
import type { Mission } from './campaign';

/**
 * Why a side job is flown (docs/campaign/STORY.md, "Every scene answers so what"): each contract
 * at each place has somebody who needs it and says what for, on the star map's card before the
 * job's own line. The jobs of a kind fly alike everywhere; who is waiting for them never does.
 */
type Reasons = Partial<Record<ArenaId, string>>;

/** What the courier carries, and for whom. */
const COURIER: Reasons = {
  rheasilvia: msg('Osk has run out of coffee. He says it’s an emergency.'),
  occator: msg('Kesh needs her bottles before the thirsty shift gets off work.'),
  phobos: msg('A Navy officer has left his medals at his other wife’s.'),
  callisto: msg('Lanes Watch wants tonight’s tapes on air before anybody checks them.'),
  europa: msg('New dose badges for the tanker crews. The old ones are all red.'),
  io: msg('Lunch for the miners at the lava lake. Fly too low, and it cooks again.'),
  ganymede: msg('A winch brake for the tug crews. They are holding the cable by hand.'),
  titan: msg('A racer’s lucky sock. His race starts in a minute.'),
  enceladus: msg('Ice for Bellamy Crisp’s drink. He does not want the local kind.'),
  iapetus: msg('Two old prospectors, one on each side of the ridge, play chess by post.'),
  triton: msg('The admiral’s invitations to his party. All his guests are long dead.'),
  pluto: msg('The last mail before the dark. Some of it is three years late.'),
  haumea: msg('A birthday cake for the depot keeper. He has been out here for thirty of them.'),
  eris: msg('One light bulb for the depot. They have been waiting since spring.'),
  lantern: msg('Sun cream for the settlers. Nobody has the heart to tell them the truth.'),
  granary: msg('Dry socks for the Feeders. Theirs have frozen to the deck.'),
  ballroom: msg('The President’s second tie of the evening. The first has gravy on it.'),
};

/** Whom the bandits rob. */
const AMBUSH: Reasons = {
  rheasilvia: msg('Somebody robs the miners’ water carrier. They have two days of water left.'),
  occator: msg('Raiders take the market’s bread on its way in.'),
  phobos: msg('A gang waits for the yard workers. Today is payday.'),
  callisto: msg('They say they are a film crew. Then they take the ship.'),
  europa: msg('They steal the tanker crews’ medicine and sell it back to them.'),
  io: msg('They take the miners’ sulfur and leave them the debt.'),
  ganymede: msg('Somebody cuts the tugs’ cables and picks up the ice.'),
  titan: msg('Somebody steals every team’s spare parts. Every team’s but one.'),
  enceladus: msg('Crisp has not paid his actors. Now they rob people for real.'),
  iapetus: msg('They wait where the light ends. Three ships are gone already.'),
  triton: msg('They rob the Memorial’s visitors. There are only two a year.'),
  pluto: msg('They open the settlers’ letters and keep the money.'),
  haumea: msg('They steal the depot’s fuel and sell it to the depot.'),
  eris: msg('The scavengers are back. The depot has fuel for three more days.'),
  lantern: msg('They sell the settlers the same berth twice. Complaints get shot at.'),
  granary: msg('They strip the Feeders’ supply boats. The crews are down to ice soup.'),
  ballroom: msg('They are after the guests’ jewels. The Ministry calls it a catering problem.'),
};

/** Who needs the ore or the ice. */
const MINING: Reasons = {
  rheasilvia: msg('The mill has stood still since the thieves came. It needs ore.'),
  occator: msg('The market’s water pump is broken, and nobody has metal for a new part.'),
  ganymede: msg('A ship full of thirsty people docks tonight, and the ice house is empty.'),
  haumea: msg('The depot melts its drinking water, and the tank is nearly dry.'),
  eris: msg('The depot heats with what it gets out of the ice. It is cold in there.'),
  granary: msg('The Feeders are behind on their quota. If they miss it, nobody goes home.'),
};

/** What the Ministry would rather nobody carried. */
const SMUGGLE: Reasons = {
  rheasilvia: msg('Drill heads. The Ministry has forbidden the miners to own any.'),
  occator: msg('Seed potatoes. The Ministry sells some too, but they only grow once.'),
  phobos: msg('Letters from Mars. The Navy reads the ones that come by post.'),
  callisto: msg('The uncut tapes of Lanes Watch. In those the bandits win.'),
  europa: msg('Dose meters that work. The Ministry’s never go past yellow.'),
  io: msg('Burn cream for the miners. The company shop has tripled the price.'),
  ganymede: msg('A forged pardon for somebody’s brother. It looks better than a real one.'),
  titan: msg('A racer who wants to leave the Circuit. His contract does not.'),
  enceladus: msg('A heater for the pump crew. They are only allowed one a year.'),
  iapetus: msg('Schoolbooks with the old maps. The Ministry has been drawing in the new ones.'),
  triton: msg('Flowers for the wreck. Out here you need a licence to mourn.'),
  pluto: msg('A sack of letters the post office was going to burn.'),
  haumea: msg('Radio sets that can be switched off. The Ministry’s cannot.'),
  eris: msg('Medicine for the depot’s coughs. The patent belongs to somebody on the Moon.'),
  lantern: msg('Return tickets. The Ministry says nobody has asked for any.'),
  granary: msg('The Feeders’ wages. The Ministry says they were sent long ago.'),
};

/** What a wanted face has done, by its name on the poster (see WANTED in campaign/missions). */
const DEEDS: Record<string, string> = {
  'Gravel Mae': msg('Sold the same mine four times.'),
  'Scrapjaw': msg('Takes ships apart. Usually with the crew still in them.'),
  'Saint Abrasive': msg('Collects for the poor and has never met one.'),
  'Twitch Okono': msg('Shot a customs officer by accident. Eleven times.'),
  'The Dowager': msg('Has buried six rich husbands. Two of them were still talking.'),
  'Lucky Pell': msg('Won the market’s lottery five times. It is Pell’s lottery.'),
  'Corporal Nobody': msg('Drew the pay of forty soldiers who never existed.'),
  'Red Tibor': msg('Paints other people’s ships red and says they were always his.'),
  'Halfprint': msg('Ran out on a print bill halfway through the print.'),
  'Mother Static': msg('Jams the distress channel and sells tow jobs on it.'),
  'Slick Ines': msg('Married three tanker captains on the same day.'),
  'The Accountant': msg('Knows where the money went. A few people have questions.'),
  'Blue Fenn': msg('Drilled through the station’s water tank to cool a drink.'),
  'Coldsnap': msg('Turns off other people’s heating and waits until they pay.'),
  'Widow Ardent': msg('Is not a widow. Her husband has offered the reward.'),
  'Sulfur Pike': msg('Stole a lava pump. Io is still running.'),
  'Ash Kowal': msg('Insures miners’ huts, then sets them on fire.'),
  'Brimstone Lu': msg('Preaches the end of the world and sells tickets to it.'),
  'Hookhand Vos': msg('Tows ships that never asked for it. Then sends the bill.'),
  'Tug Thief Dara': msg('Has stolen nineteen tugs. Nobody knows where she parks them.'),
  'Old Leverage': msg('Has something on everybody in the yards. On you too, by tonight.'),
  'Methane Joe': msg('Smoked in the fuel depot. There was a fuel depot.'),
  'Pit Boss Sorrel': msg('Tells the racers who wins, and is hurt when they don’t listen.'),
  'Throttle': msg('Never brakes. The harbour, the crane and the mayor agree.'),
  'Geyser Kim': msg('Sold tickets to a geyser and did not say when to step back.'),
  'Brightwork': msg('Polishes stolen yachts until their owners buy them back.'),
  'Yacht Killer': msg('Does what it says. The rich have doubled the reward.'),
  'Halfface Rue': msg('Robs the bright side by night and the dark side by day.'),
  'Soot': msg('Switches off the beacons and strips whatever hits the ridge.'),
  'The Ridge Saint': msg('Heals the sick for money. Afterwards the money is gone. The sickness isn’t.'),
  'Admiral Nobody': msg('Used to be a corporal. Drew the pay of four hundred.'),
  'Frostbite Cole': msg('Steals gloves. Out here that is murder.'),
  'Plume': msg('Hides in the geysers and robs whoever comes to look.'),
  'Heartbreak Wu': msg('Writes love letters to settlers and asks for the fare.'),
  'Charon’s Coin': msg('Takes a coin for the crossing. Nobody has arrived yet.'),
  'Tombaugh': msg('Claims to own Pluto. Has started to collect rent.'),
  'Spinner': msg('Tells every crew a different sad story. Same broken leg.'),
  'Egg Thief Imre': msg('Took the depot’s only hen.'),
  'Tumble': msg('Cuts ships loose while the crew sleeps.'),
  'Last Rung': msg('Sells maps to a third depot. There is no third depot.'),
  'Dysnomia Jane': msg('Shot the depot’s cook. Opinion is divided.'),
  'Hollow Ruth': msg('Empties air tanks and puts them back on the shelf.'),
  'Kiln Rat': msg('Sells the settlers firewood. It is their own furniture.'),
  'Lantern Moll': msg('Lights false landing lamps and keeps what lands.'),
  'Glow': msg('Sells sunrises by subscription.'),
  'Feeder Fang': msg('Eats the crews’ rations in front of them.'),
  'Snowball': msg('Threw a comet at an ex-husband. Missed. Tried again.'),
  'The Harvester': msg('Picks up lost crews and sells them back to their families.'),
  'Gala Crasher': msg('Ate at the President’s table for a week before anybody asked.'),
};

/** What the face `name` is wanted for. */
export const deedOf = (name: string) => DEEDS[name];

/** Why a side job is flown, in the Host's catalog's English; null where the job says so itself (a bounty's face, a need). */
export function reasonOf(mission: Mission): string | null {
  if (mission.courier) return COURIER[mission.courier] ?? null;
  if (mission.ambush) return AMBUSH[mission.ambush] ?? null;
  if (mission.mining) return MINING[mission.mining] ?? null;
  if (mission.smuggle) return SMUGGLE[mission.smuggle] ?? null;
  return null;
}
