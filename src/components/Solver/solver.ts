// solver.ts
export type Cell = [number, number];

export interface Kind {
  id: string;
  color: 'red' | 'blue' | 'green' | string;
  cells: Cell[];
  count: number;
}
export interface Placed { kindId: string; cells: Cell[] }
export interface Variant { score: number; placements: Placed[] }

const N = 5;
const TOTAL = N * N;

// ТВОЯ таблица ценностей
const COLOR_K: Record<string, number> = { red: 3, blue: 2, green: 1 };
const SIZE_K: Record<number, number> = { 1: 10, 2: 6, 3: 4, 4: 3, 5: 1 };
export const value = (color: string, size: number) =>
  (COLOR_K[color] ?? 1) * SIZE_K[size];

const normalize = (cells: Cell[]): Cell[] => {
  const r0 = Math.min(...cells.map(c => c[0]));
  const c0 = Math.min(...cells.map(c => c[1]));
  return cells
    .map(([r, c]) => [r - r0, c - c0] as Cell)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};

const popcount = (x: number) => {
  let n = 0;
  while (x) { x &= x - 1; n++; }
  return n;
};

export function solve(kinds: Kind[], blocked = 0, topK = 5): Variant[] {
  // --- подготовка ---
  const ks = kinds
    .filter(k => k.count > 0)
    .map(k => {
      const cells = normalize(k.cells.map(([r, c]) => [r, c] as Cell)); // копия без прокси
      const size = cells.length;
      const v = value(k.color, size);

      // anchor[pos]: положение, где ПЕРВАЯ клетка фигуры стоит в pos
      const anchor: ({ mask: number; cells: Cell[] } | null)[] = [];
      for (let pos = 0; pos < TOTAL; pos++) {
        const dr = Math.floor(pos / N) - cells[0][0];
        const dc = (pos % N) - cells[0][1];
        const placed = cells.map(([r, c]) => [r + dr, c + dc] as Cell);
        const ok = placed.every(([r, c]) => r >= 0 && r < N && c >= 0 && c < N);
        anchor.push(
          ok
            ? {
              cells: placed,
              mask: placed.reduce((m, [r, c]) => m | (1 << (r * N + c)), 0),
            }
            : null,
        );
      }
      return { id: k.id, v, size, density: v / size, anchor, left: k.count };
    });

  const byDensity = [...ks].sort((a, b) => b.density - a.density);

  // верхняя оценка: дробный рюкзак по свободным клеткам
  const bound = (free: number, score: number) => {
    let cap = free;
    let ub = score;
    for (const k of byDensity) {
      if (cap <= 0) break;
      const take = Math.min(k.left * k.size, cap);
      ub += take * k.density;
      cap -= take;
    }
    return ub;
  };

  // --- top-K ---
  const top: Variant[] = [];
  const threshold = () => (top.length < topK ? -1 : top[top.length - 1].score);

  // нельзя добавить ни одну оставшуюся фигуру
  const isMaximal = (board: number) =>
    !ks.some(k => k.left > 0 && k.anchor.some(a => a && !(board & a.mask)));

  const cur: Placed[] = [];

  const record = (board: number, score: number) => {
    if (score <= threshold() || !isMaximal(board)) return;
    top.push({ score, placements: [...cur] });
    top.sort((a, b) => b.score - a.score);
    if (top.length > topK) top.pop();
  };

  // --- поиск ---
  const dfs = (pos: number, board: number, score: number) => {
    record(board, score);

    while (pos < TOTAL && board & (1 << pos)) pos++;
    if (pos >= TOTAL) return;
    if (bound(TOTAL - popcount(board), score) <= threshold()) return;

    for (const k of ks) {
      const a = k.anchor[pos];
      if (k.left === 0 || !a || board & a.mask) continue;
      k.left--;
      cur.push({ kindId: k.id, cells: a.cells });
      dfs(pos + 1, board | a.mask, score + k.v);
      cur.pop();
      k.left++;
    }

    dfs(pos + 1, board | (1 << pos), score); // клетка остаётся пустой
  };

  dfs(0, blocked, 0);
  return top;
}

// маска занятых клеток из матрицы 5x5
export const maskFromGrid = (grid: boolean[][]): number =>
  grid.reduce(
    (m, row, r) => row.reduce((mm, busy, c) => (busy ? mm | (1 << (r * N + c)) : mm), m),
    0,
  );
