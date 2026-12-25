<script setup lang="ts" generic="State">
import type { StageOptions } from '~/utils/stage/world';

/** What a stage of utils/stage gives back. */
interface Scene {
  update: (state: State) => void;
  resize: () => void;
  look: (x: number, y: number) => void;
  play: () => void;
  pause: () => void;
  dispose: () => void;
}

const props = defineProps<{
  /** Loads three.js and the scene. Called once the stage comes near the viewport. */
  load: () => Promise<(canvas: HTMLCanvasElement, options: StageOptions) => Scene>;
  state: State;
  /** The same in words, for who cannot see it. */
  summary: string;
}>();
const emit = defineEmits<{ ready: [] }>();

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const anchors = ref<{ x: number; y: number }[]>();
/** Without WebGL the summary is all there is to show. */
const flat = ref(false);

let scene: Scene | undefined;
let resizer: ResizeObserver | undefined;
let viewer: IntersectionObserver | undefined;
let gone = false;

watch(
  () => props.state,
  (next) => scene?.update(next),
  { deep: true },
);

async function build() {
  try {
    const [create] = await Promise.all([props.load(), document.fonts.load('500 88px Geist')]);
    if (gone) return;
    scene = create(canvas.value!, {
      still: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onAnchors: (points) => (anchors.value = points),
    });
  } catch {
    flat.value = true;
    emit('ready');
    return;
  }
  scene.update(props.state);
  scene.resize();
  resizer = new ResizeObserver(() => scene!.resize());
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
      if (bottom > 0 && top < innerHeight) scene?.play();
      else scene?.pause();
    },
    { rootMargin: '300px 0px', threshold: [0, 0.2, 0.4] },
  );
  viewer.observe(root.value!);
});

onBeforeUnmount(() => {
  gone = true;
  viewer?.disconnect();
  resizer?.disconnect();
  scene?.dispose();
});

function look(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return;
  const { left, top, width, height } = root.value!.getBoundingClientRect();
  scene?.look(((event.clientX - left) / width) * 2 - 1, ((event.clientY - top) / height) * 2 - 1);
}

/** By the number in the slot's name: the order of $slots is not that of the template. */
const place = (name: string) => {
  const point = anchors.value?.[Number(name.replace('anchor-', ''))];
  return point && { transform: `translate(${point.x}px, ${point.y}px) translateY(-100%)` };
};
defineSlots<Record<string, () => unknown>>();
</script>

<template>
  <div ref="root" class="stage" @pointermove="look" @pointerleave="scene?.look(0, 0)">
    <canvas v-show="!flat" ref="canvas" :class="{ shown: anchors }" role="img" :aria-label="summary" />
    <p v-if="flat" class="summary">{{ summary }}</p>
    <div class="anchors" :class="{ shown: anchors || flat, flat }">
      <div v-for="(_, name) in $slots" :key="name" class="anchor" :style="place(String(name))">
        <slot :name="name" />
      </div>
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

.anchors {
  opacity: 0;
  transition: opacity 600ms ease;
}

canvas.shown,
.anchors.shown {
  opacity: 1;
}

.anchor {
  position: absolute;
  top: 0;
  left: 0;
  padding-bottom: 12px;
}

/* Without the scene there is nothing to hang them on. */
.flat {
  position: absolute;
  top: 14px;
  right: 20px;
  display: grid;
  gap: 8px;
  justify-items: end;
}

.flat .anchor {
  position: static;
  padding: 0;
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

@container live (width < 560px) {
  .stage {
    height: 440px;
  }
}
</style>
