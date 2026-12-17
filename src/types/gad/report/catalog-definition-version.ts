/**
 * GAD-11 报表版本历史（gad_report_definition_version）类型契约。
 *
 * append-only 快照，仅提供列表与详情查询；查询必须指定公司上下文与报表定义ID。
 */
export interface ReportDefinitionVersionQuery {
  companyId: string
  reportId: string
  /** 正整数字符串，选填 */
  versionNo?: string
  pageNum: number
  pageSize: number
}

export interface ReportDefinitionVersionVO {
  id: string
  reportId: string
  versionNo: number | null
  reportConfig: string | null
  parameterConfig: string | null
  datasetId: string | null
  changeReason: string | null
  publishedBy: string | null
  publishedAt: string | null
  createdBy: string | null
  createdAt: string | null
}

export function versionNoLabel(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return `V${value}`
}
