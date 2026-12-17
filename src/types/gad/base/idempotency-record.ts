import type { TagType } from '@/utils/gad/common/display'

export type ProcessStatus = 'PROCESSING' | 'SUCCESS' | 'FAILED'

export interface IdempotencyRecordQuery {
  companyId: string
  pageNum: number
  pageSize: number
  idempotencyKey?: string
  businessDomain?: string
  businessType?: string
  businessId?: string
  actionCode?: string
  processStatus?: string
  startTime?: string
  endTime?: string
}

export interface IdempotencyRecordVO {
  id: string
  companyId?: string | null
  idempotencyKey: string
  businessDomain: string
  businessType: string
  actionCode: string
  requestDigest: string
  processStatus?: ProcessStatus | string | null
  businessId?: string | null
  responseSnapshot?: string | null
  errorCode?: string | null
  errorMessage?: string | null
  createdAt?: string | null
  completedAt?: string | null
  expiresAt?: string | null
}

export interface IdempotencyAcquirePayload {
  companyId: string
  idempotencyKey: string
  businessDomain: string
  businessType: string
  actionCode: string
  requestDigest: string
  expiresAt?: string | null
}

export interface IdempotencyCompletePayload {
  companyId: string
  idempotencyKey: string
  requestDigest: string
  businessId?: string | null
  responseSnapshot?: string | null
  expiresAt?: string | null
}

export interface IdempotencyFailPayload {
  companyId: string
  idempotencyKey: string
  requestDigest: string
  errorCode?: string | null
  errorMessage: string
}

export interface IdempotencyAcquireVO {
  acquired: boolean
  replayed: boolean
  record: IdempotencyRecordVO
}

export const IDEMPOTENCY_STATUS_OPTIONS: Array<{ value: ProcessStatus; label: string }> = [
  { value: 'PROCESSING', label: 'PROCESSING（处理中）' },
  { value: 'SUCCESS', label: 'SUCCESS（成功）' },
  { value: 'FAILED', label: 'FAILED（失败）' }
]

/** 请求摘要必须是 64 位十六进制 SHA-256 值，与后端校验一致 */
export const REQUEST_DIGEST_PATTERN = /^[0-9a-fA-F]{64}$/

export function processStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'PROCESSING') return '处理中'
  if (value === 'SUCCESS') return '成功'
  if (value === 'FAILED') return '失败'
  return value
}

export function processStatusTagType(value?: string | null): TagType {
  if (value === 'SUCCESS') return 'success'
  if (value === 'FAILED') return 'danger'
  if (value === 'PROCESSING') return 'warning'
  return 'info'
}

export function isRequestDigest(value?: string | null): boolean {
  return REQUEST_DIGEST_PATTERN.test((value ?? '').trim())
}

/**
 * 响应快照列是 MySQL JSON；能解析时按 JSON 美化展示，否则原样返回。
 */
export function formatResponseSnapshot(value?: string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

/** 响应快照非空时必须是合法且非 null 的 JSON（后端拒绝空串/JSON null）。 */
export function validateResponseSnapshot(value: string): string | null {
  const text = value.trim()
  if (text === '') return null
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed === null) {
      return '响应快照必须是合法 JSON，不能为 null'
    }
    return null
  } catch {
    return '响应快照必须是合法 JSON 文本，如 {"ok":true}'
  }
}
