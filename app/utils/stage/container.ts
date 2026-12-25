import * as THREE from 'three';
import { CLEAR_MS, type ContainerState, type Driver, STEP_MS } from '~/composables/useContainerScene';
import type { StageOptions } from './world';
import type { ServiceName } from '~~/demos/di/events';
import { block, counter, lamp, pool, shell, Spring, steel, TONE } from './kit';
import { createWorld } from './world';

const SERVICES: ServiceName[] = ['Users', 'Orders', 'Reports'];
const PLANS = {
  wide: { xs: [-4, 0, 4], front: 2.9, back: -1.2, wall: -4.2, width: 11.6 },
  compact: { xs: [-2.5, 0, 2.5], front: 3.1, back: -1, wall: -4, width: 7.7 },
};
const SERVICE = { width: 1.75, height: 0.95, depth: 1.25 };
const DATABASE = { radius: 0.8, height: 1.5 };
const WALL = { width: 2.7, height: 2.6, depth: 0.7 };
const FLOOR = 0.12;
const SEGMENTS = 64;

const PALE = new THREE.Color('#d9d4e3');

function service() {
  const group = new THREE.Group();
  const { width, height, depth } = SERVICE;
  const body = block(width, height, depth, 0.08, shell());
  body.position.y = height / 2;
  group.add(body);
  // The socket its dependency is plugged into.
  const socket = lamp(TONE.off);
  const hole = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 40), socket);
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = height + 0.006;
  group.add(hole);
  const core = lamp(TONE.off);
  const plug = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), core);
  plug.rotation.x = -Math.PI / 2;
  plug.position.y = height + 0.006;
  group.add(plug);
  const edge = lamp(TONE.off);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.4, 0.035, 0.02), edge);
  strip.position.set(0, 0.24, depth / 2 + 0.006);
  group.add(strip);
  const glow = pool(3.4, 2.8, TONE.accent);
  glow.position.z = 0.4;
  group.add(glow);
  return { group, edge, socket, core, glow: glow.material, hop: new Spring(0), power: new Spring(0), flash: 0 };
}

/** Postgres is a stack of disks, the one in memory a frame with light in it. */
function database(driver: Driver) {
  const group = new THREE.Group();
  const light = lamp(TONE.accent);
  const { radius, height } = DATABASE;
  if (driver === 'PostgresDatabase') {
    for (let i = 0; i < 3; i++) {
      const disk = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height / 3 - 0.09, 64), shell());
      disk.castShadow = disk.receiveShadow = true;
      disk.position.y = (i + 0.5) * (height / 3);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius - 0.05, radius - 0.05, 0.1, 64), light);
      ring.position.y = (i + 1) * (height / 3) - 0.02;
      group.add(disk);
      if (i < 2) group.add(ring);
    }
    const lid = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.22, 0.02, 8, 64), light);
    lid.rotation.x = Math.PI / 2;
    lid.position.y = height - 0.04;
    group.add(lid);
  } else {
    const side = radius * 1.5;
    for (const y of [0.07, height - 0.07]) {
      const plate = block(side, 0.14, side, 0.04, shell());
      plate.position.y = y;
      group.add(plate);
    }
    const metal = steel();
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, height - 0.2, 12), metal);
        post.position.set((x * (side - 0.2)) / 2, height / 2, (z * (side - 0.2)) / 2);
        group.add(post);
      }
    }
    const core = new THREE.Mesh(new THREE.BoxGeometry(side * 0.5, height * 0.5, side * 0.5), light);
    core.position.y = height / 2;
    group.add(core);
  }
  const glow = pool(3.6, 3.2, TONE.accent);
  glow.position.z = 0.2;
  group.add(glow);
  return { group, light, glow: glow.material };
}

/** A cable from a database to a service, drawn from one end to the other. */
function cable(from: THREE.Vector3, to: THREE.Vector3) {
  const middle = from.clone().lerp(to, 0.5);
  const curve = new THREE.CubicBezierCurve3(
    from,
    new THREE.Vector3(from.x, from.y + 0.9, THREE.MathUtils.lerp(from.z, middle.z, 0.7)),
    new THREE.Vector3(to.x, to.y + 1.5, THREE.MathUtils.lerp(to.z, middle.z, 0.5)),
    to,
  );
  const geometry = new THREE.TubeGeometry(curve, SEGMENTS, 0.045, 8);
  const material = new THREE.ShaderMaterial({
    uniforms: { color: { value: TONE.accent.clone() }, head: { value: 0 }, time: { value: 0 }, level: { value: 1 } },
    vertexShader:
      'varying float v; void main() { v = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // What is ahead of the head is not there yet. Behind it, light keeps running towards the service.
    fragmentShader: `
      varying float v; uniform vec3 color; uniform float head; uniform float time; uniform float level;
      void main() {
        if (v > head) discard;
        float tip = exp(-(head - v) * 9.) * step(head, .999);
        float run = pow(.5 + .5 * sin((v * 3. - time * .9) * 6.2831853), 10.);
        gl_FragColor = vec4(mix(color * (.42 + run * .9), vec3(1.), tip * .8) * level, 1.);
        #include <colorspace_fragment>
      }`,
  });
  return { mesh: new THREE.Mesh(geometry, material), uniforms: material.uniforms };
}

interface Placed {
  model: ReturnType<typeof database>;
  start: number;
  landed: boolean;
  flash: number;
}

interface Wire extends ReturnType<typeof cable> {
  into: number;
  start: number;
  done: boolean;
}

export function createContainerStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

  let plan = PLANS.wide;
  const services = SERVICES.map(() => service());
  const wall = new THREE.Group();
  const panel = block(WALL.width, WALL.height, WALL.depth, 0.1, shell());
  panel.position.y = WALL.height / 2;
  const display = counter();
  display.dots.position.set(0, WALL.height - 0.9, WALL.depth / 2);
  wall.add(panel, display.dots);
  // The container itself: a floor everything stands on.
  const base = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1, FLOOR, 1), shell());
  slab.position.y = FLOOR / 2;
  slab.receiveShadow = true;
  const rim = lamp(TONE.accent);
  const sides = [0, 1, 2, 3].map(() => new THREE.Mesh(new THREE.BoxGeometry(1, 0.025, 0.025), rim));
  base.add(slab);
  scene.add(base, ...sides, wall, ...services.map(({ group }) => group));

  let state: ContainerState | undefined;
  let placed: Placed[] = [];
  let wires: Wire[] = [];
  /** What belongs to the container before, on its way out. */
  let leaving: { placed: Placed[]; wires: Wire[]; since: number } | undefined;
  let waking: { index: number; at: number }[] = [];
  let shown = 0;
  let cheer = 0;
  let flash = 0;

  function drop(parts: { placed: Placed[]; wires: Wire[] }) {
    for (const object of [...parts.placed.map(({ model }) => model.group), ...parts.wires.map(({ mesh }) => mesh)]) {
      scene.remove(object);
      object.traverse((child) => {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        for (const material of [mesh.material].flat()) material?.dispose();
      });
    }
  }

  function build({ steps, lifetime, driver }: ContainerState) {
    if (leaving) drop(leaving);
    leaving = { placed, wires, since: world.time };
    placed = [];
    wires = [];
    waking = [];
    shown = 0;
    for (const one of services) one.power.target = 0;
    if (steps.length === 0) return;
    flash = 1;

    const start = world.time + (still ? -60 : CLEAR_MS / 1000);
    const spots = new Map<number, THREE.Vector3>();
    for (const [i, step] of steps.entries()) {
      const at = start + (i * STEP_MS) / 1000;
      if ('service' in step) waking.push({ index: SERVICES.indexOf(step.service), at });
      else if ('into' in step) {
        const index = SERVICES.indexOf(step.into);
        const from = spots.get(step.database)!.clone();
        from.y += DATABASE.height;
        const to = services[index]!.group.position.clone();
        to.y += SERVICE.height;
        const wire = { ...cable(from, to), into: index, start: at + 0.25, done: false };
        scene.add(wire.mesh);
        wires.push(wire);
      } else {
        const model = database(driver);
        // One for all stands in the middle, one of its own stands behind its service.
        const x = lifetime === 'singleton' ? 0 : plan.xs[placed.length % plan.xs.length]!;
        model.group.position.set(x, FLOOR, plan.back);
        spots.set(step.database, model.group.position.clone());
        scene.add(model.group);
        placed.push({ model, start: at, landed: false, flash: 0 });
      }
    }
  }

  function update(next: ContainerState) {
    if (next.id !== state?.id) build(next);
    state = { ...next };
  }

  function direct() {
    const { time } = world;
    if (leaving && time > leaving.since + CLEAR_MS / 1000) {
      drop(leaving);
      leaving = undefined;
    }
    for (const { index, at } of waking) {
      if (time < at || services[index]!.power.target === 1) continue;
      services[index]!.power.target = 1;
      services[index]!.flash = 1;
      if (!still) services[index]!.hop.velocity = 1.6;
    }
    for (const one of placed) {
      if (one.landed || time < one.start + 0.3) continue;
      one.landed = true;
      one.flash = 1;
      shown++;
      cheer = 1;
      ripple(one.model.group.position.x, plan.back, TONE.accent);
    }
    for (const wire of wires) {
      if (wire.done || time < wire.start + 0.5) continue;
      wire.done = true;
      services[wire.into]!.flash = 1;
    }
  }

  function simulate(dt: number) {
    for (const one of services) {
      one.hop.step(dt, 0.45, 0.25);
      one.power.step(dt, 0.35);
    }
  }

  function settle() {
    for (const one of services) {
      one.hop.jump();
      one.power.jump();
    }
  }

  function pose(dt: number) {
    const { time } = world;
    for (const [i, one] of services.entries()) {
      const power = THREE.MathUtils.clamp(one.power.value, 0, 1);
      one.flash = Math.max(0, one.flash - dt * 1.5);
      one.group.position.y = FLOOR + Math.max(0, one.hop.value) * 1.2;
      const plugged = wires.some((wire) => wire.into === i && wire.done);
      one.edge.color.copy(TONE.off).lerp(TONE.accent, power * (0.45 + one.flash * 0.55));
      one.socket.color.copy(TONE.off).lerp(plugged ? TONE.accent : PALE, power * 0.8);
      one.core.color.copy(TONE.off).lerp(PALE, plugged ? 1 : 0);
      one.glow.opacity = one.flash * 0.4 + power * 0.06;
    }

    for (const { model, start, flash: hit, landed } of placed) {
      // Falls the last bit of the way, and gives a little when it lands.
      const t = THREE.MathUtils.clamp((time - start) / 0.3, 0, 1);
      model.group.visible = time >= start;
      model.group.position.y = FLOOR + (1 - t * t) * 3.2;
      const squash = landed ? Math.sin(hit * Math.PI * 2) * 0.07 * hit : 0;
      model.group.scale.set(1 + squash, 1 - squash, 1 + squash);
      model.light.color.copy(TONE.accent).lerp(PALE, hit * 0.7);
      model.glow.opacity = landed ? 0.22 + hit * 0.5 : 0;
    }
    for (const one of placed) one.flash = Math.max(0, one.flash - dt * 1.8);
    for (const { uniforms, start } of wires) {
      const t = THREE.MathUtils.clamp((time - start) / 0.5, 0, 1);
      uniforms.head!.value = t * t * (3 - 2 * t);
      uniforms.time!.value = still ? 0.2 : time;
    }
    if (leaving) {
      const t = THREE.MathUtils.clamp((time - leaving.since) / (CLEAR_MS / 1000), 0, 1);
      for (const { model } of leaving.placed) {
        model.group.position.y = FLOOR + t * t * 2.4;
        model.group.scale.setScalar(Math.max(0.001, 1 - t * t));
        model.glow.opacity = 0;
      }
      for (const { uniforms } of leaving.wires) uniforms.level!.value = 1 - t;
    }

    flash = Math.max(0, flash - dt * 1.2);
    cheer = Math.max(0, cheer - dt * 1.7);
    rim.color.copy(TONE.off).lerp(TONE.accent, 0.35 + flash * 0.65);
    display.paint(shown, TONE.accent, cheer, still ? 0 : time);
  }

  const stage = world.run({
    wide: { azimuth: 0.2, elevation: 0.5 },
    compact: { azimuth: 0.16, elevation: 0.6 },
    arrange(compact) {
      plan = PLANS[compact ? 'compact' : 'wide'];
      const near = plan.front + SERVICE.depth / 2 + 0.5;
      const far = plan.wall - WALL.depth / 2 - 0.2;
      base.position.set(0, 0, (near + far) / 2);
      base.scale.set(plan.width, 1, near - far);
      for (const [i, side] of sides.entries()) {
        const along = i < 2;
        side.scale.x = along ? plan.width : near - far;
        side.rotation.y = along ? 0 : Math.PI / 2;
        const sign = i % 2 ? 1 : -1;
        side.position.set(along ? 0 : (sign * plan.width) / 2, FLOOR, along ? (i === 0 ? near : far) : (near + far) / 2);
      }
      wall.position.set(0, FLOOR, plan.wall);
      for (const [i, { group }] of services.entries()) group.position.set(plan.xs[i]!, FLOOR, plan.front);
      // Everything hangs on the places that have just moved.
      if (state) build(state);
    },
    corners: () => [
      [-plan.width / 2, 0, plan.front + 1.9],
      [plan.width / 2, 0, plan.front + 1.9],
      [-plan.width / 2, 0, plan.wall],
      [plan.width / 2, 0, plan.wall],
      [0, WALL.height + 0.5, plan.wall],
    ],
    signs: () => SERVICES.map((name, i) => [name, plan.xs[i]! - SERVICE.width / 2, plan.front + 1.75]),
    get footprints() {
      return [{ x: 0, z: (plan.front + plan.wall) / 2 + 0.3, width: plan.width, depth: plan.front - plan.wall + 2 }];
    },
    get anchors() {
      return [{ x: 0, z: plan.wall, ...WALL, height: WALL.height + FLOOR }];
    },
    direct,
    simulate,
    settle,
    pose,
  });

  return { ...stage, update };
}
