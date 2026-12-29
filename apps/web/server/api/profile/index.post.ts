import { ProfileSaveSchema } from '@augur/shared'
import { getDb, profiles } from '@augur/db'
import { requireUser } from '../../utils/auth'
import { encryptJson, newId } from '../../utils/crypto'
import { apiOk, readValidatedJson } from '../../utils/response'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { name, date, time, gender, longitude } = await readValidatedJson(event, ProfileSaveSchema, '档案内容不完整')
  const db = getDb()
  const now = new Date()
  const id = newId('pf')
  const birth = { date, time, ...(longitude !== undefined ? { longitude } : {}) }
  db.insert(profiles)
    .values({
      id,
      userId: user.id,
      name,
      birthEnc: encryptJson(birth),
      gender,
      consentAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .run()
  return apiOk({
    id,
    name,
    date,
    time,
    gender,
    longitude: longitude ?? null,
    consentAt: now.toISOString(),
    createdAt: now.toISOString(),
  })
})