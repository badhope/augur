import { getSqlite } from '@augur/db'
import { AUGUR_VERSION } from '@augur/shared'

export default defineEventHandler(async () => {
  const started = Date.now()
  let dbOk = true
  try {
    getSqlite().prepare('SELECT 1 AS ok').get()
  } catch {
    dbOk = false
  }
  return {
    ok: dbOk,
    service: 'Augur Web 平台',
    version: AUGUR_VERSION,
    time: new Date().toISOString(),
    db: dbOk ? 'ready' : 'degraded',
    latencyMs: Date.now() - started,
  }
})