<script setup lang="ts">
import source from '~~/demos/queue/EmailConsumer.ts?raw';
import recording from '~~/demos/queue/recording.json';
import type { QueueEvent } from '~~/demos/queue/events';

// The queue module at work: every move on the stage is an event of the queue of the consumer below.
const { tiles, up, delivered, failed, caption, hot, dispatch, reset } = useQueueScene();
const state = computed(() => ({ tiles: tiles.value, up: up.value, delivered: delivered.value }));
const load = async () => (await import('~/utils/stage/queue')).createQueueStage;

const count = (place: string) => tiles.value.filter((tile) => tile.place.startsWith(place)).length;
const summary = computed(
  () =>
    `${count('waiting')} in the queue, ${count('slot')} at a worker, ${count('backoff')} waiting to retry, ` +
    `${delivered.value} delivered, ${failed.value} failed.`,
);
</script>

<template>
  <LiveDemo
    name="queue"
    label="Live demo of the queue module"
    :source="source"
    from="const Mail"
    :marks="[
      { name: 'schema', text: 'schema: Mail', count: 1, tone: 'red' },
      { name: 'retry', text: 'attempts:', count: 2, tone: 'amber' },
      { name: 'send', text: 'gMailer.send', count: 1, tone: 'accent' },
    ]"
    :hot="hot"
    :caption="caption"
    hint="Send a mail, then switch the mail server off and send another."
    :recording="recording"
    @event="dispatch($event as QueueEvent)"
    @reset="reset"
  >
    <template #stage="{ live, ask, ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template #anchor-0>
          <LiveSwitch label="Mail server" :on="up" :disabled="!live" @toggle="ask('PUT', '/server', { up: $event })" />
        </template>
      </LiveStage>
    </template>
    <template #controls="{ ask }">
      <button type="button" class="btn primary" @click="ask('POST', '/mails', { to: 'ada@example.com', count: 1 })">
        Send a mail
      </button>
      <button type="button" class="btn" @click="ask('POST', '/mails', { to: 'ada@example.com', count: 6 })">Send 6</button>
      <button type="button" class="btn" @click="ask('POST', '/mails', { to: 'nobody', count: 1 })">Bad address</button>
    </template>
  </LiveDemo>
</template>
