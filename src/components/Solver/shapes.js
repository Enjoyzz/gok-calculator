// 'X' = кубик. Задана одна любая ориентация, остальные генерируются
const BASE = {
  1: [
    ['X'], // .
  ],
  2: [
    ['XX'], // -
  ],
  3: [
    ['XXX'], //  -
    ['X.', 'XX'], // ^
  ],
  4: [
    ['XXXX'], // I
    ['XX', 'XX'], // квадрат
    ['XXX', '.X.'], // T
    ['.XX', 'XX.'], // Z
    ['X.', 'X.', 'XX'], // L
  ],
  5: [
    ['..X', '..X', 'XXX'], // L
    ['.X.', 'XXX', '.X.'], // +
  ],
};

const parse = (rows) =>
  rows.flatMap((row, r) =>
    [...row].flatMap((ch, c) => (ch === 'X' ? [[r, c]] : [])),
  );

const normalize = (cells) => {
  const r0 = Math.min(...cells.map((c) => c[0]));
  const c0 = Math.min(...cells.map((c) => c[1]));
  return cells
    .map(([r, c]) => [r - r0, c - c0])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};

// 4 поворота x (с отражением и без), дубликаты убираются через Map
const allOrientations = (cells) => {
  const seen = new Map();
  let cur = cells;
  for (let f = 0; f < 2; f++) {
    for (let i = 0; i < 4; i++) {
      cur = normalize(cur.map(([r, c]) => [c, -r]));
      seen.set(JSON.stringify(cur), cur);
    }
    cur = normalize(cur.map(([r, c]) => [r, -c]));
  }
  return [...seen.values()];
};

// размер -> список всех фиксированных форм
export const SHAPES = Object.fromEntries(
  Object.entries(BASE).map(([size, bases]) => {
    const uniq = new Map();
    for (const b of bases) {
      for (const o of allOrientations(parse(b))) uniq.set(JSON.stringify(o), o);
    }
    return [Number(size), [...uniq.values()]];
  }),
);
// длины: 1, 2, 6, 19, 63
