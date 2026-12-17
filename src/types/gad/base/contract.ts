import type { TagType } from '@/utils/gad/common/display'

export type ContractStatus =
  | 'DRAFT'
  | 'PENDING'
  | 'ACTIVE'
  | 'REJECTED'
  | 'EXPIRED'
  | 'TERMINATED'
  | 'CLOSED'

export type ContractAction =
  | 'VIEW'
  | 'CREATE'
  | 'EDIT'
  | 'SUBMIT'
  | 'APPROVE'
  | 'REJECT'
  | 'TERMINATE'
  | 'CLOSE'

export type ContractChangeType = 'CREATE' | 'AMEND' | 'TERMINATE'

export type ContractReviewResult = 'APPROVED' | 'REJECTED'

export interface ContractQuery {
  companyId: string
  pageNum: number
  pageSize: number
  status?: ContractStatus | ''
  contractType?: string
  providerId?: string
  keyword?: string
}

export interface ContractVO {
  id: string
  companyId: string
  contractCode: string
  contractName: string
  contractType: string
  providerId?: string | null
  supplierId?: string | null
  signDate?: string | null
  startDate?: string | null
  endDate?: string | null
  currencyCode?: string | null
  contractAmount?: string | null
  taxRate?: string | null
  responsibleDeptId?: string | null
  responsibleUserId?: string | null
  renewalFlag?: number | null
  reminderDays?: number | null
  status: ContractStatus
  contractSummary?: string | null
  terminationReason?: string | null
  terminatedAt?: string | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
  versions?: ContractVersionVO[] | null
  availableActions?: ContractAction[]
}

export interface ContractVersionVO {
  id: string
  companyId?: string | null
  contractId?: string | null
  versionNo?: number | null
  changeType?: ContractChangeType | string | null
  beforeSnapshot?: string | null
  afterSnapshot?: string | null
  changeReason?: string | null
  submitterId?: string | null
  submittedAt?: string | null
  reviewerId?: string | null
  reviewedAt?: string | null
  reviewResult?: ContractReviewResult | string | null
  reviewComment?: string | null
  createdAt?: string | null
}

export interface ContractUpsertPayload {
  id?: string | number
  companyId: string
  contractName: string
  contractType: string
  providerId?: string | null
  supplierId?: string | null
  signDate?: string | null
  startDate: string
  endDate: string
  currencyCode?: string | null
  contractAmount?: string | null
  taxRate?: string | null
  responsibleDeptId?: string | null
  responsibleUserId?: string | null
  renewalFlag?: number
  reminderDays?: number | null
  contractSummary?: string | null
  remark?: string | null
  changeReason?: string | null
}

export interface ContractActionPayload {
  reason?: string
  comment?: string
}

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  DRAFT: '草稿',
  PENDING: '待审核',
  ACTIVE: '生效',
  REJECTED: '已驳回',
  EXPIRED: '已到期',
  TERMINATED: '已终止',
  CLOSED: '已关闭'
}

export const CONTRACT_STATUS_OPTIONS: Array<{ value: ContractStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'PENDING', label: '待审核' },
  { value: 'ACTIVE', label: '生效' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'EXPIRED', label: '已到期' },
  { value: 'TERMINATED', label: '已终止' },
  { value: 'CLOSED', label: '已关闭' }
]

const CONTRACT_STATUS_TAG_TYPES: Record<ContractStatus, TagType> = {
  DRAFT: 'info',
  PENDING: 'warning',
  ACTIVE: 'success',
  REJECTED: 'danger',
  EXPIRED: 'warning',
  TERMINATED: 'danger',
  CLOSED: 'info'
}

export function contractStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return CONTRACT_STATUS_LABELS[value as ContractStatus] ?? value
}

export function contractStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return CONTRACT_STATUS_TAG_TYPES[value as ContractStatus] ?? 'info'
}

export const CONTRACT_CHANGE_TYPE_LABELS: Record<ContractChangeType, string> = {
  CREATE: '新建',
  AMEND: '修改',
  TERMINATE: '终止'
}

export function contractChangeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return CONTRACT_CHANGE_TYPE_LABELS[value as ContractChangeType] ?? value
}

export const CONTRACT_REVIEW_RESULT_LABELS: Record<ContractReviewResult, string> = {
  APPROVED: '审核通过',
  REJECTED: '已驳回'
}

export function contractReviewResultLabel(value?: string | null): string {
  if (!value) return '—'
  return CONTRACT_REVIEW_RESULT_LABELS[value as ContractReviewResult] ?? value
}

export function contractReviewResultTagType(value?: string | null): TagType {
  if (value === 'APPROVED') return 'success'
  if (value === 'REJECTED') return 'danger'
  return 'info'
}

export const CONTRACT_ACTION_LABELS: Record<ContractAction, string> = {
  VIEW: '查看',
  CREATE: '新增',
  EDIT: '编辑',
  SUBMIT: '提交',
  APPROVE: '审核通过',
  REJECT: '驳回',
  TERMINATE: '终止',
  CLOSE: '关闭'
}
