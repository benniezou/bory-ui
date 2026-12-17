import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-11 报表数据质量检查记录（gad_report_data_quality_check）类型契约。
 *
 * 只登记，无修改/删除接口；checkNo 由服务端发号，前端不可填写；
 * checkDetails 为合法 JSON（≤20000 字符）；checkedAt 为 `yyyy-MM-dd HH:mm:ss`（缺省取服务端当前时间）。
 */
export type ReportDataQualityCheckType =
  | 'COMPLETENESS'
  | 'CONSISTENCY'
  | 'DUPLICATE'
  | 'AMOUNT'
  | 'REFERENCE'
export type ReportDataQualityCheckResult = 'PASS' | 'WARNING' | 'FAILED'

export interface ReportDataQualityCheckQuery {
  companyId: string
  sourceDomain?: string
  datasetId?: string
  checkType?: ReportDataQualityCheckType | ''
  checkResult?: ReportDataQualityCheckResult | ''
  /** yyyy-MM-dd HH:mm:ss（GET 时转为 ISO T 分隔） */
  checkedFrom?: string
  /** yyyy-MM-dd HH:mm:ss（GET 时转为 ISO T 分隔） */
  checkedTo?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ReportDataQualityCheckVO {
  id: string
  companyId: string | null
  checkNo: string
  sourceDomain: string
  datasetId: string | null
  checkType: string
  checkDescription: string
  expectedValue: string | null
  actualValue: string | null
  affectedCount: number | null
  checkResult: string
  checkDetails: string | null
  checkedAt: string | null
  createdAt: string | null
}

export interface ReportDataQualityCheckRecordPayload {
  companyId?: string | null
  sourceDomain: string
  datasetId?: string | null
  checkType: ReportDataQualityCheckType
  checkDescription: string
  expectedValue?: string | null
  actualValue?: string | null
  affectedCount?: number | null
  checkResult: ReportDataQualityCheckResult
  checkDetails?: string | null
  /** yyyy-MM-dd HH:mm:ss */
  checkedAt?: string | null
  reason?: string | null
}

export const CHECK_TYPE_LABELS: Record<ReportDataQualityCheckType, string> = {
  COMPLETENESS: '完整性',
  CONSISTENCY: '一致性',
  DUPLICATE: '重复性',
  AMOUNT: '金额校验',
  REFERENCE: '引用校验'
}

export const CHECK_TYPE_OPTIONS: Array<{ value: ReportDataQualityCheckType; label: string }> = [
  { value: 'COMPLETENESS', label: '完整性' },
  { value: 'CONSISTENCY', label: '一致性' },
  { value: 'DUPLICATE', label: '重复性' },
  { value: 'AMOUNT', label: '金额校验' },
  { value: 'REFERENCE', label: '引用校验' }
]

export const CHECK_RESULT_LABELS: Record<ReportDataQualityCheckResult, string> = {
  PASS: '通过',
  WARNING: '警告',
  FAILED: '失败'
}

export const CHECK_RESULT_OPTIONS: Array<{ value: ReportDataQualityCheckResult; label: string }> = [
  { value: 'PASS', label: '通过' },
  { value: 'WARNING', label: '警告' },
  { value: 'FAILED', label: '失败' }
]

export function checkTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return CHECK_TYPE_LABELS[value as ReportDataQualityCheckType] ?? value
}

export function checkResultLabel(value?: string | null): string {
  if (!value) return '—'
  return CHECK_RESULT_LABELS[value as ReportDataQualityCheckResult] ?? value
}

export function checkResultTagType(value?: string | null): TagType {
  if (value === 'PASS') return 'success'
  if (value === 'WARNING') return 'warning'
  if (value === 'FAILED') return 'danger'
  return 'info'
}
