/**
 * Agent harness 运行观测：在当前进程内保留最近若干次会诊记录。
 *
 * 不落盘、不记录问题原文与用户身份，只保留模式、模型、尝试状态、工具名、
 * 耗时与 Token 数。服务重启后自然归零，适合轻量单机部署；后续要长期留存
 * 再写入数据库即可，接口结构与调用方无需改动。
 */
import type { AdvisorAttempt } from './harness.ts'

export interface ConsultRunRecord {
  id: string
  at: number
  durationMs: number
  mode: 'local' | 'mastra'
  model: string | null
  configuredModels: string[]
  attempts: AdvisorAttempt[]
  fallbackUsed: boolean
  degraded: boolean
  toolCalls: string[]
  toolErrors: number
  steps: number
  tokens: number | null
  passageCount: number
  domain: string
  promptVersion?: string
  rewriteMode?: string
}

export interface ModelMetric {
  attempts: number
  successes: number
  failures: number
  timeouts: number
  empties: number
  avgDurationMs: number
}

export interface RecentRunSummary {
  id: string
  at: number
  durationMs: number
  mode: 'local' | 'mastra'
  model: string | null
  fallbackUsed: boolean
  degraded: boolean
  attempts: Array<{ model: string; status: AdvisorAttempt['status']; durationMs: number }>
  toolCalls: string[]
  tokens: number | null
  domain: string
  promptVersion?: string
  rewriteMode?: string
}

export interface ModelRuntimeSummary {
  attempts: number
  successes: number
  failures: number
  timeouts: number
  empties: number
  avgDurationMs: number
  /** 0–1，按尝试次数计算（含超时/空回复/失败） */
  successRate: number
}

export interface HarnessMetricsSnapshot {
  total: number
  byMode: { local: number; mastra: number }
  successRate: number
  fallbackRuns: number
  degradedRuns: number
  avgDurationMs: number
  p95DurationMs: number
  toolErrors: number
  tokensUsed: number
  models: Record<string, ModelMetric>
  toolUsage: Record<string, number>
  /** Prompt 版本聚合（M5-01）：按版本统计请求、成功率与平均耗时 */
  promptVersions: Record<string, { runs: number; success: number; degraded: number; avgDurationMs: number }>
  recent: RecentRunSummary[]
  generatedAt: number
}

const DEFAULT_MAX_RECORDS = 200
const runs: ConsultRunRecord[] = []

function maxRecords(): number {
  const raw = Number(process.env.AUGUR_AGENT_METRICS_MAX)
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_MAX_RECORDS
  return Math.min(Math.max(Math.round(raw), 10), 2000)
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

export function recordConsultRun(record: ConsultRunRecord): void {
  runs.push(record)
  const limit = maxRecords()
  if (runs.length > limit) runs.splice(0, runs.length - limit)
}

export function resetConsultMetrics(): void {
  runs.splice(0, runs.length)
}

function getRecentRuns(limit = 10): RecentRunSummary[] {
  return runs
    .slice(-Math.max(1, Math.min(limit, 50)))
    .reverse()
    .map((run) => ({
      id: run.id,
      at: run.at,
      durationMs: run.durationMs,
      mode: run.mode,
      model: run.model,
      fallbackUsed: run.fallbackUsed,
      degraded: run.degraded,
      attempts: run.attempts.map((attempt) => ({
        model: attempt.model,
        status: attempt.status,
        durationMs: attempt.durationMs,
      })),
      toolCalls: [...run.toolCalls],
      tokens: run.tokens,
      domain: run.domain,
      ...(run.promptVersion ? { promptVersion: run.promptVersion } : {}),
      ...(run.rewriteMode ? { rewriteMode: run.rewriteMode } : {}),
    }))
}

export function getHarnessMetrics(): HarnessMetricsSnapshot {
  const total = runs.length
  const byMode = { local: 0, mastra: 0 }
  const durations: number[] = []
  const models: Record<string, ModelMetric> = {}
  const toolUsage: Record<string, number> = {}
  const promptVersions: Record<string, { runs: number; success: number; degraded: number; avgDurationMs: number }> = {}
  let fallbackRuns = 0
  let degradedRuns = 0
  let toolErrors = 0
  let tokensUsed = 0

  for (const run of runs) {
    byMode[run.mode] += 1
    durations.push(run.durationMs)
    if (run.fallbackUsed) fallbackRuns += 1
    if (run.degraded) degradedRuns += 1
    toolErrors += run.toolErrors
    if (run.tokens) tokensUsed += run.tokens
    const version = run.promptVersion || 'v1'
    const pv = (promptVersions[version] ??= { runs: 0, success: 0, degraded: 0, avgDurationMs: 0 })
    pv.runs += 1
    if (!run.degraded) pv.success += 1
    if (run.degraded) pv.degraded += 1
    pv.avgDurationMs = round((pv.avgDurationMs * (pv.runs - 1) + run.durationMs) / pv.runs)
    for (const name of run.toolCalls) {
      toolUsage[name] = (toolUsage[name] ?? 0) + 1
    }
    for (const attempt of run.attempts) {
      const metric = (models[attempt.model] ??= {
        attempts: 0,
        successes: 0,
        failures: 0,
        timeouts: 0,
        empties: 0,
        avgDurationMs: 0,
      })
      metric.attempts += 1
      if (attempt.status === 'success') metric.successes += 1
      else if (attempt.status === 'timeout') metric.timeouts += 1
      else if (attempt.status === 'empty') metric.empties += 1
      else metric.failures += 1
      metric.avgDurationMs = round((metric.avgDurationMs * (metric.attempts - 1) + attempt.durationMs) / metric.attempts)
    }
  }

  const sorted = [...durations].sort((a, b) => a - b)
  const avgDurationMs = total ? round(sorted.reduce((sum, value) => sum + value, 0) / total) : 0
  const p95DurationMs = total ? sorted[Math.min(total - 1, Math.ceil(total * 0.95) - 1)] ?? 0 : 0

  return {
    total,
    byMode,
    successRate: total ? Math.round(((total - degradedRuns) / total) * 1000) / 1000 : 0,
    fallbackRuns,
    degradedRuns,
    avgDurationMs,
    p95DurationMs,
    toolErrors,
    tokensUsed,
    models,
    toolUsage,
    promptVersions,
    recent: getRecentRuns(10),
    generatedAt: Date.now(),
  }
}
/** 供 /health 模型选择器与后台展示的「实测表现」摘要（Astra 风格，只读聚合，不存问题原文） */
export function getModelRuntimeSummary(): Record<string, ModelRuntimeSummary> {
  const models = getHarnessMetrics().models
  const out: Record<string, ModelRuntimeSummary> = {}
  for (const [model, item] of Object.entries(models)) {
    out[model] = {
      attempts: item.attempts,
      successes: item.successes,
      failures: item.failures,
      timeouts: item.timeouts,
      empties: item.empties,
      avgDurationMs: item.avgDurationMs,
      successRate: item.attempts ? Math.round((item.successes / item.attempts) * 1000) / 1000 : 0,
    }
  }
  return out
}
