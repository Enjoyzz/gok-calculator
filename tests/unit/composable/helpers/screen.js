// Синтетический скриншот: плашки карточек, отвлекающие тёмные элементы (вкладки, шапка, подвал), текст на плашке и шум JPEG.
// Позволяет проверять поиск карточек на любом масштабе без бинарных файлов в репозитории.

const PAPER = [229, 226, 219], PLAQUE = [74, 48, 33], CREAM = [240, 225, 200]

function rng(seed) { // mulberry32: шум воспроизводим
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * @param {object} o
 * @param {number} o.s масштаб относительно эталонного телефона (экран 1080)
 * @param {number} [o.ox] левая граница интерфейса в px (чёрные поля у планшета)
 * @param {number[]} o.tops верхи карточек в px
 * @param {number} [o.noise] амплитуда шума по каналу, ±
 */
export function makeScreen({s = 1, ox = 0, W, H, tops, noise = 0, seed = 1}) {
  const uiW = 1080 * s
  W ??= Math.round(ox * 2 + uiW)
  H ??= Math.round(2400 * s)
  const data = new Uint8ClampedArray(W * H * 4)
  const rand = rng(seed)

  const rect = (x0, y0, x1, y1, c) => {
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, Math.round(y1)); y++) {
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, Math.round(x1)); x++) {
        const i = (y * W + x) * 4
        data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255
      }
    }
  }

  rect(0, 0, W, H, [0, 0, 0])                          // чёрные поля / фон
  rect(ox, 0, ox + uiW, H, PAPER)                       // интерфейс
  rect(ox, 0, ox + uiW, 90 * s, [25, 20, 17])           // верхняя панель
  rect(ox, 90 * s, ox + uiW, 260 * s, [58, 34, 34])     // баннер
  rect(ox + 30 * s, 322 * s, ox + 350 * s, 390 * s, [52, 34, 20]) // вкладка
  rect(ox + 730 * s, 322 * s, ox + 1050 * s, 390 * s, [52, 34, 20])

  for (const top of tops) {
    rect(ox + 42 * s, top, ox + 1038 * s, top + 62 * s, PLAQUE)
    // «текст» на плашке: чередующиеся светлые столбцы (ломает сплошные серии, как реальные буквы)
    for (let x = ox + 120 * s; x < ox + 1000 * s; x += 4 * s) {
      if (((x / s) | 0) % 9 < 3) rect(x, top + 14 * s, x + 2 * s, top + 46 * s, CREAM)
    }
    rect(ox + 42 * s, top + 62 * s, ox + 1038 * s, top + 266 * s, [233, 230, 222]) // тело карточки
  }

  rect(ox, H - 92 * s, ox + uiW, H, [38, 30, 28]) // подвал

  if (noise) {
    for (let i = 0; i < data.length; i += 4) {
      for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, Math.max(0, data[i + k] + Math.round((rand() * 2 - 1) * noise)))
    }
  }
  return {data, width: W, height: H}
}
