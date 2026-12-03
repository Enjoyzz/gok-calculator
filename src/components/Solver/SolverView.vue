<script setup lang="ts">
import { computed, ref } from 'vue';
import InventoryPicker from './InventoryPicker.vue';
import PieceGrid from './PieceGrid.vue';
import { solve, maskFromGrid, type Kind, type Variant } from './solver';

const inventory = ref<Kind[]>([]);
const busy = ref<boolean[][]>(Array.from({ length: 5 }, () => Array(5).fill(false)));
const variants = ref<Variant[]>([]);
const selected = ref(0);

const colors = computed(() => Object.fromEntries(inventory.value.map(k => [k.id, k.color])));

function calc() {
  variants.value = solve(inventory.value, maskFromGrid(busy.value), 5);
  selected.value = 0;
}

const toggle = (r: number, c: number) => (busy.value[r][c] = !busy.value[r][c]);

const stats = (v: Variant) => {
  const byColor: Record<string, number> = { red: 0, green: 0, blue: 0 };
  v.placements.forEach(p => byColor[colors.value[p.kindId]]++);
  const filled = v.placements.reduce((s, p) => s + p.cells.length, 0);
  return { byColor, filled };
};
</script>

<template>
  <div class="page">
    <InventoryPicker v-model="inventory" />

    <h4>Занятые клетки (клик — переключить)</h4>
    <div class="busy">
      <template v-for="r in 5" :key="r">
        <button
          v-for="c in 5"
          :key="c"
          :class="{ on: busy[r - 1][c - 1] }"
          @click="toggle(r - 1, c - 1)"
        />
      </template>
    </div>

    <button class="calc" :disabled="!inventory.length" @click="calc">Рассчитать</button>

    <template v-if="variants.length">
      <PieceGrid
        :placements="variants[selected].placements"
        :colors="colors"
        :busy="busy"
        :cell="60"
      />

      <div class="variants">
        <button
          v-for="(v, i) in variants"
          :key="i"
          :class="{ active: i === selected }"
          @click="selected = i"
        >
          <PieceGrid :placements="v.placements" :colors="colors" :busy="busy" :cell="10" />
          <b>{{ i === 0 ? 'Лучший' : `Вариант ${i + 1}` }}</b>
          <span>
            🔴{{ stats(v).byColor.red }} 🟢{{ stats(v).byColor.green }} 🔵{{ stats(v).byColor.blue }}
          </span>
          <small>{{ stats(v).filled }}/25 · {{ v.score }} оч.</small>
        </button>
      </div>
    </template>
    <p v-else-if="variants && !inventory.length">Добавь фигуры в наличие</p>
  </div>
</template>

<style scoped>
.page { max-width: 480px; margin: 0 auto; padding: 16px; }
.busy { display: grid; grid-template-columns: repeat(5, 32px); gap: 2px; margin: 8px 0; }
.busy button { width: 32px; height: 32px; background: #e5e7eb; border: 0; }
.busy button.on { background: #374151; }
.calc { margin: 12px 0; padding: 8px 16px; }
.variants { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.variants button { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px; }
.variants button.active { outline: 2px solid #0f3a5f; }
</style>
