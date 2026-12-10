<script setup lang="ts">
// Switch with label and optional hint below it.
defineProps<{ label: string; hint?: string }>()
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="toggle">
    <span class="toggle-text">
      <span>{{ label }}</span>
      <span v-if="hint" class="hint">{{ hint }}</span>
    </span>
    <input v-model="model" type="checkbox" role="switch" class="toggle-input" />
    <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb" /></span>
  </label>
</template>

<style scoped>
.toggle {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: var(--tap);
  cursor: pointer;
}

.toggle-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.toggle-input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
}

.toggle-track {
  flex: none;
  width: 40px;
  height: 24px;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--surface-3);
  transition: background 0.15s;
}

.toggle-thumb {
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--ink-2);
  transition: transform 0.15s;
}

.toggle-input:checked + .toggle-track {
  background: var(--accent);
}

.toggle-input:checked + .toggle-track .toggle-thumb {
  transform: translateX(16px);
  background: var(--on-accent);
}

.toggle-input:focus-visible + .toggle-track {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .toggle-track,
  .toggle-thumb {
    transition: none;
  }
}
</style>
