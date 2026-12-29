<script setup lang="ts">
/**
 * One line of the log: an entry, or the sum of all of them in the same columns, so that they stand below
 * each other. Below 1024 px the figures go below the name, the amount stays at the right end.
 */
import { km, lPer100, money, moneyPer100, moneyPerLiter } from '@/lib/format'
import BestDiff from './BestDiff.vue'

export interface LogFigures {
  km: number
  /** With its unit, which depends on the energy type. */
  quantity: string
  cents: number
  litersPer100Km: number | null
  centsPer100Km: number | null
  centsPerLiter: number | null
  /** Tenths of a cent over the best price, null = not known. */
  diff: number | null
}

defineProps<{ title: string; sub?: string; figures: LogFigures }>()
</script>

<template>
  <span class="line">
    <span class="title">{{ title }}</span>
    <span class="sub">{{ sub }}</span>
    <span class="figures tabular">
      <span>{{ km(figures.km) }}</span>
      <span>{{ figures.quantity }}</span>
      <span>{{ lPer100(figures.litersPer100Km) }}</span>
      <span class="per100">{{ moneyPer100(figures.centsPer100Km) }}</span>
      <span>{{ moneyPerLiter(figures.centsPerLiter) }}</span>
    </span>
    <span class="diff"><BestDiff v-if="figures.diff !== null" :diff="figures.diff" named /></span>
    <strong class="cost tabular">{{ money(figures.cents) }}</strong>
  </span>
</template>

<style scoped>
.line {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px var(--space-3);
  min-width: 0;
  font-size: var(--fs-md);
}

.title {
  font-weight: 500;
}

.cost {
  grid-area: 1 / 2;
  text-align: right;
}

.sub,
.figures,
.diff {
  color: var(--muted);
  font-size: var(--fs-sm);
}

.sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub:empty,
.diff:empty {
  display: none;
}

.diff {
  grid-area: 2 / 2;
  text-align: right;
}

/* Distance, amount and price, below them the two per 100 km. */
.figures {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: 112px 116px auto;
  justify-content: start;
}

.figures > :last-child {
  grid-area: 1 / 3;
}

/*
 * The same columns in every line: their least widths do not depend on what is in them, or each line
 * would have its own.
 */
@media (min-width: 1024px) {
  .line {
    grid-template-columns:
      minmax(174px, 1.4fr) minmax(90px, 1.4fr) minmax(72px, 0.7fr) minmax(74px, 0.7fr)
      minmax(104px, 1fr) minmax(72px, 0.8fr) minmax(84px, 0.8fr);
    align-items: center;
    gap: var(--space-2);
  }

  .figures {
    display: contents;
  }

  .figures > *,
  .sub {
    color: var(--text);
    font-size: var(--fs-md);
  }

  .title,
  .figures > *,
  .diff,
  .cost {
    white-space: nowrap;
  }

  .figures > *,
  .cost {
    text-align: right;
  }

  .cost,
  .figures > :last-child {
    grid-area: auto;
  }

  .sub:empty {
    display: inline;
  }

  .per100,
  .diff {
    display: none;
  }
}

/* Room for all of them. */
@media (min-width: 1360px) {
  .line {
    grid-template-columns:
      minmax(176px, 1.4fr) minmax(118px, 1.6fr) minmax(72px, 0.7fr) minmax(76px, 0.7fr)
      minmax(104px, 1fr) minmax(114px, 1fr) minmax(74px, 0.8fr) minmax(146px, 1.2fr)
      minmax(84px, 0.8fr);
    gap: var(--space-3);
  }

  .per100 {
    display: inline;
  }

  .diff,
  .diff:empty {
    display: inline;
    grid-area: auto;
  }
}
</style>
