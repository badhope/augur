import type { ZiweiChart, ZiweiDecadalStep } from './chartTypes'

/** 紫微大限时间轴：按年龄升序排列十二宫大限，并附对宫主星供空宫参考 */
export function buildZiweiDecadalTimeline(chart: ZiweiChart): ZiweiDecadalStep[] {
  const palaces = chart.palaces ?? []
  if (!palaces.length) return []
  const steps: ZiweiDecadalStep[] = []
  palaces.forEach((palace, index) => {
    const range = palace.decadal?.range
    if (!range) return
    const opposite = palaces[(index + 6) % palaces.length]
    const mutagenStars = [...palace.majorStars, ...palace.minorStars]
      .filter((star) => Boolean(star.mutagen))
      .map((star) => ({ name: star.name, mutagen: star.mutagen as string }))
    const isCurrent = Boolean(
      chart.currentDecadal &&
        range[0] === chart.currentDecadal.range[0] &&
        range[1] === chart.currentDecadal.range[1],
    )
    steps.push({
      palace: palace.name,
      start: range[0],
      end: range[1],
      majorStars: palace.majorStars.map((star) => star.name),
      mutagenStars,
      isCurrent,
      isBodyPalace: palace.isBodyPalace,
      oppositePalace: opposite?.name ?? '',
      oppositeMajorStars: (opposite?.majorStars ?? []).map((star) => star.name),
    })
  })
  return steps.sort((a, b) => a.start - b.start || a.end - b.end)
}

export function defaultZiweiStepPalace(steps: ZiweiDecadalStep[]): string {
  return (steps.find((step) => step.isCurrent) ?? steps[0])?.palace ?? ''
}

export function formatWuxingDiff(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0'
  return `${value > 0 ? '+' : ''}${value}`
}
