<script setup lang="ts">
/** A name over something on the stage. Picks it for what comes next, unless it is `fixed`. */
withDefaults(defineProps<{ name: string; verb?: string; on?: boolean; disabled?: boolean; fixed?: boolean }>(), {
  verb: 'Send as',
});
defineEmits<{ pick: [] }>();
</script>

<template>
  <span v-if="fixed" class="chip">{{ name }}</span>
  <button
    v-else
    type="button"
    class="chip"
    :class="{ on }"
    :aria-pressed="on"
    :aria-label="`${verb} ${name}`"
    :disabled="disabled"
    @click="$emit('pick')"
  >
    {{ name }}
  </button>
</template>

<style scoped>
.chip {
  position: relative;
  display: block;
  padding: 1px 7px;
  font-size: 12px;
  line-height: 18px;
  color: var(--h-muted);
  background: rgb(6 6 8 / 0.72);
  transition:
    color 160ms ease,
    background-color 160ms ease,
    transform 120ms ease;
}

/* A finger-sized target around the small chip. */
button.chip::before {
  content: '';
  position: absolute;
  inset: -10px -6px;
}

.chip.on {
  color: #fff;
  background: color-mix(in srgb, var(--h-accent) 46%, #060608);
}

button.chip:not(:disabled):active {
  transform: scale(0.96);
}

.chip:focus-visible {
  outline: 2px solid var(--h-accent);
  outline-offset: 2px;
}

.chip:disabled {
  cursor: default;
}

@media (hover: hover) and (pointer: fine) {
  button.chip:not(:disabled, .on):hover {
    color: var(--h-ink);
  }
}
</style>
