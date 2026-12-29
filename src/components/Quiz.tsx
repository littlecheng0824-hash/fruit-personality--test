import DesignCanvas, { BrandHeader } from './DesignCanvas';
import { OPTIONS, type Question } from '../data/questions';
import type { Answers } from '../types';

const OPTION_COLORS = ['#FFE27B', '#F6C2AE', '#D9EAAE', '#E8C8F2', '#CDE4F8'];
const OPTION_TOPS = [405, 478, 551, 624, 697];

interface QuizProps {
  currentIndex: number;
  total: number;
  question: Question;
  selectedScore: Answers[number] | undefined;
  missingAlert: string | null;
  onSelect: (score: Answers[number]) => void;
  onPrev: () => void;
  onNext: () => void;
  onHome: () => void;
}

export default function Quiz({
  currentIndex,
  total,
  question,
  selectedScore,
  missingAlert,
  onSelect,
  onPrev,
  onNext,
  onHome,
}: QuizProps) {
  const isLast = currentIndex === total - 1;
  const progressWidth = ((currentIndex + 1) / total) * 331;

  return (
    <DesignCanvas>
      <BrandHeader />
      <button
        type="button"
        className="header-btn header-home"
        aria-label="返回首页"
        onClick={onHome}
      >
        ⌂
      </button>
      <div className="abs header-btn header-counter">
        {currentIndex + 1} / {total}
      </div>

      <div className="abs progress-track">
        <div className="progress-fill" style={{ width: `${progressWidth}px` }} />
      </div>

      <div className="tilt-tag quiz-tag">你的水果人格是——</div>
      <div className="abs quiz-question" key={question.id}>
        {question.text}
      </div>

      <img
        className="fruit-img"
        src="/characters/strawberry.png"
        alt="快闪酸甜草莓"
        style={{ left: 286, top: 290, width: 89, height: 112 }}
      />
      <img
        className="fruit-img"
        src="/characters/avocado.png"
        alt="跃跃欲试牛油果"
        style={{ left: 4, top: 972, width: 137, height: 168 }}
      />

      {OPTIONS.map((option, index) => (
        <button
          key={option.key}
          type="button"
          className={`option-row ${selectedScore === option.score ? 'selected' : ''}`}
          style={{ top: OPTION_TOPS[index] }}
          onClick={() => onSelect(option.score)}
          aria-pressed={selectedScore === option.score}
        >
          <span className="option-badge" style={{ background: OPTION_COLORS[index] }}>
            {option.key}
          </span>
          <span className="option-label">{option.label}</span>
        </button>
      ))}

      <button
        type="button"
        className="quiz-nav-btn quiz-prev-btn"
        disabled={currentIndex === 0}
        onClick={onPrev}
      >
        ‹ 上一题
      </button>
      <button type="button" className="quiz-nav-btn quiz-next-btn" onClick={onNext}>
        {isLast ? '看结果 ›' : '下一题 ›'}
      </button>

      {missingAlert && (
        <div className="abs toast" role="alert">
          {missingAlert}
        </div>
      )}
    </DesignCanvas>
  );
}
