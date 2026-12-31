import { z } from 'zod'

/** 全站唯一版本号：Web API、Agent、页脚与关于页统一读取，避免多处硬编码漂移 */
export const AUGUR_VERSION = '2.5.2'

/** 问事领域：与内核 ReadingDomain 保持一致，中文标签只在展示层使用 */
const DOMAIN_IDS = ['career', 'love', 'study', 'health', 'wealth', 'family', 'general'] as const

export const DOMAIN_OPTIONS = [
  { value: 'career', label: '前程 · 工作', short: '前程', hint: '换工作、晋升、合作与选择' },
  { value: 'love', label: '感情 · 关系', short: '感情', hint: '相处、沟通、承诺与边界' },
  { value: 'study', label: '学业 · 考试', short: '学业', hint: '备考、方向、专注与节奏' },
  { value: 'health', label: '身心 · 状态', short: '身心', hint: '作息、压力与生活节律（不作诊断）' },
  { value: 'wealth', label: '钱财 · 交易', short: '钱财', hint: '预算、收支与风险承受（不荐股）' },
  { value: 'family', label: '家人 · 居所', short: '家人', hint: '家庭分工、居住与照护安排' },
  { value: 'general', label: '说不清 · 整体', short: '整体', hint: '暂时无法归类，先从整体看' },
] as const

type DomainId = (typeof DOMAIN_IDS)[number]

export const DOMAIN_LABEL: Record<DomainId, string> = Object.fromEntries(
  DOMAIN_OPTIONS.map((item) => [item.value, item.label]),
) as Record<DomainId, string>

/** 公历日期：交给 Zod 内置 ISO 日期校验（拒绝 2023-02-29、2024-13-01 等不存在的日期） */
export const CalendarDateSchema = z
  .iso
  .date({ error: '日期须为真实存在的日期（YYYY-MM-DD）' })
  .refine((value) => {
    const year = Number(value.slice(0, 4))
    return year >= 1900 && year <= 2100
  }, '日期年份需在 1900–2100 之间')

/** 钟表时间：严格 HH:mm（Zod 内置 ISO 时间校验，拒绝 24:00 / 08:60） */
export const ClockTimeSchema = z.iso.time({ precision: -1, error: '时间格式应为 HH:mm' })

/** 创建问事的请求体 */
export const BirthSchema = z.object({
  date: CalendarDateSchema,
  time: ClockTimeSchema,
  gender: z.enum(['male', 'female', 'unknown']).default('unknown'),
  longitude: z.number().min(70).max(140).optional(),
})

export const ReadingCreateSchema = z.object({
  question: z.string().trim().min(2, '问题至少写两个字').max(4000, '问题请控制在 4000 字以内（可完整粘贴背景与约束）'),
  domain: z.enum(DOMAIN_IDS).default('general'),
  birth: BirthSchema.optional(),
})

export type ReadingCreateInput = z.infer<typeof ReadingCreateSchema>

/** AI 流式会诊：在问事基础上可附带补充上下文（追问、背景说明等），完整送入模型 */
export const ConsultAttachmentSchema = z.object({
  name: z.string().trim().min(1, '附件名不能为空').max(120, '附件名过长'),
  text: z.string().max(20_000, '单个附件请控制在 20KB 以内'),
})

export const ConsultStreamSchema = ReadingCreateSchema.extend({
  context: z.string().trim().max(4000, '补充上下文请控制在 4000 字以内').optional(),
  askedAt: z.number().int().positive().optional(),
  /** TXT/MD 纯文本附件（≤20KB/个、最多 2 个，总计 ≤20KB） */
  attachments: z
    .array(ConsultAttachmentSchema)
    .max(2)
    .refine((items) => items.reduce((sum, item) => sum + item.text.length, 0) <= 20_000, {
      message: '附件总大小请控制在 20KB 以内',
    })
    .optional(),
})

export type ConsultStreamInput = z.infer<typeof ConsultStreamSchema>

/** AI SDK 聊天消息（useChat 发送的 UIMessage 最小校验，允许携带 tool/data parts 与 metadata） */
export const ConsultUiMessageSchema = z
  .object({
    id: z.string().min(1).max(160),
    role: z.enum(['user', 'assistant', 'system']),
    parts: z.array(z.unknown()).max(400),
  })
  .passthrough()

/** AI 会诊 UIMessage Stream 请求：在问事参数上附带 useChat 的 messages（多轮 AI 追问） */
export const ConsultUiRequestSchema = ConsultStreamSchema.extend({
  messages: z.array(ConsultUiMessageSchema).max(80).optional(),
  trigger: z.string().max(64).optional(),
  messageId: z.string().max(160).optional(),
  id: z.string().max(160).optional(),
  /** 用户偏好的模型（仅允许 agent 已配置的候选；未知值忽略并保持主备回退） */
  model: z.string().trim().max(120).optional(),
  /** 受控改写预设（M2-03）：基于上一版回答生成新版本，不覆盖原回答 */
  rewriteMode: z.enum(['concise', 'expand', 'actions', 'verify']).optional(),
  rewriteSource: z.string().max(12_000).optional(),
})
export type ConsultUiRequestInput = z.infer<typeof ConsultUiRequestSchema>

/** AI 会诊回答反馈（仅 up/down，按 assistant 消息 id 记录） */
export const ConsultFeedbackValueSchema = z.enum(['up', 'down'])
export type ConsultFeedbackValue = z.infer<typeof ConsultFeedbackValueSchema>
export const ConsultFeedbackMapSchema = z
  .record(z.string().max(160), ConsultFeedbackValueSchema)
  .refine((value) => Object.keys(value).length <= 80, { message: '反馈条数不能超过 80 条' })

/** AI 会诊回答历史版本（key=该回答前一条 user 消息 id；最多 8 版/组、16 组） */
export const ConsultBranchMapSchema = z
  .record(z.string().max(160), z.array(ConsultUiMessageSchema).max(8))
  .refine((value) => Object.keys(value).length <= 16, { message: '历史版本最多保留 16 组' })

/** 服务端保存 AI 会诊多轮对话、反馈与历史回答版本（仅本人报告可读写，加密存储） */
export const ReadingAiConsultSaveSchema = z.object({
  messages: z.array(ConsultUiMessageSchema).max(80),
  feedback: ConsultFeedbackMapSchema.optional(),
  branches: ConsultBranchMapSchema.optional(),
})
export type ReadingAiConsultSaveInput = z.infer<typeof ReadingAiConsultSaveSchema>

/** 管理员反馈复盘标记（M5-03）：只更新脱敏复盘状态，不读取/不保存正文 */
export const AiFeedbackReviewUpdateSchema = z.object({
  readingId: z.string().min(4).max(120),
  messageId: z.string().min(1).max(160),
  status: z.enum(['pending', 'reviewed']).default('reviewed'),
})
export type AiFeedbackReviewUpdateInput = z.infer<typeof AiFeedbackReviewUpdateSchema>

/** 只读会诊快照分享：有效期选项（小时，0=永久）与显式确认 */
export const AI_CONSULT_SHARE_TTL_HOURS = [24, 168, 720, 0] as const
export const ReadingAiConsultShareCreateSchema = z.object({
  ttlHours: z.union([z.literal(24), z.literal(168), z.literal(720), z.literal(0)]).default(168),
  includeEvidence: z.boolean().default(false),
  confirm: z.boolean().refine((value) => value === true, { message: '请先勾选确认公开只读快照' }),
})
export type ReadingAiConsultShareCreateInput = z.infer<typeof ReadingAiConsultShareCreateSchema>

/** 排盘工作台：每位用户最多保留 50 张已存盘面（写入与列表读取共用同一上限） */
export const SAVED_CHART_LIMIT = 50

export const ChartBaziSchema = z.object({
  date: CalendarDateSchema,
  time: ClockTimeSchema,
  gender: z.enum(['male', 'female', 'unknown']).default('unknown'),
  longitude: z.number().min(70).max(140).optional(),
})

export const ChartMeihuaSchema = z.object({
  question: z.string().trim().max(300).optional(),
  at: z.number().int().optional(),
})

export const ChartQimenSchema = z.object({
  at: z.number().int().optional(),
})

export const ChartLiurenSchema = z.object({
  at: z.number().int().optional(),
})

export const ChartXiangfaSchema = z.object({
  text: z.string().trim().min(4).max(2000),
  at: z.number().int().optional(),
})

export const ChartCompareSchema = z.object({
  mode: z.enum(['bazi', 'ziwei']).default('bazi'),
  a: ChartBaziSchema,
  b: ChartBaziSchema,
})

/** 账号注销二次确认口令：前后端共用同一文案，避免误操作 */
export const ACCOUNT_DELETE_CONFIRM = '注销我的账号'

export const AccountDeleteSchema = z.object({
  confirm: z.literal(ACCOUNT_DELETE_CONFIRM),
})

/** 书架：收藏书目 + 最近阅读进度（本地存储与云端同步共用） */
export const LIBRARY_SHELF_LIMITS = {
  favorites: 24,
  recentBooks: 16,
  noteChars: 1000,
  quoteChars: 500,
} as const

export const LibraryShelfProgressSchema = z.object({
  chapterId: z.string().trim().min(1).max(120),
  chapterTitle: z.string().trim().min(1).max(200),
  updatedAt: z.number().int().nonnegative(),
})

export const LibraryShelfSchema = z.object({
  favorites: z
    .array(z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/))
    .max(LIBRARY_SHELF_LIMITS.favorites),
  progress: z
    .record(
      z.string().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/),
      LibraryShelfProgressSchema,
    )
    .refine((value) => Object.keys(value).length <= LIBRARY_SHELF_LIMITS.recentBooks, {
      message: '最近阅读最多保留 16 本',
    }),
})

/** 章节划线：颜色只接受三种主色 */
export const ANNOTATION_COLORS = ['gold', 'jade', 'cinnabar'] as const
export type AnnotationColor = (typeof ANNOTATION_COLORS)[number]

/** 章节划线笔记：quote 必须与章节原文偏移一致；笔记可为空 */
export const ChapterAnnotationCreateSchema = z
  .object({
    bookId: z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/),
    chapterId: z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/),
    quote: z
      .string()
      .trim()
      .min(2, '划线至少选择两个字')
      .max(LIBRARY_SHELF_LIMITS.quoteChars, '单条划线最长 500 字，请缩短范围'),
    startOffset: z.number().int().min(0).max(5_000_000),
    endOffset: z.number().int().min(0).max(5_000_000),
    note: z.string().trim().max(LIBRARY_SHELF_LIMITS.noteChars, '笔记请控制在 1000 字以内').default(''),
    color: z.enum(ANNOTATION_COLORS).default('gold'),
  })
  .refine((value) => value.endOffset > value.startOffset, {
    message: '划线范围不合法',
    path: ['endOffset'],
  })

export const ChapterAnnotationUpdateSchema = z
  .object({
    note: z.string().trim().max(LIBRARY_SHELF_LIMITS.noteChars, '笔记请控制在 1000 字以内').optional(),
    color: z.enum(ANNOTATION_COLORS).optional(),
  })
  .refine((value) => value.note !== undefined || value.color !== undefined, {
    message: '没有需要更新的内容',
  })

export const ORACLE_THEMES = [
  { value: 'general', label: '随缘', hint: '不设主题，只看此刻气象' },
  { value: 'career', label: '前程', hint: '工作、选择与行动' },
  { value: 'study', label: '学业', hint: '考试、专注与积累' },
  { value: 'love', label: '缘分', hint: '关系、沟通与心意' },
  { value: 'inspire', label: '灵感', hint: '创作、点子与破局' },
] as const

export type OracleThemeId = (typeof ORACLE_THEMES)[number]['value']

export const OracleDrawSchema = z.object({
  theme: z.enum(['general', 'career', 'study', 'love', 'inspire']).default('general'),
  question: z.string().trim().max(60, '心里那件事请控制在 60 字以内').optional(),
  seed: z.number().int().min(1).max(99999999).optional(),
})

export const ClaimUpdateSchema = z.object({
  status: z.enum(['pending', 'hit', 'miss', 'unknown']),
})

export const VoteSchema = z.object({
  choice: z.enum(['a', 'b', 'draw']),
})

export const ProfileSaveSchema = z.object({
  name: z.string().trim().min(1, '请填写档案名称').max(30, '档案名称不超过 30 字'),
  date: CalendarDateSchema,
  time: ClockTimeSchema,
  gender: z.enum(['male', 'female', 'unknown']).default('unknown'),
  longitude: z.number().min(70).max(140).optional(),
  consent: z.literal(true, { message: '需要明确同意后再保存出生信息' }),
})

/** 同一份报告内的追问：沿用原盘与两位先生，只换问题 */
export const FollowUpCreateSchema = z.object({
  question: z.string().trim().min(2, '追问至少写两个字').max(1000, '追问请控制在 1000 字以内'),
  domain: z.enum(DOMAIN_IDS).optional(),
})

/* 知识库词条与分类：前端可直接用于筛选，服务端用于 sitemap 与测试 */
export * from './knowledge'
export * from './graph'


/** 确定性 AI 会诊摘要（M2-06）：≤18 字标题 + 2–4 个主题标签，不调用模型 */
export interface ConsultSummary {
  title: string
  tags: string[]
}

const CONSULT_DOMAIN_TAG: Record<string, string> = {
  career: '事业',
  love: '感情',
  study: '学业',
  health: '身心',
  wealth: '钱财',
  family: '家庭',
  general: '综合',
}

const CONSULT_KEYWORD_TAGS: Array<{ pattern: RegExp; tag: string }> = [
  { pattern: /换工作|跳槽|离职|岗位|晋升|工作|offer/i, tag: '工作' },
  { pattern: /搬家|城市|异地|迁居|居住/, tag: '迁居' },
  { pattern: /家里|家人|父母|孩子|家庭/, tag: '家庭' },
  { pattern: /考试|备考|学业|毕业|论文|升学/, tag: '学业' },
  { pattern: /钱|收入|投资|预算|财务|薪/, tag: '财务' },
  { pattern: /感情|关系|沟通|婚姻|恋爱/, tag: '关系' },
  { pattern: /三个月|半年|今年|明年|时间|期限/, tag: '时机' },
  { pattern: /选择|要不要|该不该|纠结|决定/, tag: '抉择' },
]

export function buildConsultSummary(question: string, answerTexts: string[] = [], domain?: string): ConsultSummary {
  const clean = String(question ?? '').replace(/\s+/g, ' ').trim()
  const title = clean.length > 18 ? `${clean.slice(0, 18).trimEnd()}…` : clean || 'AI 会诊'
  const source = `${clean}\n${answerTexts.join('\n').slice(0, 3000)}`
  const tags: string[] = []
  const push = (tag: string) => {
    if (tag && !tags.includes(tag) && tags.length < 4) tags.push(tag)
  }
  if (domain && CONSULT_DOMAIN_TAG[domain]) push(CONSULT_DOMAIN_TAG[domain])
  for (const item of CONSULT_KEYWORD_TAGS) {
    if (item.pattern.test(source)) push(item.tag)
    if (tags.length >= 4) break
  }
  if (tags.length < 2) push('会诊')
  return { title, tags: tags.slice(0, 4) }
}
