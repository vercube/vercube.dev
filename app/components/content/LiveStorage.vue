<script setup lang="ts">
import listing from '~~/demos/storage/Notes.ts?listing';
import recording from '~~/demos/storage/recording.json';
import type { MountName, StorageEvent } from '~~/demos/storage/events';

// One app with two storages. A restart ends its process, and what is left afterwards is what the storage kept.
const { state, caption, hot, dispatch, reset } = useStorageScene();
const load = async () => (await import('~/utils/stage/storage')).createStorageStage;

const summary = computed(() => {
  const { app, keys } = state.value;
  return `The app is ${app === 'on' ? 'running' : app}. ${keys.cache.length} notes in memory, ${keys.files.length} in files.`;
});

const mounts: MountName[] = ['cache', 'files'];
</script>

<template>
  <LiveDemo
    name="storage"
    label="Live demo of the Storage module"
    :listing="listing"
    :marks="[
      { name: 'cache', text: `name: 'cache'`, count: 1, tone: 'red' },
      { name: 'files', text: `name: 'files'`, count: 1, tone: 'accent' },
      { name: 'save', text: 'setItem', count: 1, tone: 'accent' },
      { name: 'read', text: 'getItem', count: 1, tone: 'accent' },
    ]"
    :hot="hot"
    :caption="caption"
    hint="Pick a storage and save a few notes, then restart the app."
    :recording="recording"
    @event="dispatch($event as StorageEvent)"
    @reset="reset"
  >
    <template #stage="{ live, ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template v-for="(mount, i) in mounts" :key="mount" #[`anchor-${i}`]>
          <LiveChip :name="mount" verb="Use" :on="state.mount === mount" :disabled="!live" @pick="state.mount = mount" />
        </template>
      </LiveStage>
    </template>
    <template #controls="{ ask }">
      <button type="button" class="btn primary" @click="ask('POST', '/save', { mount: state.mount })">Save</button>
      <button type="button" class="btn" @click="ask('POST', '/read', { mount: state.mount })">Read</button>
      <button type="button" class="btn" :disabled="state.app !== 'on'" @click="ask('POST', '/restart')">Restart app</button>
    </template>
  </LiveDemo>
</template>
