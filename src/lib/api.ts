import type { Evaluation } from '../types';

/** production 环境配置（Origin 白名单：https://lilorange.cn） */
export const API_BASE = 'https://api.lilorange.cn';
export const APP_ID = 'fruit_v1';

export type LinkStatus = 'not_delivered' | 'unused' | 'active' | 'expired';

export interface StatusResponse {
  status: LinkStatus;
  used_count: number;
  max_uses: number;
  remaining: number;
  delivered_at: number | null;
  first_open_at: number | null;
  expires_at: number | null;
  has_active_session: boolean;
}

export interface ActivateResponse {
  status: 'active';
  used_count: number;
  max_uses: number;
  remaining: number;
  expires_at: number | null;
  session_id: string;
  session_expires_at: number | null;
}

export interface DeductResponse {
  result_id: string;
  used_count: number;
  max_uses: number;
  remaining: number;
  expires_at: number | null;
  recovered: boolean;
}

/** 额度用尽错误体不含 max_uses，文案不写死次数；告知具体额度时用 status 返回的 max_uses */
export function quotaExhaustedCopy(maxUses?: number): string {
  return maxUses && maxUses > 0 ? `本链接 ${maxUses} 次机会已用完` : '本链接的使用次数已用完';
}

export interface PayloadV1 {
  schema_version: 1;
  fruit_code: string;
  personality: {
    id: string;
    fruitName: string;
    slug: string;
    name: string;
    catchphrase: string;
    subtitle: string;
    corePersonality: string;
    motivation: string;
    dailyBehaviors: string[];
    innerConflict: string;
    strengths: string;
    weaknesses: string;
    relationships: string;
    keywords: string;
    behaviorProfile: string[];
    resonance: string;
    warmEgg: string;
    piercingSummary: string;
    accent: string;
    softBg: string;
  };
  scores: {
    id: string;
    score: number;
    displayScore: number;
    coreRate: number;
    auxRate: number;
    generalRate: number;
  }[];
  tieBreak: {
    triggered: boolean;
    level: 'score' | 'core' | 'aux' | 'general' | 'priority' | null;
    tiedIds: string[];
  };
}

export interface ResultResponse {
  result_id: string;
  app_id: string;
  fruit_code: string;
  schema_version: number;
  payload_json: PayloadV1;
  created_at: number;
}

/** 错误码 → 前端文案（绝不展示技术细节或 token） */
const ERROR_COPY: Record<string, string> = {
  INVALID_TOKEN: '链接格式不对，请检查是否复制完整',
  INVALID_PARAMS: '请求参数有误，请稍后重试',
  INVALID_JSON: '请求格式有误，请稍后重试',
  SCHEMA_VERSION_MISMATCH: '结果版本不匹配，请刷新页面重试',
  FRUIT_CODE_MISMATCH: '结果校验失败，请重新测试',
  ORIGIN_NOT_ALLOWED: '当前访问地址未授权，请联系工作人员',
  APP_DISABLED: '测试已暂停开放',
  NOT_FOUND: '链接不存在，请确认来源',
  QUOTA_EXHAUSTED: quotaExhaustedCopy(),
  EXPIRED: '链接已过期，请获取新链接',
  NOT_ACTIVATED: '链接尚未激活，请重新打开链接',
  PAYLOAD_CONFLICT: '本次测试状态冲突，请重新开始',
  CONCURRENT_CONFLICT: '操作冲突，请稍后重试',
  SESSION_INVALID: '会话已失效，请重新打开链接',
  NOT_DELIVERED: '链接尚未发货，请稍后再试',
  PAYLOAD_TOO_LARGE: '结果数据过大，请稍后重试',
  UNSUPPORTED_MEDIA_TYPE: '请求格式有误，请稍后重试',
  RATE_LIMITED: '请求太频繁，请稍后再试',
  INTERNAL_ERROR: '服务暂时异常，请稍后重试',
  NETWORK_ERROR: '连接服务超时，请确认网络代理已开启后重试',
};

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    public readonly requestId?: string,
  ) {
    super(ERROR_COPY[code] ?? '出了一点小问题，请稍后重试');
    this.name = 'ApiError';
  }
}

/** 统一请求：token 只出现在 POST body，绝不进入 URL；不带 Cookie、不缓存 */
const REQUEST_TIMEOUT_MS = 12000;

async function request<T>(path: string, method: 'GET' | 'POST', body?: Record<string, unknown>): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 0);
  } finally {
    window.clearTimeout(timer);
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // 非 JSON 响应按状态码兜底
  }

  if (!response.ok) {
    const errObj = (data as { error?: { code?: string; request_id?: string } } | null)?.error;
    const code = errObj?.code ?? (response.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL_ERROR');
    throw new ApiError(code, response.status, errObj?.request_id);
  }
  return data as T;
}

/** ① 只读查询链接状态（不激活、不扣次） */
export function postStatus(t: string): Promise<StatusResponse> {
  return request<StatusResponse>('/api/status', 'POST', { t });
}

/** ② 激活并取得 session（同一 activation_request_id 幂等） */
export function postActivate(t: string, activationRequestId: string): Promise<ActivateResponse> {
  return request<ActivateResponse>('/api/activate', 'POST', {
    t,
    activation_request_id: activationRequestId,
  });
}

/** ③ 提交结果并扣次 */
export function postDeduct(
  sessionId: string,
  fruitCode: string,
  payloadJson: PayloadV1,
): Promise<DeductResponse> {
  return request<DeductResponse>('/api/deduct', 'POST', {
    session_id: sessionId,
    fruit_code: fruitCode,
    payload_json: payloadJson,
    app_id: APP_ID,
  });
}

/** ④ 凭 result_id 回看结果（不扣次、不检查 token 过期） */
export function getResult(resultId: string): Promise<ResultResponse> {
  return request<ResultResponse>(`/api/result?result_id=${encodeURIComponent(resultId)}`, 'GET');
}

/** 生成 128-bit 随机 activation_request_id（base64url，22 位 [A-Za-z0-9_-]） */
export function createActivationRequestId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 从落地页 URL 读取 ?t=；调用方负责读完即清地址栏 */
export function readTokenFromUrl(): string | null {
  const raw = new URLSearchParams(window.location.search).get('t');
  return raw && raw.trim() ? raw.trim() : null;
}

/** 激活成功后仅删除地址栏里的 t，保留 sharecode 等平台参数（红线 2） */
export function clearTokenFromUrl(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete('t');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

/** 构造严格 payload v1：仅 3 个顶层字段 + 可选 scores / tieBreak，显式列出 20 个 personality 字段 */
export function buildPayload(evaluation: Evaluation): PayloadV1 {
  const p = evaluation.main;
  return {
    schema_version: 1,
    fruit_code: p.slug,
    personality: {
      id: p.id,
      fruitName: p.fruitName,
      slug: p.slug,
      name: p.name,
      catchphrase: p.catchphrase,
      subtitle: p.subtitle,
      corePersonality: p.corePersonality,
      motivation: p.motivation,
      dailyBehaviors: [...p.dailyBehaviors],
      innerConflict: p.innerConflict,
      strengths: p.strengths,
      weaknesses: p.weaknesses,
      relationships: p.relationships,
      keywords: p.keywords,
      behaviorProfile: [...p.behaviorProfile],
      resonance: p.resonance,
      warmEgg: p.warmEgg,
      piercingSummary: p.piercingSummary,
      accent: p.accent,
      softBg: p.softBg,
    },
    scores: evaluation.scores.map((s) => ({
      id: s.id,
      score: s.score,
      displayScore: s.displayScore,
      coreRate: s.coreRate,
      auxRate: s.auxRate,
      generalRate: s.generalRate,
    })),
    tieBreak: {
      triggered: evaluation.tieBreak.triggered,
      level: evaluation.tieBreak.level,
      tiedIds: [...evaluation.tieBreak.tiedIds],
    },
  };
}
