import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 办公资源档案类型（`/gad/resource/archive`）。
 */

export type ArchiveManagementMode = 'INDIVIDUAL' | 'BATCH' | 'SHARED'

export type ArchiveStatus =
  | 'DRAFT'
  | 'AVAILABLE'
  | 'PENDING_ASSIGNMENT'
  | 'IN_USE'
  | 'BORROWED'
  | 'MAINTENANCE'
  | 'FAULTY'
  | 'SUSPENDED'
  | 'SCRAPPED'
  | 'CLOSED'

export type ArchiveOwnershipStatus = 'UNASSIGNED' | 'ASSIGNED' | 'DEPARTMENT' | 'PERSON' | 'PUBLIC_AREA'

export type ArchiveAcquisitionType = 'PURCHASE' | 'IMPORT' | 'TRANSFER' | 'OTHER'

export type ArchiveAttributeFieldType =
  | 'TEXT'
  | 'INTEGER'
  | 'DECIMAL'
  | 'DATE'
  | 'DATETIME'
  | 'BOOLEAN'
  | 'ENUM'
  | 'UNIT'

export type ArchiveSourceType =
  | 'PURCHASE'
  | 'IMPORT'
  | 'COMPANY_TRANSFER'
  | 'INTERNAL_TRANSFER'
  | 'OTHER'

export type ArchiveLocationRole = 'STORAGE' | 'USAGE' | 'RESPONSIBILITY'

export type ArchiveOwnerType = 'UNASSIGNED' | 'DEPARTMENT' | 'PERSON' | 'PUBLIC_AREA' | 'COMPANY'

export type ArchiveOwnershipRelationType = 'MANAGEMENT' | 'USAGE'

export interface ResourceArchiveQuery {
  pageNum: number
  pageSize: number
  companyId: string
  categoryId?: string
  managementMode?: string
  status?: string
  ownershipStatus?: string
  keyword?: string
}

export interface ResourceAttributeValueVO {
  id: string
  resourceId?: string | null
  fieldCode?: string | null
  fieldType?: string | null
  valueText?: string | null
  valueNumber?: string | null
  valueDate?: string | null
  valueDatetime?: string | null
  valueBoolean?: number | null
  valueJson?: string | null
  definitionSnapshot?: string | null
  updatedAt?: string | null
}

export interface ResourceSourceVO {
  id: string
  companyId?: string | null
  resourceId?: string | null
  sourceType?: string | null
  sourceBusinessId?: string | null
  sourceLineId?: string | null
  sourceDocumentNo?: string | null
  supplierId?: string | null
  sourceSystem?: string | null
  sourceRecordKey?: string | null
  originalQty?: string | null
  acquisitionPrice?: string | null
  currencyCode?: string | null
  sourceSnapshot?: string | null
  createdAt?: string | null
}

export interface ResourceOwnershipVO {
  id: string
  companyId?: string | null
  resourceId?: string | null
  relationType?: string | null
  ownerType?: string | null
  ownerId?: string | null
  deptId?: string | null
  employeeId?: string | null
  locationId?: string | null
  validFrom?: string | null
  validTo?: string | null
  isCurrent?: number | null
  changeReason?: string | null
  sourceType?: string | null
  sourceId?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  createdAt?: string | null
}

export interface ResourceVersionVO {
  id: string
  companyId?: string | null
  resourceId?: string | null
  versionNo?: number | null
  beforeSnapshot?: string | null
  afterSnapshot?: string | null
  changeReason?: string | null
  changeType?: string | null
  submitterId?: string | null
  submittedAt?: string | null
  reviewerId?: string | null
  reviewedAt?: string | null
  reviewResult?: string | null
  reviewComment?: string | null
  effectiveAt?: string | null
  createdAt?: string | null
}

export interface ResourceStatusHistoryVO {
  id: string
  companyId?: string | null
  resourceId?: string | null
  beforeStatus?: string | null
  afterStatus?: string | null
  changeReason?: string | null
  sourceType?: string | null
  sourceId?: string | null
  ruleVersion?: number | null
  operatorId?: string | null
  operatedAt?: string | null
  createdAt?: string | null
}

export interface ResourceLocationHistoryVO {
  id: string
  companyId?: string | null
  resourceId?: string | null
  locationRole?: string | null
  beforeLocationId?: string | null
  afterLocationId?: string | null
  changeReason?: string | null
  operatorId?: string | null
  confirmerId?: string | null
  confirmedAt?: string | null
  effectiveAt?: string | null
  createdAt?: string | null
}

export interface ResourceArchiveVO {
  id: string
  companyId?: string | null
  categoryId?: string | null
  resourceCode?: string | null
  resourceName: string
  managementMode?: ArchiveManagementMode | string | null
  brand?: string | null
  model?: string | null
  specification?: string | null
  serialNo?: string | null
  assetCardId?: string | null
  assetCardNo?: string | null
  acquisitionType?: string | null
  acquisitionDate?: string | null
  warrantyStart?: string | null
  warrantyEnd?: string | null
  usefulLifeMonths?: number | null
  quantity?: string | null
  unitCode?: string | null
  status?: ArchiveStatus | string | null
  assignmentStatus?: string | null
  currentLocationId?: string | null
  currentUseLocationId?: string | null
  managerDeptId?: string | null
  managerEmployeeId?: string | null
  ownershipStatus?: ArchiveOwnershipStatus | string | null
  sourceBatchId?: string | null
  versionNo?: number | null
  description?: string | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface ResourceArchiveDetailVO extends ResourceArchiveVO {
  attributeValues?: ResourceAttributeValueVO[] | null
  sources?: ResourceSourceVO[] | null
  ownerships?: ResourceOwnershipVO[] | null
}

export interface ResourceAttributeValuePayload {
  fieldCode: string
  fieldType: string
  valueText?: string | null
  valueNumber?: string | number | null
  valueDate?: string | null
  valueDatetime?: string | null
  valueBoolean?: number | null
  valueJson?: string | null
  definitionSnapshot?: string | null
}

export interface ResourceSourcePayload {
  sourceType: string
  sourceBusinessId?: string | null
  sourceLineId?: string | null
  sourceDocumentNo?: string | null
  supplierId?: string | null
  sourceSystem?: string | null
  sourceRecordKey?: string | null
  originalQty?: string | number | null
  acquisitionPrice?: string | number | null
  currencyCode?: string | null
  sourceSnapshot?: string | null
}

export interface ResourceArchiveUpsertPayload {
  companyId: string
  categoryId: string
  resourceName: string
  managementMode: string
  brand?: string | null
  model?: string | null
  specification?: string | null
  serialNo?: string | null
  assetCardId?: string | null
  assetCardNo?: string | null
  acquisitionType?: string | null
  acquisitionDate?: string | null
  warrantyStart?: string | null
  warrantyEnd?: string | null
  usefulLifeMonths?: number | null
  quantity?: string | number | null
  unitCode?: string | null
  managerDeptId: string
  managerEmployeeId?: string | null
  description?: string | null
  remark?: string | null
  attributeValues?: ResourceAttributeValuePayload[]
  sources?: ResourceSourcePayload[]
}

export interface ResourceArchiveStatusPayload {
  targetStatus: ArchiveStatus
  changeReason: string
}

export interface ResourceLocationChangePayload {
  locationRole: string
  afterLocationId: string
  changeReason: string
  confirmerId?: string | null
  effectiveAt?: string | null
}

export interface ResourceOwnershipChangePayload {
  relationType?: string | null
  ownerType?: string | null
  ownerId?: string | null
  deptId?: string | null
  employeeId?: string | null
  locationId?: string | null
  validFrom?: string | null
  changeReason: string
  sourceType?: string | null
  sourceId?: string | null
}

export const ARCHIVE_MANAGEMENT_MODE_OPTIONS: Array<{ value: ArchiveManagementMode; label: string }> = [
  { value: 'INDIVIDUAL', label: 'INDIVIDUAL（单件）' },
  { value: 'BATCH', label: 'BATCH（批量）' },
  { value: 'SHARED', label: 'SHARED（共享）' }
]

export const ARCHIVE_STATUS_OPTIONS: Array<{ value: ArchiveStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'AVAILABLE', label: '可用' },
  { value: 'PENDING_ASSIGNMENT', label: '待分配' },
  { value: 'IN_USE', label: '使用中' },
  { value: 'BORROWED', label: '借用中' },
  { value: 'MAINTENANCE', label: '维修保养' },
  { value: 'FAULTY', label: '故障' },
  { value: 'SUSPENDED', label: '停用' },
  { value: 'SCRAPPED', label: '已报废' },
  { value: 'CLOSED', label: '已关闭' }
]

export const ARCHIVE_OWNERSHIP_STATUS_OPTIONS: Array<{ value: ArchiveOwnershipStatus; label: string }> = [
  { value: 'UNASSIGNED', label: '未归属' },
  { value: 'ASSIGNED', label: '已归属' },
  { value: 'DEPARTMENT', label: '部门归属' },
  { value: 'PERSON', label: '人员归属' },
  { value: 'PUBLIC_AREA', label: '公共区域归属' }
]

export const ARCHIVE_ACQUISITION_TYPE_OPTIONS: Array<{ value: ArchiveAcquisitionType; label: string }> = [
  { value: 'PURCHASE', label: '采购' },
  { value: 'IMPORT', label: '导入' },
  { value: 'TRANSFER', label: '调拨' },
  { value: 'OTHER', label: '其他' }
]

export const ARCHIVE_ATTRIBUTE_FIELD_TYPE_OPTIONS: Array<{ value: ArchiveAttributeFieldType; label: string }> = [
  { value: 'TEXT', label: '文本' },
  { value: 'INTEGER', label: '整数' },
  { value: 'DECIMAL', label: '小数' },
  { value: 'DATE', label: '日期' },
  { value: 'DATETIME', label: '日期时间' },
  { value: 'BOOLEAN', label: '布尔' },
  { value: 'ENUM', label: '枚举' },
  { value: 'UNIT', label: '单位' }
]

export const ARCHIVE_SOURCE_TYPE_OPTIONS: Array<{ value: ArchiveSourceType; label: string }> = [
  { value: 'PURCHASE', label: '采购' },
  { value: 'IMPORT', label: '导入' },
  { value: 'INTERNAL_TRANSFER', label: '内部调拨' },
  { value: 'OTHER', label: '其他' }
]

export const ARCHIVE_LOCATION_ROLE_OPTIONS: Array<{ value: ArchiveLocationRole; label: string }> = [
  { value: 'STORAGE', label: '存放地点' },
  { value: 'USAGE', label: '使用地点' },
  { value: 'RESPONSIBILITY', label: '责任地点' }
]

export const ARCHIVE_OWNER_TYPE_OPTIONS: Array<{ value: ArchiveOwnerType; label: string }> = [
  { value: 'DEPARTMENT', label: '部门' },
  { value: 'PERSON', label: '人员' },
  { value: 'PUBLIC_AREA', label: '公共区域' },
  { value: 'UNASSIGNED', label: '解除归属' }
]

export const ARCHIVE_OWNERSHIP_RELATION_OPTIONS: Array<{ value: ArchiveOwnershipRelationType; label: string }> = [
  { value: 'MANAGEMENT', label: '管理关系' },
  { value: 'USAGE', label: '使用关系' }
]

export const ARCHIVE_TERMINAL_STATUSES: string[] = ['SCRAPPED', 'CLOSED']

export const ARCHIVE_MANUAL_TRANSITIONS: Record<string, string[]> = {
  AVAILABLE: ['PENDING_ASSIGNMENT', 'MAINTENANCE', 'FAULTY', 'SUSPENDED', 'SCRAPPED', 'CLOSED'],
  PENDING_ASSIGNMENT: ['AVAILABLE', 'SCRAPPED', 'CLOSED'],
  IN_USE: ['AVAILABLE', 'PENDING_ASSIGNMENT', 'MAINTENANCE', 'FAULTY', 'SUSPENDED', 'CLOSED'],
  BORROWED: ['AVAILABLE', 'MAINTENANCE', 'FAULTY', 'SUSPENDED', 'CLOSED'],
  MAINTENANCE: ['AVAILABLE', 'PENDING_ASSIGNMENT', 'FAULTY', 'SUSPENDED', 'SCRAPPED', 'CLOSED'],
  FAULTY: ['AVAILABLE', 'MAINTENANCE', 'SUSPENDED', 'SCRAPPED', 'CLOSED'],
  SUSPENDED: ['AVAILABLE', 'PENDING_ASSIGNMENT', 'MAINTENANCE', 'FAULTY', 'SCRAPPED', 'CLOSED']
}

export function archiveManualTargets(currentStatus?: string | null): string[] {
  if (!currentStatus) return []
  if (currentStatus === 'DRAFT' || ARCHIVE_TERMINAL_STATUSES.includes(currentStatus)) return []
  const targets = ARCHIVE_MANUAL_TRANSITIONS[currentStatus] ?? []
  return targets.filter((item: string) => item !== 'IN_USE' && item !== 'BORROWED')
}

export function archiveIsTerminal(status?: string | null): boolean {
  return status !== null && status !== undefined && ARCHIVE_TERMINAL_STATUSES.includes(status)
}

export function archiveStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const option = ARCHIVE_STATUS_OPTIONS.find((item: { value: ArchiveStatus; label: string }) => item.value === value)
  return option ? option.label : value
}

export function archiveStatusTagType(value?: string | null): TagType {
  if (value === 'AVAILABLE') return 'success'
  if (value === 'IN_USE' || value === 'BORROWED') return 'warning'
  if (value === 'FAULTY' || value === 'SCRAPPED') return 'danger'
  if (value === 'DRAFT' || value === 'CLOSED' || value === 'SUSPENDED') return 'info'
  return 'info'
}

export function archiveManagementModeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'INDIVIDUAL') return '单件'
  if (value === 'BATCH') return '批量'
  if (value === 'SHARED') return '共享'
  return value
}

export function archiveOwnershipStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const option = ARCHIVE_OWNERSHIP_STATUS_OPTIONS.find(
    (item: { value: ArchiveOwnershipStatus; label: string }) => item.value === value
  )
  return option ? option.label : value
}

export function archiveOwnershipStatusTagType(value?: string | null): TagType {
  if (value === 'UNASSIGNED') return 'info'
  if (value === 'ASSIGNED') return 'success'
  return 'warning'
}

export function archiveAcquisitionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const option = ARCHIVE_ACQUISITION_TYPE_OPTIONS.find(
    (item: { value: ArchiveAcquisitionType; label: string }) => item.value === value
  )
  return option ? option.label : value
}

export function archiveLocationRoleLabel(value?: string | null): string {
  if (!value) return '—'
  const option = ARCHIVE_LOCATION_ROLE_OPTIONS.find(
    (item: { value: ArchiveLocationRole; label: string }) => item.value === value
  )
  return option ? option.label : value
}

export function archiveOwnerTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'COMPANY') return '公司'
  const option = ARCHIVE_OWNER_TYPE_OPTIONS.find(
    (item: { value: ArchiveOwnerType; label: string }) => item.value === value
  )
  return option ? option.label : value
}

export function archiveSourceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'COMPANY_TRANSFER') return '调拨'
  const option = ARCHIVE_SOURCE_TYPE_OPTIONS.find((item: { value: ArchiveSourceType; label: string }) => item.value === value)
  return option ? option.label : value
}

export function archiveFieldTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const option = ARCHIVE_ATTRIBUTE_FIELD_TYPE_OPTIONS.find(
    (item: { value: ArchiveAttributeFieldType; label: string }) => item.value === value
  )
  return option ? option.label : value
}
