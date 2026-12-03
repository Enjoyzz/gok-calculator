<script setup lang="ts">
import { computed } from 'vue';
import type { Cell } from './solver';

const props = withDefaults(
  defineProps<{ cells: Cell[]; color: string; cell?: number }>(),
  { cell: 14 },
);

const PALETTE: Record<string, string> = { red: '#dc2626', blue: '#2563eb', green: '#059669' };
const rows = computed(() => Math.max(...props.cells.map(c => c[0])) + 1);
const cols = computed(() => Math.max(...props.cells.map(c => c[1])) + 1);
const has = (r: number, c: number) => props.cells.some(([y, x]) => y === r && x === c);
</script>

<template>
  <div class="shape" :style="{ gridTemplateColumns: `repeat(${cols}, ${cell}px)` }">
    <template v-for="r in rows" :key="r">
      <div
        v-for="c in cols"
        :key="c"
        :style="{
          width: cell + 'px',
          height: cell + 'px',
          background: has(r - 1, c - 1) ? PALETTE[color] : 'transparent',
        }"
      />
    </template>
  </div>
</template>

<style scoped>
.shape { display: grid; gap: 1px; width: max-content; }
</style>
