import { PERSONALITIES } from '../data/personalities';
import { SCORING_MATRIX, type ScoringConfig } from '../data/scoring-matrix';
import type { Answers, PersonalityScore } from '../types';

export const CORE_WEIGHT = 0.5;
export const AUX_WEIGHT = 0.3;
export const GENERAL_WEIGHT = 0.2;

export interface RawPersonalityScore extends PersonalityScore {
  /** 未四舍五入的内部值，仅用于平分判定 */
  rawScore: number;
  rawCoreRate: number;
  rawAuxRate: number;
  rawGeneralRate: number;
}

/** 内部保留 4 位小数，展示保留 1 位小数 */
export function roundInternal(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function roundDisplay(value: number): number {
  return Math.round(value * 10) / 10;
}

function matchRate(questionIds: number[], maxScore: number, answers: Answers): number {
  const total = questionIds.reduce((sum, id) => sum + (answers[id] ?? 0), 0);
  return (total / maxScore) * 100;
}

export function scorePersonality(id: string, config: ScoringConfig, answers: Answers): RawPersonalityScore {
  const rawCoreRate = matchRate(config.core, 15, answers);
  const rawAuxRate = matchRate(config.aux, 15, answers);
  const rawGeneralRate = matchRate(config.comprehensive, 25, answers);
  const rawScore =
    rawCoreRate * CORE_WEIGHT + rawAuxRate * AUX_WEIGHT + rawGeneralRate * GENERAL_WEIGHT;

  return {
    id,
    score: roundInternal(rawScore),
    displayScore: roundDisplay(rawScore),
    coreRate: roundInternal(rawCoreRate),
    auxRate: roundInternal(rawAuxRate),
    generalRate: roundInternal(rawGeneralRate),
    rawScore,
    rawCoreRate,
    rawAuxRate,
    rawGeneralRate,
  };
}

/** 计算 16 型人格的匹配分（保留原始精度供后续平分判定） */
export function calculateAllScores(answers: Answers): RawPersonalityScore[] {
  return PERSONALITIES.map((personality) => {
    const config = SCORING_MATRIX[personality.id];
    if (!config) throw new Error(`Missing scoring matrix for ${personality.id}`);
    return scorePersonality(personality.id, config, answers);
  });
}
