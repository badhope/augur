<script setup lang="ts">
import type { CompareResponse } from '~/utils/chartTypes'
import { formatWuxingDiff } from '~/utils/chartTimeline'

const props = defineProps<{ result: CompareResponse }>()

const baziResult = computed(() => (props.result.mode === 'bazi' ? props.result : null))
const ziweiResult = computed(() => (props.result.mode === 'ziwei' ? props.result : null))
const wuxingClass: Record<string, string> = { 金: 'wx-jin', 木: 'wx-mu', 水: 'wx-shui', 火: 'wx-huo', 土: 'wx-tu' }

function mutagenClass(type: string): string {
  return ({ 禄: 'lu', 权: 'quan', 科: 'ke', 忌: 'ji' } as Record<string, string>)[type] ?? 'other'
}

function starLine(names: string[], mutagenStars: Array<{ name: string; mutagen: string }> = []): string {
  if (!names.length) return '无主星'
  const mutagenMap = new Map(mutagenStars.map((item) => [item.name, item.mutagen]))
  return names.map((name) => (mutagenMap.has(name) ? `${name}化${mutagenMap.get(name)}` : name)).join(' · ')
}
</script>

<template>
  <div v-if="baziResult" class="compare-result">
    <div class="chart-result-head compare-head">
      <div>
        <p class="eyebrow">合盘对比 · 四柱结构</p>
        <h3>双盘并排，先看结构</h3>
        <p>只列日主五行、四柱十神、同柱地支关系与五行计数；不做合婚评分，也不替双方关系下结论。</p>
      </div>
      <span class="tag tag-gold">仅结构对照</span>
    </div>

    <div class="compare-people">
      <article class="compare-person-card a">
        <div class="compare-person-head">
          <span class="compare-seal">甲</span>
          <div>
            <strong>甲方</strong>
            <span>{{ baziResult.a.date }} {{ baziResult.a.time }}</span>
          </div>
        </div>
        <div class="compare-daymaster">
          <span>日主</span>
          <strong>{{ baziResult.a.dayMaster }}{{ baziResult.a.dayMasterWuxing }}</strong>
        </div>
        <div class="compare-pillars-line">{{ baziResult.a.pillars.map((pillar) => pillar.value).join(' · ') }}</div>
      </article>

      <div class="compare-mid">
        <span class="compare-mid-label">日主关系</span>
        <strong>{{ baziResult.compare.dayMaster.relation }}</strong>
        <em v-if="baziResult.compare.dayMaster.combine">{{ baziResult.compare.dayMaster.combine }}</em>
        <em v-else>天干无五合</em>
      </div>

      <article class="compare-person-card b">
        <div class="compare-person-head">
          <span class="compare-seal">乙</span>
          <div>
            <strong>乙方</strong>
            <span>{{ baziResult.b.date }} {{ baziResult.b.time }}</span>
          </div>
        </div>
        <div class="compare-daymaster">
          <span>日主</span>
          <strong>{{ baziResult.b.dayMaster }}{{ baziResult.b.dayMasterWuxing }}</strong>
        </div>
        <div class="compare-pillars-line">{{ baziResult.b.pillars.map((pillar) => pillar.value).join(' · ') }}</div>
      </article>
    </div>

    <div class="compare-summary">
      <p class="compare-subtitle">结构提要</p>
      <ul>
        <li v-for="(line, index) in baziResult.compare.summary" :key="index">{{ line }}</li>
      </ul>
      <p class="compare-disclaimer">{{ baziResult.compare.disclaimer }}</p>
    </div>

    <section class="compare-panel">
      <div class="compare-panel-head">
        <h4>四柱并排</h4>
        <span class="form-hint">十神按各盘日主计算 · 地支关系只比较同柱</span>
      </div>
      <div class="compare-pillars">
        <article v-for="row in baziResult.compare.rows" :key="row.label" class="compare-pillar-row">
          <div class="cp-label">
            <span>{{ row.label }}</span>
            <small class="cp-rel" :class="`rel-${row.branchRelationKind}`">{{ row.branchRelation }}</small>
          </div>
          <div class="cp-side cp-a">
            <em>甲</em>
            <strong>{{ row.aValue }}</strong>
            <small>{{ row.aShiShen }} · 藏干 {{ row.aHide || '—' }}</small>
          </div>
          <div class="cp-side cp-b">
            <em>乙</em>
            <strong>{{ row.bValue }}</strong>
            <small>{{ row.bShiShen }} · 藏干 {{ row.bHide || '—' }}</small>
          </div>
        </article>
      </div>
    </section>

    <section class="compare-panel">
      <div class="compare-panel-head">
        <h4>五行计数对照</h4>
        <span class="form-hint">同四柱页口径 · 差值 = 甲 − 乙 · 计数不等于吉凶</span>
      </div>
      <div v-for="wx in baziResult.compare.wuxing.order" :key="wx" class="compare-wx-row">
        <span class="compare-wx-name">{{ wx }}</span>
        <div class="compare-wx-bars">
          <div class="compare-wx-bar a">
            <i class="compare-wx-who">甲</i>
            <span class="compare-wx-track">
              <span
                class="compare-wx-fill"
                :class="wuxingClass[wx]"
                :style="{ width: `${((baziResult.compare.wuxing.a[wx] ?? 0) / baziResult.compare.wuxing.max) * 100}%` }"
              />
            </span>
            <b>{{ baziResult.compare.wuxing.a[wx] ?? 0 }}</b>
          </div>
          <div class="compare-wx-bar b">
            <i class="compare-wx-who">乙</i>
            <span class="compare-wx-track">
              <span
                class="compare-wx-fill"
                :class="wuxingClass[wx]"
                :style="{ width: `${((baziResult.compare.wuxing.b[wx] ?? 0) / baziResult.compare.wuxing.max) * 100}%` }"
              />
            </span>
            <b>{{ baziResult.compare.wuxing.b[wx] ?? 0 }}</b>
          </div>
        </div>
        <span class="compare-wx-diff" :class="{ zero: (baziResult.compare.wuxing.diff[wx] ?? 0) === 0 }">
          {{ formatWuxingDiff(baziResult.compare.wuxing.diff[wx] ?? 0) }}
        </span>
      </div>
    </section>

    <section class="compare-panel">
      <div class="compare-panel-head">
        <h4>天干十神并排</h4>
        <span class="form-hint">年 / 月 / 日 / 时四柱天干</span>
      </div>
      <div class="compare-tengods">
        <div class="compare-tengods-side a">
          <span class="compare-tengods-title">甲方</span>
          <div class="compare-god-chips">
            <span v-for="item in baziResult.compare.tenGods.a" :key="item.label" class="compare-god-chip">
              <small>{{ item.label }}</small>{{ item.value }}
            </span>
          </div>
        </div>
        <div class="compare-tengods-side b">
          <span class="compare-tengods-title">乙方</span>
          <div class="compare-god-chips">
            <span v-for="item in baziResult.compare.tenGods.b" :key="item.label" class="compare-god-chip">
              <small>{{ item.label }}</small>{{ item.value }}
            </span>
          </div>
        </div>
      </div>
    </section>
  </div>

  <div v-else-if="ziweiResult" class="compare-result">
    <div class="chart-result-head compare-head">
      <div>
        <p class="eyebrow">合盘对比 · 十二宫结构</p>
        <h3>两张命盘，并排对照</h3>
        <p>只列命宫、身宫、五行局、十二宫主星与四化落宫；不做合婚评分，也不替关系下结论。</p>
      </div>
      <span class="tag tag-gold">仅结构对照</span>
    </div>

    <div class="compare-people compare-people-ziwei">
      <article class="compare-person-card a">
        <div class="compare-person-head">
          <span class="compare-seal">甲</span>
          <div>
            <strong>甲方</strong>
            <span>{{ ziweiResult.a.solarDate }} {{ ziweiResult.a.timeName }}</span>
          </div>
        </div>
        <div class="compare-ziwei-facts">
          <span><small>五行局</small>{{ ziweiResult.compare.head.a.fiveElementsClass }}</span>
          <span><small>命宫</small>{{ ziweiResult.compare.head.a.soulPalace?.earthlyBranch || '—' }} · {{ starLine(ziweiResult.compare.head.a.soulPalace?.majorStars ?? [], ziweiResult.compare.head.a.soulPalace?.mutagenStars ?? []) }}</span>
          <span><small>身宫</small>{{ ziweiResult.compare.head.a.bodyPalace?.name || '—' }}</span>
          <span><small>命主 / 身主</small>{{ ziweiResult.compare.head.a.soul }} / {{ ziweiResult.compare.head.a.body }}</span>
        </div>
      </article>

      <div class="compare-mid">
        <span class="compare-mid-label">命宫主星</span>
        <strong>{{ ziweiResult.compare.head.sameSoulStars ? '相同' : '不同' }}</strong>
        <em>{{ ziweiResult.a.fiveElementsClass }} ↔ {{ ziweiResult.b.fiveElementsClass }}</em>
      </div>

      <article class="compare-person-card b">
        <div class="compare-person-head">
          <span class="compare-seal">乙</span>
          <div>
            <strong>乙方</strong>
            <span>{{ ziweiResult.b.solarDate }} {{ ziweiResult.b.timeName }}</span>
          </div>
        </div>
        <div class="compare-ziwei-facts">
          <span><small>五行局</small>{{ ziweiResult.compare.head.b.fiveElementsClass }}</span>
          <span><small>命宫</small>{{ ziweiResult.compare.head.b.soulPalace?.earthlyBranch || '—' }} · {{ starLine(ziweiResult.compare.head.b.soulPalace?.majorStars ?? [], ziweiResult.compare.head.b.soulPalace?.mutagenStars ?? []) }}</span>
          <span><small>身宫</small>{{ ziweiResult.compare.head.b.bodyPalace?.name || '—' }}</span>
          <span><small>命主 / 身主</small>{{ ziweiResult.compare.head.b.soul }} / {{ ziweiResult.compare.head.b.body }}</span>
        </div>
      </article>
    </div>

    <div class="compare-summary">
      <p class="compare-subtitle">结构提要</p>
      <ul>
        <li v-for="(line, index) in ziweiResult.compare.summary" :key="index">{{ line }}</li>
      </ul>
      <p class="compare-disclaimer">{{ ziweiResult.compare.disclaimer }}</p>
    </div>

    <section class="compare-panel">
      <div class="compare-panel-head">
        <h4>四化落宫对照</h4>
        <span class="form-hint">按年干四化 · 禄 / 权 / 科 / 忌</span>
      </div>
      <div class="compare-mutagen-grid">
        <div class="compare-mutagen-col">
          <span class="compare-tengods-title">甲方</span>
          <div class="compare-mutagen-list">
            <div v-for="item in ziweiResult.compare.head.a.mutagens" :key="`a-${item.type}-${item.star}`" class="compare-mutagen-row">
              <span class="mutagen-type" :class="`mutagen-${mutagenClass(item.type)}`">{{ item.type }}</span>
              <strong>{{ item.star }}</strong>
              <em>{{ item.palace }}</em>
            </div>
          </div>
        </div>
        <div class="compare-mutagen-col">
          <span class="compare-tengods-title">乙方</span>
          <div class="compare-mutagen-list">
            <div v-for="item in ziweiResult.compare.head.b.mutagens" :key="`b-${item.type}-${item.star}`" class="compare-mutagen-row">
              <span class="mutagen-type" :class="`mutagen-${mutagenClass(item.type)}`">{{ item.type }}</span>
              <strong>{{ item.star }}</strong>
              <em>{{ item.palace }}</em>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="compare-panel">
      <div class="compare-panel-head">
        <h4>十二宫主星并排</h4>
        <span class="form-hint">同宫位对照 · 仅列主星与四化</span>
      </div>
      <div class="compare-palaces">
        <article
          v-for="row in ziweiResult.compare.rows"
          :key="row.palace"
          class="compare-palace-row"
          :class="{ 'soul-row': row.isSoul, 'body-row': row.a.isBodyPalace || row.b.isBodyPalace }"
        >
          <div class="compare-palace-name">
            <strong>{{ row.palace }}</strong>
            <span v-if="row.isSoul">命宫</span>
            <span v-if="row.sameMajorStars" class="same-tag">同主星</span>
          </div>
          <div class="cp-side cp-a">
            <em>甲 · {{ row.a.ganZhi }}<template v-if="row.a.isBodyPalace"> · 身宫</template></em>
            <span class="compare-star-line">{{ starLine(row.a.majorStars, row.a.mutagenStars) }}</span>
          </div>
          <div class="cp-side cp-b">
            <em>乙 · {{ row.b.ganZhi }}<template v-if="row.b.isBodyPalace"> · 身宫</template></em>
            <span class="compare-star-line">{{ starLine(row.b.majorStars, row.b.mutagenStars) }}</span>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>
