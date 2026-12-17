import type { TagType } from '@/utils/gad/common/display'

export type AreaStatus = 'ACTIVE' | 'INACTIVE'
export type AreaType = 'DINING' | 'TAKEAWAY' | 'PRIVATE' | 'OTHER'

export const AREA_STATUS_OPTIONS: Array<{ value: AreaStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export const AREA_TYPE_OPTIONS: Array<{ value: AreaType; label: string }> = [
  { value: 'DINING', label: '就餐区' },
  { value: 'TAKEAWAY', label: '外带区' },
  { value: 'PRIVATE', label: '包间' },
  { value: 'OTHER', label: '其他' }
]

export function areaStatusLabel(value?: string | null): string {
  return AREA_STATUS_OPTIONS.find((item: { value: AreaStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function areaStatusTagType(value?: string | null): TagType {
  return value === 'ACTIVE' ? 'success' : 'info'
}

export function areaTypeLabel(value?: string | null): string {
  return AREA_TYPE_OPTIONS.find((item: { value: AreaType; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export interface AreaQuery {
  companyId: string
  pageNum: number
  pageSize: number
  canteenId?: string
  areaType?: string
  status?: string
  keyword?: string
}

export interface AreaVO {
  id: string
  companyId: string
  canteenId: string
  areaCode: string
  areaName: string
  areaType: string | null
  locationId: string | null
  seatingCapacity: number | null
  status: string
  remark: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface AreaUpsertPayload {
  companyId: string
  canteenId: string
  areaCode: string
  areaName: string
  areaType?: string | null
  locationId?: string | null
  seatingCapacity?: number | null
  status?: string | null
  remark?: string | null
  changeReason?: string | null
}
