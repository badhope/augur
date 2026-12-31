import { getDb, aiConsults, aiConsultShares, aiFeedbackReviews, eq } from '@augur/db'
import { ReadingAiConsultSaveSchema, type ConsultFeedbackValue } from '@augur/shared'
import type { H3Event } from 'h3'
import { decryptJson, encryptJson } from './crypto'
import { apiFail, getVisitorId } from './response'
import { canShareReading, getOwnedReading } from './readings'

const MAX_AI_CONSULT_BYTES = 450_000
const MAX_BRANCH_GROUPS = 16
const MAX_BRANCH_VERSIONS = 8
const MAX_FEEDBACK_ENTRIES = 80

interface StoredAiConsult {
  messages: unknown[]
  feedback?: Record<string, ConsultFeedbackValue>
  branches?: Record<string, unknown[]>
}

/** 只保留合法的 up/down 反馈，最多 80 条（防御历史数据/异常 payload） */
export function sanitizeConsultFeedback(raw: unknown): Record<string, ConsultFeedbackValue> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, ConsultFeedbackValue> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (key.length === 0 || key.length > 160) continue
    if (value !== 'up' && value !== 'down') continue
    out[key] = value
    if (Object.keys(out).length >= MAX_FEEDBACK_ENTRIES) break
  }
  return out
}

/** 只保留结构合法的历史回答版本组（key=user 消息 id，每组最多 8 版、最多 16 组） */
export function sanitizeConsultBranches(raw: unknown): Record<string, unknown[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, unknown[]> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || key.length > 160 || !Array.isArray(value)) continue
    const versions = value
      .filter((item) => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
      .slice(-MAX_BRANCH_VERSIONS)
    if (!versions.length) continue
    out[key] = versions
    if (Object.keys(out).length >= MAX_BRANCH_GROUPS) break
  }
  return out
}

/** 读取当前报告保存的 AI 会诊对话、反馈与历史版本；无记录返回空数组/空对象，仅本人账号/访客/管理员可读 */
export async function getReadingAiConsult(
  event: H3Event,
  id: string,
): Promise<{
  messages: unknown[]
  feedback: Record<string, ConsultFeedbackValue>
  branches: Record<string, unknown[]>
  updatedAt: string | null
}> {
  const { row } = await getOwnedReading(event, id)
  const db = getDb()
  const record = db.select().from(aiConsults).where(eq(aiConsults.readingId, row.id)).get()
  if (!record) return { messages: [], feedback: {}, branches: {}, updatedAt: null }
  let payload: StoredAiConsult
  try {
    payload = decryptJson<StoredAiConsult>(record.payloadEnc)
  } catch {
    apiFail(500, 'DECRYPT_FAILED', 'AI 会诊记录无法解密，请检查 AUGUR_ENCRYPTION_KEY 是否变更')
  }
  const messages = Array.isArray(payload.messages) ? payload.messages : []
  const feedback = sanitizeConsultFeedback(payload.feedback)
  const branches = sanitizeConsultBranches(payload.branches)
  return { messages, feedback, branches, updatedAt: record.updatedAt.toISOString() }
}

/** 保存/覆盖当前报告的 AI 会诊多轮对话与反馈；仅可写本人报告，加密落库 */
export async function saveReadingAiConsult(
  event: H3Event,
  id: string,
  raw: { messages: unknown[]; feedback?: unknown; branches?: unknown },
): Promise<{ saved: boolean; count: number; feedbackCount: number; branchCount: number; updatedAt: string }> {
  const { row, user } = await getOwnedReading(event, id)
  const visitorId = getVisitorId(event)
  if (!canShareReading(row, user, visitorId)) {
    apiFail(403, 'READING_READONLY', '这份报告只读，不能保存 AI 会诊记录')
  }
  const parsed = ReadingAiConsultSaveSchema.safeParse({
    messages: raw.messages,
    feedback: raw.feedback,
    branches: raw.branches,
  })
  if (!parsed.success) {
    apiFail(400, 'INVALID_INPUT', parsed.error.issues[0]?.message ?? 'AI 会诊记录格式不正确')
  }
  const feedback = sanitizeConsultFeedback(parsed.data.feedback)
  const branches = sanitizeConsultBranches(parsed.data.branches)
  let serialized: string
  try {
    serialized = JSON.stringify({ messages: parsed.data.messages, feedback, branches })
  } catch {
    apiFail(400, 'INVALID_INPUT', 'AI 会诊记录无法序列化')
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_AI_CONSULT_BYTES) {
    apiFail(413, 'AI_CONSULT_TOO_LARGE', 'AI 会诊记录过大，无法保存到云端')
  }
  const payloadEnc = encryptJson({ messages: parsed.data.messages, feedback, branches } satisfies StoredAiConsult)
  const db = getDb()
  const now = new Date()
  // 以 readingId 主键原子 upsert，避免多个标签页/请求同时首次保存时撞主键
  db.insert(aiConsults)
    .values({ readingId: row.id, visitorId, userId: user?.id ?? null, payloadEnc, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: aiConsults.readingId,
      set: { payloadEnc, visitorId, userId: user?.id ?? null, updatedAt: now },
    })
    .run()
  return {
    saved: true,
    count: parsed.data.messages.length,
    feedbackCount: Object.keys(feedback).length,
    branchCount: Object.keys(branches).length,
    updatedAt: now.toISOString(),
  }
}


/** 清空当前报告的 AI 会诊记录（消息/反馈/分支）并撤销其只读快照；仅本人账号/当前访客可操作 */
export async function deleteReadingAiConsult(
  event: H3Event,
  id: string,
): Promise<{ deleted: boolean; revokedShares: number }> {
  const { row, user } = await getOwnedReading(event, id)
  const visitorId = getVisitorId(event)
  if (!canShareReading(row, user, visitorId)) {
    apiFail(403, 'READING_READONLY', '这份报告只读，不能清空 AI 会诊记录')
  }
  const db = getDb()
  // 清空会诊、撤销分享与反馈复盘放在同一事务，避免中途失败留下半清理状态
  const result = db.transaction((tx) => {
    const existing = tx.select({ readingId: aiConsults.readingId }).from(aiConsults).where(eq(aiConsults.readingId, row.id)).get()
    if (existing) tx.delete(aiConsults).where(eq(aiConsults.readingId, row.id)).run()
    const shareResult = tx.delete(aiConsultShares).where(eq(aiConsultShares.readingId, row.id)).run()
    tx.delete(aiFeedbackReviews).where(eq(aiFeedbackReviews.readingId, row.id)).run()
    return { hadConsult: Boolean(existing), revokedShares: Number((shareResult as { changes?: number }).changes ?? 0) }
  })
  return { deleted: result.hadConsult || result.revokedShares > 0, revokedShares: result.revokedShares }
}
