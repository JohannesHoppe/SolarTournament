import * as THREE from 'three';
import { pow } from '../detmath';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LENS_LIGHT, LENS_PARS, LENS_UNIFORMS, lensSunOf, setMist } from './lens';

type Rgb = readonly [number, number, number];

/**
 * Every world's contrast: what lies in half light sinks towards the dark, as an eye used to a
 * sunlit ground sees it. A color darker than CONTRAST_FROM (linear light) is dimmed to
 * (luma / CONTRAST_FROM)^CONTRAST of itself, all its channels alike, so no hue changes, the less the
 * purer the color is: rock, ice and dust sink, neon, the ships' tints and the HUD's lines stay
 * what they are. What is brighter stays, and so does what
 * lies in shadow already (below SHADE, linear light): a shadow is dark, never empty, and a cliff in it can
 * still be seen by whoever flies at it. None in the rooms in person, whose lamps are set for what they show.
 */
const CONTRAST = 0.24;
const CONTRAST_FROM = 0.35;
const SHADE = [0.002, 0.03] as const;

/**
 * An arena's color grade, applied to the tone-mapped picture before it is encoded for the
 * screen, in linear light: `saturation` (1 leaves the colors, less washes them towards grey),
 * then `gain` (the picture's tint, multiplied in; 1, 1, 1 for none) and `lift` (a color added
 * in the shadows, fading out towards white; 0, 0, 0 for none).
 */
export interface Grade {
  gain: Rgb;
  lift: Rgb;
  saturation: number;
}

/** The grade in GLSL, on the tone-mapped color, right before the screen's encoding. No channel leaves it below 0: the encoding raises to a power, undefined for a negative base. */
const GRADE_GLSL = /* glsl */ `
  {
    vec3 graded = gl_FragColor.rgb;
    graded = max(mix(vec3(dot(graded, vec3(0.2126, 0.7152, 0.0722))), graded, gradeSaturation), 0.0);
    float strongest = max(max(graded.r, graded.g), graded.b);
    float purity = 1.0 - min(min(graded.r, graded.g), graded.b) / max(strongest, 1e-5);
    float seen = dot(graded, vec3(0.2126, 0.7152, 0.0722));
    graded *= pow(clamp(seen / ${CONTRAST_FROM.toFixed(2)}, 1e-4, 1.0), gradeContrast * (1.0 - purity) * smoothstep(${SHADE[0]}, ${SHADE[1]}, seen));
    gl_FragColor.rgb = max(graded * gradeGain + gradeLift * (1.0 - graded), 0.0);
  }
`;

/** Where the grade goes into three.js's output shader: before its color space encoding. */
const MARK = '// color space';
/** Where the bloom goes in: on the picture's light as read, before the tone mapping. */
const READ = 'gl_FragColor = texture2D( tDiffuse, vUv );';

/**
 * The output pass (tone mapping and the screen's encoding) with the bloom's glow added to the
 * picture (see view/bloom), the lens's reflections of the sun (see view/lens) and the arena's
 * grade in the same shader: no pass of their own, a few operations per pixel.
 */
export class GradedOutputPass extends OutputPass {
  constructor() {
    super();
    const shader = this.material.fragmentShader;
    if (!shader.includes(MARK)) throw new Error('The output shader has no place for the grade');
    if (!shader.includes(READ)) throw new Error('The output shader has no place for the bloom');
    this.uniforms.tBloom = { value: null };
    this.uniforms.bloomOn = { value: 0 };
    Object.assign(this.uniforms, LENS_UNIFORMS());
    this.uniforms.gradeGain = { value: new THREE.Vector3(1, 1, 1) };
    this.uniforms.gradeLift = { value: new THREE.Vector3() };
    this.uniforms.gradeSaturation = { value: 1 };
    this.uniforms.gradeContrast = { value: CONTRAST };
    this.material.fragmentShader = shader
      .replace('varying vec2 vUv;', 'varying vec2 vUv;\nuniform sampler2D tBloom;\nuniform float bloomOn;\nuniform vec3 gradeGain;\nuniform vec3 gradeLift;\nuniform float gradeSaturation;\nuniform float gradeContrast;' + LENS_PARS)
      .replace(READ, `${READ}\nif (bloomOn > 0.0) gl_FragColor.rgb += texture2D(tBloom, vUv).rgb;\n${LENS_LIGHT}`)
      .replace(MARK, `${GRADE_GLSL}\n${MARK}`);
  }

  /** The bloom's glow to add (see view/bloom), null for none. */
  setBloom(glow: THREE.Texture | null) {
    this.uniforms.tBloom.value = glow;
    this.uniforms.bloomOn.value = glow ? 1 : 0;
  }

  /** The sun the lens is looking into: seen by `camera` in `direction`, in `color`, answered with `strength` (0 for none). */
  lookAtSun(camera: THREE.PerspectiveCamera, direction: THREE.Vector3, color: THREE.Color, strength: number) {
    lensSunOf(camera, direction, strength, this.uniforms.lensSun.value);
    this.uniforms.lensColor.value.copy(color);
    this.uniforms.lensAspect.value = camera.aspect;
  }

  /** The mist of ice `camera` stands in, `thick` from 0 to 1, lit by the sun in `direction`. */
  standInMist(camera: THREE.PerspectiveCamera, direction: THREE.Vector3, thick: number) {
    setMist(this.uniforms, camera, direction, thick);
  }

  /** Whether the picture shows a world (its contrast, see CONTRAST) or a room in person. */
  setOutside(outside: boolean) {
    this.uniforms.gradeContrast.value = outside ? CONTRAST : 0;
  }

  set(grade: Grade) {
    this.uniforms.gradeGain.value.fromArray(grade.gain);
    this.uniforms.gradeLift.value.fromArray(grade.lift);
    this.uniforms.gradeSaturation.value = grade.saturation;
  }
}

/** What the grade makes of a color in linear light, the shader's arithmetic (for the tests); written into `color`. */
export function gradeColor(grade: Grade, color: THREE.Color): THREE.Color {
  const luma = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  const washed = (['r', 'g', 'b'] as const).map((channel) => Math.max(luma + (color[channel] - luma) * grade.saturation, 0));
  const seen = 0.2126 * washed[0] + 0.7152 * washed[1] + 0.0722 * washed[2];
  const purity = 1 - Math.min(...washed) / Math.max(...washed, 1e-5);
  const lit = Math.min(1, Math.max(0, (seen - SHADE[0]) / (SHADE[1] - SHADE[0])));
  const dimmed = pow(Math.min(1, Math.max(1e-4, seen / CONTRAST_FROM)), CONTRAST * (1 - purity) * lit * lit * (3 - 2 * lit));
  (['r', 'g', 'b'] as const).forEach((channel, i) => {
    const c = washed[i] * dimmed;
    color[channel] = Math.max(c * grade.gain[i] + grade.lift[i] * (1 - c), 0);
  });
  return color;
}
