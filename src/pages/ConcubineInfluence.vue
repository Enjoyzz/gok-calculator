<script setup>
import {ref} from 'vue';
import ConcubineSkillsCosts from '@/components/ConcubineSkillsCosts.vue';
import ConcubineInfluenceTable from '@/components/ConcubineInfluenceTable.vue';
import ConcubineInfluenceCosts from '@/components/ConcubineInfluenceCosts.vue';
import icon from '@/assets/img/spt_753_205.png';
import {sprite} from "@/utils/sprite.js";
import baseSkillsAtlas from '@/assets/img/sactx-0-1024x512-ETC2-spt_203-5b1b4b78.png';
import iconInfluence from '@/assets/img/spt_121_3.png';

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

const baseSkillIcon = [142, 115, 70, 70]
const baseSkillIconStyle = sprite(baseSkillsAtlas, 512, 256, baseSkillIcon, 32 * 0.8 / 70)

</script>

<template>
  <v-tabs v-model="tab" grow class="mb-4">
    <v-tab value="common">

      <template #default>
        <div class="d-flex flex-row align-center">
          <div :style="baseSkillIconStyle" class="me-1" />
          <div> Обычное умение</div>
        </div>
      </template>
    </v-tab>
    <v-tab value="influence">
      Умение влияния
      <template #prepend>
        <v-img :src="iconInfluence" width="28"/>
      </template>

    </v-tab>
  </v-tabs>

  <ConcubineSkillsCosts v-if="tab === 'common'"/>
  <template v-else>
    <ConcubineInfluenceTable/>
    <v-divider class="ma-5"/>
    <ConcubineInfluenceCosts/>
  </template>
</template>
