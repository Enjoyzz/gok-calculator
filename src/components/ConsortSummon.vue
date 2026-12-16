<script setup>
import {computed, ref} from 'vue';
import {consortCharm, consorts, regions} from '@/config/consorts.js';
import {useConsortsStore} from '@/stores/consorts.js';
import iMdiPlus from '~icons/mdi/plus';
import iMdiClose from '~icons/mdi/close';

const store = useConsortsStore();

const dialog = ref(false);
const consortId = ref(null);
const level = ref(1);

const region = computed(() => regions[consorts[consortId.value]?.regionId]);
const available = computed(() => Object.entries(consorts)
  .filter(([id]) => !store.list.some(c => c.id === id))
  .map(([value, c]) => ({value, title: c.title})));

const validLevel = computed(() => Number.isInteger(level.value) && level.value >= 0);

function open() {
  consortId.value = null;
  level.value = 1;
  dialog.value = true;
}

function onSelect(id) {
  consortId.value = id;
  level.value = store.regionLevels[consorts[id].regionId] ?? 1;
}

function submit() {
  store.add(consortId.value, level.value);
  dialog.value = false;
}
</script>

<template>
  <div>
    <v-btn variant="tonal" color="primary" :prepend-icon="iMdiPlus" :disabled="!available.length" @click="open">
      Призвать наложницу
    </v-btn>

    <v-list v-if="store.list.length" class="bg-transparent pa-0 mt-2">
      <v-list-item
        v-for="c in store.list"
        :key="c.id"
        class="px-0 border-b"
        :title="c.title"
        :subtitle="`${regions[c.regionId].title}, ур. ${store.regionLevels[c.regionId]}`"
      >
        <template #append>
          <b class="mr-2">+{{ c.charm }}</b>
          <v-btn :icon="iMdiClose" size="small" variant="text" aria-label="Удалить" @click="store.remove(c.id)"/>
        </template>
      </v-list-item>
    </v-list>

    <v-dialog v-model="dialog" max-width="420">
      <v-card title="Призыв наложницы">
        <v-card-text>
          <v-select
            :model-value="consortId"
            :items="available"
            label="Наложница"
            variant="outlined"
            @update:model-value="onSelect"
          />
          <template v-if="region">
            <v-text-field
              v-model.number="level"
              type="number"
              min="0"
              :label="`Уровень региона «${region.title}»`"
              variant="outlined"
            />
            <div v-if="validLevel">Обаяние: <b>+{{ consortCharm(consortId, level) }}</b></div>
          </template>
        </v-card-text>
        <v-card-actions>
          <v-spacer/>
          <v-btn @click="dialog = false">Отмена</v-btn>
          <v-btn color="primary" variant="tonal" :disabled="!region || !validLevel" @click="submit">Призвать</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
