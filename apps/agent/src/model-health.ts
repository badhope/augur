/**
 * 模型健康探测、失败冷却与恢复提示（M1-05）。
 * 进程内记录每个候选模型的最近成功/失败时间与冷却截止；不保存 prompt/响应内容。
 */
export interface ModelHealthEntry {
  failures: number
  cooldownUntil: number | null
  lastErrorAt: number | null
  lastSuccessAt: number | null
  lastError?: string
}

export interface ModelHealthSnapshot {
  model: string
  status: 'ready' | 'cooldown' | 'unknown'
  cooldownUntil: number | null
  failures: number
}

const health = new Map<string, ModelHealthEntry>()

export function resolveModelCooldownMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.AUGUR_AGENT_MODEL_COOLDOWN_MS)
  if (!Number.isFinite(raw) || raw <= 0) return 60_000
  return Math.min(Math.max(Math.round(raw), 5_000), 600_000)
}

export function recordModelSuccess(model: string, now = Date.now()): void {
  if (!model) return
  const entry = health.get(model) ?? { failures: 0, cooldownUntil: null, lastErrorAt: null, lastSuccessAt: null }
  entry.failures = 0
  entry.cooldownUntil = null
  entry.lastSuccessAt = now
  health.set(model, entry)
}

export function recordModelFailure(model: string, now = Date.now(), error?: string): void {
  if (!model) return
  const entry = health.get(model) ?? { failures: 0, cooldownUntil: null, lastErrorAt: null, lastSuccessAt: null }
  entry.failures += 1
  entry.lastErrorAt = now
  entry.cooldownUntil = now + resolveModelCooldownMs()
  if (error) entry.lastError = error.replace(/\s+/g, ' ').trim().slice(0, 120)
  health.set(model, entry)
}

export function isModelCooling(model: string, now = Date.now()): boolean {
  const entry = health.get(model)
  if (!entry?.cooldownUntil) return false
  if (entry.cooldownUntil <= now) {
    entry.cooldownUntil = null
    return false
  }
  return true
}

export function resetModelHealth(): void {
  health.clear()
}

/** 返回所有已配置候选 + 已记录模型的状态（ready=最近成功且未冷却，cooldown=失败冷却中，unknown=尚无记录） */
export function getModelHealthSnapshot(models: string[], now = Date.now()): ModelHealthSnapshot[] {
  const all = [...new Set([...models, ...health.keys()])]
  return all.map((model) => {
    const entry = health.get(model)
    const cooling = isModelCooling(model, now)
    let status: ModelHealthSnapshot['status'] = 'unknown'
    if (cooling) status = 'cooldown'
    else if (entry?.lastSuccessAt && (!entry.lastErrorAt || entry.lastSuccessAt >= entry.lastErrorAt)) status = 'ready'
    return {
      model,
      status,
      cooldownUntil: entry?.cooldownUntil ?? null,
      failures: entry?.failures ?? 0,
    }
  })
}

/**
 * 选择一次请求的尝试顺序：
 * - 如果用户显式指定了 preferredModel（强制重试该模型），把它放第一位且即使冷却也不跳过；
 * - 否则将冷却中的候选排到健康候选之后，并在还有健康候选时直接跳过冷却候选；
 * - 若所有候选都在冷却，则保留原顺序尝试第一个，避免全站不可用。
 */
export function orderAgentsByHealth<T extends { model: string }>(
  agents: T[],
  preferredModel: string | undefined,
  now = Date.now(),
): { agents: T[]; skipped: string[]; forcedModel: string | null } {
  if (agents.length <= 1) return { agents, skipped: [], forcedModel: null }
  const target = preferredModel?.trim()
  let forcedIndex = target ? agents.findIndex((item) => item.model === target || item.model.split('/').pop() === target) : -1
  const forcedModel = forcedIndex >= 0 ? agents[forcedIndex]!.model : null
  if (forcedIndex >= 0) {
    const first = agents[forcedIndex]!
    const rest = agents.filter((_, index) => index !== forcedIndex)
    return { agents: [first, ...rest], skipped: [], forcedModel }
  }
  const healthy: T[] = []
  const cooling: T[] = []
  for (const agent of agents) {
    if (isModelCooling(agent.model, now)) cooling.push(agent)
    else healthy.push(agent)
  }
  if (!healthy.length) return { agents, skipped: [], forcedModel: null }
  return { agents: [...healthy, ...cooling], skipped: cooling.map((item) => item.model), forcedModel: null }
}
