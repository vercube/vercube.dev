import * as THREE from 'three';
import type { StageOptions } from './world';
import type { Place, Tile } from '~/composables/useQueueScene';
import { Spring, TONE } from './kit';
import { conveyor, envelope, LAYOUT, PAPER, PIPS, retryBay, server, tray, worker } from './queueParts';
import { createWorld } from './world';

interface QueueState {
  tiles: Tile[];
  up: boolean;
  delivered: number;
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

const SEALS: Record<Place, THREE.Color> = {
  waiting: TONE.accent,
  'slot-0': TONE.accent,
  'slot-1': TONE.accent,
  backoff: TONE.amber,
  sent: TONE.green,
  failed: TONE.red,
};
const SPOILED = new THREE.Color('#a78d95');

export function createQueueStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

  const desks = LAYOUT.worker.z.map((z) => worker(z));
  const post = server();
  const bay = retryBay();
  const bin = tray();
  scene.add(conveyor(), ...desks.map((desk) => desk.group), post.group, bay.group, bin.group);

  const actors = new Map<string, Actor>();
  let state: QueueState = { tiles: [], up: true, delivered: 0 };
  let flash = 0;
  let cheer = 0;
  const shut = new Spring(0);
  const desksBusy = desks.map(() => new Spring(0));
  const bayLit = new Spring(0);
  const binLit = new Spring(0);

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
    actor.model.ring.geometry.dispose();
    actor.model.paper.dispose();
    actor.model.seal.dispose();
    actors.delete(key);
  }

  /** Turns the state into targets. The springs do the rest, from wherever they are. */
  function direct() {
    const { time } = world;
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
        const pitch = Math.min(1.2, (world.compact ? 5 : 6.6) / Math.max(1, lane.length - 1));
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
        const room = retry.to - Math.max(retry.from, world.compact ? -4.6 : -20) - 1.6;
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
    const { time } = world;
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
  }

  function settle() {
    for (const actor of actors.values()) {
      for (const spring of [actor.x, actor.y, actor.z, actor.turn, actor.scale]) spring.jump();
    }
    for (const spring of [...desksBusy, bayLit, binLit, shut]) spring.jump();
  }

  const tint = new THREE.Color();

  function pose(dt: number) {
    const { time } = world;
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
    post.display.paint(state.delivered, state.up ? TONE.green : TONE.red, cheer, time);
  }

  const { server: rack, tray: pit, retry, belt, worker: desk } = LAYOUT;
  const stage = world.run({
    wide: { azimuth: 0.52, elevation: 0.64 },
    compact: { azimuth: 0.95, elevation: 0.72 },
    corners: (compact) => {
      const left = compact ? -4.4 : -7;
      return [
        [left, belt.top, -0.6],
        [left, 0, retry.z + 1.4],
        [rack.x + rack.width / 2, rack.height, -rack.depth / 2],
        [rack.x - rack.width / 2, rack.height, -rack.depth / 2],
        [pit.x + pit.width / 2, 0, pit.z + 1.7],
        [rack.x + rack.width / 2, 0, rack.depth / 2],
      ];
    },
    signs: (compact) => [
      ['Queue', compact ? -5.2 : -7.2, belt.z + 1.15],
      ['Workers', desk.x - 1.02, desk.z[1]! + 1.16],
      ['Waiting to retry', retry.from + (compact ? 1.1 : 0.05), retry.z + 1.2],
      ['Failed', pit.x - pit.width / 2, pit.z + 1.32],
    ],
    footprints: [
      { x: (belt.from + belt.to) / 2, z: belt.z, width: belt.to - belt.from, depth: 1.3 },
      ...desk.z.map((z) => ({ x: desk.x, z, width: 2.1, depth: 1.5 })),
      rack,
      { x: (retry.from + retry.to) / 2, z: retry.z, width: retry.to - retry.from, depth: 1.5 },
      pit,
    ],
    anchors: [rack],
    direct,
    simulate,
    settle,
    pose,
  });

  return {
    ...stage,
    update(next: QueueState) {
      const door = rack.x - 1.6;
      if (next.delivered > state.delivered) {
        flash = 1;
        cheer = 1;
        ripple(door, 0, TONE.green);
      }
      if (next.up !== state.up) {
        flash = 1;
        ripple(door, 0, next.up ? TONE.green : TONE.red);
      }
      if (next.tiles.some((tile) => tile.refused && !actors.get(tile.key)?.refused)) {
        flash = 1;
        ripple(door, 0, TONE.red);
      }
      state = next;
      direct();
    },
  };
}
