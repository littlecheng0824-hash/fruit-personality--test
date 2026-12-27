export type DimensionKey = 'social' | 'cognitive' | 'judgment' | 'rhythm'

export interface DimensionMeta {
  key: DimensionKey
  name: string
  lowLabel: string
  highLabel: string
  lowHint: string
  highHint: string
}

export interface Option {
  label: string
  dimension: DimensionKey
  /** +1 表示该维度的高分极，-1 表示低分极 */
  direction: 1 | -1
}

export interface Question {
  id: number
  prompt: string
  options: [Option, Option, Option, Option]
}

export type Answers = Record<number, number>

export interface DimensionResult {
  key: DimensionKey
  name: string
  score: number
  /** 0 - 100，越高越偏向该维度的高分极 */
  percent: number
  label: string
}

export interface Personality {
  /** 4 位编码：social*8 + cognitive*4 + judgment*2 + rhythm*1 */
  code: number
  name: string
  emoji: string
  title: string
  tagline: string
  description: string
  strengths: string[]
  egg: string
  matchFruit: string
  accent: string
  softBg: string
}
