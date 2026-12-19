import * as THREE from 'three';
import type { StageOptions } from './world';
import type { ClusterState, Replica } from '~/composables/useClusterScene';
import { block, countdown, counter, lamp, pool, shell, Spring, steel, TONE } from './kit';
import { createWorld } from './world';

const TOWER = { xs: [-4.1, 0, 4.1], z: -1.3, width: 2.6, height: 2.9, depth: 1.9, slot: 0.72 };
const STORE = { x: -2.4, z: 3.6, width: 2.3, depth: 2.3, height: 0.5 };
const PRESS = { x: 4.1, z: 3.5, width: 2.6, depth: 1.7, height: 1.6 };
const SHEET = { width: 0.95, depth: 1.15, height: 0.035 };
const STACK = 9;
/** How long a claim takes to the store, and its answer back. Slower than it is, so that it is seen. */
const TRIP = 0.3;

/** The front of a replica: the same clock on all of them, until one gets to work. */
function face() {
  const { dots } = counter();
  const color = new THREE.Color();
  const columns = 19;
  const rows = 11;

  function paint(replica: Replica, phase: number, refused: number, power: number, time: number) {
    for (let i = 0; i < columns * rows; i++) {
      const column = i % columns;
      const row = rows - 1 - Math.floor(i / columns);
      let tone = TONE.green;
      let level = 0;
      if (replica.state === 'starting') {
        tone = TONE.amber;
        level = Math.max(0, 1 - Math.abs(((time * 16) % (columns + 8)) - column) / 5) * (row > 3 && row < 7 ? 1 : 0.12);
      } else if (replica.takes > 0) {
        tone = TONE.accent;
        const wave = 5 + 3.2 * Math.sin(column * 0.62 - time * 7) * Math.sin(column * 0.21 + time * 1.9);
        level = Math.max(0, 1 - Math.abs(row - wave) / 1.5) + 0.06;
      } else if (refused > 0) {
        tone = TONE.red;
        level = row === 5 && column > 4 && column < 14 ? Math.min(1, refused * 2) : 0.03;
      } else {
        // Fills up until the next occurrence is due.
        const bar = row < 2;
        level = bar && (column + 0.5) / columns < phase ? 0.95 : 0.05;
        if (!bar) level += 0.12 * Math.max(0, Math.sin(time * 1.6 + column * 1.3 + row * 2.1));
      }
      dots.setColorAt(
        i,
        color
          .copy(TONE.off)
          .lerp(tone, Math.min(1, level))
          .multiplyScalar(0.25 + 0.75 * power),
      );
    }
    dots.instanceColor!.needsUpdate = true;
  }
  return { dots, paint };
}

function tower(x: number) {
  const { z, width, height, depth, slot } = TOWER;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const body = block(width, height, depth, 0.13, shell());
  body.position.y = height / 2;
  group.add(body);

  // Where the lock sits while this replica holds it.
  const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.07, 48), shell());
  dock.position.y = height + 0.03;
  dock.receiveShadow = true;
  group.add(dock);
  const halo = lamp(TONE.accent);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.014, 8, 64), halo);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = height + 0.066;
  group.add(rim);

  const display = face();
  display.dots.position.set(0, height - 1, depth / 2);
  group.add(display.dots);

  const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.17), lamp(new THREE.Color('#020203')));
  hole.position.set(0, slot, depth / 2 + 0.004);
  group.add(hole);
  const edge = lamp(TONE.accent);
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.03, 0.04), edge);
    bar.position.set(0, slot + side * 0.1, depth / 2 + 0.01);
    group.add(bar);
  }

  const glow = pool(5, 4.6, TONE.accent);
  glow.position.z = 0.9;
  group.add(glow);
  const light = new THREE.PointLight(TONE.accent, 0, 4.5, 1.6);
  // Low and in front, or it would be mirrored in the display.
  light.position.set(0, 0.25, depth / 2 + 1);
  group.add(light);
  return { group, halo, edge, display, glow: glow.material, light };
}

/** The cable a replica talks to the store through, with a pulse that runs along it. */
function cable(x: number, index: number) {
  const start = TOWER.z + TOWER.depth / 2;
  const turn = 1.15 + index * 0.22;
  const end = { x: STORE.x + (index - 1) * 0.42, z: STORE.z - STORE.depth / 2 + 0.15 };
  const bend = 0.3;
  const path = new THREE.Path().moveTo(x, start);
  const side = Math.sign(end.x - x);
  path.lineTo(x, turn - bend);
  path.quadraticCurveTo(x, turn, x + side * bend, turn);
  path.lineTo(end.x - side * bend, turn);
  path.quadraticCurveTo(end.x, turn, end.x, turn + bend);
  path.lineTo(end.x, end.z);

  const points = path.getSpacedPoints(140);
  const positions: number[] = [];
  const alongs: number[] = [];
  const faces: number[] = [];
  for (const [i, point] of points.entries()) {
    const before = points[Math.max(0, i - 1)]!;
    const after = points[Math.min(points.length - 1, i + 1)]!;
    const across = new THREE.Vector2(before.y - after.y, after.x - before.x).normalize().multiplyScalar(0.12);
    positions.push(point.x - across.x, 0.02, point.y - across.y, point.x + across.x, 0.02, point.y + across.y);
    alongs.push(i / (points.length - 1), -1, i / (points.length - 1), 1);
    if (i > 0) faces.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(alongs, 2));
  geometry.setIndex(faces);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      head: { value: -1 },
      tone: { value: TONE.ink.clone() },
      power: { value: 0 },
    },
    vertexShader:
      'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec2 v; uniform float head; uniform float power; uniform vec3 tone;
      void main() {
        float core = 1. - smoothstep(.2, .34, abs(v.y));
        float halo = exp(-v.y * v.y * 5.);
        float pulse = exp(-pow((v.x - head) / .07, 2.));
        vec3 color = mix(vec3(.2, .19, .24) * (.45 + .55 * power), tone, min(1., pulse * 1.4));
        gl_FragColor = vec4(color, max(core * .9, halo * pulse));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1;
  return { mesh, uniforms: material.uniforms };
}

const LOOSE = new THREE.Color('#8d8d99');
const TAKEN = new THREE.Color('#3b2a48');

function padlock() {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: LOOSE, roughness: 0.35, metalness: 0.5, emissive: TONE.accent });
  const body = block(0.82, 0.64, 0.32, 0.1, skin);
  body.position.y = 0.32;
  group.add(body);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 24), lamp(new THREE.Color('#08080a')));
  hole.rotation.x = Math.PI / 2;
  hole.position.y = 0.34;
  group.add(hole);

  const curve = new THREE.CatmullRomCurve3(
    [
      [0, 0],
      [0, 0.26],
      [0.07, 0.43],
      [0.24, 0.51],
      [0.41, 0.43],
      [0.48, 0.26],
      [0.48, 0],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
  );
  const shackle = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.062, 16), steel());
  shackle.castShadow = true;
  shackle.position.set(-0.24, 0.56, 0);
  group.add(shackle);
  return { group, skin, shackle };
}

function storePedestal() {
  const group = new THREE.Group();
  group.position.set(STORE.x, 0, STORE.z);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.15, STORE.height, 72), shell());
  base.position.y = STORE.height / 2;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);
  const edge = lamp(TONE.accent);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.085, 0.016, 8, 96), edge);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = STORE.height - 0.06;
  group.add(rim);
  return { group, edge };
}

/** Where the reports end up: a plinth that counts them, with the last few on top. */
function press() {
  const { x, z, width, depth, height } = PRESS;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const body = block(width, height, depth, 0.12, shell());
  body.position.y = height / 2;
  group.add(body);
  const display = counter();
  display.dots.position.set(0, height / 2, depth / 2);
  group.add(display.dots);
  const glow = pool(5, 4.4, TONE.green);
  group.add(glow);
  return { group, display, glow: glow.material };
}

function report() {
  const group = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: TONE.ink, roughness: 0.82 });
  group.add(block(SHEET.width, SHEET.height, SHEET.depth, 0.012, paper));
  const ink = new THREE.MeshStandardMaterial({ color: '#3a3543', roughness: 0.9 });
  const bright = new THREE.MeshStandardMaterial({ color: TONE.accent, roughness: 0.6 });
  const print = (width: number, depth: number, x: number, z: number, material: THREE.Material) => {
    const spot = new THREE.Mesh(new THREE.BoxGeometry(width, 0.004, depth), material);
    spot.position.set(x, SHEET.height / 2 + 0.002, z);
    group.add(spot);
  };
  print(0.4, 0.06, -0.2, -0.42, ink);
  for (let i = 0; i < 5; i++) {
    const tall = 0.16 + Math.random() * 0.38;
    print(0.1, tall, -0.3 + i * 0.15, 0.36 - tall / 2, i === 4 ? bright : ink);
  }
  return { group, paper };
}

interface Sheet {
  model: ReturnType<typeof report>;
  /** The replica that prints it. */
  from: number;
  place: 'printing' | 'stack' | 'floor';
  printed: number;
  takes: number;
  x: Spring;
  y: Spring;
  z: Spring;
  turn: Spring;
  scale: Spring;
  seed: number;
  age: number;
}

export function createClusterStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

  const towers = TOWER.xs.map((x) => tower(x));
  const cables = TOWER.xs.map((x, i) => cable(x, i));
  const store = storePedestal();
  const plinth = press();
  const lock = padlock();
  const { ring, timer } = countdown(2.5);
  scene.add(...towers.map((one) => one.group), ...cables.map((one) => one.mesh), store.group, plinth.group, lock.group, ring);

  let state: ClusterState | undefined;
  let sheets: Sheet[] = [];
  let cheer = 0;
  const asks = TOWER.xs.map(() => ({ since: -10, won: false, refused: 0 }));
  const power = TOWER.xs.map(() => new Spring(0));
  const busy = TOWER.xs.map(() => new Spring(0));
  const held = new Spring(0);
  const at = { x: new Spring(STORE.x), y: new Spring(STORE.height + 0.45), z: new Spring(STORE.z) };
  let beat = { number: 0, time: 0 };
  let nudge = 0;

  const sheetFor = (from: number) => sheets.find((sheet) => sheet.from === from && sheet.place === 'printing');

  function print(from: number, takes: number) {
    const model = report();
    const x = TOWER.xs[from]!;
    const inside = TOWER.z + 0.2;
    sheets.push({
      model,
      from,
      place: 'printing',
      printed: 0,
      takes: takes / 1000,
      x: new Spring(x),
      y: new Spring(TOWER.slot),
      z: new Spring(inside),
      turn: new Spring(0),
      scale: new Spring(1),
      seed: Math.random(),
      age: 0,
    });
    model.group.visible = false;
    scene.add(model.group);
  }

  function drop(sheet: Sheet) {
    scene.remove(sheet.model.group);
    sheet.model.group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const material of [mesh.material].flat()) material?.dispose();
    });
    sheets = sheets.filter((other) => other !== sheet);
  }

  /** Compares with the last state, and starts what has to be seen of the difference. */
  function update(next: ClusterState) {
    const { time } = world;
    if (next.made < (state?.made ?? 0)) for (const sheet of sheets) drop(sheet);

    for (const [i, replica] of next.replicas.entries()) {
      const last = state?.replicas[i];
      const x = TOWER.xs[i]!;
      if (replica.asked > (last?.asked ?? 0)) asks[i] = { since: time, won: replica.won, refused: 0 };
      // The claim can be won and the lock still be taken.
      asks[i]!.won = replica.won;
      const sheet = sheetFor(i);
      if (replica.takes > 0 && !sheet) {
        print(i, replica.takes);
        ripple(x, TOWER.z, TONE.accent);
      } else if (replica.takes === 0 && sheet) {
        const finished = replica.done > (last?.done ?? 0);
        sheet.place = finished ? 'stack' : 'floor';
        sheet.age = 0;
        if (finished) {
          cheer = 1;
          ripple(PRESS.x, PRESS.z, TONE.green);
        }
      }
      if (last && last.state !== 'off' && replica.state === 'off') ripple(x, TOWER.z, TONE.red);
      if (last && last.state !== 'on' && replica.state === 'on') ripple(x, TOWER.z, TONE.green);
    }
    if (next.lock.beat !== beat.number) {
      beat = { number: next.lock.beat, time };
      nudge = 1;
    }
    if (state?.lock.holder && !next.lock.holder) ripple(STORE.x, STORE.z, TONE.ink);

    const stacked = sheets.filter((sheet) => sheet.place === 'stack');
    for (const old of stacked.slice(0, -STACK)) drop(old);
    // The page goes on changing its object, so what is compared with has to be a copy.
    state = {
      ...next,
      replicas: next.replicas.map((replica) => ({ ...replica })),
      lock: { ...next.lock },
      grid: { ...next.grid },
    };
    direct();
  }

  function direct() {
    if (!state) return;
    const { time } = world;
    for (const [i, replica] of state.replicas.entries()) {
      power[i]!.target = replica.state === 'off' ? 0 : 1;
      busy[i]!.target = replica.takes > 0 ? 1 : 0;
    }

    const { holder } = state.lock;
    held.target = holder ? 1 : 0;
    at.x.target = holder ? TOWER.xs[holder - 1]! : STORE.x;
    at.y.target = holder ? TOWER.height + 0.16 : STORE.height + 0.3;
    at.z.target = holder ? TOWER.z : STORE.z;

    const stacked = sheets.filter((sheet) => sheet.place === 'stack');
    for (const sheet of sheets) {
      if (sheet.place === 'stack') {
        sheet.x.target = PRESS.x + (sheet.seed - 0.5) * 0.14;
        sheet.y.target = PRESS.height + SHEET.height * (0.6 + stacked.indexOf(sheet) * 1.15);
        sheet.z.target = PRESS.z + (((sheet.seed * 7.3) % 1) - 0.5) * 0.1;
        sheet.turn.target = Math.PI / 2 + (((sheet.seed * 3.7) % 1) - 0.5) * 0.3;
      } else if (sheet.place === 'floor') {
        sheet.y.target = 0.05;
        sheet.z.target = TOWER.z + TOWER.depth / 2 + 0.75;
        sheet.turn.target = (sheet.seed - 0.5) * 0.9;
        if (sheet.age > 2.2) sheet.scale.target = 0;
        if (sheet.age > 2.8) drop(sheet);
      } else {
        // It comes out for as long as the handler runs.
        const out = still ? 1 : Math.min(1, sheet.printed / sheet.takes);
        sheet.z.target = THREE.MathUtils.lerp(TOWER.z + 0.2, TOWER.z + TOWER.depth / 2 + 0.36, out);
      }
    }
    for (const [i, ask] of asks.entries()) {
      const replica = state.replicas[i]!;
      if (!ask.won && ask.refused === 0 && time - ask.since > TRIP * 2 && time - ask.since < TRIP * 2 + 0.2) ask.refused = 1;
      if (replica.takes > 0) ask.refused = 0;
    }
  }

  function simulate(dt: number) {
    for (const sheet of sheets) {
      const { x, y, z, turn, scale } = sheet;
      sheet.age += dt;
      if (sheet.place === 'printing') {
        sheet.printed += dt;
        z.step(dt, 0.3);
        continue;
      }
      const far = Math.hypot(x.target - x.value, z.target - z.value);
      const ground = y.target;
      if (sheet.place === 'stack') y.target += Math.min(far * 0.5, 1.5);
      x.step(dt, 0.75, 0.04);
      z.step(dt, sheet.place === 'stack' ? 0.75 : 0.4, 0.04);
      y.step(dt, sheet.place === 'stack' ? 0.4 : 0.35, 0.05);
      y.target = ground;
      turn.step(dt, 0.8, 0.1);
      scale.step(dt, 0.4);
    }
    for (const spring of power) spring.step(dt, 0.5);
    for (const spring of busy) spring.step(dt, 0.45);
    held.step(dt, 0.45, 0.2);

    const far = Math.hypot(at.x.target - at.x.value, at.z.target - at.z.value);
    const ground = at.y.target;
    at.y.target += Math.min(far * 0.35, 1);
    at.x.step(dt, 0.7, 0.08);
    at.z.step(dt, 0.7, 0.08);
    at.y.step(dt, 0.42, 0.08);
    at.y.target = ground;
  }

  function settle() {
    for (const { x, y, z, turn, scale } of sheets) for (const spring of [x, y, z, turn, scale]) spring.jump();
    for (const spring of [...power, ...busy, held, at.x, at.y, at.z]) spring.jump();
  }

  const tint = new THREE.Color();

  function pose(dt: number) {
    if (!state) return;
    const { time } = world;
    const now = performance.now();
    const { every, at: due } = state.grid;
    const phase = every ? ((((now - due) % every) + every) % every) / every : 0;

    for (const [i, one] of towers.entries()) {
      const on = Math.max(0, power[i]!.value);
      const working = Math.max(0, busy[i]!.value);
      const ask = asks[i]!;
      const replica = state.replicas[i]!;
      one.display.paint(replica, phase, ask.refused, on, still ? 0 : time);
      one.edge.color.copy(TONE.off).lerp(TONE.accent, on * (0.12 + 0.88 * working));
      one.halo.color.copy(TONE.off).lerp(TONE.accent, state.lock.holder === replica.id ? 1 : 0.08 * on);
      tint.copy(TONE.green).lerp(TONE.accent, Math.min(1, working));
      if (replica.state === 'starting') tint.copy(TONE.amber);
      one.glow.color.copy(tint);
      one.glow.opacity = on * (0.09 + 0.4 * working);
      one.light.color.copy(tint);
      one.light.intensity = on * (1.5 + 9 * working);
      ask.refused = Math.max(0, ask.refused - dt * 1.3);

      // There with the question, and back with the answer.
      const trip = (time - ask.since) / TRIP;
      const { head, tone, power: current } = cables[i]!.uniforms;
      current!.value = on;
      if (still || trip > 2.3 || on < 0.5) head!.value = -1;
      else if (trip < 1) {
        head!.value = trip;
        tone!.value.copy(TONE.ink);
      } else {
        head!.value = 2 - trip;
        tone!.value.copy(ask.won ? TONE.accent : TONE.red);
      }
    }

    for (const sheet of sheets) {
      const { model, x, y, z, turn, scale, place } = sheet;
      model.group.visible = scale.value > 0.02;
      model.group.position.set(x.value, y.value, z.value);
      model.group.rotation.y = turn.value;
      model.group.scale.setScalar(Math.max(0.001, scale.value));
      if (place === 'floor') model.paper.color.lerp(TONE.red, 1 - Math.exp(-dt * 4));
    }

    const taken = THREE.MathUtils.clamp(held.value, 0, 1.2);
    const orphan = state.lock.holder > 0 && state.replicas[state.lock.holder - 1]!.state !== 'on';
    const bob = still ? 0 : Math.sin(time * 2) * 0.035;
    lock.group.position.set(at.x.value, at.y.value + 0.1 + bob, at.z.value);
    lock.group.rotation.y = -0.35 + (still ? 0 : Math.sin(time * 0.9) * 0.3);
    lock.group.scale.setScalar(1.15 + nudge * 0.1);
    lock.shackle.position.y = 0.56 + (1 - taken) * 0.17;
    lock.shackle.rotation.y = (1 - taken) * 0.75;
    tint.copy(orphan ? TONE.amber : TONE.accent);
    lock.skin.emissive.lerp(tint, 1 - Math.exp(-dt * 8));
    lock.skin.color.copy(LOOSE).lerp(TAKEN, Math.min(1, taken));
    lock.skin.emissiveIntensity = taken * 0.8;
    store.edge.color.copy(TONE.off).lerp(TONE.accent, 1 - Math.min(1, taken) * 0.8);
    nudge = Math.max(0, nudge - dt * 4);

    const { left, level, color } = timer.uniforms;
    const ttl = state.lock.ttl / 1000;
    left!.value = Math.max(0, 1 - (time - beat.time) / ttl);
    level!.value = Math.min(1, taken);
    color!.value = orphan ? TONE.amber : TONE.accent;
    ring.position.set(at.x.value, at.y.value + 0.02, at.z.value);
    ring.visible = taken > 0.02;

    cheer = Math.max(0, cheer - dt * 1.5);
    plinth.display.paint(state.made, TONE.green, cheer, still ? 0 : time);
    plinth.glow.opacity = 0.08 + cheer * 0.45;
  }

  const solid = (x: number) => ({ ...TOWER, x, height: TOWER.height + 1.35 });
  const stage = world.run({
    wide: { azimuth: 0.42, elevation: 0.56 },
    compact: { azimuth: 0.62, elevation: 0.72 },
    corners: () => [
      [TOWER.xs[0]! - TOWER.width / 2, TOWER.height + 1.35, TOWER.z],
      [TOWER.xs[0]! - TOWER.width / 2 - 0.3, 0, TOWER.z + TOWER.depth / 2],
      [TOWER.xs[2]! + TOWER.width / 2, TOWER.height + 1.35, TOWER.z - TOWER.depth / 2],
      [TOWER.xs[2]! + TOWER.width / 2 + 0.2, 0, TOWER.z],
      [PRESS.x + PRESS.width / 2, 0, PRESS.z + PRESS.depth / 2 + 0.9],
      [STORE.x - 1.2, 0, STORE.z + 1.9],
    ],
    signs: () => [
      ['Store', STORE.x - 0.6, STORE.z + 1.55],
      ['Reports', PRESS.x - PRESS.width / 2, PRESS.z + 1.25],
    ],
    footprints: [...TOWER.xs.map((x) => ({ ...TOWER, x })), STORE, PRESS],
    anchors: TOWER.xs.map((x) => solid(x)),
    direct,
    simulate,
    settle,
    pose,
  });

  return { ...stage, update };
}
