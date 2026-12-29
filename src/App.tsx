import Welcome from './components/Welcome';
import Quiz from './components/Quiz';
import Result from './components/Result';
import { useTestState } from './hooks/useTestState';
import { usePassFlow } from './hooks/usePassFlow';
import { evaluateAnswers } from './lib/fruit-scoring';

export default function App() {
  const state = useTestState();
  const flow = usePassFlow();

  async function handleNext() {
    if (flow.busy) return;
    if (state.currentIndex === state.total - 1) {
      if (!state.validateSubmission()) {
        flow.setStage('quiz');
        return;
      }
      await flow.submit(evaluateAnswers(state.answers));
    } else {
      state.next();
    }
  }

  function handleRestart() {
    void flow.restart().then((ok) => {
      if (ok) state.reset();
    });
  }

  if (flow.stage === 'welcome') {
    return (
      <Welcome
        onStart={() => void flow.start()}
        onReset={state.reset}
        status={flow.linkStatus}
        statusLoading={flow.statusLoading}
        busy={flow.busy}
        notice={flow.notice}
      />
    );
  }

  if (flow.stage === 'quiz') {
    return (
      <Quiz
        currentIndex={state.currentIndex}
        total={state.total}
        question={state.currentQuestion}
        selectedScore={state.answers[state.currentQuestion.id]}
        missingAlert={state.missingAlert}
        flowNotice={flow.notice}
        busy={flow.busy}
        onSelect={(score) => state.setAnswer(state.currentQuestion.id, score)}
        onPrev={state.prev}
        onNext={() => void handleNext()}
        onHome={() => flow.setStage('welcome')}
      />
    );
  }

  if (flow.evaluation) {
    return (
      <Result
        evaluation={flow.evaluation}
        onRestart={handleRestart}
        busy={flow.busy}
        notice={flow.notice}
        onDismissNotice={flow.dismissNotice}
      />
    );
  }

  flow.setStage('quiz');
  return null;
}
