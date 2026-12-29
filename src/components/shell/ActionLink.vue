<script setup lang="ts">
/** Link or button for an action, without a look of its own. `act` comes before it happens. */
import { RouterLink } from 'vue-router'
import type { ActionEntry } from './action'

const props = defineProps<{ action: ActionEntry }>()
const emit = defineEmits<{ act: [] }>()

function onClick() {
  emit('act')
  if ('run' in props.action) props.action.run()
}
</script>

<template>
  <RouterLink v-if="'to' in action" :to="action.to" @click="onClick"><slot /></RouterLink>
  <button v-else type="button" @click="onClick"><slot /></button>
</template>
