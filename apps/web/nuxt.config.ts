export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      titleTemplate: '%s · Augur',
      title: 'Augur · 传统文化研究与问事会诊平台',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'color-scheme', content: 'light dark' },
        { name: 'theme-color', content: '#050812' },
        {
          name: 'description',
          content: 'Augur 是一个以确定性排盘为事实底座的传统文化研究与问事会诊平台：两师独立会诊、12 部古籍原文可核、应验簿长期校准。',
        },
        { name: 'format-detection', content: 'telephone=no' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      ],
      script: [
        {
          key: 'augur-theme-init',
          innerHTML:
            "(function(){try{var t=localStorage.getItem('augur-theme');if(t!=='light'&&t!=='dark')t='light';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.dataset.theme='light';}})();",
        },
      ],
    },
  },
  runtimeConfig: {
    public: {
      siteName: 'Augur',
      siteTagline: '先算事实，再谈选择',
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://augur.badhope.top',
    },
  },
  modules: ['vue-sonner/nuxt'],
  experimental: {
    // 原生 View Transitions API：路由切换使用浏览器合成层的整页过渡
    viewTransition: true,
  },
  css: [
    '@fontsource/lxgw-wenkai/latin-400.css',
    '@fontsource/lxgw-wenkai/extra-400.css',
    '~/assets/css/main.css',
    '~/assets/css/report.css',
    '~/assets/css/knowledge.css',
    '~/assets/css/reader.css',
    '~/assets/css/ai-consult-v2.css',
    '~/assets/css/day.css',
    '~/assets/css/nav.css',
    '~/assets/css/theme-dark.css',
    '~/assets/css/xuanqiong.css',
    '~/assets/css/light.css',
    '~/assets/css/modern.css',
    '~/assets/css/graph.css',
    '~/assets/css/poster-doc.css',
  ],
  routeRules: {
    // 公共内容页做 SWR 边缘缓存，降低源站 SSR 重复计算；个人页/报告/分享/后台不缓存
    '/': { swr: 60 },
    '/divine': { swr: 300 },
    '/chart': { swr: 300 },
    '/oracle': { swr: 300 },
    '/about': { swr: 3600 },
    '/masters': { swr: 60 },
    '/knowledge': { swr: 3600 },
    '/knowledge/**': { swr: 3600 },
    '/articles': { swr: 3600 },
    '/articles/**': { swr: 3600 },
    '/library': { swr: 1800 },
    // 我的笔记是登录后的私密页面，不能走公共 SWR 缓存（避免 SSR payload 跨用户复用）
    '/library/notes': { swr: false, headers: { 'cache-control': 'private, no-store' } },
    // 只读会诊快照页：私有缓存头 + 禁止索引，避免共享代理缓存
    '/consult/s/**': { swr: false, headers: { 'cache-control': 'private, no-store' } },
    '/library/**': { swr: 1800 },
    '/_nuxt/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
    '/images/**': { headers: { 'cache-control': 'public, max-age=604800, stale-while-revalidate=604800' } },
    '/fonts/**': { headers: { 'cache-control': 'public, max-age=2592000, stale-while-revalidate=604800' } },
    '/favicon.svg': { headers: { 'cache-control': 'public, max-age=86400, stale-while-revalidate=604800' } },
  },
  devServer: {
    host: '127.0.0.1',
    port: 3000,
  },
  vite: {
    optimizeDeps: {
      exclude: ['@augur/core', '@augur/shared', '@augur/db'],
    },
  },
  nitro: {
    // 构建期预压缩静态资源（br + gzip），由 Nitro 按 Accept-Encoding 直接返回
    compressPublicAssets: { gzip: true, brotli: true },
    experimental: {
      // 让 Nitro 只打包服务端实际用到的核心模块；better-sqlite3 作为原生模块外置
      asyncContext: true,
    },
    externals: {
      external: ['better-sqlite3'],
    },
  },
  typescript: {
    strict: true,
    typeCheck: false,
  },
})