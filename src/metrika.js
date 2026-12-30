// src/metrika.js
export const METRIKA_ID = Number(import.meta.env.VITE_YANDEX_METRIKA_ID)

export function initMetrika() {
  if (!METRIKA_ID) return; //

  if (!window.ym) {
    window.ym = function (...args) {
      window.ym.a = window.ym.a || [];
      window.ym.a.push(args);
    };
    window.ym.l = 1 * new Date();

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://mc.yandex.ru/metrika/tag.js';
    document.head.appendChild(script);
  }

  window.ym(METRIKA_ID, 'init', {
    defer: true,                 // как и раньше — обязательно
    clickmap: true,
    trackLinks: true,
    accurateTrackBounce: true,
    webvisor: true,
  });
}

/** Просмотр страницы */
export function hit(referer, title) {
  if (!METRIKA_ID || typeof window.ym !== 'function') return;
  window.ym(METRIKA_ID, 'hit', window.location.href, { referer, title });
}

/** Цель */
export function reachGoal(goal, params) {
  if (!METRIKA_ID || typeof window.ym !== 'function') return;
  window.ym(METRIKA_ID, 'reachGoal', goal, params);
}
