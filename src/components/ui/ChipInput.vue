<script setup lang="ts">
/**
 * Several names as chips with suggestions, like tags or people. Builds on Combobox.vue: Enter (the
 * highlighted suggestion, else the typed text), a comma or picking a suggestion makes a chip.
 * Backspace in the empty input removes the last one. Leaving the field takes what is typed too, so
 * a name is never lost when the form is saved. Names already chosen (by `normalizeName`) are neither
 * added again nor suggested.
 *
 *   <ChipInput v-model="tags" :options="tagOptions" :placeholder="…" />
 *   <ChipInput v-model="people" :fetch="suggestions" :max-items="20" autocapitalize="words" />
 */
import { computed, nextTick, ref, useId } from 'vue'
import { t } from '@/i18n'
import { cleanName, normalizeName } from '@/lib/text'
import Combobox from './Combobox.vue'
import AppIcon from './AppIcon.vue'
import type { ComboOption } from './combobox'

const props = withDefaults(
  defineProps<{
    modelValue: string[]
    id?: string
    placeholder?: string
    /** Max length of one name. */
    maxlength?: number
    /** Max number of chips. */
    maxItems?: number
    disabled?: boolean
    options?: readonly ComboOption[]
    fetch?: (q: string, signal: AbortSignal) => Promise<ComboOption[]>
    minChars?: number
    autocapitalize?: 'sentences' | 'words'
    ariaLabel?: string
  }>(),
  {
    id: undefined,
    placeholder: undefined,
    maxlength: undefined,
    maxItems: Infinity,
    options: undefined,
    fetch: undefined,
    minChars: 1,
    autocapitalize: 'sentences',
    ariaLabel: undefined,
  },
)

const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const uid = useId()
const inputId = computed(() => props.id ?? `chips-${uid}`)
const draft = ref('')
const combo = ref<InstanceType<typeof Combobox> | null>(null)

const keys = computed(() => props.modelValue.map((n) => normalizeName(n)))
const full = computed(() => props.modelValue.length >= props.maxItems)

/**
 * List emitted in the current tick. A pasted "A, B, C" commits three names in
 * one tick, before the parent's v-model has updated `modelValue`; building
 * every update from the prop would keep only the last name.
 */
let pending: string[] | null = null

function current(): string[] {
  return pending ?? props.modelValue
}

function update(next: string[]) {
  pending = next
  emit('update:modelValue', next)
  void nextTick(() => {
    pending = null
  })
}

function add(raw: string) {
  const name = cleanName(raw)
  const key = normalizeName(name)
  draft.value = ''
  const list = current()
  if (!name || !key || list.length >= props.maxItems) return
  if (list.some((n) => normalizeName(n) === key)) return
  update([...list, name])
}

function onCommit(text: string, option: ComboOption | null) {
  add(option?.label ?? text)
}

function remove(index: number) {
  const next = current().slice()
  next.splice(index, 1)
  update(next)
  combo.value?.focus()
}

function removeLast() {
  const list = current()
  if (list.length) remove(list.length - 1)
}

function onBlur() {
  if (draft.value.trim()) add(draft.value)
}

function focusInput() {
  combo.value?.focus()
}
</script>

<template>
  <div class="chip-input" :class="{ disabled }" @click.self="focusInput">
    <ul v-if="modelValue.length" class="chip-input-chips" role="list">
      <li v-for="(name, i) in modelValue" :key="`${i}:${name}`" class="chip-input-chip">
        <span class="chip-input-name">{{ name }}</span>
        <button
          type="button"
          class="chip-input-remove"
          :disabled="disabled"
          :aria-label="t('chips.remove', { name })"
          @click="remove(i)"
        >
          <AppIcon name="close" :size="16" />
        </button>
      </li>
    </ul>
    <Combobox
      :id="inputId"
      ref="combo"
      v-model="draft"
      class="chip-input-combo"
      input-class="chip-input-field"
      :placeholder="full ? undefined : placeholder"
      :maxlength="maxlength"
      :disabled="disabled || full"
      :options="options"
      :fetch="fetch"
      :min-chars="minChars"
      :exclude-keys="keys"
      :aria-label="ariaLabel"
      :autocapitalize="autocapitalize"
      commit-on-comma
      @commit="onCommit"
      @backspace-empty="removeLast"
      @blur="onBlur"
    />
  </div>
</template>

<style scoped>
.chip-input {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.chip-input-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.chip-input-chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  min-height: 36px;
  padding: 0 4px 0 12px;
  border-radius: var(--radius-pill);
  background: var(--accent-soft);
  color: var(--text);
  font-size: var(--fs-md);
  font-weight: 600;
}

.chip-input-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.chip-input-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 36px;
  border: 0;
  border-radius: var(--radius-pill);
  background: transparent;
  color: inherit;
}

@media (pointer: coarse) {
  .chip-input-chip {
    min-height: var(--touch);
  }

  .chip-input-remove {
    width: var(--touch);
    height: var(--touch);
  }
}

.chip-input-remove:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 0;
}

@media (hover: hover) {
  .chip-input-remove:hover {
    background: var(--hover);
  }
}

.chip-input.disabled {
  opacity: 0.6;
}
</style>
