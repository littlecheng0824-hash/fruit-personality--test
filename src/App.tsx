import { useMemo, useState } from 'react'
import Welcome from './components/Welcome'
import Quiz from './components/Quiz'
import Result from './components/Result'
import { evaluateAnswers } from './lib/scoring'
import type { Answers } from './types'

type Stage = 'welcome' | 'quiz' | 'result'

export default function App() {
  const [stage, setStage] = useState<Stage>('welcome')
  const [answers, setAnswers] = useState<Answers>({})
  const [nickname, setNickname] = useState('')
  const evaluation = useMemo(() => evaluateAnswers(answers), [answers])

  function handleStart(name: string) {
    setNickname(name)
    setStage('quiz')
  }

  function handleAnswer(questionId: number, optionIndex: number) {
    setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }))
  }

  function handleRestart() {
    setAnswers({})
    setStage('welcome')
  }

  if (stage === 'welcome') return <Welcome onStart={handleStart} />
  if (stage === 'quiz') {
    return (
      <Quiz
        answers={answers}
        onAnswer={handleAnswer}
        onBack={() => setStage('welcome')}
        onFinish={() => setStage('result')}
      />
    )
  }
  return <Result evaluation={evaluation} nickname={nickname} onRestart={handleRestart} />
}
