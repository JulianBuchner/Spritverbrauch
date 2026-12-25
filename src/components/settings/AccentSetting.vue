<script setup lang="ts">
import { computed } from 'vue'
import { useThemeName } from '../../composables/useTheme'
import { useAppHistory } from '../../navigation/useAppHistory'
import { useAppStore } from '../../store/app'
import { strings } from '../../strings'
import { standardAccent } from '../../theme'
import ColorWheel from '../ui/ColorWheel.vue'
import UiDialog from '../ui/UiDialog.vue'

// Accent colour of the app: shown while picking, saved with the settings (all devices).
const store = useAppStore()
const theme = useThemeName()
const open = useAppHistory().overlayModel('accent-color')

const value = computed(() => store.settings.accentColor?.toUpperCase() ?? strings.accentStandard)
const wheelStart = computed(() => store.settings.accentColor ?? standardAccent(theme.value))
</script>

<template>
  <div class="accent-row">
    <span class="swatch" aria-hidden="true" />
    <div class="text">
      <span>{{ strings.accentColor }}</span>
      <span class="muted">{{ value }}</span>
    </div>
    <button type="button" class="btn" :aria-label="strings.accentChangeLabel" @click="open = true">
      {{ strings.accentChange }}
    </button>
  </div>

  <UiDialog v-model:open="open" :title="strings.accentColor" sheet>
    <div class="wheel-area">
      <ColorWheel :hex="wheelStart" @pick="store.setAccentColor" />
    </div>
    <div class="accent-row">
      <span class="swatch" aria-hidden="true" />
      <div class="text">
        <span>{{ value }}</span>
        <span class="hint">{{ strings.accentHint }}</span>
      </div>
    </div>
    <template #actions>
      <button
        type="button"
        class="btn"
        :disabled="!store.settings.accentColor"
        @click="store.setAccentColor(undefined)"
      >
        {{ strings.accentStandard }}
      </button>
      <button type="button" class="btn btn-primary" @click="open = false">
        {{ strings.accentDone }}
      </button>
    </template>
  </UiDialog>
</template>

<style scoped>
.accent-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.swatch {
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: inset 0 0 0 1px var(--border-strong);
}

.text {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.wheel-area {
  height: min(46dvh, 360px);
  margin-bottom: 16px;
}
</style>
