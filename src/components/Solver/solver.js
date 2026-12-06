const N = 5;
const TOTAL = N * N;

// TODO: подставь реальную таблицу ценностей
const COLOR_K = { red: 3, blue: 1, green: 2 };
const SIZE_K = { 1: 10, 2: 6, 3: 4, 4: 3, 5: 2 };
export const value = (color, size) => (COLOR_K[color] ?? 1) * SIZE_K[size];

const normalize = (cells) => {
  const r0 = Math.min(...cells.map((c) => c[0]));
  const c0 = Math.min(...cells.map((c) => c[1]));
  return cells
    .map(([r, c]) => [r - r0, c - c0])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};

const popcount = (x) => {
  let n = 0;
  while (x) { x &= x - 1; n++; }
  return n;
};

// kinds: [{ id, color, cells: [[r,c],...], count }]
// blocked: маска занятых клеток
// возвращает [{ score, placements: [{ kindId, cells }] }]
export function solve(kinds, blocked = 0, topK = 5) {
  const ks = kinds
    .filter((k) => k.count > 0)
    .map((k) => {
      const cells = normalize(k.cells.map(([r, c]) => [r, c])); // копия без прокси
      const size = cells.length;
      const v = value(k.color, size);

      // anchor[pos]: положение, где ПЕРВАЯ клетка фигуры стоит в pos
      const anchor = [];
      for (let pos = 0; pos < TOTAL; pos++) {
        const dr = Math.floor(pos / N) - cells[0][0];
        const dc = (pos % N) - cells[0][1];
        const placed = cells.map(([r, c]) => [r + dr, c + dc]);
        const ok = placed.every(([r, c]) => r >= 0 && r < N && c >= 0 && c < N);
        anchor.push(
          ok
            ? { cells: placed, mask: placed.reduce((m, [r, c]) => m | (1 << (r * N + c)), 0) }
            : null,
        );
      }
      return { id: k.id, v, size, density: v / size, anchor, left: k.count };
    });

  const byDensity = [...ks].sort((a, b) => b.density - a.density);

  // оптимистичная оценка: дробный рюкзак по свободным клеткам
  const bound = (free, score) => {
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

  const top = [];
  const threshold = () => (top.length < topK ? -1 : top[top.length - 1].score);

// ключ "что именно использовано": отсортированный список типов фигур
  const keyOf = (placements) => placements.map((p) => p.kindId).sort().join('|');

// нельзя добавить ни одну оставшуюся фигуру
  const isMaximal = (board) =>
    !ks.some((k) => k.left > 0 && k.anchor.some((a) => a && !(board & a.mask)));

  const cur = [];

  const record = (board, score) => {
    if (!isMaximal(board)) return;

    const best = top.length ? top[0].score : -Infinity;
    if (score < best) return;

    const key = keyOf(cur);
    if (top.some((v) => v.key === key)) return;

    if (score > best) top.length = 0;
    top.push({ score, key, placements: [...cur] });
    if (top.length > topK) top.pop();
  };

  const dfs = (pos, board, score) => {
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

// маска занятых клеток из матрицы 5x5 из true/false
export const maskFromGrid = (grid) =>
  grid.reduce(
    (m, row, r) => row.reduce((mm, busy, c) => (busy ? mm | (1 << (r * N + c)) : mm), m),
    0,
  );
