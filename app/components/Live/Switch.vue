<script setup lang="ts">
defineProps<{ label: string; on: boolean; disabled: boolean }>();
const emit = defineEmits<{ toggle: [on: boolean] }>();
const id = useId();
</script>

<template>
  <div class="control">
    <span :id="id">{{ label }}</span>
    <button
      type="button"
      role="switch"
      class="switch"
      :aria-labelledby="id"
      :aria-checked="on"
      :disabled="disabled"
      @click="emit('toggle', !on)"
    >
      <i />
    </button>
  </div>
</template>

<style scoped>
.control {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  line-height: 20px;
  color: var(--h-ink);
  white-space: nowrap;
}

.switch {
  --tone: var(--h-green);

  position: relative;
  width: 40px;
  height: 22px;
  background: color-mix(in srgb, var(--tone) 26%, #0c0c0f);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 60%, transparent);
  transition:
    background-color 200ms ease,
    box-shadow 200ms ease;
}

.switch[aria-checked='false'] {
  --tone: var(--h-red);
}

/* A finger-sized target around the small switch. */
.switch::before {
  content: '';
  position: absolute;
  inset: -11px -10px;
}

.switch i {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  background: var(--tone);
  transform: translateX(18px);
  transform-origin: right;
  transition:
    transform 260ms cubic-bezier(0.32, 0.72, 0, 1),
    background-color 200ms ease;
}

.switch[aria-checked='false'] i {
  transform: none;
  transform-origin: left;
}

/* The knob stretches under the finger. */
.switch:not(:disabled):active i {
  transform: translateX(18px) scaleX(1.3);
}

.switch[aria-checked='false']:not(:disabled):active i {
  transform: scaleX(1.3);
}

.switch:focus-visible {
  outline: 2px solid var(--h-accent);
  outline-offset: 3px;
}

/* In the recording it only shows what happens. */
.switch:disabled {
  cursor: default;
}

@media (prefers-reduced-motion: reduce) {
  .switch i {
    transition-property: background-color;
  }
}
</style>
