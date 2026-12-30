import {
  getDb,
  user as userTable,
  session as sessionTable,
  account as accountTable,
  verification,
  profiles,
  readings,
  readingShares,
  readingFollowups,
  aiConsults,
  aiConsultShares,
  aiFeedbackReviews,
  claims,
  votes,
  savedCharts,
  libraryShelves,
  chapterAnnotations,
  safetyEvents,
  usageEvents,
  auditLogs,
  eq,
  or,
  inArray,
} from '@augur/db'
import type { BlindMatch } from './core-bridge'
import { LibraryShelfSchema, type AnnotationColor } from '@augur/shared'
import { isAdminRole, isEnvAdminEmail, type SessionUser } from './auth'
import { decryptJson, hashIdentity, newId } from './crypto'
import { sanitizeConsultBranches, sanitizeConsultFeedback } from './ai-consult'
import { loadChapterTitleMap } from './library-reader'
import { apiFail } from './response'

interface StoredBirth {
  date: string
  time: string
  longitude?: number
}

interface FollowUpPayload {
  question: string
  domain: string
  match: BlindMatch
}

interface StoredShelfPayload {
  favorites: string[]
  progress: Record<string, { chapterId: string; chapterTitle: string; updatedAt: number }>
}

interface StoredAnnotationPayload {
  quote: string
  note: string
  startOffset: number
  endOffset: number
  color: AnnotationColor
}

export interface AccountExportAnnotation {
  id: string
  bookId: string
  chapterId: string
  chapterTitle: string
  quote: string
  note: string
  startOffset: number
  endOffset: number
  color: AnnotationColor
  createdAt: string
  updatedAt: string
}

export interface AccountExportPayload {
  format: 'augur-account-export'
  version: 1
  exportedAt: string
  account: {
    id: string
    name: string
    email: string
    role: string
    createdAt: string | null
  }
  profiles: Array<{
    id: string
    name: string
    gender: string
    date: string | null
    time: string | null
    longitude: number | null
    consentAt: string
    createdAt: string
    updatedAt: string
  }>
  readings: Array<{
    id: string
    question: string
    domain: string
    engine: string
    notice: string | null
    createdAt: string
    shared: boolean
    match: BlindMatch | null
    decryptError?: boolean
    followups: Array<{
      id: string
      question: string
      domain: string
      createdAt: string
      match: BlindMatch
    }>
    claims: Array<{
      id: string
      masterId: string
      text: string
      dueAt: string
      status: string
      createdAt: string
      resolvedAt: string | null
    }>
  }>
  claims: Array<{
    id: string
    readingId: string
    masterId: string
    text: string
    dueAt: string
    status: string
    createdAt: string
    resolvedAt: string | null
  }>
  votes: Array<{
    id: string
    readingId: string
    choice: string
    masterAId: string
    masterBId: string
    createdAt: string
  }>
  savedCharts: Array<{
    id: string
    title: string
    kind: string
    input: unknown
    result: unknown
    decryptError?: boolean
    createdAt: string
  }>
  libraryShelf: StoredShelfPayload | null
  annotations: AccountExportAnnotation[]
  aiConsults: Array<{ readingId: string; messages: unknown[]; feedback: Record<string, 'up' | 'down'>; branches: Record<string, unknown[]>; updatedAt: string }>
  aiConsultShares: Array<{ id: string; readingId: string; createdAt: string; expiresAt: string | null }>
  counts: AccountDataCounts
}

export interface AccountDataCounts {
  readings: number
  followups: number
  claims: number
  votes: number
  shares: number
  profiles: number
  savedCharts: number
  annotations: number
  shelves: number
  aiConsults: number
  aiConsultShares: number
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null
}

export async function buildAccountExport(user: SessionUser): Promise<AccountExportPayload> {
  const db = getDb()
  const accountRow = db.select().from(userTable).where(eq(userTable.id, user.id)).get()
  if (!accountRow) apiFail(404, 'ACCOUNT_NOT_FOUND', '账号不存在或已注销')

  const profileRows = db.select().from(profiles).where(eq(profiles.userId, user.id)).all()
  const readingRows = db
    .select()
    .from(readings)
    .where(eq(readings.userId, user.id))
    .all()
  const ownedIds = readingRows.map((row) => row.id)
  const shareRows = ownedIds.length
    ? db.select().from(readingShares).where(inArray(readingShares.readingId, ownedIds)).all()
    : []
  const sharedIds = new Set(shareRows.map((row) => row.readingId))
  const followupRows = ownedIds.length
    ? db.select().from(readingFollowups).where(inArray(readingFollowups.readingId, ownedIds)).all()
    : []
  const aiConsultRows =
    ownedIds.length
      ? db
          .select()
          .from(aiConsults)
          .where(or(eq(aiConsults.userId, user.id), inArray(aiConsults.readingId, ownedIds)))
          .all()
      : db.select().from(aiConsults).where(eq(aiConsults.userId, user.id)).all()
  const aiConsultShareRows =
    ownedIds.length
      ? db
          .select()
          .from(aiConsultShares)
          .where(or(eq(aiConsultShares.userId, user.id), inArray(aiConsultShares.readingId, ownedIds)))
          .all()
      : db.select().from(aiConsultShares).where(eq(aiConsultShares.userId, user.id)).all()
  const claimRows =
    ownedIds.length
      ? db
          .select()
          .from(claims)
          .where(or(eq(claims.userId, user.id), inArray(claims.readingId, ownedIds)))
          .all()
      : db.select().from(claims).where(eq(claims.userId, user.id)).all()
  const voteRows =
    ownedIds.length
      ? db
          .select()
          .from(votes)
          .where(or(eq(votes.userId, user.id), inArray(votes.readingId, ownedIds)))
          .all()
      : db.select().from(votes).where(eq(votes.userId, user.id)).all()
  const savedChartRows = db.select().from(savedCharts).where(eq(savedCharts.userId, user.id)).all()
  const shelfRow = db.select().from(libraryShelves).where(eq(libraryShelves.userId, user.id)).get()
  const annotationRows = db.select().from(chapterAnnotations).where(eq(chapterAnnotations.userId, user.id)).all()

  const exportProfiles = profileRows.map((row) => {
    let birth: StoredBirth | null = null
    try {
      birth = decryptJson<StoredBirth>(row.birthEnc)
    } catch {
      birth = null
    }
    return {
      id: row.id,
      name: row.name,
      gender: row.gender,
      date: birth?.date ?? null,
      time: birth?.time ?? null,
      longitude: birth?.longitude ?? null,
      consentAt: row.consentAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  })

  const exportFollowups = followupRows.map((row) => {
    const payload = decryptJson<FollowUpPayload>(row.payloadEnc)
    return {
      readingId: row.readingId,
      item: {
        id: row.id,
        question: payload.question,
        domain: payload.domain,
        createdAt: row.createdAt.toISOString(),
        match: payload.match,
      },
    }
  })

  const exportClaimRows = claimRows.map((row) => ({
    id: row.id,
    readingId: row.readingId,
    masterId: row.masterId,
    text: row.text,
    dueAt: row.dueAt.toISOString(),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: iso(row.resolvedAt),
  }))

  const exportReadings = readingRows.map((row) => {
    let match: BlindMatch | null = null
    let decryptError = false
    try {
      match = decryptJson<BlindMatch>(row.matchEnc)
    } catch {
      decryptError = true
    }
    return {
      id: row.id,
      question: row.question,
      domain: row.domain,
      engine: row.engine,
      notice: row.notice ?? null,
      createdAt: row.createdAt.toISOString(),
      shared: sharedIds.has(row.id),
      match,
      ...(decryptError ? { decryptError: true } : {}),
      followups: exportFollowups.filter((item) => item.readingId === row.id).map((item) => item.item),
      claims: exportClaimRows.filter((claim) => claim.readingId === row.id),
    }
  })

  const exportVotes = voteRows.map((row) => ({
    id: row.id,
    readingId: row.readingId,
    choice: row.choice,
    masterAId: row.masterAId,
    masterBId: row.masterBId,
    createdAt: row.createdAt.toISOString(),
  }))

  const exportSavedCharts = savedChartRows.map((row) => {
    let input: unknown = null
    let result: unknown = null
    let decryptError = false
    try {
      input = decryptJson(row.inputEnc)
      result = decryptJson(row.resultEnc)
    } catch {
      decryptError = true
    }
    return {
      id: row.id,
      title: row.title,
      kind: row.kind,
      input,
      result,
      ...(decryptError ? { decryptError: true } : {}),
      createdAt: row.createdAt.toISOString(),
    }
  })

  let exportShelf: StoredShelfPayload | null = null
  if (shelfRow) {
    try {
      const parsedShelf = LibraryShelfSchema.safeParse(decryptJson(shelfRow.payloadEnc))
      if (parsedShelf.success) exportShelf = parsedShelf.data
    } catch {
      exportShelf = null
    }
  }
  const annotationTitleMap = annotationRows.length ? await loadChapterTitleMap() : new Map<string, string>()
  const exportAnnotations: AccountExportAnnotation[] = annotationRows
    .map((row) => {
      try {
        const payload = decryptJson<StoredAnnotationPayload>(row.payloadEnc)
        return {
          id: row.id,
          bookId: row.bookId,
          chapterId: row.chapterId,
          chapterTitle: annotationTitleMap.get(`${row.bookId}/${row.chapterId}`) ?? row.chapterId,
          quote: payload.quote,
          note: payload.note ?? '',
          startOffset: payload.startOffset,
          endOffset: payload.endOffset,
          color: payload.color,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
        }
      } catch {
        return null
      }
    })
    .filter((item): item is AccountExportAnnotation => Boolean(item))

  const exportAiConsults = aiConsultRows
    .map((row) => {
      try {
        const payload = decryptJson<{ messages?: unknown[]; feedback?: unknown; branches?: unknown }>(row.payloadEnc)
        return {
          readingId: row.readingId,
          messages: Array.isArray(payload.messages) ? payload.messages : [],
          feedback: sanitizeConsultFeedback(payload.feedback),
          branches: sanitizeConsultBranches(payload.branches),
          updatedAt: row.updatedAt.toISOString(),
        }
      } catch {
        return null
      }
    })
    .filter((item): item is { readingId: string; messages: unknown[]; feedback: Record<string, 'up' | 'down'>; branches: Record<string, unknown[]>; updatedAt: string } => Boolean(item))

  return {
    format: 'augur-account-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    account: {
      id: accountRow.id,
      name: accountRow.name,
      email: accountRow.email,
      role: accountRow.role,
      createdAt: iso(accountRow.createdAt),
    },
    profiles: exportProfiles,
    readings: exportReadings,
    claims: exportClaimRows,
    votes: exportVotes,
    savedCharts: exportSavedCharts,
    libraryShelf: exportShelf,
    annotations: exportAnnotations,
    aiConsults: exportAiConsults,
    aiConsultShares: aiConsultShareRows.map((row) => ({
      id: row.id,
      readingId: row.readingId,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    })),
    counts: {
      readings: readingRows.length,
      followups: followupRows.length,
      claims: claimRows.length,
      votes: voteRows.length,
      shares: shareRows.length,
      profiles: profileRows.length,
      savedCharts: savedChartRows.length,
      annotations: exportAnnotations.length,
      shelves: shelfRow ? 1 : 0,
      aiConsults: exportAiConsults.length,
      aiConsultShares: aiConsultShareRows.length,
    },
  }
}

export function logAccountAudit(actorId: string | null, action: string, detail: Record<string, unknown>) {
  const db = getDb()
  db.insert(auditLogs)
    .values({
      id: newId('al'),
      actorId,
      action,
      target: 'account',
      detail: JSON.stringify(detail),
      createdAt: new Date(),
    })
    .run()
}

export function assertAccountDeletable(user: SessionUser) {
  if (isEnvAdminEmail(user.email) || user.role === 'owner' || isAdminRole(user.role)) {
    apiFail(403, 'ADMIN_ACCOUNT_PROTECTED', '管理员账号不能在站内注销，请先由运维移除管理员配置。')
  }
}

/**
 * 注销账号：只清理账号名下数据，事务内删除并写审计日志。
 * 当前设备未绑定账号的匿名报告不随账号删除。
 */
export function deleteAccountData(user: SessionUser): { counts: AccountDataCounts; deletedAt: string } {
  assertAccountDeletable(user)
  const db = getDb()
  const now = new Date()
  const counts = db.transaction((tx) => {
    const ownedIds = tx
      .select({ id: readings.id })
      .from(readings)
      .where(eq(readings.userId, user.id))
      .all()
      .map((row) => row.id)
    const profileIds = tx.select({ id: profiles.id }).from(profiles).where(eq(profiles.userId, user.id)).all()
    const chartIds = tx.select({ id: savedCharts.id }).from(savedCharts).where(eq(savedCharts.userId, user.id)).all()
    const shelfRow = tx.select({ userId: libraryShelves.userId }).from(libraryShelves).where(eq(libraryShelves.userId, user.id)).get()
    const annotationRows = tx.select({ id: chapterAnnotations.id }).from(chapterAnnotations).where(eq(chapterAnnotations.userId, user.id)).all()
    const followupRows = ownedIds.length
      ? tx
          .select({ id: readingFollowups.id })
          .from(readingFollowups)
          .where(or(eq(readingFollowups.userId, user.id), inArray(readingFollowups.readingId, ownedIds)))
          .all()
      : tx.select({ id: readingFollowups.id }).from(readingFollowups).where(eq(readingFollowups.userId, user.id)).all()
    const aiConsultRows = ownedIds.length
      ? tx
          .select({ readingId: aiConsults.readingId })
          .from(aiConsults)
          .where(or(eq(aiConsults.userId, user.id), inArray(aiConsults.readingId, ownedIds)))
          .all()
      : tx.select({ readingId: aiConsults.readingId }).from(aiConsults).where(eq(aiConsults.userId, user.id)).all()
    const aiConsultShareRows = ownedIds.length
      ? tx
          .select({ id: aiConsultShares.id })
          .from(aiConsultShares)
          .where(or(eq(aiConsultShares.userId, user.id), inArray(aiConsultShares.readingId, ownedIds)))
          .all()
      : tx.select({ id: aiConsultShares.id }).from(aiConsultShares).where(eq(aiConsultShares.userId, user.id)).all()
    const claimRows = ownedIds.length
      ? tx
          .select({ id: claims.id })
          .from(claims)
          .where(or(eq(claims.userId, user.id), inArray(claims.readingId, ownedIds)))
          .all()
      : tx.select({ id: claims.id }).from(claims).where(eq(claims.userId, user.id)).all()
    const voteRows = ownedIds.length
      ? tx
          .select({ id: votes.id })
          .from(votes)
          .where(or(eq(votes.userId, user.id), inArray(votes.readingId, ownedIds)))
          .all()
      : tx.select({ id: votes.id }).from(votes).where(eq(votes.userId, user.id)).all()
    const shareRows = ownedIds.length
      ? tx.select({ token: readingShares.token }).from(readingShares).where(inArray(readingShares.readingId, ownedIds)).all()
      : []
    const sessionRows = tx.select({ id: sessionTable.id }).from(sessionTable).where(eq(sessionTable.userId, user.id)).all()
    const accountRows = tx.select({ id: accountTable.id }).from(accountTable).where(eq(accountTable.userId, user.id)).all()
    const verificationRows = tx
      .select({ id: verification.id })
      .from(verification)
      .where(or(eq(verification.identifier, user.email), eq(verification.identifier, user.id)))
      .all()
    const userHash = hashIdentity(`user:${user.id}`)
    const safetyRows = tx.select({ id: safetyEvents.id }).from(safetyEvents).where(eq(safetyEvents.userHash, userHash)).all()

    const removed: AccountDataCounts = {
      readings: ownedIds.length,
      followups: followupRows.length,
      claims: claimRows.length,
      votes: voteRows.length,
      shares: shareRows.length,
      profiles: profileIds.length,
      savedCharts: chartIds.length,
      annotations: annotationRows.length,
      shelves: shelfRow ? 1 : 0,
      aiConsults: aiConsultRows.length,
      aiConsultShares: aiConsultShareRows.length,
    }

    if (ownedIds.length) tx.delete(readingShares).where(inArray(readingShares.readingId, ownedIds)).run()
    if (ownedIds.length) {
      tx.delete(aiFeedbackReviews).where(inArray(aiFeedbackReviews.readingId, ownedIds)).run()
      tx.delete(aiConsultShares)
        .where(or(eq(aiConsultShares.userId, user.id), inArray(aiConsultShares.readingId, ownedIds)))
        .run()
      tx.delete(aiConsults)
        .where(or(eq(aiConsults.userId, user.id), inArray(aiConsults.readingId, ownedIds)))
        .run()
      tx.delete(readingFollowups)
        .where(or(eq(readingFollowups.userId, user.id), inArray(readingFollowups.readingId, ownedIds)))
        .run()
      tx.delete(claims).where(or(eq(claims.userId, user.id), inArray(claims.readingId, ownedIds))).run()
      tx.delete(votes).where(or(eq(votes.userId, user.id), inArray(votes.readingId, ownedIds))).run()
    } else {
      tx.delete(aiConsultShares).where(eq(aiConsultShares.userId, user.id)).run()
      tx.delete(aiConsults).where(eq(aiConsults.userId, user.id)).run()
      tx.delete(readingFollowups).where(eq(readingFollowups.userId, user.id)).run()
      tx.delete(claims).where(eq(claims.userId, user.id)).run()
      tx.delete(votes).where(eq(votes.userId, user.id)).run()
    }
    tx.delete(readings).where(eq(readings.userId, user.id)).run()
    tx.delete(savedCharts).where(eq(savedCharts.userId, user.id)).run()
    tx.delete(chapterAnnotations).where(eq(chapterAnnotations.userId, user.id)).run()
    tx.delete(libraryShelves).where(eq(libraryShelves.userId, user.id)).run()
    tx.delete(profiles).where(eq(profiles.userId, user.id)).run()
    tx.delete(sessionTable).where(eq(sessionTable.userId, user.id)).run()
    tx.delete(accountTable).where(eq(accountTable.userId, user.id)).run()
    tx.delete(verification).where(or(eq(verification.identifier, user.email), eq(verification.identifier, user.id))).run()
    tx.delete(safetyEvents).where(eq(safetyEvents.userHash, userHash)).run()
    tx.update(usageEvents).set({ userId: null }).where(eq(usageEvents.userId, user.id)).run()
    tx.update(auditLogs).set({ actorId: null }).where(eq(auditLogs.actorId, user.id)).run()
    tx.delete(userTable).where(eq(userTable.id, user.id)).run()
    tx.insert(auditLogs)
      .values({
        id: newId('al'),
        actorId: null,
        action: 'account.delete',
        target: 'account',
        detail: JSON.stringify({
          userHash,
          removed,
          extra: {
            sessions: sessionRows.length,
            accounts: accountRows.length,
            verifications: verificationRows.length,
            safetyEvents: safetyRows.length,
          },
        }),
        createdAt: now,
      })
      .run()
    return removed
  })

  return { counts, deletedAt: now.toISOString() }
}
