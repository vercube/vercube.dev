import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { StageOptions } from './world';
import type { Flight, SocketState } from '~/composables/useSocketScene';
import { block, counter, hazeTexture, lamp, mark, pool, shell, Spring, TONE } from './kit';
import { createWorld } from './world';

const HUB = { width: 2.5, depth: 1.9, height: 2.5 };
const ROOM = { radius: 2.75, height: 0.16 };
/** Where the three of a room stand on its plate, one behind the other two. */
const SPOTS = [
  [-1.35, 0.75],
  [0.1, -1.25],
  [1.45, 0.75],
] as const;
interface Spot {
  x: number;
  z: number;
}
/** Side by side where there is room for it, one behind the other on a phone. */
const PLANS: Record<'wide' | 'compact', { hub: Spot; guest: Spot; rooms: [Spot, Spot] }> = {
  wide: {
    hub: { x: 0, z: -1.5 },
    guest: { x: 0, z: 4.1 },
    rooms: [
      { x: -3.95, z: 0.9 },
      { x: 3.95, z: 0.9 },
    ],
  },
  compact: {
    hub: { x: -2.6, z: -0.6 },
    guest: { x: -3, z: 4.4 },
    rooms: [
      { x: 1.1, z: 3.9 },
      { x: 1.7, z: -4.9 },
    ],
  },
};
const PHONE = { width: 1.12, height: 1.95, depth: 0.13 };
const BUBBLE = 0.36;
/** How long a message is in the air. On the wire it takes about a millisecond. */
const FLIGHT = 0.62;
const TRAIL = 18;

const DARK = new THREE.Color('#121017');
const PALE = new THREE.Color('#d9d4e3');

type Look = 'mine' | 'theirs' | 'typing' | 'pong' | 'refused';

const LOOKS: Record<Look, { color: THREE.Color; width: number }> = {
  mine: { color: TONE.accent, width: 0.62 },
  theirs: { color: PALE, width: 0.62 },
  typing: { color: new THREE.Color('#4b4755'), width: 0.46 },
  pong: { color: TONE.green, width: 0.4 },
  refused: { color: TONE.red, width: 0.74 },
};

function bubbleShape(width: number) {
  const height = 0.27;
  const radius = 0.09;
  const x = -width / 2;
  const y = -height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
}

/** What a message looks like on a screen: lines of text, or the dots of somebody typing. */
function speech(look: Look) {
  const { color, width } = LOOKS[look];
  const group = new THREE.Group();
  group.add(new THREE.Mesh(bubbleShape(width), lamp(color)));
  const ink = lamp(new THREE.Color(look === 'typing' ? '#d9d4e3' : '#17131c'));
  const put = (w: number, h: number, x: number, y: number) => {
    const spot = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.004), ink);
    spot.position.set(x, y, 0.023);
    group.add(spot);
    return spot;
  };
  const dots: THREE.Mesh[] = [];
  if (look === 'typing') for (let i = -1; i < 2; i++) dots.push(put(0.05, 0.05, i * 0.1, 0));
  else {
    const left = -width / 2 + 0.09;
    const long = width - 0.18;
    put(long, 0.032, left + long / 2, 0.045);
    if (look !== 'pong') put(long * 0.6, 0.032, left + long * 0.3, -0.045);
  }
  return { group, dots, width };
}

interface Bubble {
  model: ReturnType<typeof speech>;
  look: Look;
  y: Spring;
  scale: Spring;
  age: number;
}

function phone(floor: number, turn: number, room?: number) {
  const group = new THREE.Group();
  group.position.y = floor;
  group.rotation.y = turn;
  const tilt = new THREE.Group();
  tilt.rotation.x = -0.16;
  group.add(tilt);

  const body = block(PHONE.width, PHONE.height, PHONE.depth, 0.06, shell());
  body.position.y = PHONE.height / 2;
  tilt.add(body);
  const glass = lamp(DARK.clone());
  const screen = new THREE.Mesh(new RoundedBoxGeometry(PHONE.width - 0.12, PHONE.height - 0.14, 0.012, 3, 0.005), glass);
  screen.position.set(0, PHONE.height / 2, PHONE.depth / 2 + 0.002);
  tilt.add(screen);
  // The head of a chat: a face and a name.
  const face = lamp(TONE.off);
  const avatar = new THREE.Mesh(new THREE.CircleGeometry(0.085, 32), face);
  avatar.position.set(-0.34, PHONE.height - 0.24, PHONE.depth / 2 + 0.014);
  const title = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.04), lamp(new THREE.Color('#5a5566')));
  title.position.set(0.01, PHONE.height - 0.24, PHONE.depth / 2 + 0.014);
  const rule = new THREE.Mesh(new THREE.PlaneGeometry(PHONE.width - 0.16, 0.01), lamp(new THREE.Color('#2b2833')));
  rule.position.set(0, PHONE.height - 0.4, PHONE.depth / 2 + 0.014);
  tilt.add(avatar, title, rule);
  const frame = lamp(TONE.accent);
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.018, PHONE.height - 0.2, 0.018), frame);
    edge.position.set((side * PHONE.width) / 2, PHONE.height / 2, PHONE.depth / 2 - 0.01);
    tilt.add(edge);
  }
  // Keeps it from looking as if it balanced on its edge.
  const foot = block(0.7, 0.09, 0.6, 0.03, shell());
  foot.position.set(0, 0.045, -0.2);
  group.add(foot);
  const glow = pool(2.9, 2.6, TONE.accent);
  glow.position.set(0, 0.02, 0.4);
  group.add(glow);

  return {
    group,
    tilt,
    glass,
    face,
    frame,
    glow: glow.material,
    bubbles: [] as Bubble[],
    hop: new Spring(0),
    lit: new Spring(0),
    flash: 0,
    flashTone: TONE.accent,
    room,
    top: floor + PHONE.height * 0.62,
  };
}

function roomPlate() {
  const group = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(ROOM.radius, ROOM.radius + 0.06, ROOM.height, 96), shell());
  plate.position.y = ROOM.height / 2;
  plate.castShadow = true;
  plate.receiveShadow = true;
  group.add(plate);
  const edge = lamp(TONE.accent);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(ROOM.radius + 0.015, 0.016, 8, 128), edge);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = ROOM.height - 0.03;
  group.add(rim);
  return { group, edge, flash: 0 };
}

function hub() {
  const { width, height, depth } = HUB;
  const group = new THREE.Group();
  const body = block(width, height, depth, 0.14, shell());
  body.position.y = height / 2;
  group.add(body);
  const badge = mark(1.15);
  badge.position.y = height + 0.015;
  group.add(badge);
  const display = counter();
  display.dots.position.set(0, height - 1.05, depth / 2);
  group.add(display.dots);
  const edge = lamp(TONE.accent);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.5, 0.035, 0.02), edge);
  strip.position.set(0, 0.42, depth / 2 + 0.006);
  group.add(strip);
  const glow = pool(6, 5, TONE.accent);
  glow.position.z = 0.8;
  group.add(glow);
  return { group, display, edge, glow: glow.material };
}

interface Orb {
  flight: Flight;
  sprites: THREE.Sprite[];
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  landed: boolean;
}

export function createSocketStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const world = createWorld(canvas, options);
  const { scene, still, ripple } = world;

  const server = hub();
  const rooms = [roomPlate(), roomPlate()];
  const phones = new Map<string, ReturnType<typeof phone>>();
  const guest = phone(0, 0.1);
  phones.set('Guest', guest);
  scene.add(server.group, ...rooms.map((room) => room.group), guest.group);

  let plan = PLANS.wide;
  // Everyone has a place before anyone is known, so that the stage is never empty.
  const seats = [0, 1].flatMap((room) => SPOTS.map(() => phone(ROOM.height, room === 0 ? 0.12 : -0.12, room)));
  scene.add(...seats.map((seat) => seat.group));

  let state: SocketState | undefined;
  let orbs: Orb[] = [];
  let seen = 0;
  /** When the last message reaches the server: what it answers leaves after that. */
  let arrival = 0;
  let cheer = 0;
  let pulse = 0;
  let shown = 0;

  const door = new THREE.Vector3();

  function say(name: string, look: Look) {
    const one = phones.get(name);
    if (!one) return;
    // Whoever was typing has written by now.
    for (const bubble of one.bubbles) if (bubble.look === 'typing') bubble.age = 99;
    const model = speech(look);
    const side = look === 'mine' || look === 'pong' ? 1 : -1;
    model.group.position.set((side * (PHONE.width - 0.2 - model.width)) / 2, 0, PHONE.depth / 2 + 0.012);
    one.tilt.add(model.group);
    one.bubbles.push({ model, look, y: new Spring(0.2), scale: new Spring(0.6), age: 0 });
    one.flash = 1;
    one.flashTone = LOOKS[look].color;
    one.hop.velocity = still ? 0 : 1.5;
  }

  function launch(flight: Flight) {
    const one = phones.get(flight.name);
    if (!one) return;
    const { time } = world;
    const there = new THREE.Vector3(one.group.position.x, one.top, one.group.position.z + 0.1);
    const outbound = flight.kind === 'received';
    const tone = { sent: TONE.accent, received: PALE, refused: TONE.amber }[flight.kind];
    const sprites = Array.from({ length: TRAIL }, (_, i) => {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: hazeTexture(),
          color: flight.event === 'pong' ? TONE.green : tone,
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
    const start = outbound ? Math.max(time, arrival) : time;
    if (!outbound) arrival = time + FLIGHT + 0.06;
    orbs.push({ flight, sprites, from: outbound ? door : there, to: outbound ? there : door, start, landed: false });
  }

  function land({ flight }: Orb) {
    const one = phones.get(flight.name)!;
    if (flight.kind === 'received') {
      shown++;
      cheer = 1;
      if (flight.event === 'typing') say(flight.name, 'typing');
      else if (flight.event === 'pong') say(flight.name, 'pong');
      else if (flight.name === state?.sender) say(flight.name, 'mine');
      else say(flight.name, 'theirs');
      const room = rooms[one.room ?? 0]!;
      const { x, z } = room.group.position;
      if (room.flash < 0.7 && flight.event !== 'pong') ripple(x, z, TONE.accent);
      room.flash = 1;
    } else {
      pulse = 1;
      ripple(plan.hub.x, plan.hub.z, flight.kind === 'refused' ? TONE.red : TONE.accent);
      if (flight.kind === 'refused') say('Guest', 'refused');
    }
  }

  function forget(orb: Orb) {
    for (const sprite of orb.sprites) {
      scene.remove(sprite);
      sprite.material.dispose();
    }
  }

  function clearBubble(one: ReturnType<typeof phone>, bubble: Bubble) {
    one.tilt.remove(bubble.model.group);
    bubble.model.group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const material of [mesh.material].flat()) material?.dispose();
    });
    one.bubbles = one.bubbles.filter((other) => other !== bubble);
  }

  function update(next: SocketState) {
    if (next.people.length > 0) for (const [i, { name }] of next.people.entries()) phones.set(name, seats[i]!);
    if (next.received < (state?.received ?? 0)) {
      for (const orb of orbs) forget(orb);
      orbs = [];
      arrival = 0;
      shown = 0;
      for (const one of phones.values()) for (const bubble of one.bubbles) clearBubble(one, bubble);
    }
    state = { ...next };
    for (const flight of next.flights) {
      if (flight.id <= seen) continue;
      seen = flight.id;
      if (still) {
        land({ flight, sprites: [], from: door, to: door, start: 0, landed: true });
      } else launch(flight);
    }
  }

  function direct() {
    const { time } = world;
    for (const orb of orbs) {
      if (!orb.landed && time >= orb.start + FLIGHT) {
        orb.landed = true;
        land(orb);
      }
      if (time > orb.start + FLIGHT + 0.3) forget(orb);
    }
    orbs = orbs.filter((orb) => time <= orb.start + FLIGHT + 0.3);

    for (const [name, one] of phones) {
      one.lit.target = name === state?.sender ? 1 : 0;
      for (const bubble of one.bubbles) {
        const gone = bubble.age > (bubble.look === 'typing' ? 2.6 : 9);
        bubble.scale.target = gone ? 0 : 1;
        if (gone && bubble.scale.value < 0.04) clearBubble(one, bubble);
      }
      const list = one.bubbles.filter((bubble) => bubble.scale.target > 0);
      for (const [i, bubble] of list.entries()) bubble.y.target = 0.32 + (list.length - 1 - i) * BUBBLE;
      // A full screen scrolls.
      if (list.length > 4) list[0]!.age = 99;
    }
  }

  function simulate(dt: number) {
    for (const one of phones.values()) {
      one.hop.step(dt, 0.45, 0.25);
      one.lit.step(dt, 0.4);
      for (const bubble of one.bubbles) {
        bubble.age += dt;
        bubble.y.step(dt, 0.4, 0.12);
        bubble.scale.step(dt, 0.35, 0.22);
      }
    }
  }

  function settle() {
    for (const one of phones.values()) {
      one.hop.jump();
      one.lit.jump();
      for (const bubble of one.bubbles) {
        bubble.y.jump();
        bubble.scale.jump();
      }
    }
  }

  const tint = new THREE.Color();

  function pose(dt: number) {
    const { time } = world;
    for (const orb of orbs) {
      const reach = orb.flight.kind === 'refused' ? 0.93 : 1;
      for (const [i, sprite] of orb.sprites.entries()) {
        const t = THREE.MathUtils.clamp((time - orb.start) / FLIGHT - i * 0.018, 0, 1);
        const eased = t * t * (3 - 2 * t) * reach;
        sprite.position.lerpVectors(orb.from, orb.to, eased);
        sprite.position.y += Math.sin(eased * Math.PI) * 1.5;
        sprite.material.opacity = t > 0 && t < 1 ? 0.75 * (1 - i / TRAIL) ** 1.5 : 0;
        if (orb.flight.kind === 'refused' && t > 0.8) sprite.material.color.copy(TONE.red);
      }
    }

    for (const [name, one] of phones) {
      const lit = THREE.MathUtils.clamp(one.lit.value, 0, 1);
      one.tilt.position.y = Math.max(0, one.hop.value) * 1.4;
      const connected = name !== 'Guest' && !!state?.people.length;
      one.frame.color.copy(TONE.off).lerp(TONE.accent, connected ? 0.18 + 0.82 * lit : 0);
      if (name === 'Guest') one.frame.color.lerp(TONE.red, one.flash);
      one.face.color.copy(one.frame.color);
      // White washes a screen out long before a colour does.
      one.glass.color.copy(DARK).lerp(one.flashTone, one.flash * (one.flashTone === PALE ? 0.1 : 0.22) + lit * 0.02);
      one.glow.color.copy(one.flashTone);
      one.glow.opacity = one.flash * 0.45 + lit * 0.12;
      one.flash = Math.max(0, one.flash - dt * 1.5);
      for (const { model, look, y, scale } of one.bubbles) {
        model.group.position.y = y.value;
        model.group.scale.setScalar(Math.max(0.001, scale.value));
        if (look === 'typing' && !still) {
          for (const [i, dot] of model.dots.entries()) dot.position.y = Math.max(0, Math.sin(time * 9 - i * 0.9)) * 0.045;
        }
      }
    }
    for (const room of rooms) {
      room.edge.color.copy(TONE.off).lerp(TONE.accent, 0.2 + room.flash * 0.8);
      room.flash = Math.max(0, room.flash - dt * 1.4);
    }
    tint.copy(TONE.accent);
    server.edge.color.copy(TONE.off).lerp(tint, 0.25 + pulse * 0.75);
    server.glow.opacity = 0.1 + pulse * 0.4;
    pulse = Math.max(0, pulse - dt * 1.8);
    cheer = Math.max(0, cheer - dt * 1.5);
    server.display.paint(still ? (state?.received ?? 0) : shown, TONE.accent, cheer, still ? 0 : time);
  }

  const solid = (one: ReturnType<typeof phone>) => ({
    x: one.group.position.x,
    z: one.group.position.z,
    width: PHONE.width,
    depth: 0.3,
    height: one.group.position.y + PHONE.height + 0.02,
  });
  const reach = ROOM.radius + 0.1;
  const stage = world.run({
    wide: { azimuth: 0.2, elevation: 0.56 },
    compact: { azimuth: 0.2, elevation: 0.72 },
    arrange(compact) {
      plan = PLANS[compact ? 'compact' : 'wide'];
      server.group.position.set(plan.hub.x, 0, plan.hub.z);
      door.set(plan.hub.x, HUB.height * 0.72, plan.hub.z + HUB.depth / 2 + 0.1);
      guest.group.position.set(plan.guest.x, 0, plan.guest.z);
      for (const [i, room] of rooms.entries()) room.group.position.set(plan.rooms[i]!.x, 0, plan.rooms[i]!.z);
      for (const [i, seat] of seats.entries()) {
        const { x, z } = plan.rooms[seat.room!]!;
        const [dx, dz] = SPOTS[i % SPOTS.length]!;
        seat.group.position.set(x + dx, ROOM.height, z + dz);
      }
    },
    corners: () => [
      ...plan.rooms.flatMap(({ x, z }): [number, number, number][] => [
        [x - reach, 0, z],
        [x + reach, 0, z],
        [x + 1.5, 0, z + reach + (world.compact ? 1.3 : 0.6)],
        [x, 2.6, z - 1.25],
      ]),
      [plan.hub.x - HUB.width / 2, HUB.height + 0.2, plan.hub.z - HUB.depth / 2],
      [plan.guest.x - PHONE.width / 2, 0, plan.guest.z + 0.8],
    ],
    signs: () =>
      ['/rooms/design', '/rooms/support'].map((text, i) => [
        text,
        plan.rooms[i]!.x - (world.compact ? 2.75 : 1.9),
        plan.rooms[i]!.z + ROOM.radius + 0.5,
      ]),
    get footprints() {
      return [
        { ...HUB, ...plan.hub },
        ...plan.rooms.map((room) => ({ ...room, width: ROOM.radius * 1.8, depth: ROOM.radius * 1.8 })),
        { ...plan.guest, width: 1, depth: 0.7 },
      ];
    },
    get anchors() {
      return [...seats, guest].map((one) => solid(one));
    },
    direct,
    simulate,
    settle,
    pose,
  });

  return { ...stage, update };
}
