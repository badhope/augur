import { calculateMeihua } from '@augur/core'
import { ChartMeihuaSchema } from '@augur/shared'
import { apiFail, apiOk, readValidatedJson } from '../../utils/response'

export default defineEventHandler(async (event) => {
  const data = await readValidatedJson(event, ChartMeihuaSchema, '起卦输入不合法')
  const at = new Date(data.at ?? Date.now())
  const result = await calculateMeihua(at, data.question ? { question: data.question } : {})
  if ('error' in result) apiFail(422, 'CHART_FAILED', result.error)
  return apiOk(result)
})