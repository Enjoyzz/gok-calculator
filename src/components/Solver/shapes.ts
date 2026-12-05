import type { Cell } from './solver';

// 'X' = кубик. Одна любая ориентация, остальные генерируются
const BASE: Record<number, string[][]> = {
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

const parse = (rows: string[]): Cell[] =>
  rows.flatMap((row, r) =>
    [...row].flatMap((ch, c) => (ch === 'X' ? [[r, c] as Cell] : [])),
  );

export const normalize = (cells: Cell[]): Cell[] => {
  const r0 = Math.min(...cells.map(c => c[0]));
  const c0 = Math.min(...cells.map(c => c[1]));
  return cells
    .map(([r, c]) => [r - r0, c - c0] as Cell)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};

const allOrientations = (cells: Cell[]): Cell[][] => {
  const seen = new Map<string, Cell[]>();
  let cur = cells;
  for (let f = 0; f < 2; f++) {
    for (let i = 0; i < 4; i++) {
      cur = normalize(cur.map(([r, c]) => [c, -r] as Cell));
      seen.set(JSON.stringify(cur), cur);
    }
    cur = normalize(cur.map(([r, c]) => [r, -c] as Cell));
  }
  return [...seen.values()];
};

export const SHAPES: Record<number, Cell[][]> = Object.fromEntries(
  Object.entries(BASE).map(([size, bases]) => {
    const uniq = new Map<string, Cell[]>();
    for (const b of bases)
      for (const o of allOrientations(parse(b))) uniq.set(JSON.stringify(o), o);
    return [Number(size), [...uniq.values()]];
  }),
);
// длины: 1, 2, 6, 19, 63
