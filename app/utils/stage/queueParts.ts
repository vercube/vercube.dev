import * as THREE from 'three';
import { block, countdown, counter, lamp, mark, pool, shell, steel, TONE } from './kit';

/** One world unit is about the length of an envelope. The line runs along x, the viewer stands at +z. */
export const LAYOUT = {
  belt: { from: -15, to: -1, z: 0, top: 0.62 },
  worker: { x: 0.95, z: [-1.12, 1.12], top: 0.4 },
  server: { x: 5.1, z: 0, width: 2.5, height: 2.7, depth: 2.7, mouth: 0.78 },
  retry: { from: -6, to: 1.6, z: 3.75, top: 0.2 },
  tray: { x: 5, z: 3.75, width: 2.7, depth: 1.7 },
} as const;

export const PAPER = { width: 1.06, depth: 0.74, height: 0.07 };
export const PIPS = 5;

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

  const display = counter();
  display.dots.position.set(0, height - 1.06, depth / 2);
  group.add(display.dots);

  const matrix = new THREE.Matrix4();
  const vents = new THREE.InstancedMesh(new THREE.BoxGeometry(width - 0.5, 0.03, 0.02), lamp(new THREE.Color('#050507')), 5);
  for (let i = 0; i < 5; i++) vents.setMatrixAt(i, matrix.makeTranslation(0, 0.28 + i * 0.11, depth / 2 + 0.002));
  group.add(vents);

  const glow = pool(5, 5.5, TONE.green);
  glow.position.x = left - 0.6;
  group.add(glow);
  const light = new THREE.PointLight(TONE.green, 5, 4, 1.7);
  light.position.set(left - 0.7, mouth + 0.1, 0);
  group.add(light);

  return { group, rim, shutter, display, glow: glow.material, light };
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

  const { ring, timer } = countdown(1.6);

  return { group, paper, seal, pips, ring, timer };
}
