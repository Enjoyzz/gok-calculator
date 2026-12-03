<script setup>
import { ref } from 'vue'
import iMdiCamera from '~icons/mdi/camera-plus-outline'
import { parseWarehouse, libraryIsEmpty } from '@/composable/useScreenshotImport.js'

const props = defineProps({
  // [{ id, name }] — например charmItems / intimacyItems; распознаются только эти предметы
  items: { type: Array, required: true },
})
const emit = defineEmits(['import'])

const input = ref(null)
const loading = ref(false)
const snackbar = ref(false)
const message = ref('')
const resetMissing = ref(false) // true — предметы, которых нет на скриншоте, обнуляются

function buildMessage({ found, weakNames, unreadNames }) {
  if (found) {
    return `Распознано предметов: ${found}.`
      + (weakNames ? ` Проверьте: ${weakNames}.` : '')
      + (unreadNames ? ` Не прочитано количество: ${unreadNames}.` : '')
  }
  if (resetMissing.value) return 'Ничего не распознано, предметы сброшены'
  return 'Подходящие предметы не найдены'
}

async function onFiles(e) {
  const files = [...e.target.files]
  e.target.value = '' // чтобы можно было выбрать тот же файл повторно
  if (!files.length) return

  if (libraryIsEmpty()) {
    message.value = 'Библиотека эталонов пуста: разметьте ячейки на странице /cells'
    snackbar.value = true
    return
  }

  loading.value = true
  try {
    const ids = props.items.map(i => i.id)
    const { counts, weak = [], unread = [] } = await parseWarehouse(files, ids)

    const found = Object.keys(counts).length
    // сначала обнуляем (если включено), потом поверх записываем найденное
    const zeros = resetMissing.value ? Object.fromEntries(ids.map(id => [id, 0])) : {}
    const payload = { ...zeros, ...counts }
    if (Object.keys(payload).length) emit('import', payload)

    const names = list => list.map(id => props.items.find(i => i.id === id)?.name ?? id).join(', ')
    message.value = buildMessage({ found, weakNames: names(weak), unreadNames: names(unread) })
  } catch (err) {
    console.error(err)
    message.value = 'Не удалось обработать скриншот'
  } finally {
    loading.value = false
    snackbar.value = true
  }
}
</script>

<template>
  <div class="d-flex flex-wrap align-center ga-3">
    <v-btn
      variant="tonal"
      :prepend-icon="iMdiCamera"
      :loading="loading"
      @click="input.click()"
    >
      Заполнить по скриншоту
    </v-btn>
    <v-switch
      v-model="resetMissing"
      label="Сбросить остальные предметы"
      color="primary"
      density="compact"
      hide-details
    />
  </div>
  <input ref="input" type="file" accept="image/*" multiple hidden @change="onFiles">
  <v-snackbar v-model="snackbar" timeout="4000">{{ message }}</v-snackbar>
</template>
