<script setup>
import {computed, ref} from 'vue';
import {consortBaseCharm, consorts, regionCharm, regions} from '@/config/consorts.js';
import {useConsortsStore} from '@/stores/consorts.js';
import iMdiPlus from '~icons/mdi/plus';
import iMdiClose from '~icons/mdi/close';
import iMdiSearch from '~icons/mdi/search';
import unknownAvatar from '@/assets/consorts/spt_200_999.png';

const store = useConsortsStore();

const dialog = ref(false);
const consortId = ref(null);
const level = ref(0);
const counted = ref(true);

const region = computed(() => regions[consorts[consortId.value]?.regionId]);
const available = computed(() => Object.entries(consorts)
  .filter(([id, c]) => regions[c.regionId] && !store.list.some(c => c.id === id))
  .map(([value, c]) => ({value, title: c.title, avatar: c.avatar})));

const validLevel = computed(() => Number.isInteger(level.value) && level.value >= 0);

function open() {
  consortId.value = null;
  level.value = 0;
  counted.value = true;
  dialog.value = true;
}

function onSelect(id) {
  consortId.value = id;
  if (id) level.value = store.regionLevels[consorts[id].regionId] ?? 0;
}

function submit() {
  store.add(consortId.value, level.value, counted.value);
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
        :prepend-avatar="c.avatar ?? unknownAvatar"
        :subtitle="`${regions[c.regionId].title}, ур. ${store.regionLevels[c.regionId]}${c.counted ? ' · +1 к количеству наложниц' : ''}`"
      >
        <template #append>
          <span class="mr-2">+{{ c.charm }}</span>
          <v-btn :icon="iMdiClose" size="small" variant="text" aria-label="Удалить" @click="store.remove(c.id)"/>
        </template>
      </v-list-item>
      <v-list-item
        class="px-0"
        subtitle="Общее количество очков(обаяния) после призыва всех указанных наложниц"
        lines="two"
      >
        <template #title>
          <span class="font-weight-bold">Всего за призыв наложниц</span>
        </template>
        <template #append>
          <span class="mr-2 font-weight-bold text-body-large">+{{ store.total }}</span>
        </template>
      </v-list-item>
    </v-list>

    <v-dialog v-model="dialog" max-width="420">
      <v-card title="Призыв наложницы">
        <v-card-text>
          <v-autocomplete
            :model-value="consortId"
            :items="available"
            density="compact"
            label="Наложница"
            no-data-text="Не найдено"
            variant="outlined"
            auto-select-first
            autocomplete="off"
            persistent-hint
            :prepend-inner-icon="iMdiSearch"
            :hint="consortId ? 'Обаяние: +' + consortBaseCharm(consortId) : null"
            @update:model-value="onSelect"
          >
            <template #item="{ props, item }">
              <v-list-item
                v-bind="props"
                :prepend-avatar="item.avatar ?? unknownAvatar"
                :title="item.title"
              ></v-list-item>
            </template>
          </v-autocomplete>
          <template v-if="region">
            <v-text-field
              v-model.number="level"
              density="compact"
              type="number"
              min="0"
              :label="`Уровень нравов региона «${region.title}»`"
              variant="outlined"
              class="mt-3"
              persistent-hint
              :hint="validLevel ? 'Обаяние: +' + regionCharm(consortId, level) : null"
            >
              <template #details>
                <span class="mb-2">Уровень можно узнать в <span
                  class="font-weight-bold">Странствия &RightArrow; Нравы</span> (внизу слева)</span>
              </template>
            </v-text-field>
            <v-switch
              v-model="counted"
              label="Добавить к общему числу наложниц"
              color="primary"
              density="compact"
              hide-details
            />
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
