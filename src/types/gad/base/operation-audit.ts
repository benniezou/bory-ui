import type { TagType } from '@/utils/gad/common/display'

export const AUDIT_ACTION_CODES = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'ENABLE',
  'DISABLE',
  'SUBMIT',
  'APPROVE',
  'REJECT',
  'CANCEL',
  'BIND',
  'UNBIND'
] as const

export type AuditActionCode = (typeof AUDIT_ACTION_CODES)[number]

export interface AuditQuery {
  companyId: string
  pageNum: number
  pageSize: number
  businessDomain?: string
  businessType?: string
  businessId?: string
  actionCode?: string
  operatorId?: string
  operatorName?: string
  startTime?: string
  endTime?: string
}

export interface OperationAuditVO {
  id: string
  companyId?: string | null
  businessDomain: string
  businessType: string
  businessId: string
  actionCode: string
  beforeSnapshot?: string | null
  afterSnapshot?: string | null
  changeReason?: string | null
  operatorId?: string | null
  operatorName?: string | null
  sourceRequestId?: string | null
  sourceIp?: string | null
  operatedAt?: string | null
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  CREATE: '新增',
  UPDATE: '修改',
  DELETE: '删除',
  ENABLE: '启用',
  DISABLE: '停用',
  SUBMIT: '提交',
  APPROVE: '通过',
  REJECT: '驳回',
  CANCEL: '取消',
  BIND: '绑定',
  UNBIND: '解绑'
}

const AUDIT_ACTION_TAG_TYPES: Record<string, TagType> = {
  CREATE: 'success',
  UPDATE: 'info',
  DELETE: 'danger',
  ENABLE: 'success',
  DISABLE: 'warning',
  SUBMIT: 'info',
  APPROVE: 'success',
  REJECT: 'danger',
  CANCEL: 'warning',
  BIND: 'success',
  UNBIND: 'warning'
}

export const AUDIT_ACTION_OPTIONS: Array<{ value: AuditActionCode; label: string }> =
  AUDIT_ACTION_CODES.map((code) => ({
    value: code,
    label: `${AUDIT_ACTION_LABELS[code]}（${code}）`
  }))

export function auditActionLabel(code?: string | null): string {
  if (!code) return '—'
  return AUDIT_ACTION_LABELS[code] || code
}

export function auditActionTagType(code?: string | null): TagType {
  if (!code) return 'info'
  return AUDIT_ACTION_TAG_TYPES[code] ?? 'info'
}

/**
 * 审计快照列是 MySQL JSON；能解析时按 JSON 美化展示，否则原样返回。
 */
export function formatAuditSnapshot(value?: string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}
