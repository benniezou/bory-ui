import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-11 数据集字段白名单（gad_report_dataset_field）类型契约。
 *
 * 字段归属数据集，(datasetId, fieldCode) 唯一；仅所属数据集 DRAFT 时可新增/修改/启停；
 * MEASURE 必须配置非 NONE 聚合类型，DIMENSION/FILTER 不允许非 NONE 聚合；
 * isSensitive=1 时 maskRule 必填。
 */
export type ReportFieldType = 'STRING' | 'INTEGER' | 'DECIMAL' | 'DATE' | 'DATETIME' | 'BOOLEAN'
export type ReportFieldRole = 'DIMENSION' | 'MEASURE' | 'FILTER'
export type ReportAggregationType = 'SUM' | 'COUNT' | 'AVG' | 'MAX' | 'MIN' | 'NONE'
export type ReportDatasetFieldStatus = 'ACTIVE' | 'INACTIVE'
export type ReportBinaryFlag = 0 | 1

export interface ReportDatasetFieldQuery {
  companyId?: string
  datasetId: string
  fieldType?: ReportFieldType | ''
  fieldRole?: ReportFieldRole | ''
  fieldStatus?: ReportDatasetFieldStatus | ''
  isSensitive?: ReportBinaryFlag | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ReportDatasetFieldVO {
  id: string
  datasetId: string
  fieldCode: string
  fieldName: string
  sourceField: string | null
  fieldType: string
  fieldRole: string
  aggregationType: string | null
  isFilterable: number | null
  isSortable: number | null
  isExportable: number | null
  isSensitive: number | null
  maskRule: string | null
  sortOrder: number | null
  fieldStatus: string
  createdAt: string | null
  updatedAt: string | null
}

export interface ReportDatasetFieldUpsertPayload {
  companyId?: string | null
  datasetId: string
  fieldCode: string
  fieldName: string
  sourceField?: string | null
  fieldType: ReportFieldType
  fieldRole: ReportFieldRole
  aggregationType?: ReportAggregationType | null
  isFilterable: ReportBinaryFlag
  isSortable: ReportBinaryFlag
  isExportable: ReportBinaryFlag
  isSensitive: ReportBinaryFlag
  maskRule?: string | null
  sortOrder?: number | null
  reason?: string | null
}

export interface ReportDatasetFieldStatusPayload {
  companyId?: string | null
  targetStatus: ReportDatasetFieldStatus
  reason?: string | null
}

export const FIELD_TYPE_LABELS: Record<ReportFieldType, string> = {
  STRING: '字符串',
  INTEGER: '整数',
  DECIMAL: '小数',
  DATE: '日期',
  DATETIME: '日期时间',
  BOOLEAN: '布尔'
}

export const FIELD_TYPE_OPTIONS: Array<{ value: ReportFieldType; label: string }> = [
  { value: 'STRING', label: '字符串' },
  { value: 'INTEGER', label: '整数' },
  { value: 'DECIMAL', label: '小数' },
  { value: 'DATE', label: '日期' },
  { value: 'DATETIME', label: '日期时间' },
  { value: 'BOOLEAN', label: '布尔' }
]

export const FIELD_ROLE_LABELS: Record<ReportFieldRole, string> = {
  DIMENSION: '维度',
  MEASURE: '度量',
  FILTER: '筛选'
}

export const FIELD_ROLE_OPTIONS: Array<{ value: ReportFieldRole; label: string }> = [
  { value: 'DIMENSION', label: '维度' },
  { value: 'MEASURE', label: '度量' },
  { value: 'FILTER', label: '筛选' }
]

export const AGGREGATION_TYPE_LABELS: Record<ReportAggregationType, string> = {
  SUM: '求和',
  COUNT: '计数',
  AVG: '平均',
  MAX: '最大',
  MIN: '最小',
  NONE: '无'
}

export const AGGREGATION_TYPE_OPTIONS: Array<{ value: ReportAggregationType; label: string }> = [
  { value: 'SUM', label: '求和' },
  { value: 'COUNT', label: '计数' },
  { value: 'AVG', label: '平均' },
  { value: 'MAX', label: '最大' },
  { value: 'MIN', label: '最小' },
  { value: 'NONE', label: '无' }
]

export const DATASET_FIELD_STATUS_LABELS: Record<ReportDatasetFieldStatus, string> = {
  ACTIVE: '启用',
  INACTIVE: '停用'
}

export const DATASET_FIELD_STATUS_OPTIONS: Array<{
  value: ReportDatasetFieldStatus
  label: string
}> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export const SENSITIVE_OPTIONS: Array<{ value: ReportBinaryFlag; label: string }> = [
  { value: 1, label: '是' },
  { value: 0, label: '否' }
]

export function fieldTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return FIELD_TYPE_LABELS[value as ReportFieldType] ?? value
}

export function fieldRoleLabel(value?: string | null): string {
  if (!value) return '—'
  return FIELD_ROLE_LABELS[value as ReportFieldRole] ?? value
}

export function aggregationTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return AGGREGATION_TYPE_LABELS[value as ReportAggregationType] ?? value
}

export function fieldStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return DATASET_FIELD_STATUS_LABELS[value as ReportDatasetFieldStatus] ?? value
}

export function fieldStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'info'
  return 'info'
}

export function fieldFlagLabel(value?: number | null): string {
  if (value === 1) return '是'
  if (value === 0) return '否'
  return '—'
}

/** 聚合类型下拉按字段角色联动：MEASURE 允许非 NONE；DIMENSION/FILTER 仅允许 NONE。 */
export function aggregationOptionsForRole(
  role?: string | null
): Array<{ value: ReportAggregationType; label: string }> {
  if (role === 'MEASURE') {
    return AGGREGATION_TYPE_OPTIONS.filter((item) => item.value !== 'NONE')
  }
  return AGGREGATION_TYPE_OPTIONS.filter((item) => item.value === 'NONE')
}

/** 字段状态机：ACTIVE ⇄ INACTIVE（且所属数据集必须为 DRAFT） */
export function allowedFieldTargets(current?: string | null): ReportDatasetFieldStatus[] {
  if (current === 'ACTIVE') return ['INACTIVE']
  if (current === 'INACTIVE') return ['ACTIVE']
  return []
}
