<script setup lang="ts">
import recording from '~~/demos/cache/recording.json';
import listing from '~~/demos/cache/UsersService.ts?listing';
import type { CacheEvent, UserName } from '~~/demos/cache/events';

// A cached method in front of a database that takes a second and a half. Every call on the stage is a call of it.
const { state, caption, hot, dispatch, reset } = useCacheScene();
const load = async () => (await import('~/utils/stage/cache')).createCacheStage;

const summary = computed(() => `${state.value.answers} calls answered, the database was asked ${state.value.queries} times.`);

const names: UserName[] = ['Ada', 'Linus', 'Grace'];
</script>

<template>
  <LiveDemo
    name="cache"
    label="Live demo of the Cache module"
    :listing="listing"
    :marks="[
      { name: 'cache', text: '@Cache(', count: 1, tone: 'accent' },
      { name: 'query', text: 'gDatabase.findUser', count: 1, tone: 'amber' },
      { name: 'invalidate', text: '.invalidate(', count: 1, tone: 'red' },
    ]"
    :hot="hot"
    :caption="caption"
    hint="Pick a user and get it twice. Then wait six seconds and get it again."
    :recording="recording"
    @event="dispatch($event as CacheEvent)"
    @reset="reset"
  >
    <template #stage="{ live, ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template v-for="(name, i) in names" :key="name" #[`anchor-${i}`]>
          <LiveChip :name="name" verb="Pick" :on="state.sender === name" :disabled="!live" @pick="state.sender = name" />
        </template>
        <template #anchor-3><span class="tag">Answers</span></template>
        <template #anchor-4><span class="tag">Queries</span></template>
      </LiveStage>
    </template>
    <template #controls="{ ask }">
      <button type="button" class="btn primary" @click="ask('POST', '/get', { name: state.sender, count: 1 })">Get</button>
      <button type="button" class="btn" @click="ask('POST', '/get', { name: state.sender, count: 5 })">Get 5 at once</button>
      <button type="button" class="btn" @click="ask('POST', '/update', { name: state.sender })">Update</button>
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
