import { SHAPES } from './shapes';

// Раскладка карточек инвентаря в пикселях при ширине скриншота 1080.
// При другой ширине всё масштабируется.
const LAYOUT = { x0: 42, y0: 1457, pitch: 185, size: 148, cols: 5 };
const CELL = 50;        // шаг клетки руны внутри карточки
const TRIM = 15;        // строгая маска руны короче клетки на ~15 px (рамка и тени)
const MIN_PIXELS = 300; // меньше этого в карточке считаем пустой

// пороги подобраны по скриншотам; тусклые (инкрустированные) руны не проходят
const IS_COLOR = {
  red: (r, g, b) => r > 150 && g < 90 && b < 90,
  blue: (r, g, b) => b > 150 && r < 100 && g < 190,
  green: (r, g, b) => g > 140 && r < 110 && b < 110,
};

// ключ нормализованных клеток -> { size, index } в каталоге форм
const SHAPE_INDEX = new Map();
for (const [size, list] of Object.entries(SHAPES)) {
  list.forEach((cells, index) => SHAPE_INDEX.set(JSON.stringify(cells), { size: Number(size), index }));
}

const normalize = (cells) => {
  const r0 = Math.min(...cells.map((c) => c[0]));
  const c0 = Math.min(...cells.map((c) => c[1]));
  return cells.map(([r, c]) => [r - r0, c - c0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};

function readCard({ data, width }, x, y, size, s) {
  const masks = {
    red: new Uint8Array(size * size),
    blue: new Uint8Array(size * size),
    green: new Uint8Array(size * size),
  };
  const counts = { red: 0, blue: 0, green: 0 };

  for (let yy = 0; yy < size; yy++) {
    for (let xx = 0; xx < size; xx++) {
      const i = ((y + yy) * width + (x + xx)) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      for (const name of ['red', 'blue', 'green']) {
        if (IS_COLOR[name](r, g, b)) { masks[name][yy * size + xx] = 1; counts[name]++; }
      }
    }
  }

  const color = Object.keys(counts).reduce((a, b) => (counts[b] > counts[a] ? b : a));
  if (counts[color] < MIN_PIXELS * s * s) return null; // пустая или уже инкрустированная

  const m = masks[color];
  const colSum = new Array(size).fill(0);
  const rowSum = new Array(size).fill(0);
  for (let yy = 0; yy < size; yy++) {
    for (let xx = 0; xx < size; xx++) {
      if (m[yy * size + xx]) { colSum[xx]++; rowSum[yy]++; }
    }
  }
  const noise = 3 * s;
  const xs = colSum.map((v, i) => (v > noise ? i : -1)).filter((i) => i >= 0);
  const ys = rowSum.map((v, i) => (v > noise ? i : -1)).filter((i) => i >= 0);
  if (!xs.length || !ys.length) return null;

  const bx0 = xs[0], bx1 = xs[xs.length - 1], by0 = ys[0], by1 = ys[ys.length - 1];
  const w = bx1 - bx0 + 1, h = by1 - by0 + 1;
  const cell = CELL * s;
  const cols = Math.round((w + TRIM * s) / cell);
  const rows = Math.round((h + TRIM * s) / cell);
  if (cols < 1 || rows < 1 || cols > 5 || rows > 5) return { error: true };

  // сетка клеток центрируется по bbox
  const gx = bx0 + w / 2 - (cols * cell) / 2;
  const gy = by0 + h / 2 - (rows * cell) / 2;

  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const xa = Math.round(gx + (c + 0.25) * cell), xb = Math.round(gx + (c + 0.75) * cell);
      const ya = Math.round(gy + (r + 0.25) * cell), yb = Math.round(gy + (r + 0.75) * cell);
      let on = 0, total = 0;
      for (let yy = Math.max(0, ya); yy < Math.min(size, yb); yy++) {
        for (let xx = Math.max(0, xa); xx < Math.min(size, xb); xx++) {
          total++;
          on += m[yy * size + xx];
        }
      }
      if (total && on / total > 0.5) cells.push([r, c]);
    }
  }
  if (!cells.length || cells.length > 5) return { error: true };

  const shape = SHAPE_INDEX.get(JSON.stringify(normalize(cells)));
  if (!shape) return { error: true };
  return { color, ...shape, cells: SHAPES[shape.size][shape.index] };
}

// img: { data: Uint8ClampedArray (RGBA), width, height }
export function recognizeInventory(img) {
  const s = img.width / 1080;
  const size = Math.round(LAYOUT.size * s);
  const found = new Map();
  const failed = [];

  for (let j = 0; ; j++) {
    const y = Math.round((LAYOUT.y0 + j * LAYOUT.pitch) * s);
    if (y + size > img.height - 100 * s) break; // ниже кнопки «Все»

    for (let k = 0; k < LAYOUT.cols; k++) {
      const x = Math.round((LAYOUT.x0 + k * LAYOUT.pitch) * s);
      if (x + size > img.width) continue;

      const res = readCard(img, x, y, size, s);
      if (!res) continue;
      if (res.error) { failed.push({ row: j + 1, col: k + 1 }); continue; }

      const id = `${res.color}-${res.size}-${res.index}`;
      const item = found.get(id);
      if (item) item.count++;
      else found.set(id, { id, color: res.color, cells: res.cells, count: 1 });
    }
  }
  return { inventory: [...found.values()], failed };
}

// File (картинка) -> ImageData
export async function fileToImageData(file) {
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, bmp.width, bmp.height);
}
