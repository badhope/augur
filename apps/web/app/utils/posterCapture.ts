import lxgwWenKaiUrl from '@fontsource/lxgw-wenkai/files/lxgw-wenkai-extra-400-normal.woff2?url'

export interface RenderedPoster {
  blob: Blob
  width: number
  height: number
}

export const POSTER_WIDTH = 1080

let fontCssPromise: Promise<string> | null = null

/** 提前把本地楷体内嵌为 data URL，避免每次导出都重复扫描样式表与下载字体 */
function posterFontCss(): Promise<string> {
  fontCssPromise ??= fetch(lxgwWenKaiUrl)
    .then((res) => {
      if (!res.ok) throw new Error('楷体字体加载失败')
      return res.blob()
    })
    .then((blob) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(`@font-face{font-family:'LXGW WenKai';src:url(${String(reader.result)}) format('woff2');font-weight:400 700;font-display:block;}`)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    }))
    .catch(() => '')
  return fontCssPromise
}

/**
 * 把离屏 DOM 长图节点导出为 PNG。
 * 布局交给浏览器 HTML/CSS，导出交给 `modern-screenshot`（DOM → SVG foreignObject → Canvas）。
 * `modern-screenshot` 按需动态加载，不进入首屏包。
 */
export async function capturePosterElement(el: HTMLElement): Promise<RenderedPoster> {
  if (typeof document === 'undefined') throw new Error('长图只能在浏览器中生成')
  if ('fonts' in document) await document.fonts.ready
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  const height = Math.ceil(el.getBoundingClientRect().height)
  if (!Number.isFinite(height) || height < 200) throw new Error('长图内容为空，生成失败')
  const [cssText, { domToBlob }] = await Promise.all([posterFontCss(), import('modern-screenshot')])
  const blob = await domToBlob(el, {
    width: POSTER_WIDTH,
    height,
    scale: 1,
    backgroundColor: '#050812',
    font: cssText ? { cssText } : undefined,
    timeout: 20_000,
  })
  if (!blob) throw new Error('浏览器未能输出长图，请稍后重试')
  return { blob, width: POSTER_WIDTH, height }
}