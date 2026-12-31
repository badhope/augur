import { getDb, aiConsultShares, aiConsults, eq, desc } from '@augur/db'
import { buildConsultSummary } from '@augur/shared'
import type { H3Event } from 'h3'
import { decryptJson, encryptJson, newId } from './crypto'
import { apiFail, getVisitorId } from './response'
import { canShareReading, getOwnedReading } from './readings'

/**
 * AI 会诊只读快照分享（复用自自有项目 Badseed 的会话分享设计：独立令牌、TTL、可撤销、公开只读，
 * 按 Augur 加密存储与脱敏边界重写，不复制站外代码）。
 */
export interface ConsultSnapshotTool {
  name: string
  label: string
  state: string
}

export interface ConsultSnapshotEvidence {
  mode?: string
  evidence?: {
    facts?: Array<{ title?: string; summary?: string }>
    passages?: Array<{ book?: string; loc?: string; text?: string }>
  }
  budget?: {
    totalChars?: number
    estimatedTokens?: number
    historyCompressed?: boolean
    truncated?: boolean
  } | null
  promptVersion?: string
}

export interface ConsultSnapshotTurn {
  role: 'user' | 'assistant'
  text: string
  meta?: {
    mode?: string
    model?: string | null
    durationMs?: number
    passageCount?: number
    fallbackUsed?: boolean
    promptVersion?: string
    rewriteMode?: string
  }
  tools?: ConsultSnapshotTool[]
  evidence?: ConsultSnapshotEvidence
}

export interface ConsultSnapshot {
  version: 1
  question: string
  createdAt: string
  includeEvidence: boolean
  summary?: { title: string; tags: string[] }
  turns: ConsultSnapshotTurn[]
}

export interface AiConsultShareView {
  id: string
  path: string
  createdAt: string
  expiresAt: string | null
}

const MAX_SNAPSHOT_BYTES = 200_000
const TOOL_LABELS: Record<string, string> = {
  'calculate-bazi': '复核子平八字',
  'calculate-ziwei': '复核紫微斗数',
  'calculate-meihua': '复核梅花卦',
  'calculate-qimen': '复核奇门局',
  'calculate-liuren': '复核大六壬课',
  'calculate-xiangfa': '复核文字观察',
  'search-classics': '查阅古籍原文',
  baziTool: '复核子平八字',
  ziweiTool: '复核紫微斗数',
  meihuaTool: '复核梅花卦',
  qimenTool: '复核奇门局',
  liurenTool: '复核大六壬课',
  xiangfaTool: '复核文字观察',
  corpusTool: '查阅古籍原文',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function textFromParts(parts: unknown[]): string {
  return parts
    .filter(
      (part): part is { type: 'text'; text: string } =>
        isRecord(part) && part.type === 'text' && typeof part.text === 'string',
    )
    .map((part) => part.text)
    .join('\n')
    .trim()
}

function doneMeta(parts: unknown[]): ConsultSnapshotTurn['meta'] | undefined {
  const part = [...parts].reverse().find((item) => isRecord(item) && item.type === 'data-consult-done')
  if (!isRecord(part) || !isRecord(part.data)) return undefined
  const data = part.data
  const meta: NonNullable<ConsultSnapshotTurn['meta']> = {}
  if (typeof data.mode === 'string') meta.mode = data.mode.slice(0, 40)
  if (typeof data.model === 'string' && data.model) meta.model = data.model.slice(0, 120)
  else if (data.model === null) meta.model = null
  if (typeof data.durationMs === 'number' && Number.isFinite(data.durationMs)) meta.durationMs = Math.max(0, Math.round(data.durationMs))
  if (typeof data.passageCount === 'number' && Number.isFinite(data.passageCount)) meta.passageCount = Math.max(0, Math.round(data.passageCount))
  if (data.fallbackUsed === true) meta.fallbackUsed = true
  if (typeof data.promptVersion === 'string' && data.promptVersion) meta.promptVersion = data.promptVersion.slice(0, 20)
  if (typeof data.rewriteMode === 'string' && data.rewriteMode) meta.rewriteMode = data.rewriteMode.slice(0, 20)
  return Object.keys(meta).length ? meta : undefined
}

function toolsFromParts(parts: unknown[]): ConsultSnapshotTool[] {
  const out: ConsultSnapshotTool[] = []
  for (const part of parts) {
    if (!isRecord(part)) continue
    const type = String(part.type ?? '')
    if (!type.startsWith('tool-') && !type.startsWith('tool')) continue
    let name = typeof part.toolName === 'string' ? part.toolName : ''
    if (!name && type.startsWith('tool-')) name = type.slice(5)
    if (!name) name = 'tool'
    name = name.replace(/^tool[-_]?/i, '') || 'tool'
    const state = String(part.state ?? 'output-available').slice(0, 40)
    // 只保留工具名/状态，不带 input/output，避免出生日期等参数进入公开快照
    out.push({ name: name.slice(0, 80), label: TOOL_LABELS[name] ?? `调用 ${name.slice(0, 40)}`, state })
    if (out.length >= 12) break
  }
  return out
}

function evidenceFromParts(parts: unknown[], includeEvidence: boolean): ConsultSnapshotEvidence | undefined {
  if (!includeEvidence) return undefined
  const part = [...parts].reverse().find((item) => isRecord(item) && item.type === 'data-consult-evidence')
  if (!isRecord(part) || !isRecord(part.data)) return undefined
  const data = part.data as { mode?: unknown; evidence?: unknown; budget?: unknown }
  const ev = isRecord(data.evidence) ? data.evidence : {}
  const facts = Array.isArray(ev.facts)
    ? ev.facts
        .filter(isRecord)
        .slice(0, 6)
        .map((fact) => ({ title: String(fact.title ?? '').slice(0, 80), summary: String(fact.summary ?? '').slice(0, 500) }))
    : []
  const passages = Array.isArray(ev.passages)
    ? ev.passages
        .filter(isRecord)
        .slice(0, 6)
        .map((passage) => ({
          book: String(passage.book ?? '').slice(0, 80),
          loc: String(passage.loc ?? '').slice(0, 100),
          text: String(passage.text ?? '').slice(0, 800),
        }))
    : []
  const budget = isRecord(data.budget)
    ? {
        totalChars: Number(data.budget.totalChars ?? 0) || 0,
        estimatedTokens: Number(data.budget.estimatedTokens ?? 0) || 0,
      }
    : null
  // 刻意不包含 masters 摘要（其中可能含公历生日）、原始问题、context、history 等私密内容
  return {
    ...(typeof data.mode === 'string' ? { mode: data.mode.slice(0, 40) } : {}),
    evidence: { facts, passages },
    budget,
    ...(typeof (data as { promptVersion?: unknown }).promptVersion === 'string'
      ? { promptVersion: String((data as { promptVersion?: string }).promptVersion).slice(0, 20) }
      : {}),
  }
}

/**
 * 从已保存的 UIMessage[] 构建公开只读快照：
 * - 只取当前选中的版本正文、轮次、模型名/耗时、工具名与状态；
 * - 默认不含证据；显式 includeEvidence 也仅带盘面事实/古籍片段/预算，不带两师生辰摘要、上下文与工具参数；
 * - 不含反馈、分支历史、用户/访客 id、出生日期。
 */
export function buildConsultSnapshot(
  messages: unknown[],
  question: string,
  includeEvidence = false,
  domain?: string,
): ConsultSnapshot {
  const cleanQuestion = String(question ?? '').trim().slice(0, 4000)
  const turns: ConsultSnapshotTurn[] = []
  let skippedInitial = false
  for (const raw of Array.isArray(messages) ? messages : []) {
    if (!isRecord(raw)) continue
    const role = raw.role
    if (role !== 'user' && role !== 'assistant') continue
    const parts = Array.isArray(raw.parts) ? raw.parts : []
    const text = textFromParts(parts)
    if (!text) continue
    if (role === 'user') {
      if (!skippedInitial && text === cleanQuestion) {
        skippedInitial = true
        continue
      }
      turns.push({ role: 'user', text: text.slice(0, 4000) })
    } else {
      const meta = doneMeta(parts)
      const tools = toolsFromParts(parts)
      const evidence = evidenceFromParts(parts, includeEvidence)
      turns.push({
        role: 'assistant',
        text: text.slice(0, 20_000),
        ...(meta ? { meta } : {}),
        ...(tools.length ? { tools } : {}),
        ...(evidence ? { evidence } : {}),
      })
    }
    if (turns.length >= 80) break
  }
  const assistantTexts = turns.filter((turn) => turn.role === 'assistant').map((turn) => turn.text)
  return {
    version: 1,
    question: cleanQuestion,
    createdAt: new Date().toISOString(),
    includeEvidence: Boolean(includeEvidence),
    summary: buildConsultSummary(cleanQuestion, assistantTexts, domain),
    turns,
  }
}

function shareView(row: typeof aiConsultShares.$inferSelect): AiConsultShareView {
  return {
    id: row.id,
    path: `/consult/s/${row.id}`,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
  }
}

async function assertShareOwner(event: H3Event, readingId: string) {
  const { row, user } = await getOwnedReading(event, readingId)
  const visitorId = getVisitorId(event)
  if (!canShareReading(row, user, visitorId)) {
    apiFail(403, 'READING_READONLY', '这份报告为只读，不能生成或撤销会诊快照')
  }
  return { row, user, visitorId }
}

export async function getReadingAiConsultShare(event: H3Event, readingId: string): Promise<AiConsultShareView | null> {
  const { row } = await assertShareOwner(event, readingId)
  const db = getDb()
  const share = db
    .select()
    .from(aiConsultShares)
    .where(eq(aiConsultShares.readingId, row.id))
    .orderBy(desc(aiConsultShares.createdAt))
    .get()
  if (!share) return null
  if (share.expiresAt && share.expiresAt.getTime() <= Date.now()) {
    db.delete(aiConsultShares).where(eq(aiConsultShares.id, share.id)).run()
    return null
  }
  return shareView(share)
}

export async function createReadingAiConsultShare(
  event: H3Event,
  readingId: string,
  input: { ttlHours: number; includeEvidence: boolean },
): Promise<AiConsultShareView> {
  const { row, user, visitorId } = await assertShareOwner(event, readingId)
  const db = getDb()
  const consult = db.select().from(aiConsults).where(eq(aiConsults.readingId, row.id)).get()
  if (!consult) apiFail(400, 'AI_CONSULT_EMPTY', '尚未生成 AI 会诊记录，无法生成只读快照')
  let payload: { messages?: unknown[] }
  try {
    payload = decryptJson<{ messages?: unknown[] }>(consult.payloadEnc)
  } catch {
    apiFail(500, 'DECRYPT_FAILED', 'AI 会诊记录无法解密，无法生成只读快照')
  }
  const messages = Array.isArray(payload.messages) ? payload.messages : []
  const snapshot = buildConsultSnapshot(messages, row.question, Boolean(input.includeEvidence), row.domain)
  if (!snapshot.turns.some((turn) => turn.role === 'assistant')) {
    apiFail(400, 'AI_CONSULT_EMPTY', 'AI 会诊尚无可分享的回答，请等待首轮会诊完成')
  }
  let serialized: string
  try {
    serialized = JSON.stringify(snapshot)
  } catch {
    apiFail(400, 'INVALID_INPUT', '会诊快照无法序列化')
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_SNAPSHOT_BYTES) {
    apiFail(413, 'SHARE_TOO_LARGE', '会诊快照过大，请精简对话后再分享')
  }
  const now = new Date()
  const expiresAt = input.ttlHours > 0 ? new Date(now.getTime() + input.ttlHours * 3600_000) : null
  const id = newId('acs')
  // 删除旧快照与写入新快照必须原子完成，避免并发分享或中途失败导致旧链接丢失/新链接未生成
  db.transaction((tx) => {
    tx.delete(aiConsultShares).where(eq(aiConsultShares.readingId, row.id)).run()
    tx.insert(aiConsultShares)
      .values({
        id,
        readingId: row.id,
        userId: user?.id ?? null,
        visitorId,
        payloadEnc: encryptJson(snapshot),
        createdAt: now,
        expiresAt,
      })
      .run()
  })
  return { id, path: `/consult/s/${id}`, createdAt: now.toISOString(), expiresAt: expiresAt?.toISOString() ?? null }
}

export async function revokeReadingAiConsultShare(event: H3Event, readingId: string): Promise<{ revoked: number }> {
  const { row } = await assertShareOwner(event, readingId)
  const db = getDb()
  const result = db.delete(aiConsultShares).where(eq(aiConsultShares.readingId, row.id)).run()
  return { revoked: Number((result as { changes?: number }).changes ?? 0) }
}

export function getPublicAiConsultShare(shareId: string): {
  snapshot: ConsultSnapshot
  createdAt: string
  expiresAt: string | null
} {
  if (!shareId || shareId.length > 80) apiFail(404, 'SHARE_NOT_FOUND', '分享不存在或已撤销')
  const db = getDb()
  const row = db.select().from(aiConsultShares).where(eq(aiConsultShares.id, shareId)).get()
  if (!row) apiFail(404, 'SHARE_NOT_FOUND', '分享不存在或已撤销')
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
    db.delete(aiConsultShares).where(eq(aiConsultShares.id, shareId)).run()
    apiFail(404, 'SHARE_EXPIRED', '分享已过期')
  }
  let snapshot: ConsultSnapshot
  try {
    snapshot = decryptJson<ConsultSnapshot>(row.payloadEnc)
  } catch {
    apiFail(500, 'DECRYPT_FAILED', '分享内容无法解密')
  }
  return { snapshot, createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt?.toISOString() ?? null }
}
