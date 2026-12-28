/** 报告长图与笔记长图共享的 Canvas 字体、换行、圆角路径与导出工具 */

export const POSTER_FONT_SANS = '"Noto Sans SC", "Noto Sans CJK SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
export const POSTER_FONT_SERIF = '"Augur Kai", "Songti SC", "STSong", "Noto Serif CJK SC", "Noto Serif SC", serif'

const NO_LINE_START = '，。！？；：、）》】」』”’…,.!?;:)]}'

function fitWithEllipsis(line: string, maxWidth: number, measure: (text: string) => number): string {
  let trimmed = line
  while (trimmed.length > 1 && measure(`${trimmed}…`) > maxWidth) trimmed = trimmed.slice(0, -1)
  return `${trimmed}…`
}

/** 按像素宽度逐字换行（适配中文与英文混排），可限制行数并自动省略 */
export function wrapPosterText(
  text: string,
  maxWidth: number,
  measure: (text: string) => number,
  maxLines = 0,
): string[] {
  const normalized = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim()
  if (!normalized) return []
  const allLines: string[] = []
  for (const paragraph of normalized.split('\n')) {
    if (!paragraph.trim()) continue
    let line = ''
    for (const char of paragraph) {
      if (line && measure(line + char) > maxWidth && !NO_LINE_START.includes(char)) {
        allLines.push(line.trimEnd())
        line = char
      } else {
        line += char
      }
    }
    if (line.trim()) allLines.push(line.trimEnd())
  }
  if (maxLines > 0 && allLines.length > maxLines) {
    const clipped = allLines.slice(0, maxLines)
    clipped[maxLines - 1] = fitWithEllipsis(clipped[maxLines - 1] ?? '', maxWidth, measure)
    return clipped
  }
  return allLines
}

/** 圆角矩形路径：优先使用 Canvas 原生 roundRect，旧浏览器回退 arcTo */
export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, r)
    return
  }
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

export function canvasToPngBlob(canvas: HTMLCanvasElement, errorMessage = '长图生成失败：浏览器未能输出 PNG，请稍后重试'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error(errorMessage))
    }, 'image/png')
  })
}