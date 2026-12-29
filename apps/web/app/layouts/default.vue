<template>
  <div class="site-shell">
    <CelestialBackdrop />
    <SiteHeader />
    <ReadingProgress />
    <main class="site-main">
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