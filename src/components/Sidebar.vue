<script setup>
import {routes} from 'vue-router/auto-routes';

const rateRoutes = routes
  .filter(route => route.meta?.sidebar && route.meta?.groups?.includes('rates'))
  .sort((a, b) => {
    const oa = a.meta.order ?? Infinity
    const ob = b.meta.order ?? Infinity
    if (oa !== ob) return oa - ob
    return (a.meta.title ?? '').localeCompare(b.meta.title ?? '', 'ru')
  });

const toolsRoutes = routes.filter(route => route.meta?.sidebar && route.meta?.groups?.includes('tools'));

const cheatsheetsRoutes = routes.filter(route => route.meta?.sidebar && route.meta?.groups?.includes('cheatsheet'));

</script>

<template>
  <v-list>
    <v-list-subheader class="text-uppercase">Рейтинги</v-list-subheader>
    <v-list-item
      v-for="route in rateRoutes"
      :key="route.path"
      :to="{name: route.name}"
      :prepend-avatar="route.meta?.icon"
    >
      {{ route.meta?.title || route.name }}
    </v-list-item>
    <v-list-subheader class="text-uppercase">Инструменты</v-list-subheader>
    <v-list-item
      v-for="route in toolsRoutes"
      :key="route.path"
      :to="{name: route.name}"
      :prepend-avatar="route.meta?.icon"
    >
      {{ route.meta?.title || route.name }}
    </v-list-item>
    <v-list-subheader class="text-uppercase">Справочники</v-list-subheader>
    <v-list-item
      v-for="route in cheatsheetsRoutes"
      :key="route.path"
      :to="{name: route.name}"
      :prepend-avatar="route.meta?.icon"
    >
      {{ route.meta?.title || route.name }}
    </v-list-item>
  </v-list>
</template>

<style scoped lang="sass">

</style>
