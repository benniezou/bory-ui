import type { TagType } from '@/utils/gad/common/display'

export type HistoryBusinessType = 'CANTEEN' | 'MENU' | 'SERVICE_PLAN' | 'ELIGIBILITY' | 'MEAL_RECORD' | 'EXPENSE'
export type HistoryChangeType = 'CREATE' | 'UPDATE' | 'CONFIRM' | 'PUBLISH' | 'CANCEL' | 'REVERSE' | 'STATUS_CHANGE'

export const HISTORY_BUSINESS_TYPE_OPTIONS: Array<{ value: HistoryBusinessType; label: string }> = [
  { value: 'CANTEEN', label: '餐厅' },
  { value: 'MENU', label: '菜单' },
  { value: 'SERVICE_PLAN', label: '供餐计划' },
  { value: 'ELIGIBILITY', label: '就餐资格' },
  { value: 'MEAL_RECORD', label: '就餐记录' },
  { value: 'EXPENSE', label: '费用' }
]

export const HISTORY_CHANGE_TYPE_OPTIONS: Array<{ value: HistoryChangeType; label: string }> = [
  { value: 'CREATE', label: '创建' },
  { value: 'UPDATE', label: '修改' },
  { value: 'CONFIRM', label: '确认' },
  { value: 'PUBLISH', label: '发布' },
  { value: 'CANCEL', label: '取消' },
  { value: 'REVERSE', label: '冲正' },
  { value: 'STATUS_CHANGE', label: '状态变更' }
]

export function historyBusinessTypeLabel(value?: string | null): string {
  return HISTORY_BUSINESS_TYPE_OPTIONS.find((item: { value: HistoryBusinessType; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function historyChangeTypeLabel(value?: string | null): string {
  return HISTORY_CHANGE_TYPE_OPTIONS.find((item: { value: HistoryChangeType; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function historyChangeTypeTagType(value?: string | null): TagType {
  if (value === 'CREATE') return 'success'
  if (value === 'PUBLISH' || value === 'CONFIRM') return 'success'
  if (value === 'CANCEL' || value === 'REVERSE') return 'danger'
  if (value === 'UPDATE') return 'warning'
  return 'info'
}

export interface BusinessHistoryQuery {
  companyId: string
  pageNum: number
  pageSize: number
  businessType?: string
  businessId?: string
  changeType?: string
  operatorId?: string
  operatedFrom?: string
  operatedTo?: string
}

export interface BusinessHistoryVO {
  id: string
  companyId: string
  businessType: string
  businessId: string | null
  changeType: string
  beforeSnapshot: string | null
  afterSnapshot: string | null
  changeReason: string | null
  operatorId: string | null
  operatedAt: string | null
  createdAt: string | null
}
