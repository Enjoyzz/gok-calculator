<script setup>
import { computed } from 'vue';
import { ICONS } from './icons';
import fieldBg from '@/assets/runes/tex_229_108.png';

const props = defineProps({
  placements: { type: Array, required: true }, // [{ kindId, cells }]
  colors: { type: Object, required: true },    // kindId -> 'red' | 'blue' | 'green'
  cell: { type: Number, default: 60 },         // шаг клетки по горизонтали, px
  framed: { type: Boolean, default: true },    // фон из игры (для миниатюр false)
  debug: { type: Boolean, default: false },    // красные контуры слотов для проверки
});

// Измерено по tex_229_108.png (512x512), в пикселях картинки
const IMG = 512;
const GRID = { x: 37.25, y: 23.6, w: 447.5, h: 464 }; // область 5x5
const SLOT = { w: 76 / (GRID.w / 5), h: 78 / (GRID.h / 5) }; // доля слота в клетке

const pct = (v) => (v * 100).toFixed(3) + '%';

const boardStyle = computed(() => {
  if (!props.framed) return {};
  return {
    width: ((props.cell * 5 * IMG) / GRID.w).toFixed(1) + 'px',
    aspectRatio: '1',
    backgroundImage: `url(${fieldBg})`,
    backgroundSize: '100% 100%',
    position: 'relative',
  };
});

const gridStyle = computed(() => {
  const base = {
    display: 'grid',
    gridTemplateColumns: 'repeat(5, 1fr)',
    gridTemplateRows: 'repeat(5, 1fr)',
  };
  if (!props.framed) {
    return { ...base, gridTemplateColumns: `repeat(5, ${props.cell}px)`, gridTemplateRows: `repeat(5, ${props.cell}px)` };
  }
  return {
    ...base,
    position: 'absolute',
    left: pct(GRID.x / IMG),
    top: pct(GRID.y / IMG),
    width: pct(GRID.w / IMG),
    height: pct(GRID.h / IMG),
  };
});

// owner[r][c] = индекс фигуры в placements или null
const owner = computed(() => {
  const g = Array.from({ length: 5 }, () => Array(5).fill(null));
  props.placements.forEach((p, i) => p.cells.forEach(([r, c]) => (g[r][c] = i)));
  return g;
});

const LINE = '#f0c48a'; // светлее рамки иконки, чтобы контур фигуры отличался
const lineWidth = computed(() => Math.max(1, Math.round(props.cell / 30)));

const runeStyle = (r, c) => {
  const o = owner.value[r][c];
  const s = props.framed
    ? { width: pct(SLOT.w), height: pct(SLOT.h) }
    : { width: '100%', height: '100%' };

  if (props.debug) s.outline = '1px solid red';

  if (o === null) {
    if (!props.framed) s.backgroundColor = '#e5e7eb';
    return s;
  }

  s.backgroundImage = `url(${ICONS[props.colors[props.placements[o].kindId]]})`;
  s.backgroundSize = '100% 100%';
  return s;
};

// контур фигуры по краю слота (в зазоре между рунами)
const slotStyle = (r, c) => {
  const o = owner.value[r][c];
  if (o === null) return {};

  const w = lineWidth.value;
  const diff = (dr, dc) => owner.value[r + dr]?.[c + dc] !== o;
  const shadows = [];
  if (diff(-1, 0)) shadows.push(`inset 0 ${w}px 0 ${LINE}`);
  if (diff(1, 0)) shadows.push(`inset 0 -${w}px 0 ${LINE}`);
  if (diff(0, -1)) shadows.push(`inset ${w}px 0 0 ${LINE}`);
  if (diff(0, 1)) shadows.push(`inset -${w}px 0 0 ${LINE}`);

  return { boxShadow: shadows.join(', ') || 'none' };
};
</script>

<template>
  <div class="board" :style="boardStyle">
    <div :style="gridStyle">
      <div v-for="n in 25" :key="n" class="slot" :style="slotStyle(Math.floor((n - 1) / 5), (n - 1) % 5)">
        <div :style="runeStyle(Math.floor((n - 1) / 5), (n - 1) % 5)" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.board { max-width: 100%; }
.slot { display: flex; align-items: center; justify-content: center; }
</style>
