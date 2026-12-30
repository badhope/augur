import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { calculateBazi, calculateMeihua, calculateZiwei, calculateQimen, calculateLiuren, calculateXiangfa, retrievePassages } from '@augur/core'

/**
 * 会诊 Agent 可用的确定性工具。
 *
 * 边界：模型只能通过工具获得盘面与原文，不能自行编造星曜、四柱或引文。
 * 工具输出统一用 JSON 字符串承载内核对象，避免模型改写结构化字段。
 */

const baziTool = createTool({
  id: 'calculate-bazi',
  description: '按公历出生日期、时间与性别排子平八字四柱、大运与五行统计。只返回确定性计算结果。',
  inputSchema: z.object({
    date: z.string().describe('公历日期 YYYY-MM-DD'),
    time: z.string().describe('出生时间 HH:mm'),
    gender: z.enum(['male', 'female', 'unknown']).default('unknown'),
    longitude: z.number().min(70).max(140).optional(),
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    summary: z.string(),
    payload: z.string(),
  }),
  execute: async (inputData) => {
    try {
      const chart = await calculateBazi({
        date: inputData.date,
        time: inputData.time,
        gender: inputData.gender,
        ...(inputData.longitude !== undefined ? { longitude: inputData.longitude } : {}),
      })
      const hasFact = 'fact' in chart
      return {
        ok: hasFact,
        summary: hasFact ? chart.fact.summary : '排盘未成功，请检查日期与时间。',
        payload: JSON.stringify(chart),
      }
    } catch (error) {
      return { ok: false, summary: error instanceof Error ? error.message : '排盘失败', payload: '{}' }
    }
  },
})

const ziweiTool = createTool({
  id: 'calculate-ziwei',
  description: '按公历出生日期、时间排紫微斗数十二宫、五行局、主辅星、四化与大限。只返回确定性计算结果。',
  inputSchema: z.object({
    date: z.string().describe('公历日期 YYYY-MM-DD'),
    time: z.string().describe('出生时间 HH:mm'),
    gender: z.enum(['male', 'female', 'unknown']).default('unknown'),
    longitude: z.number().min(70).max(140).optional(),
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    summary: z.string(),
    payload: z.string(),
  }),
  execute: async (inputData) => {
    try {
      const chart = await calculateZiwei({
        date: inputData.date,
        time: inputData.time,
        gender: inputData.gender,
        ...(inputData.longitude !== undefined ? { longitude: inputData.longitude } : {}),
      })
      const hasFact = 'fact' in chart
      return {
        ok: hasFact,
        summary: hasFact ? chart.fact.summary : '排盘未成功，请检查日期与时间。',
        payload: JSON.stringify(chart),
      }
    } catch (error) {
      return { ok: false, summary: error instanceof Error ? error.message : '排盘失败', payload: '{}' }
    }
  },
})

const meihuaTool = createTool({
  id: 'calculate-meihua',
  description: '按提问时刻与可选问题文本起梅花易数，返回本卦、互卦、变卦、动爻、体用关系与起卦数。',
  inputSchema: z.object({
    at: z.number().describe('毫秒时间戳'),
    question: z.string().optional(),
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    summary: z.string(),
    payload: z.string(),
  }),
  execute: async (inputData) => {
    try {
      const result = await calculateMeihua(new Date(inputData.at), {
        ...(inputData.question ? { question: inputData.question } : {}),
      })
      const hasFact = 'fact' in result
      return {
        ok: hasFact,
        summary: hasFact ? result.fact.summary : '起卦未成功。',
        payload: JSON.stringify(result),
      }
    } catch (error) {
      return { ok: false, summary: error instanceof Error ? error.message : '起卦失败', payload: '{}' }
    }
  },
})

const qimenTool = createTool({
  id: 'calculate-qimen',
  description: '按北京时间墙钟与拆补法排奇门遁甲时家转盘：四柱、阴阳遁局数、九宫地盘天盘、八门九星八神、值符值使、旬空驿马。只返回确定性盘面事实。',
  inputSchema: z.object({
    at: z.number().int().describe('毫秒时间戳；默认按北京时间墙钟取小时'),
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    summary: z.string(),
    payload: z.string(),
  }),
  execute: async (inputData) => {
    try {
      const result = calculateQimen({ at: inputData.at })
      const hasFact = 'fact' in result
      return { ok: hasFact, summary: hasFact ? result.fact.summary : '起局未成功。', payload: JSON.stringify(result) }
    } catch (error) {
      return { ok: false, summary: error instanceof Error ? error.message : '奇门起局失败', payload: '{}' }
    }
  },
})

const liurenTool = createTool({
  id: 'calculate-liuren',
  description: '按北京时间墙钟排大六壬：四柱、月将加占时、天地盘与十二天将、四课、三传、旬空与驿马。只返回确定性盘面事实。',
  inputSchema: z.object({
    at: z.number().int().describe('毫秒时间戳；按北京时间墙钟定占时'),
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    summary: z.string(),
    payload: z.string(),
  }),
  execute: async (inputData) => {
    try {
      const result = calculateLiuren({ at: inputData.at })
      const hasFact = 'fact' in result
      return { ok: hasFact, summary: hasFact ? result.fact.summary : '排盘未成功。', payload: JSON.stringify(result) }
    } catch (error) {
      return { ok: false, summary: error instanceof Error ? error.message : '六壬排盘失败', payload: '{}' }
    }
  },
})

const xiangfaTool = createTool({
  id: 'calculate-xiangfa',
  description: '相法与现代观察：只读用户主动写下的文字自述，抽取时间限定、现实约束、已有资源、已做动作、关系主体、信息缺口与压力词；不接图像、不做人脸识别、不判外貌与健康。',
  inputSchema: z.object({
    text: z.string().trim().min(4).max(2000).describe('用户主动写下的文字自述'),
    at: z.number().int().optional().describe('可选毫秒时间戳'),
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    summary: z.string(),
    payload: z.string(),
  }),
  execute: async (inputData) => {
    try {
      const result = calculateXiangfa({ text: inputData.text, ...(inputData.at !== undefined ? { at: inputData.at } : {}) })
      const hasFact = 'fact' in result
      return { ok: hasFact, summary: hasFact ? result.fact.summary : '观察未成功。', payload: JSON.stringify(result) }
    } catch (error) {
      return { ok: false, summary: error instanceof Error ? error.message : '文字观察失败', payload: '{}' }
    }
  },
})

const corpusTool = createTool({
  id: 'search-classics',
  description: '从站内十二部公版古籍中检索与关键词相关的原文片段，返回书名、章节与摘录。用于会诊时核对出处。',
  inputSchema: z.object({
    query: z.string().min(2).max(40),
    books: z.array(z.string()).default([]),
    limit: z.number().int().min(1).max(8).default(4),
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    passages: z.array(z.object({ book: z.string(), loc: z.string(), text: z.string() })),
  }),
  execute: async (inputData) => {
    try {
      const passages = await retrievePassages(inputData.query, inputData.books, inputData.limit)
      return { ok: true, passages }
    } catch {
      return { ok: false, passages: [] }
    }
  },
})

export const consultTools = {
  baziTool,
  ziweiTool,
  meihuaTool,
  qimenTool,
  liurenTool,
  xiangfaTool,
  corpusTool,
}

/** 已注册工具 ID 列表，供健康检查与 harness 观测展示 */
export function listConsultToolIds(): string[] {
  return Object.values(consultTools)
    .map((tool) => (tool as { id?: string }).id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0)
}