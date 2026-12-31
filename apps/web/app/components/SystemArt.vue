<script setup lang="ts">
/**
 * 首页「六副镜片」卡片插图：六个体系各一幅 SVG 小景。
 * 全部使用当前主题 CSS 变量着色，亮暗主题与移动端共用，不依赖位图资源。
 */
export type SystemArtKind = 'bazi' | 'ziwei' | 'meihua' | 'qimen' | 'liuren' | 'xiangfa'

defineProps<{ art: SystemArtKind }>()

const baziStems = [
  { label: '年', value: '乙', element: '木' },
  { label: '月', value: '甲', element: '木' },
  { label: '日', value: '己', element: '土' },
  { label: '时', value: '辛', element: '金' },
]

const ziweiPalaces = ['命', '兄', '夫', '子', '财', '疾', '迁', '友', '官', '田', '福', '父']
const meihuaLines = [1, 1, 0, 1, 0, 0]

const qimenCells = [
  { label: '巽', active: false },
  { label: '离', active: false },
  { label: '坤', active: false },
  { label: '震', active: false },
  { label: '中', active: true },
  { label: '兑', active: false },
  { label: '艮', active: false },
  { label: '坎', active: false },
  { label: '乾', active: false },
]

const liurenLessons = ['一课', '二课', '三课', '四课']
const liurenTransmissions = [
  { label: '初', y: 24, dot: 'red' },
  { label: '中', y: 60, dot: 'gold' },
  { label: '末', y: 96, dot: 'jade' },
]

const xiangfaDots = [
  { x: 140, y: 14, dot: 'red' },
  { x: 191, y: 28, dot: 'gold' },
  { x: 216, y: 60, dot: 'jade' },
  { x: 191, y: 93, dot: 'gold' },
  { x: 140, y: 106, dot: 'red' },
  { x: 89, y: 93, dot: 'jade' },
  { x: 64, y: 60, dot: 'gold' },
]
</script>

<template>
  <div class="system-art" :data-art="art" aria-hidden="true">
    <!-- 八字：四柱 -->
    <svg v-if="art === 'bazi'" viewBox="0 0 280 120">
      <circle cx="140" cy="60" r="52" fill="none" stroke="#b28a48" stroke-width="1" stroke-dasharray="3 6" opacity="0.55" />
      <circle cx="140" cy="60" r="40" fill="none" stroke="#2e6c59" stroke-width="1" opacity="0.35" />
      <g v-for="(col, i) in baziStems" :key="col.label">
        <rect class="art-cell" :x="18 + i * 62" y="24" width="48" height="72" rx="12" />
        <text :x="42 + i * 62" y="40" text-anchor="middle" font-size="10" class="art-label">{{ col.label }}</text>
        <text :x="42 + i * 62" y="70" text-anchor="middle" font-size="30" font-family="'LXGW WenKai', serif" class="art-glyph">{{ col.value }}</text>
        <text :x="42 + i * 62" y="88" text-anchor="middle" font-size="10" class="art-accent">{{ col.element }}</text>
      </g>
    </svg>

    <!-- 紫微：十二宫 -->
    <svg v-else-if="art === 'ziwei'" viewBox="0 0 280 120">
      <g v-for="(palace, i) in ziweiPalaces" :key="palace">
        <rect class="art-cell" :x="12 + (i % 4) * 64" :y="10 + Math.floor(i / 4) * 34" width="54" height="26" rx="8" />
        <text :x="39 + (i % 4) * 64" :y="27 + Math.floor(i / 4) * 34" text-anchor="middle" font-size="12" font-family="'LXGW WenKai', serif" class="art-glyph-soft">{{ palace }}</text>
      </g>
    </svg>

    <!-- 梅花：本卦六爻 -->
    <svg v-else-if="art === 'meihua'" viewBox="0 0 280 120">
      <circle class="art-ring" cx="140" cy="60" r="54" stroke-width="1" stroke-dasharray="4 6" opacity="0.5" />
      <g v-for="(line, i) in meihuaLines" :key="`line-${i}`">
        <template v-if="line === 1">
          <rect class="art-line" x="100" :y="22 + i * 13" width="80" height="7" rx="3.5" opacity="0.84" />
        </template>
        <template v-else>
          <rect class="art-line" x="100" :y="22 + i * 13" width="34" height="7" rx="3.5" opacity="0.84" />
          <rect class="art-line accent" x="146" :y="22 + i * 13" width="34" height="7" rx="3.5" opacity="0.95" />
        </template>
      </g>
      <circle class="art-dot red" cx="236" cy="40" r="4" />
      <circle class="art-dot jade" cx="42" cy="78" r="4" />
    </svg>

    <!-- 奇门：九宫八门 -->
    <svg v-else-if="art === 'qimen'" viewBox="0 0 280 120">
      <path class="art-path" d="M 46 25 L 140 60 L 234 25" />
      <path class="art-path is-dim" d="M 46 95 L 140 60 L 234 95" />
      <g v-for="(cell, i) in qimenCells" :key="cell.label">
        <rect
          class="art-cell"
          :class="{ 'is-active': cell.active }"
          :x="46 + (i % 3) * 62"
          :y="7 + Math.floor(i / 3) * 36"
          width="56"
          height="30"
          rx="9"
        />
        <text
          :x="74 + (i % 3) * 62"
          :y="27 + Math.floor(i / 3) * 36"
          text-anchor="middle"
          font-size="14"
          font-family="'LXGW WenKai', serif"
          :class="cell.active ? 'art-glyph' : 'art-glyph-soft'"
        >{{ cell.label }}</text>
      </g>
      <circle class="art-dot red" cx="140" cy="60" r="3" />
    </svg>

    <!-- 大六壬：四课三传 -->
    <svg v-else-if="art === 'liuren'" viewBox="0 0 280 120">
      <g v-for="(lesson, i) in liurenLessons" :key="lesson">
        <rect class="art-cell" :x="10 + i * 41" y="12" width="34" height="88" rx="10" />
        <text :x="27 + i * 41" y="30" text-anchor="middle" font-size="11" class="art-label">{{ lesson }}</text>
        <line class="art-stroke" :x1="18 + i * 41" :x2="36 + i * 41" y1="54" y2="54" opacity="0.55" />
        <line class="art-stroke" :x1="18 + i * 41" :x2="36 + i * 41" y1="72" y2="72" opacity="0.35" />
      </g>
      <path class="art-path" d="M 213 24 C 232 24, 232 60, 246 60 C 232 60, 232 96, 213 96" />
      <g v-for="item in liurenTransmissions" :key="item.label">
        <circle class="art-cell" cx="210" :cy="item.y" r="12" />
        <text x="210" :y="item.y + 4" text-anchor="middle" font-size="12" font-family="'LXGW WenKai', serif" class="art-glyph">{{ item.label }}</text>
        <circle :class="`art-dot ${item.dot}`" cx="254" :cy="item.y" r="3.5" />
      </g>
      <line class="art-path is-dim" x1="210" y1="36" x2="210" y2="48" />
      <line class="art-path is-dim" x1="210" y1="72" x2="210" y2="84" />
    </svg>

    <!-- 相法观察：只读文字自述的七类信号 -->
    <svg v-else viewBox="0 0 280 120">
      <ellipse class="art-ring" cx="140" cy="60" rx="88" ry="46" stroke-width="1" stroke-dasharray="4 6" opacity="0.55" />
      <ellipse class="art-ring" cx="140" cy="60" rx="48" ry="26" stroke-width="1" opacity="0.35" />
      <circle v-for="(dot, i) in xiangfaDots" :key="i" :class="`art-dot ${dot.dot}`" :cx="dot.x" :cy="dot.y" r="4" />
      <text x="140" y="56" text-anchor="middle" font-size="20" font-family="'LXGW WenKai', serif" class="art-glyph">观行</text>
      <text x="140" y="74" text-anchor="middle" font-size="10" letter-spacing="2" class="art-label">不观相</text>
    </svg>
  </div>
</template>
