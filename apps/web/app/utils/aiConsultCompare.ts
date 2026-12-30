/**
 * K2（吸收自自有项目 Badseed Compare）：双模型并排对照的纯函数与 SSE 解析。
 * 只负责把 /api/consult/ui 的 AI SDK UIMessage Stream 事件归并成可渲染状态；
 * 不写入当前会诊、不写服务端 ai_consults、不进入只读快照。
 */

export type CompareSideStatus = 'idle' | 'running' | 'done' | 'error' | 'stopped'

export interface ConsultCompareSideState {
  status: CompareSideStatus
  text: string
  model: string
  mode: string
  durationMs: number | null
  promptVersion: string
  tools: string[]
  error: string
}

export function createConsultCompareSide(): ConsultCompareSideState {
  return { status: 'idle', text: '', model: '', mode: '', durationMs: null, promptVersion: '', tools: [], error: '' }
}

/** 解析一行 SSE `data: ...`，非 data 行或非法 JSON 返回 null */
export function parseConsultSseDataLine(line: string): Record<string, unknown> | null {
  const trimmed = String(line ?? '').trim()
  if (!trimmed.startsWith('data:')) return null
  const payload = trimmed.slice(5).trim()
  if (!payload || payload === '[DONE]') return null
  try {
    const parsed = JSON.parse(payload) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** 把单个 UIMessage Stream 事件应用到对照侧状态（不可变，返回新对象） */
export function applyConsultCompareEvent(
  state: ConsultCompareSideState,
  event: Record<string, unknown>,
): ConsultCompareSideState {
  const type = String(event.type ?? '')
  const data = event.data && typeof event.data === 'object' ? (event.data as Record<string, unknown>) : {}
  if (type === 'text-delta') {
    const piece = String(event.delta ?? data.delta ?? event.textDelta ?? '')
    return piece ? { ...state, text: state.text + piece } : state
  }
  if (type === 'data-consult-reset') {
    return { ...state, text: '', error: '' }
  }
  if (type === 'data-consult-error') {
    const message = String(data.message ?? '会诊生成失败，请稍后重试。')
    return { ...state, error: message }
  }
  if (type === 'tool-input-available') {
    const name = String(event.toolName ?? data.toolName ?? '')
    if (!name || state.tools.includes(name)) return state
    return { ...state, tools: [...state.tools, name] }
  }
  if (type === 'data-consult-done') {
    const duration = Number(data.durationMs)
    return {
      ...state,
      model: String(data.model ?? state.model ?? ''),
      mode: String(data.mode ?? state.mode ?? ''),
      durationMs: Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : state.durationMs,
      promptVersion: String(data.promptVersion ?? state.promptVersion ?? ''),
    }
  }
  return state
}

/** 生成对照请求体：按侧别带唯一 messageId，防止两侧/多轮误触幂等窗口；不修改 baseBody */
export function buildConsultCompareRequest(
  baseBody: Record<string, unknown>,
  model: string,
  side: 'a' | 'b',
  nonce = Date.now(),
): Record<string, unknown> {
  const body: Record<string, unknown> = { ...baseBody }
  delete body.model
  delete body.messageId
  delete body.trigger
  delete body.attachments
  delete body.rewriteMode
  delete body.rewriteSource
  if (model) body.model = model
  body.messageId = `compare-${side}-${nonce}`
  body.trigger = 'submit-message'
  return body
}

/** 把非 2xx 响应体解析成中文可读错误（兼容 H3 错误包与普通 JSON） */
export function parseCompareHttpError(raw: string, status = 0): string {
  const text = String(raw ?? '').trim()
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as {
        message?: string
        statusMessage?: string
        data?: { message?: string }
        error?: { message?: string } | string
      }
      const nested = typeof parsed.error === 'object' && parsed.error ? parsed.error.message : ''
      const message = nested || parsed.data?.message || parsed.message || parsed.statusMessage
      if (message) return String(message).slice(0, 220)
    } catch {
      /* ignore */
    }
  }
  if (status === 429) return '请求过于频繁，请稍后再试。'
  return text ? text.slice(0, 220) : `请求失败${status ? `（HTTP ${status}）` : ''}`
}
