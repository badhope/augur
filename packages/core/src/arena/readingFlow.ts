import type { MasterId } from '../contract/master'
import type { AskRequest, BlindMatch, ChartFact, MasterAnswer } from '../contract/reading'
import { calculateBazi, type BaziChart } from '../core/bazi'
import { calculateMeihua } from '../core/meihuaFacts'
import type { Cast } from '../core/meihua'
import { calculateZiwei, type ZiweiChart } from '../core/ziwei'
import { calculateQimen, type QimenChart } from '../core/qimen'
import { calculateLiuren, type LiurenChart } from '../core/liuren'
import { calculateXiangfa, type XiangfaChart } from '../core/xiangfa'
import { checkSafety, domainNotice, isBlocking } from '../core/safety'
import { masterById } from '../masters/registry'
import { generateLocalAnswer } from '../ai/reading'

/**
 * 取盘面事实：有生辰才排八字，梅花永远按时辰起卦。任一内核失败不阻断另一路。
 *
 * 注意一个刻意的取舍：没有生辰时这里只返回梅花的卦象，子平那边没有盘面。
 * 这会让两份回答"可核的东西"不对等 —— 但这是真实的能力边界，不是缺陷：
 * 没有出生时间就排不出四柱，假装能排才是欺骗。界面在揭晓后会把这一点
 * 直接说清楚（见 AnswerCard 的"盘面事实"缺省提示）。
 */
/**
 * 盘面：既含给界面的 ChartFact，也含给"读象层"的完整结构。
 *
 * 为什么两者都要：ChartFact 是压平后的摘要（给渲染与导出用），
 * 但门派读象需要完整的十神分布、本互变三卦、十二宫与四化 —— 那些在
 * 摘要里已经被丢掉。只传摘要，读象层就只能写套话。
 */
interface ChartBundle {
  facts: ChartFact[]
  bazi?: BaziChart
  meihua?: Cast
  ziwei?: ZiweiChart
  qimen?: QimenChart
  liuren?: LiurenChart
  xiangfa?: XiangfaChart
}

async function chartsForRequest(request: AskRequest): Promise<ChartBundle> {
  const bundle: ChartBundle = { facts: [] }

  if (request.birth) {
    // 有生辰才能排的两套：四柱与紫微。任一失败不拖累另一套。
    // 性别必须原样传下去：它决定大运顺逆与紫微大限，缺省会把女命按男命排。
    const [bazi, ziwei] = await Promise.all([calculateBazi(request.birth), calculateZiwei(request.birth)])
    if ('fact' in bazi) {
      bundle.bazi = bazi
      bundle.facts.push(bazi.fact)
    }
    if ('fact' in ziwei) {
      bundle.ziwei = ziwei
      bundle.facts.push(ziwei.fact)
    }
  }

  // 梅花只依赖提问时刻，永远可用
  const meihua = await calculateMeihua(new Date(request.askedAt), { question: request.question })
  if ('fact' in meihua) {
    bundle.meihua = meihua.cast
    bundle.facts.push(meihua.fact)
  }

  // 奇门、六壬只依赖提问时刻；相法只读问题自述，永远可用
  const qimen = calculateQimen({ at: request.askedAt })
  if ('fact' in qimen) {
    bundle.qimen = qimen
    bundle.facts.push(qimen.fact)
  }
  const liuren = calculateLiuren({ at: request.askedAt })
  if ('fact' in liuren) {
    bundle.liuren = liuren
    bundle.facts.push(liuren.fact)
  }
  const xiangfa = calculateXiangfa({ text: request.question, at: request.askedAt })
  if ('fact' in xiangfa) {
    bundle.xiangfa = xiangfa
    bundle.facts.push(xiangfa.fact)
  }

  return bundle
}

async function matchId(request: AskRequest, masterIds: [MasterId, MasterId]): Promise<string> {
  const fingerprint = JSON.stringify({ question: request.question.trim(), domain: request.domain, birth: request.birth ?? null, askedAt: request.askedAt, masterIds })
  const subtle = globalThis.crypto?.subtle
  if (!subtle) return `match-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`
  const bytes = await subtle.digest('SHA-256', new TextEncoder().encode(fingerprint))
  const hex = [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `match-${hex}`
}

/**
 * 盲测匿名性靠两条保证，缺一不可：
 *  1. 甲乙位置随机（`shuffleForBlind`），固定顺序会让用户记住"甲永远是子平"；
 *  2. 甲乙位置随机后，两位大师的解读分别由各自门派盘面生成，互不串词。
 */
export function shuffleForBlind<T>(items: [T, T], random: () => number = Math.random): [T, T] {
  return random() < 0.5 ? [items[0], items[1]] : [items[1], items[0]]
}

/** 安全网关拦截时抛出；调用方按这个类型给出求助卡片，而不是普通错误提示 */
export class SafetyBlockError extends Error {
  level: string
  constructor(message: string, level: string) {
    super(message)
    this.name = 'SafetyBlockError'
    this.level = level
  }
}

interface BlindMatchOptions {
  /** 注入确定性随机源，测试用；生产默认 Math.random */
  random?: () => number
}

/**
 * 纯计算：生成一场盲测，不写任何存储。
 *
 * Web 与 Agent 服务端都直接消费同一份返回值，保证两处会诊逻辑一致。
 */
export async function composeBlindMatch(
  request: AskRequest,
  masterIds: [MasterId, MasterId],
  onAnswer?: (masterId: MasterId, answer: MasterAnswer) => void,
  options: BlindMatchOptions = {},
): Promise<BlindMatch> {
  // 安全网关必须排在最前面：命中危机词就完全不生成内容，
  // 不排盘、不选断语、不写断言 —— 对一个有自杀念头的人说"你在等一个不用负责的理由"
  // 是不可接受的输出，宁可少算一卦。
  const verdict = checkSafety(request.question)
  if (isBlocking(verdict)) throw new SafetyBlockError(verdict.message ?? '', verdict.level)

  /*
   * 非阻断级别的边界提示（医疗 / 财务 / 法律 / 未成年）。
   * 写进回答对象里，而不是只让页面自己拼 —— Web 与 Agent 服务端都从
   * 这里拿结果，放在这里才是"两个入口共用同一网关"。
   */
  const notice = domainNotice(verdict.level)

  if (masterIds[0] === masterIds[1]) throw new Error('本次盲测需要两位不同的大师。')

  // 展示顺序随机，但 matchId 必须对同一对大师稳定，否则同一请求重放会得到不同 id
  const displayIds = shuffleForBlind(masterIds, options.random ?? Math.random)
  const id = await matchId(request, masterIds)
  const bundle = await chartsForRequest(request)
  const facts = bundle.facts

  const answers: MasterAnswer[] = []
  const charts = {
    ...(bundle.bazi ? { bazi: bundle.bazi } : {}),
    ...(bundle.meihua ? { meihua: bundle.meihua } : {}),
    ...(bundle.ziwei ? { ziwei: bundle.ziwei } : {}),
    ...(bundle.qimen ? { qimen: bundle.qimen } : {}),
    ...(bundle.liuren ? { liuren: bundle.liuren } : {}),
    ...(bundle.xiangfa ? { xiangfa: bundle.xiangfa } : {}),
  }
  for (const masterId of displayIds) {
    const master = masterById(masterId)
    if (!master || master.status !== 'active') continue
    const answer = await generateLocalAnswer(master, request, facts, id, { charts })
    answers.push(answer)
    onAnswer?.(masterId, answer)
  }
  if (answers.length !== 2) throw new Error('本次盲测需要两位已启用的大师。')

  /*
   * 把边界提示挂到每份回答上。挂两份而不是挂在 match 上，
   * 是因为报告页与分享页都按回答逐条渲染；挂在 match 上等于只有
   * 提问当下的卡片看得到。
   */
  const withNotice = answers.map((answer) => (notice ? { ...answer, notice } : answer))

  return {
    id,
    request,
    masterIds: displayIds,
    answers: [withNotice[0]!, withNotice[1]!],
    createdAt: request.askedAt,
  }
}
