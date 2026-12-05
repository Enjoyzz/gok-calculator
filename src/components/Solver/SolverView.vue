<script setup>
import {computed, ref, watch} from 'vue';
import InventoryPicker from './InventoryPicker.vue';
import PieceGrid from './PieceGrid.vue';
import {solve} from './solver';
import {ICONS} from './icons';

const inventory = ref([]);
const variants = ref([]);
const selected = ref(0);
const calculated = ref(false);

const colors = computed(() =>
  Object.fromEntries(inventory.value.map((k) => [k.id, k.color])),
);

// сколько штук каждого типа использовано в выбранном варианте
const usedCounts = computed(() => {
  const res = {};
  const v = variants.value[selected.value];
  if (!v) return res;
  v.placements.forEach((p) => (res[p.kindId] = (res[p.kindId] || 0) + 1));
  return res;
});

function calc() {
  variants.value = solve(inventory.value, 0, 6);
  selected.value = 0;
  calculated.value = true;
}

// результат устаревает при изменении наличия
watch(inventory, () => {
  variants.value = [];
  calculated.value = false;
}, {deep: true});

const stats = (v) => {
  const byColor = {red: 0, blue: 0, green: 0};
  v.placements.forEach((p) => byColor[colors.value[p.kindId]]++);
  const filled = v.placements.reduce((s, p) => s + p.cells.length, 0);
  return {byColor, filled};
};
</script>

<template>
  <v-container>
    <InventoryPicker v-model="inventory" :used="usedCounts"/>

    <v-btn
      class="my-4"
      color="primary"
      size="large"
      block
      :disabled="!inventory.length"
      @click="calc"
    >
      Рассчитать
    </v-btn>

    <v-alert v-if="calculated && !variants.length" type="info" variant="tonal">
      Ничего не поместилось
    </v-alert>

    <template v-if="variants.length">
      <PieceGrid
        :placements="variants[selected].placements"
        :colors="colors"
        :cell="60"
      />

      <v-item-group v-model="selected" mandatory class="mt-4">
        <v-row dense>
          <v-col v-for="(v, i) in variants" :key="i" cols="6" sm="4">
            <v-item v-slot="{ isSelected, toggle }" :value="i">
              <v-card
                :color="isSelected ? 'primary' : undefined"
                :variant="isSelected ? 'tonal' : 'outlined'"
                class="pa-2 text-center"
                @click="toggle"
                variant="flat"
              >
                <div class="d-flex justify-center">
                  <PieceGrid :placements="v.placements" :colors="colors" :cell="14" :framed="false"/>
                </div>
                <div class="text-subtitle-2 mt-1">
                  {{ i === 0 ? 'Лучший' : `Вариант ${i + 1}` }}
                </div>

                <div class="d-flex justify-center ga-1 my-1">
                  <v-chip v-for="c in ['red', 'green', 'blue']" :key="c" size="x-small" label>
                    <template #prepend>
                      <img :src="ICONS[c]" width="14" height="14" alt="" class="mr-1"/>
                    </template>
                    {{ stats(v).byColor[c] }}
                  </v-chip>
                </div>

                <div class="text-caption">{{ stats(v).filled }}/25</div>
              </v-card>
            </v-item>
          </v-col>
        </v-row>
      </v-item-group>
    </template>
  </v-container>
</template>
