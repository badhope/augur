declare module 'qimen-dunjia' {
  export interface QimenChart {
    readonly [key: string]: unknown
  }

  export interface QimenChartObject {
    年柱: string
    月柱: string
    日柱: string
    時柱: string
    時干: string
    陰陽: string
    局數: number
    旬首: string
    符首: string
    值使: string
    值符: string
    值符落宮: string
    值符入中: boolean
    值使落宮: string
    值使入中: boolean
    方位: string[]
    地盤: string[]
    地門: string[]
    天盤: string[]
    天門: string[]
    九星: string[]
    八神: string[]
    原星: string[]
    天禽落宮: string
    節氣: string
    三元: string
    定局法: string
    夜子時: string
    落於夜子時: boolean
    飛步: number
    時間基準?: Record<string, string>
    曆法基準?: Record<string, string>
  }

  export function generateChartByDatetime(datetime: string): QimenChart
  export function generateChartNow(): QimenChart
  export function chartToObject(chart: QimenChart): QimenChartObject
}
