import { composeBlindMatch } from '@/arena/readingFlow'
import type { AskRequest } from '@/contract/reading'
import type { MasterId } from '@/contract/master'

/** 测试共用：按与 Web/Agent 相同的盲测入口生成一场会诊 */
export async function askMatch(options: {
  question: string
  domain?: AskRequest['domain']
  birth?: AskRequest['birth']
  askedAt?: number
  masterIds?: [MasterId, MasterId]
  random?: () => number
}) {
  const request: AskRequest = {
    question: options.question,
    domain: options.domain ?? 'general',
    askedAt: options.askedAt ?? 1_700_000_000_000,
    ...(options.birth ? { birth: options.birth } : {}),
  }
  return composeBlindMatch(
    request,
    options.masterIds ?? ['ziping', 'meihua'],
    undefined,
    options.random ? { random: options.random } : undefined,
  )
}
