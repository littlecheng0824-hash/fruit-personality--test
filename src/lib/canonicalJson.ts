/**
 * canonicalJson（V-4：与后端 src/lib/canonical-json.ts 逐字节一致）
 *  - 递归按 key 的 UTF-16 code unit 字典序排序（JS 字符串比较即 UTF-16 code unit 顺序）
 *  - 移除对象成员间空白，数组保持原顺序
 *  - 数字拒绝 NaN / Infinity，-0 归一为 0
 *  - undefined 成员忽略（与 JSON.stringify 一致）
 */
function sortValue(value: unknown): unknown {
  if (value === null) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('NON_FINITE_NUMBER');
    if (Object.is(value, -0)) return 0;
    return value;
  }
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map((item) => sortValue(item));
  if (typeof value === 'object') {
    const src = value as Record<string, unknown>;
    const keys = Object.keys(src).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      const v = src[key];
      if (v === undefined) continue;
      out[key] = sortValue(v);
    }
    return out;
  }
  throw new Error('UNSUPPORTED_VALUE');
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

/** UTF-8 → SHA-256 → 小写 hex（64 位） */
export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
