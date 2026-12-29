/** AI 会诊工具名中文映射（Mastra tool key 与对外 tool id 两组都兼容） */
export const CONSULT_TOOL_LABELS: Record<string, string> = {
  'calculate-bazi': '复核子平八字',
  baziTool: '复核子平八字',
  'calculate-ziwei': '复核紫微斗数',
  ziweiTool: '复核紫微斗数',
  'calculate-meihua': '复核梅花卦',
  meihuaTool: '复核梅花卦',
  'search-classics': '查阅古籍原文',
  corpusTool: '查阅古籍原文',
}

export function consultToolLabel(name: string): string {
  if (!name) return '调用工具'
  return CONSULT_TOOL_LABELS[name] ?? `调用 ${name}`
}

/** DefaultChatTransport 在非 2xx 时把响应文本塞进 Error.message，这里解析 Augur 标准错误包 */
export function parseConsultError(raw: string | null | undefined, fallback = 'AI 会诊暂时不可用，两位先生的确定性会诊仍可继续阅读。'): string {
  const text = String(raw ?? '').trim()
  if (!text) return fallback
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as { data?: { message?: string }; message?: string; code?: string }
      const message = parsed?.data?.message || parsed?.message
      if (message) return message
    } catch {
      /* 保留原文 */
    }
  }
  return text.length > 220 ? `${text.slice(0, 220)}…` : text
}

/** 把 UIMessage.parts 里最后一个 reset 之前的旧尝试过滤掉，避免回退模型时旧文本残留 */
export function sliceConsultPartsAfterReset<T extends { type: string }>(parts: T[]): T[] {
  let start = 0
  parts.forEach((part, index) => {
    if (part.type === 'data-consult-reset') start = index + 1
  })
  return parts.slice(start)
}
