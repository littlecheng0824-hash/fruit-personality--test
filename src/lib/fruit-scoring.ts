import { PERSONALITY_BY_ID } from '../data/personalities';
import { PRIORITY_RANK } from '../data/scoring-matrix';
import type { Answers, Evaluation, PersonalityScore, TieBreakInfo } from '../types';
import { calculateAllScores, type RawPersonalityScore } from './calculator';

function nearlyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-10;
}

function compareScores(a: RawPersonalityScore, b: RawPersonalityScore): number {
  if (!nearlyEqual(a.rawScore, b.rawScore)) return b.rawScore - a.rawScore;
  if (!nearlyEqual(a.rawCoreRate, b.rawCoreRate)) return b.rawCoreRate - a.rawCoreRate;
  if (!nearlyEqual(a.rawAuxRate, b.rawAuxRate)) return b.rawAuxRate - a.rawAuxRate;
  if (!nearlyEqual(a.rawGeneralRate, b.rawGeneralRate)) return b.rawGeneralRate - a.rawGeneralRate;
  return (PRIORITY_RANK[a.id] ?? 999) - (PRIORITY_RANK[b.id] ?? 999);
}

/**
 * 主人格判定：
 * 最终匹配分 → 核心题匹配率 → 辅助题匹配率 → 综合题匹配率 → 固定人格优先级
 * 使用未四舍五入的内部值比较；只输出一个主人格，不使用随机抽取。
 */
export function evaluateAnswers(answers: Answers): Evaluation {
  const raw = calculateAllScores(answers);
  const sorted = [...raw].sort(compareScores);
  const winner = sorted[0];

  const tiedOnScore = sorted.filter((item) => nearlyEqual(item.rawScore, winner.rawScore));
  const tiedOnCore = tiedOnScore.filter((item) =>
    nearlyEqual(item.rawCoreRate, winner.rawCoreRate),
  );
  const tiedOnAux = tiedOnCore.filter((item) => nearlyEqual(item.rawAuxRate, winner.rawAuxRate));
  const tiedOnGeneral = tiedOnAux.filter((item) =>
    nearlyEqual(item.rawGeneralRate, winner.rawGeneralRate),
  );

  let level: TieBreakInfo['level'] = null;
  let tiedIds: string[] = [];
  if (tiedOnScore.length > 1) {
    if (tiedOnCore.length === 1) {
      level = 'core';
      tiedIds = tiedOnCore.map((x) => x.id);
    } else if (tiedOnAux.length === 1) {
      level = 'aux';
      tiedIds = tiedOnAux.map((x) => x.id);
    } else if (tiedOnGeneral.length === 1) {
      level = 'general';
      tiedIds = tiedOnGeneral.map((x) => x.id);
    } else {
      level = 'priority';
      tiedIds = tiedOnGeneral.map((x) => x.id);
    }
  }

  const tieBreak: TieBreakInfo = {
    triggered: level !== null,
    level,
    tiedIds,
  };

  const scores: PersonalityScore[] = sorted.map((item) => ({
    id: item.id,
    score: item.score,
    displayScore: item.displayScore,
    coreRate: item.coreRate,
    auxRate: item.auxRate,
    generalRate: item.generalRate,
  }));

  const personality = PERSONALITY_BY_ID[winner.id];
  if (!personality) throw new Error(`Unknown personality ${winner.id}`);

  return { main: personality, scores, tieBreak };
}
