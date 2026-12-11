<!-- src/components/LegionExport.vue -->
<script setup>
import {computed, ref} from 'vue'
import {useClipboard, useLocalStorage} from '@vueuse/core'
import {
  COLUMNS,
  exportSettings,
  importSettings,
  mergePages,
  nameMemory,
  parseLegionPage,
  rememberName,
  toCsv,
  toTsv
} from '@/composable/useLegionImport.js'
import {driveEnabled, driveRead, driveWrite, preloadGsi} from '@/composable/useGoogleDrive.js'
import iMdiCheck from '~icons/mdi/check-circle-outline'
import iMdiCheckboxBlank from '~icons/mdi/checkbox-blank-outline'
import iMdiCheckboxMarked from '~icons/mdi/checkbox-marked'

const plainCols = COLUMNS.filter((c) => !['name', 'twin'].includes(c.key))
const {copy, copied} = useClipboard()

const syncing = ref(false)
const driveUsed = useLocalStorage('legion-drive-used', false)

const input = ref(null)
const loading = ref(false)
const progress = ref(0)
const rows = ref([])

const includeTwins = ref(false)
const exportRows = computed(() => (includeTwins.value ? rows.value : rows.value.filter((r) => !r.twin)))
const twinCount = computed(() => rows.value.filter((r) => r.twin).length)

const headers = COLUMNS.map((c) => ({
  title: c.title,
  key: c.key,
  sortable: false,
  export: c.export,
  readonly: c.readonly
}))

const selected = reactive(
  Object.fromEntries(headers.map((c) => [c.key, !!c.export]))
)

const selectedColumns = computed(() =>
  headers.filter((c) => selected[c.key]).map((c) => c.key)
)

const widths = {name: 220, server: 110, contribution: 110}

const gaps = computed(() => {
  if (!rows.value.length) return []
  const have = new Set(rows.value.map((r) => r.rank))
  const max = rows.value.at(-1).rank
  return Array.from({length: max}, (_, i) => i + 1).filter((n) => !have.has(n))
})

const settingsInput = ref(null)
const snack = ref({show: false, text: ''})

async function onFiles(e) {
  // порядок как выбрали: сверху вниз по списку
  const files = [...e.target.files]
  e.target.value = ''
  if (!files.length) return

  loading.value = true
  progress.value = 0
  try {
    rows.value = []
    const pages = []
    for (const [i, f] of files.entries()) {
      pages.push(await parseLegionPage(f, {
        firstPage: i === 0,
        onProgress: (p) => {
          progress.value = ((i + p) / files.length) * 100
        }
      }))
    }
    progress.value = 100
    rows.value = mergePages(pages)
  } finally {
    loading.value = false
  }
}

function download() {
  console.log('selectedColumns', selectedColumns.value)
  const url = URL.createObjectURL(
    new Blob([toCsv(exportRows.value, selectedColumns.value)], {type: 'text/csv;charset=utf-8'})
  )
  const a = Object.assign(document.createElement('a'), {href: url, download: 'legion.csv'})
  a.click()
  URL.revokeObjectURL(url)
}

function saveSettings() {
  const url = URL.createObjectURL(
    new Blob([exportSettings({columns: selectedColumns.value})], {type: 'application/json'})
  )
  Object.assign(document.createElement('a'), {href: url, download: 'legion-settings.json'}).click()
  URL.revokeObjectURL(url)
}

async function loadSettings(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  try {
    const {added, updated, columns} = importSettings(await file.text())
    if (columns) for (const c of headers) if (!c.readonly) selected[c.key] = columns.includes(c.key)
    snack.value = {show: true, text: `Ников добавлено: ${added}, обновлено: ${updated}`}
  } catch {
    snack.value = {show: true, text: 'Неверный файл настроек'}
  }
}

async function syncDrive() {
  syncing.value = true
  try {
    let text = 'Синхронизировано'
    const remote = await driveRead()
    if (remote) {
      const {added, updated, columns} = importSettings(remote)
      if (columns) for (const c of headers) if (!c.readonly) selected[c.key] = columns.includes(c.key)
      text = `С Диска: добавлено ${added}, обновлено ${updated}`
    }
    await driveWrite(exportSettings({columns: selectedColumns.value}))
    snack.value = {show: true, text}
    driveUsed.value = true
  } catch (e) {
    console.error(e)
    snack.value = {show: true, text: 'Не удалось синхронизировать с Google Диском'}
  } finally {
    syncing.value = false
  }
}

watch(includeTwins, (value) => {
  selected.twin = value
}, {immediate: true})

watch(() => selected.twin, (value) => {
  includeTwins.value = value
}, {immediate: true})

onMounted(() => {
  if (driveEnabled && driveUsed.value) preloadGsi()
})
</script>

<template>
  <v-card variant="text">
    <v-alert
      v-if="gaps.length"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      Нет мест: {{ gaps.slice(0, 15).join(', ') }}
      <template v-if="gaps.length > 15">… (всего {{ gaps.length }})</template>
      .
      Не хватает скриншотов или не прочиталось место.
    </v-alert>

    <v-card-text>
      <div class="d-flex flex-wrap align-center ga-3 mb-3">
        <v-btn variant="tonal" :loading="loading" @click="input.click()">
          Загрузить скриншоты
        </v-btn>
        <v-btn variant="text" @click="saveSettings">Сохранить настройки</v-btn>
        <v-btn variant="text" @click="settingsInput.click()">Загрузить настройки</v-btn>
        <input ref="settingsInput" type="file" accept="application/json,.json" hidden @change="loadSettings">
        <div v-if="driveEnabled">
          <v-btn variant="tonal" :loading="syncing" @click="syncDrive">
            Синхронизировать с Google Диском
          </v-btn>
          <div class="text-caption text-medium-emphasis">
            Запомненные ники хранятся в скрытой папке вашего Google Диска, доступной только этому приложению.
          </div>
        </div>
        <v-snackbar v-model="snack.show" timeout="4000">{{ snack.text }}</v-snackbar>
        <v-btn :disabled="!rows.length" variant="text" @click="rows.forEach((r) => rememberName(r, true))">
          Запомнить все ники
        </v-btn>
        <v-switch
          v-model="includeTwins"
          color="primary"
          density="compact"
          hide-details
          :label="`Включать твинов (${twinCount})`"
        />
        <v-btn :disabled="!rows.length" variant="tonal" @click="download">CSV</v-btn>
        <v-btn :disabled="!rows.length" variant="text" @click="copy(toTsv(exportRows, selectedColumns))">
          {{ copied ? 'Скопировано' : 'Копировать для Sheets' }}
        </v-btn>
      </div>
      <input ref="input" type="file" accept="image/*" multiple hidden @change="onFiles">

      <div class="text-caption text-medium-emphasis mt-2">Запомнено ников: {{ nameMemory.length }}</div>

      <v-progress-linear
        v-if="loading"
        color="black"
        :indeterminate="progress === 0"
        height="20"
        :model-value="progress"
        class="mb-3"
      >
        <span
          v-if="progress > 0"
          class="text-body-small"
          :class="{'text-white': progress > 50}"
        >
          {{ progress.toFixed() }}%
        </span>
      </v-progress-linear>

      <v-data-table
        v-if="rows.length > 0"
        :headers="headers"
        :items="rows"
        items-per-page="-1"
        density="compact"
        striped="odd"
        fixed-header
      >
        <template
          v-for="c in plainCols"
          :key="c.key"
          #[`item.${c.key}`]="{ item }"
        >
          <v-text-field
            v-model="item[c.key]"
            variant="plain"
            density="compact"
            hide-details
            :style="{minWidth: (widths[c.key] ?? 60) + 'px'}"
          />
        </template>

        <template #item.twin="{ item }">
          <div style="min-width: 100px">
            <v-checkbox-btn
              :model-value="item.twin"
              density="compact"
              :true-icon="iMdiCheckboxMarked"
              :false-icon="iMdiCheckboxBlank"
              @update:model-value="(v) => { item.twin = v; rememberName(item) }"
            />
          </div>
        </template>

        <template #item.name="{ item }">
          <div style="min-width: 260px">
            <img v-if="item.nameImg" :src="item.nameImg" style="display: block; max-width: 100%" alt="">
            <v-text-field
              v-model="item.name"
              variant="plain"
              density="compact"
              hide-details
              :append-inner-icon="item.known ? iMdiCheck : undefined"
              @update:focused="(f) => !f && rememberName(item)"
            />
          </div>
        </template>

        <template #headers="{ columns }">
          <tr>
            <template v-for="column in columns" :key="column.key">
              <th>
                <v-checkbox
                  :model-value="selected[column.key] ?? false"
                  :disabled="column.readonly"
                  density="compact"
                  hide-details
                  :true-icon="iMdiCheckboxMarked"
                  :false-icon="iMdiCheckboxBlank"
                  @update:model-value="(v) => (selected[column.key] = v)"
                >
                  <template #label>
                    <div class="ps-3 text-body-small">{{ column.title }}</div>
                  </template>
                </v-checkbox>
              </th>
            </template>
          </tr>
        </template>
      </v-data-table>
    </v-card-text>
  </v-card>
</template>
