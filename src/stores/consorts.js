import {defineStore} from 'pinia';
import {computed} from 'vue';
import {useStorage} from '@vueuse/core';
import {consortCharm, consorts, regions} from '@/config/consorts.js';

export const useConsortsStore = defineStore('consorts', () => {
  const summoned = useStorage('gok-consorts', []); // [{id, counted}]
  const regionLevels = useStorage('gok-consorts-region-levels', {});

  const list = computed(() => summoned.value
    .filter(s => regions[consorts[s.id]?.regionId])
    .map(({id, counted}) => ({
      id,
      counted,
      ...consorts[id],
      charm: consortCharm(id, regionLevels.value[consorts[id].regionId]),
    })));

  const total = computed(() => list.value.reduce((sum, c) => sum + c.charm, 0));
  // сколько добавить к «Количеству наложниц»
  const extraCount = computed(() => list.value.filter(c => c.counted).length);

  function add(id, level, counted) {
    const regionId = consorts[id]?.regionId;
    if (!regions[regionId]) return;
    regionLevels.value[regionId] = level;
    if (!summoned.value.some(s => s.id === id)) summoned.value.push({id, counted});
  }

  function setRegionLevels(levels) {
    Object.assign(regionLevels.value, levels);
  }

  function remove(id) {
    summoned.value = summoned.value.filter(s => s.id !== id);
  }

  return {list, total, extraCount, regionLevels, add, remove, setRegionLevels};
});
