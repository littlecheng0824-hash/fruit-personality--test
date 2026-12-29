import { useCallback, useEffect, useMemo, useState } from 'react';
import { QUESTIONS } from '../data/questions';
import { evaluateAnswers } from '../lib/fruit-scoring';
import type { Answers } from '../types';

const STORAGE_KEY = 'fruit-personality-answers-v3';
const INDEX_KEY = 'fruit-personality-index-v3';

function loadAnswers(): Answers {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    const valid: Answers = {};
    for (const q of QUESTIONS) {
      const v = parsed[q.id];
      if (typeof v === 'number' && v >= 1 && v <= 5) valid[q.id] = v as Answers[number];
    }
    return valid;
  } catch {
    return {};
  }
}

export function useTestState() {
  const [answers, setAnswers] = useState<Answers>(loadAnswers);
  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(INDEX_KEY));
      return Number.isInteger(saved) && saved >= 0 && saved < QUESTIONS.length ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [missingAlert, setMissingAlert] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
      localStorage.setItem(INDEX_KEY, String(currentIndex));
    } catch {
      // ignore storage failures (private mode etc.)
    }
  }, [answers, currentIndex]);

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const isComplete = answeredCount === QUESTIONS.length;
  const currentQuestion = QUESTIONS[currentIndex];

  const setAnswer = useCallback((questionId: number, score: Answers[number]) => {
    setAnswers((prev) => ({ ...prev, [questionId]: score }));
    setMissingAlert(null);
  }, []);

  const goTo = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(QUESTIONS.length - 1, index));
    setCurrentIndex(clamped);
    setMissingAlert(null);
  }, []);

  const next = useCallback(() => goTo(currentIndex + 1), [currentIndex, goTo]);
  const prev = useCallback(() => goTo(currentIndex - 1), [currentIndex, goTo]);

  /** 提交校验：有漏答则跳转第一道未答题并提示；全部完成返回 true */
  const validateSubmission = useCallback((): boolean => {
    const firstMissing = QUESTIONS.find((q) => answers[q.id] === undefined);
    if (firstMissing) {
      setCurrentIndex(firstMissing.id - 1);
      setMissingAlert(`还有 ${QUESTIONS.length - answeredCount} 题未作答，已跳转至第一道未答题 ${firstMissing.code}`);
      return false;
    }
    setMissingAlert(null);
    return true;
  }, [answers, answeredCount]);

  const reset = useCallback(() => {
    setAnswers({});
    setCurrentIndex(0);
    setMissingAlert(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(INDEX_KEY);
    } catch {
      // ignore
    }
  }, []);

  const evaluation = useMemo(() => (isComplete ? evaluateAnswers(answers) : null), [answers, isComplete]);

  return {
    answers,
    currentIndex,
    currentQuestion,
    answeredCount,
    total: QUESTIONS.length,
    isComplete,
    missingAlert,
    evaluation,
    setAnswer,
    goTo,
    next,
    prev,
    validateSubmission,
    reset,
  };
}
