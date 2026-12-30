import { calculateXiangfa } from '@augur/core'
import { ChartXiangfaSchema } from '@augur/shared'
import { apiFail, apiOk, readValidatedJson } from '../../utils/response'

export default defineEventHandler(async (event) => {
  const data = await readValidatedJson(event, ChartXiangfaSchema, '观察输入不合法')
  const result = calculateXiangfa({ text: data.text, at: data.at ?? Date.now() })
  if ('error' in result) apiFail(422, 'CHART_FAILED', result.error)
  return apiOk(result)
})
