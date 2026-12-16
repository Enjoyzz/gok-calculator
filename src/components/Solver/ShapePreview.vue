<script setup>
import { computed } from 'vue';
import { ICONS } from './icons';

const props = defineProps({
  cells: { type: Array, required: true },
  color: { type: String, required: true },
  cell: { type: Number, default: 24 },
});

const rows = computed(() => Math.max(...props.cells.map((c) => c[0])) + 1);
const cols = computed(() => Math.max(...props.cells.map((c) => c[1])) + 1);
const has = (r, c) => props.cells.some(([y, x]) => y === r && x === c);

const cellStyle = (r, c) => ({
  width: props.cell + 'px',
  height: props.cell + 'px',
  backgroundImage: has(r, c) ? `url(${ICONS[props.color]})` : 'none',
  backgroundSize: '100% 100%',
});
</script>

<template>
  <div class="shape" :style="{ gridTemplateColumns: `repeat(${cols}, ${cell}px)` }">
    <template v-for="r in rows" :key="r">
      <div v-for="c in cols" :key="c" :style="cellStyle(r - 1, c - 1)" />
    </template>
  </div>
</template>

<style scoped>
.shape { display: grid; width: max-content;  gap: 2px; }
</style>
