import { buildBaziTimeline, calculateBazi } from '@augur/core'
import { ChartBaziSchema } from '@augur/shared'
import { apiFail, apiOk, readValidatedJson } from '../../utils/response'

export default defineEventHandler(async (event) => {
  const data = await readValidatedJson(event, ChartBaziSchema, '排盘输入不完整')
  const result = await calculateBazi(data)
  if ('error' in result) apiFail(422, 'CHART_FAILED', result.error)
  const timeline = await buildBaziTimeline(result)
  return apiOk({ ...result, timeline })
})