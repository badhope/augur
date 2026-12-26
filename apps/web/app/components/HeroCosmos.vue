<template>
  <div
    ref="rootRef"
    class="hero-cosmos"
    :class="{ 'is-3d-ready': threeReady, 'is-3d-fallback': fallback }"
    aria-hidden="true"
  >
    <component
      :is="Scene3D"
      v-if="show3d && Scene3D"
      @ready="on3dReady"
      @unavailable="on3dUnavailable"
    />
    <picture v-else-if="fallback" class="hero-cosmos__fallback">
      <source
        type="image/avif"
        srcset="/images/hero-3d-fallback-960.avif 960w, /images/hero-3d-fallback.avif 1600w"
        sizes="(max-width: 980px) 100vw, 72vw"
      />
      <source
        type="image/webp"
        srcset="/images/hero-3d-fallback-960.webp 960w, /images/hero-3d-fallback.webp 1600w"
        sizes="(max-width: 980px) 100vw, 72vw"
      />
      <img
        class="hero-cosmos__fallback-img"
        src="/images/hero-3d-fallback.webp"
        width="1600"
        height="1040"
        alt=""
        decoding="async"
      />
    </picture>
    <div class="hero-cosmos__veil"></div>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'

const rootRef = ref<HTMLDivElement | null>(null)
const show3d = ref(false)
const threeReady = ref(false)
const fallback = ref(false)
const Scene3D = shallowRef<Component | null>(null)

let loadCancelled = false

function canUseWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')))
  } catch {
    return false
  }
}

function on3dReady() {
  threeReady.value = true
  fallback.value = false
}

function on3dUnavailable() {
  threeReady.value = false
  show3d.value = false
  Scene3D.value = null
  fallback.value = true
}

/**
 * 主视觉只保留这一套新的 WebGL 观星台场景：
 * - 不再先显示旧版静态海报，也不做新旧画面交叉淡入；
 * - 浏览器不支持 WebGL 或用户偏好减少动态时，回退到由新 3D 场景实拍生成的静态图；
 * - 正常情况下立即异步加载 Three 分包，就绪前仅显示同一套玄色星穹底色，加载完成后淡入新场景。
 */
onMounted(async () => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduceMotion || !canUseWebGL()) {
    fallback.value = true
    return
  }
  try {
    const mod = await import('./HeroCosmos3D.vue')
    if (loadCancelled) return
    Scene3D.value = mod.default
    show3d.value = true
  } catch {
    if (!loadCancelled) fallback.value = true
  }
})

onBeforeUnmount(() => {
  loadCancelled = true
})
</script>