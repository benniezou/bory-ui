import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 资源调拨类型（`/gad/resource/allocation`）。
 */

export type ResourceAllocationStatus = 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'RECALLED' | 'CLOSED'

export type ResourceAllocationChangeType = 'ALLOCATE' | 'CHANGE' | 'TRANSFER' | 'RECALL' | 'EXPIRE' | 'CLOSE'

export interface ResourceAllocationQuery {
  pageNum: number
  pageSize: number
  companyId: string
  resourceId?: string
  status?: string
  targetType?: string
  targetDeptId?: string
  targetEmployeeId?: string
  keyword?: string
}

export interface ResourceAllocationDepartmentVO {
  id: string
  allocationId?: string | null
  companyId?: string | null
  deptId?: string | null
  usageScope?: string | null
  validFrom?: string | null
  validTo?: string | null
  status?: string | null
  createdAt?: string | null
}

export interface ResourceAllocationVO {
  id: string
  companyId?: string | null
  allocationNo?: string | null
  resourceId?: string | null
  applicationId?: string | null
  applicationLineId?: string | null
  allocationType?: string | null
  targetType?: string | null
  targetDeptId?: string | null
  targetEmployeeId?: string | null
  targetLocationId?: string | null
  allocatedQty?: string | null
  validFrom?: string | null
  validTo?: string | null
  status?: ResourceAllocationStatus | string | null
  managerDeptId?: string | null
  managerEmployeeId?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  endedBy?: string | null
  endedAt?: string | null
  endReason?: string | null
  createdAt?: string | null
  departments?: ResourceAllocationDepartmentVO[] | null
}

export interface ResourceAllocationHistoryQuery {
  pageNum: number
  pageSize: number
  companyId: string
  resourceId?: string
  allocationId?: string
  changeType?: string
}

export interface ResourceAllocationHistoryVO {
  id: string
  companyId?: string | null
  resourceId?: string | null
  allocationId?: string | null
  changeType?: ResourceAllocationChangeType | string | null
  beforeSnapshot?: string | null
  afterSnapshot?: string | null
  changeReason?: string | null
  sourceType?: string | null
  sourceId?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  createdAt?: string | null
}

export interface ResourceAllocationActionPayload {
  changeReason: string
}

export const RESOURCE_ALLOCATION_STATUS_OPTIONS: Array<{ value: ResourceAllocationStatus; label: string }> = [
  { value: 'PENDING', label: '待生效' },
  { value: 'ACTIVE', label: '生效中' },
  { value: 'EXPIRED', label: '已到期' },
  { value: 'RECALLED', label: '已召回' },
  { value: 'CLOSED', label: '已终止' }
]

export const RESOURCE_ALLOCATION_HISTORY_CHANGE_TYPE_OPTIONS: Array<{ value: ResourceAllocationChangeType; label: string }> = [
  { value: 'ALLOCATE', label: '分配' },
  { value: 'CHANGE', label: '变更' },
  { value: 'TRANSFER', label: '转移' },
  { value: 'RECALL', label: '召回' },
  { value: 'EXPIRE', label: '到期' },
  { value: 'CLOSE', label: '终止' }
]

export const RESOURCE_ALLOCATION_TARGET_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'COMPANY', label: '公司' },
  { value: 'DEPARTMENT', label: '部门' },
  { value: 'PERSON', label: '人员' },
  { value: 'PUBLIC_AREA', label: '公共区域' },
  { value: 'MULTI_DEPARTMENT', label: '多部门' }
]

export function resourceAllocationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'PENDING') return '待生效'
  if (value === 'ACTIVE') return '生效中'
  if (value === 'EXPIRED') return '已到期'
  if (value === 'RECALLED') return '已召回'
  if (value === 'CLOSED') return '已终止'
  return value
}

export function resourceAllocationStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'PENDING') return 'warning'
  if (value === 'RECALLED') return 'danger'
  return 'info'
}

export function resourceAllocationChangeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ALLOCATE') return '分配'
  if (value === 'CHANGE') return '变更'
  if (value === 'TRANSFER') return '转移'
  if (value === 'RECALL') return '召回'
  if (value === 'EXPIRE') return '到期'
  if (value === 'CLOSE') return '终止'
  return value
}

export function resourceAllocationTargetTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const option = RESOURCE_ALLOCATION_TARGET_TYPE_OPTIONS.find((item: { value: string; label: string }) => item.value === value)
  return option ? option.label : value
}
