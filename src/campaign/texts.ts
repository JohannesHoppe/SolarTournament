import { currentLocale, msg, t } from '../i18n/i18n';
import type { Skills } from '../ship/bots';
import { SCAR_EFFECTS, type SCAR_KINDS, SCAR_NAMES, scarNumbers } from './scars';
import { PEOPLE_NAMES, type PEOPLES, STANDING_NAMES } from './standing';

/** A sum of Solar Coins as the Host's language writes it (1,000 / 1.000 / 1 000). */
export const coinText = (coins: number) => coins.toLocaleString(currentLocale());

/** A scar's tier as the screen numbers it. */
const ROMAN = ['', 'I', 'II', 'III'];

/** A scar at its tier in words: its name, the tier and what it does (see campaign/scars). */
export function scarText(kind: (typeof SCAR_KINDS)[number], tier: number): string {
  return t('Scar: {scar} {tier}, {effect}.', { scar: t(SCAR_NAMES[kind]), tier: ROMAN[tier], effect: t(SCAR_EFFECTS[kind], { ...scarNumbers(kind, tier), seconds: coinText(scarNumbers(kind, tier).seconds) }) });
}

/** What the screen says of a master's run (see campaign/campaign, master) and its bonus as kept. */
export function masterText(bonus: number): string {
  return t('Master: clean, untouched and in time. {bonus} ☉ bonus.', { bonus: coinText(bonus) });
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
