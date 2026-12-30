/**
 * router/index.ts
 *
 * Automatic routes for `./src/pages/*.vue`
 */

// Composables
import {createRouter, createWebHashHistory} from 'vue-router';
import {setupLayouts} from 'virtual:generated-layouts';
import {routes} from 'vue-router/auto-routes';
import {hit} from "@/metrika.js";

const router = createRouter({
  history: createWebHashHistory(
    import.meta.env.VITE_PUBLIC_BASE_URL || import.meta.env.BASE_URL),
  routes: setupLayouts(routes),
});

let previousUrl = document.referrer;

if (import.meta.env.PROD) {
  router.afterEach((to, from) => {
    if (from.matched.length && to.path === from.path) return;

    const url = new URL(router.resolve(to).href, window.location.href).href;

    setTimeout(() => {
      hit(previousUrl, document.title);
    }, 300);

    previousUrl = url;
  });
}

// Workaround for https://github.com/vitejs/vite/issues/11804
router.onError((err, to) => {
  if (err?.message?.includes?.('Failed to fetch dynamically imported module')) {
    if (localStorage.getItem('vuetify:dynamic-reload')) {
      console.error('Dynamic import error, reloading page did not fix it', err);
    } else {
      console.log('Reloading page to fix dynamic import error');
      localStorage.setItem('vuetify:dynamic-reload', 'true');
      location.assign(to.fullPath);
    }
  } else {
    console.error(err);
  }
});

router.isReady().then(() => {
  localStorage.removeItem('vuetify:dynamic-reload');
});

export default router;
