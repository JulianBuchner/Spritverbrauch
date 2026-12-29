<script setup lang="ts">
/** Before an import replaces everything, and why a file cannot be imported (useBackup.ts). */
import BaseSheet from '@/components/ui/BaseSheet.vue'
import ConfirmSheet from '@/components/ui/ConfirmSheet.vue'
import { useBackup } from '@/composables/useBackup'
import { t, tn } from '@/i18n'

const { state, confirmImport } = useBackup()
</script>

<template>
  <ConfirmSheet
    :open="!!state.pending"
    :title="t('import.title')"
    :text="
      state.pending
        ? t('import.text', {
            cars: tn('settings.carCount', state.pending.stats.cars),
            entries: tn('log.entries', state.pending.stats.entries),
          })
        : ''
    "
    danger
    :confirm-label="t('import.confirm')"
    @close="state.pending = null"
    @confirm="confirmImport"
  />
  <BaseSheet :open="!!state.error" :title="t('importError.title')" @close="state.error = null">
    <p class="text-2">{{ state.error?.() }}</p>
    <template #footer>
      <button type="button" class="btn btn-primary" @click="state.error = null">
        {{ t('common.close') }}
      </button>
    </template>
  </BaseSheet>
</template>
