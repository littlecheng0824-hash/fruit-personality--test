import { useState } from 'react';
import Welcome from './components/Welcome';
import Quiz from './components/Quiz';
import Result from './components/Result';
import { useTestState } from './hooks/useTestState';

type Stage = 'welcome' | 'quiz' | 'result';

export default function App() {
  const state = useTestState();
  const [stage, setStage] = useState<Stage>('welcome');

  function handleNext() {
    if (state.currentIndex === state.total - 1) {
      if (state.validateSubmission()) setStage('result');
    } else {
      state.next();
    }
  }

  function handleRestart() {
    state.reset();
    setStage('welcome');
  }

  if (stage === 'welcome') {
    return <Welcome onStart={() => setStage('quiz')} onReset={handleRestart} />;
  }

  if (stage === 'quiz') {
    return (
      <Quiz
        currentIndex={state.currentIndex}
        total={state.total}
        question={state.currentQuestion}
        selectedScore={state.answers[state.currentQuestion.id]}
        missingAlert={state.missingAlert}
        onSelect={(score) => state.setAnswer(state.currentQuestion.id, score)}
        onPrev={state.prev}
        onNext={handleNext}
        onHome={() => setStage('welcome')}
      />
    );
  }

  if (state.evaluation) {
    return <Result evaluation={state.evaluation} onRestart={handleRestart} />;
  }

  setStage('quiz');
  return null;
}
