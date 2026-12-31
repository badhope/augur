/**
 * 盲测选对：同一问题、同一日期稳定选出一对大师；展示顺序再由 shuffleForBlind 随机。
 * Web 与 Agent 共用这一处，避免两端各自维护配对池。
 */
import type { MasterId } from '../contract/master'
import { beijingDateKey } from '../core/beijingTime'

export type MasterPair = [MasterId, MasterId]

const ALL_IDS: MasterId[] = ['ziping', 'meihua', 'ziwei', 'qimen', 'liuren', 'xiangfa']
const NO_BIRTH_IDS: MasterId[] = ['meihua', 'qimen', 'liuren', 'xiangfa']

export const BIRTH_MASTER_PAIRS: MasterPair[] = (() => {
  const pairs: MasterPair[] = []
  for (let i = 0; i < ALL_IDS.length; i++) {
    for (let j = i + 1; j < ALL_IDS.length; j++) pairs.push([ALL_IDS[i]!, ALL_IDS[j]!])
  }
  return pairs
})()

export const NO_BIRTH_MASTER_PAIRS: MasterPair[] = (() => {
  const pairs: MasterPair[] = []
  for (let i = 0; i < NO_BIRTH_IDS.length; i++) {
    for (let j = i + 1; j < NO_BIRTH_IDS.length; j++) pairs.push([NO_BIRTH_IDS[i]!, NO_BIRTH_IDS[j]!])
  }
  return pairs
})()

export function pickMasterPair(
  request: { question: string; domain: string; birth?: unknown },
  dateKey: string = beijingDateKey(Date.now()),
): MasterPair {
  const pool = request.birth ? BIRTH_MASTER_PAIRS : NO_BIRTH_MASTER_PAIRS
  let sum = 0
  for (const ch of `${request.question}|${request.domain}|${dateKey}`) sum = (sum * 31 + ch.charCodeAt(0)) % 9973
  return pool[sum % pool.length]!
}
