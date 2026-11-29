<script setup>
import { ref } from 'vue'
import iMdiCamera from '~icons/mdi/camera-plus-outline'
import { parseWarehouse } from '@/composable/useScreenshotImport.js'
import { charmItems } from '@/config/charm.js'
import { intimacyItems } from '@/config/intimacy.js'
import { meatItems } from '@/config/meat.js'
import { silverItems } from '@/config/silver.js'
import { soldiersItems } from '@/config/soldiers.js'

const allItems = [...charmItems, ...intimacyItems, ...meatItems, ...silverItems, ...soldiersItems]

const props = defineProps({
  // [{ id, icon: { src } }] — например charmItems / intimacyItems
  items: { type: Array, required: true },
})
const emit = defineEmits(['import'])

const input = ref(null)
const loading = ref(false)
const snackbar = ref(false)
const message = ref('')
const resetMissing = ref(true) // true — предметы, которых нет на скриншоте, обнуляются

const toRef = i => ({ id: i.id, src: i.icon.src, bg: i.icon.bg })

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

  loading.value = true
  try {
    const own = props.items.filter(i => i.icon?.src)
    const ownIds = new Set(own.map(i => i.id))
    // предметы других калькуляторов; одинаковые id (medal, chest, forage) — те же иконки, их пропускаем
    const decoys = allItems.filter(i => i.icon?.src && !ownIds.has(i.id))
    const { counts, weak = [], unread = [] } = await parseWarehouse(files, own.map(toRef), undefined, decoys.map(toRef))

    const found = Object.keys(counts).length
    // сначала обнуляем (если включено), потом поверх записываем найденное
    const zeros = resetMissing.value ? Object.fromEntries(own.map(i => [i.id, 0])) : {}
    const payload = { ...zeros, ...counts }
    if (Object.keys(payload).length) emit('import', payload)

    const names = ids => ids.map(id => own.find(i => i.id === id)?.name ?? id).join(', ')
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
<div>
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
      label="Сбрасывать значения предметов, которых нет на скриншоте"
      color="primary"
      density="compact"
      hide-details
    />
  </div>
  <input ref="input" type="file" accept="image/*" multiple hidden @change="onFiles">
  <v-snackbar v-model="snackbar" timeout="4000">{{ message }}</v-snackbar>
</div>
</template>
