// src/composable/useScreenshotImport.js
// Разбор скриншота склада: сетка 4 колонки → сравнение ячейки с эталонными ячейками → OCR количества.
//
// Эталоны (src/config/cell-library.json) — это настоящие ячейки из игры, подписанные через страницу /cells.
// Ячейка сравнивается с ячейкой, поэтому масштаб, сжатие и тонкие линии (сетки, верёвка) не мешают.

import cellLibrary from '@/config/cell-library.json'

const FEAT = 32           // сторона признака: ячейка уменьшается до FEAT×FEAT, RGB
const PAD = 0.1           // срез рамки ячейки
const CENTER_SIGMA = 0.12 // «центральный» вес: эмблема отличает похожие предметы (свитки на одном фоне)
const MAX_GLOBAL = 9      // среднее расхождение по всей ячейке (верные ≤ 6.6, чужие ≥ 12.5)
const MAX_CENTER = 16     // расхождение с упором на центр (верные ≤ 13.3, похожие свитки ≥ 18.8)
const WEAK_CENTER = 12    // выше — совпадение помечается как сомнительное
const AMBIGUOUS_GAP = 3   // второй кандидат другого предмета ближе этого — не угадываем
const FOREIGN = '_'       // id «чужого» предмета в библиотеке (нужен, чтобы отличать похожие)
const COLS = 4
const GRID = { x0: 0.0222, cell: 0.2111, step: 0.2463 } // доли от ширины скриншота

let ocrWorker = null

function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function pixels(source, sx, sy, sw, sh, w, h) {
  const ctx = makeCanvas(w, h).getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h).data
}

// --- геометрия сетки ---

function columns(W) {
  const cell = GRID.cell * W
  return Array.from({ length: COLS }, (_, i) => ({ x: (GRID.x0 + i * GRID.step) * W, cell }))
}

// Строки ищем по вертикальному профилю: внутри ячейки цвет насыщенный/тёмный, фон склада — светло-бежевый
function findRows(img, cols) {
  const { width: W, height: H } = img
  const data = pixels(img, 0, 0, W, H, W, H)
  const cell = cols[0].cell
  const probes = cols.flatMap(c => [c.x + cell * 0.15, c.x + cell * 0.85].map(Math.round))

  const inside = y => {
    let votes = 0
    for (const x of probes) {
      const i = (y * W + x) * 4
      const r = data[i], g = data[i + 1], b = data[i + 2]
      if (Math.max(r, g, b) - Math.min(r, g, b) > 40 || Math.max(r, g, b) < 110) votes++
    }
    return votes >= probes.length * 0.6
  }

  const isCellRun = len => len >= cell * 0.9 && len <= cell * 1.15

  const rows = []
  let start = null
  let gap = 0
  const maxGap = W * 0.012
  for (let y = 0; y < H; y++) {
    if (inside(y)) {
      if (start === null) start = y
      gap = 0
    } else if (start !== null && ++gap > maxGap) {
      const end = y - gap
      if (isCellRun(end - start)) rows.push(start) // обрезанные строки и шапку (высокая тёмная полоса) пропускаем
      start = null
      gap = 0
    }
  }
  if (start !== null && isCellRun(H - start)) rows.push(start)
  return rows
}


// --- признаки ячейки и сравнение с библиотекой ---

// Веса пикселей: общий (вся ячейка без зоны числа) и центральный (гауссиан к центру)
const wGlobal = new Float32Array(FEAT * FEAT)
const wCenter = new Float32Array(FEAT * FEAT)
for (let y = 0; y < FEAT; y++) {
  for (let x = 0; x < FEAT; x++) {
    const i = y * FEAT + x
    const inCountZone = x >= FEAT * 0.4 && y >= FEAT * 0.62
    const dx = (x + 0.5) / FEAT - 0.5
    const dy = (y + 0.5) / FEAT - 0.5
    wGlobal[i] = inCountZone ? 0 : 1
    wCenter[i] = inCountZone ? 0 : Math.exp(-(dx * dx + dy * dy) / (2 * CENTER_SIGMA ** 2))
  }
}
const sumGlobal = wGlobal.reduce((a, b) => a + b, 0)
const sumCenter = wCenter.reduce((a, b) => a + b, 0)

/**
 * Признак ячейки: FEAT×FEAT×3 байт (без alpha).
 * Уменьшение делаем сами (усреднение по областям): встроенное масштабирование canvas различается между браузерами
 * и при сильном уменьшении «пропускает» пиксели, из-за чего одна и та же ячейка на разных скриншотах расходится.
 */
export function cellFeature(img, x, y, cell, dx = 0, dy = 0) {
  const pad = cell * PAD
  const S = Math.max(FEAT, Math.round(cell - pad * 2))
  const rgba = pixels(img, Math.round(x + pad + dx), Math.round(y + pad + dy), S, S, S, S) // 1:1, без масштабирования

  const out = new Uint8Array(FEAT * FEAT * 3)
  for (let fy = 0; fy < FEAT; fy++) {
    const y0 = Math.floor(fy * S / FEAT)
    const y1 = Math.max(y0 + 1, Math.floor((fy + 1) * S / FEAT))
    for (let fx = 0; fx < FEAT; fx++) {
      const x0 = Math.floor(fx * S / FEAT)
      const x1 = Math.max(x0 + 1, Math.floor((fx + 1) * S / FEAT))
      let r = 0, g = 0, b = 0, n = 0
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const o = (yy * S + xx) * 4
          r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; n++
        }
      }
      const i = (fy * FEAT + fx) * 3
      out[i] = r / n
      out[i + 1] = g / n
      out[i + 2] = b / n
    }
  }
  return out
}

export function featureToBase64(f) {
  let s = ''
  for (let i = 0; i < f.length; i += 0x8000) s += String.fromCharCode(...f.subarray(i, i + 0x8000))
  return btoa(s)
}

function featureFromBase64(b64) {
  const s = atob(b64)
  const f = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) f[i] = s.charCodeAt(i)
  return f
}

export function featureDistance(a, b) {
  let g = 0
  let c = 0
  for (let i = 0; i < FEAT * FEAT; i++) {
    const o = i * 3
    const d = (Math.abs(a[o] - b[o]) + Math.abs(a[o + 1] - b[o + 1]) + Math.abs(a[o + 2] - b[o + 2])) / 3
    g += d * wGlobal[i]
    c += d * wCenter[i]
  }
  const global = g / sumGlobal
  const center = c / sumCenter
  return { global, center, rank: center + 1.5 * global }
}

// Библиотека может быть расширена на лету (страница /cells): setLibrary(entries)
let library = []
function setLibrary(entries) {
  library = entries.map(e => ({ id: e.id, f: e.f ? featureFromBase64(e.f) : e.feature }))
}
setLibrary(cellLibrary)

export const libraryIsEmpty = () => library.length === 0
export const librarySize = () => library.length
export const getLibrary = () => library

const COARSE = [-0.06, -0.03, 0, 0.03, 0.06] // грубый поиск сдвига сетки (доли стороны ячейки)
const REFINE = [0.015, 0.0075]                  // уточнение вокруг лучшего сдвига

/**
 * Автоопределение сетки на сжатом и оригинальном скриншоте попадает в разные места на 1–4 px (3% ячейки),
 * а ячейка «не в своих границах» заметно расходится с эталоном (3 → 9 по расстоянию). Поэтому для каждой ячейки
 * ищем лучший сдвиг: сначала сетка 5×5 по всей библиотеке, потом уточнение только для двух лучших кандидатов.
 */
function applyThresholds(best, second) {
  // Ячейку могли сначала отметить «чужой», а потом подписать как предмет: обе записи почти совпадают.
  // «Чужое» не должно перебивать реальный предмет, который почти так же близок.
  if (best.id === FOREIGN && second && second.id !== FOREIGN && second.d.rank - best.d.rank < AMBIGUOUS_GAP) {
    [best, second] = [second, best]
  }
  const res = { id: best.id, global: best.d.global, center: best.d.center }
  if (best.id === FOREIGN || best.d.global > MAX_GLOBAL || best.d.center > MAX_CENTER) return { ...res, id: null }
  // неоднозначность — только между двумя реальными предметами; «чужое» рядом не мешает
  if (second && second.id !== FOREIGN && second.d.rank - best.d.rank < AMBIGUOUS_GAP) {
    return { ...res, id: null, ambiguous: second.id }
  }
  return res
}

/**
 * Ближайший эталон для ячейки (x, y, cell) на изображении.
 * Возвращает { id, global, center, ambiguous? }; id === null, если не прошёл порог, предмет «чужой»
 * либо неоднозначен (два разных предмета почти одинаково близки).
 */
export function matchCell(img, x, y, cell, lib = library) {
  const cache = new Map()
  const feat = (sx, sy) => {
    const key = `${sx.toFixed(4)},${sy.toFixed(4)}`
    if (!cache.has(key)) cache.set(key, cellFeature(img, x, y, cell, sx * cell, sy * cell))
    return cache.get(key)
  }

  // 1. грубый поиск: лучший сдвиг для каждого эталона
  const per = lib.map(e => ({ id: e.id, f: e.f, d: null, sx: 0, sy: 0 }))
  for (const sy of COARSE) {
    for (const sx of COARSE) {
      const f = feat(sx, sy)
      for (const r of per) {
        const d = featureDistance(f, r.f)
        if (!r.d || d.rank < r.d.rank) { r.d = d; r.sx = sx; r.sy = sy }
      }
    }
  }
  if (!per.length) return { id: null, global: Infinity, center: Infinity }

  const top2 = () => {
    const sorted = [...per].sort((a, b) => a.d.rank - b.d.rank)
    const best = sorted[0]
    return [best, sorted.find(r => r.id !== best.id)]
  }

  // 2. уточнение сдвига для двух лучших кандидатов (разных предметов)
  for (const cand of top2()) {
    if (!cand) continue
    for (const step of REFINE) {
      const { sx: cx, sy: cy } = cand
      for (const dy of [-step, 0, step]) {
        for (const dx of [-step, 0, step]) {
          if (!dx && !dy) continue
          const d = featureDistance(feat(cx + dx, cy + dy), cand.f)
          if (d.rank < cand.d.rank) { cand.d = d; cand.sx = cx + dx; cand.sy = cy + dy }
        }
      }
    }
  }

  const [best, second] = top2()
  return applyThresholds(best, second)
}

// --- OCR ---

async function getWorker() {
  if (!ocrWorker) {
    const { createWorker } = await import('tesseract.js') // подгружается лениво
    ocrWorker = await createWorker('eng')
    await ocrWorker.setParameters({
      tessedit_char_whitelist: '0123456789',
      tessedit_pageseg_mode: '7', // одна строка
    })
  }
  return ocrWorker
}

// В кадр с числом попадает лишнее: светлый мех/крапинки иконки и угол рамки читаются как лишние цифры
// («754» вместо «75», «412» вместо «112»). Оставляем только пятна размером с цифру, не касающиеся края кадра.
function keepDigitBlobs(text, w, h, digitH) {
  const seen = new Uint8Array(w * h)
  for (let start = 0; start < text.length; start++) {
    if (!text[start] || seen[start]) continue

    const pts = [start]
    seen[start] = 1
    let minX = w, maxX = 0, minY = h, maxY = 0
    for (let k = 0; k < pts.length; k++) { // обход в ширину, 8 соседей
      const x = pts[k] % w
      const y = (pts[k] / w) | 0
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minY = Math.min(minY, y); maxY = Math.max(maxY, y)
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          const ni = ny * w + nx
          if (text[ni] && !seen[ni]) { seen[ni] = 1; pts.push(ni) }
        }
      }
    }

    const bw = maxX - minX + 1
    const bh = maxY - minY + 1
    const touchesEdge = minX === 0 || minY === 0 || maxX === w - 1 || maxY === h - 1
    const isDigit = !touchesEdge && bh >= digitH * 0.6 && bh <= digitH * 1.5 && bw <= bh * 2.5
    if (!isDigit) for (const i of pts) text[i] = 0
  }
}

// Белый текст с тёмной обводкой → чёрный текст на белом
function countCanvas(img, x, y, cell, threshold = 190) {
  const sx = x + cell * 0.1 // 5–6-значные числа (18352) начинаются уже около 0.25 ширины ячейки
  const sy = y + cell * 0.72
  const sw = cell * 0.85
  const sh = cell * 0.25
  const scale = Math.min(4, Math.max(1.5, 300 / cell)) // высота цифр ~60px при любом разрешении скриншота
  const canvas = makeCanvas(Math.round(sw * scale), Math.round(sh * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  const im = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const text = new Uint8Array(canvas.width * canvas.height)
  for (let i = 0; i < text.length; i++) {
    const o = i * 4
    text[i] = im.data[o] > threshold && im.data[o + 1] > threshold && im.data[o + 2] > threshold ? 1 : 0
  }
  keepDigitBlobs(text, canvas.width, canvas.height, 0.155 * cell * scale)
  for (let i = 0; i < text.length; i++) {
    const v = text[i] ? 0 : 255
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v
  }
  ctx.putImageData(im, 0, 0)

  // Tesseract плохо читает цифры, прижатые к краю картинки (особенно одиночные) — добавляем белое поле
  const margin = 24
  const out = makeCanvas(canvas.width + margin * 2, canvas.height + margin * 2)
  const octx = out.getContext('2d')
  octx.fillStyle = '#fff'
  octx.fillRect(0, 0, out.width, out.height)
  octx.drawImage(canvas, margin, margin)
  return out
}

async function readCount(img, x, y, cell) {
  const worker = await getWorker()
  const reads = new Map() // цифры → сколько раз прочитались
  // Голосование: одиночное чтение может обрезать число («7» вместо «75»), поэтому ждём двух одинаковых результатов.
  // Разные пороги бинаризации и режимы (строка / одно слово) дают независимые попытки.
  for (const [threshold, psm] of [[190, '7'], [160, '7'], [190, '8'], [160, '8']]) {
    await worker.setParameters({ tessedit_pageseg_mode: psm })
    const { data } = await worker.recognize(countCanvas(img, x, y, cell, threshold))
    console.debug('count', threshold, psm, JSON.stringify(data.text))
    const digits = data.text.replace(/\D/g, '')
    if (!digits) continue
    const votes = (reads.get(digits) ?? 0) + 1
    reads.set(digits, votes)
    if (votes >= 2) return parseInt(digits, 10)
  }
  // согласия нет — самое частое, при равенстве самое длинное (обрезанное чтение короче настоящего)
  const best = [...reads].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]
  return best ? parseInt(best[0], 10) : null
}

export async function terminateOcr() {
  await ocrWorker?.terminate()
  ocrWorker = null
}


/**
 * Нарезка скриншота на ячейки (для страницы разметки): [{ bitmap, x, y, cell }]
 */
export async function detectCells(file) {
  const bitmap = await createImageBitmap(file)
  const cols = columns(bitmap.width)
  const rows = findRows(bitmap, cols)
  return rows.flatMap(y => cols.map(({ x, cell }) => ({ bitmap, x, y, cell })))
}

/** Миниатюра ячейки для интерфейса */
export function cellThumbnail(bitmap, x, y, cell, size = 96) {
  const c = makeCanvas(size, size)
  c.getContext('2d').drawImage(bitmap, x, y, cell, cell, 0, 0, size, size)
  return c.toDataURL('image/jpeg', 0.85)
}

/**
 * @param {File[]} files
 * @param {Set<string>|string[]} ownIds  id предметов текущего калькулятора
 * @returns {{counts: Record<string, number>, weak: string[], unread: string[], unknown: number}}
 */
export async function parseWarehouse(files, ownIds, onProgress = () => {}) {
  const own = new Set(ownIds)
  const found = {}
  const unread = [] // предмет найден, но число не прочиталось
  let unknown = 0

  for (const [fi, file] of files.entries()) {
    const bitmap = await createImageBitmap(file)
    const cols = columns(bitmap.width)
    const rows = findRows(bitmap, cols)

    for (const y of rows) {
      for (const { x, cell } of cols) {
        const m = matchCell(bitmap, x, y, cell)
        console.debug('match', m)
        if (!m.id || !own.has(m.id)) { unknown++; continue }
        // один id может встретиться несколько раз — берём совпадение с лучшим расстоянием
        if (found[m.id] && found[m.id].center <= m.center) continue
        const n = await readCount(bitmap, x, y, cell)
        if (n != null) found[m.id] = { n, center: m.center }
        else unread.push(m.id)
      }
    }
    onProgress((fi + 1) / files.length)
  }

  const counts = Object.fromEntries(Object.entries(found).map(([id, f]) => [id, f.n]))
  const weak = Object.keys(found).filter(id => found[id].center > WEAK_CENTER) // стоит перепроверить глазами
  return { counts, weak, unread, unknown }
}
