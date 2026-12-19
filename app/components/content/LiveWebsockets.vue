<script setup lang="ts">
import source from '~~/demos/websockets/ChatGateway.ts?raw';
import recording from '~~/demos/websockets/recording.json';
import type { SocketEvent } from '~~/demos/websockets/events';

// The WebSocket module with seven clients, six of which get in. Each holds a socket of its own.
const { state, caption, hot, dispatch, reset } = useSocketScene();
const load = async () => (await import('~/utils/stage/sockets')).createSocketStage;

const summary = computed(() => {
  const rooms = [...new Set(state.value.people.map((person) => person.room))];
  const list = rooms.map((room) => {
    const names = state.value.people.filter((person) => person.room === room).map((person) => person.name);
    return `${names.join(', ')} in /rooms/${room}`;
  });
  return `${list.join('; ') || 'Nobody is connected yet'}. ${state.value.received} messages delivered.`;
});

/** Names by seat. Known ahead, so that the chips do not appear late. */
const names = ['Ada', 'Linus', 'Grace', 'Alan', 'Radia', 'Edsger'];
</script>

<template>
  <LiveDemo
    name="websockets"
    label="Live demo of the WebSocket module"
    :source="source"
    from="@Namespace"
    :marks="[
      { name: 'connect', text: 'query.token ===', count: 1, tone: 'red' },
      { name: 'message', text: `@Message({ event: 'message'`, count: 2, tone: 'accent' },
      { name: 'typing', text: `@Message({ event: 'typing'`, count: 2, tone: 'accent' },
      { name: 'ping', text: `@Message({ event: 'ping'`, count: 2, tone: 'accent' },
    ]"
    :hot="hot"
    :caption="caption"
    hint="Pick who sends, then send something."
    :recording="recording"
    @event="dispatch($event as SocketEvent)"
    @reset="reset"
  >
    <template #stage="{ live, ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template v-for="(name, i) in names" :key="name" #[`anchor-${i}`]>
          <button
            type="button"
            class="chip"
            :class="{ on: state.sender === name }"
            :aria-pressed="state.sender === name"
            :aria-label="`Send as ${name}`"
            :disabled="!live"
            @click="state.sender = name"
          >
            {{ name }}
          </button>
        </template>
        <template #anchor-6><span class="chip">Guest</span></template>
      </LiveStage>
    </template>
    <template #controls="{ ask }">
      <button type="button" class="btn primary" @click="ask('POST', '/send', { name: state.sender, event: 'message' })">
        Message
      </button>
      <button type="button" class="btn" @click="ask('POST', '/send', { name: state.sender, event: 'typing' })">Typing</button>
      <button type="button" class="btn" @click="ask('POST', '/send', { name: state.sender, event: 'ping' })">Ping</button>
      <button type="button" class="btn" @click="ask('POST', '/knock')">Wrong token</button>
    </template>
  </LiveDemo>
</template>

<style scoped>
.chip {
  position: relative;
  display: block;
  padding: 1px 7px;
  font-size: 12px;
  line-height: 18px;
  color: var(--h-muted);
  background: rgb(6 6 8 / 0.72);
  transition:
    color 160ms ease,
    background-color 160ms ease,
    transform 120ms ease;
}

/* A finger-sized target around the small chip. */
button.chip::before {
  content: '';
  position: absolute;
  inset: -10px -6px;
}

.chip.on {
  color: #fff;
  background: color-mix(in srgb, var(--h-accent) 46%, #060608);
}

button.chip:not(:disabled):active {
  transform: scale(0.96);
}

.chip:focus-visible {
  outline: 2px solid var(--h-accent);
  outline-offset: 2px;
}

.chip:disabled {
  cursor: default;
}

@media (hover: hover) and (pointer: fine) {
  button.chip:not(:disabled, .on):hover {
    color: var(--h-ink);
  }
}
</style>
