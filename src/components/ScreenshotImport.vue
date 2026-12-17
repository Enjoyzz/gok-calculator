<script setup>
import { ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import iMdiCamera from '~icons/mdi/camera-plus-outline'
import iMdiUpload from '~icons/mdi/tray-arrow-up'
import iMdiLock from '~icons/mdi/shield-lock-outline'
import iMdiClose from '~icons/mdi/close'
import { parseWarehouse, libraryIsEmpty } from '@/composable/useScreenshotImport.js'

const props = defineProps({
  // [{ id, name }] — например charmItems / intimacyItems; распознаются только эти предметы
  items: { type: Array, required: true },
})
const emit = defineEmits(['import'])

const dialog = ref(false)
const input = ref(null)
const dragging = ref(false)
const loading = ref(false)
const progress = ref(0)
const snackbar = ref(false)
const message = ref('')
// true — предметы, которых нет на скриншоте, обнуляются
const resetMissing = useLocalStorage('screenshot-import:reset-missing', true)

function notify(text) {
  message.value = text
  snackbar.value = true
}

function buildMessage({ found, weakNames, unreadNames }) {
  const unreadText = unreadNames ? ` Не прочитано количество: ${unreadNames}.` : ''
  if (!found) {
    return (unreadText || 'Подходящие предметы не найдены.') + ' Значения не изменены.'
  }
  return `Распознано предметов: ${found}.`
    + (weakNames ? ` Проверьте: ${weakNames}.` : '')
    + unreadText
}

function onSelect(e) {
  const files = [...e.target.files]
  e.target.value = '' // чтобы можно было выбрать тот же файл повторно
  processFiles(files)
}

function onDrop(e) {
  dragging.value = false
  processFiles([...e.dataTransfer.files])
}

function onDragLeave(e) {
  // переход на дочерний элемент зоны не считается уходом
  if (!e.currentTarget.contains(e.relatedTarget)) dragging.value = false
}

async function processFiles(allFiles) {
  if (loading.value || !allFiles.length) return

  const files = allFiles.filter(f => f.type.startsWith('image/'))
  if (!files.length) return notify('Нужны изображения (скриншоты)')
  if (libraryIsEmpty()) return notify('Библиотека эталонов пуста: разметьте ячейки на странице /cells')

  loading.value = true
  progress.value = 0
  try {
    const ids = props.items.map(i => i.id)
    const { counts, weak = [], unread = [] } = await parseWarehouse(
      files,
      ids,
      p => (progress.value = p * 100),
    )

    const found = Object.keys(counts).length
    // сначала обнуляем (если включено), потом поверх записываем найденное
    const zeros = resetMissing.value
      ? Object.fromEntries(ids.filter(id => !unread.includes(id)).map(id => [id, 0]))
      : {}

    if (found) emit('import', { ...zeros, ...counts })

    const names = list => list.map(id => props.items.find(i => i.id === id)?.name ?? id).join(', ')
    notify(buildMessage({ found, weakNames: names(weak), unreadNames: names(unread) }))

    if (found) dialog.value = false
  } catch (err) {
    console.error(err)
    notify('Не удалось обработать скриншот')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div>
    <v-btn variant="tonal" :prepend-icon="iMdiCamera" @click="dialog = true">
      Заполнить по скриншоту
    </v-btn>

    <v-dialog v-model="dialog" max-width="480" :persistent="loading">
      <!-- гасим drop мимо зоны, иначе браузер откроет файл вместо приложения -->
      <v-card @dragover.prevent @drop.prevent>
        <v-card-title class="d-flex align-center justify-space-between">
          <span class="text-wrap">Заполнить по скриншоту</span>
          <v-btn
            :icon="iMdiClose"
            variant="text"
            size="small"
            aria-label="Закрыть"
            :disabled="loading"
            @click="dialog = false"
          />
        </v-card-title>

        <v-card-text>
          <div
            class="dropzone"
            :class="{ 'dropzone--active': dragging, 'dropzone--busy': loading }"
            role="button"
            tabindex="0"
            @click="!loading && input.click()"
            @keydown.enter.prevent="!loading && input.click()"
            @keydown.space.prevent="!loading && input.click()"
            @dragenter.prevent="dragging = true"
            @dragover.prevent="dragging = true"
            @dragleave="onDragLeave"
            @drop.prevent.stop="onDrop"
          >
            <template v-if="loading">
              <div class="mb-3">Распознаём…</div>
              <v-progress-linear
                :model-value="progress"
                :indeterminate="progress === 0"
                color="primary"
                rounded
              />
            </template>
            <template v-else>
              <v-icon :icon="iMdiUpload" size="40" class="mb-2" />
              <div class="font-weight-medium">Выберите скриншоты склада</div>
              <div class="text-medium-emphasis">
                Можно несколько<span class="d-none d-sm-inline">, или перетащите их сюда</span>
              </div>
              <div class="font-weight-medium text-body-medium mt-3">
                Не обрезайте скриншоты, иначе предметы могут не распознаться
              </div>
            </template>
          </div>

          <v-switch
            v-model="resetMissing"
            label="Сбросить остальные предметы"
            hint="Предметы, которых нет на скриншотах, или которые не распознаются - станут равны 0"
            persistent-hint
            :hide-details="!resetMissing"
            color="primary"
            density="compact"
            class="mt-3"
            :disabled="loading"
          />

          <v-alert :icon="iMdiLock" variant="tonal" density="compact" class="mt-4 text-body-small">
            Скриншоты никуда не отправляются: распознавание идёт прямо в вашем браузере.
            При первом запуске может загрузиться модуль распознавания, поэтому нужен интернет.
          </v-alert>
        </v-card-text>
      </v-card>
    </v-dialog>

    <input ref="input" type="file" accept="image/*" multiple hidden @change="onSelect">
    <v-snackbar v-model="snackbar" timeout="6000">{{ message }}</v-snackbar>
  </div>
</template>

<style scoped>
.dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 160px;
  padding: 24px 16px;
  text-align: center;
  border: 2px dashed rgba(var(--v-border-color), 0.3);
  border-radius: 12px;
  cursor: pointer;
}

.dropzone:hover,
.dropzone:focus-visible,
.dropzone--active {
  border-color: rgb(var(--v-theme-primary));
  background-color: rgba(var(--v-theme-primary), 0.06);
}

.dropzone--busy {
  align-items: stretch;
  cursor: progress;
}
</style>
