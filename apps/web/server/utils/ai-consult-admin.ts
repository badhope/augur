import { getDb, aiConsults, aiFeedbackReviews, readings, eq, desc } from '@augur/db'
import { decryptJson, hashIdentity } from './crypto'

/**
 * 管理后台 AI 会诊观测与反馈复盘（M4-01 / M5-03）。
 * 只在服务端解密并聚合计数/脱敏摘要：不返回出生信息、账号/访客标识、完整问题或完整回答。
 */
interface StoredPayload {
  messages?: unknown[]
  feedback?: Record<string, string>
  branches?: Record<string, unknown[]>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function messageText(message: unknown): string {
  if (!isRecord(message) || !Array.isArray(message.parts)) return ''
  return message.parts
    .filter((part) => isRecord(part) && part.type === 'text' && typeof part.text === 'string')
    .map((part) => String((part as { text: string }).text))
    .join('\n')
    .trim()
}

function messageModel(message: unknown): string | null {
  if (!isRecord(message) || !Array.isArray(message.parts)) return null
  for (let i = message.parts.length - 1; i >= 0; i -= 1) {
    const part = message.parts[i]
    if (isRecord(part) && part.type === 'data-consult-done' && isRecord(part.data)) {
      const model = part.data.model
      if (typeof model === 'string' && model) return model.split('/').pop() || model
      if (part.data.mode === 'local') return '本地规则整理'
    }
  }
  return null
}

/** 脱敏摘要：去掉出生/日期行、截断长度，只用于后台人工复盘 */
export function sanitizeFeedbackExcerpt(text: string, maxChars = 160): string {
  const cleaned = String(text ?? '')
    .split('\n')
    .filter((line) => !/^\s*(?:[-•]\s*)?(公历|农历|出生时间|出生日期|真太阳时)[：:]/.test(line))
    .join(' ')
    .replace(/\d{4}\s*[-/年]\s*\d{1,2}\s*[-/月]\s*\d{1,2}\s*日?/g, '（日期已隐去）')
    .replace(/\d{1,2}:\d{2}/g, '（时间已隐去）')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned.length > maxChars ? `${cleaned.slice(0, maxChars)}…` : cleaned
}

export function feedbackReviewId(readingId: string, messageId: string): string {
  return hashIdentity(`ai-feedback|${readingId}|${messageId}`)
}

export interface FeedbackReviewItem {
  readingId: string
  messageId: string
  questionExcerpt: string
  excerpt: string
  model: string | null
  feedback: 'down'
  updatedAt: string
  status: 'pending' | 'reviewed'
  reviewedAt: string | null
}

export interface AiConsultAdminStats {
  records: number
  messages: number
  turns: number
  branches: number
  feedbackUp: number
  feedbackDown: number
  totalBytes: number
  models: Record<string, number>
  lastUpdatedAt: string | null
  feedbackReviews: { pending: number; reviewed: number }
}

export function getAiConsultAdminSnapshot(limit = 40): {
  stats: AiConsultAdminStats
  feedbackReviews: FeedbackReviewItem[]
} {
  const db = getDb()
  const consults = db
    .select({
      readingId: aiConsults.readingId,
      payloadEnc: aiConsults.payloadEnc,
      updatedAt: aiConsults.updatedAt,
      question: readings.question,
    })
    .from(aiConsults)
    .innerJoin(readings, eq(readings.id, aiConsults.readingId))
    .orderBy(desc(aiConsults.updatedAt))
    .limit(300)
    .all()

  const stats: AiConsultAdminStats = {
    records: 0,
    messages: 0,
    turns: 0,
    branches: 0,
    feedbackUp: 0,
    feedbackDown: 0,
    totalBytes: 0,
    models: {},
    lastUpdatedAt: null,
    feedbackReviews: { pending: 0, reviewed: 0 },
  }
  let reviewMap = new Map<string, { status: 'pending' | 'reviewed'; reviewedAt: Date | null }>()
  try {
    const rows = db.select().from(aiFeedbackReviews).all()
    reviewMap = new Map(rows.map((row) => [feedbackReviewId(row.readingId, row.messageId), { status: row.status === 'reviewed' ? 'reviewed' : 'pending', reviewedAt: row.reviewedAt }]))
  } catch {
    /* 旧库容错 */
  }

  const items: FeedbackReviewItem[] = []
  for (const row of consults) {
    stats.records += 1
    stats.totalBytes += row.payloadEnc.length
    const updatedAt = row.updatedAt instanceof Date ? row.updatedAt.toISOString() : new Date(row.updatedAt).toISOString()
    if (!stats.lastUpdatedAt || updatedAt > stats.lastUpdatedAt) stats.lastUpdatedAt = updatedAt
    let payload: StoredPayload
    try {
      payload = decryptJson<StoredPayload>(row.payloadEnc)
    } catch {
      continue
    }
    const messages = Array.isArray(payload.messages) ? payload.messages : []
    stats.messages += messages.length
    for (const message of messages) {
      if (!isRecord(message)) continue
      if (message.role === 'assistant') {
        stats.turns += 1
        const model = messageModel(message)
        if (model) stats.models[model] = (stats.models[model] ?? 0) + 1
      }
    }
    const branches = isRecord(payload.branches) ? payload.branches : {}
    for (const value of Object.values(branches)) if (Array.isArray(value)) stats.branches += 1
    const feedback = isRecord(payload.feedback) ? payload.feedback : {}
    for (const value of Object.values(feedback)) {
      if (value === 'up') stats.feedbackUp += 1
      else if (value === 'down') stats.feedbackDown += 1
    }
    if (items.length >= limit) continue
    for (const message of messages) {
      if (!isRecord(message) || message.role !== 'assistant') continue
      const messageId = typeof message.id === 'string' ? message.id : ''
      if (!messageId || feedback[messageId] !== 'down') continue
      const reviewKey = feedbackReviewId(row.readingId, messageId)
      const review = reviewMap.get(reviewKey)
      items.push({
        readingId: row.readingId,
        messageId,
        questionExcerpt: sanitizeFeedbackExcerpt(row.question, 42),
        excerpt: sanitizeFeedbackExcerpt(messageText(message), 160),
        model: messageModel(message),
        feedback: 'down',
        updatedAt,
        status: review?.status ?? 'pending',
        reviewedAt: review?.reviewedAt ? review.reviewedAt.toISOString() : null,
      })
      if (items.length >= limit) break
    }
  }
  for (const item of items) {
    if (item.status === 'reviewed') stats.feedbackReviews.reviewed += 1
    else stats.feedbackReviews.pending += 1
  }
  return { stats, feedbackReviews: items }
}

export function setFeedbackReview(input: {
  readingId: string
  messageId: string
  status: 'pending' | 'reviewed'
}, reviewerId: string): { id: string; status: 'pending' | 'reviewed'; reviewedAt: string | null } {
  const db = getDb()
  const reading = db.select({ id: readings.id }).from(readings).where(eq(readings.id, input.readingId)).get()
  if (!reading) throw new Error('READING_NOT_FOUND')
  const id = feedbackReviewId(input.readingId, input.messageId)
  const now = new Date()
  const reviewedAt = input.status === 'reviewed' ? now : null
  const existing = db.select().from(aiFeedbackReviews).where(eq(aiFeedbackReviews.id, id)).get()
  if (existing) {
    db.update(aiFeedbackReviews)
      .set({ status: input.status, reviewedAt, reviewedBy: input.status === 'reviewed' ? reviewerId : null })
      .where(eq(aiFeedbackReviews.id, id))
      .run()
  } else {
    db.insert(aiFeedbackReviews)
      .values({
        id,
        readingId: input.readingId,
        messageId: input.messageId,
        status: input.status,
        reviewedAt,
        reviewedBy: input.status === 'reviewed' ? reviewerId : null,
      })
      .run()
  }
  return { id, status: input.status, reviewedAt: reviewedAt ? reviewedAt.toISOString() : null }
}
