// src/composable/legionCards.js
// Поиск карточек на скриншоте «Взнос легиона» без привязки к устройству.
// Плашка заголовка карточки — сплошной цвет (74,48,33). По ней определяются положение и масштаб каждой карточки.
// Размеры канонические: как на эталонном телефоне (экран 1080 px по ширине). Любая карточка приводится к 996×266 px.

export const CARD = { W: 996, HEADER: 62, H: 266 } // ширина плашки, высота плашки, высота карточки целиком

const PLAQUE = [74, 48, 33]
const TOL = 9

const isPlaque = (d, i) =>
  Math.abs(d[i] - PLAQUE[0]) <= TOL && Math.abs(d[i + 1] - PLAQUE[1]) <= TOL && Math.abs(d[i + 2] - PLAQUE[2]) <= TOL

// верхняя граница подвала («*Расположены по вкладу в легион»): тёмная полоса внизу экрана
export function footerTop(img) {
  const {data, width: W, height: H} = img
  const x0 = Math.round(W * 0.3), x1 = Math.round(W * 0.7)
  let y = H - 1
  for (; y >= 0; y--) {
    let dark = 0
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4
      if (data[i] + data[i + 1] + data[i + 2] < 250) dark++
    }
    if (dark < (x1 - x0) * 0.9) break
  }
  return y + 1
}

/**
 * Карточки, полностью помещающиеся на экран.
 * @param {{data: Uint8ClampedArray, width: number, height: number}} img RGBA
 * @returns {{x: number, y: number, s: number}[]} x, y — левый верхний угол карточки в px, s — px на один канонический px
 */
export function findCards(img) {
  const {data, width: W, height: H} = img

  // 1. строки, где плашечный цвет занимает заметную долю ширины
  const rowOk = new Uint8Array(H)
  for (let y = 0; y < H; y++) {
    let n = 0
    for (let x = 0; x < W; x++) if (isPlaque(data, (y * W + x) * 4)) n++
    rowOk[y] = n >= Math.max(120, W * 0.12) ? 1 : 0
  }

  // 2. полосы подряд идущих строк (допускаем разрыв в 1 строку)
  const bands = []
  let start = -1, last = -1
  for (let y = 0; y < H; y++) {
    if (!rowOk[y]) continue
    if (start < 0) { start = last = y; continue }
    if (y - last <= 2) last = y
    else { bands.push([start, last + 1]); start = last = y }
  }
  if (start >= 0) bands.push([start, last + 1])

  const bottomLimit = footerTop(img)

  // 3. для каждой полосы: кластеры столбцов, где плашечный цвет есть почти во всех строках (разрывы до 8 px склеиваем);
  //    левый край = начало одного кластера, правый = конец другого; берём пару, ближайшую к ширине по высоте полосы
  const found = []
  for (const [y0, y1] of bands) {
    const h = y1 - y0
    const clusters = []
    for (let x = 0; x < W; x++) {
      let n = 0
      for (let y = y0; y < y1; y++) if (isPlaque(data, (y * W + x) * 4)) n++
      if (n < h * 0.5) continue
      const c = clusters[clusters.length - 1]
      if (c && x - c[1] <= 8) c[1] = x + 1
      else clusters.push([x, x + 1])
    }
    if (!clusters.length) continue

    const wantW = (h / CARD.HEADER) * CARD.W
    let L = -1, R = -1, best = Infinity
    for (const a of clusters) {
      for (const b of clusters) {
        if (b[1] <= a[0]) continue
        const d = Math.abs(b[1] - a[0] - wantW)
        if (d < best) { best = d; L = a[0]; R = b[1] }
      }
    }
    found.push({y0, y1, h, L, s: (R - L) / CARD.W})
  }
  // отсекаем случайные полосы: высота должна соответствовать ширине, а плашка занимать заметную часть кадра
  const plausible = found.filter((f) => f.h >= 12 && Math.abs(f.h - CARD.HEADER * f.s) <= CARD.HEADER * f.s * 0.12 && f.s * CARD.W >= W * 0.25)
  if (!plausible.length) return []

  // 4. на одном скриншоте у всех карточек общие масштаб и левый край: берём медиану, одиночные сбои отбрасываются
  const median = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)]
  const s = median(plausible.map((f) => f.s))
  const L = median(plausible.map((f) => f.L))
  const exp = CARD.HEADER * s
  if (s < 0.2) return []

  const cards = []
  for (const f of plausible) {
    // высота плашки должна соответствовать масштабу (обрезка сверху — не больше ~10%)
    if (f.h < exp * 0.9 || f.h > exp * 1.1) continue
    // верх карточки считаем от нижнего края плашки: он виден всегда, верхний мог быть обрезан
    const y = f.y1 - exp
    // карточка должна целиком уместиться над подвалом
    if (y + CARD.H * s > bottomLimit - 1) continue
    cards.push({x: L, y, s})
  }
  return cards
}

// вырезает карточку в канонический размер (в браузере; для s=1 это точная копия пикселей)
export function cutCard(bmp, {x, y, s}) {
  const c = document.createElement('canvas')
  c.width = CARD.W
  c.height = CARD.H
  const ctx = c.getContext('2d', {willReadFrequently: true})
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bmp, x, y, CARD.W * s, CARD.H * s, 0, 0, CARD.W, CARD.H)
  return c
}

// ---- геометрия внутри вырезанной карточки (координаты карточки 996×266) ----

// начало ника: после самого широкого просвета (пробела) за "[EUR-S###]". Шрифт и сжатие у устройств разные, поэтому ищем по картинке
export function nameStart(img) {
  const {data, width: W} = img
  const lit = (x) => {
    for (let y = 10; y < 52; y++) {
      const i = (y * W + x) * 4
      if (data[i] + data[i + 1] + data[i + 2] > 450) return true // светлый текст на тёмной плашке
    }
    return false
  }
  let bestEnd = -1, bestLen = 0, gap = 0
  for (let x = 262; x < 350; x++) {
    if (lit(x)) {
      if (x >= 280 && gap > bestLen) { bestLen = gap; bestEnd = x }
      gap = 0
    } else gap++
  }
  return bestLen >= 6 ? bestEnd - 2 : 298
}

// правая граница иконки взноса: иконка заметно «цветнее» кремовых цифр; порог считается от фона цифр (устойчиво к сжатию)
export function iconEnd(img) {
  const {data, width: W} = img
  const X0 = 788, X1 = 958
  const peak = []
  for (let x = X0; x < X1; x++) {
    let m = 0
    for (let y = 10; y < 54; y++) {
      const i = (y * W + x) * 4
      const c = Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2])
      if (c > m) m = c
    }
    peak.push(m)
  }
  const base = [...peak].sort((a, b) => a - b)[Math.floor(peak.length / 2)]
  const thr = Math.max(base + 14, 55)
  let end = null
  peak.forEach((m, k) => { if (m >= thr) end = X0 + k })
  return end
}
