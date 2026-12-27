<script setup>
import {
  influenceRequirements,
  markedRequirements,
  MAX_SKILL_BONUS,
  SKILLS_PER_ROW,
} from '@/config/concubine-influence.js';
import {formatGameNumber} from "@/utils/formatGameNumber.js";

const marked = new Set(markedRequirements);

const rows = influenceRequirements.map((costs, i) => ({
  row: i + 1,
  costs,
  skills: (i + 1) * SKILLS_PER_ROW,
  bonus: (i + 1) * SKILLS_PER_ROW * MAX_SKILL_BONUS,
}));
</script>

<template>
  <v-card variant="text">
    <v-card-subtitle class="text-wrap mb-3">
      Чтобы открыть умение, нужно столько близости и столько же обаяния (каждого).
    </v-card-subtitle>

    <v-table density="compact" class="influence mb-3">
      <thead>
      <tr>
        <th v-for="n in SKILLS_PER_ROW" :key="n" class="text-center"></th>
        <th class="text-right">Макс.&nbsp;%</th>
      </tr>
      </thead>
      <tbody>
      <tr v-for="item in rows" :key="item.row">
        <td
          v-for="(cost, i) in item.costs"
          :key="i"
          class="text-center"
          :class="{'text-error': marked.has(cost)}"
        >
          {{ formatGameNumber(cost) }}
        </td>
        <td class="text-right">
          {{ item.bonus }}%
          <div class="text-caption text-medium-emphasis">{{ item.skills }} ум.</div>
        </td>
      </tr>
      </tbody>
    </v-table>
  </v-card>
</template>

<style scoped>
.influence :deep(th),
.influence :deep(td) {
  padding: 0 6px !important;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
</style>
