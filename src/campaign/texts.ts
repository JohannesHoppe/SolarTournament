import { currentLocale, msg, t } from '../i18n/i18n';
import type { Skills } from '../ship/bots';
import { rankProgress } from './campaign';
import { ALBUM_ROW_PAY, ALBUM_ROW_RATINGS } from './prints';
import type { Salvage } from './salvage';
import { type Mood, thoughtsOn, type Wants } from './wants';
import { SCAR_EFFECTS, type SCAR_KINDS, SCAR_NAMES, scarNumbers } from './scars';
import { PEOPLE_NAMES, type PEOPLES, STANDING_NAMES } from './standing';

/** A sum of Solar Coins as the Host's language writes it (1,000 / 1.000 / 1 000). */
export const coinText = (coins: number) => coins.toLocaleString(currentLocale());

/** What the Host has to say for himself after a job (see campaign/wants), a sentence each: his thoughts, what he spent on himself, and what he haggled out of the client. */
export function moodTexts(mood: Mood | null, campaign: { wants: Wants }, haggled = 0): string[] {
  const thoughts = mood ? thoughtsOn(mood, campaign).map((thought) => t('You think: “{thought}”', { thought: t(thought) })) : [];
  return [haggled ? t('In a good mood, you haggle: {coins} ☉ more.', { coins: coinText(haggled) }) : '', thoughts[0] ?? '', mood?.cost ? t('That was {coins} ☉ of your money.', { coins: coinText(mood.cost) }) : '', ...thoughts.slice(1)].filter(Boolean);
}

/** What the screen says of `rows` filled in the album; empty for none. */
export const rowsText = (rows: number): string => (rows ? t('A full row in the death album: {coins} ☉ and {ratings} ratings.', { coins: coinText(rows * ALBUM_ROW_PAY), ratings: rows * ALBUM_ROW_RATINGS }) : '');

/** The rank held with these ratings and how far the next is (see rankProgress): "Local Feed (790/1,200)", the last rank alone. */
export function rankText(ratings: number): string {
  const { rank, next } = rankProgress(ratings);
  return next ? t('{rank} ({ratings}/{next})', { rank: t(rank), ratings: coinText(ratings), next: coinText(next.from) }) : t(rank);
}

/** A scar's tier as the screen numbers it. */
const ROMAN = ['', 'I', 'II', 'III'];

/** A scar at its tier in words: its name, the tier and what it does (see campaign/scars). */
export function scarText(kind: (typeof SCAR_KINDS)[number], tier: number): string {
  return t('Scar: {scar} {tier}, {effect}.', { scar: t(SCAR_NAMES[kind]), tier: ROMAN[tier], effect: t(SCAR_EFFECTS[kind], { ...scarNumbers(kind, tier), seconds: coinText(scarNumbers(kind, tier).seconds) }) });
}

/** What the screen says of a master's run (see campaign/campaign, master) and its bonus as kept. */
export function masterText(bonus: number): string {
  return t('Master: no clone lost, no hit taken, gold time beaten. {bonus} ☉ bonus.', { bonus: coinText(bonus) });
}

/** What the screen says of a people's standing newly reached (see campaign/standing), or nothing. */
export function standingText(reached: { people: (typeof PEOPLES)[number]; tier: number } | null): string {
  return reached ? t('{people} count you as {tier}.', { people: t(PEOPLE_NAMES[reached.people]), tier: t(STANDING_NAMES[reached.tier]) }) : '';
}

/** What the screen says of a medal won (see campaign/campaign, medal): the clean run and its bonus as kept. */
export function medalText(bonus: number): string {
  return t('Medal: flown clean, not one clone lost. {bonus} ☉ bonus.', { bonus: coinText(bonus) });
}

/** What the screen says of a gold time won (see campaign/campaign, gold): its bonus as kept. */
export function goldText(bonus: number): string {
  return t('Gold time. {bonus} ☉ bonus.', { bonus: coinText(bonus) });
}

/** What a part off Rask's counter changes, in words: each share as a percentage (the torpedoes as a count), plus for the better, minus for the worse (see campaign/salvage). */
export function salvageText(salvage: Pick<Salvage, 'change'>): string {
  const words = { laserReach: msg('laser reach'), laserHeat: msg('laser heat'), drive: msg('drive'), thrusters: msg('thrusters'), damage: msg('damage taken'), cooling: msg('cooling'), torpedoes: msg('torpedoes') } as const;
  return (Object.entries(salvage.change) as [keyof typeof words, number][])
    .map(([key, value]) => (key === 'torpedoes' ? t('{sign}{n} {what}', { sign: value > 0 ? '+' : '−', n: Math.abs(value), what: t(words[key]) }) : t('{sign}{n} % {what}', { sign: value > 0 ? '+' : '−', n: Math.round(Math.abs(value) * 100), what: t(words[key]) })))
    .join(', ');
}

/** A bot's skills as small scales of five pips each, for the solo plate: what it can, at a glance. */
const SKILL_NAMES: [keyof Skills, string][] = [
  ['aim', msg('Aim')],
  ['reflexes', msg('Reflexes')],
  ['daring', msg('Daring')],
];
export const skillScales = (skills: Skills) =>
  `<span class="skills">${SKILL_NAMES.map(([key, name]) => {
    const pips = Math.round(skills[key] * 5);
    const label = t(name);
    return `<span class="skill" aria-label="${t('{skill} {pips} of 5', { skill: label, pips })}"><span>${label}</span><span class="pips">${'<i class="on"></i>'.repeat(pips)}${'<i></i>'.repeat(5 - pips)}</span></span>`;
  }).join('')}</span>`;
