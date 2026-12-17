import type { TagType } from '@/utils/gad/common/display'

export type ResourceHandoverType =
  | 'PERSON_CHANGE'
  | 'DEPT_CHANGE'
  | 'RESPONSIBILITY_CHANGE'
  | 'RETURN'
export type ResourceHandoverStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'

export interface ResourceHandoverQuery {
  companyId: string
  handoverType?: ResourceHandoverType | ''
  status?: ResourceHandoverStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceHandoverLineVO {
  id: string
  handoverId: string
  lineNo: number | null
  resourceId: string
  allocationId: string | null
  handoverQty: string | null
  beforeStatus: string | null
  afterStatus: string | null
  conditionNote: string | null
  receiverConfirmed: number | null
  createdAt: string | null
}

export interface ResourceHandoverVO {
  id: string
  companyId: string
  handoverNo: string
  handoverType: string
  handoverDate: string | null
  fromEmployeeId: string | null
  toEmployeeId: string | null
  fromDeptId: string | null
  toDeptId: string | null
  reason: string | null
  status: string
  submittedBy: string | null
  submittedAt: string | null
  confirmedBy: string | null
  confirmedAt: string | null
  remark: string | null
  createdAt: string | null
  lines?: ResourceHandoverLineVO[] | null
}

export interface ResourceHandoverLinePayload {
  resourceId: string
  allocationId?: string | null
  handoverQty?: number | null
  conditionNote?: string | null
}

export interface ResourceHandoverUpsertPayload {
  companyId: string
  handoverType: ResourceHandoverType
  handoverDate: string
  fromEmployeeId?: string | null
  toEmployeeId?: string | null
  fromDeptId?: string | null
  toDeptId?: string | null
  reason: string
  remark?: string | null
  lines?: ResourceHandoverLinePayload[]
}

export const HANDOVER_TYPE_OPTIONS: Array<{ value: ResourceHandoverType; label: string }> = [
  { value: 'PERSON_CHANGE', label: '人员变动' },
  { value: 'DEPT_CHANGE', label: '部门变动' },
  { value: 'RESPONSIBILITY_CHANGE', label: '职责变动' },
  { value: 'RETURN', label: '离职归还' }
]

export const HANDOVER_STATUS_OPTIONS: Array<{ value: ResourceHandoverStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'CANCELLED', label: '已取消' }
]

export const HANDOVER_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'SUBMITTED']

const HANDOVER_TYPE_LABELS: Record<string, string> = {
  PERSON_CHANGE: '人员变动',
  DEPT_CHANGE: '部门变动',
  RESPONSIBILITY_CHANGE: '职责变动',
  RETURN: '离职归还'
}

const HANDOVER_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  CONFIRMED: '已确认',
  REJECTED: '已驳回',
  CANCELLED: '已取消'
}

const HANDOVER_STATUS_TAG_TYPES: Record<string, TagType> = {
  DRAFT: 'info',
  SUBMITTED: 'warning',
  CONFIRMED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'info'
}

export function handoverTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return HANDOVER_TYPE_LABELS[value] ?? value
}

export function handoverStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return HANDOVER_STATUS_LABELS[value] ?? value
}

export function handoverStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return HANDOVER_STATUS_TAG_TYPES[value] ?? 'info'
}
