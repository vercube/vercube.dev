<script setup lang="ts">
import recording from '~~/demos/validation/recording.json';
import listing from '~~/demos/validation/UsersController.ts?listing';
import { BAD, GOOD } from '~/composables/useSchemaScene';
import type { Draft, ValidationEvent } from '~~/demos/validation/events';

// A route with a schema on its body. Every tray on the stage is a request to it, and the lights over the schema are
// what the app answered about each field.
const { state, caption, hot, dispatch, reset } = useSchemaScene();
const load = async () => (await import('~/utils/stage/schema')).createSchemaStage;

const summary = computed(
  () =>
    `A body is checked by the schema before the handler runs. Got through: ${state.value.created}. Refused with 400: ${state.value.refused}.`,
);

const marks = [
  { name: 'name', text: 'name: z.', count: 1, tone: 'red' },
  { name: 'email', text: 'email: z.', count: 1, tone: 'red' },
  { name: 'age', text: 'age: z.', count: 1, tone: 'red' },
  { name: 'role', text: 'role: z.', count: 1, tone: 'accent' },
  { name: 'handler', text: 'return { id', count: 1, tone: 'accent' },
] as const;

/** By the anchor each stands over. */
const lamps = { 'anchor-0': 'name', 'anchor-1': 'email', 'anchor-2': 'age', 'anchor-3': 'role' };
const fields = Object.keys(GOOD) as (keyof Draft)[];

/** Puts the other value into a field of the next body: the one the schema refuses, or the one it lets through. */
function flip(field: keyof Draft) {
  const next = state.value.draft[field] === GOOD[field] ? BAD : GOOD;
  state.value.draft = { ...state.value.draft, [field]: next[field] };
}
</script>

<template>
  <LiveDemo
    name="validation"
    label="Live demo of validation"
    :listing="listing"
    :marks="[...marks]"
    :hot="hot"
    :caption="caption"
    hint="Send the body as it is. Then change a field and send it again."
    :recording="recording"
    @event="dispatch($event as ValidationEvent)"
    @reset="reset"
  >
    <template #stage="{ ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template v-for="(name, slot) in lamps" :key="slot" #[slot]>
          <span class="tag">{{ name }}</span>
        </template>
      </LiveStage>
    </template>
    <template #controls="{ ask }">
      <button type="button" class="btn primary" @click="ask('POST', '/send', state.draft)">Send</button>
      <button
        v-for="field in fields"
        :key="field"
        type="button"
        class="btn field"
        :class="{ off: state.draft[field] !== GOOD[field] }"
        :aria-label="`Change ${field}`"
        @click="flip(field)"
      >
        {{ field }}: {{ JSON.stringify(state.draft[field]) }}
      </button>
    </template>
  </LiveDemo>
</template>

<style scoped>
.tag {
  display: block;
  font-size: 11px;
  line-height: 16px;
  color: var(--h-muted);
  white-space: nowrap;
}

.field {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 12px;
}

.field.off {
  color: var(--h-red);
}
</style>
