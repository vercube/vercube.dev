<script setup lang="ts">
import recording from '~~/demos/scheduler/recording.json';
import source from '~~/demos/scheduler/ReportJobs.ts?raw';
import type { ClusterEvent } from '~~/demos/scheduler/events';

// The scheduler on three replicas: each is a Node process of its own, and switching one off kills it.
const { state, caption, hot, dispatch, reset } = useClusterScene();
const load = async () => (await import('~/utils/stage/cluster')).createClusterStage;

const summary = computed(() => {
  const { replicas, lock, made } = state.value;
  const up = replicas.filter((replica) => replica.state === 'on').length;
  return `${up} of ${replicas.length} replicas up, ${lock.holder ? `replica ${lock.holder} holds the lock` : 'the lock is free'}, ${made} reports made.`;
});
</script>

<template>
  <LiveDemo
    name="scheduler"
    label="Live demo of the scheduler on three replicas"
    :source="source"
    from="export class"
    :marks="[
      { name: 'every', text: '@Every', count: 1, tone: 'accent' },
      { name: 'overlap', text: 'overlap:', count: 1, tone: 'red' },
      { name: 'lock', text: 'lockTtl:', count: 1, tone: 'amber' },
      { name: 'work', text: 'gReports.refresh', count: 1, tone: 'accent' },
    ]"
    :hot="hot"
    :caption="caption"
    hint="Three replicas are coming up. Switch one off while it works."
    :recording="recording"
    @event="dispatch($event as ClusterEvent)"
    @reset="reset"
  >
    <template #stage="{ live, ask, ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template v-for="(replica, i) in state.replicas" :key="replica.id" #[`anchor-${i}`]>
          <LiveSwitch
            :label="`Replica ${replica.id}`"
            :on="replica.state !== 'off'"
            :disabled="!live"
            @toggle="ask('PUT', '/replicas', { replica: replica.id, up: $event })"
          />
        </template>
      </LiveStage>
    </template>
    <template #controls="{ ask }">
      <button type="button" class="btn primary" @click="ask('POST', '/slow')">Make the next run slow</button>
      <p class="hint">Or switch off the replica that holds the lock.</p>
    </template>
  </LiveDemo>
</template>

<style scoped>
.hint {
  margin: 0 0 0 6px;
  font-size: 13px;
  line-height: 18px;
  color: var(--h-muted);
}
</style>
