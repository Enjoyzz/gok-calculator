<script setup lang="js">
import { computed } from 'vue'

import bgSprite from '@/assets/img/sactx-0-512x512-ETC2-spt_111-d96cb2e0.png'
import symbolSprite from '@/assets/img/sactx-0-512x256-ETC2-spt_191-843a8ff3.png'
import lockSprite from '@/assets/img/sactx-0-512x256-ETC2-spt_power-fc102bfa.png'
import {formatGameNumber} from "@/utils/formatGameNumber.js";

const props = defineProps({
  type: { type: String, default: 'fire' },   // mask | book | fire | spiral | sword
  color: { type: String, default: 'green' }, // yellow|purple|green|brown|blue|grey|red
  level: { type: Number, default: null },
  percent: { type: Number, default: 0 },
  locked: { type: Boolean, default: false },
  needToOpen: { type: Number, default: 0 },
})

const SIZE = 48 // размер слота, px

// Все координаты: [x, y, w, h] в пикселях атласа
const colors = {
  yellow: [1, 95, 136, 136],
  purple: [1, 235, 136, 136],
  green: [141, 235, 136, 136],
  orange: [281, 235, 136, 136],
  blue: [1, 375, 136, 136],
  grey: [141, 375, 136, 136],
  red: [281, 375, 136, 136],
}

const symbols = {
  mask: [219, 95, 39, 40],
  book: [218, 142, 48, 46],
  fire: [273, 143, 37, 45],
  spiral: [297, 213, 42, 39],
  sword: [348, 217, 39, 36],
}

const LOCK = [140, 121, 86, 133]

// Элемент получает ровно размер спрайта, поэтому соседи не видны
function sprite(url, atlasW, atlasH, [x, y, w, h], scale) {
  return {
    width: `${w * scale}px`,
    height: `${h * scale}px`,
    backgroundImage: `url(${url})`,
    backgroundSize: `${atlasW * scale}px ${atlasH * scale}px`,
    backgroundPosition: `${-x * scale}px ${-y * scale}px`,
  }
}

const bgStyle = computed(() =>
  sprite(bgSprite, 512, 512, colors[props.color] ?? colors.green, SIZE / 136),
)

// Символы нарисованы под круг ~68px (половина размера цветного круга)
const symbolStyle = computed(() =>
  sprite(symbolSprite, 512, 256, symbols[props.type] ?? symbols.fire, SIZE * 0.85 / 68),
)

const lockStyle = sprite(lockSprite, 512, 256, LOCK, SIZE * 1.4 / 2 / LOCK[3])
</script>

<template>
  <div class="skill-slot" :style="{ width: `${SIZE}px`, height: `${SIZE}px` }">
    <div>
      <div class="sprite" :style="bgStyle" />
      <div class="sprite" :style="symbolStyle" />
      <div v-if="locked" class="slot-dim" />
    </div>

    <div v-if="locked" class="sprite" :style="lockStyle" />

    <template v-if="locked && needToOpen">
      <div class="slot-sub text-error text-title-medium font-weight-bold">{{ formatGameNumber(needToOpen) }}</div>
    </template>

    <template v-if="!empty && !locked">
      <div v-if="level && level < 100" class="slot-level">Ур. {{ level }}</div>
      <div v-if="level && level >= 100" class="slot-level">Макс. ур.</div>
      <div class="slot-sub text-medium-emphasis text-title-small font-weight-bold">{{ percent }}%</div>
    </template>
  </div>
</template>

<style scoped>
.skill-slot {
  position: relative;
}

.sprite {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-repeat: no-repeat;
}

.slot-level,
.slot-sub {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
}

.slot-level {
  top: -6px;
  font-size: 10px;
  line-height: 1;
  background: #6b2d2d;
  color: #fff;
  padding: 2px 5px;
  border-radius: 4px;
}

.slot-dim {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.4);
  pointer-events: none;
}

.slot-sub {
  bottom: -22px;
}
</style>
