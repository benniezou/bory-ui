import type { TagType } from '@/utils/gad/common/display'

export type ResourceQueryProfileDefaultFlag = 0 | 1

export interface ResourceQueryProfileQuery {
  companyId: string
  employeeId?: string
  isDefault?: ResourceQueryProfileDefaultFlag | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceQueryProfileVO {
  id: string
  companyId: string
  employeeId: string | null
  profileCode: string
  profileName: string
  queryConfig: string | null
  columnConfig: string | null
  sortConfig: string | null
  isDefault: number | null
  createdAt: string | null
  updatedAt: string | null
}

export interface ResourceQueryProfileUpsertPayload {
  companyId: string
  employeeId?: string | null
  profileCode: string
  profileName: string
  queryConfig: string
  columnConfig?: string | null
  sortConfig?: string | null
  isDefault: ResourceQueryProfileDefaultFlag
}

export const QUERY_PROFILE_DEFAULT_OPTIONS: Array<{
  value: ResourceQueryProfileDefaultFlag
  label: string
}> = [
  { value: 0, label: '否' },
  { value: 1, label: '是（设为默认方案）' }
]

export function queryProfileDefaultLabel(value?: number | null): string {
  if (value === 1) return '默认'
  if (value === 0) return '普通'
  return '—'
}

export function queryProfileDefaultTagType(value?: number | null): TagType {
  return value === 1 ? 'success' : 'info'
}
