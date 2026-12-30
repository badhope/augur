import { calculateLiuren } from '@augur/core'
import { ChartLiurenSchema } from '@augur/shared'
import { apiFail, apiOk, readValidatedJson } from '../../utils/response'

export default defineEventHandler(async (event) => {
  const data = await readValidatedJson(event, ChartLiurenSchema, '排盘输入不合法')
  const result = calculateLiuren({ at: data.at ?? Date.now() })
  if ('error' in result) apiFail(422, 'CHART_FAILED', result.error)
  return apiOk(result)
})
