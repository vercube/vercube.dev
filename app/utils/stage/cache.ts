import * as THREE from 'three';
import type { StageOptions } from './world';
import type { CacheFlight, CacheState } from '~/composables/useCacheScene';
import type { UserName } from '~~/demos/cache/events';
import { block, countdown, counter, hazeTexture, lamp, mark, pool, shell, Spring, TONE } from './kit';
import { createWorld } from './world';

const NAMES: UserName[] = ['Ada', 'Linus', 'Grace'];
const PLANS = {
  wide: { app: { x: -4.5, z: -1.9 }, base: { x: 5, z: -2.1 }, shelf: [-5.3, -2.9, -0.5], z: 2.3, sway: 1.5 },
  compact: { app: { x: -2.3, z: -1.6 }, base: { x: 2.5, z: -4.6 }, shelf: [-2.5, 0, 2.5], z: 2.6, sway: 0.9 },
};
const APP = { width: 2.5, height: 2.3, depth: 1.9 };
const BASE = { width: 2.5, height: 1.35, depth: 1.9, disk: 0.95 };
const PLATE = { radius: 0.98, height: 0.14 };
const ENTRY = { width: 0.72, height: 0.94, depth: 0.09 };
/** Seconds a call takes to the cache, and a query along the road. Both are slower than they are, to be seen. */
const LOOK = 0.26;
const ROAD = 0.55;
const TRAIL = 14;

const PALE = new THREE.Color('#d9d4e3');
const DIM = new THREE.Color('#3d3a47');

/** A place in the cache: a plate, the time its entry has left, and the entry. */
function place() {
  const group = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(PLATE.radius, PLATE.radius + 0.05, PLATE.height, 72), shell());
  plate.position.y = PLATE.height / 2;
  plate.castShadow = plate.receiveShadow = true;
  group.add(plate);
  const { ring, timer } = countdown(PLATE.radius * 2.05);
  timer.uniforms.color = { value: TONE.accent.clone() };
  ring.position.y = PLATE.height + 0.006;
  group.add(ring);

  // What is kept: a record, standing on its plate.
  const entry = new THREE.Group();
  const slab = block(ENTRY.width, ENTRY.height, ENTRY.depth, 0.03, shell());
  entry.add(slab);
  const light = lamp(TONE.accent);
  for (const [i, width] of [0.5, 0.5, 0.32, 0.42].entries()) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.07), light);
    line.position.set((width - 0.5) / 2, 0.27 - i * 0.18, ENTRY.depth / 2 + 0.004);
    entry.add(line);
  }
  entry.rotation.x = -0.14;
  group.add(entry);
  const glow = pool(3, 2.7, TONE.accent);
  glow.position.z = 0.3;
  group.add(glow);

  return {
    group,
    entry,
    light,
    timer,
    glow: glow.material,
    /** How much of the entry is there: grows when it is stored, goes when it is dropped. */
    held: new Spring(0),
    hop: new Spring(0),
    lit: new Spring(0),
    /** When the entry is too old, in seconds of the stage. */
    until: -1,
    span: 6,
    flash: 0,
    tone: TONE.accent,
  };
}

/** The database: disks on a base that counts what it is asked. */
function store() {
  const group = new THREE.Group();
  const body = block(BASE.width, BASE.height, BASE.depth, 0.12, shell());
  body.position.y = BASE.height / 2;
  group.add(body);
  const display = counter();
  display.dots.scale.setScalar(0.86);
  display.dots.position.set(0, BASE.height / 2 + 0.06, BASE.depth / 2);
  group.add(display.dots);
  const rings: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(BASE.disk, BASE.disk, 0.4, 72), shell());
    disk.castShadow = true;
    disk.position.y = BASE.height + 0.24 + i * 0.5;
    const light = lamp(TONE.off);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(BASE.disk - 0.05, BASE.disk - 0.05, 0.1, 72), light);
    ring.position.y = BASE.height + i * 0.5;
    rings.push(light);
    group.add(disk, ring);
  }
  const glow = pool(5.2, 4.2, TONE.amber);
  glow.position.z = 0.7;
  group.add(glow);
  return { group, display, rings, glow: glow.material, busy: 0, work: new Spring(0), cheer: 0 };
}

interface Pulse {
  curve: THREE.Curve<THREE.Vector3>;
  start: number;
  takes: number;
  back: boolean;
  tone: THREE.Color;
  sprites: THREE.Sprite[];
  ended: boolean;
  done?: () => void;
}

export function createCacheStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

  let plan = PLANS.wide;
  const app = new THREE.Group();
  const body = block(APP.width, APP.height, APP.depth, 0.14, shell());
  body.position.y = APP.height / 2;
  const badge = mark(1.1);
  badge.position.y = APP.height + 0.015;
  const display = counter();
  display.dots.position.set(0, APP.height - 0.95, APP.depth / 2);
  const appEdge = lamp(TONE.accent);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(APP.width - 0.5, 0.035, 0.02), appEdge);
  strip.position.set(0, 0.32, APP.depth / 2 + 0.006);
  const appGlow = pool(5.5, 4.4, TONE.accent);
  appGlow.position.z = 0.8;
  app.add(body, badge, display.dots, strip, appGlow);

  const base = store();
  const places = NAMES.map(() => place());
  scene.add(app, base.group, ...places.map(({ group }) => group));

  // The ways a call can go: a short one to each place in the cache, and the long road to the database.
  let road: THREE.Curve<THREE.Vector3> = new THREE.LineCurve3();
  let looks: THREE.Curve<THREE.Vector3>[] = [];
  let lines: THREE.Mesh[] = [];
  const paint = lamp(new THREE.Color('#544d66'));

  function lay() {
    for (const line of lines) {
      scene.remove(line);
      line.geometry.dispose();
    }
    const from = new THREE.Vector3(plan.app.x + APP.width / 2 + 0.15, 0.06, plan.app.z);
    const to = new THREE.Vector3(plan.base.x - BASE.width / 2 - 0.15, 0.06, plan.base.z);
    const across = new THREE.Vector3(-(to.z - from.z), 0, to.x - from.x).normalize();
    // It winds, so that it is as long as it feels.
    road = new THREE.CatmullRomCurve3(
      Array.from({ length: 9 }, (_, i) =>
        from
          .clone()
          .lerp(to, i / 8)
          .addScaledVector(across, Math.sin((i / 8) * Math.PI * 2) * plan.sway),
      ),
    );
    const door = new THREE.Vector3(plan.app.x, 0.06, plan.app.z + APP.depth / 2 + 0.15);
    looks = plan.shelf.map((x) => {
      const end = new THREE.Vector3(x, 0.06, plan.z);
      return new THREE.LineCurve3(
        door,
        end.add(
          door
            .clone()
            .sub(end)
            .setLength(PLATE.radius + 0.1),
        ),
      );
    });
    lines = [road, ...looks].map(
      (curve, i) => new THREE.Mesh(new THREE.TubeGeometry(curve, i ? 2 : 96, i ? 0.024 : 0.04, 6), paint),
    );
    scene.add(...lines);
  }

  let state: CacheState | undefined;
  let pulses: Pulse[] = [];
  let seen = 0;
  let shown = 0;
  let asked = 0;
  let cheer = 0;
  /** What still has to happen, and when. */
  let later: { at: number; run: () => void }[] = [];

  const after = (seconds: number, run: () => void) => {
    if (still) run();
    else later.push({ at: world.time + seconds, run });
  };

  function send(curve: THREE.Curve<THREE.Vector3>, back: boolean, takes: number, tone: THREE.Color, done?: () => void) {
    if (still) return done?.();
    const sprites = Array.from({ length: TRAIL }, (_, i) => {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: hazeTexture(),
          color: tone,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      sprite.scale.setScalar(0.58 * (1 - i / (TRAIL + 2)));
      scene.add(sprite);
      return sprite;
    });
    pulses.push({ curve, start: world.time, takes, back, tone, sprites, ended: false, done });
  }

  function drop({ sprites }: Pulse) {
    for (const sprite of sprites) {
      scene.remove(sprite);
      sprite.material.dispose();
    }
  }

  function answer() {
    shown++;
    cheer = 1;
  }

  function take(flight: CacheFlight) {
    const index = NAMES.indexOf(flight.name);
    const one = places[index]!;
    const look = looks[index]!;
    const at = () => one.group.position;
    switch (flight.type) {
      case 'call': {
        for (let i = 0; i < flight.count; i++) after(i * 0.07, () => send(look, false, LOOK, PALE));
        break;
      }
      case 'answered': {
        if (flight.source === 'database') return after(ROAD, answer);
        after(LOOK, () => {
          one.flash = 1;
          one.tone = TONE.green;
          if (!still) one.hop.velocity = 2.2;
          ripple(at().x, at().z, TONE.green);
          send(look, true, LOOK, TONE.green, answer);
        });
        break;
      }
      case 'query': {
        after(LOOK, () => {
          one.flash = 0.6;
          one.tone = DIM;
          send(road, false, ROAD, TONE.amber, () => {
            asked++;
            base.cheer = 1;
            base.busy++;
            ripple(plan.base.x, plan.base.z, TONE.amber);
          });
        });
        break;
      }
      case 'result': {
        // From now on it is fresh, wherever the light is that brings it.
        const until = world.time + (state?.maxAge ?? 6000) / 1000;
        base.busy = Math.max(0, base.busy - 1);
        send(road, true, ROAD, PALE, () =>
          send(look, false, LOOK, TONE.accent, () => {
            one.until = until;
            one.span = (state?.maxAge ?? 6000) / 1000;
            one.held.target = 1;
            one.flash = 1;
            one.tone = TONE.accent;
            ripple(at().x, at().z, TONE.accent);
          }),
        );
        break;
      }
      case 'dropped': {
        one.until = -1;
        one.held.target = 0;
        one.flash = 1;
        one.tone = TONE.red;
        ripple(at().x, at().z, TONE.red);
      }
    }
  }

  function update(next: CacheState) {
    if (next.flights.length < (state?.flights.length ?? 0) && next.answers === 0) {
      for (const pulse of pulses) drop(pulse);
      pulses = [];
      later = [];
      shown = asked = base.busy = 0;
      for (const one of places) {
        one.until = -1;
        one.held.target = 0;
      }
    }
    state = { ...next };
    for (const flight of next.flights) {
      if (flight.id <= seen) continue;
      seen = flight.id;
      take(flight);
    }
  }

  function direct() {
    const { time } = world;
    for (const item of later.filter(({ at }) => at <= time)) item.run();
    later = later.filter(({ at }) => at > time);
    for (const pulse of pulses) {
      if (pulse.ended || time < pulse.start + pulse.takes) continue;
      pulse.ended = true;
      pulse.done?.();
    }
    for (const pulse of pulses) if (time > pulse.start + pulse.takes + 0.35) drop(pulse);
    pulses = pulses.filter((pulse) => time <= pulse.start + pulse.takes + 0.35);
    for (const [i, one] of places.entries()) one.lit.target = NAMES[i] === state?.sender ? 1 : 0;
    base.work.target = base.busy > 0 ? 1 : 0;
  }

  function simulate(dt: number) {
    base.work.step(dt, 0.3);
    for (const one of places) {
      one.held.step(dt, 0.45, 0.25);
      one.hop.step(dt, 0.4, 0.3);
      one.lit.step(dt, 0.4);
    }
  }

  function settle() {
    base.work.jump();
    for (const one of places) {
      one.held.jump();
      one.hop.jump();
      one.lit.jump();
    }
  }

  const point = new THREE.Vector3();

  function pose(dt: number) {
    const { time } = world;
    for (const { curve, start, takes, back, sprites } of pulses) {
      for (const [i, sprite] of sprites.entries()) {
        const t = (time - start) / takes - i * 0.03;
        // Rounding can carry it a hair past the end, where the curve has no point.
        const eased = THREE.MathUtils.clamp(THREE.MathUtils.smootherstep(t, 0, 1), 0, 1);
        curve.getPoint(back ? 1 - eased : eased, point);
        sprite.position.copy(point);
        sprite.position.y += 0.16;
        sprite.material.opacity = t > 0 && t < 1 ? 0.85 * (1 - i / TRAIL) ** 1.4 : 0;
      }
    }

    for (const one of places) {
      const held = THREE.MathUtils.clamp(one.held.value, 0, 1.2);
      const left = one.until < 0 ? 0 : THREE.MathUtils.clamp((one.until - time) / one.span, 0, 1);
      // An entry that is too old is still there. It is no longer served.
      const freshness = still ? 1 : left > 0 ? 1 : 0;
      const lit = THREE.MathUtils.clamp(one.lit.value, 0, 1);
      one.flash = Math.max(0, one.flash - dt * 1.5);
      one.entry.visible = held > 0.01;
      one.entry.scale.setScalar(Math.max(0.001, held));
      one.entry.position.y = PLATE.height + (ENTRY.height / 2) * held + 0.04 + Math.max(0, one.hop.value) * 0.5;
      one.light.color.copy(DIM).lerp(TONE.accent, freshness).lerp(one.tone, one.flash);
      one.timer.uniforms.left!.value = still && one.until >= 0 ? 1 : left;
      one.timer.uniforms.level!.value = 0.25 + 0.6 * (left > 0 || (still && one.until >= 0) ? 1 : 0) + lit * 0.15;
      one.glow.color.copy(one.tone);
      one.glow.opacity = one.flash * 0.45 + lit * 0.08;
    }

    const work = THREE.MathUtils.clamp(base.work.value, 0, 1);
    for (const [i, ring] of base.rings.entries()) {
      const chase = still ? 0.6 : 0.5 + 0.5 * Math.sin(time * 9 - i * 1.6);
      ring.color.copy(TONE.off).lerp(TONE.amber, 0.14 + work * (0.25 + 0.75 * chase));
    }
    base.cheer = Math.max(0, base.cheer - dt * 1.6);
    base.glow.opacity = work * 0.3 + base.cheer * 0.25;
    base.display.paint(still ? (state?.queries ?? 0) : asked, TONE.amber, base.cheer, still ? 0 : time);

    cheer = Math.max(0, cheer - dt * 1.7);
    appEdge.color.copy(TONE.off).lerp(TONE.accent, 0.35 + cheer * 0.65);
    appGlow.material.opacity = 0.1 + cheer * 0.3;
    display.paint(still ? (state?.answers ?? 0) : shown, TONE.accent, cheer, still ? 0 : time);
  }

  const stage = world.run({
    wide: { azimuth: -0.2, elevation: 0.5 },
    compact: { azimuth: -0.14, elevation: 0.62 },
    arrange(compact) {
      plan = PLANS[compact ? 'compact' : 'wide'];
      app.position.set(plan.app.x, 0, plan.app.z);
      base.group.position.set(plan.base.x, 0, plan.base.z);
      for (const [i, one] of places.entries()) one.group.position.set(plan.shelf[i]!, 0, plan.z);
      lay();
    },
    corners: () => [
      [plan.shelf[0]! - PLATE.radius, 0, plan.z + PLATE.radius + 0.9],
      [plan.shelf[2]! + PLATE.radius, 0, plan.z + PLATE.radius + 0.9],
      [plan.app.x - APP.width / 2, APP.height + 0.2, plan.app.z - APP.depth / 2],
      [plan.app.x - APP.width / 2, 0, plan.app.z],
      [plan.base.x + BASE.width / 2, 0, plan.base.z + BASE.depth / 2],
      [plan.base.x + BASE.width / 2, BASE.height + 1.7, plan.base.z - BASE.depth / 2],
    ],
    signs: (compact) => [
      ['Database', plan.base.x - BASE.width / 2, plan.base.z + BASE.depth / 2 + 0.6],
      compact
        ? ['Cache', plan.shelf[0]! - PLATE.radius, plan.z + PLATE.radius + 0.6]
        : ['Cache', plan.shelf[2]! + PLATE.radius + 0.25, plan.z + 0.3],
    ],
    get footprints() {
      return [
        { ...plan.app, width: APP.width, depth: APP.depth },
        { ...plan.base, width: BASE.width, depth: BASE.depth },
        ...plan.shelf.map((x) => ({ x, z: plan.z, width: PLATE.radius * 1.7, depth: PLATE.radius * 1.7 })),
      ];
    },
    get anchors() {
      return [
        ...plan.shelf.map((x) => ({ x, z: plan.z, width: ENTRY.width, depth: 0.2, height: PLATE.height + ENTRY.height + 0.1 })),
        { ...plan.app, ...APP, height: APP.height + 0.15 },
        { ...plan.base, ...BASE, height: BASE.height + 1.5 },
      ];
    },
    direct,
    simulate,
    settle,
    pose,
  });

  return { ...stage, update };
}
