import {describe, expect, it} from 'vitest';
import {consortBaseCharm, consortCharm, consorts, regionCharm, regions} from '@/config/consorts.js';

describe('расчёт обаяния', () => {
  it('база наложницы', () => {
    expect(consortBaseCharm('yulia')).toBe(100);
    expect(consortBaseCharm('nobody')).toBe(0);
  });

  it.each([
    ['bortei', 0, 0],
    ['bortei', 3, 6],
    ['yulia', '5', 20],
    ['bortei', '', 0],
    ['bortei', undefined, 0],
    ['ingrid', 10, 0],
    ['nobody', 10, 0],
  ])('бонус региона: %s, уровень %s → %i', (id, level, expected) => {
    expect(regionCharm(id, level)).toBe(expected);
  });

  it('итог = регион × уровень + база', () => {
    expect(consortCharm('bortei', 3)).toBe(16);
  });
});

describe('конфиг', () => {
  it.each(Object.entries(consorts))('%s: корректные данные', (id, c) => {
    expect(c.title).toBeTruthy();
    expect(c.baseCharm).toBeGreaterThan(0);
    if (c.regionId !== null) expect(regions).toHaveProperty(c.regionId);
  });
});
