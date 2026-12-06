<script setup>
// Служебная страница: разметка эталонных ячеек для распознавания склада.
// Загружаете скриншот → подписываете нужные предметы → «Скачать» → кладёте файл в src/config/cell-library.json.
import { ref, computed } from 'vue'
import {
  detectCells, cellFeature, cellThumbnail, matchCell, featureDistance,
  featureToBase64, getLibrary,
} from '@/composable/useScreenshotImport.js'
import { charmItems } from '@/config/charm.js'
import { intimacyItems } from '@/config/intimacy.js'
import { meatItems } from '@/config/meat.js'
import { silverItems } from '@/config/silver.js'
import { soldiersItems } from '@/config/soldiers.js'

definePage({
  path: '/cells',
  name: 'Cells',
  meta: { title: 'Эталоны ячеек', sidebar: false },
})

const FOREIGN = '_'

const options = [
  { title: 'Чужое (не нужно)', value: FOREIGN },
  ...[...new Map(
    [...charmItems, ...intimacyItems, ...meatItems, ...silverItems, ...soldiersItems].map(i => [i.id, i]),
  ).values()].map(i => ({ title: `${i.name} (${i.id})`, value: i.id, icon: i.icon })),
]

const entries = ref(getLibrary().map(e => ({ id: e.id, f: e.f }))) // текущая библиотека (из cell-library.json)
const cells = ref([])
const loading = ref(false)
const input = ref(null)
const snackbar = ref(false)
const message = ref('')

function toast(text) {
  message.value = text
  snackbar.value = true
}

async function onFiles(e) {
  const files = [...e.target.files]
  e.target.value = ''
  if (!files.length) return

  loading.value = true
  try {
    const result = []
    for (const file of files) {
      for (const c of await detectCells(file)) {
        const f = cellFeature(c.bitmap, c.x, c.y, c.cell)
        const m = matchCell(c.bitmap, c.x, c.y, c.cell, entries.value)
        result.push({
          key: `${file.name}-${c.x}-${c.y}-${result.length}`,
          thumb: cellThumbnail(c.bitmap, c.x, c.y, c.cell),
          f,
          label: m.id, // подсказка: уже известный предмет подставляется сам
          autoId: m.id,
          known: !!m.id,
        })
      }
    }
    cells.value = result
    toast(`Ячеек: ${result.length}, уже известных: ${result.filter(c => c.known).length}`)
  } catch (err) {
    console.error(err)
    toast('Не удалось нарезать скриншот')
  } finally {
    loading.value = false
  }
}

const SAME_CELL_RANK = 15 // эталоны ближе этого — одна и та же ячейка (похожие предметы дальше 25)

function addLabeled() {
  let added = 0
  let replaced = 0
  for (const c of cells.value) {
    if (!c.label || c.label === c.autoId) continue // пусто либо уже узнаётся
    const dup = entries.value.some(e => e.id === c.label && featureDistance(c.f, e.f).rank < 4)
    if (dup) continue

    // новая подпись заменяет старую для той же ячейки (например, раньше отмечена «чужой», теперь это предмет)
    const before = entries.value.length
    entries.value = entries.value.filter(e => e.id === c.label || featureDistance(c.f, e.f).rank >= SAME_CELL_RANK)
    replaced += before - entries.value.length

    entries.value.push({ id: c.label, f: c.f })
    added++
  }
  for (const c of cells.value) { c.known = !!c.label; c.autoId = c.label }
  toast(`Добавлено: ${added}, заменено старых подписей: ${replaced}. Скачайте файл и положите в src/config/cell-library.json`)
}

function download() {
  const json = JSON.stringify(entries.value.map(e => ({ id: e.id, f: featureToBase64(e.f) })))
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  a.download = 'cell-library.json'
  a.click()
  URL.revokeObjectURL(a.href)
}

const stats = computed(() => {
  const m = {}
  for (const e of entries.value) m[e.id] = (m[e.id] ?? 0) + 1
  return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0]))
})
</script>

<template>
  <v-container>
    <div class="text-title-large mb-2">Эталоны ячеек</div>
    <div class="text-body-medium text-medium-emphasis mb-4">
      Загрузите скриншот склада (лучше оригинал с телефона), подпишите только нужные предметы, остальные оставьте пустыми,
      нажмите «Добавить в библиотеку» и скачайте файл. «Чужое» нужно лишь для редкого случая, когда незнакомый
      предмет ошибочно принимается за свой.
    </div>

    <div class="d-flex flex-wrap ga-3 mb-4">
      <v-btn variant="tonal" :loading="loading" @click="input.click()">Загрузить скриншоты</v-btn>
      <v-btn color="primary" variant="tonal" :disabled="!cells.length" @click="addLabeled">
        Добавить в библиотеку
      </v-btn>
      <v-btn variant="text" :disabled="!entries.length" @click="download">
        Скачать cell-library.json ({{ entries.length }})
      </v-btn>
    </div>
    <input ref="input" type="file" accept="image/*" multiple hidden @change="onFiles">

    <div v-if="stats.length" class="d-flex flex-wrap ga-2 mb-4">
      <v-chip v-for="[id, n] in stats" :key="id" size="small" variant="tonal">{{ id }} ×{{ n }}</v-chip>
    </div>

    <v-row>
      <v-col v-for="c in cells" :key="c.key" cols="6" sm="4" md="3" lg="2">
        <v-card variant="outlined" class="pa-2">
          <img :src="c.thumb" width="96" height="96" class="d-block mx-auto mb-2" alt="">
          <v-select
            v-model="c.label"
            :items="options"
            density="compact"
            variant="outlined"
            hide-details
            clearable
            placeholder="предмет"
            autocomplete="off"
            :color="c.known ? 'success' : undefined"
          >
            <template v-slot:item="{ props: itemProps, item }">
              <v-list-item v-bind="itemProps">
                <GokIcon :icon="item.icon" :size="48" />
              </v-list-item>
            </template>
          </v-select>
        </v-card>
      </v-col>
    </v-row>

    <v-snackbar v-model="snackbar" timeout="5000">{{ message }}</v-snackbar>
  </v-container>
</template>
