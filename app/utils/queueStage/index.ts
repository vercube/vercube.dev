import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Place, Tile } from '~/composables/useQueueScene';
import {
  conveyor,
  dotField,
  envelope,
  LAYOUT,
  lettering,
  litFor,
  PAPER,
  PIPS,
  pool,
  retryBay,
  RIPPLES,
  server,
  TONE,
  tray,
  worker,
} from './parts';

export interface StageState {
  tiles: Tile[];
  up: boolean;
  delivered: number;
}

interface Options {
  still: boolean;
  /** Where the switch belongs, in pixels of the canvas. */
  onAnchor: (x: number, y: number) => void;
}

/** A spring in Apple's terms: how long it takes, and how much it overshoots. It keeps its speed when its target moves. */
class Spring {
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

interface Actor {
  model: ReturnType<typeof envelope>;
  x: Spring;
  y: Spring;
  z: Spring;
  turn: Spring;
  tilt: Spring;
  scale: Spring;
  place: Place;
  /** The side of the worker it came from, which is also its side of the mouth. */
  side: number;
  refused: boolean;
  lungeUntil: number;
  attempt: number;
  /** The backoff, in milliseconds, and when it began. */
  wait: number;
  waitFrom: number;
  seed: number;
}

const STEP = 1 / 120;
const SEALS: Record<Place, THREE.Color> = {
  waiting: TONE.accent,
  'slot-0': TONE.accent,
  'slot-1': TONE.accent,
  backoff: TONE.amber,
  sent: TONE.green,
  failed: TONE.red,
};
const SPOILED = new THREE.Color('#a78d95');

export function createQueueStage(canvas: HTMLCanvasElement, { still, onAnchor }: Options) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 120);

  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromScene(new RoomEnvironment(), 0.04);
  generator.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.6;

  const key = new THREE.DirectionalLight('#fff6ee', 2.5);
  key.position.set(-5, 12, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -13, right: 10, top: 9, bottom: -9, near: 1, far: 30 });
  scene.add(key);
  // Draws the far edges out of the dark.
  const back = new THREE.DirectionalLight('#dcd4ff', 0.7);
  back.position.set(6, 5, -9);
  scene.add(back);
  const fill = new THREE.DirectionalLight('#cfd3ff', 0.7);
  fill.position.set(2, 3, 12);
  scene.add(fill);

  const field = dotField();
  const desks = LAYOUT.worker.z.map((z) => worker(z));
  const post = server();
  const bay = retryBay();
  const bin = tray();
  const sheen = pool(26, 17, new THREE.Color('#3a3346'));
  sheen.material.opacity = 0.5;
  sheen.position.y = 0.005;
  scene.add(sheen, field.points, conveyor(), ...desks.map((desk) => desk.group), post.group, bay.group, bin.group);

  const signs: THREE.Mesh[] = [];
  let compact: boolean | undefined;
  function paintSigns() {
    for (const sign of signs.splice(0)) {
      sign.removeFromParent();
      sign.geometry.dispose();
      const material = sign.material as THREE.MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
    }
    const height = compact ? 0.78 : 0.56;
    const { worker: desk, retry, tray: pit, belt } = LAYOUT;
    for (const [text, x, z] of [
      ['Queue', compact ? -5.2 : -7.2, belt.z + 1.15],
      ['Workers', desk.x - 1.02, desk.z[1]! + 1.16],
      ['Waiting to retry', retry.from + (compact ? 1.1 : 0.05), retry.z + 1.2],
      ['Failed', pit.x - pit.width / 2, pit.z + 1.32],
    ] as const) {
      const sign = lettering(text, height);
      sign.position.set(x, 0.015, z);
      signs.push(sign);
      scene.add(sign);
    }
    const area = (x: number, z: number, width: number, depth: number) =>
      new THREE.Box2(new THREE.Vector2(x - width / 2, z - depth / 2), new THREE.Vector2(x + width / 2, z + depth / 2));
    field.clear([
      area((belt.from + belt.to) / 2, belt.z, belt.to - belt.from, 1.3),
      ...desk.z.map((z) => area(desk.x, z, 2.1, 1.5)),
      area(LAYOUT.server.x, LAYOUT.server.z, LAYOUT.server.width, LAYOUT.server.depth),
      area((retry.from + retry.to) / 2, retry.z, retry.to - retry.from, 1.5),
      area(pit.x, pit.z, pit.width, pit.depth),
      ...signs.map((sign) => {
        const { width, height: depth } = (sign.geometry as THREE.PlaneGeometry).parameters;
        return area(sign.position.x + width / 2, sign.position.z, width, depth * 0.5);
      }),
    ]);
  }

  const actors = new Map<string, Actor>();
  let state: StageState = { tiles: [], up: true, delivered: 0 };
  let time = 0;
  let wave = 0;
  let flash = 0;
  let cheer = 0;
  const shut = new Spring(0);
  const desksBusy = desks.map(() => new Spring(0));
  const bayLit = new Spring(0);
  const binLit = new Spring(0);
  const lean = { x: new Spring(0), y: new Spring(0) };

  function ripple(x: number, z: number, tone: THREE.Color) {
    if (still) return;
    field.material.uniforms.waves!.value[wave].set(x, z, time);
    field.material.uniforms.tones!.value[wave].copy(tone);
    wave = (wave + 1) % RIPPLES;
  }

  function paintDisplay() {
    const { lit, columns, rows } = litFor(state.delivered);
    const tone = state.up ? TONE.green : TONE.red;
    const color = new THREE.Color();
    for (let i = 0; i < columns * rows; i++) {
      const column = i % columns;
      const row = Math.floor(i / columns);
      if (lit.has(i)) color.copy(tone);
      else {
        // A delivery runs across the display as a wave.
        const crest = Math.exp(-(((1 - cheer) * (columns + 10) - column - 4) ** 2) / 5) * (cheer > 0 ? 1 : 0);
        const flicker = 0.5 + 0.5 * Math.sin(time * 1.7 + column * 1.3 + row * 2.1);
        color.copy(TONE.off).lerp(tone, crest * 0.5 + flicker * 0.05);
      }
      post.dots.setColorAt(i, color);
    }
    post.dots.instanceColor!.needsUpdate = true;
  }

  function enter(tile: Tile) {
    const model = envelope();
    scene.add(model.group, model.ring);
    const actor: Actor = {
      model,
      x: new Spring(-13),
      y: new Spring(LAYOUT.belt.top),
      z: new Spring(0),
      turn: new Spring(0),
      tilt: new Spring(0),
      scale: new Spring(1),
      place: tile.place,
      side: 0,
      refused: false,
      lungeUntil: 0,
      attempt: 1,
      wait: 0,
      waitFrom: 0,
      seed: Math.random(),
    };
    actors.set(tile.key, actor);
    return actor;
  }

  function exit(key: string, actor: Actor) {
    scene.remove(actor.model.group, actor.model.ring);
    actor.model.timer.dispose();
    actor.model.paper.dispose();
    actor.model.seal.dispose();
    actors.delete(key);
  }

  /** Turns the state into targets. The springs do the rest, from wherever they are. */
  function direct() {
    const { belt, worker: desk, server: rack, retry, tray: pit } = LAYOUT;
    const lanes = new Map<Place, Tile[]>();
    for (const tile of state.tiles) lanes.set(tile.place, [...(lanes.get(tile.place) ?? []), tile]);

    for (const tile of state.tiles) {
      const actor = actors.get(tile.key) ?? enter(tile);
      const lane = lanes.get(tile.place)!;
      const i = lane.indexOf(tile);

      if (tile.refused && !actor.refused) actor.lungeUntil = time + 0.24;
      if (tile.place !== actor.place) {
        if (tile.place === 'backoff') actor.waitFrom = time;
        if (tile.place.startsWith('slot')) ripple(desk.x, desk.z[Number(tile.place.at(-1))]!, TONE.accent);
        if (tile.place === 'failed') ripple(pit.x, pit.z, TONE.red);
      }
      if (tile.place === 'backoff' && tile.attempt !== actor.attempt) actor.waitFrom = time;
      actor.place = tile.place;
      actor.refused = tile.refused;
      actor.attempt = tile.attempt;
      actor.wait = tile.wait;
      actor.turn.target = 0;
      actor.scale.target = 1;

      if (tile.place === 'waiting') {
        const pitch = Math.min(1.2, (compact ? 5 : 6.6) / Math.max(1, lane.length - 1));
        actor.x.target = tile.life === 'enter' ? -13 : belt.to - 0.62 - i * pitch;
        // A full belt closes up like a hand of cards.
        actor.y.target = belt.top + (pitch < PAPER.width ? (lane.length - i) * 0.012 : 0);
        actor.z.target = belt.z;
      } else if (tile.place === 'slot-0' || tile.place === 'slot-1') {
        actor.side = tile.place === 'slot-0' ? 0 : 1;
        const lunging = time < actor.lungeUntil;
        actor.x.target = lunging ? rack.x - rack.width / 2 - 0.62 : desk.x;
        actor.y.target = lunging ? rack.mouth - 0.05 : desk.top + 0.1;
        actor.z.target = lunging ? (actor.side ? 0.52 : -0.52) : desk.z[actor.side]!;
        // Given to a worker while still on its way: it rides to the end of the belt first.
        if (actor.x.value < belt.to - 0.9 && Math.abs(actor.z.value - belt.z) < 0.3) {
          actor.y.target = belt.top;
          actor.z.target = belt.z;
        }
      } else if (tile.place === 'sent') {
        actor.x.target = rack.x - 0.4;
        actor.y.target = rack.mouth - 0.05;
        actor.z.target = actor.side ? 0.52 : -0.52;
      } else if (tile.place === 'backoff') {
        const room = retry.to - Math.max(retry.from, compact ? -4.6 : -20) - 1.6;
        const pitch = Math.min(1.62, room / Math.max(1, lane.length - 1));
        actor.x.target = retry.to - 0.85 - i * pitch;
        actor.y.target = retry.top + 0.16;
        actor.z.target = retry.z;
      } else {
        actor.x.target = pit.x + (actor.seed - 0.5) * 0.9;
        actor.y.target = 0.09 + i * 0.09;
        actor.z.target = pit.z + (((actor.seed * 7.3) % 1) - 0.5) * 0.35;
        actor.turn.target = (((actor.seed * 3.7) % 1) - 0.5) * 1.5;
      }
      if (tile.life === 'leave' && tile.place !== 'sent') actor.scale.target = 0.9;
    }

    const alive = new Set(state.tiles.map((tile) => tile.key));
    for (const [key, actor] of actors) if (!alive.has(key)) exit(key, actor);

    for (const [i, busy] of desksBusy.entries()) busy.target = lanes.has(`slot-${i}` as Place) ? 1 : 0;
    bayLit.target = lanes.has('backoff') ? 1 : 0;
    binLit.target = lanes.has('failed') ? 1 : 0;
    shut.target = state.up ? 0 : 1;
  }

  function simulate(dt: number) {
    for (const actor of actors.values()) {
      const { x, y, z, turn, tilt, scale } = actor;
      const quick = actor.place === 'sent' || time < actor.lungeUntil;
      const pace = quick ? 0.4 : 0.62;
      const duration = actor.place === 'waiting' ? 0.75 : pace;
      x.step(dt, duration, quick ? 0 : 0.08);
      // Height comes from the distance still to go, so a job sent elsewhere halfway needs no new path.
      const far = Math.hypot(x.target - x.value, z.target - z.value);
      const rolling = z.target === LAYOUT.belt.z && x.value < LAYOUT.belt.to;
      const ground = y.target;
      if (!rolling) y.target += Math.min(far * 0.45, 1.3) * (quick ? 0.2 : 1);
      y.step(dt, 0.34, actor.place === 'failed' ? 0.2 : 0.05);
      y.target = ground;
      z.step(dt, duration, 0.08);
      turn.step(dt, 0.7, 0.15);
      scale.step(dt, 0.3);
      // It leans into its own speed, like something with weight.
      tilt.target = THREE.MathUtils.clamp(actor.place === 'waiting' ? 0 : -x.velocity * 0.022, -0.35, 0.35);
      tilt.step(dt, 0.35, 0.2);
    }
    shut.step(dt, 0.38, 0.18);
    for (const spring of [...desksBusy, bayLit, binLit]) spring.step(dt, 0.45);
    lean.x.step(dt, 1.1);
    lean.y.step(dt, 1.1);
  }

  function settle() {
    for (const actor of actors.values()) {
      for (const spring of [actor.x, actor.y, actor.z, actor.turn, actor.scale]) spring.jump();
    }
    for (const spring of [...desksBusy, bayLit, binLit, shut]) spring.jump();
  }

  const tint = new THREE.Color();

  function pose(dt: number) {
    const ease = 1 - Math.exp(-dt * 10);
    for (const actor of actors.values()) {
      const { model, x, y, z } = actor;
      const far = Math.hypot(x.target - x.value, z.target - z.value);
      const floats = actor.place === 'backoff' || actor.place.startsWith('slot');
      const bob = floats && !still ? Math.sin(time * 2.4 + actor.seed * 6) * 0.025 : 0;
      model.group.position.set(x.value, y.value + bob, z.value);
      model.group.rotation.set(0, actor.turn.value, actor.tilt.value);
      model.group.scale.setScalar(actor.scale.value);

      tint.copy(actor.refused ? TONE.red : SEALS[actor.place]);
      model.seal.color.lerp(tint, ease);
      model.seal.emissive.copy(model.seal.color);
      model.paper.color.lerp(actor.place === 'failed' ? SPOILED : TONE.ink, ease);

      model.pips.visible = actor.attempt > 1;
      for (const [i, pip] of model.pips.children.entries()) {
        const used = i < actor.attempt && i < PIPS;
        const color = ((pip as THREE.Mesh).material as THREE.MeshBasicMaterial).color;
        if (used) color.copy(actor.place === 'failed' ? TONE.red : TONE.amber);
        else color.set('#b9b4c2');
      }

      const wait = actor.wait / 1000;
      const waiting = actor.place === 'backoff';
      const { left, level } = model.timer.uniforms;
      left!.value = wait > 0 ? Math.max(0, 1 - (time - actor.waitFrom) / wait) : 0;
      level!.value += ((waiting && far < 0.6 ? 1 : 0) - level!.value) * ease;
      model.ring.position.set(x.value, LAYOUT.retry.top + 0.012, z.value);
      model.ring.visible = level!.value > 0.01;
    }

    for (const [i, desk] of desks.entries()) {
      const busy = Math.max(0, desksBusy[i]!.value);
      const pass = still ? 0 : Math.sin(time * 3.6 + i * 1.4) * 0.6;
      desk.gantry.position.x = THREE.MathUtils.lerp(0.78, pass, busy);
      desk.edge.color.copy(TONE.off).lerp(TONE.accent, 0.12 + busy * 0.88);
      desk.tube.color.copy(desk.edge.color);
      desk.sheet.uniforms.level!.value = busy;
      desk.glow.opacity = busy * 0.5;
      desk.light.intensity = busy * 9;
    }

    const closed = shut.value;
    post.shutter.position.y = THREE.MathUtils.lerp(0.56, 0, closed);
    tint.copy(TONE.green).lerp(TONE.red, THREE.MathUtils.clamp(closed, 0, 1));
    post.rim.color.copy(tint).multiplyScalar(0.75 + flash * 0.6);
    post.glow.color.copy(tint);
    post.glow.opacity = 0.2 + flash * 0.6;
    post.light.color.copy(tint);
    post.light.intensity = 4 + flash * 16;

    bay.edge.color.copy(TONE.off).lerp(TONE.amber, 0.1 + bayLit.value * 0.9);
    bay.glow.opacity = bayLit.value * 0.2;
    bin.edge.color.copy(TONE.off).lerp(TONE.red, 0.1 + binLit.value * 0.9);
    bin.glow.opacity = binLit.value * 0.28;

    flash = Math.max(0, flash - dt * 2.2);
    cheer = Math.max(0, cheer - dt * 1.5);
    paintDisplay();
    field.material.uniforms.time!.value = time;
  }

  // ── Camera ──
  const centre = new THREE.Vector3();
  let distance = 40;
  let azimuth = 0;
  let elevation = 0;
  const probe = new THREE.Vector3();
  const sideways = new THREE.Vector3();
  const upward = new THREE.Vector3();

  function aim(dx = 0, dy = 0) {
    const a = azimuth + dx;
    const e = elevation + dy;
    camera.position
      .set(-Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
      .multiplyScalar(distance)
      .add(centre);
    camera.lookAt(centre);
    camera.updateMatrixWorld();
  }

  /** Finds the distance and the centre at which everything that matters just fits. */
  function frame() {
    const { server: rack, tray: pit, retry, belt } = LAYOUT;
    const left = compact ? -4.4 : -7;
    const corners = [
      [left, belt.top, -0.6],
      [left, 0, retry.z + 1.4],
      [rack.x + rack.width / 2, rack.height, -rack.depth / 2],
      [rack.x - rack.width / 2, rack.height, -rack.depth / 2],
      [pit.x + pit.width / 2, 0, pit.z + 1.7],
      [rack.x + rack.width / 2, 0, rack.depth / 2],
    ] as const;
    const margin = compact ? { x: 0.95, top: 0.8, bottom: -0.94 } : { x: 0.96, top: 0.8, bottom: -0.94 };
    for (let round = 0; round < 24; round++) {
      aim();
      camera.updateProjectionMatrix();
      const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
      for (const [x, y, z] of corners) {
        probe.set(x, y, z).project(camera);
        box.left = Math.min(box.left, probe.x);
        box.right = Math.max(box.right, probe.x);
        box.bottom = Math.min(box.bottom, probe.y);
        box.top = Math.max(box.top, probe.y);
      }
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * distance;
      sideways.setFromMatrixColumn(camera.matrixWorld, 0);
      upward.setFromMatrixColumn(camera.matrixWorld, 1);
      centre.addScaledVector(sideways, ((box.left + box.right) / 2) * half * camera.aspect);
      centre.addScaledVector(upward, ((box.top + box.bottom) / 2 - (margin.top + margin.bottom) / 2) * half);
      distance *= Math.max((box.right - box.left) / (2 * margin.x), (box.top - box.bottom) / (margin.top - margin.bottom));
    }
    aim();
    // Above the highest corner of the server, in line with its left edge.
    let top = -1;
    let edge = 1;
    for (const [dx, dz] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
    ] as const) {
      probe.set(rack.x + dx * rack.width, rack.height, rack.z + dz * rack.depth).project(camera);
      top = Math.max(top, probe.y);
      edge = Math.min(edge, probe.x);
    }
    onAnchor(((edge + 1) / 2) * canvas.clientWidth, ((1 - top) / 2) * canvas.clientHeight);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas.parentElement!;
    if (width === 0 || height === 0) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height);
    const small = width < 560;
    if (small !== compact) {
      compact = small;
      azimuth = small ? 0.95 : 0.52;
      elevation = small ? 0.72 : 0.64;
      // The room is turned with the viewer, or its lamps would sit as a grey sheen on every flat top.
      scene.environmentRotation.y = 0.82 - azimuth;
      back.position.set(Math.sin(azimuth + 0.7) * 11, 4, -Math.cos(azimuth + 0.7) * 11);
      paintSigns();
      direct();
    }
    camera.aspect = width / height;
    frame();
    field.material.uniforms.size!.value = (renderer.getPixelRatio() * height * 1.5) / distance / 7;
    if (!running) draw(0);
  }

  // ── Loop ──
  let running = false;
  let request = 0;
  let last = 0;
  let rest = 0;

  function draw(dt: number) {
    time += dt;
    // Lunges end on their own, not with an event.
    direct();
    if (still) settle();
    else {
      rest = Math.min(rest + dt, 0.1);
      for (; rest >= STEP; rest -= STEP) simulate(STEP);
    }
    pose(dt);
    aim(lean.x.value, lean.y.value);
    renderer.render(scene, camera);
  }

  function loop(now: number) {
    if (!running) return;
    request = requestAnimationFrame(loop);
    draw(Math.min((now - last) / 1000, 0.1));
    last = now;
  }

  return {
    update(next: StageState) {
      if (next.delivered > state.delivered) {
        flash = 1;
        cheer = 1;
        ripple(LAYOUT.server.x - 1.6, 0, TONE.green);
      }
      if (next.up !== state.up) {
        flash = 1;
        ripple(LAYOUT.server.x - 1.6, 0, next.up ? TONE.green : TONE.red);
      }
      if (next.tiles.some((tile) => tile.refused && !actors.get(tile.key)?.refused)) {
        flash = 1;
        ripple(LAYOUT.server.x - 1.6, 0, TONE.red);
      }
      state = next;
      direct();
    },
    /** The scene turns a little towards the pointer. Both go from -1 to 1. */
    look(x: number, y: number) {
      if (still) return;
      lean.x.target = -x * 0.05;
      lean.y.target = y * 0.03;
    },
    resize,
    play() {
      if (running) return;
      running = true;
      last = performance.now();
      request = requestAnimationFrame(loop);
    },
    pause() {
      running = false;
      cancelAnimationFrame(request);
    },
    dispose() {
      running = false;
      cancelAnimationFrame(request);
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        for (const material of [mesh.material].flat()) material?.dispose();
      });
      environment.dispose();
      renderer.dispose();
    },
  };
}
