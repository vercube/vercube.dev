import * as THREE from 'three';
import { LIMIT, type LimitState } from '~/composables/useLimitScene';
import type { StageOptions } from './world';
import type { LimitLane } from '~~/demos/ratelimit/events';
import { block, countdown, counter, lamp, pool, shell, Spring, steel, TONE } from './kit';
import { createWorld } from './world';

const LANES: LimitLane[] = ['fixed', 'sliding'];
/** Where a request starts, where it is checked, and where it ends up. */
const PLANS = {
  wide: { start: -7, gate: -1.2, tower: 4.6, lanes: [-2.1, 2.1] },
  compact: { start: -3.9, gate: -0.6, tower: 3, lanes: [-2.7, 2.7] },
};
const TOWER = { width: 2.5, height: 2.2, depth: 1.9 };
const GATE = { width: 1.9, height: 1.75, post: 0.2 };
const RAIL = { depth: 1.15, height: 0.1 };
const PARCEL = 0.52;
/** How long a request takes to the gate, and from there to the app. Slower than it is, so that it is seen. */
const ARRIVE = 0.5;
const ENTER = 0.45;
const FALL = 0.95;

const PALE = new THREE.Color('#d9d4e3');

function gate() {
  const group = new THREE.Group();
  const { width, height, post } = GATE;
  for (const side of [-1, 1]) {
    const leg = block(post, height, post, 0.05, shell());
    leg.position.set(0, height / 2, (side * (width - post)) / 2);
    group.add(leg);
  }
  const beam = block(0.42, 0.42, width + 0.1, 0.07, shell());
  beam.position.y = height + 0.1;
  group.add(beam);

  // One lamp for every request that still fits.
  const lamps = Array.from({ length: LIMIT }, (_, i) => {
    const light = lamp(TONE.accent);
    for (const turn of [0, 1]) {
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.22), light);
      // on top, and on the side the requests come from
      bulb.position.set(turn ? -0.215 : 0, height + (turn ? 0.1 : 0.315), (i - (LIMIT - 1) / 2) * 0.35);
      if (turn) bulb.rotation.z = Math.PI / 2;
      group.add(bulb);
    }
    return light;
  });

  const curtain = new THREE.MeshBasicMaterial({
    color: TONE.accent,
    transparent: true,
    opacity: 0.1,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(width - post * 2, height - RAIL.height), curtain);
  sheet.rotation.y = Math.PI / 2;
  sheet.position.y = (height + RAIL.height) / 2;
  group.add(sheet);

  const { ring, timer } = countdown(3.9);
  ring.position.y = 0.014;
  group.add(ring);
  const glow = pool(3.6, 3.2, TONE.accent);
  group.add(glow);
  return { group, lamps, curtain, timer, glow: glow.material, flash: 0, tone: TONE.accent };
}

function tower() {
  const group = new THREE.Group();
  const { width, height, depth } = TOWER;
  const body = block(width, height, depth, 0.13, shell());
  body.position.y = height / 2;
  group.add(body);
  const display = counter();
  display.dots.position.set(0, height - 0.95, depth / 2);
  group.add(display.dots);
  const edge = lamp(TONE.accent);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.5, 0.035, 0.02), edge);
  strip.position.set(0, 0.3, depth / 2 + 0.006);
  group.add(strip);
  // The way in, on the side of the gate.
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.8, 0.86), lamp(new THREE.Color('#050507')));
  mouth.position.set(-width / 2 - 0.004, RAIL.height + 0.42, 0);
  group.add(mouth);
  const glow = pool(5, 4, TONE.accent);
  glow.position.z = 0.7;
  group.add(glow);
  return { group, display, edge, glow: glow.material, cheer: 0 };
}

function rail() {
  const group = new THREE.Group();
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1, RAIL.height, RAIL.depth), shell());
  bed.position.set(0.5, RAIL.height / 2, 0);
  bed.receiveShadow = true;
  group.add(bed);
  for (const side of [-1, 1]) {
    const guide = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.04), steel());
    guide.position.set(0.5, RAIL.height + 0.025, (side * (RAIL.depth - 0.08)) / 2);
    group.add(guide);
  }
  return group;
}

interface Parcel {
  lane: number;
  allowed: boolean;
  start: number;
  group: THREE.Group;
  light: THREE.MeshBasicMaterial;
  stage: 'coming' | 'checked' | 'done';
}

export function createLimitStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

  const lanes = LANES.map((name) => ({
    name,
    gate: gate(),
    tower: tower(),
    rail: rail(),
    used: new Spring(0),
    heat: new Spring(0),
    shown: 0,
  }));
  for (const lane of lanes) scene.add(lane.rail, lane.gate.group, lane.tower.group);

  let plan = PLANS.wide;
  let state: LimitState | undefined;
  let parcels: Parcel[] = [];
  let seen = 0;
  let current = 0;
  let ends = 0;
  /** Counts reach a display together with the request, not before it. */
  let counts: { at: number; passed: LimitState['passed'] }[] = [];

  function launch(lane: number, allowed: boolean) {
    const group = new THREE.Group();
    const body = block(PARCEL, PARCEL, PARCEL, 0.08, shell());
    const light = lamp(PALE);
    const face = new THREE.Mesh(new THREE.BoxGeometry(PARCEL * 0.66, 0.02, PARCEL * 0.66), light);
    face.position.y = PARCEL / 2;
    const front = new THREE.Mesh(new THREE.BoxGeometry(PARCEL * 0.66, PARCEL * 0.5, 0.02), light);
    front.position.z = PARCEL / 2;
    group.add(body, face, front);
    scene.add(group);
    parcels.push({ lane, allowed, start: world.time, group, light, stage: 'coming' });
  }

  function drop(parcel: Parcel) {
    scene.remove(parcel.group);
    parcel.group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const material of [mesh.material].flat()) material?.dispose();
    });
  }

  function update(next: LimitState) {
    const { time } = world;
    if (next.requests.length < (state?.requests.length ?? 0)) {
      for (const parcel of parcels) drop(parcel);
      parcels = [];
      counts = [];
      for (const lane of lanes) lane.shown = 0;
    }
    if (next.window.id !== current) {
      // Only a reset is worth a wave, not the window the recording begins in.
      if (next.window.left === next.window.length) {
        for (const i of lanes.keys()) {
          ripple(plan.gate, plan.lanes[i]!, TONE.amber);
        }
      }
      current = next.window.id;
      ends = time + next.window.left / 1000;
    }
    const last = counts.at(-1)?.passed ?? state?.passed;
    if (LANES.some((lane) => next.passed[lane] !== last?.[lane])) {
      counts.push({ at: time + (still ? 0 : ARRIVE + ENTER), passed: { ...next.passed } });
    }
    for (const { id, allowed } of next.requests) {
      if (id <= seen) continue;
      seen = id;
      if (!still) for (const [i, lane] of LANES.entries()) launch(i, allowed[lane]);
    }
    state = { ...next };
  }

  function direct() {
    const { time } = world;
    for (const parcel of parcels) {
      const { gate: check, tower: app } = lanes[parcel.lane]!;
      const age = time - parcel.start;
      if (parcel.stage === 'coming' && age >= ARRIVE) {
        parcel.stage = 'checked';
        parcel.light.color.copy(parcel.allowed ? TONE.accent : TONE.red);
        check.tone = parcel.allowed ? TONE.accent : TONE.red;
        check.flash = 1;
        if (!parcel.allowed) ripple(plan.gate - 0.6, plan.lanes[parcel.lane]!, TONE.red);
      }
      if (parcel.stage === 'checked' && age >= ARRIVE + (parcel.allowed ? ENTER : FALL)) {
        parcel.stage = 'done';
        if (parcel.allowed) {
          app.cheer = 1;
          ripple(plan.tower, plan.lanes[parcel.lane]!, TONE.accent);
        }
        drop(parcel);
      }
    }
    parcels = parcels.filter((parcel) => parcel.stage !== 'done');
    while (counts[0] && counts[0].at <= time) {
      const { passed } = counts.shift()!;
      for (const lane of lanes) lane.shown = passed[lane.name];
    }
    for (const lane of lanes) {
      lane.used.target = state?.used[lane.name] ?? 0;
      lane.heat.target = lane.shown > LIMIT ? 1 : 0;
    }
  }

  function simulate(dt: number) {
    for (const lane of lanes) {
      lane.used.step(dt, 0.35);
      lane.heat.step(dt, 0.5);
    }
  }

  function settle() {
    for (const lane of lanes) {
      lane.used.jump();
      lane.heat.jump();
    }
  }

  const tint = new THREE.Color();
  const floor = RAIL.height + PARCEL / 2;

  function pose(dt: number) {
    const { time } = world;
    for (const { lane, allowed, start, group } of parcels) {
      const age = time - start;
      const z = plan.lanes[lane]!;
      const before = plan.gate - 0.5;
      if (age < ARRIVE) {
        const t = 1 - (1 - age / ARRIVE) ** 2;
        group.position.set(THREE.MathUtils.lerp(plan.start + 0.4, before, t), floor, z);
        group.scale.setScalar(Math.min(1, age / 0.14));
      } else if (allowed) {
        const t = Math.min(1, (age - ARRIVE) / ENTER);
        group.position.set(THREE.MathUtils.lerp(before, plan.tower - TOWER.width / 2 + 0.4, t * t * (1.6 - 0.6 * t)), floor, z);
      } else {
        // Thrown back, off the rail and out of the light.
        const t = Math.min(1, (age - ARRIVE) / FALL);
        group.position.set(before - 2.1 * t, floor + Math.sin(t * Math.PI) * 1.05 - t * t * 0.15, z + 1.15 * t);
        group.rotation.set(t * 1.6, 0, t * 4.4);
        group.scale.setScalar(1 - THREE.MathUtils.smoothstep(t, 0.72, 1));
      }
    }

    const left = state ? THREE.MathUtils.clamp((ends - time) / (state.window.length / 1000), 0, 1) : 0;
    for (const { gate: check, tower: app, used, heat, shown } of lanes) {
      const free = LIMIT - used.value;
      for (const [i, light] of check.lamps.entries()) {
        light.color.copy(TONE.off).lerp(TONE.accent, THREE.MathUtils.clamp(free - i, 0, 1));
      }
      check.flash = Math.max(0, check.flash - dt * 2.4);
      check.curtain.color.copy(free < 1 ? TONE.red : TONE.accent).lerp(check.tone, check.flash);
      check.curtain.opacity = 0.07 + check.flash * 0.4;
      check.glow.color.copy(check.tone);
      check.glow.opacity = check.flash * 0.4;
      check.timer.uniforms.left!.value = still ? 1 : left;
      check.timer.uniforms.level!.value = state?.window.id ? 0.75 : 0;

      tint.copy(TONE.accent).lerp(TONE.red, THREE.MathUtils.clamp(heat.value, 0, 1));
      app.cheer = Math.max(0, app.cheer - dt * 1.7);
      app.edge.color.copy(TONE.off).lerp(tint, 0.3 + app.cheer * 0.7);
      app.glow.color.copy(tint);
      app.glow.opacity = 0.08 + app.cheer * 0.3 + heat.value * 0.15;
      app.display.paint(shown, tint, app.cheer, still ? 0 : time);
    }
  }

  const depth = GATE.width / 2 + 0.2;
  const stage = world.run({
    wide: { azimuth: 0.36, elevation: 0.52 },
    compact: { azimuth: 0.3, elevation: 0.62 },
    arrange(compact) {
      plan = PLANS[compact ? 'compact' : 'wide'];
      for (const [i, lane] of lanes.entries()) {
        const z = plan.lanes[i]!;
        lane.gate.group.position.set(plan.gate, 0, z);
        lane.tower.group.position.set(plan.tower, 0, z);
        lane.rail.position.set(plan.start, 0, z);
        lane.rail.scale.x = plan.tower - TOWER.width / 2 - plan.start;
      }
    },
    corners: () => [
      [plan.start, 0, plan.lanes[0]!],
      [plan.start, 0, plan.lanes[1]! + 1.3],
      [plan.tower + TOWER.width / 2, TOWER.height, plan.lanes[0]! - TOWER.depth / 2],
      [plan.tower + TOWER.width / 2, 0, plan.lanes[1]! + TOWER.depth / 2 + 0.4],
      [plan.gate, 0, plan.lanes[1]! + 2],
    ],
    signs: () => LANES.map((name, i) => [name, plan.start + 0.1, plan.lanes[i]! + 1.05]),
    get footprints() {
      return plan.lanes.flatMap((z) => [
        { x: plan.gate, z, width: 1.4, depth: depth * 2 },
        { x: plan.tower, z, width: TOWER.width, depth: TOWER.depth },
        { x: (plan.start + plan.tower) / 2, z, width: plan.tower - plan.start, depth: RAIL.depth },
      ]);
    },
    get anchors() {
      // One label is enough for both towers, and over the front one it would cover the display behind.
      return [{ x: plan.tower, z: plan.lanes[0]!, ...TOWER }];
    },
    direct,
    simulate,
    settle,
    pose,
  });

  return { ...stage, update };
}
