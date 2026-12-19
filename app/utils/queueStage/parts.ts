import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import logo from '~~/public/logo.svg?raw';

/** One world unit is about the length of an envelope. The line runs along x, the viewer stands at +z. */
export const LAYOUT = {
  belt: { from: -15, to: -1, z: 0, top: 0.62 },
  worker: { x: 0.95, z: [-1.12, 1.12], top: 0.4 },
  server: { x: 5.1, z: 0, width: 2.5, height: 2.7, depth: 2.7, mouth: 0.78 },
  retry: { from: -6, to: 1.6, z: 3.75, top: 0.2 },
  tray: { x: 5, z: 3.75, width: 2.7, depth: 1.7 },
} as const;

export const TONE = {
  ink: new THREE.Color('#f4f1fa'),
  accent: new THREE.Color('#bc4eff'),
  green: new THREE.Color('#4ade80'),
  amber: new THREE.Color('#fbbf24'),
  red: new THREE.Color('#ff5a5a'),
  off: new THREE.Color('#1c1c22'),
};

export const PAPER = { width: 1.06, depth: 0.74, height: 0.07 };
export const PIPS = 5;

const shell = () => new THREE.MeshStandardMaterial({ color: '#131317', roughness: 0.38, metalness: 0.3 });
const steel = () => new THREE.MeshStandardMaterial({ color: '#c4c4d0', roughness: 0.3, metalness: 0.95 });
/** A light: its colour is what is seen, whatever falls on it. */
export const lamp = (color: THREE.Color, level = 1) =>
  new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(level), toneMapped: false });

function block(width: number, height: number, depth: number, radius: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 4, radius), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

let haze: THREE.CanvasTexture | undefined;

/** A soft pool of light on the floor. Stands in for bloom, which would cost a pass over the whole picture. */
export function pool(width: number, depth: number, color: THREE.Color) {
  if (!haze) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d')!;
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) gradient.addColorStop(i / 10, `rgb(255 255 255 / ${(1 - i / 10) ** 2.4})`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    haze = new THREE.CanvasTexture(canvas);
  }
  const material = new THREE.MeshBasicMaterial({
    map: haze,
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

/** A gravity conveyor: things come to rest on it without the belt having to stop. */
export function conveyor() {
  const { from, to, z, top } = LAYOUT.belt;
  const group = new THREE.Group();
  const length = to - from;
  const pitch = 0.3;
  const count = Math.floor(length / pitch);
  const radius = 0.1;

  const rollers = new THREE.InstancedMesh(new THREE.CylinderGeometry(radius, radius, 1.04, 20), steel(), count);
  const matrix = new THREE.Matrix4();
  const lying = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  for (let i = 0; i < count; i++) {
    rollers.setMatrixAt(i, matrix.makeTranslation(to - 0.16 - i * pitch, top - radius, z).multiply(lying));
  }
  rollers.castShadow = true;
  rollers.receiveShadow = true;
  group.add(rollers);

  for (const side of [-1, 1]) {
    const rail = block(length, 0.26, 0.12, 0.05, shell());
    rail.position.set((from + to) / 2, top - 0.1, z + side * 0.62);
    group.add(rail);
  }
  for (let x = to - 0.5; x > from; x -= 2.4) {
    const leg = block(0.12, top - 0.2, 1.2, 0.03, shell());
    leg.position.set(x, (top - 0.2) / 2, z);
    group.add(leg);
  }
  return group;
}

/** A table with a gantry that passes over the job for as long as its handler runs. */
export function worker(z: number) {
  const { x, top } = LAYOUT.worker;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const table = block(2.1, top, 1.5, 0.09, shell());
  table.position.y = top / 2;
  group.add(table);

  const edge = lamp(TONE.accent);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.035, 0.02), edge);
  strip.position.set(0, top * 0.5, 0.752);
  group.add(strip);

  const gantry = new THREE.Group();
  for (const side of [-1, 1]) {
    const post = block(0.16, 0.78, 0.1, 0.03, shell());
    post.position.set(0, top + 0.39, side * 0.62);
    gantry.add(post);
  }
  const beam = block(0.2, 0.16, 1.34, 0.05, shell());
  beam.position.y = top + 0.78;
  gantry.add(beam);
  const tube = lamp(TONE.accent);
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 1.1), tube);
  line.position.y = top + 0.69;
  gantry.add(line);

  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { color: { value: TONE.accent }, level: { value: 0 } },
      vertexShader:
        'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'varying vec2 v; uniform vec3 color; uniform float level; void main() { gl_FragColor = vec4(color, level * (.16 + .5 * v.y * v.y)); }',
    }),
  );
  sheet.rotation.y = Math.PI / 2;
  sheet.position.y = top + 0.36;
  gantry.add(sheet);
  group.add(gantry);

  const glow = pool(5.2, 4, TONE.accent);
  group.add(glow);
  const light = new THREE.PointLight(TONE.accent, 0, 4.5, 1.6);
  light.position.set(0, top + 0.6, 0);
  gantry.add(light);

  return { group, gantry, edge, tube, sheet: sheet.material, glow: glow.material, light };
}

/** The Vercube mark, cut out of metal and laid flat. */
function mark(size: number) {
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

/** The mail server: a mouth the jobs go into, a shutter over it, and a dot display that counts them. */
export function server() {
  const { x, z, width, height, depth, mouth } = LAYOUT.server;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const body = block(width, height, depth, 0.14, shell());
  body.position.y = height / 2;
  group.add(body);

  const badge = mark(1.35);
  badge.position.y = height + 0.015;
  group.add(badge);

  const left = -width / 2;
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.5), lamp(new THREE.Color('#020203')));
  hole.rotation.y = -Math.PI / 2;
  hole.position.set(left - 0.004, mouth, 0);
  group.add(hole);

  const rim = lamp(TONE.green);
  for (const [w, h, dy, dz] of [
    [2.2, 0.04, 0.27, 0],
    [2.2, 0.04, -0.27, 0],
    [0.04, 0.58, 0, 1.1],
    [0.04, 0.58, 0, -1.1],
  ] as const) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, w), rim);
    bar.position.set(left - 0.01, mouth + dy, dz);
    group.add(bar);
  }

  const shutter = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const slat = block(0.07, 0.125, 2.12, 0.025, steel());
    slat.position.set(left - 0.03, mouth - 0.19 + i * 0.127, 0);
    shutter.add(slat);
  }
  group.add(shutter);
  const housing = block(0.26, 0.64, 2.3, 0.06, shell());
  housing.position.set(left - 0.06, mouth + 0.62, 0);
  group.add(housing);

  const { columns, rows, pitch } = DISPLAY;
  const dots = new THREE.InstancedMesh(
    new THREE.CircleGeometry(pitch * 0.36, 12),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    columns * rows,
  );
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < columns * rows; i++) {
    const column = i % columns;
    const row = Math.floor(i / columns);
    matrix.makeTranslation((column - (columns - 1) / 2) * pitch, height - 0.5 - row * pitch, depth / 2 + 0.006);
    dots.setMatrixAt(i, matrix);
    dots.setColorAt(i, TONE.off);
  }
  group.add(dots);

  const vents = new THREE.InstancedMesh(new THREE.BoxGeometry(width - 0.5, 0.03, 0.02), lamp(new THREE.Color('#050507')), 5);
  for (let i = 0; i < 5; i++) vents.setMatrixAt(i, matrix.makeTranslation(0, 0.28 + i * 0.11, depth / 2 + 0.002));
  group.add(vents);

  const glow = pool(5, 5.5, TONE.green);
  glow.position.x = left - 0.6;
  group.add(glow);
  const light = new THREE.PointLight(TONE.green, 5, 4, 1.7);
  light.position.set(left - 0.7, mouth + 0.1, 0);
  group.add(light);

  return { group, rim, shutter, dots, glow: glow.material, light };
}

/** Whether a dot of the display is lit for this number. */
export function litFor(value: number) {
  const { columns, rows } = DISPLAY;
  const text = String(value % 1000).padStart(2, '0');
  const start = Math.floor((columns - (text.length * 6 - 1)) / 2);
  const lit = new Set<number>();
  for (const [place, digit] of [...text].entries()) {
    for (const [i, bit] of [...DIGITS[Number(digit)]!].entries()) {
      if (bit === '1') lit.add((Math.floor(i / 5) + 2) * columns + start + place * 6 + (i % 5));
    }
  }
  return { lit, columns, rows };
}

/** Where failed jobs wait out their backoff. */
export function retryBay() {
  const { from, to, z, top } = LAYOUT.retry;
  const group = new THREE.Group();
  const slab = block(to - from, top, 1.5, 0.08, shell());
  slab.position.set((from + to) / 2, top / 2, z);
  group.add(slab);
  const groove = new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.9 });
  for (let x = to - 0.85; x > from + 0.7; x -= 1.62) {
    const pad = new THREE.Mesh(new THREE.RingGeometry(0.67, 0.745, 64), groove);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, top + 0.003, z);
    pad.receiveShadow = true;
    group.add(pad);
  }
  const edge = lamp(TONE.amber);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(to - from - 0.24, 0.03, 0.02), edge);
  strip.position.set((from + to) / 2, top / 2, z + 0.752);
  group.add(strip);
  const glow = pool(to - from + 3, 4.6, TONE.amber);
  glow.position.set((from + to) / 2, 0.012, z);
  group.add(glow);
  return { group, edge, glow: glow.material };
}

export function tray() {
  const { x, z, width, depth } = LAYOUT.tray;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const floor = block(width, 0.08, depth, 0.03, shell());
  floor.position.y = 0.04;
  group.add(floor);
  for (const [w, d, dx, dz] of [
    [width, 0.09, 0, depth / 2],
    [width, 0.09, 0, -depth / 2],
    [0.09, depth, width / 2, 0],
    [0.09, depth, -width / 2, 0],
  ] as const) {
    const wall = block(w, 0.42, d, 0.035, shell());
    wall.position.set(dx, 0.21, dz);
    group.add(wall);
  }
  const edge = lamp(TONE.red);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.24, 0.03, 0.02), edge);
  strip.position.set(0, 0.21, depth / 2 + 0.048);
  group.add(strip);
  const glow = pool(5.4, 4.4, TONE.red);
  group.add(glow);
  return { group, edge, glow: glow.material };
}

let flapShape: THREE.ExtrudeGeometry | undefined;
let ringShape: THREE.PlaneGeometry | undefined;

export function envelope() {
  const { width, depth, height } = PAPER;
  const group = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: TONE.ink, roughness: 0.82 });
  const body = block(width, height, depth, 0.03, paper);
  body.position.y = height / 2;
  group.add(body);

  if (!flapShape) {
    const w = width / 2 - 0.03;
    const shape = new THREE.Shape();
    shape.moveTo(-w, 0);
    shape.lineTo(w, 0);
    shape.lineTo(0.07, -0.44);
    shape.quadraticCurveTo(0, -0.485, -0.07, -0.44);
    shape.closePath();
    flapShape = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 });
    flapShape.rotateX(-Math.PI / 2);
  }
  const flap = new THREE.Mesh(flapShape, paper);
  flap.castShadow = true;
  flap.receiveShadow = true;
  flap.position.set(0, height + 0.002, -depth / 2 + 0.03);
  // Not quite closed, so that its edge throws a shadow.
  flap.rotation.x = -0.07;
  group.add(flap);

  const seal = new THREE.MeshStandardMaterial({
    color: TONE.accent,
    emissive: TONE.accent,
    emissiveIntensity: 0.5,
    roughness: 0.4,
  });
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.035, 24), seal);
  wax.position.set(0, height + 0.06, 0.07);
  group.add(wax);

  const pips = new THREE.Group();
  for (let i = 0; i < PIPS; i++) {
    const pip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.055), lamp(TONE.amber));
    pip.position.set((i - (PIPS - 1) / 2) * 0.15, height + 0.004, depth / 2 - 0.1);
    pips.add(pip);
  }
  pips.visible = false;
  group.add(pips);

  ringShape ??= new THREE.PlaneGeometry(1.6, 1.6);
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
  const ring = new THREE.Mesh(ringShape, timer);
  ring.rotation.x = -Math.PI / 2;

  return { group, paper, seal, pips, ring, timer };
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
