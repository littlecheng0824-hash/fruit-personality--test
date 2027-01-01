export type Answers = Record<number, 1 | 2 | 3 | 4 | 5>;

export interface Personality {
  /** 稳定标识，与 scoring-matrix / questions 中的定位人格名保持一致 */
  id: string;
  /** 水果角色名，如「跃跃欲试牛油果」 */
  fruitName: string;
  /** 角色资源 slug，对应 public/characters/<slug>.png 与 public/avatars/<slug>.png */
  slug: string;
  /** 人格类型名，如「人菜瘾大」 */
  name: string;
  /** 口头禅（来自 16 型角色总图） */
  catchphrase: string;
  /** 一句话定位（档案副标题） */
  subtitle: string;
  corePersonality: string;
  motivation: string;
  dailyBehaviors: string[];
  innerConflict: string;
  strengths: string;
  weaknesses: string;
  relationships: string;
  /** 报告「性格关键词」 */
  keywords: string;
  /** 报告「行为画像」，由日常表现提炼 */
  behaviorProfile: string[];
  /** 报告「性格共鸣」 */
  resonance: string;
  /** 报告「暖心彩蛋」 */
  warmEgg: string;
  /** 扎心总结 / 底部金句 */
  piercingSummary: string;
  /** 角色主色，用于强调文字与装饰 */
  accent: string;
  /** 柔和背景色 */
  softBg: string;
}

export interface PersonalityScore {
  id: string;
  /** 内部值，保留 4 位小数 */
  score: number;
  /** 展示值，保留 1 位小数 */
  displayScore: number;
  /** 核心题匹配率（内部 4 位小数） */
  coreRate: number;
  /** 辅助题匹配率（内部 4 位小数） */
  auxRate: number;
  /** 综合题匹配率（内部 4 位小数） */
  generalRate: number;
}

export interface TieBreakInfo {
  triggered: boolean;
  level: 'score' | 'core' | 'aux' | 'general' | 'priority' | null;
  tiedIds: string[];
}

export interface Evaluation {
  main: Personality;
  scores: PersonalityScore[];
  tieBreak: TieBreakInfo;
}
