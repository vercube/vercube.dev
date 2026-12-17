<script setup lang="ts">
// A task to hand to a coding agent: the text, and a button that copies it.
const props = withDefaults(defineProps<{ task: string; title: string; description?: string; label?: string }>(), {
  label: 'Copy agent task',
});

const text = computed(() => props.task.trim());
const copied = ref(false);

async function copy() {
  try {
    await navigator.clipboard.writeText(text.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1600);
  } catch {
    // Clipboard unavailable (insecure context); the task is on screen and can be selected.
  }
}
</script>

<template>
  <section class="agent-task my-5" :aria-label="title">
    <div class="head">
      <p class="title">{{ title }}</p>
      <button type="button" class="btn primary copy" @click="copy">
        <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="icon" aria-hidden="true" />
        <span aria-live="polite">{{ copied ? 'Copied' : label }}</span>
      </button>
    </div>
    <p v-if="description" class="lead">{{ description }}</p>
    <pre class="task mono">{{ text }}</pre>
  </section>
</template>

<style scoped>
.agent-task {
  padding: 20px;
  border: 1px solid var(--h-line);
  background: var(--h-panel);
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--h-ink);
}

.copy {
  flex: 0 0 auto;
}

.icon {
  width: 14px;
  height: 14px;
}

.lead {
  margin: 10px 0 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--h-muted);
}

.task {
  margin: 16px 0 0;
  padding: 14px 16px;
  border: 1px solid var(--h-line-soft);
  background: var(--h-bg);
  font-size: 13px;
  line-height: 1.7;
  color: var(--h-ink);
  /* a paragraph of instructions, not code: it wraps */
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

@media (max-width: 480px) {
  .agent-task {
    padding: 16px;
  }

  .copy {
    width: 100%;
    justify-content: center;
  }
}
</style>
