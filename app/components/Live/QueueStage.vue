<script setup lang="ts">
import { ATTEMPTS } from '~/composables/useQueueScene';
import type { Place, Tile } from '~/composables/useQueueScene';

const props = defineProps<{ tiles: Tile[]; up: boolean; delivered: number; failed: number; interactive: boolean }>();
const emit = defineEmits<{ toggle: [up: boolean] }>();

const TILE = { width: 38, height: 28 };
const GAP = 8;

// The lanes are laid out by CSS. Tiles live in a layer above and are sent to wherever their lane is.
const stage = ref<HTMLElement | null>(null);
const boxes = ref<Partial<Record<Place, { x: number; y: number; width: number; height: number }>>>({});

function measure() {
  const root = stage.value;
  if (!root) return;
  const origin = root.getBoundingClientRect();
  const next: typeof boxes.value = {};
  for (const el of root.querySelectorAll<HTMLElement>('[data-place]')) {
    const rect = el.getBoundingClientRect();
    next[el.dataset.place as Place] = {
      x: rect.left - origin.left - root.clientLeft,
      y: rect.top - origin.top - root.clientTop,
      width: rect.width,
      height: rect.height,
    };
  }
  boxes.value = next;
}

let observer: ResizeObserver | undefined;
onMounted(() => {
  measure();
  observer = new ResizeObserver(measure);
  observer.observe(stage.value!);
});
onBeforeUnmount(() => observer?.disconnect());

const positions = computed(() => {
  const lanes = new Map<Place, Tile[]>();
  for (const tile of props.tiles) lanes.set(tile.place, [...(lanes.get(tile.place) ?? []), tile]);

  const result: Record<string, { x: number; y: number; z: number }> = {};
  for (const [place, lane] of lanes) {
    const box = boxes.value[place];
    if (!box) continue;
    // Mail is posted through the slit at the bottom of the server's box, everything else sits in the middle.
    const y = box.y + (place === 'sent' ? box.height - TILE.height : (box.height - TILE.height) / 2);
    const row = place === 'waiting' || place === 'backoff' || place === 'failed';
    // A full lane closes up like a hand of cards.
    const pitch = row ? Math.min(TILE.width + GAP, (box.width - TILE.width) / Math.max(1, lane.length - 1)) : 0;

    for (const [i, tile] of lane.entries()) {
      let x = box.x + (box.width - TILE.width) / 2;
      // Both lead to the workers on the right, so their head is the rightmost tile.
      if (place === 'waiting' || place === 'backoff') x = box.x + box.width - TILE.width - i * pitch;
      else if (row) x = box.x + i * pitch;
      // Two workers can finish at once.
      else if (place === 'sent') x += (i - (lane.length - 1) / 2) * (TILE.width + GAP);
      if (tile.life === 'enter') x = box.x - TILE.width;
      // Room for the attempts under it.
      const lift = place.startsWith('slot') && tile.attempt > 1 ? 4 : 0;
      result[tile.key] = { x, y: y - lift, z: lane.length - i };
    }
  }
  return result;
});

const isBusy = (slot: Place) => props.tiles.some((tile) => tile.place === slot);
</script>

<template>
  <div ref="stage" class="stage" :class="{ down: !up }">
    <div class="area queue">
      <span class="label">Queue</span>
      <div class="lane" data-place="waiting" />
    </div>

    <div class="area workers">
      <span class="label">Workers</span>
      <div
        v-for="slot in ['slot-0', 'slot-1'] as const"
        :key="slot"
        class="slot"
        :class="{ busy: isBusy(slot) }"
        :data-place="slot"
      >
        <i class="scan" />
      </div>
    </div>

    <div class="wire" aria-hidden="true"><i /><i /></div>

    <div class="area server">
      <div class="server-head">
        <span class="label" id="live-queue-server">Mail server</span>
        <button
          type="button"
          role="switch"
          class="switch"
          aria-labelledby="live-queue-server"
          :aria-checked="up"
          :disabled="!interactive"
          @click="emit('toggle', !up)"
        >
          <i />
        </button>
      </div>
      <div class="inbox" data-place="sent">
        <span class="closed" :aria-hidden="up">Closed</span>
      </div>
      <p class="count">
        <span class="number"
          ><Transition name="tick"
            ><b :key="delivered">{{ delivered }}</b></Transition
          ></span
        >
        delivered
      </p>
    </div>

    <div class="area retry">
      <span class="label">Waiting to retry</span>
      <div class="lane" data-place="backoff" />
    </div>

    <div class="area dead">
      <span class="label"
        >Failed<template v-if="failed"> · {{ failed }}</template></span
      >
      <div class="lane" data-place="failed" />
    </div>

    <div class="tiles" aria-hidden="true">
      <div
        v-for="tile in tiles"
        v-show="positions[tile.key]"
        :key="tile.key"
        class="x"
        :class="[tile.place, tile.life]"
        :style="{ transform: `translateX(${positions[tile.key]?.x ?? 0}px)`, zIndex: positions[tile.key]?.z }"
      >
        <div class="y" :style="{ transform: `translateY(${positions[tile.key]?.y ?? 0}px)` }">
          <div class="mail" :class="{ refused: tile.refused }">
            <svg viewBox="0 0 38 28" width="38" height="28" fill="none">
              <rect class="paper" x=".5" y=".5" width="37" height="27" />
              <path class="flap" d="M1 1l18 14L37 1" />
              <rect
                v-if="tile.place === 'backoff'"
                :key="tile.attempt"
                class="timer"
                x=".5"
                y=".5"
                width="37"
                height="27"
                pathLength="1"
                :style="{ animationDuration: `${tile.wait}ms` }"
              />
            </svg>
            <span class="pips" :class="{ shown: tile.attempt > 1 }">
              <i v-for="n in ATTEMPTS" :key="n" :class="{ on: n <= tile.attempt }" />
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.stage {
  /* Arrives softly, like a sheet on iOS. */
  --glide: cubic-bezier(0.32, 0.72, 0, 1);
  --swing: cubic-bezier(0.77, 0, 0.175, 1);

  position: relative;
  display: grid;
  grid-template:
    'queue workers wire server' 152px
    'retry retry dead dead' 92px
    / minmax(0, 1fr) 76px 44px 176px;
  overflow: hidden;
  background:
    linear-gradient(var(--h-panel), transparent 40%, var(--h-panel)), linear-gradient(var(--h-line-soft) 1px, transparent 1px),
    linear-gradient(90deg, var(--h-line-soft) 1px, transparent 1px), var(--h-panel);
  background-size:
    100% 100%,
    24px 24px,
    24px 24px,
    auto;
  background-position:
    0 0,
    center,
    center,
    0 0;
}

.area {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 14px 16px;
}

.label {
  font-size: 12px;
  line-height: 16px;
  color: var(--h-muted);
  white-space: nowrap;
}

.queue {
  grid-area: queue;
  padding-right: 20px;
}

.lane {
  flex: 1;
  min-height: 28px;
}

/* The belt the queue runs on. */
.queue .lane {
  background: linear-gradient(90deg, transparent, var(--h-line) 30%) center / 100% 1px no-repeat;
}

.workers {
  grid-area: workers;
  gap: 8px;
  padding-inline: 0;
}

.slot {
  position: relative;
  flex: 1;
  overflow: hidden;
  border: 1px solid var(--h-line);
  background: var(--h-bg);
  transition:
    border-color 200ms ease,
    background-color 200ms ease;
}

.slot.busy {
  border-color: var(--h-accent);
  background: #160c1d;
}

/* How long a handler takes is not known ahead, so this only says that it runs. */
.scan {
  position: absolute;
  inset: auto 0 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--h-accent), transparent);
  opacity: 0;
  transition: opacity 200ms ease;
}

.busy .scan {
  opacity: 1;
  animation: scan 900ms linear infinite;
}

.wire {
  grid-area: wire;
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: center;
  padding-top: 22px;
}

.wire i {
  height: 1px;
  background: #52525b;
  transition:
    transform 420ms var(--glide),
    background-color 200ms ease;
}

.wire i:first-child {
  transform-origin: left;
}

.wire i:last-child {
  transform-origin: right;
}

.down .wire i {
  background: var(--h-red);
  transform: scaleX(0.55);
}

.server {
  grid-area: server;
  gap: 8px;
  margin: 14px 16px 14px 0;
  padding: 10px 12px;
  border: 1px solid #3f3f46;
  background: var(--h-raise);
  transition: border-color 200ms ease;
}

.down .server {
  border-color: rgb(248 113 113 / 0.55);
}

.server-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.switch {
  position: relative;
  width: 36px;
  height: 20px;
  border: 1px solid var(--h-green);
  background: rgb(74 222 128 / 0.16);
  transition:
    border-color 200ms ease,
    background-color 200ms ease;
}

/* A finger-sized target around the small switch. */
.switch::before {
  content: '';
  position: absolute;
  inset: -12px -10px;
}

.switch i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  background: var(--h-green);
  transform: translateX(16px);
  transform-origin: right;
  transition:
    transform 260ms var(--glide),
    background-color 200ms ease;
}

.switch[aria-checked='false'] {
  border-color: var(--h-red);
  background: rgb(248 113 113 / 0.14);
}

.switch[aria-checked='false'] i {
  background: var(--h-red);
  transform: none;
  transform-origin: left;
}

/* The knob stretches under the finger. */
.switch:not(:disabled):active i {
  transform: translateX(16px) scaleX(1.3);
}

.switch[aria-checked='false']:not(:disabled):active i {
  transform: scaleX(1.3);
}

.switch:disabled {
  cursor: default;
}

.inbox {
  display: grid;
  flex: 1;
  place-items: center;
  border-bottom: 2px solid #71717a;
  transition: border-color 200ms ease;
}

.down .inbox {
  border-color: var(--h-red);
}

.closed {
  font-size: 12px;
  line-height: 16px;
  color: var(--h-red);
  opacity: 0;
  transition: opacity 200ms ease;
}

.down .closed {
  opacity: 1;
}

.count {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0;
  font-size: 12px;
  line-height: 24px;
  color: var(--h-muted);
}

.number {
  position: relative;
  display: inline-grid;
  overflow: hidden;
  font-size: 20px;
  font-variant-numeric: tabular-nums;
  color: var(--h-ink);
}

.number b {
  grid-area: 1 / 1;
  font-weight: 500;
}

.tick-enter-active,
.tick-leave-active {
  transition:
    transform 260ms var(--ease),
    opacity 200ms ease;
}

.tick-enter-from {
  opacity: 0;
  transform: translateY(70%);
}

.tick-leave-to {
  opacity: 0;
  transform: translateY(-70%);
}

.retry,
.dead {
  border-top: 1px solid var(--h-line);
}

.retry {
  grid-area: retry;
}

.dead {
  grid-area: dead;
  border-left: 1px solid var(--h-line);
}

/* Tiles. Sideways and up-and-down are separate transitions with separate curves, which bends the path,
   and both can be turned around halfway. */
.tiles {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.x {
  position: absolute;
  top: 0;
  left: 0;
  transition:
    transform 560ms var(--glide),
    opacity 240ms ease;
}

.y {
  transition: transform 560ms var(--swing);
}

.x.sent,
.x.sent .y {
  transition-duration: 460ms;
}

/* Down first, then across: a failed job does not pass the mail server. */
.x.failed {
  transition-delay: 220ms, 0s;
}

.x.failed .y {
  transition-duration: 380ms;
}

.x.enter,
.x.leave {
  opacity: 0;
}

.mail {
  position: relative;
  width: 38px;
  height: 28px;
  transition: transform 240ms var(--ease);
}

.leave .mail {
  transform: scale(0.9);
}

/* Slides down through the slit: what is below its edge is cut off at the same pace. */
.x.sent.leave {
  opacity: 1;
}

.sent .mail {
  clip-path: inset(-1px);
  transition:
    transform 240ms var(--ease),
    clip-path 240ms var(--ease);
}

.sent.leave .mail {
  clip-path: inset(-1px -1px 28px);
  transform: translateY(28px);
}

.mail svg {
  display: block;
  overflow: visible;
}

.paper {
  fill: #26262b;
  stroke: #8b8b95;
  transition:
    fill 200ms ease,
    stroke 200ms ease;
}

.flap {
  stroke: #8b8b95;
  transition: stroke 200ms ease;
}

.slot-0 .paper,
.slot-1 .paper {
  fill: #3a1a50;
  stroke: #dba6ff;
}

.slot-0 .flap,
.slot-1 .flap {
  stroke: #dba6ff;
}

.sent .paper {
  fill: #123620;
  stroke: var(--h-green);
}

.sent .flap {
  stroke: var(--h-green);
}

.refused .paper,
.failed .paper {
  fill: #3d1717;
  stroke: var(--h-red);
}

.refused .flap,
.failed .flap {
  stroke: var(--h-red);
}

.backoff .paper {
  fill: #2c2410;
  stroke: #57461a;
}

.backoff .flap {
  stroke: #a98224;
}

/* What is left of the backoff, for exactly as long as the queue waits. */
.timer {
  stroke: var(--h-amber);
  stroke-width: 1.5;
  stroke-dasharray: 1;
  animation: drain linear both;
}

.mail.refused {
  animation: recoil 380ms var(--ease);
}

.pips {
  position: absolute;
  inset: calc(100% + 4px) 0 auto;
  display: flex;
  justify-content: center;
  gap: 3px;
  opacity: 0;
  transition: opacity 200ms ease;
}

.pips.shown {
  opacity: 1;
}

.pips i {
  width: 4px;
  height: 4px;
  background: #3f3f46;
}

.pips .on {
  background: var(--h-amber);
}

.failed .pips .on {
  background: var(--h-red);
}

@keyframes scan {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100%);
  }
}

@keyframes drain {
  to {
    stroke-dashoffset: 1;
  }
}

/* Off the server's closed door. */
@keyframes recoil {
  25% {
    transform: translateX(13px);
  }
  55% {
    transform: translateX(-6px);
  }
  80% {
    transform: translateX(2px);
  }
}

@container live (width < 600px) {
  .stage {
    grid-template:
      'queue queue queue' 84px
      'workers wire server' 148px
      'retry retry retry' 84px
      'dead dead dead' 84px
      / 92px 28px minmax(0, 1fr);
  }

  .queue {
    padding-right: 16px;
  }

  .workers {
    margin-left: 16px;
  }

  .dead {
    border-left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .x,
  .y,
  .mail,
  .wire i,
  .switch i,
  .tick-enter-active,
  .tick-leave-active {
    transition-property: opacity, background-color;
  }

  .mail.refused,
  .busy .scan {
    animation: none;
  }
}
</style>
