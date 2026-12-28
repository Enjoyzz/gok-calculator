<script setup>
import {computed, ref, watch} from 'vue'
import {
  BONUS_PER_LEVEL,
  influenceLevelCosts,
  influenceRequirements,
  markedRequirements,
  SKILLS_PER_ROW,
} from '@/config/concubine-influence.js'
import {formatGameNumber} from '@/utils/formatGameNumber.js'
import SkillSlot from '@/components/SkillSlot.vue'
import iconIntimacy from '@/assets/img/spt_209_403.png'
import iconCharm from '@/assets/img/spt_209_402.png'
import iMdiClose from '~icons/mdi/close';


const STORAGE_KEY = 'concubine-influence'
const columns = ['sword', 'book', 'mask', 'fire']
const marked = new Set(markedRequirements)
const MAX_LEVEL = influenceLevelCosts.length
// Цвет иконки начиная с указанного уровня
const LEVEL_COLORS = [[1, 'green'], [11, 'blue'], [21, 'purple'], [41, 'orange'],  [61, 'red'], [81, 'yellow']]

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {}
  } catch {
    return {}
  }
}

const saved = load()
const intimacy = ref(saved.intimacy ?? null)
const charm = ref(saved.charm ?? null)
const levels = ref(saved.levels ?? {}) // 'row-col' -> текущий уровень
const picked = ref(null) // { row, col, cost }
const level = ref(1) // значение поля в диалоге

watch([intimacy, charm, levels], () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      intimacy: intimacy.value,
      charm: charm.value,
      levels: levels.value
    }))
  } catch {
    // хранилище недоступно: просто не запоминаем
  }
}, {deep: true})

// Нужны оба параметра, поэтому решает меньший
const available = computed(() => Math.min(Number(intimacy.value) || 0, Number(charm.value) || 0))

const cells = influenceRequirements.flatMap((costs, row) =>
  costs.map((cost, col) => ({row, col, cost})),
)

const opened = computed(() => cells.filter((c) => c.cost <= available.value).length)

const next = computed(() =>
  cells
    .filter((c) => c.cost > available.value)
    .sort((a, b) => a.cost - b.cost)[0] ?? null,
)

const lack = (cost, value) => Math.max(0, cost - (Number(value) || 0))

const clamp = (v) => Math.min(MAX_LEVEL, Math.max(1, Math.trunc(Number(v)) || 1))
const keyOf = (row, col) => `${row}-${col}`
const levelOf = (row, col) => levels.value[keyOf(row, col)] ?? 1
const percentOf = (level) => level * BONUS_PER_LEVEL
const colorOf = (level) => LEVEL_COLORS.findLast(([min]) => level >= min)[1]
const format = (v) => Number(v.toFixed(2))

const totalPercent = computed(() =>
  cells
    .filter((c) => c.cost <= available.value)
    .reduce((sum, c) => sum + percentOf(levelOf(c.row, c.col)), 0),
)

const current = computed(() => (picked.value ? levelOf(picked.value.row, picked.value.col) : 1))

// Опыт за уровни после a до b включительно
const expBetween = (a, b) => influenceLevelCosts.slice(a, b).reduce((sum, cost) => sum + cost, 0)

// Поднимаем значения до порога; то, что уже выше, не уменьшаем
function unlock(cost) {
  intimacy.value = Math.max(Number(intimacy.value) || 0, cost)
  charm.value = Math.max(Number(charm.value) || 0, cost)
  picked.value = null
}

// Откатываемся на порог предыдущего умения
function lock(cost) {
  const prev = Math.max(0, ...cells.filter((c) => c.cost < cost).map((c) => c.cost))
  cells
    .filter((c) => c.cost > prev)
    .forEach((c) => delete levels.value[keyOf(c.row, c.col)])
  intimacy.value = prev
  charm.value = prev
  picked.value = null
}

function pick(row, col, cost) {
  picked.value = {row, col, cost}
  level.value = levelOf(row, col)
}

function save() {
  levels.value[keyOf(picked.value.row, picked.value.col)] = clamp(level.value)
  picked.value = null
}
</script>

<template>
  <v-card variant="text">
    <v-card-subtitle class="text-wrap mb-3">
      Чтобы открыть умение, нужно определённое количество близости и обаяния.
    </v-card-subtitle>

    <div class="d-flex ga-2 mb-3">
      <v-text-field
        v-model.number="intimacy"
        type="number"
        min="0"
        label="Близость"
        density="compact"
        hide-details
      >
        <template #prepend-inner>
          <v-img
            :src="iconIntimacy"
            width="32"
          />
        </template>
      </v-text-field>

      <v-text-field
        v-model.number="charm"
        type="number"
        min="0"
        label="Обаяние"
        density="compact"
        hide-details
      >
        <template #prepend-inner>
          <v-img
            :src="iconCharm"
            width="32"
          />
        </template>
      </v-text-field>
    </div>

    <div class="d-flex justify-space-between text-body-2 mb-1">
      <span>Открыто {{ opened }} из {{ cells.length }}</span>
    </div>
    <v-progress-linear :model-value="(opened / cells.length) * 100" color="primary" rounded class="mb-3"/>


    <div class="d-flex justify-space-between text-body-2 mb-1">
      <span>Бонус {{ format(totalPercent) }}% из макс. 800%</span>
    </div>
    <v-progress-linear :model-value="(totalPercent / 800) * 100" color="primary" rounded class="mb-3"/>

    <v-alert v-if="next" variant="tonal" density="compact" class="mb-3">
      Следующее умение: {{ formatGameNumber(next.cost) }}. Не хватает: близости
      {{ formatGameNumber(lack(next.cost, intimacy)) }}, обаяния
      {{ formatGameNumber(lack(next.cost, charm)) }}.
    </v-alert>

    <v-table
      density="compact"
      striped="odd"
      :style="{maxWidth: '500px'}"
    >
      <tbody>
      <tr v-for="(costs, row) in influenceRequirements" :key="row">
        <td v-for="(cost, col) in costs" :key="col" class="text-center" style="height: 100px">
          <div
            class="cursor-pointer"
            @click="pick(row, col, cost)"
          >
            <SkillSlot
              :type="columns[col]"
              :color="colorOf(levelOf(row, col))"
              :locked="available < cost"
              :needToOpen="cost"
              :level="levelOf(row, col)"
              :percent="format(percentOf(clamp(levelOf(row, col))))"
            />
          </div>
        </td>
      </tr>
      </tbody>
    </v-table>


    <v-dialog :model-value="!!picked" max-width="360" @update:model-value="picked = null">
      <v-card v-if="picked">
        <v-card-title class="d-flex justify-space-between align-center">
          <div class="text-headline-small text-medium-emphasis ps-2">
            Прокачка умения
          </div>

          <v-btn
            :icon="iMdiClose"
            variant="text"
            @click="picked = null"
          ></v-btn>
        </v-card-title>

        <v-card-text>
          <SkillSlot
            :type="columns[picked.col]"
            :color="colorOf(clamp(level))"
            :locked="available < picked.cost"
            :level="level"
            :percent="format(percentOf(clamp(level)))"
          />
          <div v-if="available < picked.cost" class="text-center text-error mb-2">
            Закрыто: нужно {{ formatGameNumber(picked.cost) }} близости и обаяния
          </div>

          <v-text-field
            v-model.number="level"
            type="number"
            min="1"
            :max="MAX_LEVEL"
            label="Уровень"
            hide-details
            class="my-3"
          />

          <div>Опыт с {{ current }} уровня: {{ formatGameNumber(expBetween(current, clamp(level))) }}</div>
          <div>Всего с 1 уровня: {{ formatGameNumber(expBetween(1, clamp(level))) }}</div>
          <div>Бонус: {{ format(percentOf(clamp(level))) }}%</div>
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <v-spacer/>
          <v-btn v-if="available >= picked.cost" color="error" @click="lock(picked.cost)">
            Закрыть умение
          </v-btn>
          <v-btn v-else @click="unlock(picked.cost)" variant="tonal">Открыть умение</v-btn>
          <v-btn v-if="available >= picked.cost" color="primary" @click="save" variant="tonal">Установить уровень</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<style scoped>

</style>
