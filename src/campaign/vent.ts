import { exp } from '../detmath';

/**
 * Venting a sector (docs/campaign/STORY.md, "Pest control"; README, "Rats"): how the air leaves a
 * room through its vent valves into vacuum, worked out as it really goes.
 *
 * Air through a small opening into vacuum is choked: it leaves at the speed of sound at the
 * opening, whatever the pressure inside, so the room loses the same share of its air every
 * second, and its pressure falls as p(t) = p0 · e^(−t/τ), with τ = V / (n · A · c · CHOKE): the
 * room's volume V over the volume of room air n open valves of area A let out a second (c the
 * speed of sound in the room, CHOKE = (2/(γ+1))^((γ+1)/(2(γ−1))) = 0.578 for air, γ = 1.4).
 * The warren under Occator's terrace holds SECTOR_VOLUME (a gallery 40 m by 12 m by 8 m); each of
 * its VALVES valves opens VALVE_AREA (a pipe 36 cm across). One open valve takes τ = 194 s, all
 * three 65 s: minutes, never the explosive suck of the films. The draft is felt near a valve only:
 * the room air streams in towards it over a half sphere, at Q / (2πr²) (see draft), some 3 m/s a
 * metre from it, 0.35 m/s at three, a few millimetres a second across the room, so a rat lying
 * across the room stays where it lies. Below P_FAINT (as thin as 8,500 m up on Earth) a rat faints
 * within seconds and is dead after RAT_SECONDS there.
 */
export const SECTOR_VOLUME = 3840;
export const VALVES = 3;
export const VALVE_AREA = 0.1;
export const SOUND = 343;
export const CHOKE = 0.578;
/** The sector's pressure before it is vented, and where its rats faint (kPa). */
export const P0 = 101;
export const P_FAINT = 35;
export const RAT_SECONDS = 60;

/** The room air `open` valves let out a second (m³/s). */
export const outflow = (open: number) => open * VALVE_AREA * SOUND * CHOKE;
/** The pressure's time constant with `open` valves open (s); with none the room holds its air. */
export const tau = (open: number) => (open > 0 ? SECTOR_VOLUME / outflow(open) : Infinity);
/** The pressure after `dt` seconds with `open` valves open (kPa). */
export const vent = (pressure: number, open: number, dt: number) => (open > 0 ? pressure * exp(-dt / tau(open)) : pressure);
/** How fast the room air moves `meters` from one open valve (m/s): its outflow spread over a half sphere. */
export const draft = (meters: number) => outflow(1) / (2 * Math.PI * meters * meters);

/** A stuck valve: the warren's are old, and an open one shuts again on its own after VALVE_STICK seconds (from a seed), to be opened again. */
export const VALVE_STICK: readonly [number, number] = [25, 45];
