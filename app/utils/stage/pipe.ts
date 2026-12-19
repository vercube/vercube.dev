import * as THREE from 'three';
import { LEG_MS } from '~/composables/usePipeScene';
import type { StageOptions } from './world';
import type { PipeState, PipeStep } from '~/composables/usePipeScene';
import type { MiddlewareName } from '~~/demos/middlewares/events';
import { block, counter, lamp, mark, pool, shell, Spring, TONE } from './kit';
import { createWorld } from './world';

/** The line runs from the back on the left to the front on the right: how steep, and how far apart its stations are. */
const PLANS = {
  wide: { angle: 0.62, pitch: 2.15 },
  compact: { angle: 1, pitch: 2.1 },
};
const GATE = { span: 1.6, opening: 0.92, clear: 1, height: 1.42, thick: 0.46 };
const HOUSE = { span: 2.2, opening: 0.92, clear: 1, height: 2.05, thick: 1.5 };
const PARCEL = { width: 0.56, height: 0.36, depth: 0.5 };
const PAD = 0.62;
const LEG = LEG_MS / 1000;
/** Of a leg, the part spent on the way. The rest is spent at the station. */
const WAY = 0.72;

const PALE = new THREE.Color('#d9d4e3');
const RAIL = new THREE.Color('#544d66');

type Station = MiddlewareName | 'Handler' | 'Timer after';

/** An arch across the line. It is built along x, the way the parcels go, and shows its far side to the viewer. */
export function arch({ span, opening, clear, height, thick }: typeof GATE, tone: THREE.Color) {
  const group = new THREE.Group();
  const post = (span - opening) / 2;
  for (const side of [-1, 1]) {
    const leg = block(thick, clear, post, 0.05, shell());
    leg.position.set(0, clear / 2, (side * (span - post)) / 2);
    group.add(leg);
  }
  const head = block(thick + 0.1, height - clear, span + 0.1, 0.08, shell());
  head.position.y = (height + clear) / 2;
  group.add(head);

  const edge = lamp(TONE.off);
  for (const face of [-1, 1]) {
    for (const side of [-1, 1]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.03, clear - 0.08, 0.03), edge);
      line.position.set((face * thick) / 2, clear / 2, (side * opening) / 2);
      group.add(line);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, opening), edge);
    sill.position.set((face * thick) / 2, clear - 0.02, 0);
    group.add(sill);
  }
  // What closes it: a sheet of light across the opening, there only while it says no or yes.
  const sheet = new THREE.MeshBasicMaterial({
    color: tone,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(opening, clear), sheet);
  curtain.rotation.y = Math.PI / 2;
  curtain.position.y = clear / 2;
  group.add(curtain);

  const glow = pool(3.4, 3.2, tone);
  group.add(glow);

  return {
    group,
    edge,
    sheet,
    glow: glow.material,
    head,
    /** How much of it stands: a route that does not use it has it lie flat. */
    up: new Spring(1),
    flash: 0,
    tone: tone.clone(),
    /** Its light while nothing happens. */
    rest: 0,
  };
}

interface Step {
  to: number;
  run?: () => void;
}

interface Parcel {
  id: number;
  group: THREE.Group;
  light: THREE.MeshBasicMaterial;
  x: number;
  from: number;
  to: number;
  start: number;
  moving: boolean;
  /** Until when it stays where it is. */
  rest: number;
  queue: Step[];
  size: Spring;
  tone: THREE.Color;
  leaving: boolean;
}

export function createPipeStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

  let plan = PLANS.wide;
  const line = new THREE.Group();
  scene.add(line);

  const gates = {
    Audit: arch(GATE, TONE.accent),
    Timer: arch(GATE, TONE.amber),
    ApiKey: arch(GATE, TONE.green),
    Handler: arch(HOUSE, TONE.accent),
    'Timer after': arch(GATE, TONE.amber),
  } satisfies Record<Station, ReturnType<typeof arch>>;
  const order = Object.keys(gates) as Station[];
  for (const gate of Object.values(gates)) line.add(gate.group);

  // The handler is the app: it carries the mark, and counts what reaches it.
  const badge = mark(0.95);
  badge.position.y = HOUSE.height + 0.015;
  badge.rotation.y = Math.PI / 2;
  const handled = counter();
  handled.dots.scale.setScalar(0.78);
  handled.dots.rotation.y = Math.PI / 2;
  handled.dots.position.set(HOUSE.thick / 2 + 0.06, (HOUSE.height + HOUSE.clear) / 2, 0);
  gates.Handler.group.add(badge, handled.dots);
  gates.Handler.rest = 0.3;

  const logged = counter();
  logged.dots.scale.setScalar(0.5);
  logged.dots.rotation.y = Math.PI / 2;
  logged.dots.position.set(GATE.thick / 2 + 0.06, (GATE.height + GATE.clear) / 2, 0);
  gates.Audit.group.add(logged.dots);

  // Where a request comes from, and where its answer goes.
  const pads = [TONE.ink, TONE.green].map((tone) => {
    const group = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(PAD, PAD + 0.04, 0.1, 64), shell());
    plate.position.y = 0.05;
    plate.receiveShadow = true;
    const light = lamp(TONE.off);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(PAD - 0.09, 0.016, 8, 72), light);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.105;
    const glow = pool(2.6, 2.6, tone);
    group.add(plate, ring, glow);
    line.add(group);
    return { group, light, glow: glow.material, tone, flash: 0 };
  });
  const [entry, exit] = pads as [(typeof pads)[0], (typeof pads)[0]];

  const rail = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 0.05), lamp(RAIL));
  rail.position.y = 0.02;
  line.add(rail);

  /** Where along the line everything stands. */
  let places = { entry: 0, exit: 0 } as Record<Station | 'entry' | 'exit', number>;

  /** A place of the line, as a place of the hall. `across` is to the viewer's side of it. */
  function spot(along: number, across = 0): [x: number, z: number] {
    const cos = Math.cos(plan.angle);
    const sin = Math.sin(plan.angle);
    return [along * cos - across * sin, along * sin + across * cos];
  }

  let state: PipeState | undefined;
  let parcels: Parcel[] = [];
  let seen = 0;
  let shown = 0;
  let written = 0;
  let cheer = 0;
  let noted = 0;
  /** How many requests have the clock of Timer running. */
  let timed = 0;

  function parcel(id: number, key: boolean): Parcel {
    const group = new THREE.Group();
    const body = block(PARCEL.width, PARCEL.height, PARCEL.depth, 0.06, shell());
    const light = lamp(PALE);
    const band = new THREE.Mesh(new THREE.BoxGeometry(PARCEL.width * 0.62, 0.03, PARCEL.depth + 0.012), light);
    band.position.y = 0.04;
    group.add(body, band);
    if (key) {
      // The API key it carries.
      const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 24), lamp(TONE.green));
      badge.position.y = PARCEL.height / 2 + 0.02;
      group.add(badge);
    }
    line.add(group);
    return {
      id,
      group,
      light,
      x: places.entry,
      from: places.entry,
      to: places.entry,
      start: 0,
      moving: false,
      rest: world.time + LEG * 0.2,
      queue: [],
      size: new Spring(0),
      tone: PALE.clone(),
      leaving: false,
    };
  }

  function remove(one: Parcel) {
    line.remove(one.group);
    one.group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    });
  }

  function light(station: Station, tone: THREE.Color) {
    const gate = gates[station];
    gate.flash = 1;
    gate.tone.copy(tone);
    ripple(...spot(places[station]), tone);
  }

  function take(step: PipeStep) {
    if (step.type === 'sent') {
      gates.Audit.up.target = step.method === 'POST' ? 1 : 0;
      if (still) return;
      const one = parcel(step.id, step.key);
      one.size.target = 1;
      parcels.push(one);
      entry.flash = 1;
      return;
    }
    if (still) return;
    const one = parcels.find(({ id }) => id === step.id);
    if (!one) return;

    switch (step.type) {
      case 'hook': {
        const station: Station = step.on === 'response' ? 'Timer after' : step.name;
        const { thick } = GATE;
        if (step.stopped) {
          // It gets as far as the arch, and no further.
          one.queue.push(
            {
              to: places[station] - thick / 2 - PARCEL.width / 2 - 0.04,
              run() {
                light(station, TONE.red);
                one.tone.copy(TONE.red);
              },
            },
            { to: places[station] - thick / 2 - PARCEL.width / 2 - 0.85, run: () => (one.leaving = true) },
          );
          break;
        }
        one.queue.push({
          to: places[station],
          run() {
            light(station, gates[station].glow.color);
            if (station === 'Audit') {
              written++;
              noted = 1;
            }
            if (station === 'Timer') timed++;
            if (station === 'Timer after') timed = Math.max(0, timed - 1);
          },
        });
        break;
      }
      case 'handled': {
        one.queue.push({
          to: places.Handler,
          run() {
            light('Handler', TONE.accent);
            // What leaves is the answer.
            one.tone.copy(TONE.accent);
            shown++;
            cheer = 1;
          },
        });
        break;
      }
      case 'answered': {
        if (step.status >= 400) break;
        one.queue.push({
          to: places.exit,
          run() {
            exit.flash = 1;
            ripple(...spot(places.exit), TONE.green);
            one.leaving = true;
          },
        });
      }
    }
  }

  function update(next: PipeState) {
    if (next.steps.length < (state?.steps.length ?? 0) && next.handled === 0) {
      for (const one of parcels) remove(one);
      parcels = [];
      shown = written = timed = 0;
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
    for (const one of parcels) {
      if (one.moving && time >= one.start + LEG * WAY) {
        one.moving = false;
        one.x = one.to;
        one.rest = time + LEG * (1 - WAY);
        one.queue.shift()?.run?.();
      }
      if (!one.moving && !one.leaving && time >= one.rest && one.queue.length > 0) {
        one.moving = true;
        one.from = one.x;
        one.to = one.queue[0]!.to;
        one.start = time;
      }
      if (one.leaving) one.size.target = 0;
    }
    for (const one of parcels) if (one.leaving && one.size.value < 0.03) remove(one);
    parcels = parcels.filter((one) => !(one.leaving && one.size.value < 0.03));
  }

  function simulate(dt: number) {
    for (const gate of Object.values(gates)) gate.up.step(dt, 0.5, 0.2);
    for (const one of parcels) one.size.step(dt, 0.34, 0.2);
  }

  function settle() {
    for (const gate of Object.values(gates)) gate.up.jump();
    for (const one of parcels) one.size.jump();
  }

  function pose(dt: number) {
    const { time } = world;
    for (const one of parcels) {
      if (one.moving) {
        const t = THREE.MathUtils.clamp((time - one.start) / (LEG * WAY), 0, 1);
        one.x = THREE.MathUtils.lerp(one.from, one.to, THREE.MathUtils.smootherstep(t, 0, 1));
      }
      const size = Math.max(0.001, one.size.value);
      one.group.position.set(one.x, 0.07 + (PARCEL.height / 2) * size, 0);
      one.group.scale.setScalar(size);
      one.light.color.lerp(one.tone, 1 - Math.exp(-dt * 12));
    }

    for (const [name, gate] of Object.entries(gates) as [Station, (typeof gates)[Station]][]) {
      const up = THREE.MathUtils.clamp(gate.up.value, 0, 1.1);
      gate.flash = Math.max(0, gate.flash - dt * 1.5);
      gate.group.visible = up > 0.02;
      gate.group.scale.y = Math.max(0.02, up);
      // The clock runs from the first Timer to the second.
      const running = name.startsWith('Timer') && timed > 0 ? 0.3 + 0.12 * Math.sin(time * 7) : 0;
      gate.edge.color
        .copy(TONE.off)
        .lerp(gate.glow.color, Math.max(gate.rest, running, 0.14))
        .lerp(gate.tone, gate.flash);
      gate.sheet.color.copy(gate.tone);
      gate.sheet.opacity = gate.flash * (gate.tone.equals(TONE.red) ? 0.55 : 0.22);
      gate.glow.opacity = gate.flash * 0.42 + running * 0.2;
    }

    for (const pad of pads) {
      pad.flash = Math.max(0, pad.flash - dt * 1.6);
      pad.light.color.copy(TONE.off).lerp(pad.tone, 0.3 + pad.flash * 0.7);
      pad.glow.opacity = pad.flash * 0.4;
    }

    cheer = Math.max(0, cheer - dt * 1.7);
    noted = Math.max(0, noted - dt * 1.7);
    handled.paint(still ? (state?.handled ?? 0) : shown, TONE.accent, cheer, still ? 0 : time);
    logged.paint(still ? (state?.logged ?? 0) : written, TONE.accent, noted, still ? 0 : time);
  }

  const stage = world.run({
    wide: { azimuth: -0.3, elevation: 0.5 },
    compact: { azimuth: 0.1, elevation: 0.66 },
    arrange(compact) {
      plan = PLANS[compact ? 'compact' : 'wide'];
      const { pitch } = plan;
      const wider = (HOUSE.thick - GATE.thick) / 2;
      places = {
        entry: -3 * pitch,
        Audit: -2 * pitch,
        Timer: -pitch,
        ApiKey: 0,
        Handler: pitch + wider,
        'Timer after': 2 * pitch + 2 * wider,
        exit: 3 * pitch + 2 * wider,
      };
      // The middle of the line is the middle of the hall.
      const middle = (places.entry + places.exit) / 2;
      for (const name of Object.keys(places) as (keyof typeof places)[]) places[name] -= middle;
      line.rotation.y = -plan.angle;
      for (const name of order) gates[name].group.position.x = places[name];
      entry.group.position.x = places.entry;
      exit.group.position.x = places.exit;
      rail.scale.x = places.exit - places.entry;
      for (const one of parcels) {
        one.queue = [];
        one.leaving = true;
      }
    },
    corners: (compact) => {
      const on = (along: number, across: number, height: number): [number, number, number] => {
        const [x, z] = spot(along, across);
        return [x, height, z];
      };
      return [
        on(places.entry - PAD, -1.2, 0),
        on(places.entry - PAD, 1.2, 0),
        on(places.exit + PAD, -1.2, 0),
        on(places.exit + PAD, 1.4, 0),
        on(places.Handler, 0, HOUSE.height + 0.5),
        on(places.Audit, 0, GATE.height + 0.6),
        on(places.exit + 1.5, 0, 0.9),
        ...(compact
          ? [on(places.Audit + 0.5, -2, 0), on(places['Timer after'], 1.5, 0)].map(([x, y, z], i): [number, number, number] => [
              x + (i ? -5.1 : 5.9),
              y,
              z,
            ])
          : [on(places.Timer - 1.7, 2.5, 0), on(places['Timer after'] + 1.6, 2.5, 0)]),
      ];
    },
    signs: (compact) => {
      const [before, after] = [
        spot(compact ? places.Audit + 0.5 : places.Timer, compact ? -2 : 2.1),
        spot(places['Timer after'], compact ? 1.5 : 2.1),
      ];
      // Lettering starts at its place and runs to the right. On a narrow stage the two stand on either side of the line.
      return [
        ['onRequest', before[0] + (compact ? 1.5 : -1.5), before[1] - (compact ? 1.3 : 0)],
        ['onResponse', after[0] - (compact ? 4.9 : 1.7), after[1]],
      ];
    },
    get footprints() {
      return [
        ...order.map((name) => {
          const [x, z] = spot(places[name]);
          const size = name === 'Handler' ? HOUSE.span : GATE.span * 0.9;
          return { x, z, width: size, depth: size };
        }),
        ...[places.entry, places.exit].map((along) => {
          const [x, z] = spot(along);
          return { x, z, width: PAD * 2, depth: PAD * 2 };
        }),
      ];
    },
    get anchors() {
      const over = (along: number, height: number) => {
        const [x, z] = spot(along);
        return { x, z, width: 0.2, depth: 0.2, height };
      };
      // What the answer says stands beside where it arrives, on the viewer's side.
      const tag = () => {
        const [x, z] = world.compact ? spot(places.exit - 1, 2.6) : spot(places.exit + 0.3, 1.5);
        return { x, z, width: 0.2, depth: 0.2, height: 0.1 };
      };
      return [
        over(places.entry, 0.75),
        ...order.map((name) => over(places[name], (name === 'Handler' ? HOUSE.height : GATE.height) + 0.12)),
        tag(),
      ];
    },
    direct,
    simulate,
    settle,
    pose,
  });

  return { ...stage, update };
}
