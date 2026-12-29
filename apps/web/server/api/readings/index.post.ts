import { ReadingCreateSchema } from '@augur/shared'
import { apiOk, readValidatedJson } from '../../utils/response'
import { createReading } from '../../utils/readings'

export default defineEventHandler(async (event) => {
  const data = await readValidatedJson(event, ReadingCreateSchema, '问题内容不完整')
  const created = await createReading(event, data)
  return apiOk({
    id: created.id,
    redirect: `/reading/${created.id}`,
    masterIds: created.match.masterIds,
  })
})