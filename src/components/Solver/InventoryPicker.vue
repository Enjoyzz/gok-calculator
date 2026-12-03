<script setup lang="ts">
import { computed, ref } from 'vue';
import ShapePreview from './ShapePreview.vue';
import { SHAPES } from './shapes';
import type { Kind } from './solver';

const inventory = defineModel<Kind[]>({ required: true });

const size = ref(4);
const color = ref<'red' | 'blue' | 'green'>('red');
const shapes = computed(() => SHAPES[size.value]);

const idOf = (i: number) => `${color.value}-${size.value}-${i}`;

function add(i: number) {
  const id = idOf(i);
  const found = inventory.value.find(k => k.id === id);
  if (found) found.count++;
  else inventory.value.push({ id, color: color.value, cells: shapes.value[i], count: 1 });
}

function change(k: Kind, d: number) {
  k.count += d;
  if (k.count <= 0) inventory.value = inventory.value.filter(x => x.id !== k.id);
}

const countOf = (i: number) => inventory.value.find(k => k.id === idOf(i))?.count ?? 0;
</script>

<template>
  <section>
    <div class="row">
      <button v-for="s in 5" :key="s" :class="{ on: s === size }" @click="size = s">{{ s }}</button>
    </div>

    <div class="row">
      <button
        v-for="c in (['red', 'blue', 'green'] as const)"
        :key="c"
        :class="['dot', c, { on: c === color }]"
        @click="color = c"
      />
    </div>

    <div class="catalog">
      <button v-for="(cells, i) in shapes" :key="i" class="item" @click="add(i)">
        <ShapePreview :cells="cells" :color="color" />
        <span v-if="countOf(i)" class="badge">{{ countOf(i) }}</span>
      </button>
    </div>

    <h4>В наличии</h4>
    <div v-for="k in inventory" :key="k.id" class="inv">
      <ShapePreview :cells="k.cells" :color="k.color" :cell="10" />
      <button @click="change(k, -1)">−</button>
      <b>{{ k.count }}</b>
      <button @click="change(k, 1)">+</button>
    </div>
  </section>
</template>

<style scoped>
.row { display: flex; gap: 8px; margin: 8px 0; }
.on { outline: 2px solid #0f3a5f; }
.dot { width: 28px; height: 28px; border-radius: 50%; border: 0; }
.dot.red { background: #dc2626; }
.dot.blue { background: #2563eb; }
.dot.green { background: #059669; }
.catalog { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.item { position: relative; padding: 12px; display: flex; justify-content: center; }
.badge { position: absolute; top: 2px; right: 4px; font-size: 12px; }
.inv { display: flex; align-items: center; gap: 10px; margin: 6px 0; }
</style>
