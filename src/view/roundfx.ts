import * as THREE from 'three';
import { exp } from '../detmath';
import { randomDirection } from '../detthree';
import type { Charges } from '../game/charges';
import { GLIDE_SPARKS } from '../game/contacts';
import { NOVA_RADIUS } from '../game/items';
import { FLARE_END, FLARE_RADIUS, FLARE_START, flareCenter } from '../game/survival';
import { HOVER_HEIGHT, HOVER_REACH, MAX_SPEED } from '../ship/flight';
import type { Ship } from '../ship/ship';
import type { Sound } from '../sound/audio';
import { altitudeIn, density } from '../world/air';
import type { ArenaProfile } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import type { FlareView } from '../world/flare';
import type { Landmarks } from '../world/landmarks';
import type { Mining } from '../world/mining';
import { SUN_DIRECTION, type Space } from '../world/space';
import type { Effects } from './effects';
import { type Haze, HAZE_UNIFORMS, skyLight } from './haze';
import type { Reentry } from './reentry';
import type { Stage } from './stage';

/**
 * A nova core's shell runs out to NOVA_RADIUS (units, 800 m) in NOVA_EXPANSION seconds; its
 * white flash seen close lasts NOVA_FLASH_MS (ms), as the animation nova-flash in style.css.
 */
const NOVA_EXPANSION = 0.8;
const NOVA_FLASH_MS = 1600;
/** How near the camera one has to go off for the picture to go dark before it (units, 3 km). */
const DARK_WITHIN = 60000;
/**
 * The shell of a nova as a thin skin of glowing gas: bright only where the eye looks along it, at
 * its rim, and clear before it, so what its light falls on is seen through it; torn into threads,
 * cooling from white-hot to ember with its `age` (0 to 1). Its near and far side are added in one pass.
 */
const novaShell = () =>
  new THREE.ShaderMaterial({
    uniforms: { age: { value: 0 } },
    vertexShader: `varying vec3 vOut; varying vec3 vEye; varying vec3 vAt;
void main() {
  vec4 eye = modelViewMatrix * vec4( position, 1.0 );
  vAt = position;
  vOut = normalMatrix * normal;
  vEye = - eye.xyz;
  gl_Position = projectionMatrix * eye;
}`,
    fragmentShader: `uniform float age; varying vec3 vOut; varying vec3 vEye; varying vec3 vAt;
void main() {
  float along = 1.0 - abs( dot( normalize( vOut ), normalize( vEye ) ) );
  vec3 p = vAt * 5.0;
  p += 0.9 * sin( p.yzx * 1.7 + 1.3 );
  p += 0.5 * sin( p.zxy * 3.1 + age * 2.0 );
  float threads = 0.55 + 0.45 * sin( p.x + sin( p.y * 2.3 ) ) * sin( p.z * 1.9 );
  float skin = pow( along, 5.0 ) * 1.6 + pow( along, 1.6 ) * 0.10 * threads;
  vec3 heat = mix( vec3( 1.0, 0.86, 0.66 ), vec3( 1.0, 0.36, 0.10 ), smoothstep( 0.05, 0.7, age ) );
  float fade = ( 1.0 - age ) * ( 1.0 - age );
  gl_FragColor = vec4( heat * skin * mix( 1.0, threads, 0.6 ) * fade * 2.2, 1.0 );
  #include <colorspace_fragment>
}`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
  });
/** A charge set: a lamp of the Rockborn's orange (units, 1.5 m across), plain light. */
const CHARGE_LAMP_SHAPE = new THREE.SphereGeometry(30, 8, 6);
const CHARGE_LAMP_LIGHT = new THREE.MeshBasicMaterial({ color: 0xff9d00 });
/** The share of the sky's light left in a scene in person shut in rock (see ScenePlan.indoors): a trace, so a corner no lamp reaches is dark, never black. The sun's is none. */
const INDOORS_SKY = 0.17;
/** Under a planet's cloud deck that is the haze's light, darkening towards its depths' over this depth (units, 1.2 km; see view/haze). */
const BACKGROUND_DEPTH = 24000;
/** How much brighter an air lights the ground and the ships than its haze shows, by its deck and by its curtains: a whole sky of them, not the piece one looks at. */
const DECK_ON_GROUND = 40;
const VEILS_ON_GROUND = 50;
/**
 * In a planet's air (see airWeather): thunder comes at the air's speed of sound (see Air.sound), louder and sharper the nearer (see sound/thunder); the wind roars at full strength
 * once the air's push on the hull (density times speed squared) is WIND_FULL of its push at the
 * deck at the speed limit.
 */
/** Within this a bolt lights the hulls and rocks around it (units, 1 km). */
const BOLT_LIGHTS = 20000;
const WIND_FULL = 0.8;
/**
 * The hover field lifts the ground's dust under a hull riding it faster than GLIDE_SPARKS: up to
 * LIFT_DUST puffs a second from LIFT_FULL on (units/s, 50 m/s) at the ride height, fewer higher up,
 * rising at LIFT_RISE (units/s, 10 to 40 m/s) and left behind the ship, for ships within LIFT_SEEN of
 * the camera (units, 4 km), in LIFT_COLOR (looks only).
 */
const LIFT_DUST = 60;
const LIFT_FULL = 1000;
const LIFT_RISE = 200;
const LIFT_SEEN = 80000;
const LIFT_COLOR = new THREE.Color(0.32, 0.3, 0.27);
/**
 * Flying through a ring's layer of ice grains (see ArenaProfile.grains, RoundFx.hullPatter): grains
 * patter on the hull about GRAIN_PATTER times a second at GRAIN_PATTER_SPEED (units/s, 100 m/s)
 * and faster, the fewer the slower the ship flies and the nearer the layer's faces.
 */
const GRAIN_PATTER = 12;
const GRAIN_PATTER_SPEED = 2000;
/** The mist of ice crystals at the derelict's break (see world/derelict) patters on the hull about MIST_PATTER times a second where it is thickest, at GRAIN_PATTER_SPEED and faster. */
const MIST_PATTER = 15;
/** Enceladus's plumes (see world/enceladus) patter on the hull about PLUME_PATTER times a second at a plume's foot, at GRAIN_PATTER_SPEED and faster. */
const PLUME_PATTER = 20;
/**
 * Flying through the dust a drill hole blows on the Belt's rocks (see Mining.dustAt, RoundFx.hullPatter):
 * it patters on the hull about DUST_PATTER times a second in the heart of a plume at
 * DUST_PATTER_SPEED (units/s, 50 m/s) and faster, the fewer the thinner the dust and the slower the ship.
 */
const DUST_PATTER = 18;
const DUST_PATTER_SPEED = 1000;
/** Within this distance of a solar flare's front (units, 1 km) the camera sees embers blown off it. */
const EMBER_REACH = 20000;
const VENT_COLOR = new THREE.Color(1, 0.6, 0.25);

const scratch = new THREE.Vector3();
const relative = new THREE.Vector3();
/** Up from a planet's center, through the camera (see airScene). */
const up = new THREE.Vector3();
const ahead = new THREE.Vector3();
/** A solar flare's plasma center, the point of its front nearest the camera and an ember's drift. */
const flareAt = new THREE.Vector3();
const frontPoint = new THREE.Vector3();
const emberDrift = new THREE.Vector3();
/** The ground's normal under a ship for the dust it lifts (see liftDust), and a dust puff's spread and motion. */
const feltNormal = new THREE.Vector3();
const dustSpread = new THREE.Vector3();
const dustVelocity = new THREE.Vector3();

/** What the round's looks and the air's sounds read of the game, through getters: the round replaces its ships, arena and stage. */
export interface RoundFxWorld {
  readonly time: number;
  readonly state: string;
  readonly me: Ship | null;
  readonly ships: Ship[];
  readonly venue: ArenaProfile;
  readonly field: AsteroidField;
  readonly spectating: boolean;
  /** A scene in person the clone stands in, or null. */
  readonly stage: Stage | null;
  /** The flight school or a job of the campaign is flown: only its charges are set. */
  readonly school: object | null;
}

/** The scene and the parts the round's looks and the air's sounds work with; read when shown, some built after this. */
export interface RoundFxParts {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly space: Space;
  readonly landmarks: Landmarks;
  readonly mining: Mining;
  readonly effects: Effects;
  readonly reentry: Reentry;
  readonly haze: Haze;
  readonly flare: FlareView;
  readonly sound: Sound;
  readonly charges: Charges;
}

/**
 * What the round shows and the hull lets the pilot hear besides the HUD: a nova's shell and
 * white flash, the charges' blinking lamps, the solar flare's plasma and embers, the drive's
 * trail, the thrusters' jets fired and a holed hull venting, the dust the hover field lifts, the
 * patter of grains, mist and dust on the hull, and a planet's air (its sky, clouds and lightning
 * around the eye, the background's haze, the wind, the plasma and thunder heard). Looks and
 * sound only; WebGL, Web Audio and the page's classes.
 */
export class RoundFx {
  /** What the screen shows where nothing is drawn: the arena's space (see Space.setMood), or under a planet's cloud deck its haze (see airScene). */
  readonly background = new THREE.Color();
  /** When the last nova near the camera went off (s, game time): the picture goes dark for a breath before its light (see view/blastlight). */
  novaAt = -Infinity;
  /** The shells of novas going off (see shockwave). */
  private readonly shockwaves: { mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; born: number }[] = [];
  private readonly shockwaveGeometry = new THREE.SphereGeometry(1, 96, 48);
  private novaFlashTimer = 0;
  /** The lamps of the charges set. */
  private readonly chargeLamps: THREE.Mesh[] = [];
  /** Whether the air's wind and plasma may be sounding (see airWeather, quietAir): only then are they turned down. */
  private airHeard = false;
  /** The light that reaches a cloud this deep (units) under the deck (see world/jupiter). */
  /** The light from above in an air: its deck's and its curtains'. */
  private readonly fromAbove = new THREE.Color();
  private readonly sheetLight = (depth: number) => skyLight(-depth);

  constructor(
    private readonly world: RoundFxWorld,
    private readonly parts: RoundFxParts,
  ) {}

  /** The white flash of a nova seen close. */
  novaFlash() {
    // the class goes once the flash has faded, or showing the HUD again would replay it
    document.body.classList.remove('nova-flash');
    void document.body.offsetWidth;
    document.body.classList.add('nova-flash');
    clearTimeout(this.novaFlashTimer);
    this.novaFlashTimer = window.setTimeout(() => document.body.classList.remove('nova-flash'), NOVA_FLASH_MS);
  }

  /** The shell of a nova (see novaShell), running out to NOVA_RADIUS. */
  shockwave(position: THREE.Vector3) {
    if (position.distanceTo(this.parts.camera.position) < DARK_WITHIN) this.novaAt = this.world.time;
    const mesh = new THREE.Mesh(this.shockwaveGeometry, novaShell());
    mesh.position.copy(position);
    this.parts.scene.add(mesh);
    this.shockwaves.push({ mesh, born: this.world.time });
  }

  updateShockwaves() {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const { mesh, born } = this.shockwaves[i];
      const t = (this.world.time - born) / NOVA_EXPANSION;
      if (t >= 1) {
        this.removeShockwave(i);
        continue;
      }
      mesh.scale.setScalar(NOVA_RADIUS * Math.sqrt(t));
      mesh.material.uniforms.age.value = t;
    }
  }

  private removeShockwave(index: number) {
    const { mesh } = this.shockwaves[index];
    this.parts.scene.remove(mesh);
    mesh.material.dispose();
    this.shockwaves.splice(index, 1);
  }

  clearShockwaves() {
    this.novaAt = -Infinity;
    while (this.shockwaves.length) this.removeShockwave(0);
  }

  /** The charges set, each a small blinking lamp on its rock. */
  drawCharges(now: number) {
    const { charges, scene } = this.parts;
    const set = this.world.school ? charges.set : [];
    while (this.chargeLamps.length < set.length) {
      const lamp = new THREE.Mesh(CHARGE_LAMP_SHAPE, CHARGE_LAMP_LIGHT);
      scene.add(lamp);
      this.chargeLamps.push(lamp);
    }
    for (let i = 0; i < this.chargeLamps.length; i++) {
      const lamp = this.chargeLamps[i];
      const where = i < set.length ? charges.positionOf(set[i], this.world.field, lamp.position) : null;
      // it blinks faster as the fuse runs down
      lamp.visible = where !== null && Math.floor(now * (set[i].at - now < 2 ? 8 : 2)) % 2 === 0;
    }
  }

  /**
   * The solar flare of Last Clone Standing on screen at `strength` (see SurvivalPlay.flare; null:
   * none), from the field time alone: the plasma coming at the arena and eating into it, the sun
   * swelling and burning white-hot, embers blown off the front near the camera.
   */
  showFlare(dt: number, strength: number | null) {
    const { flare, space, camera, effects } = this.parts;
    // it flares up over its approach, and the sun heats up until the front stops
    if (strength === null) {
      flare.hide();
      space.flare(0);
      return;
    }
    const clock = this.world.field.clock;
    flareCenter(clock, flareAt);
    flare.show(flareAt, strength, this.world.time, camera.position);
    space.flare(strength * (0.6 + 0.4 * THREE.MathUtils.smoothstep(clock, FLARE_START, FLARE_END)));
    // the front's point nearest the camera, and embers blown off it towards the far side
    const eye = camera.position;
    frontPoint.subVectors(eye, flareAt).setLength(FLARE_RADIUS).add(flareAt);
    const near = eye.distanceTo(flareAt) - FLARE_RADIUS;
    if (Math.abs(near) < EMBER_REACH && Math.random() < dt * 40 * strength) {
      emberDrift.copy(SUN_DIRECTION).multiplyScalar(-1500 - Math.random() * 1500);
      randomDirection(scratch).multiplyScalar(EMBER_REACH * 0.4 * Math.random()).add(frontPoint);
      effects.ember(scratch, emberDrift, 120 + Math.random() * 200);
    }
  }

  /** Drive trail, thruster puffs, and venting holes in damaged hulls. */
  exhaust(ship: Ship, dt: number) {
    const effects = this.parts.effects;
    const now = this.world.time;
    const flight = ship.flight;
    if (flight.throttle > 0.3) {
      // the exhaust is laid along the nozzle's path since the last frame, without gaps
      const nozzle = ship.toWorld(scratch.set(0, 0, ship.radius * 0.9), scratch);
      if (!ship.trailing) ship.trailFrom.copy(nozzle);
      effects.engineTrail(ship.trailFrom, nozzle, flight.velocity, flight.throttle, ship.flameLook.trail);
      ship.trailFrom.copy(nozzle);
      ship.trailing = true;
    } else {
      ship.trailing = false;
    }
    // the maneuvering thrusters' nozzles that push and turn the ship (see ship/thrusters); drawn
    // once a frame by RoundMarks.jets
    ship.fireJets(dt, now);
    for (const hole of ship.holes) {
      const strength = ship.ventStrength(hole, now);
      const position = ship.toWorld(hole.point, scratch);
      if (Math.random() < dt * 40 * strength) {
        relative.copy(hole.vent).applyQuaternion(flight.orientation).multiplyScalar(900 * strength).add(flight.velocity);
        effects.puff(position, relative, ship.radius * 0.15 * (0.5 + strength));
      }
      if (Math.random() < dt * 1.5) effects.sparks(position, VENT_COLOR, 12);
    }
  }

  /**
   * The own clone flying through something thin and harmless that patters on the hull: a ring's
   * layer of ice grains, the ice crystals escaping at the derelict's break, Enceladus's plumes, the dust a drill hole
   * blows (see Mining.dustAt). The thicker it is and the faster the ship flies, the more.
   */
  hullPatter(me: Ship, dt: number) {
    if (!me.alive || this.world.spectating) return;
    const { landmarks, mining } = this.parts;
    const position = me.flight.position;
    const layer = this.world.venue.grains;
    if (layer) this.patter(me, dt, 1 - THREE.MathUtils.smoothstep(Math.abs(position.y), 0.8 * layer, layer), GRAIN_PATTER, GRAIN_PATTER_SPEED, 0.5);
    this.patter(me, dt, landmarks.mistAt(position), MIST_PATTER, GRAIN_PATTER_SPEED, 0.4);
    this.patter(me, dt, landmarks.plumeAt(position), PLUME_PATTER, GRAIN_PATTER_SPEED, 0.5);
    this.patter(me, dt, mining.dustAt(position), DUST_PATTER, DUST_PATTER_SPEED, 0.6);
  }

  /** Patter on the hull out of a cloud `thick` (0..1): `rate` bursts a second at `fullSpeed` and faster, as loud as `loudness` there. */
  private patter(me: Ship, dt: number, thick: number, rate: number, fullSpeed: number, loudness: number) {
    if (thick <= 0) return;
    const pace = Math.min(1, me.flight.velocity.length() / fullSpeed);
    if (Math.random() < dt * rate * thick * pace) this.parts.sound.patter(loudness * thick * pace);
  }

  /**
   * The hover field lifts the ground's dust under every hull riding it fast (see LIFT_DUST), for
   * the ships within LIFT_SEEN of the camera: a cloud swept up behind the ship, settling slowly.
   */
  liftDust(dt: number) {
    const field = this.world.field;
    const { camera, effects } = this.parts;
    if (field.fall <= 0) return;
    const reach = HOVER_HEIGHT * HOVER_REACH;
    for (const ship of this.world.ships) {
      if (!ship.alive) continue;
      const flight = ship.flight;
      const speed = flight.velocity.length();
      if (speed < GLIDE_SPARKS || flight.position.distanceToSquared(camera.position) > LIFT_SEEN * LIFT_SEEN) continue;
      const height = field.groundBelow(flight.position, feltNormal);
      if (height === null) continue;
      const gap = Math.max(0, height - ship.radius);
      if (gap >= reach) continue;
      const rate = LIFT_DUST * (1 - gap / reach) * Math.min(1, speed / LIFT_FULL);
      for (let left = rate * dt; left > 0; left--) {
        if (left < 1 && Math.random() >= left) break;
        scratch.copy(flight.position).addScaledVector(feltNormal, -(gap + ship.radius));
        scratch.addScaledVector(randomDirection(dustSpread), ship.radius * 0.5);
        dustVelocity.copy(flight.velocity).multiplyScalar(0.1).addScaledVector(feltNormal, LIFT_RISE * (1 + Math.random() * 3)).addScaledVector(randomDirection(dustSpread), LIFT_RISE * 2);
        effects.soot(scratch, dustVelocity, 2 + Math.random(), ship.radius * 0.5, ship.radius * 3, LIFT_COLOR);
      }
    }
  }

  /**
   * A planet's air around the camera, once a frame (see airScene), and what the own pilot hears
   * of the air outside: the wind by its push on the hull, thunder after lightning, coming as fast
   * as sound runs through that air, only while the own ship is in the air.
   */
  airWeather(dt: number) {
    const { landmarks, sound, reentry } = this.parts;
    const struck = this.airScene();
    const air = this.world.field.air;
    if (!air) {
      this.quietAir();
      return;
    }
    // the own ship in the air hears it: none in the menu, none for a dead clone
    const me = this.world.state === 'playing' ? this.world.me : null;
    const inAir = !!me?.alive && altitudeIn(air, me.flight.position) < 0;
    if (!me || !inAir) {
      this.quietAir();
      return;
    }
    this.airHeard = true;
    void sound.thunder.load();
    const speed = me.flight.velocity.length() / MAX_SPEED;
    sound.setPlasma(reentry.plasmaOf(me), reentry.burning(me), dt);
    sound.setWind(Math.min(1, (density(altitudeIn(air, me.flight.position)) * speed * speed) / WIND_FULL), Math.min(1, speed));
    if (struck) {
      const { strikePoint } = landmarks.lightning;
      const distance = strikePoint.distanceTo(me.flight.position);
      // a bolt close by lights the hulls and rocks around it
      if (distance < BOLT_LIGHTS) this.parts.effects.boltLight(strikePoint);
      sound.thunder.play(distance, distance / air.sound);
    }
  }

  /**
   * A planet's air as the camera sees it where it is now (see world/jupiter, view/haze): the
   * clouds, the sky and the lightning; the sun's and the sky's light as the haze lets
   * them through; where nothing is drawn, the deep haze's color under the deck. Laid out again
   * for the kill cam's eye while it replays. Returns whether a strike of lightning began.
   */
  airScene(): boolean {
    const { space, landmarks, camera, haze } = this.parts;
    const stage = this.world.stage;
    const air = this.world.field.air;
    const jupiter = landmarks.jupiter;
    // a room shut in rock: no sun, a trace of the sky, no weather; a hall under glass: what of the sun the glass lets through
    // without the sun's shadows a room's walls stop none of it: then none comes in, rather than through every wall
    if (stage && (stage.indoors || stage.sun < 1 || stage.sky < 1 || !space.sunShadows)) {
      space.shade(stage.indoors || !space.sunShadows ? 0 : stage.sun, stage.indoors ? INDOORS_SKY : stage.sky, null, null);
      this.background.copy(space.background);
      return false;
    }
    if (!air) {
      space.shade(1, 1, null, null);
      this.background.copy(space.background);
      return false;
    }
    const eye = camera.position;
    const shade = haze.shadeAt(eye, space.sunDirection.dot(up.subVectors(eye, air.center).normalize()));
    // the air's own light, and that of the curtains over the eye on what lies under them
    const [deck, deep] = [HAZE_UNIFORMS.hazeDeck.value, HAZE_UNIFORMS.hazeDeep.value];
    space.shade(shade.sun, shade.sky, this.fromAbove.copy(landmarks.veils.light).multiplyScalar(VEILS_ON_GROUND / DECK_ON_GROUND).add(deck).multiplyScalar(DECK_ON_GROUND), deep);
    const depth = altitudeIn(air, eye);
    if (depth < 0) this.background.copy(deep).lerp(deck, exp(depth / BACKGROUND_DEPTH));
    else this.background.copy(space.background);
    const { clock } = this.world.field;
    landmarks.veils.update(clock, eye);
    jupiter.update(clock, eye, this.sheetLight);
    return landmarks.lightning.update(clock, eye, camera.getWorldDirection(ahead));
  }

  /** Turns the air's wind and plasma down, once: not again every frame while nothing sounds. */
  quietAir() {
    if (!this.airHeard) return;
    this.airHeard = false;
    this.parts.sound.setWind(0, 0);
    this.parts.sound.setPlasma(0, false, 0);
    this.parts.sound.thunder.hush();
  }
}
