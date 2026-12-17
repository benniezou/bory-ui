import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type VehicleHistoryBusinessType =
  | 'VEHICLE'
  | 'APPLICATION'
  | 'DISPATCH'
  | 'TRIP'
  | 'MAINTENANCE'
  | 'EXPENSE'
  | 'ACCIDENT'
  | 'OTHER'

export type VehicleHistoryChangeType =
  | 'CREATE'
  | 'UPDATE'
  | 'REVIEW'
  | 'CONFIRM'
  | 'DEPART'
  | 'RETURN'
  | 'STATUS_CHANGE'
  | 'CANCEL'
  | 'REVERSE'

export interface VehicleHistoryQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  businessType?: string
  businessId?: string
  changeType?: string
  operatorId?: string
  fromTime?: string
  toTime?: string
}

export interface VehicleHistoryVO {
  id: Id
  companyId?: string | null
  businessType?: VehicleHistoryBusinessType | string | null
  businessId?: string | null
  changeType?: VehicleHistoryChangeType | string | null
  beforeSnapshot?: string | null
  afterSnapshot?: string | null
  changeReason?: string | null
  operatorId?: string | null
  operatedAt?: string | null
}

export const BUSINESS_TYPE_OPTIONS: Array<{ value: VehicleHistoryBusinessType; label: string }> = [
  { value: 'VEHICLE', label: '车辆' },
  { value: 'APPLICATION', label: '用车申请' },
  { value: 'DISPATCH', label: '车辆调度' },
  { value: 'TRIP', label: '行程' },
  { value: 'MAINTENANCE', label: '维修保养' },
  { value: 'EXPENSE', label: '费用' },
  { value: 'ACCIDENT', label: '事故' },
  { value: 'OTHER', label: '其他' }
]

export const CHANGE_TYPE_OPTIONS: Array<{ value: VehicleHistoryChangeType; label: string }> = [
  { value: 'CREATE', label: '创建' },
  { value: 'UPDATE', label: '更新' },
  { value: 'REVIEW', label: '审核' },
  { value: 'CONFIRM', label: '确认' },
  { value: 'DEPART', label: '出发' },
  { value: 'RETURN', label: '返回' },
  { value: 'STATUS_CHANGE', label: '状态变更' },
  { value: 'CANCEL', label: '取消' },
  { value: 'REVERSE', label: '反冲' }
]

export function businessTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = BUSINESS_TYPE_OPTIONS.find((item: { value: string; label: string }) => item.value === value)
  return found ? found.label : value
}

export function changeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CHANGE_TYPE_OPTIONS.find((item: { value: string; label: string }) => item.value === value)
  return found ? found.label : value
}

export function changeTypeTagType(value?: string | null): TagType {
  if (!value) return 'info'
  if (value === 'CREATE' || value === 'CONFIRM' || value === 'RETURN') return 'success'
  if (value === 'REVIEW' || value === 'UPDATE' || value === 'STATUS_CHANGE' || value === 'DEPART') return 'warning'
  if (value === 'CANCEL' || value === 'REVERSE') return 'danger'
  return 'info'
}
