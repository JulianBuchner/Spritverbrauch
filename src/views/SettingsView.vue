<script setup lang="ts">
import { computed } from 'vue'
import { Download, Upload } from 'lucide-vue-next'
import { formatTimestamp } from '../domain/format'
import type { Settings } from '../domain/types'
import { useAppStore } from '../store/app'
import { useBackup } from '../composables/useBackup'
import { strings } from '../strings'
import PageLayout from '../components/shell/PageLayout.vue'
import UiSegmented from '../components/ui/UiSegmented.vue'
import AccentSetting from '../components/settings/AccentSetting.vue'
import PriceDataSettings from '../components/settings/PriceDataSettings.vue'
import pkg from '../../package.json'

// Settings (SPEC-v2 9.8): appearance, data, price data.
const store = useAppStore()
const { startExport, startImport } = useBackup()

const themeOptions: { value: Settings['themeMode']; label: string }[] = [
  { value: 'light', label: strings.themeModeLight },
  { value: 'dark', label: strings.themeModeDark },
  { value: 'system', label: strings.themeModeSystem },
]
const themeMode = computed({
  get: () => store.settings.themeMode,
  set: (mode) => store.setThemeMode(mode),
})

const lastExportText = computed(() => {
  const iso = store.settings.lastExportedAt
  return iso ? strings.lastExported(formatTimestamp(iso)) : strings.neverExported
})
</script>

<template>
  <PageLayout :title="strings.settingsTitle">
    <div class="page-body settings">
      <section class="card section">
        <h2>{{ strings.sectionAppearance }}</h2>
        <UiSegmented v-model="themeMode" :options="themeOptions" :label="strings.themeMode" class="theme" />
        <AccentSetting />
      </section>

      <section class="card section">
        <h2>{{ strings.sectionData }}</h2>
        <dl class="facts">
          <div>
            <dt>{{ strings.carCount }}</dt>
            <dd class="num">{{ store.database.cars.length }}</dd>
          </div>
          <div>
            <dt>{{ strings.entryCount }}</dt>
            <dd class="num">{{ store.database.entries.length }}</dd>
          </div>
          <div>
            <dt>{{ strings.appVersion }}</dt>
            <dd class="num">{{ pkg.version }}</dd>
          </div>
        </dl>
        <p class="hint">{{ strings.exportHint }}</p>
        <p class="muted">{{ lastExportText }}</p>
        <div class="actions">
          <button type="button" class="btn" @click="startExport">
            <Upload :size="16" />{{ strings.exportEntries }}
          </button>
          <button type="button" class="btn" @click="startImport">
            <Download :size="16" />{{ strings.importEntries }}
          </button>
        </div>
      </section>

      <PriceDataSettings />
    </div>
  </PageLayout>
</template>

<style scoped>
.settings {
  max-width: 760px;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.theme {
  align-self: flex-start;
  min-width: min(360px, 100%);
}

.facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px 16px;
  margin: 0;
}

.facts dt {
  font-size: 12px;
  color: var(--ink-3);
}

.facts dd {
  margin: 2px 0 0;
  font-size: 18px;
  font-weight: 600;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
</style>
