import fs from 'node:fs'
import {describe, expect, it} from 'vitest'
import {CARD, findCards} from '@/composable/legionCards.js'
import {loadJpeg} from './helpers/decode.js'
import {makeScreen} from './helpers/screen.js'

const PITCH = 278 // шаг карточек в канонических px

// инварианты, которые верны для любого корректного результата
function expectConsistent(cards, img) {
  const s = cards[0].s
  for (const c of cards) {
    expect(Math.abs(c.s - s)).toBeLessThan(1e-9)                 // у всех карточек кадра общий масштаб
    expect(c.x).toBe(cards[0].x)                                  // и общий левый край
    expect(c.y + CARD.H * c.s).toBeLessThanOrEqual(img.height)    // карточка целиком внутри кадра
  }
  for (let i = 1; i < cards.length; i++) {
    const dy = cards[i].y - cards[i - 1].y
    expect(dy).toBeGreaterThan(0)                                 // сверху вниз
    expect(Math.abs(dy / (PITCH * s) - 1)).toBeLessThan(0.02)     // шаг ≈ 278·s (допуск 2%)
  }
}

describe('findCards на синтетическом кадре', () => {
  // [масштаб, левое поле]: телефон, планшет с чёрными полями, сжатый Telegram, ещё один экран
  const setups = [[1, 0], [1.333, 80], [0.533, 0], [0.75, 40], [1.6, 0]]

  for (const [s, ox] of setups) {
    for (const noise of [0, 5]) {
      it(`s=${s}, поля=${ox}px, шум ±${noise}`, () => {
        const tops = [441, 719, 997, 1275, 1553, 1831].map((t) => (t / 1) * s)
        const img = makeScreen({s, ox, tops, noise})
        const cards = findCards(img)

        expect(cards.length).toBeGreaterThanOrEqual(5)
        expectConsistent(cards, img)
        expect(cards[0].s).toBeCloseTo(s, 1)                       // масштаб определён на 1-2%
        expect(Math.abs(cards[0].x - (ox + 42 * s))).toBeLessThanOrEqual(2)
        // каждая найденная карточка соответствует нарисованной (позиция ±1.5%)
        for (const c of cards) {
          expect(tops.some((t) => Math.abs(t - c.y) <= 0.015 * PITCH * s)).toBe(true)
        }
      })
    }
  }

  it('карточка, не уместившаяся над подвалом, не возвращается', () => {
    const img = makeScreen({s: 1, tops: [441, 719, 2109]}) // последняя заходит под подвал
    expect(findCards(img).map((c) => Math.round(c.y))).toEqual([441, 719])
  })

  it('верх карточки считается от нижнего края плашки: небольшая обрезка сверху не сдвигает результат', () => {
    const img = makeScreen({s: 1, tops: [431, 709]})
    // обрежем верх первой плашки на 4px (как у списка, прокрученного под вкладки)
    const W = img.width
    for (let y = 431; y < 435; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      img.data[i] = 229; img.data[i + 1] = 226; img.data[i + 2] = 219
    }
    const cards = findCards(img)
    expect(Math.abs(cards[0].y - 431)).toBeLessThanOrEqual(1)
  })

  it('кадр без карточек даёт пустой результат', () => {
    expect(findCards(makeScreen({s: 1, tops: []}))).toEqual([])
  })

  it('одиночная карточка тоже находится', () => {
    const cards = findCards(makeScreen({s: 1, tops: [800]}))
    expect(cards).toHaveLength(1)
    expect(Math.abs(cards[0].y - 800)).toBeLessThanOrEqual(1)
  })
})

// Реальные скриншоты: необязательные (файлов может не быть в репозитории). Проверяем свойства, а не точные пиксели.
const fixture = (name) => new URL(`./fixtures/${name}`, import.meta.url).pathname
const real = [
  // [файл, минимум карточек, диапазон масштаба]
  ['phone-1080.jpg', 6, [0.98, 1.02]],
  ['tablet-1600.jpg', 5, [1.30, 1.37]],
  ['telegram-576.jpg', 5, [0.51, 0.55]],
  ['cropped-1080.jpg', 3, [0.98, 1.02]],
]

describe('findCards на реальных скриншотах', () => {
  for (const [file, min, [lo, hi]] of real) {
    it.skipIf(!fs.existsSync(fixture(file)))(`${file}: ≥${min} карточек, масштаб ${lo}–${hi}`, () => {
      const img = loadJpeg(fixture(file))
      const cards = findCards(img)
      expect(cards.length).toBeGreaterThanOrEqual(min)
      expect(cards[0].s).toBeGreaterThanOrEqual(lo)
      expect(cards[0].s).toBeLessThanOrEqual(hi)
      expectConsistent(cards, img)
    })
  }
})
