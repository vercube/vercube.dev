<script setup lang="ts">
import type { Tile } from '~/composables/useQueueScene';
import type { createQueueStage } from '~/utils/queueStage';

const props = defineProps<{ tiles: Tile[]; up: boolean; delivered: number; failed: number; interactive: boolean }>();
const emit = defineEmits<{ toggle: [up: boolean]; ready: [] }>();

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const anchor = ref<{ x: number; y: number }>();
/** Without WebGL the same numbers are given in words. */
const flat = ref(false);

let stage: ReturnType<typeof createQueueStage> | undefined;
let resizer: ResizeObserver | undefined;
let viewer: IntersectionObserver | undefined;
let gone = false;

const state = () => ({ tiles: props.tiles, up: props.up, delivered: props.delivered });
watch(state, (next) => stage?.update(next), { deep: true });

async function build() {
  try {
    // three.js and the lettering are only fetched once the stage comes near the viewport.
    const [{ createQueueStage }] = await Promise.all([import('~/utils/queueStage'), document.fonts.load('500 88px Geist')]);
    if (gone) return;
    stage = createQueueStage(canvas.value!, {
      still: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onAnchor: (x, y) => (anchor.value = { x, y }),
    });
  } catch {
    flat.value = true;
    emit('ready');
    return;
  }
  stage.update(state());
  stage.resize();
  resizer = new ResizeObserver(() => stage!.resize());
  resizer.observe(root.value!);
  emit('ready');
}

onMounted(() => {
  let building: Promise<void> | undefined;
  viewer = new IntersectionObserver(
    async (entries) => {
      // Several can come at once, and only the last one still holds.
      if (entries.at(-1)!.isIntersecting) await (building ??= build());
      const { top, bottom } = root.value?.getBoundingClientRect() ?? { top: 0, bottom: 0 };
      if (bottom > 0 && top < innerHeight) stage?.play();
      else stage?.pause();
    },
    { rootMargin: '300px 0px', threshold: [0, 0.2, 0.4] },
  );
  viewer.observe(root.value!);
});

onBeforeUnmount(() => {
  gone = true;
  viewer?.disconnect();
  resizer?.disconnect();
  stage?.dispose();
});

function look(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return;
  const { left, top, width, height } = root.value!.getBoundingClientRect();
  stage?.look(((event.clientX - left) / width) * 2 - 1, ((event.clientY - top) / height) * 2 - 1);
}

const count = (place: string) => props.tiles.filter((tile) => tile.place.startsWith(place)).length;
const summary = computed(
  () =>
    `${count('waiting')} in the queue, ${count('slot')} at a worker, ${count('backoff')} waiting to retry, ` +
    `${props.delivered} delivered, ${props.failed} failed.`,
);
</script>

<template>
  <div ref="root" class="stage" @pointermove="look" @pointerleave="stage?.look(0, 0)">
    <canvas v-show="!flat" ref="canvas" :class="{ shown: anchor }" role="img" :aria-label="summary" />
    <p v-if="flat" class="summary">{{ summary }}</p>

    <div
      class="server"
      :class="{ shown: anchor || flat, flat }"
      :style="anchor && { transform: `translate(${anchor.x}px, ${anchor.y}px) translateY(-100%)` }"
    >
      <span id="live-queue-server">Mail server</span>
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
  </div>
</template>

<style scoped>
.stage {
  position: relative;
  height: 470px;
  overflow: hidden;
}

canvas {
  position: absolute;
  inset: 0;
  opacity: 0;
  mask-image: linear-gradient(#000 82%, transparent);
  transition: opacity 600ms ease;
}

.shown {
  opacity: 1 !important;
}

.summary {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  margin: 0;
  padding: 0 32px;
  color: var(--h-muted);
  text-align: center;
}

.server {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 12px;
  font-size: 13px;
  line-height: 20px;
  color: var(--h-ink);
  white-space: nowrap;
  opacity: 0;
  transition: opacity 600ms ease;
}

/* Without the scene there is nothing to hang it on. */
.server.flat {
  inset: 14px 20px auto auto;
}

.switch {
  --tone: var(--h-green);

  position: relative;
  width: 40px;
  height: 22px;
  background: color-mix(in srgb, var(--tone) 26%, #0c0c0f);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 60%, transparent);
  transition:
    background-color 200ms ease,
    box-shadow 200ms ease;
}

.switch[aria-checked='false'] {
  --tone: var(--h-red);
}

/* A finger-sized target around the small switch. */
.switch::before {
  content: '';
  position: absolute;
  inset: -11px -10px;
}

.switch i {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  background: var(--tone);
  transform: translateX(18px);
  transform-origin: right;
  transition:
    transform 260ms cubic-bezier(0.32, 0.72, 0, 1),
    background-color 200ms ease;
}

.switch[aria-checked='false'] i {
  transform: none;
  transform-origin: left;
}

/* The knob stretches under the finger. */
.switch:not(:disabled):active i {
  transform: translateX(18px) scaleX(1.3);
}

.switch[aria-checked='false']:not(:disabled):active i {
  transform: scaleX(1.3);
}

.switch:focus-visible {
  outline: 2px solid var(--h-accent);
  outline-offset: 3px;
}

/* In the recording it only shows what happens. */
.switch:disabled {
  cursor: default;
}

@container live (width < 560px) {
  .stage {
    height: 440px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .switch i {
    transition-property: background-color;
  }
}
</style>
