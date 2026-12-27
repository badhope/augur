import { buildBaziTimeline, calculateBazi } from '@augur/core'
import { ChartBaziSchema } from '@augur/shared'
import { apiFail, apiOk, readJsonBody } from '../../utils/response'

export default defineEventHandler(async (event) => {
  const body = await readJsonBody<unknown>(event)
  const parsed = ChartBaziSchema.safeParse(body)
  if (!parsed.success) {
    apiFail(400, 'INVALID_INPUT', parsed.error.issues[0]?.message ?? '排盘输入不完整')
  }
  const result = await calculateBazi(parsed.data)
  if ('error' in result) apiFail(422, 'CHART_FAILED', result.error)
  const timeline = await buildBaziTimeline(result)
  return apiOk({ ...result, timeline })
})