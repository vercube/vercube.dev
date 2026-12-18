import type { QueueEvent } from '~~/demos/queue/events';

export type Place = 'waiting' | 'slot-0' | 'slot-1' | 'backoff' | 'sent' | 'failed';

export interface Tile {
  key: string;
  place: Place;
  attempt: number;
  /** `enter` before its first move, `leave` while it fades out. */
  life: 'enter' | 'here' | 'leave';
  /** The server refused it: it recoils before it moves on. */
  refused: boolean;
  /** Milliseconds left of the backoff when it got to the retry lane. */
  wait: number;
}

/** Part of the consumer that is at work, lit in the code. */
export type Hot = 'schema' | 'retry' | 'send' | undefined;

interface Op {
  seq: number;
  event: Exclude<QueueEvent, { type: 'server' }>;
  /** When it happened, to know how much of a backoff is left. */
  at: number;
}

/** How long a tile stays where a step brought it, so that it is seen there. The app itself can be far quicker. */
const DWELL = { waiting: 160, slot: 460, refused: 380, backoff: 420, sent: 460 };
/** A worker is given its next job once the last one is out of its way. */
const CLEAR = 200;
/** How far the picture may fall behind the queue, in milliseconds, before attempts that are over are left out. */
const LAG = 700;
const FAILED_KEPT = 4;
/** As in demos/queue/EmailConsumer.ts. */
export const ATTEMPTS = 5;

/**
 * Turns what the queue reports into positions. Events are applied at once when the stage is at rest,
 * and one after another per job when they come faster than a tile can move.
 */
export function useQueueScene() {
  const tiles = ref<Tile[]>([]);
  const up = ref(true);
  const delivered = ref(0);
  const failed = ref(0);
  const caption = ref('');
  const hot = ref<Hot>();

  const ops = new Map<string, Op[]>();
  const busyUntil = new Map<string, number>();
  const clearAt = new Map<Place, number>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let seq = 0;
  let pump: ReturnType<typeof setInterval> | undefined;

  function later(ms: number, run: () => void) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      run();
    }, ms);
    timers.add(timer);
  }

  const find = (key: string) => tiles.value.find((tile) => tile.key === key);

  function remove(key: string) {
    const tile = find(key);
    if (!tile) return;
    tile.life = 'leave';
    later(260, () => {
      tiles.value = tiles.value.filter((other) => other.key !== key);
      ops.delete(key);
      busyUntil.delete(key);
    });
  }

  /** A tile joins the end of the lane it moves to. */
  function move(tile: Tile, place: Place) {
    if (tile.place.startsWith('slot')) clearAt.set(tile.place, performance.now() + CLEAR);
    tile.place = place;
    tiles.value = [...tiles.value.filter((other) => other !== tile), tile];
  }

  /** Applies one step. Returns how long the tile is busy with it, or undefined when it has to wait for a worker. */
  function apply(tile: Tile, { event, at }: Op, now: number): number | undefined {
    if (event.type === 'published') {
      if (event.attempt === 1) return DWELL.waiting;
      tile.refused = false;
      tile.attempt = event.attempt;
      tile.wait = Math.max(0, at + event.delay - now);
      move(tile, 'backoff');
      return DWELL.backoff;
    }

    if (event.type === 'started') {
      const slot = (['slot-0', 'slot-1'] as const).find(
        (name) => (clearAt.get(name) ?? 0) <= now && tiles.value.every((other) => other.place !== name),
      );
      // After a skipped attempt the tile can still be at a worker, and stays there.
      if (!tile.place.startsWith('slot')) {
        if (!slot) return undefined;
        move(tile, slot);
      }
      tile.attempt = event.attempt;
      tile.refused = false;
      hot.value = 'send';
      const waiting = tiles.value.filter((other) => other.place === 'waiting').length;
      if (waiting > 0) caption.value = `Two run at a time, ${waiting} ${waiting === 1 ? 'waits' : 'wait'} for a free worker.`;
      return DWELL.slot;
    }

    if (event.status === 'completed') {
      move(tile, 'sent');
      later(DWELL.sent, () => {
        delivered.value++;
        if (event.attempt > 1) caption.value = `Delivered on attempt ${event.attempt}.`;
        else if (tiles.value.every((other) => other.place === 'sent' || other.place === 'failed')) caption.value = 'Delivered.';
        remove(tile.key);
      });
      return DWELL.sent;
    }

    if (event.status === 'retried') {
      tile.refused = true;
      hot.value = 'retry';
      caption.value = `Attempt ${event.attempt} of ${ATTEMPTS} failed: ${event.error}`;
      return DWELL.refused;
    }

    failed.value++;
    hot.value = event.invalid ? 'schema' : 'retry';
    caption.value = event.invalid
      ? 'Not a valid address. The handler never ran, and there is no retry.'
      : `Attempt ${event.attempt} of ${ATTEMPTS} failed. The job gave up.`;
    tile.refused = false;
    move(tile, 'failed');
    const kept = tiles.value.filter((other) => other.place === 'failed' && other.life === 'here');
    for (const old of kept.slice(0, -FAILED_KEPT)) remove(old.key);
    return 0;
  }

  /** Skips to the last attempt a worker took, when the ones before it are old news. */
  function catchUp(tile: Tile, list: Op[], now: number) {
    const last = list.findLastIndex(({ event }) => event.type === 'started');
    if (last <= 0 || now - list[0]!.at < LAG) return;
    list.splice(0, last);
  }

  function advance() {
    const now = performance.now();
    // Oldest first, so that workers are given out in the order the queue did.
    const next = [...ops.entries()].filter(([, list]) => list.length > 0).sort(([, a], [, b]) => a[0]!.seq - b[0]!.seq);

    for (const [key, list] of next) {
      const tile = find(key);
      if (!tile || (busyUntil.get(key) ?? 0) > now) continue;
      catchUp(tile, list, now);
      const busy = apply(tile, list[0]!, now);
      if (busy === undefined) continue;
      list.shift();
      busyUntil.set(key, now + busy);
    }

    if (!tiles.value.some((tile) => tile.place.startsWith('slot')) && hot.value === 'send') hot.value = undefined;
    if ([...ops.values()].every((list) => list.length === 0)) {
      clearInterval(pump);
      pump = undefined;
    }
  }

  function dispatch(event: QueueEvent) {
    if (event.type === 'server') {
      if (event.up !== up.value) caption.value = event.up ? 'The mail server is back.' : 'The mail server is down.';
      up.value = event.up;
      return;
    }

    const { key } = event;
    if (event.type === 'published' && event.attempt === 1) {
      tiles.value.push({ key, place: 'waiting', attempt: 1, life: 'enter', refused: false, wait: 0 });
      ops.set(key, []);
      // Drawn once where it comes from, then sent to its lane: that is what the transition starts from.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const tile = find(key);
          if (tile?.life === 'enter') tile.life = 'here';
        }),
      );
    }
    ops.get(key)?.push({ seq: seq++, event, at: performance.now() });
    pump ??= setInterval(advance, 40);
  }

  function reset() {
    clearInterval(pump);
    pump = undefined;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    ops.clear();
    busyUntil.clear();
    clearAt.clear();
    tiles.value = [];
    up.value = true;
    delivered.value = 0;
    failed.value = 0;
    caption.value = '';
    hot.value = undefined;
  }

  onScopeDispose(reset);

  return { tiles, up, delivered, failed, caption, hot, dispatch, reset };
}
