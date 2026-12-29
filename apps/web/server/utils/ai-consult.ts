import { getDb, aiConsults, eq } from '@augur/db'
import { ReadingAiConsultSaveSchema } from '@augur/shared'
import type { H3Event } from 'h3'
import { decryptJson, encryptJson } from './crypto'
import { apiFail, getVisitorId } from './response'
import { canShareReading, getOwnedReading } from './readings'

const MAX_AI_CONSULT_BYTES = 300_000

interface StoredAiConsult {
  messages: unknown[]
}

/** 读取当前报告保存的 AI 会诊对话；无记录返回空数组，仅本人账号/访客/管理员可读 */
export async function getReadingAiConsult(event: H3Event, id: string): Promise<{ messages: unknown[]; updatedAt: string | null }> {
  const { row } = await getOwnedReading(event, id)
  const db = getDb()
  const record = db.select().from(aiConsults).where(eq(aiConsults.readingId, row.id)).get()
  if (!record) return { messages: [], updatedAt: null }
  let payload: StoredAiConsult
  try {
    payload = decryptJson<StoredAiConsult>(record.payloadEnc)
  } catch {
    apiFail(500, 'DECRYPT_FAILED', 'AI 会诊记录无法解密，请检查 AUGUR_ENCRYPTION_KEY 是否变更')
  }
  const messages = Array.isArray(payload.messages) ? payload.messages : []
  return { messages, updatedAt: record.updatedAt.toISOString() }
}

/** 保存/覆盖当前报告的 AI 会诊多轮对话；仅可写本人报告，加密落库 */
export async function saveReadingAiConsult(
  event: H3Event,
  id: string,
  rawMessages: unknown[],
): Promise<{ saved: boolean; count: number; updatedAt: string }> {
  const { row, user } = await getOwnedReading(event, id)
  const visitorId = getVisitorId(event)
  if (!canShareReading(row, user, visitorId)) {
    apiFail(403, 'READING_READONLY', '这份报告只读，不能保存 AI 会诊记录')
  }
  const parsed = ReadingAiConsultSaveSchema.safeParse({ messages: rawMessages })
  if (!parsed.success) {
    apiFail(400, 'INVALID_INPUT', parsed.error.issues[0]?.message ?? 'AI 会诊记录格式不正确')
  }
  let serialized: string
  try {
    serialized = JSON.stringify(parsed.data.messages)
  } catch {
    apiFail(400, 'INVALID_INPUT', 'AI 会诊记录无法序列化')
  }
  if (serialized.length > MAX_AI_CONSULT_BYTES) {
    apiFail(413, 'AI_CONSULT_TOO_LARGE', 'AI 会诊记录过大，无法保存到云端')
  }
  const payloadEnc = encryptJson({ messages: parsed.data.messages } satisfies StoredAiConsult)
  const db = getDb()
  const now = new Date()
  const existing = db.select({ readingId: aiConsults.readingId }).from(aiConsults).where(eq(aiConsults.readingId, row.id)).get()
  if (existing) {
    db.update(aiConsults)
      .set({ payloadEnc, visitorId, userId: user?.id ?? null, updatedAt: now })
      .where(eq(aiConsults.readingId, row.id))
      .run()
  } else {
    db.insert(aiConsults)
      .values({ readingId: row.id, visitorId, userId: user?.id ?? null, payloadEnc, createdAt: now, updatedAt: now })
      .run()
  }
  return { saved: true, count: parsed.data.messages.length, updatedAt: now.toISOString() }
}
