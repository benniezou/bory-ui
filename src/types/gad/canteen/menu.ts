import type { TagType } from '@/utils/gad/common/display'

export type MenuStatus = 'DRAFT' | 'PUBLISHED' | 'EXPIRED' | 'CANCELLED'
export type MenuType = 'DAILY' | 'WEEKLY' | 'SPECIAL' | 'FESTIVAL'

export const MENU_STATUS_OPTIONS: Array<{ value: MenuStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'PUBLISHED', label: '已发布' },
  { value: 'EXPIRED', label: '已失效' },
  { value: 'CANCELLED', label: '已取消' }
]

export const MENU_TYPE_OPTIONS: Array<{ value: MenuType; label: string }> = [
  { value: 'DAILY', label: '每日菜单' },
  { value: 'WEEKLY', label: '每周菜单' },
  { value: 'SPECIAL', label: '特色菜单' },
  { value: 'FESTIVAL', label: '节日菜单' }
]

export function menuStatusLabel(value?: string | null): string {
  return MENU_STATUS_OPTIONS.find((item: { value: MenuStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function menuStatusTagType(value?: string | null): TagType {
  if (value === 'PUBLISHED') return 'success'
  if (value === 'EXPIRED') return 'warning'
  if (value === 'CANCELLED') return 'danger'
  return 'info'
}

export function menuTypeLabel(value?: string | null): string {
  return MENU_TYPE_OPTIONS.find((item: { value: MenuType; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export interface MenuQuery {
  companyId: string
  pageNum: number
  pageSize: number
  canteenId?: string
  menuType?: string
  status?: string
  keyword?: string
}

export interface MenuVO {
  id: string
  companyId: string
  canteenId: string
  menuCode: string
  menuName: string
  menuType: string | null
  effectiveFrom: string | null
  effectiveTo: string | null
  status: string
  publishedBy: string | null
  publishedAt: string | null
  remark: string | null
  createdBy?: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface MenuUpsertPayload {
  companyId: string
  canteenId: string
  menuCode: string
  menuName: string
  menuType?: string | null
  effectiveFrom: string
  effectiveTo?: string | null
  status?: string | null
  remark?: string | null
  changeReason?: string | null
}

export interface MenuActionPayload {
  reason?: string | null
}
