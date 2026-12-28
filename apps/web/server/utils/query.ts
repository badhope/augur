/** 解析有界整数查询参数：非数字、NaN、小数都安全回退或取整，避免把 NaN 传给下游计算 */
export function parseBoundedInt(value: unknown, fallback: number, min: number, max: number): number {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(Math.max(Math.trunc(parsed), min), max)
}