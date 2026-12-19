<script setup lang="ts">
import listing from '~~/demos/middlewares/OrdersController.ts?listing';
import recording from '~~/demos/middlewares/recording.json';
import type { MiddlewareEvent, OrderMethod } from '~~/demos/middlewares/events';

// Three middlewares in front of two routes. Every parcel on the stage is a request to the app, and each station it
// stops at is a method of the listing that ran for it.
const { state, caption, hot, dispatch, reset } = usePipeScene();
const load = async () => (await import('~/utils/stage/pipe')).createPipeStage;

const summary = computed(
  () =>
    `Requests pass Audit, Timer and ApiKey before the handler, and Timer again after it. ${state.value.handled} reached the handler, Audit logged ${state.value.logged}.`,
);

const methods: OrderMethod[] = ['GET', 'POST'];
/** By the anchor each stands over. */
const stations = {
  'anchor-1': 'Audit',
  'anchor-2': 'Timer',
  'anchor-3': 'ApiKey',
  'anchor-4': 'Handler',
  'anchor-5': 'Timer',
};
const marks = [
  { name: 'clock', text: 'started.set', count: 1, tone: 'accent' },
  { name: 'took', text: 'response.headers.set', count: 1, tone: 'amber' },
  { name: 'key', text: 'throw new UnauthorizedError', count: 1, tone: 'red' },
  { name: 'list', text: 'return orders;', count: 1, tone: 'accent' },
  { name: 'priority', text: '@Middleware(Audit', count: 1, tone: 'accent' },
  { name: 'create', text: 'return { count', count: 1, tone: 'accent' },
] as const;
</script>

<template>
  <LiveDemo
    name="middlewares"
    label="Live demo of middlewares"
    :listing="listing"
    :marks="[...marks]"
    :hot="hot"
    :caption="caption"
    hint="Send a request, then switch the API key off and send another. POST is logged either way."
    :recording="recording"
    @event="dispatch($event as MiddlewareEvent)"
    @reset="reset"
  >
    <template #stage="{ ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template v-for="(name, slot) in stations" :key="slot" #[slot]>
          <span class="tag">{{ name }}</span>
        </template>
        <template #anchor-6>
          <span v-if="state.took" class="tag">x-took: {{ state.took }}</span>
        </template>
      </LiveStage>
    </template>
    <template #controls="{ ask }">
      <button
        v-for="(method, i) in methods"
        :key="method"
        type="button"
        class="btn"
        :class="{ primary: !i }"
        @click="ask('POST', '/send', { method, key: state.key })"
      >
        {{ method }} /orders
      </button>
      <LiveSwitch class="key" label="API key" :on="state.key" :disabled="false" @toggle="state.key = $event" />
    </template>
  </LiveDemo>
</template>

<style scoped>
.key {
  margin-left: 10px;
}

.tag {
  display: block;
  font-size: 12px;
  line-height: 18px;
  color: var(--h-muted);
  white-space: nowrap;
}
</style>
