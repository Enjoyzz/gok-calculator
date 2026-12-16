<script setup>
import icon from '@/assets/runes/spt_511_8705.png';
import {useHead} from "@unhead/vue";
import SolverView from "@/components/Solver/SolverView.vue";

definePage({
  path: '/solver',
  name: 'Solver',
  meta: {
    title: 'Руны в ЦД',
    sidebar: true,
    groups: ['tools'],
    extendedTitle: 'Решатель рун в Царстве Душ',
    icon: icon,
    order: 40,
  },
});

const title = 'Решатель рун в Царстве Душ в игре Game of Khans'
const description = 'Решатель рун в Царстве Душ в игре Game of Khans'

useHead({
  title: title,
  meta: [
    {name: 'description', content: description},
    {property: 'og:description', content: description},
    {property: 'og:title', content: title},
    {property: 'og:image', content: icon},
  ]
})
const tab = ref('calc')
</script>

<template>
  <SolverView />
</template>
