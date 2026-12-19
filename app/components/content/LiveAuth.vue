<script setup lang="ts">
import listing from '~~/demos/auth/AccountController.ts?listing';
import recording from '~~/demos/auth/recording.json';
import type { AuthEvent, VisitorName } from '~~/demos/auth/events';

// Three clients and three routes. Every visit is a request to the app, and the provider below decides.
const { state, caption, hot, dispatch, reset } = useAuthScene();
const load = async () => (await import('~/utils/stage/auth')).createAuthStage;

const summary = computed(() => {
  const last = state.value.visits.at(-1);
  return `Three routes: /news is open, /profile needs a token, /admin needs the admin role. ${
    last ? `${last.name} asked for ${last.path} and got ${last.status}.` : ''
  }`;
});

const names: VisitorName[] = ['Guest', 'Ada', 'Grace'];
const paths = ['/news', '/profile', '/admin'];
</script>

<template>
  <LiveDemo
    name="auth"
    label="Live demo of the Auth module"
    :listing="listing"
    :marks="[
      { name: 'token', text: 'if (!user)', count: 1, tone: 'red' },
      { name: 'role', text: 'return missing', count: 1, tone: 'red' },
      { name: 'user', text: 'return missing', count: 1, tone: 'accent' },
    ]"
    :hot="hot"
    :caption="caption"
    hint="Pick who asks, then a route. Grace is an admin."
    :recording="recording"
    @event="dispatch($event as AuthEvent)"
    @reset="reset"
  >
    <template #stage="{ live, ready }">
      <LiveStage :load="load" :state="state" :summary="summary" @ready="ready">
        <template v-for="(name, i) in names" :key="name" #[`anchor-${i}`]>
          <LiveChip :name="name" :on="state.sender === name" :disabled="!live" @pick="state.sender = name" />
        </template>
      </LiveStage>
    </template>
    <template #controls="{ ask }">
      <button
        v-for="path in paths"
        :key="path"
        type="button"
        class="btn"
        :aria-label="`GET ${path}`"
        @click="ask('POST', '/visit', { name: state.sender, path })"
      >
        {{ path }}
      </button>
    </template>
  </LiveDemo>
</template>
