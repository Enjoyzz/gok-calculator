// src/composable/legionParse.js
// Чистые функции разбора скриншотов «Взнос легиона»: без DOM и хранилища, поэтому легко тестируются.

const MULT = {K: 1e3, К: 1e3, M: 1e6, М: 1e6, T: 1e12, Т: 1e12}

// "10,824K" -> 10824; "0" -> 0
export function parseAmount(text) {
  const m = /(\d+(?:[.,]\d+)?)\s*([KkMmTtКкМмТт])?/.exec(text || '')
  if (!m) return null
  return Math.round(parseFloat(m[1].replace(',', '.')) * (MULT[(m[2] || '').toUpperCase()] ?? 1))
}

// всё, что не буква/цифра/пробел/_ . - ( ), считается началом мусора от тега клана
const JUNK = /[^\p{L}\d\s_.\-()]/u

export function cleanName(raw) {
  const m = JUNK.exec(raw)
  return (m ? raw.slice(0, m.index) : raw).trim()
}

export const mixedScript = (s) => s.split(/\s+/).some((w) => /\d/.test(w) && /[а-яё]/i.test(w))

// метка "[EUR-S666]": OCR путает "EUR"→"10", "S"→"5"/"S5", "]"→"1". Сервер берём после дефиса.
// knownServers — уже известные серверы (['EUR-S666', ...]): если основной вариант неизвестен, а другое трёхзначное окно известно, берём его
export function parseServer(tag, knownServers = []) {
  const t = String(tag ?? '').replace(/\s+/g, '')
  const dash = t.lastIndexOf('-')
  let region = 'EUR', rest
  if (dash >= 0) {
    region = /[A-Z]{3}/.exec(t.slice(0, dash))?.[0] ?? 'EUR'
    rest = t.slice(dash + 1)
  } else { // дефис потерян: ищем после букв региона
    const at = t.search(/[A-Z]{3}/)
    if (at >= 0) region = t.slice(at, at + 3)
    rest = at >= 0 ? t.slice(at + 3) : t
  }

  const hasS = /S/.test(rest)
  const d = rest.replace(/\D/g, '')
  if (d.length < 3) return ''

  let main
  if (d.length === 3) main = d
  else if (d.length === 4) main = !hasS && d[0] === '5' ? d.slice(1) : d.slice(0, 3)
  else main = d.slice(d.length - 4, d.length - 1)

  const known = new Set(knownServers.map((s) => /\d+/.exec(s)?.[0]).filter(Boolean))
  let pick = main
  if (!known.has(main)) {
    for (let i = 0; i + 3 <= d.length; i++) {
      if (known.has(d.slice(i, i + 3))) { pick = d.slice(i, i + 3); break }
    }
  }
  return `${region}-S${pick}`
}

// ---- места и склейка страниц ----
export function fixRank(n, max) {
  if (n == null || !max || n <= max) return n
  if (n < 100) return null // двузначное место выше размера легиона — не артефакт, а ошибка чтения
  const d = Number(String(n).slice(1)) // 131 -> 31
  return d >= 1 && d <= max ? d : null
}

const num = (v) => (v === '' || v == null ? NaN : Number(v))

// место страницы по чтению OCR: нужно минимум два согласных голоса и ни одного равного конкурента
export function ocrBase(rows, max = 0) {
  const votes = new Map()
  rows.forEach((r, i) => {
    const n = fixRank(r.ocrRank, max)
    if (n == null) return
    const b = n - i
    if (b >= 1 && (!max || b + rows.length - 1 <= max)) votes.set(b, (votes.get(b) ?? 0) + 1)
  })
  const [first, second] = [...votes].sort((a, c) => c[1] - a[1])
  return first && first[1] >= 2 && (!second || first[1] > second[1]) ? first[0] : null
}

// та же карточка на двух кадрах: одинаковые взнос, сервер и показатели (имена сравниваем, только если оба узнаны из памяти)
export function sameRow(a, b) {
  if (!Number.isFinite(num(a.contribution)) || a.contribution !== b.contribution) return false
  if ((a.server ?? '') !== (b.server ?? '')) return false
  for (const k of ['helmet', 'hammer', 'spears', 'handshake']) if ((a[k] ?? '') !== (b[k] ?? '')) return false
  return !(a.known && b.known) || a.name === b.name
}

/**
 * Склейка страниц. Рейтинг отсортирован по взносу, поэтому порядок страниц берём из него, а не из порядка файлов.
 * Место страницы: перехлёст с предыдущей > голоса OCR > продолжение предыдущей. Дубли отбрасываются по месту.
 */
export function mergePages(pages, max = 0, {same = sameRow} = {}) {
  let list = pages.filter((p) => p.length)
  const top = (p) => num(p[0].contribution)
  if (list.length > 1 && list.every((p) => Number.isFinite(top(p)))) {
    list = [...list].sort((a, b) => top(b) - top(a) || num(b.at(-1).contribution) - num(a.at(-1).contribution))
  }

  const placed = []
  for (const rows of list) {
    const prev = placed.at(-1)
    let base = null

    if (prev) { // самый длинный общий хвост предыдущей страницы и начало этой
      for (let k = Math.min(rows.length, prev.rows.length); k >= 1 && base == null; k--) {
        let ok = true
        for (let i = 0; i < k; i++) {
          if (!same(prev.rows[prev.rows.length - k + i], rows[i])) { ok = false; break }
        }
        if (ok) base = prev.base + prev.rows.length - k
      }
    }
    base ??= ocrBase(rows, max) ?? (prev ? prev.base + prev.rows.length : 1)

    rows.forEach((r, i) => { r.rank = base + i })
    placed.push({base, rows})
  }

  const byRank = new Map()
  for (const {rows} of placed) for (const r of rows) if (!byRank.has(r.rank)) byRank.set(r.rank, r)
  return [...byRank.values()].sort((a, b) => a.rank - b.rank)
}
