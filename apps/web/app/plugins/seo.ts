/** 全站 SEO 默认值：canonical、OG 与 Twitter 卡片；各页仍可覆盖 title/description */
const DEFAULT_DESCRIPTION =
  'Augur 是以确定性排盘为事实底座的传统文化研究与问事会诊平台：两师独立会诊、12 部古籍原文可核、应验簿长期校准。'

export default defineNuxtPlugin(() => {
  const route = useRoute()
  const config = useRuntimeConfig()
  const base = String(config.public.siteUrl || '').replace(/\/+$/, '')

  const canonicalUrl = computed(() => {
    const path = route.path === '/' ? '/' : route.path.replace(/\/+$/, '')
    return `${base}${path}`
  })
  const isArticle = computed(() => route.path.startsWith('/articles/') || route.path.startsWith('/knowledge/'))
  const ogImage = computed(() => `${base}/images/og-cover.jpg`)

  useHead(() => ({
    link: [{ rel: 'canonical', href: canonicalUrl.value }],
    meta: [
      { property: 'og:site_name', content: 'Augur' },
      { property: 'og:locale', content: 'zh_CN' },
      { property: 'og:type', content: isArticle.value ? 'article' : 'website' },
      { property: 'og:url', content: canonicalUrl.value },
      { property: 'og:image', content: ogImage.value },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'Augur · 玄穹观星台：先算事实，再谈选择' },
      { property: 'og:description', content: DEFAULT_DESCRIPTION },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:image', content: ogImage.value },
    ],
  }))
})