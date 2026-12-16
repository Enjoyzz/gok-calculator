<!-- src/components/LegionExport.vue -->
<script setup>
import {computed, ref} from 'vue'
import {useClipboard, useEventListener, useLocalStorage} from '@vueuse/core'
import {
  applyExportOpts,
  buildExport,
  COLUMNS,
  exportOpts,
  exportSettings,
  importSettings,
  isDirty,
  memoryName,
  mergePages,
  nameMemory,
  parseLegionPage,
  saveChanges, terminateLegionOcr,
  clearNameMemory, resetExportOpts,
  toCsv,
  toTsv, warmUpOcr,
} from '@/composable/useLegionImport.js'
import {driveEnabled, driveRead, driveWrite, preloadGsi} from '@/composable/useGoogleDrive.js'
import iMdiCheck from '~icons/mdi/check-circle-outline'
import iMdiCheckboxBlank from '~icons/mdi/checkbox-blank-outline'
import iMdiCheckboxMarked from '~icons/mdi/checkbox-marked'
import iMdiMenuDown from '~icons/mdi/menu-down'
import iMdiFileScv from '~icons/mdi/file-delimited'
import iMdiContentCopy from '~icons/mdi/content-copy'
import iMdiContentSave from '~icons/mdi/content-save'
import iMdiClose from '~icons/mdi/close'
import iMdiInformation from '~icons/mdi/information'
import iMdiImport from '~icons/mdi/import'
import iMdiExport from '~icons/mdi/export'
import iMdiGoogleDrive from '~icons/mdi/google-drive'
import iMdiRestore from '~icons/mdi/restore'
import iMdiDeleteOutline from '~icons/mdi/delete-outline'

const plainCols = COLUMNS.filter((c) => !['name', 'main', 'server', 'active'].includes(c.key))
const TWIN = '__twin__'

const twinTotal = computed(() => rows.value.filter((r) => r.twin).length)
const dirtyCount = computed(() => rows.value.filter(isDirty).length)

const {copy, copied} = useClipboard()

const syncing = ref(false)
const driveUsed = useLocalStorage('legion-drive-used', false)

const confirmClear = ref(false)

const input = ref(null)
const loading = ref(false)
const progress = ref(0)
const rows = ref([])

const defaultColumns = COLUMNS.filter((c) => c.export).map((c) => c.key)
const requiredColumns = COLUMNS.filter((c) => c.readonly && c.export).map((c) => c.key)

// выбор колонок хранится в exportOpts: сохраняется в браузере и синхронизируется вместе с остальными настройками
const selectedColumns = computed(() => [...new Set([...(exportOpts.value.columns ?? defaultColumns), ...requiredColumns])])
const isSelected = (key) => selectedColumns.value.includes(key)

function setSelected(key, on) {
  const cur = new Set(selectedColumns.value)
  if (on) cur.add(key)
  else cur.delete(key)
  exportOpts.value.columns = COLUMNS.map((c) => c.key).filter((k) => cur.has(k)) // порядок как в таблице
}

const headers = COLUMNS.map((c) => ({
  title: c.title,
  key: c.key,
  sortable: false,
  export: c.export,
  readonly: c.readonly
}))

const widths = {name: 220, server: 110, contribution: 110}

const legionSize = computed(() => Number(exportOpts.value.legionSize) || 0)

const gaps = computed(() => {
  if (!rows.value.length) return []
  const have = new Set(rows.value.map((r) => r.rank))
  const max = legionSize.value || rows.value.at(-1).rank
  return Array.from({length: max}, (_, i) => i + 1).filter((n) => !have.has(n))
})

// места больше размера легиона: скорее всего, ошибка OCR
const overflow = computed(() => (legionSize.value ? rows.value.filter((r) => r.rank > legionSize.value) : []))

const settingsInput = ref(null)
const snack = ref({show: false, text: ''})

const exp = computed(() => buildExport(rows.value, selectedColumns.value, exportOpts.value))
const sumItems = COLUMNS.filter((c) => c.sum).map((c) => ({title: c.title, value: c.key}))
const sepItems = [{title: 'запятая', value: ', '}, {title: 'точка с запятой', value: '; '}]

const twinsByMain = computed(() => {
  const m = new Map()
  for (const r of rows.value) if (r.mainId) m.set(r.mainId, (m.get(r.mainId) ?? 0) + 1)
  return m
})
const twinsOf = (r) => twinsByMain.value.get(r.entryId) ?? 0


const tableRows = computed(() => [...rows.value].sort((a, b) => Number(b.fresh) - Number(a.fresh)))
const freshCount = computed(() => rows.value.filter((r) => !r.known).length)

// по умолчанию в списке сам игрок; выбрать можно только основных (не твинов)
function mainItems(item) {
  const items = [
    {title: item.name || '—', value: item.entryId},
    {title: 'Твин (основы нет в списке)', value: TWIN},
  ]
  for (const r of rows.value) {
    if (!r.twin && r.active && r.entryId !== item.entryId) items.push({title: r.name, value: r.entryId})
  }
  if (item.mainId && !rows.value.some((r) => r.entryId === item.mainId)) {
    items.push({title: `${memoryName(item.mainId) ?? '?'} (нет в списке)`, value: item.mainId})
  }
  return items
}

// ничего не пишем в память: сохранение по кнопке
function setMain(item, v) {
  if (v === item.entryId) {
    item.twin = false;
    item.mainId = null
  } else if (v === TWIN) {
    item.twin = true;
    item.mainId = null
  } else {
    item.twin = true;
    item.mainId = v
  }
}

function save() {
  snack.value = {show: true, text: `Сохранено записей: ${saveChanges(rows.value)}`}
}


useEventListener(window, 'beforeunload', (e) => {
  if (dirtyCount.value) e.preventDefault()
})

const rowProps = ({item}) => {
  if (!item.known) return {style: 'background: rgba(var(--v-theme-warning), 0.15)'}
  if (!item.active) return {style: 'opacity: 0.45'}
  if (item.twin) return {style: 'background: rgba(var(--v-theme-primary), 0.1)'}
}

async function onFiles(e) {
  // порядок прокрутки: по времени файла, при равенстве по имени
  // const files = [...e.target.files]
  const files = [...e.target.files].sort(
    (a, b) => a.lastModified - b.lastModified || a.name.localeCompare(b.name),
  )
  e.target.value = ''
  if (!files.length) return

  loading.value = true
  progress.value = 0
  try {
    rows.value = []
    const pages = []
    for (const [i, f] of files.entries()) {
      pages.push(await parseLegionPage(f, {
        onProgress: (p) => { progress.value = ((i + p) / files.length) * 100 },
      }))
    }
    progress.value = 100
    rows.value = mergePages(pages, legionSize.value)
  } finally {
    loading.value = false
  }
}

function download() {
  console.log('selectedColumns', selectedColumns.value)
  const url = URL.createObjectURL(
    new Blob([toCsv(exp.value, {header: exportOpts.value.copyHeader})], {type: 'text/csv;charset=utf-8'})
  )
  const a = Object.assign(document.createElement('a'), {href: url, download: 'legion.csv'})
  a.click()
  URL.revokeObjectURL(url)
}

function saveSettings() {
  const url = URL.createObjectURL(
    new Blob([exportSettings({export: exportOpts.value})], {type: 'application/json'})
  )
  Object.assign(document.createElement('a'), {href: url, download: 'legion-settings.json'}).click()
  URL.revokeObjectURL(url)
}

async function loadSettings(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  try {
    const text = await file.text()
    const {added, updated, export: remoteOpts} = importSettings(text)
    applyExportOpts(remoteOpts)
    snack.value = {show: true, text: `Ников добавлено: ${added}, обновлено: ${updated}`}
  } catch (err) {
    console.error(err)
    snack.value = {show: true, text: 'Неверный файл настроек'}
  }
}

async function syncDrive() {
  syncing.value = true
  try {
    let message = 'Синхронизировано'
    const remote = await driveRead()
    if (remote) {
      const {added, updated, export: remoteOpts} = importSettings(remote)
      applyExportOpts(remoteOpts)
      message = `С Диска: добавлено ${added}, обновлено ${updated}`
    }
    await driveWrite(exportSettings({export: exportOpts.value}))
    snack.value = {show: true, text: message}
    driveUsed.value = true
  } catch (e) {
    console.error(e)
    snack.value = {show: true, text: 'Не удалось синхронизировать с Google Диском'}
  } finally {
    syncing.value = false
  }
}

function resetSettings() {
  resetExportOpts()
  snack.value = {show: true, text: 'Настройки экспорта сброшены'}
}

async function doClearMemory() {
  clearNameMemory()
  rows.value.forEach((r) => { r.known = false }) // строки в таблице снова можно сохранить как новые
  confirmClear.value = false
  if (driveEnabled && driveUsed.value) {
    try {
      await driveWrite(exportSettings({export: exportOpts.value}))
    } catch (e) {
      console.error(e)
    }
  }
  snack.value = {show: true, text: 'Память ников очищена'}
}

onMounted(() => {
  if (driveEnabled && driveUsed.value) preloadGsi()
})

onUnmounted(terminateLegionOcr)
</script>

<template>
  <v-card variant="text">
    <v-alert
      v-if="gaps.length"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
      :icon="iMdiInformation"
      :close-icon="iMdiClose"
    >
      Нет мест: {{ gaps.slice(0, 15).join(', ') }}
      <template v-if="gaps.length > 15">… (всего {{ gaps.length }})</template>
      .
      Не хватает скриншотов или не прочиталось место.
    </v-alert>

    <v-alert v-if="overflow.length" type="warning" variant="tonal" density="compact" class="mb-3">
      Места выше размера легиона: {{ overflow.map((r) => r.rank).join(', ') }}. Проверьте распознавание.
    </v-alert>

    <v-alert v-if="freshCount" type="info" variant="tonal" density="compact" class="mb-3">
      Новых или не узнанных ников: {{ freshCount }}, они вверху таблицы. Проверьте по картинке: новичок это или сменил
      ник.
    </v-alert>

    <input ref="settingsInput" type="file" accept="application/json,.json" hidden @change="loadSettings">
    <input ref="input" type="file" accept="image/*" multiple hidden @change="onFiles">

    <v-snackbar v-model="snack.show" timeout="4000">{{ snack.text }}</v-snackbar>

    <v-card-text>
      <div class="d-flex flex-wrap align-center ga-3 mb-3">

        <v-btn variant="tonal" :loading="loading"  @click="warmUpOcr(); input.click()">
          Загрузить скриншоты
        </v-btn>

        <v-spacer/>

        <v-btn
          :prepend-icon="iMdiContentSave"
          variant="tonal"
          color="primary"
          :disabled="!dirtyCount"
          @click="save"
        >
          Сохранить ({{ dirtyCount }})
        </v-btn>

        <v-menu
          :close-on-content-click="false"
          max-width="300"
        >
          <template v-slot:activator="{ props }">
            <v-btn
              v-bind="props"
              variant="text"
              :append-icon="iMdiMenuDown"
            >
              Настройки
            </v-btn>
          </template>

          <v-sheet>
            <v-card-text>
              <v-text-field
                v-model.number="exportOpts.legionSize"
                type="number" min="0" max="500"
                label="Участников в легионе"
                hint="0 — не задано"
                persistent-hint
                variant="outlined" density="compact"
              />
            </v-card-text>
            <v-list prepend-gap="10">
              <v-list-item
                :prepend-icon="iMdiExport"
                @click="saveSettings"
                title="Сохранить настройки"
              >
                <template #title>
                    <span class="text-wrap">
                      Экспортировать в файл
                    </span>
                </template>
              </v-list-item>

              <v-list-item
                :prepend-icon="iMdiImport"
                @click="settingsInput.click()"
              >
                <template #title>
                    <span class="text-wrap">
                      Импортировать из файла
                    </span>
                </template>
              </v-list-item>

              <v-list-item
                v-if="driveEnabled"
                @click="syncDrive"
              >
                <template #prepend>
                  <v-progress-circular
                    v-if="syncing"
                    indeterminate
                    width="2"
                    size="24"
                  />
                  <v-icon v-else :icon="iMdiGoogleDrive"/>
                </template>
                <template #title>
                  <div class="text-wrap">
                    Синхронизация с GoogleDrive
                  </div>
                  <div class="text-wrap text-body-small text-medium-emphasis">
                    Запомненные ники и другие настройки хранятся в скрытой папке вашего Google Диска, доступной только этому приложению.
                  </div>
                </template>
              </v-list-item>
              <v-divider />
              <v-list-item :prepend-icon="iMdiRestore" title="Сбросить настройки экспорта" @click="resetSettings" />
              <v-list-item
                :prepend-icon="iMdiDeleteOutline"
                title="Очистить память ников"
                base-color="error"
                @click="confirmClear = true"
              />
            </v-list>
          </v-sheet>


        </v-menu>
        <v-menu
          :close-on-content-click="false"
          variant="text"
        >
          <template v-slot:activator="{ props }">
            <v-btn
              v-bind="props"
              variant="text"
              :append-icon="iMdiMenuDown"
            >
              Экспорт
            </v-btn>
          </template>

          <v-sheet>
            <v-card-text>
              <div class="text-caption mb-1">Твины ({{ twinTotal }})</div>
              <v-btn-toggle v-model="exportOpts.mode" mandatory density="compact" divided color="primary">
                <v-btn value="split">Раздельно</v-btn>
                <v-btn value="skip">Без твинов</v-btn>
                <v-btn value="merge">Склеить</v-btn>
              </v-btn-toggle>

              <v-switch
                v-model="exportOpts.copyHeader"
                label="Копировать с заголовками"
                color="primary"
                density="compact"
                hide-details
              />

              <v-switch
                v-if="exportOpts.mode === 'split'"
                :model-value="isSelected('main')"
                label="Колонка «Основной ник»"
                color="primary"
                density="compact"
                hide-details
                @update:model-value="(v) => setSelected('main', v)"
              />

              <template v-if="exportOpts.mode !== 'split'">
                <v-select
                  v-if="exportOpts.mode === 'merge'"
                  v-model="exportOpts.sumKeys"
                  :items="sumItems"
                  multiple chips
                  label="Суммировать с твинами"
                  variant="outlined" density="compact" hide-details class="mt-3"
                />
                <v-switch v-model="exportOpts.listNames" label="Список имён твинов" color="primary" density="compact"
                          hide-details/>
                <v-select
                  v-if="exportOpts.listNames"
                  v-model="exportOpts.sep"
                  :items="sepItems"
                  label="Разделитель"
                  variant="outlined" density="compact" hide-details
                />
              </template>
            </v-card-text>
            <v-list prepend-gap="10">
              <v-list-item
                :disabled="!rows.length"
                :prepend-icon="iMdiFileScv"
                @click="download" title="CSV"
              />
              <v-list-item
                :disabled="!rows.length"
                :prepend-icon="iMdiContentCopy"
                @click="copy(toTsv(exp, { header: exportOpts.copyHeader }))"
              >
                <template #title>
                  {{ copied ? 'Скопировано' : 'Копировать' }}
                </template>
              </v-list-item>
            </v-list>
          </v-sheet>
        </v-menu>
      </div>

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


    </v-card-text>

    <v-data-table
      v-if="rows.length > 0"
      :headers="headers"
      :items="tableRows"
      :row-props="rowProps"
      :height="rows.length > 8 ? '69dvh' : undefined"
      items-per-page="-1"
      density="compact"
      hover
      fixed-header
      hide-default-footer
      class="legion-table"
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
          :style="{minWidth: (widths[c.key] ?? 100) + 'px'}"
        />
      </template>

      <template #item.main="{ item }">
        <v-autocomplete
          :model-value="item.mainId ?? (item.twin ? TWIN : item.entryId)"
          :items="mainItems(item)"
          :disabled="twinsOf(item) > 0"
          variant="plain" density="compact" hide-details
          style="min-width: 200px"
          @update:model-value="(v) => setMain(item, v)"
        >
          <template #append-inner>
            <v-chip v-if="twinsOf(item)" size="x-small" class="me-1">+{{ twinsOf(item) }}</v-chip>
          </template>
        </v-autocomplete>
      </template>

      <template #item.active="{ item }">
        <v-checkbox-btn
          v-model="item.active"
          density="compact"
          :true-icon="iMdiCheckboxMarked"
          :false-icon="iMdiCheckboxBlank"
        />
      </template>

      <template #item.server="{ item }">
        <div style="min-width: 100px">
          <div class="d-flex ga-1 mt-3">
            <v-chip v-if="!item.known" size="x-small" color="warning" variant="flat">новый</v-chip>
            <v-chip v-if="item.twin" size="x-small" color="primary" variant="tonal">твин</v-chip>
            <v-chip v-if="item.known && isDirty(item)" size="x-small" variant="outlined">изменён</v-chip>
          </div>
          <v-text-field
            v-model="item.server"
            variant="plain"
            density="compact"
            hide-details
          />
        </div>
      </template>

      <template #item.name="{ item }">
        <div style="min-width: 260px">
          <img v-if="item.nameImg" :src="item.nameImg" style="display: block; max-width: 100%;" alt="">
          <v-text-field
            v-model="item.name"
            variant="outlined"
            density="compact"
            class="mt-1"
            hide-details
            :append-inner-icon="item.known ? iMdiCheck : undefined"
          />
        </div>
      </template>

      <template #headers="{ columns }">
        <tr>
          <template v-for="column in columns" :key="column.key">
            <th>
              <v-checkbox
                v-if="!['active', 'status'].includes(column.key)"
                :model-value="isSelected(column.key)"
                :disabled="column.readonly"
                density="compact"
                hide-details
                :true-icon="iMdiCheckboxMarked"
                :false-icon="iMdiCheckboxBlank"
                @update:model-value="(v) => setSelected(column.key, v)"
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

    <v-dialog v-model="confirmClear" max-width="420">
      <v-card>
        <v-card-title>Очистить память ников?</v-card-title>
        <v-card-text>
          Будут удалены {{ nameMemory.length }} запомненных ников вместе с твинами и отметками «активный».
          Если вы пользуетесь синхронизацией, запись на Google Диске тоже будет очищена.
          Сначала можно сохранить настройки в файл.
        </v-card-text>
        <v-card-actions>
          <v-btn @click="saveSettings">Скачать файл</v-btn>
          <v-spacer />
          <v-btn @click="confirmClear = false">Отмена</v-btn>
          <v-btn color="error" variant="flat" @click="doClearMemory">Очистить</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<style scoped>
.legion-table :deep(thead th) {
  background: rgb(var(--v-theme-surface)) !important; /* свой слот #headers: страхуемся, чтобы строки не просвечивали */
  white-space: nowrap;
  vertical-align: bottom;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity)) !important;
}
.legion-table :deep(tbody td) {
  vertical-align: middle;
  padding-block: 2px;
}
.legion-table :deep(thead .v-label) {
  opacity: 1; /* подписи в шапке не блёклые */
}
</style>
