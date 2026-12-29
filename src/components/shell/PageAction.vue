<script setup lang="ts">
/**
 * Adds what this page shows, where that is not the main action of the app: a button at the top right,
 * below 1024 px the round button.
 *
 *   <PageHeader …>
 *     <template #actions>
 *       <PageAction :action="{ label: 'outfits.new', icon: 'plus', run: () => (adding = true) }" />
 *     </template>
 *   </PageHeader>
 */
import AppIcon from '@/components/ui/AppIcon.vue'
import { useIsDesktop } from '@/composables/useMediaQuery'
import { usePageAction } from '@/composables/usePageAction'
import { t } from '@/i18n'
import type { ActionEntry } from './action'
import ActionLink from './ActionLink.vue'

const props = defineProps<{ action: ActionEntry }>()
const isDesktop = useIsDesktop()
usePageAction(() => props.action)
</script>

<template>
  <ActionLink v-if="isDesktop" class="btn" :action="action">
    <AppIcon :name="action.icon" />
    {{ t(action.label) }}
  </ActionLink>
</template>
