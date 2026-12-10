// src/composable/useLegionImport.js
const REF_W = 1080
const CARD_H = 262
const HEADER_H = 62

export const COLUMNS = [
  { key: 'server', title: 'Сервер' },
  { key: 'name', title: 'Игрок' },
  { key: 'contribution', title: 'Взнос' },
  // TODO: переименуйте по смыслу иконок
  { key: 'helmet', title: 'Шлем' },
  { key: 'hammer', title: 'Молот' },
  { key: 'spears', title: 'Копья' },
  { key: 'quill', title: 'Перо' },
  { key: 'scroll', title: 'Свиток' },
  { key: 'handshake', title: 'Рукопожатие' },
]

// центр иконки в координатах скриншота шириной 1080, смещение от верха карточки
const STATS = [
  { key: 'helmet', x: 245, y: 130 }, { key: 'hammer', x: 510, y: 130 }, { key: 'spears', x: 773, y: 130 },
  { key: 'quill', x: 245, y: 196 }, { key: 'scroll', x: 510, y: 196 }, { key: 'handshake', x: 773, y: 196 },
]

const workers = {}
async function getWorker(lang = 'rus+eng') {
  if (!workers[lang]) {
    const { createWorker } = await import('tesseract.js')
    workers[lang] = await createWorker(lang)
  }
  return workers[lang]
}
export const terminateLegionOcr = async () => {
  await Promise.all(Object.values(workers).map((w) => w.terminate()))
  for (const k in workers) delete workers[k]
}

// правая граница иконки взноса (координаты 1080); иконка цветная, цифры кремовые
function iconEnd(img, s, top) {
  const { data, width: W } = img
  let end = null
  for (let x = 830; x < 1000; x++) {
    let hits = 0
    for (let y = top + 10; y < top + 54; y++) {
      const i = (Math.round(y * s) * W + Math.round(x * s)) * 4
      if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 80) hits++
    }
    if (hits >= 2) end = x
  }
  return end
}

function reconcileRanks(rows, firstPage) {
  const votes = new Map()
  rows.forEach((r, i) => {
    if (r.ocrRank == null) return
    const base = r.ocrRank - i
    votes.set(base, (votes.get(base) ?? 0) + 1)
  })
  let base = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (base == null && firstPage) base = 1 // медали 1–3 не читаются, но 4+ обычно дают голоса
  rows.forEach((r, i) => { r.rank = base != null ? base + i : null })
}

function crop(bmp, s, [x, y, w, h], { K = 3, bin = null, bright = false } = {}) {
  const M = 20
  const c = document.createElement('canvas')
  c.width = w * K; c.height = h * K
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(bmp, x * s, y * s, w * s, h * s, 0, 0, c.width, c.height)
  const im = ctx.getImageData(0, 0, c.width, c.height)
  const d = im.data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) {
    d[i] = d[i + 1] = d[i + 2] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11
    sum += d[i]
  }
  const invert = !bright && sum / (d.length / 4) < 110
  for (let i = 0; i < d.length; i += 4) {
    let v = invert ? 255 - d[i] : d[i]
    if (bin != null) v = bright ? (v > bin ? 0 : 255) : (v < bin ? 0 : 255) // текст -> чёрный
    d[i] = d[i + 1] = d[i + 2] = v
  }
  ctx.putImageData(im, 0, 0)

  const out = document.createElement('canvas')
  out.width = c.width + M * 2; out.height = c.height + M * 2
  const octx = out.getContext('2d')
  octx.fillStyle = '#fff'
  octx.fillRect(0, 0, out.width, out.height)
  octx.drawImage(c, M, M)
  return out
}

// голосование: достаточно двух одинаковых чтений; при ничьей берём самое длинное
async function readVote(bmp, s, rect, whitelist) {
  const votes = new Map()
  for (const [bin, psm] of [[null, '7'], [140, '7'], [140, '8']]) {
    const t = (await read(crop(bmp, s, rect, { bin }), whitelist, psm)).replace(/\s/g, '')
    if (!t) continue
    const n = (votes.get(t) ?? 0) + 1
    votes.set(t, n)
    if (n >= 2) return t
  }
  return [...votes].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] ?? ''
}

async function read(canvas, whitelist = '', psm = '7', lang = 'rus+eng') {
  const w = await getWorker(lang)
  await w.setParameters({ tessedit_char_whitelist: whitelist, tessedit_pageseg_mode: psm })
  const { data } = await w.recognize(canvas)
  return data.text.trim()
}

// тёмные плашки заголовков карточек -> верхние y (в px исходника)
function findCardTops(img, s) {
  const { data, width: W, height: H } = img
  const probes = [46, 1030].map((x) => Math.round(x * s))
  const dark = (y) => probes.some((x) => {
    const i = (y * W + x) * 4
    return data[i] + data[i + 1] + data[i + 2] < 300
  })

  const tops = []
  let start = null
  for (let y = Math.round(430 * s); y < H; y++) {
    if (dark(y)) { if (start === null) start = y; continue }
    if (start !== null) {
      const len = y - start
      if (len >= (HEADER_H - 12) * s && len <= (HEADER_H + 18) * s) tops.push(start)
      start = null
    }
  }
  // карточка должна целиком помещаться над нижней панелью
  return tops.filter((t) => t + CARD_H * s <= H - 100 * s)
}

// всё, что не буква/цифра/пробел/_ . - ( ), считается началом мусора от тега клана
const JUNK = /[^\p{L}\d\s_.\-()]/u

function cleanName(raw) {
  const m = JUNK.exec(raw)
  return (m ? raw.slice(0, m.index) : raw).trim()
}

const mixedScript = (s) => s.split(/\s+/).some((w) => /\d/.test(w) && /[а-яё]/i.test(w))

const MULT = { K: 1e3, К: 1e3, M: 1e6, М: 1e6, T: 1e12, Т: 1e12 }
export function parseAmount(text) {
  const m = /(\d+(?:[.,]\d+)?)\s*([KkMmTtКкМмТт])?/.exec(text || '')
  if (!m) return null
  return Math.round(parseFloat(m[1].replace(',', '.')) * (MULT[(m[2] || '').toUpperCase()] ?? 1))
}

export async function parseLegionPage(file, { firstPage = false } = {}) {
  const bmp = await createImageBitmap(file)
  const s = bmp.width / REF_W

  const full = document.createElement('canvas')
  full.width = bmp.width; full.height = bmp.height
  const fctx = full.getContext('2d', { willReadFrequently: true })
  fctx.drawImage(bmp, 0, 0)
  const img = fctx.getImageData(0, 0, full.width, full.height)

  const rows = []
  for (const [idx, topPx] of findCardTops(img, s).entries()) {
    const top = topPx / s
    const r = (x, y, w, h) => [x, top + y, w, h]

    const tag = await read(crop(bmp, s, r(150, 5, 190, 52)), 'EUR-S0123456789')
    const tm = /([A-Z]{3})?\W*S?(\d{3})/.exec(tag)

    const nameCrop = r(340, 8, 495, 46)
    let nameRaw = await read(crop(bmp, s, nameCrop, { K: 4, bin: 120 }))
    if (mixedScript(nameRaw)) {
      nameRaw = await read(crop(bmp, s, nameCrop, { K: 4, bin: 120 }), '', '7', 'eng')
    }
    const name = cleanName(nameRaw) || nameRaw.trim()

    const ie = iconEnd(img, s, top)
    const cx = ie != null ? ie + 6 : 890
    const contributionRaw = await read(crop(bmp, s, r(cx, 5, 1030 - cx, 52)), '0123456789,.KMКМ')

    const rankRaw = await read(crop(bmp, s, r(55, 5, 95, 52)), '0123456789')

    const row = {
      rank: null,
      ocrRank: /^\d{1,3}$/.test(rankRaw) ? Number(rankRaw) : null,
      server: tm ? `${tm[1] ?? 'EUR'}-S${tm[2]}` : '',
      name,
      contribution: parseAmount(contributionRaw) ?? '',
      contributionRaw,
    }
    for (const st of STATS) {
      row[st.key] = await readVote(bmp, s, r(st.x + 58, st.y - 26, 120, 52), '0123456789:')
    }
    rows.push(row)
  }

  reconcileRanks(rows, firstPage)
  return rows
}

// страницы по порядку; дубли на пересечении отбрасываются по месту
export function mergePages(pages) {
  const byRank = new Map()
  for (const rows of pages) for (const r of rows) if (r.rank != null && !byRank.has(r.rank)) byRank.set(r.rank, r)
  return [...byRank.values()].sort((a, b) => a.rank - b.rank)
}

const cell = (v) => {
  const s = String(v ?? '')
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const matrix = (rows) => [COLUMNS.map((c) => c.title), ...rows.map((r) => COLUMNS.map((c) => r[c.key]))]

export const toCsv = (rows) => '\ufeff' + matrix(rows).map((l) => l.map(cell).join(';')).join('\r\n')
export const toTsv = (rows) => matrix(rows).map((l) => l.join('\t')).join('\n')
