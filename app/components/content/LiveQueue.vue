<script setup lang="ts">
import source from '~~/demos/queue/EmailConsumer.ts?raw';
import recording from '~~/demos/queue/recording.json';
import { canRunLive, LIVE_STEPS, useLiveApp } from '~/composables/useLiveApp';
import type { QueueEvent } from '~~/demos/queue/events';

// The queue module at work. The consumer below runs in a container in this tab and every move on the stage
// is an event of its queue. Until it is started, the events of an earlier run are played back.
const { phase, step, bytes, start, request } = useLiveApp('queue');
const scene = useQueueScene();
const { tiles, up, delivered, failed, caption, hot } = scene;

const live = computed(() => phase.value === 'live');
const supported = ref(true);

// ── The code, without its imports ──
const code = source.slice(source.indexOf('const Mail')).trimEnd();
const { data: blocks } = useCodeBlocks('live-queue', { consumer: `\`\`\`ts\n${code}\n\`\`\`` });
const lines = code.split('\n');
const lineOf = (text: string) => lines.findIndex((line) => line.includes(text));
const marks = [
  { name: 'schema', line: lineOf('schema: Mail'), count: 1 },
  { name: 'retry', line: lineOf('attempts:'), count: 2 },
  { name: 'send', line: lineOf('gMailer.send'), count: 1 },
] as const;

// ── Recording ──
const root = ref<HTMLElement | null>(null);
const paused = ref(false);
const visible = ref(false);
let playback: ReturnType<typeof setTimeout>[] = [];

function stopPlayback() {
  for (const timer of playback) clearTimeout(timer);
  playback = [];
}

function play() {
  stopPlayback();
  scene.reset();
  const events = recording as { t: number; event: QueueEvent }[];
  playback = events.map(({ t, event }) => setTimeout(() => scene.dispatch(event), t));
  playback.push(setTimeout(play, events.at(-1)!.t + 4200));
}

const playing = computed(() => visible.value && !paused.value && ['idle', 'failed'].includes(phase.value));
watch(playing, (on) => {
  if (on) play();
  else stopPlayback();
});

let observer: IntersectionObserver | undefined;
onMounted(() => {
  supported.value = canRunLive();
  paused.value = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  observer = new IntersectionObserver(([entry]) => (visible.value = !!entry?.isIntersecting), { threshold: 0.25 });
  observer.observe(root.value!);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  stopPlayback();
});

// ── Live ──
async function run() {
  stopPlayback();
  scene.reset();
  if (!(await start())) return;
  void follow();
}

async function follow() {
  try {
    const { body } = await request('GET', '/events');
    const reader = body!.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const complete = (rest + value).split('\n');
      rest = complete.pop()!;
      for (const line of complete) scene.dispatch(JSON.parse(line));
    }
  } catch {
    // The container was stopped, and its connections with it.
  }
}

const send = (count: number, to = 'ada@example.com') => void request('POST', '/mails', { to, count }).catch(() => {});
const toggle = (next: boolean) => void request('PUT', '/server', { up: next }).catch(() => {});

const megabytes = computed(() => (bytes.value / 1e6).toFixed(1));
const status = computed(() => {
  if (phase.value === 'starting') return 'Starting';
  if (phase.value === 'live') return 'Live in this tab';
  if (phase.value === 'stopped') return 'Stopped';
  return 'Recording';
});
const message = computed(() => {
  if (caption.value) return caption.value;
  if (live.value) return 'Send a mail, then switch the mail server off and send another.';
  return '';
});
</script>

<template>
  <section ref="root" class="live my-5" aria-label="Live demo of the queue module">
    <header class="bar">
      <span class="title mono">EmailConsumer.ts</span>
      <button
        v-if="status === 'Recording'"
        type="button"
        class="status"
        :aria-label="paused ? 'Play the recording' : 'Pause the recording'"
        @click="paused = !paused"
      >
        <UIcon :name="paused ? 'i-lucide-play' : 'i-lucide-pause'" class="icon" />
        Recording
      </button>
      <span v-else class="status" :class="{ on: live }" role="status"><i class="led" />{{ status }}</span>
    </header>

    <LiveQueueStage :tiles="tiles" :up="up" :delivered="delivered" :failed="failed" :interactive="live" @toggle="toggle" />

    <p class="caption" :aria-live="live ? 'polite' : 'off'">{{ message }}</p>

    <div class="controls">
      <template v-if="live">
        <button type="button" class="btn primary" @click="send(1)">Send a mail</button>
        <button type="button" class="btn" @click="send(6)">Send 6</button>
        <button type="button" class="btn" @click="send(1, 'nobody')">Bad address</button>
      </template>

      <ol v-else-if="phase === 'starting'" class="steps">
        <li v-for="(name, i) in LIVE_STEPS" :key="name" :class="{ done: i < step, now: i === step }">
          <i /><span>{{ name }}</span>
        </li>
        <li class="bytes mono">{{ megabytes }} MB</li>
      </ol>

      <template v-else-if="supported">
        <button type="button" class="btn primary" @click="run">
          {{ phase === 'idle' ? 'Run it live' : phase === 'failed' ? 'Try again' : 'Start again' }}
        </button>
        <p class="note">
          <template v-if="phase === 'failed'">The container did not start. The recording goes on.</template>
          <template v-else-if="phase === 'stopped'">The container stopped after 3 minutes without use.</template>
          <template v-else>Runs this consumer on Linux in your tab. Downloads about 40 MB the first time.</template>
        </p>
      </template>

      <p v-else class="note">This is a recording. Running it here needs a browser with WebAssembly JSPI.</p>
    </div>

    <div class="code">
      <div class="listing">
        <i
          v-for="mark in marks"
          :key="mark.name"
          class="mark"
          :class="[mark.name, { on: hot === mark.name }]"
          :style="{ '--line': mark.line, '--count': mark.count }"
        />
        <LazyMDCRenderer v-if="blocks" :body="blocks.consumer" hydrate-on-idle />
      </div>
    </div>
  </section>
</template>

<style scoped>
.live {
  container: live / inline-size;
  border: 1px solid var(--h-line);
  background: var(--h-panel);
}

.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 38px;
  padding: 0 6px 0 16px;
  border-bottom: 1px solid var(--h-line);
}

.title {
  font-size: 12px;
  color: var(--h-muted);
}

.status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  color: var(--h-muted);
}

button.status {
  transition:
    color 160ms ease,
    transform 120ms ease;
}

button.status:active {
  transform: scale(0.97);
}

.icon {
  width: 12px;
  height: 12px;
}

.led {
  width: 7px;
  height: 7px;
  background: #52525b;
  transition: background-color 200ms ease;
}

.status.on {
  color: var(--h-ink);
}

.on .led {
  background: var(--h-green);
}

.caption {
  min-height: 41px;
  margin: 0;
  padding: 10px 16px;
  border-top: 1px solid var(--h-line);
  font-size: 13px;
  line-height: 20px;
  color: var(--h-ink);
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-height: 61px;
  padding: 12px 16px;
  border-top: 1px solid var(--h-line);
}

.note {
  flex: 1 1 240px;
  margin: 0 0 0 6px;
  font-size: 13px;
  line-height: 18px;
  color: var(--h-muted);
}

.note:first-child {
  margin-left: 0;
}

.steps {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(4, minmax(0, 1fr)) 64px;
  gap: 8px;
  align-items: end;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
  line-height: 18px;
  color: var(--h-dim);
}

.steps li {
  margin: 0;
  padding: 0;
  transition: color 200ms ease;
}

.steps i {
  display: block;
  height: 2px;
  margin-bottom: 8px;
  background:
    linear-gradient(var(--h-accent), var(--h-accent)) 0 0 / 100% 100% no-repeat,
    var(--h-line);
  clip-path: inset(0 100% 0 0);
  transition: clip-path 300ms var(--ease);
}

.steps .done,
.steps .now {
  color: var(--h-ink);
}

.steps .done i {
  clip-path: inset(0);
}

.steps .now i {
  clip-path: inset(0);
  animation: breathe 1.1s ease-in-out infinite alternate;
}

.steps .bytes {
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.code {
  overflow-x: auto;
  padding: 16px 0;
  border-top: 1px solid var(--h-line);
  background: var(--h-bg);
  font-size: 12.5px;
  line-height: 21px;
}

.listing {
  position: relative;
  width: max-content;
  min-width: 100%;
  padding: 0 16px;
}

.mark {
  position: absolute;
  top: calc(var(--line) * 21px);
  left: 0;
  right: 0;
  height: calc(var(--count) * 21px);
  border-left: 2px solid var(--tone);
  background: color-mix(in srgb, var(--tone) 13%, transparent);
  opacity: 0;
  /* Lights up at once, fades out slowly: the eye gets there after the event. */
  transition: opacity 700ms ease;
}

.mark.on {
  opacity: 1;
  transition-duration: 120ms;
}

.schema {
  --tone: var(--h-red);
}

.retry {
  --tone: var(--h-amber);
}

.send {
  --tone: var(--h-accent);
}

/* Shiki's output, without the chrome code blocks have in prose. */
.listing :deep(.my-5) {
  margin-block: 0;
}

.listing :deep(pre) {
  position: relative;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent !important;
  font-family: 'Geist Mono', ui-monospace, monospace;
  font-size: inherit;
  line-height: inherit;
  white-space: pre;
}

.listing :deep(button) {
  display: none;
}

@keyframes breathe {
  from {
    opacity: 0.35;
  }
}

@media (hover: hover) and (pointer: fine) {
  button.status:hover {
    color: var(--h-ink);
  }
}

@container live (width < 600px) {
  /* Two lines, so that a longer sentence does not push the page. */
  .caption {
    min-height: 61px;
  }

  .note {
    margin-left: 0;
  }

  .steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .steps .bytes {
    display: none;
  }
}
</style>
