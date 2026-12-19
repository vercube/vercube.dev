<script setup lang="ts">
import recording from '~~/demos/di/recording.json';
import listing from '~~/demos/di/Services.ts?listing';
import type { ContainerEvent } from '~~/demos/di/events';

// Every press builds a container with the bindings below and resolves the three services from it.
const { state, caption, hot, dispatch, reset } = useContainerScene();
const load = async () => (await import('~/utils/stage/container')).createContainerStage;

const count = computed(() => state.value.steps.filter((step) => 'database' in step && !('into' in step)).length);
const summary = computed(
  () => `Users, Orders and Reports ask for a Database. They have ${count.value} of them, each a ${state.value.driver}.`,
);
const other = computed(() => (state.value.driver === 'PostgresDatabase' ? 'MemoryDatabase' : 'PostgresDatabase'));
</script>

<template>
  <LiveDemo
    name="di"
    label="Live demo of the container"
    :listing="listing"
    :marks="[
      { name: 'inject', text: '@Inject(Database)', count: 1, tone: 'accent' },
      { name: 'singleton', text: `lifetime === 'singleton'`, count: 1, tone: 'accent' },
      { name: 'transient', text: 'bindTransient', count: 1, tone: 'accent' },
      { name: 'driver', text: 'export function bindServices', count: 1, tone: 'amber' },
    ]"
    :hot="hot"
    :caption="caption"
    hint="Bind the database either way, then swap the class behind it."
    :recording="recording"
    @event="dispatch($event as ContainerEvent)"
    @reset="reset"
  >
    <template #stage="{ ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template #anchor-0><span class="tag">Databases</span></template>
      </LiveStage>
    </template>
    <template #controls="{ ask }">
      <button type="button" class="btn primary" @click="ask('POST', '/build', { lifetime: 'singleton', driver: state.driver })">
        Singleton
      </button>
      <button type="button" class="btn" @click="ask('POST', '/build', { lifetime: 'transient', driver: state.driver })">
        Transient
      </button>
      <button type="button" class="btn" @click="ask('POST', '/build', { lifetime: state.lifetime, driver: other })">
        Swap class
      </button>
    </template>
  </LiveDemo>
</template>

<style scoped>
.tag {
  display: block;
  font-size: 12px;
  line-height: 18px;
  color: var(--h-muted);
}
</style>
