import type { TagType } from '@/utils/gad/common/display'

/** GAD-09 行政事务 - 行政服务项目类型契约（对应 `/gad/affair/service-item`）。 */

export type ServiceItemStatus = 'ACTIVE' | 'INACTIVE'
export type ServiceChannel = 'INTERNAL' | 'ONLINE' | 'OFFLINE' | 'BOTH'
export type ServiceRequirementType = 'MATERIAL' | 'INFORMATION' | 'CONDITION' | 'OTHER'

export interface ServiceItemQuery {
  companyId: string
  pageNum: number
  pageSize: number
  categoryId?: string
  status?: string
  serviceChannel?: string
  keyword?: string
}

export interface ServiceItemRequirementVO {
  id?: string | null
  serviceItemId?: string | null
  requirementType?: string | null
  requirementName?: string | null
  requirementDesc?: string | null
  isRequired?: number | null
  sortOrder?: number | null
}

export interface ServiceItemVO {
  id: string
  companyId: string
  serviceCode: string
  serviceName: string
  categoryId?: string | null
  serviceDescription?: string | null
  serviceChannel?: string | null
  handlingDepartmentId?: string | null
  defaultHandlerId?: string | null
  expectedHours?: number | string | null
  requireConfirmation?: number | null
  requireReview?: number | null
  status?: string | null
  sortOrder?: number | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  requirements?: ServiceItemRequirementVO[] | null
}

export interface ServiceItemUpsertPayload {
  companyId: string
  serviceCode: string
  serviceName: string
  categoryId: string
  serviceDescription?: string | null
  serviceChannel?: string | null
  handlingDepartmentId?: string | null
  defaultHandlerId?: string | null
  expectedHours?: number | null
  requireConfirmation?: number | null
  requireReview?: number | null
  status?: string | null
  sortOrder?: number | null
  remark?: string | null
}

export interface ServiceItemRequirementPayload {
  requirementType: string
  requirementName: string
  requirementDesc?: string | null
  isRequired?: number | null
  sortOrder?: number | null
}

export interface ServiceCatalogActionPayload {
  reason?: string | null
  comment?: string | null
}

export const SERVICE_ITEM_STATUS_OPTIONS: Array<{ value: ServiceItemStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export const SERVICE_CHANNEL_OPTIONS: Array<{ value: ServiceChannel; label: string }> = [
  { value: 'INTERNAL', label: '内部办理' },
  { value: 'ONLINE', label: '线上办理' },
  { value: 'OFFLINE', label: '线下办理' },
  { value: 'BOTH', label: '线上线下均可' }
]

export const SERVICE_REQUIREMENT_TYPE_OPTIONS: Array<{ value: ServiceRequirementType; label: string }> = [
  { value: 'MATERIAL', label: '材料' },
  { value: 'INFORMATION', label: '信息' },
  { value: 'CONDITION', label: '条件' },
  { value: 'OTHER', label: '其他' }
]

export const YES_NO_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: '是' },
  { value: 0, label: '否' }
]

export function serviceItemStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ACTIVE') return '启用'
  if (value === 'INACTIVE') return '停用'
  return value
}

export function serviceItemStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'info'
  return 'warning'
}

export function serviceChannelLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SERVICE_CHANNEL_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function serviceRequirementTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SERVICE_REQUIREMENT_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function yesNoLabel(value?: number | null): string {
  if (value === 1) return '是'
  if (value === 0) return '否'
  return '—'
}

export function yesNoTagType(value?: number | null): TagType {
  return value === 1 ? 'warning' : 'info'
}
