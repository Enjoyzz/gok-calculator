import {describe, expect, it} from 'vitest'
import {cleanName, mergePages, ocrBase, parseAmount, parseServer} from '@/composable/legionParse.js'

describe('parseServer: ошибки OCR из реальных кадров', () => {
  // [что вернул OCR, ожидаемый сервер]; каждая строка — реальный случай или его вариация
  it.each([
    ['EUR-S666', 'EUR-S666'],
    ['EUR-S6661', 'EUR-S666'],   // "]" прочиталась как 1
    ['EUR-S56661', 'EUR-S666'],  // лишняя 5 после S и "1" от скобки
    ['EUR-56661', 'EUR-S666'],   // S прочиталась как 5
    ['EUR-5667', 'EUR-S667'],
    ['10-56711', 'EUR-S671'],    // "EUR" прочиталось как "10"
    ['EUR-S6 71', 'EUR-S671'],   // пробел внутри числа
    ['EUR S 6711', 'EUR-S671'],
    ['UR-S666', 'EUR-S666'],     // потеряна буква
    ['EURS666', 'EUR-S666'],     // потерян дефис
    ['EUR-S645', 'EUR-S645'],
  ])('%s -> %s', (ocr, expected) => {
    expect(parseServer(ocr)).toBe(expected)
  })

  it('мусор и обрубки не дают сервер, а не выдумывают его', () => {
    for (const bad of ['', 'EUR-', 'EUR-S67', null, undefined, '---']) expect(parseServer(bad)).toBe('')
  })

  it('известный сервер подсказывает при неоднозначном ряде цифр', () => {
    expect(parseServer('EUR-S5667', ['EUR-S667'])).toBe('EUR-S667')
  })

  it('известные серверы не ломают корректное чтение нового сервера', () => {
    expect(parseServer('EUR-S687', ['EUR-S666', 'EUR-S667'])).toBe('EUR-S687')
  })
})

describe('parseAmount', () => {
  it.each([
    ['10,824K', 10824], ['9,25K', 9250], ['1,332K', 1332], ['7,4K', 7400], ['3,68K', 3680],
    ['782', 782], ['0', 0], ['10.824K', 10824], ['2,28К', 2280], // последняя — кириллическая «К»
  ])('%s -> %s', (text, expected) => {
    expect(parseAmount(text)).toBe(expected)
  })

  it('пустая строка не число', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('K')).toBeNull()
  })
})

describe('cleanName', () => {
  it('сохраняет обычные ники', () => {
    for (const n of ['lavr70587', 'Твинозавр VI', 'Strap-on', '_Исидор_', 'Red Diamond']) expect(cleanName(n)).toBe(n)
  })

  it('отрезает мусор от надстрочного тега клана', () => {
    expect(cleanName('lavr70587°°“ |')).toBe('lavr70587')
    expect(cleanName('Барыня®“"')).toBe('Барыня')
  })
})

// --- места и склейка страниц ---
const page = (ocr) => ocr.map((n) => ({ocrRank: n}))

// страница из карточек с заданными взносами (рейтинг идёт по убыванию), показатели различаем по взносу
const withData = (contribs, ocr = []) =>
  contribs.map((c, i) => ({contribution: c, server: 'EUR-S666', helmet: String(c % 7), hammer: '20', spears: String(c % 11), handshake: '4', ocrRank: ocr[i] ?? null}))
const ranks = (merged) => merged.map((r) => r.rank)

describe('ocrBase', () => {
  it('нечитаемые медали: места по голосам карточек 4–6', () => {
    expect(ocrBase(page([null, null, null, 4, 5, 6]))).toBe(1)
  })

  it('достаточно двух согласных голосов', () => {
    expect(ocrBase(page([null, null, null, null, 5, 6]))).toBe(1)
  })

  it('один голос не считается уверенным чтением', () => {
    expect(ocrBase(page([null, null, null, null, null, 6]))).toBeNull()
  })

  it('равные конкуренты дают «не знаю»', () => {
    expect(ocrBase(page([1, 2, 13, 14]))).toBeNull()
  })

  it('лишняя первая цифра исправляется по размеру легиона', () => {
    expect(ocrBase(page([131, 132, 133, 134, 135, 136]), 64)).toBe(31)
  })

  it('место за пределами размера легиона не принимается', () => {
    expect(ocrBase(page([65, 66, 67, 68, 69, 70]), 64)).toBeNull()
  })
})

describe('mergePages', () => {
  it('страницы идут блоками и читаются по OCR', () => {
    const merged = mergePages([page([1, 2, 3, 4, 5, 6]), page([31, 32, 33, 34, 35, 36])])
    expect(ranks(merged)).toEqual([1, 2, 3, 4, 5, 6, 31, 32, 33, 34, 35, 36])
  })

  it('выбросы OCR не сдвигают страницу, если большинство карточек согласны', () => {
    expect(ranks(mergePages([page([131, 32, 33, 34, 35, 36])], 64))).toEqual([31, 32, 33, 34, 35, 36])
  })

  it('пустая страница игнорируется', () => {
    expect(ranks(mergePages([[], page([1, 2, 3])]))).toEqual([1, 2, 3])
  })

  it('порядок файлов не важен: первой становится страница с наибольшими взносами', () => {
    const top = withData([9000, 8900, 8800, 8700, 8600, 8500])      // места 1–6, медали не прочитались
    const next = withData([8400, 8300, 8200, 8100, 8000, 7900])
    const last = withData([7800, 7700, 7600, 7500, 7400, 7300])
    expect(ranks(mergePages([last, top, next], 64))).toEqual(Array.from({length: 18}, (_, i) => i + 1))
  })

  it('регрессия: страница 1–6 в конце списка файлов не получает места 65–70', () => {
    const first = withData([9000, 8900, 8800, 8700, 8600, 8500], [null, null, null, 4, 5, 6])
    const tail = withData([500, 490, 480, 470, 460, 450], [59, 60, 61, 62, 63, 64])
    const merged = mergePages([tail, first], 64)
    expect(ranks(merged)).toEqual([1, 2, 3, 4, 5, 6, 59, 60, 61, 62, 63, 64])
    expect(Math.max(...ranks(merged))).toBeLessThanOrEqual(64)
  })

  it('перехлёст находится по самим карточкам, даже если OCR места молчит', () => {
    const a = withData([9000, 8900, 8800, 8700, 8600, 8500])
    const b = withData([8500, 8400, 8300, 8200, 8100, 8000])         // начинается с последней карточки a
    const merged = mergePages([a, b])
    expect(ranks(merged)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    expect(merged.find((r) => r.rank === 6)).toBe(a[5])             // дубль: остаётся первая копия
  })

  it('перехлёст в две карточки', () => {
    const a = withData([9000, 8900, 8800, 8700, 8600, 8500])
    const b = withData([8600, 8500, 8400, 8300])
    expect(ranks(mergePages([a, b]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('без взносов и перехлёста страница продолжает порядок предыдущей', () => {
    expect(ranks(mergePages([page([1, 2, 3, 4, 5, 6]), page([null, 99])]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('разные игроки с одинаковыми показателями на разных страницах не склеиваются без имён', () => {
    const a = withData([9000, 8900, 8800])
    const b = withData([7000, 6900, 6800])
    expect(ranks(mergePages([a, b]))).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('однородные пары не путают порядок страниц', () => {
    const mk = (c) => Array.from({length: 3}, () => ({contribution: c, server: 'EUR-S666', helmet: '21', hammer: '35', spears: '82', handshake: '5', ocrRank: null}))
    const a = mk(11266), b = mk(11204)
    expect(ranks(mergePages([b, a]))).toEqual([1, 2, 3, 4, 5, 6])
  })
})
