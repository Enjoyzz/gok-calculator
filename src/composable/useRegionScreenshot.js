// Скриншот экрана «Нравы»: плашки в 3 колонки → { regionId: уровень }.
// Не зависит от языка игры: регион определяется по иконке (эталоны — src/config/region-library.json),
// уровень — это число в конце нижней строки плашки, читаем только цифры.
import regionLibrary from '@/config/region-library.json';

const COLS = [[40, 320], [400, 680], [760, 1040]]; // колонки при ширине 1080
const FEAT = 32;
const ICON = {halfW: 100, top: 210, bottom: 30}; // окно иконки относительно верха названия (px при 1080)
const MAX_DIST = 14;   // расстояние до эталона: верные ≈ 0–4, чужие заметно выше
const MIN_GAP = 6;     // второй кандидат не должен быть ближе
const MARGIN = 6;

const isText = (r, g, b) => r > 165 && g > 125 && b > 75;
const isDigitInk = (r, g, b) => r > 170 && g > 130 && b > 80;   // для поиска границ глифов
const isOcrInk = (r, g, b) => r > 140 && g > 100 && b > 60;     // мягче для OCR: тонкие штрихи «8» не рвутся

// --- плашки ---

function runs(profile, thr, gap) {
  const out = [];
  let start = -1, last = -1;
  for (let y = 0; y < profile.length; y++) {
    if (profile[y] <= thr) continue;
    if (start < 0) start = y;
    else if (y - last > gap) { out.push([start, last]); start = y; }
    last = y;
  }
  if (start >= 0) out.push([start, last]);
  return out;
}

/** img: {data: RGBA, width, height} → [{x, w, nameY0, levelY0, levelY1}] */
export function findBanners(img) {
  const s = img.width / 1080;
  const found = [];

  for (const [a, b] of COLS) {
    const x0 = Math.round(a * s), x1 = Math.round(b * s);
    const profile = new Float32Array(img.height);
    for (let y = 0; y < img.height; y++) {
      let n = 0;
      for (let x = x0; x < x1; x++) {
        const i = (y * img.width + x) * 4;
        if (isText(img.data[i], img.data[i + 1], img.data[i + 2])) n++;
      }
      profile[y] = n / (x1 - x0);
    }

    const rs = runs(profile, 0.04, 6 * s).filter(([p, q]) => q - p > 8 * s);
    // название (≈14–24 px), следом через ≤30 px уровень (≈20–32 px)
    for (let i = 0; i + 1 < rs.length; i++) {
      const [n0, n1] = rs[i], [l0, l1] = rs[i + 1];
      const nh = (n1 - n0) / s, lh = (l1 - l0) / s;
      if (nh >= 10 && nh <= 26 && lh >= 17 && lh <= 34 && (l0 - n1) / s <= 30) {
        found.push({x: x0, w: x1 - x0, nameY0: n0, levelY0: l0, levelY1: l1});
        i++;
      }
    }
  }
  return found;
}

// --- иконка региона ---

/** Признак: окно над названием → FEAT×FEAT×3, усреднение по областям (не зависит от масштаба скриншота) */
export function iconFeature(img, banner, dx = 0, dy = 0) {
  const s = img.width / 1080;
  const cx = banner.x + banner.w / 2 + dx * s;
  const x0 = Math.round(cx - ICON.halfW * s), x1 = Math.round(cx + ICON.halfW * s);
  const y0 = Math.round(banner.nameY0 + dy * s - ICON.top * s), y1 = Math.round(banner.nameY0 + dy * s - ICON.bottom * s);
  const W = x1 - x0, H = y1 - y0;
  const out = new Uint8Array(FEAT * FEAT * 3);

  for (let fy = 0; fy < FEAT; fy++) {
    const ya = y0 + Math.floor(fy * H / FEAT), yb = Math.max(ya + 1, y0 + Math.floor((fy + 1) * H / FEAT));
    for (let fx = 0; fx < FEAT; fx++) {
      const xa = x0 + Math.floor(fx * W / FEAT), xb = Math.max(xa + 1, x0 + Math.floor((fx + 1) * W / FEAT));
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = Math.max(0, ya); y < Math.min(img.height, yb); y++) {
        for (let x = Math.max(0, xa); x < Math.min(img.width, xb); x++) {
          const i = (y * img.width + x) * 4;
          r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; n++;
        }
      }
      const o = (fy * FEAT + fx) * 3;
      if (n) { out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; }
    }
  }
  return out;
}

/** Границы текста зависят от масштаба и сжатия, поэтому берём несколько сдвигов окна и лучший из них */
export function iconFeatures(img, banner) {
  const out = [];
  for (const dy of [-10, -5, 0, 5, 10]) for (const dx of [-4, 0, 4]) out.push(iconFeature(img, banner, dx, dy));
  return out;
}

export function featureToBase64(f) {
  let s = '';
  for (let i = 0; i < f.length; i += 0x8000) s += String.fromCharCode(...f.subarray(i, i + 0x8000));
  return btoa(s);
}

const fromBase64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const library = regionLibrary.map(e => ({id: e.id, f: fromBase64(e.f)}));

export function featureDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

/** features: массив признаков (iconFeatures) или один → {id|null, dist, second}; null — не прошёл порог или неоднозначно */
export function matchIcon(features, lib = library) {
  const fs = Array.isArray(features) ? features : [features];
  let best = null, second = Infinity;
  for (const e of lib) {
    const d = Math.min(...fs.map(f => featureDistance(f, e.f)));
    if (!best || d < best.dist) { if (best) second = Math.min(second, best.dist); best = {id: e.id, dist: d}; }
    else second = Math.min(second, d);
  }
  if (!best) return {id: null, dist: Infinity, second};
  const ok = best.dist <= MAX_DIST && second - best.dist >= MIN_GAP;
  return {id: ok ? best.id : null, dist: best.dist, second};
}

// --- число уровня ---

/**
 * Рамка цифр в нижней строке плашки. Строка выглядит как «<слово на любом языке> <число>» + декор справа.
 * Идём с правого края по столбцам-«глифам»: пропускаем мелкий декор, берём подряд высокие глифы,
 * останавливаемся на точке (мелкий глиф) или заметном пробеле.
 */
export function levelDigitsBox(img, banner) {
  const s = img.width / 1080;
  const y0 = Math.max(0, banner.levelY0 - 2), y1 = Math.min(img.height - 1, banner.levelY1 + 2);
  const x0 = banner.x, x1 = Math.min(img.width, banner.x + banner.w);
  const lh = banner.levelY1 - banner.levelY0 + 1;

  // столбцы → глифы
  const glyphs = [];
  let cur = null;
  for (let x = x0; x < x1; x++) {
    let top = -1, bottom = -1;
    for (let y = y0; y <= y1; y++) {
      const i = (y * img.width + x) * 4;
      if (isDigitInk(img.data[i], img.data[i + 1], img.data[i + 2])) { if (top < 0) top = y; bottom = y; }
    }
    if (top < 0) { if (cur) { glyphs.push(cur); cur = null; } continue; }
    if (!cur) cur = {a: x, b: x, top, bottom};
    cur.b = x; cur.top = Math.min(cur.top, top); cur.bottom = Math.max(cur.bottom, bottom);
  }
  if (cur) glyphs.push(cur);

  const tall = g => g.bottom - g.top + 1 >= lh * 0.65;
  let i = glyphs.length - 1;
  while (i >= 0 && !tall(glyphs[i])) i--;          // декор справа
  if (i < 0) return null;

  const last = glyphs[i];
  let first = last;
  for (let k = i - 1; k >= 0; k--) {
    const g = glyphs[k];
    if (!tall(g) || first.a - g.b > lh * 0.45 + s) break;
    first = g;
  }
  return {x0: first.a - 2, x1: last.b + 2, y0, y1};
}

// --- OCR (только цифры) ---

let worker = null;

async function getWorker() {
  if (!worker) {
    const {createWorker} = await import('tesseract.js');
    worker = await createWorker('eng');
    await worker.setParameters({tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: '8'});
  }
  return worker;
}

export async function terminateRegionOcr() {
  await worker?.terminate();
  worker = null;
}

function digitsCanvas(source, box) {
  const w = box.x1 - box.x0, h = box.y1 - box.y0 + 1;
  const src = document.createElement('canvas');
  src.width = w; src.height = h;
  const sctx = src.getContext('2d', {willReadFrequently: true});
  sctx.drawImage(source, box.x0, box.y0, w, h, 0, 0, w, h);
  const im = sctx.getImageData(0, 0, w, h);
  for (let i = 0; i < im.data.length; i += 4) {
    const v = isOcrInk(im.data[i], im.data[i + 1], im.data[i + 2]) ? 0 : 255;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
  }
  sctx.putImageData(im, 0, 0);

  const k = 2, pad = 24;
  const out = document.createElement('canvas');
  out.width = w * k + pad * 2; out.height = h * k + pad * 2;
  const octx = out.getContext('2d');
  octx.fillStyle = '#fff';
  octx.fillRect(0, 0, out.width, out.height);
  octx.drawImage(src, pad, pad, w * k, h * k);
  return out;
}

/**
 * @param {File[]} files
 * @returns {{levels: Record<string, number>, unknown: number, unread: string[]}}
 *   unknown — плашек, иконку которых не опознали; unread — регионы, число которых не прочиталось
 */
export async function recognizeRegionLevels(files) {
  const levels = {};
  const unread = [];
  let unknown = 0;
  const w = await getWorker();

  for (const file of files) {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(bitmap, 0, 0);
    const img = ctx.getImageData(0, 0, bitmap.width, bitmap.height);

    for (const b of findBanners(img)) {
      const m = matchIcon(iconFeatures(img, b));
      if (!m.id) { unknown++; continue; }
      const box = levelDigitsBox(img, b);
      const {data} = box ? await w.recognize(digitsCanvas(canvas, box)) : {data: {text: ''}};
      const level = parseInt(data.text.replace(/\D/g, ''), 10);
      if (Number.isFinite(level)) levels[m.id] = level;
      else unread.push(m.id);
    }
  }
  return {levels, unknown, unread};
}
