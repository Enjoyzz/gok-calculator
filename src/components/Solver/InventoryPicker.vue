<script setup>
import { computed, ref } from 'vue';
import ShapePreview from './ShapePreview.vue';
import { SHAPES } from './shapes';
import { ICONS, COLORS } from './icons';
import { recognizeInventory, fileToImageData } from './recognize';

const inventory = defineModel({ type: Array, required: true });

const props = defineProps({
  used: { type: Object, default: () => ({}) }, // kindId -> сколько штук использовано
});

const dialog = ref(false);
const size = ref(4);
const color = ref('red');
const shapes = computed(() => SHAPES[size.value]);

const idOf = (i) => `${color.value}-${size.value}-${i}`;

function add(i) {
  const id = idOf(i);
  const found = inventory.value.find((k) => k.id === id);
  if (found) found.count++;
  else inventory.value.push({ id, color: color.value, cells: shapes.value[i], count: 1 });
}

// убрать один экземпляр
function remove(kind) {
  kind.count--;
  if (kind.count <= 0) inventory.value = inventory.value.filter((x) => x.id !== kind.id);
}

const countOf = (i) => inventory.value.find((k) => k.id === idOf(i))?.count ?? 0;

const hasResult = computed(() => Object.keys(props.used).length > 0);
const usedTotal = computed(() => Object.values(props.used).reduce((s, n) => s + n, 0));

// каждый экземпляр отдельным элементом; первые N экземпляров типа считаются использованными
const pieces = computed(() =>
  inventory.value.flatMap((k) =>
    Array.from({ length: k.count }, (_, n) => ({
      key: `${k.id}-${n}`,
      kind: k,
      used: n < (props.used[k.id] ?? 0),
    })),
  ),
);

const fileInput = ref(null);
const recognizing = ref(false);
const snackbar = ref({ show: false, text: '' });

async function onFile(e) {
  const file = e.target.files?.[0];
  e.target.value = ''; // чтобы можно было выбрать тот же файл снова
  if (!file) return;

  recognizing.value = true;
  try {
    const { inventory: found, failed } = recognizeInventory(await fileToImageData(file));

    for (const item of found) {
      const exist = inventory.value.find((k) => k.id === item.id);
      if (exist) exist.count += item.count;
      else inventory.value.push(item);
    }

    const total = found.reduce((s, k) => s + k.count, 0);
    let text = `Распознано фигур: ${total}`;
    if (failed.length) {
      text += `. Не распознаны: ${failed.map((f) => `ряд ${f.row}, №${f.col}`).join('; ')}`;
    }
    snackbar.value = { show: true, text };
  } catch {
    snackbar.value = { show: true, text: 'Не удалось прочитать изображение' };
  } finally {
    recognizing.value = false;
  }
}
</script>

<template>
  <section>
    <div class="d-flex flex-wrap ga-2">
      <v-btn color="primary" @click="dialog = true">Добавить фигуры</v-btn>
      <v-btn variant="tonal" :loading="recognizing" @click="fileInput.click()">Из скриншота</v-btn>
      <v-btn v-if="inventory.length" variant="text" @click="inventory = []">Очистить все фигуры</v-btn>
    </div>
    <input ref="fileInput" type="file" accept="image/*" hidden @change="onFile" />
    <v-snackbar v-model="snackbar.show" timeout="6000">{{ snackbar.text }}</v-snackbar>

    <h4 class="mt-4" v-if="pieces.length">
      В наличии
      <small>(клик по фигуре — удалить)</small>
      <small v-if="hasResult"> · использовано {{ usedTotal }} из {{ pieces.length }}</small>
    </h4>

    <p v-if="!pieces.length" class="text-medium-emphasis">Пока пусто</p>
    <div class="inventory">
      <v-btn
        v-for="p in pieces"
        :key="p.key"
        class="piece"
        :class="{ unused: hasResult && !p.used }"
        :variant="p.used ? 'tonal' : 'flat'"
        :color="p.used ? 'amber-darken-2' : undefined"
        min-width="0"
        title="Удалить"
        @click="remove(p.kind)"
      >
        <ShapePreview :cells="p.kind.cells" :color="p.kind.color" :cell="16" />
      </v-btn>
    </div>

    <v-dialog v-model="dialog" max-width="520" scrollable>
      <v-card title="Добавить фигуры">
        <v-card-text>
          <div class="text-caption mb-1">Размер</div>
          <v-btn-toggle v-model="size" mandatory density="compact" divided color="primary" class="mb-4">
            <v-btn v-for="s in 5" :key="s" :value="s">{{ s }}</v-btn>
          </v-btn-toggle>

          <div class="text-caption mb-1">Цвет</div>
          <v-btn-toggle v-model="color" mandatory divided color="primary" class="mb-4">
            <v-btn v-for="c in COLORS" :key="c" :value="c">
              <img :src="ICONS[c]" alt="" width="28" height="28" />
            </v-btn>
          </v-btn-toggle>

          <div class="text-caption mb-1">Форма (клик — добавить)</div>
          <div class="catalog">
            <v-badge
              v-for="(cells, i) in shapes"
              :key="i"
              :content="countOf(i)"
              :model-value="countOf(i) > 0"
              color="primary"
            >
              <v-btn class="item" variant="tonal" @click="add(i)">
                <ShapePreview :cells="cells" :color="color" :cell="20" />
              </v-btn>
            </v-badge>
          </div>
        </v-card-text>

        <v-card-actions>
          <v-spacer />
          <v-btn color="primary" variant="flat" @click="dialog = false">Готово</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>

<style scoped>
.catalog { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.item { width: 100%; height: 88px; min-width: 0; }
.inventory { display: flex; flex-wrap: wrap; gap: 8px; }
.piece { height: auto !important; padding: 6px !important; }
.piece.unused { opacity: 0.35; }
.piece:hover { opacity: 1; }
.piece.used { outline: 2px solid #d9a35f; background: #fdf3e3; }
</style>
