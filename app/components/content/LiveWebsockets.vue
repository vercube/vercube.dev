<script setup lang="ts">
import listing from '~~/demos/websockets/ChatGateway.ts?listing';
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
    :listing="listing"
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
          <LiveChip :name="name" :on="state.sender === name" :disabled="!live" @pick="state.sender = name" />
        </template>
        <template #anchor-6><LiveChip name="Guest" fixed /></template>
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
