<script setup>
import {computed, ref} from 'vue';
import {concubineSkills} from '@/config/concubine-skills.js';
import {formatGameNumber} from "@/utils/formatGameNumber.js";
import iconScore from '@/assets/img/spt_502_13.png';
import {sprite} from "@/utils/sprite.js";
import baseSkillsAtlas from "@/assets/img/sactx-0-1024x512-ETC2-spt_203-5b1b4b78.png";

const MAX_LEVEL = 400;

const levels = ref(Object.fromEntries(concubineSkills.map(s => [s.id, {from: 1, to: 2}])));

const fmt = n => n.toLocaleString('ru-RU');

function calc(skill) {
  const {from, to} = levels.value[skill.id];
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > MAX_LEVEL) return null;
  let sum = 0;
  for (let e = from; e < to; e++) sum += skill.cost(e);
  return sum;
}

const rows = computed(() => concubineSkills.map(s => ({...s, total: calc(s)})));
const total = computed(() => rows.value.reduce((sum, r) => sum + (r.total ?? 0), 0));

const skillsAtlasMap = {
  skill1: [0, 115, 70, 70],
  skill2: [0, 44, 70, 70],
  skill3: [142, 115, 70, 70],
  skill4: [142, 44, 70, 70],
}

watch(
  () => Object.entries(levels.value).map(([id, v]) => [id, v.from, v.to]),
  (newArr, oldArr) => {
    if (!oldArr) return
    newArr.forEach(([id, from], i) => {
      if (from !== oldArr[i][1] && oldArr[i][2] < from) {
        levels.value[id] = {from, to: ++from};
      }
    })
  }
)

</script>

<template>
  <v-card v-for="skill in rows" :key="skill.id" variant="tonal" class="pa-4 mb-3">
    <div class="d-flex flex-row align-center">
      <div   class="mb-3 me-3">
        <div
          :style="sprite(baseSkillsAtlas, 512, 256, skillsAtlasMap[skill.id], 36 / 70)"
        />
      </div>
      <div>
        <div class="text-title-medium">{{ skill.name }}</div>
        <div class="text-body-small text-medium-emphasis mb-3">{{ skill.description }}</div>
      </div>
    </div>

    <div class="d-flex ga-3">
      <v-text-field v-model.number="levels[skill.id].from" type="number" min="1" :max="MAX_LEVEL"
                    label="С уровня" variant="outlined" density="compact" hide-details
                    @focus="$event.target.select()"/>
      <v-text-field v-model.number="levels[skill.id].to" type="number" min="1" :max="MAX_LEVEL"
                    label="До уровня" variant="outlined" density="compact" hide-details
                    @focus="$event.target.select()"/>
    </div>

    <div v-if="skill.total != null" class="d-flex justify-space-between align-center mt-3">
      <span class="text-body-medium">
        {{ skill.bonus(levels[skill.id].from) }} → {{ skill.bonus(levels[skill.id].to) }}
      </span>
      <span class="d-flex flex-row align-center ga-2">
        <v-img :src="iconScore" inline width="24" />
        <span class="text-title-medium font-weight-bold">{{ formatGameNumber(skill.total) }}</span>
      </span>
    </div>
    <div v-else class="text-error text-body-small mt-2">Проверьте уровни</div>
  </v-card>

  <v-card variant="outlined" class="pa-4 mb-12">
    <div class="text-label-large text-medium-emphasis">Всего мудрости</div>

    <div class="text-headline-small font-weight-bold d-flex flex-row align-center">
      {{ fmt(total) }}
    </div>
  </v-card>
</template>
