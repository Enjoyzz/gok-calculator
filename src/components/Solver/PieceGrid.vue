<script setup lang="ts">
import { computed } from 'vue';
import type { Placed } from './solver';

const props = withDefaults(
  defineProps<{
    placements: Placed[];
    colors: Record<string, string>; // kindId -> цвет
    busy?: boolean[][];             // уже занятые клетки
    cell?: number;
  }>(),
  { cell: 60 },
);

const PALETTE: Record<string, string> = { red: '#dc2626', blue: '#2563eb', green: '#059669' };

const owner = computed(() => {
  const g: (number | null)[][] = Array.from({ length: 5 }, () => Array(5).fill(null));
  props.placements.forEach((p, i) => p.cells.forEach(([r, c]) => (g[r][c] = i)));
  return g;
});

const style = (r: number, c: number) => {
  const o = owner.value[r][c];
  const edge = (dr: number, dc: number) =>
    owner.value[r + dr]?.[c + dc] !== o ? '2px solid #1f2937' : '0';
  const bg =
    o !== null
      ? PALETTE[props.colors[props.placements[o].kindId]]
      : props.busy?.[r]?.[c]
        ? '#374151'
        : '#e5e7eb';
  return {
    width: props.cell + 'px',
    height: props.cell + 'px',
    background: bg,
    borderTop: edge(-1, 0),
    borderBottom: edge(1, 0),
    borderLeft: edge(0, -1),
    borderRight: edge(0, 1),
    boxSizing: 'border-box' as const,
  };
};
</script>

<template>
  <div class="grid" :style="{ gridTemplateColumns: `repeat(5, ${cell}px)` }">
    <template v-for="r in 5" :key="r">
      <div v-for="c in 5" :key="c" :style="style(r - 1, c - 1)" />
    </template>
  </div>
</template>

<style scoped>
.grid { display: grid; width: max-content; }
</style>
