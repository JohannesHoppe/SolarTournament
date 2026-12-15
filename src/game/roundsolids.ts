import * as THREE from 'three';
import type { Ring } from '../ship/bots';
import type { AsteroidField } from '../world/asteroids';
import { ringRay, touchRing } from '../world/gates';
import type { Wrecks } from '../world/wrecks';
import { headAt, headEnd, headVelocity, type Shower } from './comet';
import type { Flags } from './flags';
import { fieldSolid, obstacleSolid, type Probes, type Solid } from './items';
import type { Course } from './race';
import type { FlightSchool } from './school';
import { BEAM_STOPS, PROBE_BOUNCES, pushesOf, rayOf, SHOWER_BURSTS, SLOT_BOUNCES, solidTable, TORPEDO_FUSE, touchOf, WRECK_GRINDS } from './solids';
import type { Torpedo, Torpedoes } from './torpedoes';

/**
 * Where a round's solids are, read each time they are asked for: the round replaces its rings,
 * school, flags, course and shower (and builds its torpedoes after this), so nothing is kept.
 */
export interface SolidsWorld {
  /** The rings of the round: the race's gates, the bases of Capture the Flag (see Bot.rings). */
  readonly rings: readonly Ring[];
  readonly school: FlightSchool | null;
  readonly flags: Flags | null;
  readonly wrecks: Wrecks;
  readonly probes: Probes;
  readonly torpedoes: Torpedoes;
  readonly shower: Shower | null;
  readonly field: AsteroidField;
  readonly course: Course | null;
}

/** No sponsor cores, outside Capture the Flag. */
const NO_BALLS: readonly { position: THREE.Vector3; velocity: THREE.Vector3 }[] = [];
/** The outward normal of a ring's housing a solid touched (see RoundSolids.touchesRing). */
const ringNormal = new THREE.Vector3();

/** The solids of a round besides the field and the battleship (see game/solids): every use is taken from its one table. */
export class RoundSolids {
  /** The race's gate a ship touched last (see touchesRing), -1 for none: where a gate crash happened, for the log. */
  gateStruck = -1;

  /** The solids besides the field and the battleship (see game/solids): every use below is taken from this one table. */
  private readonly solids;

  /** What a probe bounces off: the field, the battleship, and the solids of PROBE_BOUNCES (see game/items, bounce). */
  private probeBounces: readonly Solid[] | null = null;
  /** What a probe's slot bounces off: the field, the rings and the battleship, which every browser has (nearly) alike (see Probes.update). */
  private slotBounces: readonly Solid[] | null = null;

  /** How far along a beam (within `max`) the first of the solids of BEAM_STOPS lies; null when none does (see game/laser, traceBeam). */
  readonly ray;

  /** Whether a sphere touches one of the solids of WRECK_GRINDS: what wreckage grinds to dust on besides rock and hull. */
  readonly grinds: (position: THREE.Vector3, radius: number) => boolean;

  private readonly fuse;

  /**
   * Whether a sphere touches one of the solids of TORPEDO_FUSE (a torpedo in flight only of
   * another shooter than `skip`'s, whose salvo flies together): what sets off a torpedo where it
   * flies, besides rock and hull.
   */
  readonly touchesSolid = (position: THREE.Vector3, radius: number, skip: Torpedo | null = null): boolean => this.fuse(position, radius, undefined, skip?.shooter);

  /** Whether a piece of the shower touches one of the solids of SHOWER_BURSTS, and where it bursts (into `at`). */
  readonly showerBursts;

  constructor(private readonly world: SolidsWorld) {
    this.solids = solidTable({
      rings: {
        touch: (position, radius, out) => {
          if (!this.touchesRing(position, radius, ringNormal)) return false;
          out.copy(ringNormal);
          return true;
        },
        ray: (origin, direction, max) => this.ringsRay(origin, direction, max),
      },
      cores: () => this.world.flags?.cores ?? NO_BALLS,
      hulls: {
        touch: (position, radius, out) => !!this.world.school?.touchesHull(position, radius, out),
        ray: (origin, direction, max) => this.world.school?.hullRay(origin, direction, max) ?? null,
      },
      wreck: (position, radius) => this.world.wrecks.overlap(position, radius),
      probes: () => this.world.probes.list,
      torpedoes: () => this.world.torpedoes.list,
      head: (out, velocity) => this.headNow(out, velocity),
    });
    this.ray = rayOf(this.solids, BEAM_STOPS);
    this.grinds = touchOf(this.solids, WRECK_GRINDS);
    this.fuse = touchOf(this.solids, TORPEDO_FUSE);
    this.showerBursts = touchOf(this.solids, SHOWER_BURSTS);
  }

  /** What a probe's slot bounces off (see slotBounces), built once. */
  slotSolids(): readonly Solid[] {
    return (this.slotBounces ??= [fieldSolid(this.world.field), obstacleSolid(this.world.field), ...pushesOf(this.solids, SLOT_BOUNCES)]);
  }

  /** What a probe bounces off (see probeBounces), built once. */
  probeSolids(): readonly Solid[] {
    return (this.probeBounces ??= [...this.slotSolids(), ...pushesOf(this.solids, PROBE_BOUNCES.filter((kind) => !SLOT_BOUNCES.includes(kind)))]);
  }

  /**
   * How far along a beam from `origin` along `direction` (within `max`) the first ring's housing
   * lies (its band, housings and struts, felt for along the beam in steps (see world/gates, ringRay) where it
   * passes the ring): the race's gates, the bases, the flight school's rings still standing.
   */
  private ringsRay(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
    let best = max;
    let found = false;
    const take = (distance: number | null) => {
      if (distance !== null && distance < best) {
        best = distance;
        found = true;
      }
    };
    for (const ring of this.world.rings) take(ringRay(ring.center, ring.facing, ring.radius, origin, direction, best));
    this.world.school?.eachRing((center, facing, radius) => take(ringRay(center, facing, radius, origin, direction, best)));
    return found ? best : null;
  }

  /**
   * Where the comet's head is now (into `out`) while it flies whole, or null: solid as long as it
   * lasts; its velocity into `velocity` when given (see headVelocity).
   */
  headNow(out: THREE.Vector3, velocity?: THREE.Vector3): THREE.Vector3 | null {
    const comet = this.world.shower?.comet;
    const clock = this.world.field.clock;
    if (!comet || clock >= headEnd(comet)) return null;
    if (velocity) headVelocity(comet, clock, velocity);
    return headAt(comet, clock, out);
  }

  /**
   * Whether a ship touches the housings of a ring (see touchRing): a race's gates, the bases of
   * Capture the Flag (both in `rings`), the flight school's rings still standing. Flying through
   * is the point; flying into the coil is a crash. Moves the ship out and sets `normal` when it
   * does, and `gateStruck` to the race's gate.
   */
  touchesRing(position: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
    this.gateStruck = -1;
    for (let i = 0; i < this.world.rings.length; i++) {
      const ring = this.world.rings[i];
      if (!touchRing(ring.center, ring.facing, ring.radius, position, radius, normal)) continue;
      if (this.world.course) this.gateStruck = i;
      return true;
    }
    return !!this.world.school?.touchesRing(position, radius, normal);
  }
}
