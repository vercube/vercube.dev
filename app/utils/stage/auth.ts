import * as THREE from 'three';
import type { StageOptions } from './world';
import type { AuthState, Visit } from '~/composables/useAuthScene';
import type { DoorPath, VisitorName } from '~~/demos/auth/events';
import { block, counter, hazeTexture, lamp, pool, shell, Spring, steel, TONE } from './kit';
import { createWorld } from './world';

const PATHS: DoorPath[] = ['/news', '/profile', '/admin'];
const NAMES: VisitorName[] = ['Guest', 'Ada', 'Grace'];
const PLANS = {
  wide: { doors: [-4.2, 0, 4.2], door: -1.7, stands: [-3.2, 0, 3.2], stand: 4.5 },
  compact: { doors: [-2.75, 0, 2.75], door: -2, stands: [-2.4, 0, 2.4], stand: 4.9 },
};
const DOOR = { width: 2.3, height: 3.3, depth: 0.8, opening: 1.6, clear: 2.05 };
const CARD = { width: 0.92, height: 1.24, depth: 0.06 };
const STAND = { width: 1.25, depth: 0.9, height: 0.42 };
const SLATS = 8;
/** Seconds: to the door, under the scanner, through it, and back. */
const GO = 0.6;
const SCAN = 0.6;
const PASS = 0.75;
const BACK = 0.65;

const PALE = new THREE.Color('#d9d4e3');
const DIM = new THREE.Color('#4b4755');

function door(guarded: boolean) {
  const { width, height, depth, opening, clear } = DOOR;
  const group = new THREE.Group();
  const post = (width - opening) / 2;
  for (const side of [-1, 1]) {
    const leg = block(post, clear, depth, 0.05, shell());
    leg.position.set((side * (width - post)) / 2, clear / 2, 0);
    group.add(leg);
  }
  const head = block(width + 0.12, height - clear, depth + 0.12, 0.1, shell());
  head.position.y = (height + clear) / 2;
  group.add(head);

  const display = counter();
  display.dots.scale.setScalar(0.86);
  display.dots.position.set(0, (height + clear) / 2, depth / 2 + 0.06);
  group.add(display.dots);

  // The lit room behind, seen once the shutter is up.
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(opening, clear), lamp(new THREE.Color('#07070a')));
  wall.position.set(0, clear / 2, -depth / 2 + 0.02);
  const spill = pool(opening * 1.5, 1.9, TONE.green);
  spill.position.set(0, 0.016, depth / 2 - 0.1);
  const room = spill.material;
  const light = new THREE.Mesh(new THREE.PlaneGeometry(opening, clear), room);
  light.position.set(0, clear / 2, -depth / 2 + 0.03);
  group.add(wall, light, spill);

  const slats: THREE.Mesh[] = [];
  if (guarded) {
    const metal = new THREE.MeshStandardMaterial({ color: '#3a3843', roughness: 0.42, metalness: 0.6 });
    for (let i = 0; i < SLATS; i++) {
      const slat = block(opening, clear / SLATS - 0.025, 0.09, 0.02, metal);
      slats.push(slat);
      group.add(slat);
    }
  }

  const edge = lamp(TONE.off);
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.03, clear - 0.1, 0.03), edge);
    line.position.set((side * opening) / 2, clear / 2, depth / 2 + 0.005);
    group.add(line);
  }
  const sill = new THREE.Mesh(new THREE.BoxGeometry(opening, 0.03, 0.03), edge);
  sill.position.set(0, clear - 0.01, depth / 2 + 0.005);
  group.add(sill);

  const glow = pool(3.6, 3.4, TONE.accent);
  glow.position.z = 1;
  group.add(glow);

  // A bar of light that runs down the card, and the sheet it draws behind it.
  const beam = new THREE.MeshBasicMaterial({
    color: TONE.accent,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.035, 0.035), beam);
  const haze = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.7),
    new THREE.MeshBasicMaterial({
      map: hazeTexture(),
      color: TONE.accent,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  bar.position.z = haze.position.z = depth / 2 + 0.92;
  group.add(bar, haze);

  return {
    group,
    guarded,
    display,
    room,
    slats,
    edge,
    glow: glow.material,
    beam,
    bar,
    haze,
    open: new Spring(guarded ? 0 : 1),
    status: -1,
    cheer: 0,
    tone: TONE.green,
    heat: 0,
  };
}

/** An identity card: no token leaves it blank, and every role is a pip. */
function card(index: number) {
  const group = new THREE.Group();
  const { width, height, depth } = CARD;
  group.add(block(width, height, depth, 0.028, shell()));
  const front = depth / 2 + 0.004;
  const light = lamp(index === 0 ? DIM : TONE.accent);
  const put = (w: number, h: number, x: number, y: number, material: THREE.Material) => {
    const spot = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    spot.position.set(x, y, front);
    group.add(spot);
  };
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.17, 32), light);
  face.position.set(0, 0.27, front);
  group.add(face);
  const shoulders = new THREE.Mesh(new THREE.CircleGeometry(0.27, 32, 0, Math.PI), light);
  shoulders.position.set(0, -0.12, front);
  group.add(shoulders);
  const ink = lamp(index === 0 ? new THREE.Color('#2b2833') : PALE);
  put(0.6, 0.035, 0, -0.27, ink);
  for (let i = 0; i < 2; i++) put(0.24, 0.07, (i - 0.5) * 0.34, -0.43, i < index ? light : lamp(new THREE.Color('#2b2833')));
  // The edge catches the light, so that a dark card does not get lost in the dark.
  const rim = lamp(TONE.off);
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.018, height - 0.08, 0.018), rim);
    line.position.set((side * width) / 2, 0, depth / 2 - 0.01);
    group.add(line);
  }
  return { group, rim, light, home: index === 0 ? DIM : TONE.accent };
}

function stand() {
  const group = new THREE.Group();
  const base = block(STAND.width, STAND.height, STAND.depth, 0.06, shell());
  base.position.y = STAND.height / 2;
  group.add(base);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(CARD.width + 0.1, 0.02, 0.14), steel());
  slot.position.y = STAND.height + 0.005;
  group.add(slot);
  const edge = lamp(TONE.off);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(STAND.width - 0.3, 0.03, 0.02), edge);
  strip.position.set(0, 0.2, STAND.depth / 2 + 0.005);
  group.add(strip);
  const glow = pool(2.8, 2.4, TONE.accent);
  glow.position.z = 0.4;
  group.add(glow);
  return { group, edge, glow: glow.material, lit: new Spring(0) };
}

const smooth = (t: number) => t * t * (3 - 2 * t);

export function createAuthStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

  let plan = PLANS.wide;
  const doors = PATHS.map((path) => door(path !== '/news'));
  const people = NAMES.map((name, i) => ({
    name,
    card: card(i),
    stand: stand(),
    /** What this card still has to do, in order. */
    trips: [] as { visit: Visit; start: number; told: boolean }[],
  }));
  scene.add(...doors.map(({ group }) => group), ...people.flatMap((one) => [one.card.group, one.stand.group]));

  let state: AuthState | undefined;
  let seen = 0;

  const length = ({ path, status }: Visit) => GO + (path === '/news' ? 0 : SCAN) + (status === 200 ? PASS : 0.35) + BACK;

  function tell(visit: Visit) {
    const index = PATHS.indexOf(visit.path);
    const one = doors[index]!;
    one.status = visit.status;
    one.tone = visit.status === 200 ? TONE.green : TONE.red;
    one.cheer = 1;
    one.heat = 1;
    ripple(plan.doors[index]!, plan.door, one.tone);
  }

  function update(next: AuthState) {
    if (next.visits.length < (state?.visits.length ?? 0)) {
      for (const one of people) one.trips = [];
      for (const one of doors) {
        one.status = -1;
        one.heat = 0;
      }
    }
    state = { ...next };
    for (const visit of next.visits) {
      if (visit.id <= seen) continue;
      seen = visit.id;
      if (still) {
        tell(visit);
        continue;
      }
      const { trips } = people.find((one) => one.name === visit.name)!;
      const last = trips.at(-1);
      trips.push({ visit, start: Math.max(world.time, last ? last.start + length(last.visit) : 0), told: false });
    }
  }

  function direct() {
    const { time } = world;
    for (const one of doors) one.open.target = one.guarded ? 0 : 1;
    for (const one of people) {
      one.stand.lit.target = one.name === state?.sender ? 1 : 0;
      const trip = one.trips[0];
      if (!trip) continue;
      const { visit, start } = trip;
      const read = GO + (visit.path === '/news' ? 0 : SCAN);
      const age = time - start;
      if (!trip.told && age >= read) {
        trip.told = true;
        tell(visit);
      }
      if (visit.status === 200 && age >= read && age < read + PASS) doors[PATHS.indexOf(visit.path)]!.open.target = 1;
      if (age >= length(visit)) one.trips.shift();
    }
  }

  function simulate(dt: number) {
    for (const one of doors) one.open.step(dt, 0.38, 0.05);
    for (const one of people) one.stand.lit.step(dt, 0.4);
  }

  function settle() {
    for (const one of doors) one.open.jump();
    for (const one of people) one.stand.lit.jump();
  }

  const rest = new THREE.Vector3();
  const front = new THREE.Vector3();
  const tint = new THREE.Color();

  function pose(dt: number) {
    const { time } = world;
    for (const one of doors) one.beam.opacity = 0;

    for (const [i, one] of people.entries()) {
      const { group, rim, light, home } = one.card;
      rest.set(plan.stands[i]!, STAND.height + CARD.height / 2 + 0.02, plan.stand);
      const lit = THREE.MathUtils.clamp(one.stand.lit.value, 0, 1);
      group.position.copy(rest);
      group.rotation.set(-0.12, 0, 0);
      group.scale.setScalar(1);
      light.color.copy(home);
      rim.color.copy(TONE.off).lerp(PALE, 0.25).lerp(TONE.accent, lit);

      const trip = one.trips[0];
      const age = trip ? time - trip.start : -1;
      if (trip && age >= 0) {
        const { visit } = trip;
        const index = PATHS.indexOf(visit.path);
        const scan = visit.path === '/news' ? 0 : SCAN;
        const read = GO + scan;
        const passed = visit.status === 200;
        front.set(plan.doors[index]!, 1.08, plan.door + DOOR.depth / 2 + 0.75);
        if (age < GO) {
          const t = smooth(age / GO);
          group.position.lerpVectors(rest, front, t);
          group.position.y += Math.sin(t * Math.PI) * 1.1;
          group.rotation.x = -0.12 - Math.sin(t * Math.PI) * 0.3;
        } else if (age < read) {
          group.position.copy(front);
          group.position.y += Math.sin((age - GO) * 9) * 0.015;
          const at = doors[index]!;
          const t = (age - GO) / scan;
          at.bar.position.y = at.haze.position.y = THREE.MathUtils.lerp(1.8, 0.4, smooth(t));
          at.beam.opacity = Math.sin(t * Math.PI) ** 0.5;
        } else if (passed && age < read + PASS) {
          const t = (age - read) / PASS;
          const through = smooth(THREE.MathUtils.clamp((t - 0.3) / 0.7, 0, 1));
          group.position.copy(front);
          group.position.z -= through * (DOOR.depth + 0.6);
          group.scale.setScalar(1 - THREE.MathUtils.smoothstep(through, 0.7, 1) * 0.999);
          light.color.lerp(TONE.green, 1 - t * 0.5);
          rim.color.copy(TONE.green);
        } else if (passed) {
          // It has been used, and the next one is dealt.
          const t = THREE.MathUtils.clamp((age - read - PASS) / BACK, 0, 1);
          const up = 1 - (1 - t) ** 3;
          group.position.y = rest.y - (1 - up) * 0.9;
          group.scale.set(1, Math.max(0.001, up), 1);
        } else if (age < read + 0.35) {
          const t = (age - read) / 0.35;
          group.position.copy(front);
          group.position.x += Math.sin(t * Math.PI * 5) * 0.11 * (1 - t);
          light.color.copy(TONE.red);
          rim.color.copy(TONE.red);
        } else {
          const t = THREE.MathUtils.clamp((age - read - 0.35) / BACK, 0, 1);
          group.position.lerpVectors(front, rest, smooth(t));
          group.position.y += Math.sin(t * Math.PI) * 0.7;
          light.color.lerp(TONE.red, 1 - t);
          rim.color.copy(TONE.red).lerp(TONE.accent, t);
        }
      }
      one.stand.edge.color.copy(TONE.off).lerp(TONE.accent, lit);
      one.stand.glow.opacity = lit * 0.3;
    }

    for (const one of doors) {
      const { clear, depth } = DOOR;
      const open = THREE.MathUtils.clamp(one.open.value, 0, 1);
      // The slats gather under the head, the lowest one last.
      const tall = (clear / SLATS) * (1 - open * 0.93);
      for (const [i, slat] of one.slats.entries()) {
        slat.position.set(0, clear - (i + 0.5) * tall, depth / 2 - 0.2);
        slat.scale.y = Math.max(0.05, 1 - open * 0.93);
      }
      one.heat = Math.max(0, one.heat - dt * 0.7);
      one.cheer = Math.max(0, one.cheer - dt * 1.6);
      const level = still && one.status > 0 ? 0.8 : one.heat;
      tint.copy(one.guarded ? TONE.accent : TONE.green);
      one.edge.color.copy(TONE.off).lerp(tint, 0.35).lerp(one.tone, level);
      one.room.opacity = open * (one.guarded ? 0.85 : 0.3 + level * 0.5);
      one.glow.color.copy(one.tone);
      one.glow.opacity = level * 0.5;
      (one.haze.material as THREE.MeshBasicMaterial).opacity = one.beam.opacity * 0.5;
      one.display.paint(one.status, one.tone, one.cheer, still ? 0 : time);
    }
  }

  const spread = (xs: number[], z: number, size: { width: number; depth: number }) =>
    xs.map((x) => ({ x, z, width: size.width, depth: size.depth }));
  const stage = world.run({
    wide: { azimuth: 0.2, elevation: 0.42 },
    compact: { azimuth: 0.16, elevation: 0.5 },
    arrange(compact) {
      plan = PLANS[compact ? 'compact' : 'wide'];
      for (const [i, one] of doors.entries()) one.group.position.set(plan.doors[i]!, 0, plan.door);
      for (const [i, one] of people.entries()) one.stand.group.position.set(plan.stands[i]!, 0, plan.stand);
    },
    corners: () => [
      [plan.doors[0]! - DOOR.width / 2, 0, plan.door + 1.6],
      [plan.doors[0]! - DOOR.width / 2, DOOR.height, plan.door],
      [plan.doors[2]! + DOOR.width / 2, 0, plan.door + 1.6],
      [plan.doors[2]! + DOOR.width / 2, DOOR.height, plan.door - DOOR.depth / 2],
      [plan.stands[0]! - STAND.width / 2, 0, plan.stand + 1],
      [plan.stands[2]! + STAND.width / 2, 0, plan.stand + 1],
    ],
    signs: () => PATHS.map((path, i) => [path, plan.doors[i]! - 0.8, plan.door + 1.05]),
    get footprints() {
      return [...spread(plan.doors, plan.door, DOOR), ...spread(plan.stands, plan.stand, STAND)];
    },
    get anchors() {
      return spread(plan.stands, plan.stand, { width: CARD.width, depth: 0.2 }).map((one) => ({
        ...one,
        height: STAND.height + CARD.height + 0.02,
      }));
    },
    direct,
    simulate,
    settle,
    pose,
  });

  return { ...stage, update };
}
