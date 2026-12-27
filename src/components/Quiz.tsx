import { useEffect, useState } from 'react'
import { QUESTIONS } from '../data/questions'
import type { Answers } from '../types'

interface QuizProps {
  answers: Answers
  onAnswer: (questionId: number, optionIndex: number) => void
  onBack: () => void
  onFinish: () => void
}

export default function Quiz({ answers, onAnswer, onBack, onFinish }: QuizProps) {
  const [current, setCurrent] = useState(() => {
    const firstUnanswered = QUESTIONS.findIndex((question) => answers[question.id] === undefined)
    return firstUnanswered === -1 ? QUESTIONS.length - 1 : firstUnanswered
  })
  const [selected, setSelected] = useState<number | undefined>(() => answers[QUESTIONS[current].id])
  const [locked, setLocked] = useState(false)

  const question = QUESTIONS[current]
  const progress = Math.round((Object.keys(answers).length / QUESTIONS.length) * 100)

  useEffect(() => {
    setSelected(answers[question.id])
    setLocked(false)
    // 仅在切题时同步已选答案，避免答题后 answers 更新提前解锁
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, question.id])

  function handleSelect(index: number) {
    if (locked) return
    setSelected(index)
    setLocked(true)
    onAnswer(question.id, index)
    window.setTimeout(() => {
      if (current === QUESTIONS.length - 1) {
        onFinish()
      } else {
        setCurrent((prev) => prev + 1)
      }
    }, 240)
  }

  function handlePrev() {
    if (locked) return
    if (current === 0) {
      onBack()
    } else {
      setCurrent((prev) => prev - 1)
    }
  }

  return (
    <main className="page quiz">
      <div className="quiz-shell">
        <header className="quiz-header">
          <button className="text-btn" type="button" onClick={handlePrev} disabled={locked}>
            ← 上一题
          </button>
          <div className="quiz-counter">
            <span className="counter-now">{String(current + 1).padStart(2, '0')}</span>
            <span className="counter-sep">/</span>
            <span>{QUESTIONS.length}</span>
          </div>
          <span className="quiz-percent">{progress}%</span>
        </header>

        <div className="progress-track" aria-label="答题进度">
          <div className="progress-fill" style={{ width: `${((current + 1) / QUESTIONS.length) * 100}%` }} />
        </div>

        <section className="question-card" key={question.id}>
          <div className="question-index"> QUESTION {String(question.id).padStart(2, '0')} </div>
          <h2>{question.prompt}</h2>
          <div className="options">
            {question.options.map((option, index) => (
              <button
                key={index}
                type="button"
                className={`option-btn ${selected === index ? 'is-selected' : ''}`}
                onClick={() => handleSelect(index)}
                disabled={locked}
              >
                <span className="option-letter">{String.fromCharCode(65 + index)}</span>
                <span className="option-label">{option.label}</span>
              </button>
            ))}
          </div>
        </section>

        <p className="quiz-hint">凭第一感觉选就好，没有标准答案</p>
      </div>
    </main>
  )
}
