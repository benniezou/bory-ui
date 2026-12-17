import type { TagType } from '@/utils/gad/common/display'

export type CanteenDinerType = 'EMPLOYEE' | 'VISITOR' | 'CONTRACTOR' | 'OTHER'
export type CanteenMealMethod = 'DINE_IN' | 'TAKEAWAY'
export type CanteenPaymentMethod = 'CASH' | 'CARD' | 'ACCOUNT' | 'OTHER'
export type CanteenRecordSource = 'MANUAL' | 'DEVICE' | 'IMPORT' | 'API'
export type CanteenMealRecordStatus = 'NORMAL' | 'REVERSED' | 'VOID'

export interface CanteenMealRecordQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  canteenId?: string
  mealPeriodId?: string
  employeeId?: string
  dinerType?: string
  recordSource?: string
  recordStatus?: string
  externalRecordNo?: string
  mealAtFrom?: string
  mealAtTo?: string
  keyword?: string
}

export interface CanteenMealRecordVO {
  id: string
  companyId?: string | null
  mealRecordNo: string
  canteenId: string
  servicePlanId?: string | null
  mealPeriodId: string
  employeeId?: string | null
  employeeName?: string | null
  departmentId?: string | null
  dinerType?: string | null
  mealMethod?: string | null
  mealAt?: string | null
  quantity?: string | null
  grossAmount?: string | null
  subsidyAmount?: string | null
  payableAmount?: string | null
  currencyCode?: string | null
  paymentMethod?: string | null
  externalRecordNo?: string | null
  recordSource?: string | null
  recordStatus: string
  recordedBy?: string | null
  recordedAt?: string | null
  remark?: string | null
  createdAt?: string | null
}

export interface CanteenMealRecordCreatePayload {
  companyId: string
  canteenId: string
  servicePlanId?: string | null
  mealPeriodId: string
  employeeId?: string | null
  employeeName?: string | null
  departmentId?: string | null
  dinerType?: CanteenDinerType | null
  mealMethod?: CanteenMealMethod | null
  mealAt: string
  quantity: number
  grossAmount: number
  currencyCode: string
  paymentMethod?: CanteenPaymentMethod | null
  externalRecordNo?: string | null
  recordSource?: CanteenRecordSource | null
  remark?: string | null
  changeReason?: string | null
}

export interface CanteenMealRecordUpdatePayload {
  companyId: string
  mealMethod?: string | null
  paymentMethod?: string | null
  employeeName?: string | null
  departmentId?: string | null
  remark?: string | null
  changeReason?: string | null
}

export interface CanteenMealRecordVoidPayload {
  companyId: string
  reason: string
  changeReason?: string | null
}

export const CANTEEN_DINER_TYPE_OPTIONS: Array<{ value: CanteenDinerType; label: string }> = [
  { value: 'EMPLOYEE', label: '员工' },
  { value: 'VISITOR', label: '访客' },
  { value: 'CONTRACTOR', label: '外包人员' },
  { value: 'OTHER', label: '其他' }
]

export const CANTEEN_MEAL_METHOD_OPTIONS: Array<{ value: CanteenMealMethod; label: string }> = [
  { value: 'DINE_IN', label: '堂食' },
  { value: 'TAKEAWAY', label: '外带' }
]

export const CANTEEN_PAYMENT_METHOD_OPTIONS: Array<{ value: CanteenPaymentMethod; label: string }> = [
  { value: 'CASH', label: '现金' },
  { value: 'CARD', label: '刷卡' },
  { value: 'ACCOUNT', label: '记账' },
  { value: 'OTHER', label: '其他' }
]

export const CANTEEN_RECORD_SOURCE_OPTIONS: Array<{ value: CanteenRecordSource; label: string }> = [
  { value: 'MANUAL', label: '手工录入' },
  { value: 'DEVICE', label: '设备采集' },
  { value: 'IMPORT', label: '批量导入' },
  { value: 'API', label: '接口接入' }
]

export const CANTEEN_MEAL_RECORD_STATUS_OPTIONS: Array<{
  value: CanteenMealRecordStatus
  label: string
}> = [
  { value: 'NORMAL', label: '正常' },
  { value: 'REVERSED', label: '已冲销' },
  { value: 'VOID', label: '已作废' }
]

export const CANTEEN_EXTERNAL_REQUIRED_SOURCES: CanteenRecordSource[] = ['DEVICE', 'IMPORT', 'API']

export function dinerTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_DINER_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function mealMethodLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_MEAL_METHOD_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function paymentMethodLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_PAYMENT_METHOD_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function recordSourceLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_RECORD_SOURCE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function mealRecordStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_MEAL_RECORD_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function mealRecordStatusTagType(value?: string | null): TagType {
  if (value === 'NORMAL') return 'success'
  if (value === 'REVERSED') return 'warning'
  if (value === 'VOID') return 'danger'
  return 'info'
}
