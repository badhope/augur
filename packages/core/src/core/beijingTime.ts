/**
 * 东八区墙钟输入。
 *
 * 确定性术数内核按北京时间的年月日时分排盘，不依赖服务器所在时区。
 * 这里统一把毫秒时间戳拆成 Asia/Shanghai 的墙钟字段。
 */
export interface BeijingWallClock {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

const FORMATTER = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

export function beijingWallClock(input: Date | number): BeijingWallClock {
  const date = typeof input === 'number' ? new Date(input) : input
  if (Number.isNaN(date.getTime())) throw new Error('时间无效，无法换算为北京时间')
  const parts = FORMATTER.formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? '0')
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: pick('hour'),
    minute: pick('minute'),
    second: pick('second'),
  }
}

export function formatBeijingWallClock(input: Date | number): string {
  const p = beijingWallClock(input)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`
}

/** 北京时间日期键 YYYY-MM-DD（按东八区换日，不受服务器/UTC 时区影响） */
export function beijingDateKey(input: Date | number = Date.now()): string {
  const p = beijingWallClock(input)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/** 把北京时间墙钟转成本地字段相同的 Date；仅用于只读 Date 本地字段的第三方库 */
export function toBeijingWallClockDate(input: Date | number): Date {
  const p = beijingWallClock(input)
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
}
