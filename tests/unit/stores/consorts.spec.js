// @vitest-environment happy-dom
import {beforeEach, describe, expect, it} from 'vitest';
import {nextTick} from 'vue';
import {createPinia, setActivePinia} from 'pinia';
import {useConsortsStore} from '@/stores/consorts.js';

describe('consorts store', () => {
  let store;
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    store = useConsortsStore();
  });

  it('пустой по умолчанию', () => {
    expect(store.list).toEqual([]);
    expect(store.total).toBe(0);
    expect(store.extraCount).toBe(0);
  });

  it('суммирует очки и считает только отмеченных', () => {
    store.add('bortei', 3, true);   // 10 + 2×3
    store.add('yulia', 5, false);   // 100 + 4×5
    expect(store.total).toBe(136);
    expect(store.extraCount).toBe(1);
  });

  it('не добавляет одну и ту же дважды', () => {
    store.add('bortei', 1, true);
    store.add('bortei', 1, true);
    expect(store.list).toHaveLength(1);
  });

  it('уровень общий для региона', () => {
    store.add('bortei', 1, true);
    store.add('otchi', 5, true);
    expect(store.list.map(c => c.charm)).toEqual([20, 20]);
  });

  it('игнорирует без региона и неизвестных', () => {
    store.add('ingrid', 1, true);
    store.add('nobody', 1, true);
    expect(store.list).toEqual([]);
    expect(store.regionLevels).toEqual({});
  });

  it('пропускает такие записи из localStorage', () => {
    localStorage.setItem('gok-consorts', JSON.stringify([{id: 'ingrid', counted: true}]));
    setActivePinia(createPinia());
    expect(useConsortsStore().list).toEqual([]);
  });

  it('удаляет', () => {
    store.add('bortei', 1, true);
    store.remove('bortei');
    expect(store.total).toBe(0);
  });

  it('сохраняется между загрузками', async () => {
    store.add('bortei', 3, true);
    await nextTick();
    setActivePinia(createPinia());
    expect(useConsortsStore().total).toBe(16);
  });
});
