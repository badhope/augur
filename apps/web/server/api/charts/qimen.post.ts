import { calculateQimen } from '@augur/core'
import { ChartQimenSchema } from '@augur/shared'
import { apiFail, apiOk, readValidatedJson } from '../../utils/response'

export default defineEventHandler(async (event) => {
  const data = await readValidatedJson(event, ChartQimenSchema, '起局输入不合法')
  const result = calculateQimen({ at: data.at ?? Date.now() })
  if ('error' in result) apiFail(422, 'CHART_FAILED', result.error)
  return apiOk(result)
})
