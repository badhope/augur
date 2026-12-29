<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { AnimatePresence, Motion } from 'motion-v'
import type { ComponentPublicInstance } from 'vue'
import { isAdminUser } from '~/composables/useCurrentUser'
import { NAV_GROUPS, UTILITY_NAV, isNavItemActive } from '~/utils/navigation'

const route = useRoute()
const { user } = useCurrentUser()
const { open, closeDrawer } = useNavDrawer()
const { reminder: ledgerReminder, reminderCount: ledgerReminderCount } = useLedgerReminder()
const { isLight, toggleTheme } = useTheme()
const closeBtn = ref<HTMLButtonElement | null>(null)
const drawerRef = ref<ComponentPublicInstance | HTMLElement | null>(null)

let previousOverflow = ''
let previousFocus: HTMLElement | null = null

function drawerElement(): HTMLElement | null {
  const raw = drawerRef.value
  if (!raw) return null
  return raw instanceof HTMLElement ? raw : ((raw.$el as HTMLElement | null) ?? null)
}

function trapFocus(event: KeyboardEvent) {
  const root = drawerElement()
  if (!root) return
  const focusables = Array.from(
    root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
  ).filter((el) => el.offsetParent !== null)
  if (!focusables.length) return
  const first = focusables[0]!
  const last = focusables[focusables.length - 1]!
  const active = document.activeElement as HTMLElement | null
  if (event.shiftKey) {
    if (!active || active === first || !root.contains(active)) {
      event.preventDefault()
      last.focus()
    }
  } else if (!active || active === last || !root.contains(active)) {
    event.preventDefault()
    first.focus()
  }
}

function onKeydown(event: KeyboardEvent) {
  if (!open.value) return
  if (event.key === 'Escape') {
    closeDrawer()
    return
  }
  if (event.key === 'Tab') trapFocus(event)
}

watch(open, async (isOpen) => {
  if (typeof document === 'undefined') return
  if (isOpen) {
    previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    await nextTick()
    closeBtn.value?.focus()
  } else {
    document.body.style.overflow = previousOverflow
    if (previousFocus && previousFocus.isConnected) previousFocus.focus({ preventScroll: true })
    previousFocus = null
  }
})

watch(
  () => route.fullPath,
  () => {
    if (open.value) closeDrawer()
  },
)

useEventListener(document, 'keydown', onKeydown)
onBeforeUnmount(() => {
  if (typeof document !== 'undefined') document.body.style.overflow = previousOverflow
})

</script>

<template>
  <Teleport to="body">
    <AnimatePresence>
      <Motion
        v-if="open"
        key="drawer-layer"
        class="mobile-drawer-layer"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="{ duration: 0.2 }"
        @pointerdown.self="closeDrawer"
      >
        <Motion
          ref="drawerRef"
          as="aside"
          id="site-mobile-drawer"
          class="mobile-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="全站目录"
          :initial="{ x: '102%' }"
          :animate="{ x: '0%' }"
          :exit="{ x: '102%' }"
          :transition="{ type: 'spring', stiffness: 360, damping: 36, mass: 0.85 }"
          @pointerdown.stop
        >
            <header class="drawer-head">
              <NuxtLink to="/" class="brand" @click="closeDrawer">
                <span class="brand-seal">A</span>
                <span class="brand-text">
                  <span class="brand-name">Augur</span>
                  <span class="brand-sub">观兆问事</span>
                </span>
              </NuxtLink>
              <button ref="closeBtn" type="button" class="drawer-close" aria-label="关闭目录" @click="closeDrawer">
                <AugurIcon name="close" />
              </button>
            </header>

            <div class="drawer-scroll">
              <p class="drawer-intro">四组目录，从问一件事到翻回原文。</p>

              <section v-for="group in NAV_GROUPS" :key="group.id" class="drawer-group">
                <div class="drawer-group-head">
                  <span class="drawer-group-glyph">{{ group.glyph }}</span>
                  <div>
                    <h2>{{ group.label }}</h2>
                    <p>{{ group.tagline }}</p>
                  </div>
                </div>
                <div class="drawer-links">
                  <NuxtLink
                    v-for="item in group.items"
                    :key="item.id"
                    :to="item.to"
                    class="drawer-link"
                    :class="{ active: isNavItemActive(item, route.path, route.query) }"
                    @click="closeDrawer"
                  >
                    <span class="drawer-link-glyph">{{ item.glyph }}</span>
                    <span class="drawer-link-copy">
                      <strong>
                        {{ item.label }}
                        <em v-if="item.id === 'ledger' && ledgerReminderCount > 0" class="drawer-reminder-pill">
                          {{ ledgerReminder.overdue > 0 ? `${ledgerReminder.overdue} 条已逾期` : `${ledgerReminder.dueSoon} 条近 7 天到期` }}
                        </em>
                      </strong>
                      <span>{{ item.desc }}</span>
                    </span>
                    <AugurIcon name="arrow" class="drawer-link-arrow" />
                  </NuxtLink>
                </div>
              </section>

              <section class="drawer-group drawer-group-utility">
                <div class="drawer-group-head">
                  <span class="drawer-group-glyph">我</span>
                  <div>
                    <h2>我的</h2>
                    <p>记录、档案与站点说明</p>
                  </div>
                </div>
                <div class="drawer-links">
                  <NuxtLink
                    v-for="item in UTILITY_NAV"
                    :key="item.id"
                    :to="item.to"
                    class="drawer-link drawer-link-compact"
                    :class="{ active: route.path === item.to }"
                    @click="closeDrawer"
                  >
                    <span class="drawer-link-glyph">{{ item.glyph }}</span>
                    <span class="drawer-link-copy">
                      <strong>{{ item.label }}</strong>
                      <span>{{ item.desc }}</span>
                    </span>
                    <AugurIcon name="arrow" class="drawer-link-arrow" />
                  </NuxtLink>
                  <NuxtLink
                    v-if="isAdminUser(user)"
                    to="/admin"
                    class="drawer-link drawer-link-compact"
                    @click="closeDrawer"
                  >
                    <span class="drawer-link-glyph">管</span>
                    <span class="drawer-link-copy">
                      <strong>运营后台</strong>
                      <span>用户、角色与运行观测</span>
                    </span>
                    <AugurIcon name="arrow" class="drawer-link-arrow" />
                  </NuxtLink>
                </div>
              </section>
            </div>

            <footer class="drawer-foot">
              <button type="button" class="drawer-theme-toggle" :aria-pressed="isLight" @click="toggleTheme()">
                <AugurIcon :name="isLight ? 'moon' : 'sun'" />
                <span>{{ isLight ? '切换到暗色 · 玄穹观星台' : '切换到亮色 · 宣纸青岚' }}</span>
              </button>
              <template v-if="user">
                <NuxtLink to="/me" class="drawer-user" @click="closeDrawer">
                  <span class="user-avatar">{{ user.name.slice(0, 1) }}</span>
                  <span>
                    <strong>{{ user.name }}</strong>
                    <small>进入我的档案</small>
                  </span>
                </NuxtLink>
              </template>
              <template v-else>
                <div class="drawer-auth">
                  <NuxtLink to="/login" class="btn btn-outline btn-sm" @click="closeDrawer">登录</NuxtLink>
                  <NuxtLink to="/login?mode=register" class="btn btn-primary btn-sm" @click="closeDrawer">注册</NuxtLink>
                </div>
              </template>
            </footer>
        </Motion>
      </Motion>
    </AnimatePresence>
  </Teleport>
</template>