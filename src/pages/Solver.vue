<script setup>
import petIcon from '@/assets/pet/petking/spt_5408_408.png';
import {useHead} from "@unhead/vue";
import SolverView from "@/components/Solver/SolverView.vue";

definePage({
  path: '/solver',
  name: 'Solver',
  meta: {
    title: 'Решители',
    sidebar: true,
    groups: ['calc'],
    extendedTitle: 'Решатель рун в Царстве Душ',
    icon: petIcon,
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
    {property: 'og:image', content: petIcon},
  ]
})
const tab = ref('calc')
</script>

<template>
  <SolverView />
</template>
