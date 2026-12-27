import { calculateBazi, calculateZiwei, compareBazi, compareZiwei } from '@augur/core'
import { ChartCompareSchema } from '@augur/shared'
import { apiFail, apiOk, readJsonBody } from '../../utils/response'

export default defineEventHandler(async (event) => {
  const body = await readJsonBody<unknown>(event)
  const parsed = ChartCompareSchema.safeParse(body)
  if (!parsed.success) {
    apiFail(400, 'INVALID_INPUT', parsed.error.issues[0]?.message ?? '合盘输入不完整')
  }
  const { mode, a, b } = parsed.data

  if (mode === 'bazi') {
    const [chartA, chartB] = await Promise.all([calculateBazi(a), calculateBazi(b)])
    if ('error' in chartA) apiFail(422, 'CHART_FAILED', `甲方：${chartA.error}`)
    if ('error' in chartB) apiFail(422, 'CHART_FAILED', `乙方：${chartB.error}`)
    return apiOk({ mode: 'bazi', a: chartA, b: chartB, compare: compareBazi(chartA, chartB) })
  }

  const [chartA, chartB] = await Promise.all([calculateZiwei(a), calculateZiwei(b)])
  if ('error' in chartA) apiFail(422, 'CHART_FAILED', `甲方：${chartA.error}`)
  if ('error' in chartB) apiFail(422, 'CHART_FAILED', `乙方：${chartB.error}`)
  return apiOk({ mode: 'ziwei', a: chartA, b: chartB, compare: compareZiwei(chartA, chartB) })
})
