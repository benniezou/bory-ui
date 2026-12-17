import type { TagType } from '@/utils/gad/common/display'

export type ServicePlanStatus = 'PLANNED' | 'READY' | 'SERVING' | 'COMPLETED' | 'CANCELLED'

export const SERVICE_PLAN_STATUS_OPTIONS: Array<{ value: ServicePlanStatus; label: string }> = [
  { value: 'PLANNED', label: '待供餐' },
  { value: 'READY', label: '已就绪' },
  { value: 'SERVING', label: '供餐中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export function servicePlanStatusLabel(value?: string | null): string {
  return SERVICE_PLAN_STATUS_OPTIONS.find((item: { value: ServicePlanStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function servicePlanStatusTagType(value?: string | null): TagType {
  if (value === 'READY') return 'warning'
  if (value === 'SERVING') return 'warning'
  if (value === 'COMPLETED') return 'success'
  if (value === 'CANCELLED') return 'danger'
  return 'info'
}

export interface ServicePlanQuery {
  companyId: string
  pageNum: number
  pageSize: number
  canteenId?: string
  mealPeriodId?: string
  serviceStatus?: string
  serviceDateFrom?: string
  serviceDateTo?: string
  keyword?: string
}

export interface ServicePlanVO {
  id: string
  companyId: string
  canteenId: string
  planNo: string | null
  planName: string
  serviceDate: string | null
  mealPeriodId: string
  menuId: string | null
  expectedPeople: number | null
  plannedPortions: string | null
  actualPortions: string | null
  serviceStatus: string
  confirmedBy: string | null
  confirmedAt: string | null
  completedAt: string | null
  remark: string | null
  createdBy?: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface ServicePlanUpsertPayload {
  companyId: string
  canteenId: string
  planName: string
  serviceDate: string
  mealPeriodId: string
  menuId?: string | null
  expectedPeople?: number | null
  plannedPortions?: number | null
  actualPortions?: number | null
  serviceStatus?: string | null
  remark?: string | null
  changeReason?: string | null
}

export interface ServicePlanActionPayload {
  actualPortions?: number | null
  reason?: string | null
}
