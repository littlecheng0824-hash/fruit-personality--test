import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  buildPayload,
  clearTokenFromUrl,
  createActivationRequestId,
  getResult,
  postActivate,
  postDeduct,
  postStatus,
  quotaExhaustedCopy,
  readTokenFromUrl,
  type LinkStatus,
  type PayloadV1,
} from '../lib/api';
import type { Evaluation } from '../types';

export type Stage = 'welcome' | 'quiz' | 'result';

const ACT_REQ_KEY = 'fruit-pass-activation-request-id';
const SESSION_KEY = 'fruit-pass-session-id';
const RESULT_KEY = 'fruit-pass-result-id';

function getStored(key: string): string | null {
  try {
    return sessionStorage.getItem(key) || localStorage.getItem(key);
  } catch {
    return null;
  }
}

function setStored(key: string, value: string, persistent: boolean): void {
  try {
    (persistent ? localStorage : sessionStorage).setItem(key, value);
  } catch {
    // 隐私模式下忽略
  }
}

function removeStored(key: string): void {
  try {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  } catch {
    // 忽略
  }
}

function payloadToEvaluation(payload: PayloadV1): Evaluation {
  return {
    main: payload.personality,
    scores: payload.scores ?? [],
    tieBreak: payload.tieBreak ?? { triggered: false, level: null, tiedIds: [] },
  };
}

function statusNotice(status: LinkStatus, usedCount: number, maxUses: number): string | null {
  if (status === 'not_delivered') return '链接尚未发货，请稍后再试';
  if (status === 'expired') {
    return usedCount >= maxUses ? quotaExhaustedCopy(maxUses) : '链接已过期，请获取新链接';
  }
  return null;
}

/**
 * 后端凭证流程：status → activate → deduct → result 回看 → 再测一次（新 session）
 * 无 ?t= 时保持纯本地演示模式；token 只保存在内存 ref，不写 storage、不写日志。
 */
export function usePassFlow() {
  const tokenRef = useRef<string | null>(null);
  const [stage, setStage] = useState<Stage>('welcome');
  const [isBackendMode, setIsBackendMode] = useState(false);
  const [linkStatus, setLinkStatus] = useState<LinkStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const t = readTokenFromUrl();
    if (t) {
      tokenRef.current = t;
      setIsBackendMode(true);
      setStatusLoading(true);
      postStatus(t)
        .then((res) => {
          setLinkStatus(res.status);
          const msg = statusNotice(res.status, res.used_count, res.max_uses);
          if (msg) setNotice(msg);
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : '链接校验失败');
        })
        .finally(() => setStatusLoading(false));
      return;
    }

    // 地址栏已清 ?t= 后，凭 result_id 回看（不扣次、不检查 token 过期）
    const savedResultId = getStored(RESULT_KEY);
    const savedSessionId = getStored(SESSION_KEY);
    if (savedResultId) {
      setIsBackendMode(true);
      setResultId(savedResultId);
      getResult(savedResultId)
        .then((res) => {
          setEvaluation(payloadToEvaluation(res.payload_json));
          setStage('result');
        })
        .catch((err: unknown) => {
          removeStored(RESULT_KEY);
          setNotice(err instanceof Error ? err.message : '结果读取失败');
        });
      return;
    }
    if (savedSessionId) {
      // 激活后刷新、尚在答题中：保留后端模式，提交时沿用 session_id
      setIsBackendMode(true);
    }
  }, []);

  /** 激活过期时区分「额度用尽」与「自然过期」，避免误报；额度按后端 max_uses 判定 */
  const activationErrorMessage = useCallback(async (err: unknown): Promise<string> => {
    const fallback = err instanceof Error ? err.message : '激活失败，请稍后重试';
    if (err instanceof ApiError && err.code === 'EXPIRED' && tokenRef.current) {
      try {
        const res = await postStatus(tokenRef.current);
        if (res.used_count >= res.max_uses) return quotaExhaustedCopy(res.max_uses);
      } catch {
        // 查询失败时保持默认文案
      }
    }
    return fallback;
  }, []);

  /** 一次激活：复用未完成的 activation_request_id 实现重试幂等，成功后清除以便下轮换新 */
  const activateNewSession = useCallback(async (t: string): Promise<string> => {
    let reqId = getStored(ACT_REQ_KEY);
    if (!reqId) {
      reqId = createActivationRequestId();
      setStored(ACT_REQ_KEY, reqId, false);
    }
    const res = await postActivate(t, reqId);
    removeStored(ACT_REQ_KEY);
    setStored(SESSION_KEY, res.session_id, false);
    return res.session_id;
  }, []);

  /** 点「开始测试」：后端模式先激活并清地址栏，本地模式直接进入答题 */
  const start = useCallback(async (): Promise<boolean> => {
    if (!isBackendMode) {
      setStage('quiz');
      return true;
    }
    const t = tokenRef.current;
    const existingSession = getStored(SESSION_KEY);
    if (!t && !existingSession) {
      setNotice('请重新打开测试链接后再开始');
      return false;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (t) {
        await activateNewSession(t);
        clearTokenFromUrl();
      }
      setStage('quiz');
      return true;
    } catch (err: unknown) {
      setNotice(await activationErrorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }, [activateNewSession, activationErrorMessage, isBackendMode]);

  /** 最后一题算分后提交：后端模式扣次，本地模式直接出结果 */
  const submit = useCallback(
    async (nextEvaluation: Evaluation): Promise<boolean> => {
      setNotice(null);
      if (!isBackendMode) {
        setEvaluation(nextEvaluation);
        setStage('result');
        return true;
      }
      const sessionId = getStored(SESSION_KEY);
      if (!sessionId) {
        setNotice('会话已失效，请重新打开链接');
        return false;
      }
      setBusy(true);
      try {
        const payload = buildPayload(nextEvaluation);
        let res;
        try {
          res = await postDeduct(sessionId, nextEvaluation.main.slug, payload);
        } catch (err) {
          if (err instanceof ApiError && err.code === 'CONCURRENT_CONFLICT') {
            res = await postDeduct(sessionId, nextEvaluation.main.slug, payload);
          } else {
            throw err;
          }
        }
        setStored(RESULT_KEY, res.result_id, true);
        removeStored(SESSION_KEY);
        setResultId(res.result_id);
        setEvaluation(nextEvaluation);
        setStage('result');
        return true;
      } catch (err: unknown) {
        setNotice(err instanceof Error ? err.message : '提交失败，请稍后重试');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [isBackendMode],
  );

  /** 「再测一次」：换新 activation_request_id 拿新 session，再扣 1 次 */
  const restart = useCallback(async (): Promise<boolean> => {
    setNotice(null);
    const t = tokenRef.current;
    if (!isBackendMode || !t) {
      if (isBackendMode) {
        setNotice('请重新打开测试链接后再测一次');
        return false;
      }
      setEvaluation(null);
      setStage('welcome');
      return true;
    }
    setBusy(true);
    try {
      removeStored(ACT_REQ_KEY);
      // 显式生成新的 activation_request_id，保证拿到新 session
      setStored(ACT_REQ_KEY, createActivationRequestId(), false);
      await activateNewSession(t);
      // 激活成功才清旧结果，失败时保留以便刷新后仍能回看上一次结果
      removeStored(RESULT_KEY);
      setResultId(null);
      setEvaluation(null);
      setStage('quiz');
      return true;
    } catch (err: unknown) {
      setNotice(await activationErrorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }, [activateNewSession, activationErrorMessage, isBackendMode]);

  const dismissNotice = useCallback(() => setNotice(null), []);

  return {
    stage,
    setStage,
    isBackendMode,
    linkStatus,
    statusLoading,
    busy,
    notice,
    evaluation,
    resultId,
    start,
    submit,
    restart,
    dismissNotice,
  };
}
