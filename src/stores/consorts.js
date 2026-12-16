import {defineStore} from 'pinia';
import {computed} from 'vue';
import {useStorage} from '@vueuse/core';
import {consortCharm, consorts} from '@/config/consorts.js';

export const useConsortsStore = defineStore('consorts', () => {
  const summoned = useStorage('gok-consorts-summoned', []);
  const regionLevels = useStorage('gok-consorts-region-levels', {});

  const list = computed(() => summoned.value
    .filter(id => consorts[id])
    .map(id => ({
      id,
      ...consorts[id],
      charm: consortCharm(id, regionLevels.value[consorts[id].regionId]),
    })));

  const total = computed(() => list.value.reduce((sum, c) => sum + c.charm, 0));

  function add(id, level) {
    regionLevels.value[consorts[id].regionId] = level;
    if (!summoned.value.includes(id)) summoned.value.push(id);
  }

  function remove(id) {
    summoned.value = summoned.value.filter(x => x !== id);
  }

  return {list, total, regionLevels, add, remove};
});
