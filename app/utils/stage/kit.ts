import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import logo from '~~/public/logo.svg?raw';

export const TONE = {
  ink: new THREE.Color('#f4f1fa'),
  accent: new THREE.Color('#bc4eff'),
  green: new THREE.Color('#4ade80'),
  amber: new THREE.Color('#fbbf24'),
  red: new THREE.Color('#ff5a5a'),
  off: new THREE.Color('#1c1c22'),
};

export const shell = () => new THREE.MeshStandardMaterial({ color: '#131317', roughness: 0.38, metalness: 0.3 });
export const steel = () => new THREE.MeshStandardMaterial({ color: '#c4c4d0', roughness: 0.3, metalness: 0.95 });
/** A light: its colour is what is seen, whatever falls on it. */
export const lamp = (color: THREE.Color, level = 1) =>
  new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(level), toneMapped: false });

export function block(width: number, height: number, depth: number, radius: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 4, radius), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

let haze: THREE.CanvasTexture | undefined;

/** Light that fades out from its middle. */
export function hazeTexture() {
  if (haze) return haze;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 10; i++) gradient.addColorStop(i / 10, `rgb(255 255 255 / ${(1 - i / 10) ** 2.4})`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  haze = new THREE.CanvasTexture(canvas);
  return haze;
}

/** A soft pool of light on the floor. Stands in for bloom, which would cost a pass over the whole picture. */
export function pool(width: number, depth: number, color: THREE.Color) {
  const material = new THREE.MeshBasicMaterial({
    map: hazeTexture(),
    color,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  return mesh;
}

/** Lettering painted on the floor. */
export function lettering(text: string, height: number) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const font = '500 88px Geist, sans-serif';
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + 16;
  canvas.height = 120;
  context.font = font;
  context.fillStyle = '#fff';
  context.textBaseline = 'middle';
  context.fillText(text, 8, 62);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  const width = (height * canvas.width) / canvas.height;
  const geometry = new THREE.PlaneGeometry(width, height);
  geometry.translate(width / 2, 0, 0);
  const material = new THREE.MeshBasicMaterial({ map: texture, color: '#a1a1aa', transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.015;
  return mesh;
}

/** The Vercube mark, cut out of metal and laid flat. */
export function mark(size: number) {
  const shapes = new SVGLoader().parse(logo).paths.flatMap((path) => path.toShapes());
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth: 6, bevelSize: 0.6, bevelThickness: 0.6, bevelSegments: 2 });
  geometry.center();
  geometry.scale(size / 166, size / 166, size / 166);
  // SVG's y points down, so turned this way its face is up and reads from the front.
  geometry.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, steel());
  mesh.castShadow = true;
  return mesh;
}

const DISPLAY = { columns: 19, rows: 11, pitch: 0.112 };
const DIGITS = [
  '01110100011001110101110011000101110',
  '00100011000010000100001000010001110',
  '01110100010000100010001000100011111',
  '11111000100010000010000011000101110',
  '00010001100101010010111110001000010',
  '11111100001111000001000011000101110',
  '00110010001000011110100011000101110',
  '11111000010001000100010000100001000',
  '01110100011000101110100011000101110',
  '01110100011000101111000010001001100',
];

/** Whether a dot of the display is lit for this number. Nothing is for a negative one. */
function litFor(value: number) {
  if (value < 0) return { lit: new Set<number>() };
  const { columns } = DISPLAY;
  const text = String(value % 1000).padStart(2, '0');
  const start = Math.floor((columns - (text.length * 6 - 1)) / 2);
  const lit = new Set<number>();
  for (const [place, digit] of [...text].entries()) {
    for (const [i, bit] of [...DIGITS[Number(digit)]!].entries()) {
      if (bit === '1') lit.add((Math.floor(i / 5) + 2) * columns + start + place * 6 + (i % 5));
    }
  }
  return { lit };
}

/** A dot display that counts. It faces the viewer, its middle is its origin. */
export function counter() {
  const { columns, rows, pitch } = DISPLAY;
  const dots = new THREE.InstancedMesh(
    new THREE.CircleGeometry(pitch * 0.36, 12),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    columns * rows,
  );
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let i = 0; i < columns * rows; i++) {
    matrix.makeTranslation(
      ((i % columns) - (columns - 1) / 2) * pitch,
      ((rows - 1) / 2 - Math.floor(i / columns)) * pitch,
      0.006,
    );
    dots.setMatrixAt(i, matrix);
    dots.setColorAt(i, TONE.off);
  }

  /** `cheer` goes from 1 to 0 while a wave runs across, which is how a new number comes in. */
  function paint(value: number, tone: THREE.Color, cheer: number, time: number) {
    const { lit } = litFor(value);
    for (let i = 0; i < columns * rows; i++) {
      const column = i % columns;
      if (lit.has(i)) color.copy(tone);
      else {
        const crest = cheer > 0 ? Math.exp(-(((1 - cheer) * (columns + 10) - column - 4) ** 2) / 5) : 0;
        const flicker = 0.5 + 0.5 * Math.sin(time * 1.7 + column * 1.3 + Math.floor(i / columns) * 2.1);
        color.copy(TONE.off).lerp(tone, crest * 0.5 + flicker * 0.05);
      }
      dots.setColorAt(i, color);
    }
    dots.instanceColor!.needsUpdate = true;
  }
  return { dots, paint };
}

/** A ring on the floor that runs out: `left` goes from 1 to 0. */
export function countdown(size: number) {
  const timer = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { color: { value: TONE.amber }, left: { value: 0 }, level: { value: 0 } },
    vertexShader:
      'varying vec2 v; void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec2 v; uniform vec3 color; uniform float left; uniform float level;
      void main() {
        float r = length(v);
        float w = fwidth(r);
        float band = smoothstep(.84 - w, .84, r) * (1. - smoothstep(.93, .93 + w, r));
        float turn = fract(atan(v.x, v.y) / 6.2831853 + 1.);
        float on = step(turn, left);
        gl_FragColor = vec4(color, band * level * mix(.16, 1., on));
        #include <colorspace_fragment>
      }`,
  });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(size, size), timer);
  ring.rotation.x = -Math.PI / 2;
  return { ring, timer };
}

export const RIPPLES = 6;

/** The floor: the dot field of the homepage, with a wave through it whenever something happens. */
export function dotField() {
  const pitch = 0.25;
  const columns = 136;
  const rows = 92;
  const positions = new Float32Array(columns * rows * 3);
  for (let i = 0; i < columns * rows; i++) {
    positions[i * 3] = ((i % columns) - columns / 2) * pitch;
    positions[i * 3 + 2] = (Math.floor(i / columns) - rows / 2) * pitch;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const shown = new THREE.BufferAttribute(new Float32Array(columns * rows).fill(1), 1);
  geometry.setAttribute('shown', shown);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      time: { value: 0 },
      size: { value: 1 },
      waves: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector3(0, 0, -100)) },
      tones: { value: Array.from({ length: RIPPLES }, () => new THREE.Color()) },
    },
    vertexShader: `
      uniform float time; uniform float size; attribute float shown;
      uniform vec3 waves[${RIPPLES}]; uniform vec3 tones[${RIPPLES}];
      varying vec4 tint;
      void main() {
        vec3 p = position;
        float swell = sin(p.x * .55 + time * .5) * sin(p.z * .7 - time * .35 + p.x * .2);
        vec3 color = vec3(.5, .49, .55) * (.42 + .4 * swell);
        float lift = 0.;
        for (int i = 0; i < ${RIPPLES}; i++) {
          float age = time - waves[i].z;
          float d = (distance(p.xz, waves[i].xy) - age * 6.5) / .75;
          float crest = exp(-d * d) * exp(-age * 1.5) * step(0., age);
          color = mix(color, tones[i] * 1.15, min(1., crest * 1.3));
          lift += crest;
        }
        p.y = .02 + lift * .28;
        float edge = 1. - smoothstep(.45, 1., length(p.xz / vec2(15., 10.)));
        tint = vec4(color, edge * shown);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        gl_PointSize = size * (1. + .25 * swell + lift * .9);
      }`,
    fragmentShader: `
      varying vec4 tint;
      void main() {
        float d = length(gl_PointCoord - .5);
        gl_FragColor = vec4(tint.rgb, tint.a * (1. - smoothstep(.32, .5, d)));
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  /** Keeps the dots out from under what stands or is written on the floor. */
  function clear(areas: THREE.Box2[]) {
    const dot = new THREE.Vector2();
    for (let i = 0; i < columns * rows; i++) {
      dot.set(positions[i * 3]!, positions[i * 3 + 2]!);
      const near = Math.min(1, ...areas.map((area) => area.distanceToPoint(dot)));
      shown.setX(i, THREE.MathUtils.smoothstep(near, 0.08, 0.4));
    }
    shown.needsUpdate = true;
  }
  return { points, material, clear };
}

/** A spring in Apple's terms: how long it takes, and how much it overshoots. It keeps its speed when its target moves. */
export class Spring {
  value: number;
  velocity = 0;
  target: number;

  constructor(value: number) {
    this.value = value;
    this.target = value;
  }

  step(dt: number, duration: number, bounce = 0) {
    const stiffness = ((2 * Math.PI) / duration) ** 2;
    const damping = (4 * Math.PI * (1 - bounce)) / duration;
    this.velocity += (stiffness * (this.target - this.value) - damping * this.velocity) * dt;
    this.value += this.velocity * dt;
  }

  jump() {
    this.value = this.target;
    this.velocity = 0;
  }
}
