import { DIMENSIONS, PERSONALITY_BY_CODE } from '../data/personalities'
import { QUESTIONS } from '../data/questions'
import type { Answers, DimensionKey, DimensionResult, Personality } from '../types'

export const MAX_PER_DIMENSION = 12

export interface Evaluation {
  personality: Personality
  dimensions: DimensionResult[]
  code: number
}

export function evaluateAnswers(answers: Answers): Evaluation {
  const scores: Record<DimensionKey, number> = {
    social: 0,
    cognitive: 0,
    judgment: 0,
    rhythm: 0,
  }

  for (const question of QUESTIONS) {
    const selectedIndex = answers[question.id]
    if (selectedIndex === undefined) continue
    const option = question.options[selectedIndex]
    if (!option) continue
    scores[option.dimension] += option.direction
  }

  const dimensions: DimensionResult[] = DIMENSIONS.map((meta) => {
    const score = scores[meta.key]
    const percent = Math.round(((score + MAX_PER_DIMENSION) / (MAX_PER_DIMENSION * 2)) * 100)
    return {
      key: meta.key,
      name: meta.name,
      score,
      percent,
      label: score >= 0 ? meta.highLabel : meta.lowLabel,
    }
  })

  const code =
    (scores.social >= 0 ? 8 : 0) +
    (scores.cognitive >= 0 ? 4 : 0) +
    (scores.judgment >= 0 ? 2 : 0) +
    (scores.rhythm >= 0 ? 1 : 0)

  return {
    personality: PERSONALITY_BY_CODE[code],
    dimensions,
    code,
  }
}
