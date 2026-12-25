<script setup lang="ts">
import listing from '~~/demos/ratelimit/AuthController.ts?listing';
import recording from '~~/demos/ratelimit/recording.json';
import type { LimitEvent } from '~~/demos/ratelimit/events';

// Both algorithms on the same requests. Only a recording until @vercube/ratelimit is on npm.
const { state, caption, hot, dispatch, reset } = useLimitScene();
const load = async () => (await import('~/utils/stage/limits')).createLimitStage;

const summary = computed(() => {
  const { fixed, sliding } = state.value.passed;
  return `Requests let through in the last five seconds: ${fixed} by the fixed window, ${sliding} by the sliding window.`;
});
</script>

<template>
  <LiveDemo
    name="ratelimit"
    label="Demo of the fixed and the sliding window"
    :listing="listing"
    :marks="[
      { name: 'fixed', text: `window: '10s' }`, count: 1, tone: 'accent' },
      { name: 'sliding', text: `algorithm: 'sliding'`, count: 1, tone: 'accent' },
    ]"
    :hot="hot"
    :caption="caption"
    hint=""
    :recording="recording"
    recorded
    @event="dispatch($event as LimitEvent)"
    @reset="reset"
  >
    <template #stage="{ ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template #anchor-0><span class="tag">Let through in 5 s</span></template>
      </LiveStage>
    </template>
    <template #note
      >The same requests against two limits. The ring is the window, the lamps are what is left of the limit.</template
    >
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
