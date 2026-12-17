import type { TagType } from '@/utils/gad/common/display'

/** GAD-09 行政事务 - 印章档案类型契约（对应 `/gad/affair/seal`）。 */

export type SealType = 'COMPANY' | 'CONTRACT' | 'FINANCE' | 'LEGAL' | 'DEPARTMENT' | 'OTHER'
export type SealStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'LOST' | 'DESTROYED' | 'CLOSED'

export interface SealQuery {
  companyId: string
  pageNum: number
  pageSize: number
  sealType?: string
  sealStatus?: string
  custodianEmployeeId?: string
  keyword?: string
}

export interface SealVO {
  id: string
  companyId: string
  sealCode?: string | null
  sealName?: string | null
  sealType?: string | null
  sealNumber?: string | null
  applicableScope?: string | null
  custodianEmployeeId?: string | null
  custodianName?: string | null
  storageLocationId?: string | null
  enabledDate?: string | null
  disabledDate?: string | null
  sealStatus?: string | null
  imageFileRelationId?: string | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface SealUpsertPayload {
  companyId: string
  sealCode: string
  sealName: string
  sealType: string
  sealNumber?: string | null
  applicableScope?: string | null
  custodianEmployeeId: string
  custodianName: string
  storageLocationId?: string | null
  imageFileRelationId?: string | null
  remark?: string | null
}

export interface SealStatusPayload {
  targetStatus: string
}

export const SEAL_TYPE_OPTIONS: Array<{ value: SealType; label: string }> = [
  { value: 'COMPANY', label: '公章' },
  { value: 'CONTRACT', label: '合同章' },
  { value: 'FINANCE', label: '财务章' },
  { value: 'LEGAL', label: '法定代表人章' },
  { value: 'DEPARTMENT', label: '部门章' },
  { value: 'OTHER', label: '其他' }
]

export const SEAL_STATUS_OPTIONS: Array<{ value: SealStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '启用' },
  { value: 'SUSPENDED', label: '暂停' },
  { value: 'LOST', label: '遗失' },
  { value: 'DESTROYED', label: '已销毁' },
  { value: 'CLOSED', label: '已封存' }
]

export const SEAL_EDITABLE_STATUSES: string[] = ['DRAFT', 'ACTIVE', 'SUSPENDED']

const SEAL_NEXT_STATUSES: Record<string, SealStatus[]> = {
  DRAFT: ['ACTIVE'],
  ACTIVE: ['SUSPENDED', 'LOST', 'CLOSED', 'DESTROYED'],
  SUSPENDED: ['ACTIVE', 'CLOSED', 'DESTROYED'],
  LOST: ['CLOSED', 'DESTROYED']
}

export function sealNextStatuses(current?: string | null): SealStatus[] {
  if (!current) return []
  return SEAL_NEXT_STATUSES[current] ?? []
}

export function sealTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SEAL_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function sealStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SEAL_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function sealStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'DRAFT':
      return 'info'
    case 'ACTIVE':
      return 'success'
    case 'SUSPENDED':
      return 'warning'
    case 'LOST':
      return 'danger'
    case 'DESTROYED':
    case 'CLOSED':
      return 'danger'
    default:
      return 'info'
  }
}
