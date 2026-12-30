import { z } from 'zod'
import { getDb, savedCharts, eq, and, desc } from '@augur/db'
import { requireUser } from '../utils/auth'
import { encryptJson, newId } from '../utils/crypto'
import { apiFail, apiOk, readValidatedJson } from '../utils/response'

const SaveChartSchema = z.object({
  title: z.string().trim().min(1).max(40),
  kind: z.enum(['bazi', 'ziwei', 'meihua', 'qimen', 'liuren', 'xiangfa']),
  input: z.record(z.string(), z.unknown()),
  result: z.record(z.string(), z.unknown()),
})

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { title, kind, input, result } = await readValidatedJson(event, SaveChartSchema, '盘面数据不完整')

  const db = getDb()
  const existing = db
    .select({ id: savedCharts.id })
    .from(savedCharts)
    .where(and(eq(savedCharts.userId, user.id)))
    .orderBy(desc(savedCharts.createdAt))
    .all()
  if (existing.length >= 50) apiFail(400, 'CHART_LIMIT', '最多保存 50 张盘面，请先删除旧记录')

  const id = newId('ch')
  db.insert(savedCharts)
    .values({
      id,
      userId: user.id,
      title,
      kind,
      inputEnc: encryptJson(input),
      resultEnc: encryptJson(result),
      createdAt: new Date(),
    })
    .run()
  return apiOk({ id, title, kind })
})