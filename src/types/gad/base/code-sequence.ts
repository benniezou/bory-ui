import type { TagType } from '@/utils/gad/common/display'

export type SequenceScope = 'GLOBAL' | 'COMPANY'

export interface CodeSequenceQuery {
  pageNum: number
  pageSize: number
  sequenceKey?: string
  sequenceScope?: string
  companyId?: string
}

export interface CodeSequenceVO {
  id: string
  sequenceKey: string
  sequenceScope: SequenceScope | string
  companyId?: string | null
  codePrefix: string
  currentValue?: number | null
  stepValue?: number | null
  versionNo?: number | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface CodeSequenceCreatePayload {
  sequenceKey: string
  sequenceScope: SequenceScope
  companyId?: string | null
  codePrefix: string
  stepValue?: number
  currentValue?: number
}

export interface CodeSequenceUpdatePayload {
  codePrefix: string
  stepValue: number
  versionNo: number
}

export interface CodeSequenceNextPayload {
  sequenceKey: string
  sequenceScope: SequenceScope
}

export interface CodeSequenceNextVO {
  sequenceKey: string
  sequenceScope: SequenceScope | string
  companyId?: string | null
  codePrefix?: string | null
  currentValue?: number | null
  stepValue?: number | null
  versionNo?: number | null
  code: string
  updatedAt?: string | null
}

export const CODE_SEQUENCE_SCOPE_OPTIONS: Array<{ value: SequenceScope; label: string }> = [
  { value: 'GLOBAL', label: 'GLOBAL（集团级）' },
  { value: 'COMPANY', label: 'COMPANY（公司级）' }
]

export function sequenceScopeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'GLOBAL') return '集团级'
  if (value === 'COMPANY') return '公司级'
  return value
}

export function sequenceScopeTagType(value?: string | null): TagType {
  return value === 'GLOBAL' ? 'warning' : 'success'
}
