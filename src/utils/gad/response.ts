import type { GadPageResult } from '@/types/gad/common/api'

/**
 * BORY Axios 响应适配层（GAD-FE-04.4.1）。
 *
 * 背景：BORY 的 `request.ts` 可能已经在拦截器里返回 `response.data`，也可能仍返回完整
 * `AjaxResult`。页面如果无条件写 `res.data`，前者会再剥一层，详情/分页直接变 undefined。
 *
 * 这里只在**同时出现信封标记和 `data` 字段**时才解包：
 * - `{ code, msg, data }` / `{ code, message, data }` → 取 data；
 * - `{ code, msg, rows, total }`（TableDataInfo）→ 原样返回，不取 data；
 * - 已经解包的业务对象（没有 code/msg/success/message 标记）→ 原样返回；
 * - 业务对象自带同名 `data` 字段时，因为没有信封标记，也不会被误剥。
 *
 * 不抛业务异常：`success:false` 的动作结果需要原样交给页面展示 blockers。
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasEnvelopeMarker(value: Record<string, unknown>): boolean {
  return 'code' in value || 'msg' in value || 'success' in value || 'message' in value
}

export function unwrapGadResponse<T>(response: unknown): T {
  if (!isRecord(response)) {
    return response as T
  }

  // 少数工程会把原始 AxiosResponse 透传出来；先剥掉这一层，再判断信封。
  if (
    'status' in response
    && 'data' in response
    && ('config' in response || 'headers' in response)
  ) {
    return unwrapGadResponse<T>(response.data)
  }

  if (!hasEnvelopeMarker(response)) {
    return response as T
  }
  if ('data' in response) {
    return response.data as T
  }
  return response as T
}

/**
 * 分页统一成 `{ rows, total }`。
 *
 * 兼容三种真实形态：
 * - TableDataInfo：`{ rows, total }`；
 * - 已解包 Page：`{ records, total }`（MyBatis-Plus 序列化）；
 * - 老接口直接返回数组。
 */
export function normalizeGadPage<T>(value: unknown): GadPageResult<T> {
  if (Array.isArray(value)) {
    return { rows: value as T[], total: value.length }
  }
  if (!isRecord(value)) {
    return { rows: [], total: 0 }
  }

  const rows = Array.isArray(value.rows)
    ? (value.rows as T[])
    : Array.isArray(value.records)
      ? (value.records as T[])
      : []

  const rawTotal =
    typeof value.total === 'number'
      ? value.total
      : typeof value.total === 'string' && value.total.trim() !== ''
        ? Number(value.total)
        : rows.length
  const total = Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : rows.length
  return { rows, total }
}

/** 列表型下拉兼容 `rows` / `data` / 裸数组，拒绝把对象当数组用。 */
export function normalizeGadRows<T>(value: unknown): T[] {
  if (Array.isArray(value)) {
    return value as T[]
  }
  if (!isRecord(value)) {
    return []
  }
  if (Array.isArray(value.rows)) {
    return value.rows as T[]
  }
  if (Array.isArray(value.data)) {
    return value.data as T[]
  }
  return []
}
