<script setup>
import {computed, ref} from 'vue';
import {BONUS_PER_LEVEL, influenceLevelCosts} from '@/config/concubine-influence.js';
import {formatGameNumber} from "@/utils/formatGameNumber.js";

let sum = 0;
const items = influenceLevelCosts.map((cost, i) => {
  sum += cost;
  return {level: i + 1, bonus: ((i + 1) * BONUS_PER_LEVEL).toFixed(1), cost, total: sum};
});
const maxLevel = items.length;
const levels = items.map(i => i.level);

const from = ref(1);
const to = ref(maxLevel);

const rangeCost = computed(() => items[to.value - 1].total - items[from.value - 1].total);
</script>

<template>
  <v-card variant="tonal" class="pa-4 mb-4">
    <div class="text-title-medium mb-3">Сколько нужно опыта на одно умение</div>
    <div class="d-flex ga-3">
      <v-select v-model="from" :items="levels.filter(l => l <= to)"
                label="С уровня" variant="outlined" density="compact" hide-details/>
      <v-select v-model="to" :items="levels.filter(l => l >= from)"
                label="До уровня" variant="outlined" density="compact" hide-details/>
    </div>
    <div class="text-headline-small font-weight-bold mt-3">{{ formatGameNumber(rangeCost) }}</div>
  </v-card>

  <v-table hover fixed-header height="60vh" density="compact" class="mb-12">
    <thead>
    <tr>
      <th>Уровень</th>
      <th class="text-right">Бонус,&nbsp;%</th>
      <th class="text-right">Стоимость</th>
      <th class="text-right">Всего</th>
    </tr>
    </thead>
    <tbody>
    <tr v-for="item in items" :key="item.level">
      <td>{{ item.level }}</td>
      <td class="text-right">{{ item.bonus }}</td>
      <td class="text-right font-weight-bold">{{ formatGameNumber(item.cost) }}</td>
      <td class="text-right">{{ formatGameNumber(item.total) }}</td>
    </tr>
    </tbody>
  </v-table>
</template>
