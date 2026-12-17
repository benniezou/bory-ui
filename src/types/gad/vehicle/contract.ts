import type { TagType } from '@/utils/gad/common/display'

export type Id = string | number

export type VehicleContractType = 'LEASE' | 'OUTSOURCE' | 'OTHER'
export type VehicleContractStatus = 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED'
export type VehicleContractSettlementMethod = 'MONTHLY' | 'DAILY' | 'TRIP' | 'FIXED' | 'OTHER'

export interface VehicleContractQuery {
  companyId: string
  vehicleId?: string
  contractType?: VehicleContractType | ''
  contractStatus?: VehicleContractStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface VehicleContractVO {
  id: string
  companyId: string
  siteId: string
  vehicleId: string
  contractType: string
  contractNo: string
  supplierId: string | null
  supplierName: string | null
  startDate: string | null
  endDate: string | null
  settlementMethod: string | null
  contractAmount: string | null
  currencyCode: string | null
  contractStatus: string
  fileRelationId: string | null
  remark: string | null
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface VehicleContractUpsertPayload {
  companyId: string
  siteId: string
  vehicleId: string
  contractType: VehicleContractType
  contractNo: string
  supplierId?: string | null
  supplierName?: string | null
  /** yyyy-MM-dd */
  startDate: string
  /** yyyy-MM-dd */
  endDate?: string | null
  settlementMethod?: VehicleContractSettlementMethod | null
  contractAmount?: number | null
  currencyCode?: string | null
  fileRelationId?: string | null
  remark?: string | null
}

export interface VehicleContractTerminatePayload {
  companyId: string
  reason: string
}

export const CONTRACT_TYPE_LABELS: Record<VehicleContractType, string> = {
  LEASE: '租赁',
  OUTSOURCE: '外包',
  OTHER: '其他'
}

export const CONTRACT_TYPE_OPTIONS: Array<{ value: VehicleContractType; label: string }> = [
  { value: 'LEASE', label: '租赁' },
  { value: 'OUTSOURCE', label: '外包' },
  { value: 'OTHER', label: '其他' }
]

export const CONTRACT_STATUS_LABELS: Record<VehicleContractStatus, string> = {
  DRAFT: '草稿',
  ACTIVE: '生效中',
  EXPIRED: '已到期',
  TERMINATED: '已终止'
}

export const CONTRACT_STATUS_OPTIONS: Array<{ value: VehicleContractStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '生效中' },
  { value: 'EXPIRED', label: '已到期' },
  { value: 'TERMINATED', label: '已终止' }
]

export const CONTRACT_SETTLEMENT_LABELS: Record<VehicleContractSettlementMethod, string> = {
  MONTHLY: '按月',
  DAILY: '按天',
  TRIP: '按趟',
  FIXED: '固定费用',
  OTHER: '其他'
}

export const CONTRACT_SETTLEMENT_OPTIONS: Array<{
  value: VehicleContractSettlementMethod
  label: string
}> = [
  { value: 'MONTHLY', label: '按月' },
  { value: 'DAILY', label: '按天' },
  { value: 'TRIP', label: '按趟' },
  { value: 'FIXED', label: '固定费用' },
  { value: 'OTHER', label: '其他' }
]

export function contractTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return CONTRACT_TYPE_LABELS[value as VehicleContractType] ?? value
}

export function contractStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return CONTRACT_STATUS_LABELS[value as VehicleContractStatus] ?? value
}

export function contractSettlementLabel(value?: string | null): string {
  if (!value) return '—'
  return CONTRACT_SETTLEMENT_LABELS[value as VehicleContractSettlementMethod] ?? value
}

export function contractStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DRAFT') return 'warning'
  if (value === 'TERMINATED') return 'danger'
  return 'info'
}
