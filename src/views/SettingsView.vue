<script setup lang="ts">
/** Settings: those of every app, the cars, the data as a file, and what belongs to the prices. Narrow and centred. */
import { computed } from 'vue'
import AppSettings from '@/components/settings/AppSettings.vue'
import CarSettings from '@/components/settings/CarSettings.vue'
import PriceSettings from '@/components/settings/PriceSettings.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BoxCard from '@/components/ui/BoxCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useBackup } from '@/composables/useBackup'
import { t, tn } from '@/i18n'
import { timestamp } from '@/lib/format'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const { startExport, startImport } = useBackup()

const count = computed(() =>
  t('settings.dataCount', {
    cars: tn('settings.carCount', store.database.cars.length),
    entries: tn('log.entries', store.database.entries.length),
  }),
)
const lastExport = computed(() => {
  const { lastExportedAt } = store.settings
  return lastExportedAt
    ? t('settings.lastExport', { when: timestamp(lastExportedAt) })
    : t('settings.neverExported')
})
</script>

<template>
  <div class="page page-narrow settings">
    <PageHeader :title="t('settings.title')" />
    <BoxCard :title="t('settings.appearance')">
      <AppSettings />
    </BoxCard>
    <CarSettings />
    <BoxCard :title="t('settings.data')" :subtitle="count">
      <p class="muted small">{{ lastExport }}</p>
      <div class="row-wrap">
        <button type="button" class="btn" @click="startExport">
          <AppIcon name="download" />
          {{ t('settings.export') }}
        </button>
        <button type="button" class="btn" @click="startImport">
          <AppIcon name="upload" />
          {{ t('settings.import') }}
        </button>
      </div>
    </BoxCard>
    <PriceSettings />
  </div>
</template>

<style scoped>
.settings {
  gap: var(--space-4);
}
</style>
