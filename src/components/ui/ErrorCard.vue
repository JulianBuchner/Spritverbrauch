<script setup lang="ts">
import { RefreshCw, TriangleAlert } from 'lucide-vue-next'
import { strings } from '../../strings'

// Error card with retry instead of an empty page (SPEC-v2 9.0).
defineProps<{ message: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="card error-card" role="alert">
    <TriangleAlert :size="20" class="error-icon" />
    <p class="error-text">{{ message }}</p>
    <button type="button" class="btn" @click="$emit('retry')">
      <RefreshCw :size="16" />
      {{ strings.retry }}
    </button>
  </div>
</template>

<style scoped>
.error-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
}

.error-icon {
  color: var(--danger);
  flex: none;
}

.error-text {
  flex: 1 1 200px;
  color: var(--ink-2);
}
</style>
