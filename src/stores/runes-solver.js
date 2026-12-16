import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

const KEY = 'runes';
const COLORS = ['red', 'blue', 'green'];

const isValid = (k) =>
  k &&
  typeof k.id === 'string' &&
  COLORS.includes(k.color) &&
  Array.isArray(k.cells) &&
  k.cells.every((c) => Array.isArray(c) && c.length === 2) &&
  Number.isInteger(k.count) &&
  k.count > 0;

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(data) ? data.filter(isValid) : [];
  } catch (e) {
    console.error(e);
    return [];
  }
}

export const useRunesStore = defineStore('runes', () => {
  const inventory = ref(load());

  // любое изменение (в том числе на месте: push, count++) уходит в localStorage
  watch(
    inventory,
    (value) => {
      try {
        localStorage.setItem(KEY, JSON.stringify(value));
      } catch (e) {
        console.error(e);
      }
    },
    { deep: true },
  );

  const clear = () => {
    inventory.value = [];
  };

  return { inventory, clear };
});
