<script setup>
import {ref} from 'vue';
import ConcubineSkillsCosts from '@/components/ConcubineSkillsCosts.vue';
import ConcubineInfluenceTable from '@/components/ConcubineInfluenceTable.vue';
import ConcubineInfluenceCosts from '@/components/ConcubineInfluenceCosts.vue';
import icon from '@/assets/img/spt_753_205.png';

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
    <v-tab value="common">Обычное умение</v-tab>
    <v-tab value="influence">Умение влияния</v-tab>
  </v-tabs>

  <ConcubineSkillsCosts v-if="tab === 'common'"/>
  <template v-else>
    <ConcubineInfluenceTable/>
    <v-divider class="ma-5"/>
    <ConcubineInfluenceCosts/>
  </template>
</template>
