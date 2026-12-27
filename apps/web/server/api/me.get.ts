import { getDb, claims, profiles, readings, readingFollowups, savedCharts, chapterAnnotations, eq, or, inArray, count, sql } from '@augur/db'
import { getSessionUser } from '../utils/auth'
import { apiOk, voterKeyOf } from '../utils/response'

export default defineEventHandler(async (event) => {
  const user = await getSessionUser(event)
  const db = getDb()
  const visitorKey = voterKeyOf(event, null)
  const key = voterKeyOf(event, user?.id)

  const readingCount = Number(
    (
      db.get<{ n: number }>(sql`
        SELECT COUNT(*) AS n FROM readings
        WHERE ${user ? sql`(user_id = ${user.id} OR visitor_id = ${visitorKey.replace('visitor:', '')})` : sql`visitor_id = ${visitorKey.replace('visitor:', '')}`}
      `) as { n: number } | undefined
    )?.n ?? 0,
  )
  const claimStats = { total: 0, pending: 0, hit: 0, miss: 0, unknown: 0 }
  try {
    const rows = db
      .select({ status: claims.status })
      .from(claims)
      .where(or(eq(claims.voterKey, key), eq(claims.voterKey, visitorKey)))
      .all()
    claimStats.total = rows.length
    for (const row of rows) claimStats[row.status] += 1
  } catch {
    /* ignore */
  }

  let profileCount = 0
  let savedChartCount = 0
  let owned = { readings: 0, followups: 0, claims: 0, profiles: 0, savedCharts: 0, annotations: 0 }
  if (user) {
    profileCount = Number(
      db.select({ n: count() }).from(profiles).where(eq(profiles.userId, user.id)).get()?.n ?? 0,
    )
    savedChartCount = Number(
      db.select({ n: count() }).from(savedCharts).where(eq(savedCharts.userId, user.id)).get()?.n ?? 0,
    )
    const ownedReadingIds = db
      .select({ id: readings.id })
      .from(readings)
      .where(eq(readings.userId, user.id))
      .all()
      .map((row) => row.id)
    const ownedClaimCount = ownedReadingIds.length
      ? Number(
          db.select({ n: count() }).from(claims).where(or(eq(claims.userId, user.id), inArray(claims.readingId, ownedReadingIds))).get()?.n ?? 0,
        )
      : Number(db.select({ n: count() }).from(claims).where(eq(claims.userId, user.id)).get()?.n ?? 0)
    const ownedFollowupCount = ownedReadingIds.length
      ? Number(
          db
            .select({ n: count() })
            .from(readingFollowups)
            .where(or(eq(readingFollowups.userId, user.id), inArray(readingFollowups.readingId, ownedReadingIds)))
            .get()?.n ?? 0,
        )
      : Number(db.select({ n: count() }).from(readingFollowups).where(eq(readingFollowups.userId, user.id)).get()?.n ?? 0)
    const ownedAnnotationCount = Number(
      db.select({ n: count() }).from(chapterAnnotations).where(eq(chapterAnnotations.userId, user.id)).get()?.n ?? 0,
    )
    owned = {
      readings: ownedReadingIds.length,
      followups: ownedFollowupCount,
      claims: ownedClaimCount,
      profiles: Number(profileCount),
      savedCharts: Number(savedChartCount),
      annotations: ownedAnnotationCount,
    }
  }

  return apiOk({
    owned,
    user: user
      ? { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt?.toISOString() ?? null }
      : null,
    stats: {
      readings: readingCount,
      claims: claimStats,
      profiles: Number(profileCount),
      savedCharts: Number(savedChartCount),
    },
  })
})