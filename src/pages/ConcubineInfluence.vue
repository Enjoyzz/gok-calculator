<script setup>
import {ref} from 'vue';
import ConcubineSkillsCosts from '@/components/ConcubineSkillsCosts.vue';
import ConcubineInfluenceTable from '@/components/ConcubineInfluenceTable.vue';
import ConcubineInfluenceCosts from '@/components/ConcubineInfluenceCosts.vue';
import icon from '@/assets/img/spt_753_205.png';
// import iconCommon from '@/assets/img/spt_502_13.png';
// import iconInfluence from '@/assets/img/spt_502_14.png';

definePage({
  path: '/consorts-skills',
  name: 'Умения наложниц',
  meta: {
    title: 'Умения наложниц',
    sidebar: true,
    groups: ['cheatsheet'],
    icon: icon,
  },
});

const tab = ref('influence');
</script>

<template>
  <v-tabs v-model="tab" grow class="mb-4">
    <v-tab value="common">
      Обычное умение
<!--      <template #prepend>-->
<!--        <v-img :src="iconCommon" width="28"/>-->
<!--      </template>-->
    </v-tab>
    <v-tab value="influence">
      Умение влияния
<!--      <template #prepend>-->
<!--        <v-img :src="iconInfluence" width="28"/>-->
<!--      </template>-->
    </v-tab>
  </v-tabs>

  <ConcubineSkillsCosts v-if="tab === 'common'"/>
  <template v-else>
    <ConcubineInfluenceTable/>
    <v-divider class="ma-5"/>
    <ConcubineInfluenceCosts/>
  </template>
</template>
