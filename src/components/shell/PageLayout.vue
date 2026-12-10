<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft, Menu, Plus } from 'lucide-vue-next'
import { DESKTOP, useMedia } from '../../composables/useMedia'
import { useAppHistory } from '../../navigation/useAppHistory'
import { useAppStore } from '../../store/app'
import { strings } from '../../strings'

// Frame of every page (SPEC-v2 9.0): below 1024 px a 56 px top bar with the
// menu button (or the back arrow on the entry form), the title and the
// page's action; from 1024 px a page header with title, subtitle and the
// actions. `fab` adds "Tanken eintragen": FAB on phones, header button on
// desktop. Pages use the full width beside the sidebar (Julian, 10.12.2026;
// SPEC-v2 9.0 still says max. 1120 px).
const props = withDefaults(
  defineProps<{
    title: string
    subtitle?: string | null
    back?: boolean
    fab?: boolean
    /**
     * Desktop with enough height: the page is exactly as high as the window and
     * the content scrolls inside its own areas, not the page (prices).
     */
    fill?: boolean
  }>(),
  { subtitle: null, back: false, fab: false, fill: false },
)

const desktop = useMedia(DESKTOP)
const history = useAppHistory()
const store = useAppStore()

// Entries are only booked on cars that are not archived (SPEC-v2 9.7).
const canAddEntry = computed(
  () => props.fab && store.database.cars.some((car) => !car.archived),
)

function goBack() {
  void history.leavePage()
}

function addEntry() {
  void history.openPage('/entry/new')
}
</script>

<template>
  <header v-if="!desktop" class="topbar">
    <button v-if="back" type="button" class="icon-btn" :aria-label="strings.back" @click="goBack">
      <ArrowLeft :size="22" />
    </button>
    <button
      v-else
      type="button"
      class="icon-btn"
      :aria-label="strings.openMenu"
      @click="history.openOverlay('drawer')"
    >
      <Menu :size="22" />
    </button>
    <div class="topbar-title">
      <h1>{{ title }}</h1>
      <p v-if="subtitle" class="topbar-sub">{{ subtitle }}</p>
    </div>
    <div class="topbar-actions">
      <slot name="actions" />
    </div>
  </header>

  <div class="page" :class="{ fill }">
    <header v-if="desktop" class="page-head">
      <div class="page-head-text">
        <button v-if="back" type="button" class="icon-btn back-desktop" :aria-label="strings.back" @click="goBack">
          <ArrowLeft :size="20" />
        </button>
        <div>
          <h1 class="page-title">{{ title }}</h1>
          <p v-if="subtitle" class="page-sub">{{ subtitle }}</p>
        </div>
      </div>
      <div class="page-actions">
        <slot name="actions" />
        <button v-if="canAddEntry" type="button" class="btn btn-primary" @click="addEntry">
          <Plus :size="16" :stroke-width="2.4" />
          {{ strings.addEntry }}
        </button>
      </div>
    </header>

    <slot />
  </div>

  <button v-if="canAddEntry && !desktop" type="button" class="fab" @click="addEntry">
    <Plus :size="20" :stroke-width="2.4" />
    {{ strings.fabLabel }}
  </button>
</template>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 4px;
  height: calc(var(--header-height) + env(safe-area-inset-top));
  padding: env(safe-area-inset-top) 4px 0;
  background: var(--sidebar);
  border-bottom: 1px solid var(--border);
}

.topbar-title {
  flex: 1 1 auto;
  min-width: 0;
}

.topbar-title h1 {
  font-size: 17px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.topbar-sub {
  font-size: 12px;
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.page {
  width: 100%;
  min-width: 0;
}

/* Same breakpoint as the fill layout of the prices page. */
@media (min-width: 1024px) and (min-height: 700px) {
  .page.fill {
    display: flex;
    flex-direction: column;
    height: 100dvh;
  }

  .page.fill .page-head {
    padding-top: 20px;
    padding-bottom: 14px;
  }
}

.page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  padding: 28px var(--page-pad) 18px;
}

.page-head-text {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.back-desktop {
  margin-left: -10px;
}

.page-title {
  font-size: 28px;
  letter-spacing: -0.02em;
}

.page-sub {
  margin-top: 2px;
  font-size: 13px;
  color: var(--ink-2);
}

.page-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.fab {
  position: fixed;
  right: 16px;
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 30;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 52px;
  padding: 0 20px 0 16px;
  border: 0;
  border-radius: var(--radius-fab);
  background: var(--accent);
  color: var(--on-accent);
  font-size: 15px;
  font-weight: 600;
  box-shadow: var(--shadow);
  cursor: pointer;
}
</style>
