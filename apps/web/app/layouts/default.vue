<template>
  <div class="site-shell">
    <a href="#main-content" class="skip-link">跳到主要内容</a>
    <CelestialBackdrop />
    <SiteHeader />
    <ReadingProgress />
    <main id="main-content" class="site-main" tabindex="-1">
      <ChannelBar />
      <slot />
    </main>
    <SiteFooter />
    <MobileNav />
    <MobileDrawer />
    <CommandPalette />
    <BackToTop />
  </div>
</template>