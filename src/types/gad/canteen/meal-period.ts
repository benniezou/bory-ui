import type { TagType } from '@/utils/gad/common/display'

export type MealPeriodStatus = 'ACTIVE' | 'INACTIVE'
export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'NIGHT' | 'OTHER'

export const MEAL_PERIOD_STATUS_OPTIONS: Array<{ value: MealPeriodStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export const MEAL_TYPE_OPTIONS: Array<{ value: MealType; label: string }> = [
  { value: 'BREAKFAST', label: '早餐' },
  { value: 'LUNCH', label: '午餐' },
  { value: 'DINNER', label: '晚餐' },
  { value: 'NIGHT', label: '夜宵' },
  { value: 'OTHER', label: '其他' }
]

export function mealPeriodStatusLabel(value?: string | null): string {
  return MEAL_PERIOD_STATUS_OPTIONS.find((item: { value: MealPeriodStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function mealPeriodStatusTagType(value?: string | null): TagType {
  return value === 'ACTIVE' ? 'success' : 'info'
}

export function mealTypeLabel(value?: string | null): string {
  return MEAL_TYPE_OPTIONS.find((item: { value: MealType; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export interface MealPeriodQuery {
  companyId: string
  pageNum: number
  pageSize: number
  canteenId?: string
  mealType?: string
  status?: string
  keyword?: string
}

export interface MealPeriodVO {
  id: string
  companyId: string
  canteenId: string
  mealCode: string
  mealName: string
  mealType: string
  serviceStartTime: string | null
  serviceEndTime: string | null
  bookingRequired: number | null
  bookingCutoffMinutes: number | null
  defaultPrice: string | null
  currencyCode: string | null
  status: string
  sortOrder: number | null
  createdAt: string | null
  updatedAt: string | null
}

export interface MealPeriodUpsertPayload {
  companyId: string
  canteenId: string
  mealCode: string
  mealName: string
  mealType: string
  serviceStartTime: string
  serviceEndTime: string
  bookingRequired?: number | null
  bookingCutoffMinutes?: number | null
  defaultPrice?: number | null
  currencyCode?: string | null
  status?: string | null
  sortOrder?: number | null
  changeReason?: string | null
}
