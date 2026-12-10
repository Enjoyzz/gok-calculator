<!-- src/components/LegionExport.vue -->
<script setup>
import { ref, computed } from 'vue'
import { useClipboard } from '@vueuse/core'
import { COLUMNS, parseLegionPage, mergePages, toCsv, toTsv } from '@/composable/useLegionImport.js'

const { copy, copied } = useClipboard()

const input = ref(null)
const loading = ref(false)
const progress = ref(0)
const period = ref('Неделя')
const rows = ref([])

const headers = COLUMNS.map((c) => ({ title: c.title, key: c.key, sortable: false }))
const widths = { name: 220, server: 110, contribution: 110 }


const gaps = computed(() => {
  if (!rows.value.length) return []
  const have = new Set(rows.value.map((r) => r.rank))
  const max = rows.value.at(-1).rank
  return Array.from({ length: max }, (_, i) => i + 1).filter((n) => !have.has(n))
})

async function onFiles(e) {
  // порядок как выбрали: сверху вниз по списку
  const files = [...e.target.files]
  e.target.value = ''
  if (!files.length) return

  loading.value = true
  progress.value = 0
  try {
    const pages = []
    for (const [i, f] of files.entries()) {
      pages.push(await parseLegionPage(f, { firstPage: i === 0 }))
      progress.value = ((i + 1) / files.length) * 100
    }
    rows.value = mergePages(pages)
  } finally {
    loading.value = false
  }
}

function download() {
  const url = URL.createObjectURL(new Blob([toCsv(rows.value)], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `legion-${period.value}.csv` })
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <v-card variant="text">
    <v-alert v-if="gaps.length" type="warning" variant="tonal" density="compact" class="mb-3">
      Нет мест: {{ gaps.slice(0, 15).join(', ') }}<template v-if="gaps.length > 15">… (всего {{ gaps.length }})</template>.
      Не хватает скриншотов или не прочиталось место.
    </v-alert>

    <v-card-text>
      <div class="d-flex flex-wrap align-center ga-3 mb-3">
        <v-select v-model="period" :items="['Сегодня', 'Неделя', 'История']" label="Вкладка" density="compact"
                  variant="outlined" hide-details style="max-width: 160px" />
        <v-btn variant="tonal" :loading="loading" @click="input.click()">Загрузить скриншоты</v-btn>
        <v-btn :disabled="!rows.length" variant="tonal" @click="download">CSV</v-btn>
        <v-btn :disabled="!rows.length" variant="text" @click="copy(toTsv(rows))">
          {{ copied ? 'Скопировано' : 'Копировать для Sheets' }}
        </v-btn>
      </div>
      <input ref="input" type="file" accept="image/*" multiple hidden @change="onFiles">
      <v-progress-linear v-if="loading" :model-value="progress" class="mb-3" />

      <v-data-table v-if="rows.length" :headers="headers" :items="rows" items-per-page="-1"
                    density="compact" hide-default-footer>
        <template v-for="c in COLUMNS" :key="c.key" #[`item.${c.key}`]="{ item }">
          <v-text-field v-model="item[c.key]" variant="plain" density="compact" hide-details
                        :style="{ minWidth: (widths[c.key] ?? 60) + 'px' }" />
        </template>
      </v-data-table>
    </v-card-text>
  </v-card>
</template>
