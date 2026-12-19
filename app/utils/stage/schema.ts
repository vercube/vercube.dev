import * as THREE from 'three';
import { LEG_MS, READ_MS } from '~/composables/useSchemaScene';
import type { StageOptions } from './world';
import type { SchemaState, SchemaStep } from '~/composables/useSchemaScene';
import type { Field } from '~~/demos/validation/events';
import { block, counter, lamp, mark, shell, Spring, TONE } from './kit';
import { arch } from './pipe';
import { createWorld } from './world';

const FIELDS: Field[] = ['name', 'email', 'age', 'role'];
/** The line runs from the back on the left to the front on the right: how steep, and how far apart its stations are. */
const PLANS = {
  wide: { angle: 0.62, pitch: 4.1 },
  compact: { angle: 1, pitch: 3.6 },
};
const LANE = 0.74;
const GATE = { span: 3.7, opening: 3.1, clear: 1.05, height: 1.6, thick: 0.5 };
const HOUSE = { span: 4, opening: 3.1, clear: 1.05, height: 1.95, thick: 1.2 };
const SLAB = { thick: 0.16, height: 0.58, width: 0.46 };
const TRAY = { length: 0.6, width: 3, height: 0.07 };
const LEG = LEG_MS / 1000;
const READ = READ_MS / 1000;

const PALE = new THREE.Color('#d9d4e3');
const RAIL = new THREE.Color('#544d66');

/** Where a field has its place across the line. The first is on the viewer's left. */
const lane = (index: number) => (1.5 - index) * LANE;

interface Tray {
  id: number;
  group: THREE.Group;
  slabs: { mesh: THREE.Group; light: THREE.MeshBasicMaterial; tone: THREE.Color; size: Spring }[];
  x: number;
  from: number;
  to: number;
  start: number;
  moving: boolean;
  size: Spring;
  leaving: boolean;
  /** What is still to come, and when. */
  plan: { at: number; run: () => void }[];
}

export function createSchemaStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

  let plan = PLANS.wide;
  const line = new THREE.Group();
  scene.add(line);

  const gate = arch(GATE, TONE.green);
  const house = arch(HOUSE, TONE.accent);
  house.rest = 0.3;
  line.add(gate.group, house.group);

  // One light for every field of the schema, over the place where that field passes.
  const lights = FIELDS.map((_, i) => {
    const light = lamp(TONE.off);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, LANE - 0.2), light);
    bulb.position.set(GATE.thick / 2 + 0.065, (GATE.height + GATE.clear) / 2, lane(i));
    gate.group.add(bulb);
    return { light, tone: TONE.off.clone(), flash: 0 };
  });

  const badge = mark(0.9);
  badge.position.y = HOUSE.height + 0.015;
  badge.rotation.y = Math.PI / 2;
  const created = counter();
  created.dots.scale.setScalar(0.86);
  created.dots.rotation.y = Math.PI / 2;
  created.dots.position.set(HOUSE.thick / 2 + 0.06, (HOUSE.height + HOUSE.clear) / 2, 0);
  house.group.add(badge, created.dots);

  // Where a body comes in.
  const dock = block(TRAY.length + 0.5, 0.08, TRAY.width + 0.4, 0.03, shell());
  dock.position.y = 0.04;
  const rails = FIELDS.map((_, i) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 0.04), lamp(RAIL));
    rail.position.set(0, 0.02, lane(i));
    return rail;
  });
  line.add(dock, ...rails);

  let places = { entry: 0, gate: 0, house: 0 };

  /** A place of the line, as a place of the hall. `across` is to the viewer's side of it. */
  function spot(along: number, across = 0): [x: number, z: number] {
    const cos = Math.cos(plan.angle);
    const sin = Math.sin(plan.angle);
    return [along * cos - across * sin, along * sin + across * cos];
  }

  let state: SchemaState | undefined;
  let trays: Tray[] = [];
  let seen = 0;
  let shown = 0;
  let cheer = 0;

  function tray(id: number): Tray {
    const group = new THREE.Group();
    const plate = block(TRAY.length, TRAY.height, TRAY.width, 0.03, shell());
    plate.position.y = TRAY.height / 2;
    group.add(plate);
    const slabs = FIELDS.map((_, i) => {
      const mesh = new THREE.Group();
      const light = lamp(PALE);
      const body = block(SLAB.thick, SLAB.height, SLAB.width, 0.03, shell());
      // What it says, as lines of light on the side the viewer sees.
      for (const [row, width] of [0.3, 0.2, 0.26].entries()) {
        const text = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.05), light);
        text.rotation.y = Math.PI / 2;
        text.position.set(SLAB.thick / 2 + 0.004, 0.14 - row * 0.13, (0.3 - width) / 2);
        mesh.add(text);
      }
      mesh.add(body);
      mesh.position.set(0, TRAY.height + SLAB.height / 2, lane(i));
      group.add(mesh);
      // The role is not in the body. The schema puts it there.
      return { mesh, light, tone: PALE.clone(), size: new Spring(i < 3 ? 1 : 0) };
    });
    line.add(group);
    return {
      id,
      group,
      slabs,
      x: places.entry,
      from: places.entry,
      to: places.entry,
      start: 0,
      moving: false,
      size: new Spring(0),
      leaving: false,
      plan: [],
    };
  }

  function remove(one: Tray) {
    line.remove(one.group);
    one.group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    });
  }

  function go(one: Tray, to: number) {
    one.moving = true;
    one.from = one.x;
    one.to = to;
    one.start = world.time;
  }

  /** The schema reads the fields one after the other, and says of each whether it will do. */
  function read(one: Tray, wrong: Set<Field>) {
    const base = world.time + LEG;
    for (const [i, field] of FIELDS.slice(0, 3).entries()) {
      one.plan.push({
        at: base + (i * READ) / 4,
        run() {
          const tone = wrong.has(field) ? TONE.red : TONE.green;
          one.slabs[i]!.tone.copy(tone);
          lights[i]!.tone.copy(tone);
          lights[i]!.flash = 1;
        },
      });
    }
    one.plan.push({
      at: base + READ,
      run() {
        gate.flash = 1;
        gate.tone.copy(wrong.size > 0 ? TONE.red : TONE.green);
        ripple(...spot(places.gate), gate.tone);
        if (wrong.size > 0) return go(one, places.entry);
        one.slabs[3]!.size.target = 1;
        one.slabs[3]!.tone.copy(TONE.accent);
        lights[3]!.tone.copy(TONE.accent);
        lights[3]!.flash = 1;
      },
    });
    if (wrong.size > 0) {
      one.plan.push({ at: base + READ + LEG + 0.9, run: () => (one.leaving = true) });
      return;
    }
    one.plan.push(
      { at: base + READ + 0.3, run: () => go(one, places.house) },
      {
        at: base + READ + 0.3 + LEG,
        run() {
          house.flash = 1;
          house.tone.copy(TONE.accent);
          ripple(...spot(places.house), TONE.accent);
          shown++;
          cheer = 1;
          one.leaving = true;
        },
      },
    );
  }

  function take(step: SchemaStep) {
    if (still) return;
    if (step.type === 'sent') {
      const one = tray(step.id);
      one.size.target = 1;
      trays.push(one);
      go(one, places.gate);
      return;
    }
    if (step.type !== 'answered') return;
    const one = trays.find(({ id }) => id === step.id);
    if (one) read(one, new Set(step.issues.map(({ field }) => field)));
  }

  function update(next: SchemaState) {
    if (next.steps.length < (state?.steps.length ?? 0) && next.created + next.refused === 0) {
      for (const one of trays) remove(one);
      trays = [];
      shown = 0;
    }
    state = { ...next };
    for (const step of next.steps) {
      if (step.seq <= seen) continue;
      seen = step.seq;
      take(step);
    }
  }

  function direct() {
    const { time } = world;
    for (const one of trays) {
      if (one.moving && time >= one.start + LEG) {
        one.moving = false;
        one.x = one.to;
      }
      for (const item of one.plan.filter(({ at }) => at <= time)) item.run();
      one.plan = one.plan.filter(({ at }) => at > time);
      if (one.leaving) one.size.target = 0;
    }
    for (const one of trays) if (one.leaving && one.size.value < 0.03) remove(one);
    trays = trays.filter((one) => !(one.leaving && one.size.value < 0.03));
  }

  function simulate(dt: number) {
    for (const one of trays) {
      one.size.step(dt, 0.34, 0.2);
      for (const slab of one.slabs) slab.size.step(dt, 0.42, 0.3);
    }
  }

  function settle() {
    for (const one of trays) {
      one.size.jump();
      for (const slab of one.slabs) slab.size.jump();
    }
  }

  function pose(dt: number) {
    const { time } = world;
    for (const one of trays) {
      if (one.moving) {
        const t = THREE.MathUtils.clamp((time - one.start) / LEG, 0, 1);
        one.x = THREE.MathUtils.lerp(one.from, one.to, THREE.MathUtils.smootherstep(t, 0, 1));
      }
      one.group.position.set(one.x, 0.09, 0);
      one.group.scale.setScalar(Math.max(0.001, one.size.value));
      for (const slab of one.slabs) {
        const size = THREE.MathUtils.clamp(slab.size.value, 0, 1.3);
        slab.mesh.visible = size > 0.02;
        slab.mesh.scale.setScalar(Math.max(0.001, size));
        slab.light.color.lerp(slab.tone, 1 - Math.exp(-dt * 14));
      }
    }

    for (const one of [gate, house]) {
      one.flash = Math.max(0, one.flash - dt * 1.4);
      one.edge.color.copy(TONE.off).lerp(one.glow.color, Math.max(one.rest, 0.14)).lerp(one.tone, one.flash);
      one.sheet.color.copy(one.tone);
      one.sheet.opacity = one.flash * (one.tone.equals(TONE.red) ? 0.5 : 0.2);
      one.glow.color.copy(one.tone);
      one.glow.opacity = one.flash * 0.42;
    }
    for (const one of lights) {
      // A verdict stays lit for a while, so that it can be read.
      one.flash = Math.max(0, one.flash - dt * 0.45);
      one.light.color.copy(TONE.off).lerp(one.tone, Math.min(1, one.flash * 2.5));
    }

    cheer = Math.max(0, cheer - dt * 1.7);
    created.paint(still ? (state?.created ?? 0) : shown, TONE.accent, cheer, still ? 0 : time);
  }

  const on = (along: number, across: number, height: number): [number, number, number] => {
    const [x, z] = spot(along, across);
    return [x, height, z];
  };

  /** Lettering starts at its place and runs to the right, so it is set back by its own length. */
  function letters(compact: boolean): [text: string, x: number, z: number][] {
    const [schema, handler] = [spot(places.gate, GATE.span / 2 + 0.5), spot(places.house, HOUSE.span / 2 + 0.5)];
    return [
      ['Schema', schema[0] - (compact ? 3.4 : 2.5), schema[1]],
      ['Handler', handler[0] - (compact ? 3.9 : 2.8), handler[1]],
    ];
  }

  const stage = world.run({
    wide: { azimuth: -0.3, elevation: 0.5 },
    compact: { azimuth: 0.1, elevation: 0.66 },
    arrange(compact) {
      plan = PLANS[compact ? 'compact' : 'wide'];
      const { pitch } = plan;
      const length = 2 * pitch + (HOUSE.thick - GATE.thick) / 2;
      places = { entry: -length / 2, gate: pitch - length / 2, house: length / 2 };
      line.rotation.y = -plan.angle;
      gate.group.position.x = places.gate;
      house.group.position.x = places.house;
      dock.position.x = places.entry;
      for (const rail of rails) {
        rail.scale.x = length;
        rail.position.x = 0;
      }
      for (const one of trays) {
        one.plan = [];
        one.leaving = true;
      }
    },
    corners: (compact) => [
      on(places.entry - 0.7, -TRAY.width / 2 - 0.2, 0),
      on(places.entry - 0.7, TRAY.width / 2 + 0.2, 0.8),
      ...[-1, 1].flatMap((side) => [
        on(places.house + HOUSE.thick / 2 + 0.3, (side * HOUSE.span) / 2, 0),
        on(places.house + HOUSE.thick / 2, (side * HOUSE.span) / 2, HOUSE.height),
        on(places.gate, (side * GATE.span) / 2, GATE.height + 0.7),
      ]),
      ...letters(compact).flatMap(([text, x, z]): [number, number, number][] => [
        [x - 0.2, 0, z],
        [x + text.length * (compact ? 0.5 : 0.36), 0, z + 0.4],
      ]),
    ],
    signs: letters,
    get footprints() {
      const stands = [
        [places.gate, GATE.span],
        [places.house, HOUSE.span],
        [places.entry, TRAY.width],
      ] as const;
      return stands.map(([along, size]) => {
        const [x, z] = spot(along);
        return { x, z, width: size * 0.8, depth: size * 0.8 };
      });
    },
    get anchors() {
      return FIELDS.map((_, i) => {
        const [x, z] = spot(places.gate + GATE.thick / 2, lane(i));
        return { x, z, width: 0.1, depth: 0.1, height: GATE.height + 0.1 };
      });
    },
    direct,
    simulate,
    settle,
    pose,
  });

  return { ...stage, update };
}
