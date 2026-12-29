<script setup lang="ts">
import type { ReportPosterModel } from '~/utils/reportPoster'

const props = defineProps<{
  model: ReportPosterModel
}>()

const hasMasters = computed(() => props.model.masters.length > 0)
const hasClaims = computed(() => props.model.claims.length > 0)
const hasCitations = computed(() => props.model.citations.length > 0)
</script>

<template>
  <div class="poster-doc p-report-doc">
    <div class="p-poster-stars" aria-hidden="true"></div>
    <div class="p-report-sun" aria-hidden="true"></div>
    <div class="p-content">
      <header class="p-doc-head">
        <div class="p-brand">
          <span class="p-seal">A</span>
          <span>
            <span class="p-brand-name">AUGUR</span>
            <span class="p-brand-sub">观兆问事</span>
          </span>
        </div>
        <span class="p-head-pill">脱敏长图 · 问事报告</span>
      </header>

      <div class="p-tag-row">
        <span class="p-tag">{{ model.domainText }}</span>
        <span v-if="hasMasters" class="p-tag is-red">两师会诊</span>
        <span class="p-tag is-jade">本地确定性计算</span>
      </div>

      <h1 class="p-report-title">{{ model.question }}</h1>
      <p class="p-meta-line">
        {{ model.dateText }}<template v-if="model.ganzhiText"> · {{ model.ganzhiText }}</template>
      </p>
      <p v-if="model.notice" class="p-notice-line">{{ model.notice }}</p>

      <section v-if="model.facts.length" class="p-section">
        <div class="p-section-head">
          <span class="p-section-no">01</span>
          <h2 class="p-section-title">盘面速览</h2>
        </div>
        <p class="p-section-sub">只看确定性计算与已核对事实，不先下结论。</p>
        <div v-for="(fact, index) in model.facts" :key="index" class="p-fact-card">
          <span class="p-fact-label">{{ fact.label }}</span>
          <p class="p-fact-text">{{ fact.summary }}</p>
        </div>
      </section>

      <section v-if="hasMasters" class="p-section">
        <div class="p-section-head">
          <span class="p-section-no">02</span>
          <h2 class="p-section-title">两师会诊</h2>
        </div>
        <p class="p-section-sub">各门派独立起盘与解读，保留分歧，不做平均。</p>
        <article
          v-for="master in model.masters"
          :key="master.id"
          class="p-master-card"
          :class="`p-master-${master.classKey}`"
        >
          <span class="p-master-bar" aria-hidden="true"></span>
          <header class="p-master-head">
            <div class="p-master-id">
              <span class="p-master-glyph">{{ master.glyph }}</span>
              <div>
                <h3 class="p-master-name">{{ master.name }} · {{ master.orderLabel }}师</h3>
                <p class="p-master-school">{{ master.school }} · {{ master.title }}</p>
              </div>
            </div>
            <span class="p-master-badge">本门独立解读</span>
          </header>
          <p v-if="master.fallbackReason" class="p-fallback">{{ master.fallbackReason }}</p>
          <template v-if="master.duan.length">
            <p class="p-sub-label">断卦 · 命理直断</p>
            <p v-for="(line, index) in master.duan" :key="index" class="p-body-p">{{ line }}</p>
          </template>
          <div v-if="master.xing.length" class="p-advice-box">
            <p class="p-advice-label">行 · 趋避建议</p>
            <p v-for="(line, index) in master.xing" :key="index" class="p-body-p">{{ line }}</p>
          </div>
        </article>
      </section>

      <section v-if="hasClaims" class="p-section">
        <div class="p-section-head">
          <span class="p-section-no">03</span>
          <h2 class="p-section-title">可验证断言</h2>
        </div>
        <p class="p-section-sub">写下来，才能回填应验。</p>
        <article v-for="claim in model.claims" :key="claim.id" class="p-claim-card">
          <div class="p-claim-head">
            <span
              class="p-status-pill"
              :class="{ 'is-hit': claim.status === 'hit', 'is-miss': claim.status === 'miss' }"
            >{{ claim.statusLabel }}</span>
            <span class="p-claim-meta">{{ claim.masterName }} · {{ claim.school }} · {{ claim.due }}</span>
          </div>
          <p class="p-claim-text">{{ claim.text }}</p>
        </article>
      </section>

      <section v-if="hasCitations" class="p-section">
        <div class="p-section-head">
          <span class="p-section-no">04</span>
          <h2 class="p-section-title">古籍引文与核验</h2>
        </div>
        <p class="p-section-sub">引文均来自站内已校对典籍，可在典籍阅览室回查原文。</p>
        <article v-for="(citation, index) in model.citations" :key="index" class="p-cite-card">
          <div class="p-cite-head">
            <span class="p-cite-book">{{ citation.book }}<template v-if="citation.loc"> · {{ citation.loc }}</template></span>
            <span class="p-cite-meta">{{ citation.masterName }} 引 · 原文已核</span>
          </div>
          <p class="p-cite-text">{{ citation.text }}</p>
        </article>
      </section>

      <footer class="p-footer">
        <p class="p-footer-tagline">{{ model.tagline }}</p>
        <p class="p-footer-brand">AUGUR · 观象问事 · {{ model.siteHost }}</p>
        <p v-if="model.shareLine" class="p-footer-line p-footer-link">{{ model.shareLine }}</p>
        <p v-else class="p-footer-line">古籍原文与完整报告回查：{{ model.siteHost }}</p>
        <p class="p-footer-line">{{ model.disclaimer }}</p>
        <p class="p-footer-note">{{ model.sanitizedNote }}</p>
      </footer>
    </div>
  </div>
</template>