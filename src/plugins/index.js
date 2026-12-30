/**
 * plugins/index.js
 *
 * Automatically included in `./src/main.js`
 */

// Plugins
import vuetify from './vuetify'
import pinia from '@/stores'
import router from '@/router'
import { initYandexMetrika } from 'yandex-metrika-vue3'

const metrikaId = Number(import.meta.env.VITE_YANDEX_METRIKA_ID)

export function registerPlugins (app) {
  app
    .use(vuetify)
    .use(router)
    .use(pinia)
    .use(initYandexMetrika, {
      id: metrikaId,               // номер вашего счётчика
      router: router,             // ← автотрекинг всех переходов
      env: import.meta.env.MODE,  // запуск только в production
      // webvisor: true, clickmap: true, trackLinks: true — при желании
    })
}
