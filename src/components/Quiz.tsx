import { useEffect, useRef, useState } from 'react';
import { OPTIONS, type Question } from '../data/questions';
import type { Answers } from '../types';

const OPTION_COLORS = ['#FFE27B', '#F6C2AE', '#D9EAAE', '#E8C8F2', '#CDE4F8'];
const AUTO_ADVANCE_MS = 200;

interface QuizProps {
  currentIndex: number;
  total: number;
  question: Question;
  selectedScore: Answers[number] | undefined;
  missingAlert: string | null;
  flowNotice?: string | null;
  busy?: boolean;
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
  flowNotice = null,
  busy = false,
  onSelect,
  onPrev,
  onNext,
  onHome,
}: QuizProps) {
  const isLast = currentIndex === total - 1;
  const progressWidth = ((currentIndex + 1) / total) * 100;
  const timerRef = useRef<number | null>(null);
  const onNextRef = useRef(onNext);
  onNextRef.current = onNext;
  const [picked, setPicked] = useState<Answers[number] | undefined>(undefined);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    setPicked(undefined);
    clearTimer();
    return clearTimer;
  }, [currentIndex]);

  function handlePick(score: Answers[number]) {
    clearTimer();
    setPicked(score);
    onSelect(score);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setPicked(undefined);
      onNextRef.current();
    }, AUTO_ADVANCE_MS);
  }

  function handlePrev() {
    clearTimer();
    setPicked(undefined);
    onPrev();
  }

  function handleNext() {
    clearTimer();
    setPicked(undefined);
    onNext();
  }

  return (
    <div className="quiz-viewport">
      <div className="quiz-screen">
        <header className="quiz-topbar">
          <div className="quiz-brand">
            <span className="quiz-brand-dot-a" />
            <span className="quiz-brand-dot-b" />
            <span>水果人格</span>
          </div>
          <button
            type="button"
            className="quiz-home-btn"
            aria-label="返回首页"
            onClick={onHome}
          >
            ⌂
          </button>
        </header>

        <div className="quiz-progress-row">
          <div className="quiz-progress-track">
            <div className="quiz-progress-fill" style={{ width: `${progressWidth}%` }} />
          </div>
          <span className="quiz-counter">
            {currentIndex + 1} / {total}
          </span>
        </div>

        <main className="quiz-body">
          <div className="quiz-tag-static">你的水果人格是——</div>
          <img
            className="quiz-deco-strawberry"
            src="/characters/strawberry.png"
            alt=""
            aria-hidden="true"
          />
          <h1 className="quiz-question-text" key={question.id}>
            {question.text}
          </h1>

          <div className="quiz-options">
            {OPTIONS.map((option, index) => {
              const active = selectedScore === option.score;
              return (
                <button
                  key={option.key}
                  type="button"
                  disabled={busy}
                  className={`option-row ${active ? 'selected' : ''} ${picked === option.score ? 'just-picked' : ''}`}
                  onClick={() => handlePick(option.score)}
                  aria-pressed={active}
                >
                  <span className="option-badge" style={{ background: OPTION_COLORS[index] }}>
                    {option.key}
                  </span>
                  <span className="option-label">{option.label}</span>
                  <span className="option-check" aria-hidden="true">
                    {active ? '✓' : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </main>

        <footer className="quiz-footer">
          <button
            type="button"
            className="quiz-nav-btn quiz-prev-btn"
            disabled={currentIndex === 0 || busy}
            onClick={handlePrev}
          >
            ‹ 上一题
          </button>
          <button
            type="button"
            className="quiz-nav-btn quiz-next-btn"
            disabled={busy}
            onClick={handleNext}
          >
            {busy && isLast ? '结果生成中…' : isLast ? '看结果 ›' : '下一题 ›'}
          </button>
        </footer>

        {(missingAlert || flowNotice) && (
          <div className="quiz-toast" role="alert">
            {missingAlert || flowNotice}
          </div>
        )}
      </div>
    </div>
  );
}
