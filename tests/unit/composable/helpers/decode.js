import fs from 'node:fs'
import jpeg from 'jpeg-js'

export function loadJpeg(path) {
  const raw = jpeg.decode(fs.readFileSync(path), {useTArray: true, formatAsRGBA: true})
  return {data: raw.data, width: raw.width, height: raw.height}
}
