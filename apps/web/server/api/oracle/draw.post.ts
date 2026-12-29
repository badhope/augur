import { randomInt } from 'node:crypto'
import { OracleDrawSchema } from '@augur/shared'
import { checkSafety, isBlocking } from '../../utils/core-bridge'
import { apiFail, apiOk, readValidatedJson } from '../../utils/response'
import { drawOracle } from '../../utils/oracle'

export default defineEventHandler(async (event) => {
  const parsed = await readValidatedJson(event, OracleDrawSchema, '摇签参数不合法')
  const question = parsed.question?.trim()
  if (question) {
    const verdict = checkSafety(question)
    if (isBlocking(verdict)) {
      apiFail(422, 'SAFETY_BLOCK', verdict.message ?? '这类问题不适合用摇签回答，请先照顾好自己。', {
        level: verdict.level,
      })
    }
  }
  const seed = parsed.seed ?? randomInt(1, 100_000_000)
  const result = await drawOracle({
    seed,
    theme: parsed.theme,
    ...(question ? { question } : {}),
    at: new Date(),
  })
  if ('error' in result) apiFail(422, 'ORACLE_FAILED', result.error ?? '摇签失败，请再试一次')
  return apiOk({
    ...result,
    theme: parsed.theme,
    question: question ?? null,
  })
})
