import { AiFeedbackReviewUpdateSchema } from '@augur/shared'
import { requireAdmin } from '../../../utils/auth'
import { apiFail, apiOk, readValidatedJson } from '../../../utils/response'
import { setFeedbackReview } from '../../../utils/ai-consult-admin'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event)
  const data = await readValidatedJson(event, AiFeedbackReviewUpdateSchema, '复盘参数不正确')
  try {
    const result = setFeedbackReview(data, admin.id)
    return apiOk(result)
  } catch (error) {
    if (error instanceof Error && error.message === 'READING_NOT_FOUND') {
      apiFail(404, 'READING_NOT_FOUND', '对应报告已删除')
    }
    throw error
  }
})
