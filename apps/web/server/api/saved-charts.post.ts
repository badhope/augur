import { z } from 'zod'
import { SAVED_CHART_LIMIT } from '@augur/shared'
import { getDb, savedCharts, eq } from '@augur/db'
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
  const id = newId('ch')
  const createdAt = new Date()
  // 条数上限与写入放在同一事务：并发保存不会突破 50 张上限
  db.transaction((tx) => {
    const existing = tx
      .select({ id: savedCharts.id })
      .from(savedCharts)
      .where(eq(savedCharts.userId, user.id))
      .all()
    if (existing.length >= SAVED_CHART_LIMIT) {
      apiFail(400, 'CHART_LIMIT', `最多保存 ${SAVED_CHART_LIMIT} 张盘面，请先删除旧记录`)
    }
    tx.insert(savedCharts)
      .values({
        id,
        userId: user.id,
        title,
        kind,
        inputEnc: encryptJson(input),
        resultEnc: encryptJson(result),
        createdAt,
      })
      .run()
  })
  return apiOk({ id, title, kind })
})