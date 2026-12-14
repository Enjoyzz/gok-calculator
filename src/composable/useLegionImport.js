import {useLocalStorage} from '@vueuse/core'
import { watch } from 'vue'

// ===== Константы =====
const SIG_W = 128, SIG_H = 16
const SIG_PX = 300                 // ширина участка ника для подписи (координаты 1080)
const SHIFT = 2                    // допуск сдвига в колонках
const NAME_MAX = 0.45              // подберите по console.debug
const NAME_MAX_SAME = 0.2 // при сохранении склеиваем записи только на одном сервере и с почти идентичной картинкой
const AMBIGUOUS_GAP = 0.1          // два разных имени ближе этого — не угадываем

const REF_W = 1080
const CARD_H = 262
const HEADER_H = 62

// всё, что не буква/цифра/пробел/_ . - ( ), считается началом мусора от тега клана
const JUNK = /[^\p{L}\d\s_.\-()]/u

const MULT = {K: 1e3, К: 1e3, M: 1e6, М: 1e6, T: 1e12, Т: 1e12}

const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)

// ===== Память ников =====
// [{ id, server, sig (base64), name, twin, mainId, active, t }]
export const nameMemory = useLocalStorage('legion-names-v1', [])
nameMemory.value = nameMemory.value
  .filter((e) => e.sig && atob(e.sig).length === SIG_W * SIG_H)
  .map(({ ignore, ...e }) => ({
    ...e,
    id: e.id ?? newId(),
    mainId: e.mainId ?? null,
    twin: !!(e.twin || e.mainId),
    active: e.active ?? !ignore,
  }))

export const memoryName = (id) => nameMemory.value.find((e) => e.id === id)?.name

export const exportOpts = useLocalStorage(
  'legion-export-v1',
  { mode: 'split', sumKeys: ['contribution'], sep: ', ', listNames: false, copyHeader: true, legionSize: 0, t: 0 },
  { mergeDefaults: true },
)

let applying = false

watch(
  () => JSON.stringify([
    exportOpts.value.mode, exportOpts.value.sumKeys, exportOpts.value.sep,
    exportOpts.value.listNames, exportOpts.value.copyHeader, exportOpts.value.legionSize,
  ]),
  () => { if (!applying) exportOpts.value.t = Date.now() },
  { flush: 'sync' },
)

const MODES = ['split', 'skip', 'merge']

// применяется, только если настройки из файла новее локальных
export function applyExportOpts(o) {
  if (!o || typeof o !== 'object' || !(Number(o.t) > (exportOpts.value.t ?? 0))) return false
  applying = true
  try {
    const sumable = COLUMNS.filter((c) => c.sum).map((c) => c.key)
    if (MODES.includes(o.mode)) exportOpts.value.mode = o.mode
    if (Array.isArray(o.sumKeys)) exportOpts.value.sumKeys = o.sumKeys.filter((k) => sumable.includes(k))
    if (typeof o.sep === 'string' && o.sep.length <= 3) exportOpts.value.sep = o.sep
    if (typeof o.listNames === 'boolean') exportOpts.value.listNames = o.listNames
    if (typeof o.copyHeader === 'boolean') exportOpts.value.copyHeader = o.copyHeader
    if (Number.isInteger(o.legionSize) && o.legionSize >= 0 && o.legionSize <= 500) exportOpts.value.legionSize = o.legionSize
    exportOpts.value.t = Number(o.t)
  } finally {
    applying = false
  }
  return true
}

// ===== Подписи и сопоставление ников =====
function signature(canvas) {
  const {width: W, height: H} = canvas
  const d = canvas.getContext('2d').getImageData(0, 0, W, H).data
  const out = new Uint8Array(SIG_W * SIG_H)
  for (let by = 0; by < SIG_H; by++) {
    const y0 = Math.floor((by * H) / SIG_H)
    const y1 = Math.max(y0 + 1, Math.floor(((by + 1) * H) / SIG_H))
    for (let bx = 0; bx < SIG_W; bx++) {
      const x0 = Math.floor((bx * W) / SIG_W)
      const x1 = Math.max(x0 + 1, Math.floor(((bx + 1) * W) / SIG_W))
      let sum = 0, n = 0
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          sum += d[(y * W + x) * 4]
          n++
        }
      }
      out[by * SIG_W + bx] = sum / n
    }
  }
  return out
}

const toB64 = (u8) => btoa(String.fromCharCode(...u8))
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

function sigDist(a, b) {
  let best = Infinity
  for (let sh = -SHIFT; sh <= SHIFT; sh++) {
    let diff = 0, ink = 0
    for (let y = 0; y < SIG_H; y++) {
      for (let x = 0; x < SIG_W; x++) {
        const xb = x + sh
        const av = a[y * SIG_W + x]
        const bv = xb < 0 || xb >= SIG_W ? 255 : b[y * SIG_W + xb]
        diff += Math.abs(av - bv)
        ink += 255 - av + (255 - bv)
      }
    }
    best = Math.min(best, ink ? (2 * diff) / ink : 1)
  }
  return best
}

const serverNum = (s) => /\d+/.exec(s ?? '')?.[0] ?? ''

// номера серверов отличаются не более чем одной цифрой (ошибка OCR 6↔5)
function serverClose(a, b) {
  const x = serverNum(a), y = serverNum(b)
  if (!x || x.length !== y.length) return false
  let diff = 0
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) diff++
  return diff <= 1
}

function parseServer(tag) {
  const m = /^\W*(?:([A-Z]{3})\W*)?(S)?(\d+)/.exec(tag)
  if (!m) return ''
  let digits = m[3]
  if (!m[2] && digits.length >= 4 && digits[0] === '5') digits = digits.slice(1) // S прочиталась как 5
  return digits.length >= 3 ? `${m[1] ?? 'EUR'}-S${digits.slice(0, 3)}` : ''
}

function findName(server, sig) {
  if (!server) return null
  const cands = nameMemory.value
    .filter((e) => e.server === server)
    .map((e) => ({e, d: sigDist(sig, fromB64(e.sig))}))
    .sort((a, b) => a.d - b.d)

  const [best] = cands
  const rival = best && cands.find((c) => c.e.name !== best.e.name)
  const hit = best && best.d < NAME_MAX && !(rival && rival.d - best.d < AMBIGUOUS_GAP) ? best : null

  console.debug('name match', server, JSON.stringify(cands.slice(0, 3).map((c) => [c.e.name, +c.d.toFixed(2)])), '->', hit?.e.name ?? null)
  return hit?.e ?? null
}

const isActive = (r) => r.active !== false

const snap = (r) => ({
  name: r.name?.trim() ?? '',
  server: r.server?.trim() ?? '',
  twin: !!r.twin,
  mainId: r.mainId ?? null,
  active: isActive(r),
})

export function isDirty(r) {
  const s = snap(r)
  return s.name !== r.nameInit || s.server !== r.serverInit || s.twin !== !!r.twinInit
    || s.mainId !== (r.mainInit ?? null) || s.active !== (r.activeInit !== false) || !r.known
}

export function rememberName(row, force = false) {
  const { name, server, twin, mainId, active } = snap(row)
  if (!row.sig || !name) return
  if (!force && !isDirty(row)) return

  const sig = fromB64(row.sig)
  const list = nameMemory.value
  let i = list.findIndex((e) => e.id === row.entryId)
  if (i < 0) i = list.findIndex((e) => e.server === server && sigDist(sig, fromB64(e.sig)) < NAME_MAX_SAME)

  const entry = {
    id: i >= 0 ? list[i].id : row.entryId,
    server, sig: row.sig, name, twin, mainId, active, t: Date.now(),
  }
  if (i >= 0) list[i] = entry
  else list.push(entry)

  row.entryId = entry.id
  row.known = true
  row.nameInit = name
  row.serverInit = server
  row.twinInit = twin
  row.mainInit = mainId
  row.activeInit = active
}

// сохраняет изменённые строки и их основы (иначе ссылка повиснет); возвращает число записанных строк
export function saveChanges(rows) {
  const byId = new Map(rows.map((r) => [r.entryId, r]))
  const todo = new Set(rows.filter(isDirty))
  for (const r of [...todo]) {
    const m = r.mainId && byId.get(r.mainId)
    if (m && !m.known) todo.add(m)
  }
  todo.forEach((r) => rememberName(r, true))
  return todo.size
}

// ===== Колонки и статистика =====
export const COLUMNS = [
  {key: 'active', title: '', export: false, readonly: false},
  {key: 'status', title: '', export: false, readonly: true},
  {key: 'server', title: 'Сервер', export: false, readonly: false},
  {key: 'name', title: 'Игрок', export: true, readonly: true},
  {key: 'main', title: 'Основной ник', export: false, readonly: false},
  {key: 'contribution', title: 'Взнос', export: true, readonly: true, sum: true},
  {key: 'helmet', title: 'Кол-во подборов', export: false, readonly: false, sum: true},
  {key: 'hammer', title: 'Кол-во взносов', export: false, readonly: false, sum: true},
  {key: 'spears', title: 'Атака питона', export: true, readonly: true, sum: true},
  {key: 'quill', title: 'Сбор снарядов', export: false, readonly: false},
  {key: 'scroll', title: 'Задания в хребте', export: false, readonly: false, sum: true},
  {key: 'handshake', title: 'Помощь легиону (Мораль)', export: true, readonly: false, sum: true},
]

// центр иконки в координатах скриншота шириной 1080, смещение от верха карточки
const STATS = [
  {key: 'helmet', x: 245, y: 130},
  {key: 'hammer', x: 510, y: 130},
  {key: 'spears', x: 773, y: 130},
  {key: 'quill', x: 245, y: 196},
  {key: 'scroll', x: 510, y: 196},
  {key: 'handshake', x: 773, y: 196}
]

// ===== OCR =====
const POOL = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))
const pools = {} // lang -> { workers, idle, queue, created }

async function acquire(lang) {
  const p = (pools[lang] ??= {workers: [], idle: [], queue: [], created: 0})
  if (p.idle.length) return p.idle.pop()
  if (p.created < POOL) {
    p.created++
    const {createWorker} = await import('tesseract.js')
    const w = await createWorker(lang)
    p.workers.push(w)
    return w
  }
  return new Promise((resolve) => p.queue.push(resolve))
}

function release(lang, w) {
  const p = pools[lang]
  const next = p.queue.shift()
  if (next) next(w)
  else p.idle.push(w)
}

export const terminateLegionOcr = async () => {
  await Promise.all(Object.values(pools).flatMap((p) => p.workers.map((w) => w.terminate())))
  for (const k in pools) delete pools[k]
}

async function read(canvas, whitelist = '', psm = '7', lang = 'rus+eng') {
  const w = await acquire(lang)
  try {
    await w.setParameters({tessedit_char_whitelist: whitelist, tessedit_pageseg_mode: psm})
    const {data} = await w.recognize(canvas)
    return data.text.trim()
  } finally {
    release(lang, w)
  }
}

async function readName(canvas) {
  let raw = await read(canvas)
  if (mixedScript(raw)) raw = await read(canvas, '', '7', 'eng')
  return cleanName(raw) || raw.trim()
}

// ===== Изображения: кропы, подписи, поиск карточек =====
// оригинальный (цветной) кроп для показа
function thumb(bmp, s, [x, y, w, h]) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d').drawImage(bmp, x * s, y * s, w * s, h * s, 0, 0, w, h)
  return c.toDataURL('image/jpeg', 0.8)
}

function crop(bmp, s, [x, y, w, h], {K = 3, bin = null, bright = false} = {}) {
  const M = 20
  const c = document.createElement('canvas')
  c.width = w * K
  c.height = h * K
  const ctx = c.getContext('2d', {willReadFrequently: true})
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
  out.width = c.width + M * 2
  out.height = c.height + M * 2
  const octx = out.getContext('2d')
  octx.fillStyle = '#fff'
  octx.fillRect(0, 0, out.width, out.height)
  octx.drawImage(c, M, M)
  return out
}

// начало ника: сразу после пробела за "]". На разных устройствах это x≈337–343
function nameStart(img, s, top) {
  const {data, width: W} = img
  const lit = (x) => {
    for (let y = top + 10; y < top + 52; y++) {
      const i = (Math.round(y * s) * W + Math.round(x * s)) * 4
      if (data[i] + data[i + 1] + data[i + 2] > 450) return true // светлый текст на тёмной плашке
    }
    return false
  }
  let gap = 0
  for (let x = 300; x < 380; x++) {
    if (lit(x)) {
      if (gap >= 5 && x > 318) return x - 2
      gap = 0
    } else gap++
  }
  return 340
}

// правая граница иконки взноса (координаты 1080); иконка цветная, цифры кремовые
function iconEnd(img, s, top) {
  const {data, width: W} = img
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

// тёмные плашки заголовков карточек -> верхние y (в px исходника)
function findCardTops(img, s) {
  const {data, width: W, height: H} = img
  const probes = [46, 1030].map((x) => Math.round(x * s))
  const dark = (y) => probes.some((x) => {
    const i = (y * W + x) * 4
    return data[i] + data[i + 1] + data[i + 2] < 300
  })

  const tops = []
  let start = null
  for (let y = Math.round(430 * s); y < H; y++) {
    if (dark(y)) {
      if (start === null) start = y
      continue
    }
    if (start !== null) {
      const len = y - start
      if (len >= (HEADER_H - 12) * s && len <= (HEADER_H + 18) * s) tops.push(start)
      start = null
    }
  }
  // карточка должна целиком помещаться над нижней панелью
  return tops.filter((t) => t + CARD_H * s <= H - 100 * s)
}

// ===== Вспомогательные функции =====
function cleanName(raw) {
  const m = JUNK.exec(raw)
  return (m ? raw.slice(0, m.index) : raw).trim()
}

const mixedScript = (s) => s.split(/\s+/).some((w) => /\d/.test(w) && /[а-яё]/i.test(w))

export function parseAmount(text) {
  const m = /(\d+(?:[.,]\d+)?)\s*([KkMmTtКкМмТт])?/.exec(text || '')
  if (!m) return null
  return Math.round(parseFloat(m[1].replace(',', '.')) * (MULT[(m[2] || '').toUpperCase()] ?? 1))
}

// голосование: достаточно двух одинаковых чтений; при ничьей берём самое длинное
async function readVote(bmp, s, rect, whitelist, K = 3) {
  const votes = new Map()
  for (const [bin, psm] of [[null, '7'], [140, '7'], [140, '8']]) {
    const t = (await read(crop(bmp, s, rect, {bin, K}), whitelist, psm)).replace(/\s/g, '')
    if (!t) continue
    const n = (votes.get(t) ?? 0) + 1
    votes.set(t, n)
    if (n >= 2) return t
  }
  return [...votes].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] ?? ''
}

// ===== Разбор страницы =====
export async function parseLegionPage(file, {onProgress = () => {}} = {}) {
  const bmp = await createImageBitmap(file)
  const s = bmp.width / REF_W

  const full = document.createElement('canvas')
  full.width = bmp.width
  full.height = bmp.height
  const fctx = full.getContext('2d', {willReadFrequently: true})
  fctx.drawImage(bmp, 0, 0)
  const img = fctx.getImageData(0, 0, full.width, full.height)

  const tops = findCardTops(img, s)
  const STEPS = 4 + STATS.length // метка, ник, взнос, место + значения
  const total = Math.max(1, tops.length * STEPS)
  let done = 0
  const tick = () => onProgress(++done / total)

  const rows = []
  for (const topPx of tops) {
    const top = topPx / s
    const r = (x, y, w, h) => [x, top + y, w, h]
    const ns = nameStart(img, s, top)

    const tag = await read(crop(bmp, s, r(150, 5, ns - 150, 52)), 'EUR-S0123456789')
    tick()
    const server = parseServer(tag)

    const nameCrop = r(ns, 8, 835 - ns, 46)
    const nameCanvas = crop(bmp, s, nameCrop, {K: 4, bin: 120})
    const sig = signature(crop(bmp, s, r(ns, 8, SIG_PX, 46), {K: 4, bin: 120}))
    const hit = findName(server, sig)

    const ie = iconEnd(img, s, top)
    const cx = ie != null ? ie + 6 : 890
    const tracked = (p) => p.then((v) => { tick(); return v })

    const [name, contributionRaw, rankRaw, ...stats] = await Promise.all([
      tracked(hit ? Promise.resolve(hit.name) : readName(nameCanvas)),
      tracked(read(crop(bmp, s, r(cx, 5, 1030 - cx, 52)), '0123456789,.KMКМ')),
      tracked(read(crop(bmp, s, r(70, 8, 70, 46)), '0123456789')),
      ...STATS.map((st) => tracked(readVote(bmp, s, r(st.x + 58, st.y - 26, 120, 52), '0123456789:'))),
    ])

    const row = {
      rank: null,
      ocrRank: /^\d{1,3}$/.test(rankRaw) ? Number(rankRaw) : null,
      server: server || hit?.server || '',
      serverInit: hit?.server ?? server,
      name,
      nameInit: name,
      entryId: hit?.id ?? newId(),
      twin: !!hit?.twin,
      twinInit: !!hit?.twin,
      mainId: hit?.mainId ?? null,
      mainInit: hit?.mainId ?? null,
      active: hit?.active ?? true,
      activeInit: hit?.active ?? true,
      known: !!hit,
      fresh: !hit,
      sig: toB64(sig),
      nameImg: thumb(bmp, s, nameCrop),
      contribution: parseAmount(contributionRaw) ?? '',
      contributionRaw,
    }

    STATS.forEach((st, i) => { row[st.key] = stats[i] })
    rows.push(row)
  }

  console.debug('page', file.name, rows.map((r) => r.ocrRank ?? '?'))
  return rows
}

// ===== Склейка страниц =====
function fixRank(n, max) {
  if (n == null || !max || n <= max) return n
  const d = Number(String(n).slice(1)) // 131 -> 31
  return d >= 1 && d <= max ? d : null
}

// уверенное чтение: одно и то же начальное место у ≥3 карточек; иначе берём ожидаемое по порядку
function pageBase(rows, expected, max) {
  const votes = new Map()
  rows.forEach((r, i) => {
    const n = fixRank(r.ocrRank, max)
    if (n == null) return
    const b = n - i
    if (b >= 1 && (!max || b + rows.length - 1 <= max)) votes.set(b, (votes.get(b) ?? 0) + 1)
  })
  const [b, v] = [...votes].sort((a, c) => c[1] - a[1])[0] ?? []
  console.debug('page base', {expected, voted: b, votes: v})
  return v >= 3 ? b : expected
}

// страницы по порядку прокрутки; дубли на пересечении отбрасываются по месту
export function mergePages(pages, max = 0) {
  const byRank = new Map()
  let next = 1
  for (const rows of pages) {
    if (!rows.length) continue
    const base = pageBase(rows, next, max)
    rows.forEach((r, i) => { r.rank = base + i })
    next = base + rows.length
    for (const r of rows) if (!byRank.has(r.rank)) byRank.set(r.rank, r)
  }
  return [...byRank.values()].sort((a, b) => a.rank - b.rank)
}

// ===== Экспорт =====
const cell = (v) => {
  const s = String(v ?? '')
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const pick = (keys) => COLUMNS.filter((c) => keys.includes(c.key)).map(({ key, title }) => ({ key, title }))

export function buildExport(rows, keys, opts) {
  const { mode, sumKeys = [], sep = ', ', listNames = false } = opts
  const byId = new Map(rows.map((r) => [r.entryId, r]))

  if (mode === 'split') {
    const mainName = (r) =>
      r.mainId ? byId.get(r.mainId)?.name ?? memoryName(r.mainId) ?? '' : r.twin ? 'твин' : ''
    return {
      cols: pick(keys),
      rows: rows.map((r) => ({ ...r, main: mainName(r), active: isActive(r) ? 'да' : 'нет' })),
    }
  }

  const rootOf = (r) => {
    const seen = new Set()
    let cur = r
    while (cur.mainId && byId.has(cur.mainId) && !seen.has(cur.entryId)) {
      seen.add(cur.entryId)
      cur = byId.get(cur.mainId)
    }
    return cur
  }
  const groups = new Map()
  for (const r of rows) {
    const root = rootOf(r)
    if (root === r) continue
    if (!groups.has(root.entryId)) groups.set(root.entryId, [])
    groups.get(root.entryId).push(r)
  }

  const sum = mode === 'merge' ? sumKeys : []
  const out = rows
    // корни групп; неактивные исключаются (у основы — вся группа); твин без основы приписать некому
    .filter((r) => rootOf(r) === r && isActive(r) && !(r.twin && !r.mainId))
    .map((m) => {
      const ts = (groups.get(m.entryId) ?? []).filter(isActive)
      const row = { ...m, twinCount: ts.length ? `+${ts.length}` : '', twinNames: ts.map((t) => t.name).join(sep) }
      if (ts.length) {
        for (const k of sum) row[k] = [m, ...ts].reduce((s, r) => s + (Number(r[k]) || 0), 0)
      }
      return row
    })
  if (sum.includes('contribution')) out.sort((a, b) => (Number(b.contribution) || 0) - (Number(a.contribution) || 0))

  const cols = pick(keys).filter((c) => !['main', 'active'].includes(c.key))
  cols.push({ key: 'twinCount', title: 'Твинов' })
  if (listNames) cols.push({ key: 'twinNames', title: 'Твины' })
  return { cols, rows: out }
}

const matrix = ({ cols, rows }) => [cols.map((c) => c.title), ...rows.map((r) => cols.map((c) => r[c.key]))]

export const toCsv = (exp, { header = true } = {}) =>
  '\ufeff' + matrix(exp).slice(header ? 0 : 1).map((l) => l.map(cell).join(';')).join('\r\n')
export const toTsv = (exp, { header = true } = {}) =>
  matrix(exp).slice(header ? 0 : 1).map((l) => l.join('\t')).join('\n')

// ===== Настройки: файл / Google Диск =====
export const exportSettings = (extra = {}) =>
  JSON.stringify({v: 1, ...extra, names: nameMemory.value})

// при совпадении подписи запись из файла заменяет локальную, если новее
export function importSettings(text) {
  const data = JSON.parse(text)
  if (data?.v !== 1 || !Array.isArray(data.names)) throw new Error('bad format')

  let added = 0, updated = 0
  const idMap = new Map() // id из файла -> локальный id
  const touched = []

  for (const e of data.names) {
    if (!e?.server || !e?.name || typeof e.sig !== 'string') continue
    let sig
    try { sig = fromB64(e.sig) } catch { continue }
    if (sig.length !== SIG_W * SIG_H) continue

    const entry = {
      id: e.id ?? newId(), server: e.server, sig: e.sig, name: String(e.name),
      twin: !!(e.twin || e.mainId), mainId: e.mainId ?? null,
      active: e.active ?? !e.ignore, // файлы со старым полем ignore тоже читаются
      t: Number(e.t) || 0,
    }
    const list = nameMemory.value
    const i = list.findIndex((x) => x.id === entry.id || (x.server === e.server && sigDist(sig, fromB64(x.sig)) < NAME_MAX))

    if (i < 0) {
      list.push(entry); idMap.set(entry.id, entry.id); touched.push(entry.id); added++
    } else {
      idMap.set(entry.id, list[i].id)
      if (entry.t > (list[i].t ?? 0)) { list[i] = { ...entry, id: list[i].id }; touched.push(list[i].id); updated++ }
    }
  }

  // ссылки на основу переводим в локальные id
  for (const id of touched) {
    const e = nameMemory.value.find((x) => x.id === id)
    if (e?.mainId) e.mainId = idMap.get(e.mainId) ?? e.mainId
  }
  return { added, updated, columns: Array.isArray(data.columns) ? data.columns : null, export: data.export ?? null }
}

export async function warmUpOcr(lang = 'rus+eng') {
  const ws = await Promise.all(Array.from({length: POOL}, () => acquire(lang)))
  ws.forEach((w) => release(lang, w))
}

export function resetExportOpts() {
  applying = true
  try {
    // t = сейчас, чтобы сброс считался самым свежим и при синхронизации перезаписал Диск
    exportOpts.value = {
      mode: 'split', sumKeys: ['contribution'], sep: ', ',
      listNames: false, copyHeader: true, legionSize: 0, t: Date.now(),
    }
  } finally {
    applying = false
  }
}

export const clearNameMemory = () => { nameMemory.value = [] }
