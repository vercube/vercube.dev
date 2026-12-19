import * as THREE from 'three';
import type { StageOptions } from './world';
import type { Read, StorageState } from '~/composables/useStorageScene';
import type { MountName } from '~~/demos/storage/events';
import { block, counter, hazeTexture, lamp, mark, pool, shell, Spring, steel, TONE } from './kit';
import { createWorld } from './world';

const MOUNTS: MountName[] = ['cache', 'files'];
const PLANS = {
  wide: { app: { x: 0, z: -2.4 }, mounts: [-3.7, 3.7], z: 1.4 },
  compact: { app: { x: 0, z: -3.6 }, mounts: [-2.05, 2.05], z: 1.5 },
};
const APP = { width: 2.5, height: 2.3, depth: 1.9 };
const BOX = { width: 3.5, height: 2.1, depth: 1.5 };
const COLUMNS = 4;
const PLACES = 8;
/** How long a note takes to its place, and what is read back to the app. */
const FLIGHT = 0.6;
const TRAIL = 16;

const PALE = new THREE.Color('#d9d4e3');

/** The middle of a place in its storage, seen from the storage's own middle on the floor. */
const place = (index: number) =>
  new THREE.Vector3(((index % COLUMNS) - (COLUMNS - 1) / 2) * 0.8, 1.5 - Math.floor(index / COLUMNS) * 0.88, 0.3);

/** Memory: nothing but light over a plate, held up by the app. */
function memory() {
  const group = new THREE.Group();
  const plate = block(BOX.width, 0.22, BOX.depth, 0.06, shell());
  plate.position.y = 0.11;
  group.add(plate);
  const edge = lamp(TONE.accent);
  const { width, height, depth } = BOX;
  const line = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), edge);
    bar.position.set(x, y, z);
    group.add(bar);
  };
  // The outline of the box it would be, if it were one.
  for (const x of [-1, 1]) {
    for (const z of [-1, 1])
      line(0.022, height - 0.22, 0.022, (x * (width - 0.1)) / 2, (height + 0.22) / 2, (z * (depth - 0.1)) / 2);
    line(0.022, 0.022, depth - 0.1, (x * (width - 0.1)) / 2, height, 0);
  }
  for (const z of [-1, 1]) line(width - 0.1, 0.022, 0.022, 0, height, (z * (depth - 0.1)) / 2);
  return { group, edge };
}

/** The disk: a steel case with a drawer for every note. */
function disk() {
  const group = new THREE.Group();
  const { width, height, depth } = BOX;
  const body = block(width, height, depth, 0.08, shell());
  body.position.y = height / 2;
  group.add(body);
  const hollow = lamp(new THREE.Color('#1b1922'));
  for (let i = 0; i < PLACES; i++) {
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.72), hollow);
    const { x, y } = place(i);
    slot.position.set(x, y, depth / 2 + 0.003);
    group.add(slot);
  }
  const edge = lamp(TONE.accent);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.5, 0.03, 0.02), edge);
  strip.position.set(0, 0.12, depth / 2 + 0.006);
  group.add(strip);
  return { group, edge };
}

interface Note {
  key: string;
  mount: number;
  group: THREE.Group;
  light: THREE.MeshBasicMaterial;
  spot: number;
  start: number;
  landed: boolean;
  /** Since when it has been on its way out. */
  gone: number;
  flash: number;
}

interface Comet {
  read: Read;
  start: number;
  back: boolean;
  sprites: THREE.Sprite[];
}

export function createStorageStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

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

  const boxes = [memory(), disk()].map((box) => {
    const glow = pool(5.2, 4, TONE.accent);
    glow.position.z = 0.6;
    box.group.add(glow);
    return { ...box, glow: glow.material, lit: new Spring(0), flash: 0, tone: TONE.accent };
  });
  scene.add(app, ...boxes.map(({ group }) => group));

  let plan = PLANS.wide;
  let state: StorageState | undefined;
  let notes: Note[] = [];
  let comets: Comet[] = [];
  let seen = 0;
  let cheer = 0;
  const power = new Spring(1);
  const door = new THREE.Vector3();

  function make(mount: number, key: string, spot: number, flies: boolean): Note {
    const group = new THREE.Group();
    const light = lamp(mount === 0 ? TONE.accent : PALE);
    if (mount === 0) {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), light);
      light.transparent = true;
      group.add(cube);
      const lines = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.46, 0.46, 0.46)),
        new THREE.LineBasicMaterial({ color: PALE, toneMapped: false }),
      );
      group.add(lines);
    } else {
      const drawer = block(0.6, 0.66, 0.62, 0.04, steel());
      (drawer.material as THREE.MeshStandardMaterial).color.set('#8d8a99');
      group.add(drawer);
      const label = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.01), light);
      label.position.set(0, 0.1, 0.314);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.05), lamp(new THREE.Color('#17131c')));
      handle.position.set(0, -0.14, 0.32);
      group.add(label, handle);
    }
    scene.add(group);
    const start = flies ? world.time : world.time - FLIGHT - 1;
    return { key, mount, group, light, spot, start, landed: !flies, gone: 0, flash: 0 };
  }

  function drop(note: Note) {
    scene.remove(note.group);
    note.group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const material of [mesh.material].flat()) material?.dispose();
    });
  }

  function forget({ sprites }: Comet) {
    for (const sprite of sprites) {
      scene.remove(sprite);
      sprite.material.dispose();
    }
  }

  function update(next: StorageState) {
    const { time } = world;
    if (state && next.round !== state.round) {
      for (const note of notes) drop(note);
      for (const comet of comets) forget(comet);
      notes = [];
      comets = [];
    }
    for (const [mount, name] of MOUNTS.entries()) {
      const keys = next.keys[name];
      for (const note of notes) if (note.mount === mount && !keys.includes(note.key) && !note.gone) note.gone = time;
      for (const key of keys) {
        if (notes.some((note) => note.mount === mount && note.key === key && !note.gone)) continue;
        const taken = new Set(notes.filter((note) => note.mount === mount && !note.gone).map((note) => note.spot));
        const spot = Array.from({ length: PLACES }, (_, i) => i).find((i) => !taken.has(i));
        // Notes come one at a time. Many at once were there before anybody watched.
        if (spot !== undefined) notes.push(make(mount, key, spot, !still && keys.length - taken.size === 1));
      }
    }
    // Memory does not wait for the app to come back to be gone.
    if (next.app === 'off') for (const note of notes) if (note.mount === 0 && !note.gone) note.gone = time;
    if (next.app === 'off' && state?.app === 'on') ripple(plan.app.x, plan.app.z, TONE.red);
    if (next.app === 'on' && state?.app === 'starting') {
      ripple(plan.app.x, plan.app.z, TONE.green);
      cheer = 1;
    }

    for (const read of next.reads) {
      if (read.id <= seen) continue;
      seen = read.id;
      if (still) continue;
      const sprites = Array.from({ length: TRAIL }, (_, i) => {
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: hazeTexture(),
            color: TONE.accent,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          }),
        );
        sprite.scale.setScalar(0.62 * (1 - i / (TRAIL + 2)));
        scene.add(sprite);
        return sprite;
      });
      comets.push({ read, start: time, back: false, sprites });
    }
    state = { ...next };
  }

  const spotOf = (mount: number, index: number, into: THREE.Vector3) => into.copy(place(index)).add(boxes[mount]!.group.position);

  function direct() {
    const { time } = world;
    for (const note of notes) {
      if (note.landed || time < note.start + FLIGHT) continue;
      note.landed = true;
      note.flash = 1;
      cheer = 1;
      const box = boxes[note.mount]!;
      box.flash = 1;
      box.tone = TONE.accent;
      ripple(box.group.position.x, box.group.position.z, TONE.accent);
    }
    for (const note of notes) if (note.gone && time > note.gone + 0.9) drop(note);
    notes = notes.filter((note) => !note.gone || time <= note.gone + 0.9);

    for (const comet of comets) {
      if (comet.back || time < comet.start + FLIGHT) continue;
      comet.back = true;
      const { mount, key, found } = comet.read;
      const box = boxes[MOUNTS.indexOf(mount)]!;
      box.flash = 1;
      box.tone = found ? TONE.green : TONE.red;
      ripple(box.group.position.x, box.group.position.z, box.tone);
      const note = notes.find((one) => one.key === key && one.mount === MOUNTS.indexOf(mount));
      if (note) note.flash = 1;
    }
    for (const comet of comets) if (time > comet.start + FLIGHT * 2 + 0.4) forget(comet);
    comets = comets.filter((comet) => time <= comet.start + FLIGHT * 2 + 0.4);

    power.target = state?.app === 'on' ? 1 : 0;
    for (const [i, box] of boxes.entries()) box.lit.target = MOUNTS[i] === state?.mount ? 1 : 0;
  }

  function simulate(dt: number) {
    power.step(dt, 0.35);
    for (const box of boxes) box.lit.step(dt, 0.4);
  }

  function settle() {
    power.jump();
    for (const box of boxes) box.lit.jump();
  }

  const spot = new THREE.Vector3();
  const tint = new THREE.Color();

  function pose(dt: number) {
    const { time } = world;
    const on = THREE.MathUtils.clamp(power.value, 0, 1);

    for (const note of notes) {
      const { group, light, mount, landed, start, gone } = note;
      spotOf(mount, note.spot, spot);
      note.flash = Math.max(0, note.flash - dt * 1.4);
      group.scale.setScalar(1);
      group.rotation.set(0, 0, 0);
      // The disk keeps its notes in drawers, which are pushed in from the front.
      const inside = mount === 1 ? BOX.depth / 2 - 0.3 : 0;
      if (landed) {
        group.position.copy(spot);
        if (mount === 1) group.position.z = boxes[1]!.group.position.z + inside + note.flash ** 3 * 0.34;
        else {
          group.position.z = boxes[0]!.group.position.z;
          if (!still) group.position.y += Math.sin(time * 1.6 + note.spot * 1.1) * 0.05;
          group.rotation.y = still ? 0 : Math.sin(time * 0.6 + note.spot) * 0.22;
        }
      } else {
        const t = THREE.MathUtils.clamp((time - start) / FLIGHT, 0, 1);
        const eased = t * t * (3 - 2 * t);
        spot.z = boxes[mount]!.group.position.z + (mount === 1 ? BOX.depth / 2 + 0.3 : 0);
        group.position.lerpVectors(door, spot, eased);
        group.position.y += Math.sin(eased * Math.PI) * 1.3;
        group.scale.setScalar(0.35 + 0.65 * eased);
        group.rotation.y = (1 - eased) * 2.4;
      }
      if (mount === 0) {
        light.color.copy(TONE.accent).lerp(PALE, note.flash * 0.7);
        light.opacity = 0.62 + note.flash * 0.38;
      } else light.color.copy(PALE).lerp(TONE.accent, Math.min(1, note.flash * 2));
      if (gone) {
        const t = THREE.MathUtils.clamp((time - gone) / 0.8 - note.spot * 0.03, 0, 1);
        // Nothing holds it up any more.
        group.position.y -= t * t * 1.5;
        group.rotation.z = t * 1.2 * (note.spot % 2 ? 1 : -1);
        group.scale.setScalar(Math.max(0.001, 1 - t));
        light.color.lerp(TONE.red, Math.min(1, t * 2.5));
      }
    }

    for (const { read, start, sprites } of comets) {
      const mount = MOUNTS.indexOf(read.mount);
      const note = notes.find((one) => one.key === read.key && one.mount === mount);
      spotOf(mount, note?.spot ?? 1, spot);
      for (const [i, sprite] of sprites.entries()) {
        const t = (time - start) / FLIGHT - i * 0.022;
        const there = t < 1;
        const eased = THREE.MathUtils.smootherstep(there ? t : 2 - t, 0, 1);
        sprite.position.lerpVectors(door, spot, eased);
        sprite.position.y += Math.sin(eased * Math.PI) * 1.2;
        sprite.material.opacity = t > 0 && t < (read.found ? 2 : 1) ? 0.8 * (1 - i / TRAIL) ** 1.4 : 0;
        sprite.material.color.copy(there ? TONE.accent : TONE.green);
      }
    }

    for (const [i, box] of boxes.entries()) {
      const lit = THREE.MathUtils.clamp(box.lit.value, 0, 1);
      box.flash = Math.max(0, box.flash - dt * 1.3);
      // The disk does not need the app, the memory is nothing without it.
      const alive = i === 0 ? on : 1;
      box.edge.color
        .copy(TONE.off)
        .lerp(TONE.accent, (0.25 + lit * 0.55) * alive)
        .lerp(box.tone, box.flash);
      box.glow.color.copy(box.tone);
      box.glow.opacity = box.flash * 0.4 + lit * 0.1 * alive;
    }

    cheer = Math.max(0, cheer - dt * 1.6);
    const starting = state?.app === 'starting';
    tint.copy(starting ? TONE.amber : TONE.accent);
    appEdge.color.copy(TONE.off).lerp(tint, starting ? 0.5 + 0.5 * Math.sin(time * 9) : on * (0.35 + cheer * 0.65));
    appGlow.material.color.copy(tint);
    appGlow.material.opacity = on * (0.1 + cheer * 0.3);
    const count = state?.app === 'on' ? state.keys.cache.length + state.keys.files.length : -1;
    const landing = notes.filter((note) => !note.landed).length;
    display.paint(count < 0 ? -1 : count - landing, tint, starting ? 1 - ((time * 1.4) % 1) : cheer, still ? 0 : time);
    display.dots.visible = on > 0.02 || starting;
  }

  const stage = world.run({
    wide: { azimuth: 0.2, elevation: 0.46 },
    compact: { azimuth: 0.16, elevation: 0.56 },
    arrange(compact) {
      plan = PLANS[compact ? 'compact' : 'wide'];
      app.position.set(plan.app.x, 0, plan.app.z);
      door.set(plan.app.x, 1.2, plan.app.z + APP.depth / 2 + 0.2);
      for (const [i, box] of boxes.entries()) box.group.position.set(plan.mounts[i]!, 0, plan.z);
    },
    corners: () => [
      [plan.mounts[0]! - BOX.width / 2, 0, plan.z + BOX.depth / 2 + 1],
      [plan.mounts[0]! - BOX.width / 2, BOX.height, plan.z],
      [plan.mounts[1]! + BOX.width / 2, 0, plan.z + BOX.depth / 2 + 1],
      [plan.mounts[1]! + BOX.width / 2, BOX.height, plan.z - BOX.depth / 2],
      [plan.app.x, APP.height + 0.1, plan.app.z - APP.depth / 2],
    ],
    signs: (compact) => [
      [compact ? 'Memory' : 'MemoryStorage', plan.mounts[0]! - BOX.width / 2, plan.z + BOX.depth / 2 + 0.6],
      [compact ? 'Files' : 'FileStorage', plan.mounts[1]! - BOX.width / 2, plan.z + BOX.depth / 2 + 0.6],
    ],
    get footprints() {
      return [
        { ...plan.app, width: APP.width, depth: APP.depth },
        ...plan.mounts.map((x) => ({ x, z: plan.z, width: BOX.width, depth: BOX.depth })),
      ];
    },
    get anchors() {
      return plan.mounts.map((x) => ({ x, z: plan.z, ...BOX }));
    },
    direct,
    simulate,
    settle,
    pose,
  });

  return { ...stage, update };
}
