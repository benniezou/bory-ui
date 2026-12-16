/**
 * GAD-02.1.9 行政采购统计报表类型（对齐后端 `/gad/supply/report` 合同）。
 *
 * 硬性口径（设计文档 D01/D04/D05 + 后端合同）：
 * - 报表目录固定 PR-01～PR-10，编号停用不复用，前端不发明报表；
 * - 行数据 `rows` 为列驱动动态结构：`Record<string, string | number | null>`，
 *   金额/数量是字符串小数，**禁止 Number() 相加**；跨币种永不相加，按 currencyCode 分列展示；
 * - `dataBasis`：REALTIME 实时 / SNAPSHOT 已结账快照 / PROVISIONAL 预结；
 *   实时值与快照可能不一致，页面必须标状态并展示 dataAsOf / closedPeriods；
 * - ID 一律 `string`（雪花 ID 超 JS 安全整数）；
 * - 导出为服务端同步留痕 + 前端 CSV：`ReportRow` 字段固定，null/缺失渲染「—」不填 0。
 */

export type Id = string

/** `/catalog` 目录项（PR-01 行政零星采购月报 … PR-10 月度采购差异表） */
export interface ReportCatalogItem {
  code: string
  name: string
}

/** 查询入参（除 companyId/reportCode 外全部可选；单期间与区间同传时后端以单期间为准） */
export interface ReportQuery {
  companyId: Id
  reportCode: string
  /** yyyyMM 单期间 */
  periodKey?: string
  /** yyyyMM 区间起 */
  startPeriod?: string
  /** yyyyMM 区间止 */
  endPeriod?: string
  currencyCode?: string
  supplierId?: Id
  categoryId?: Id
  executorId?: Id
  /** 供应商排行下钻目标（仅 /drill/supplier 使用） */
  drillSupplierId?: Id
  /** 台账行下钻目标执行单（仅 /drill/execution 使用，PR-08） */
  drillExecutionId?: Id
  /** 排名/topN 截断 */
  topN?: number
  /** 0/1：是否包含零值行 */
  includeZero?: 0 | 1
}

/** 列定义；type 决定格式化与对齐（amount/quantity 右对齐，date 走 formatDateTime） */
export interface ReportColumn {
  key: string
  title: string
  type?: string
}

/** 动态报表结果（query / drill 共用） */
export interface ReportVO {
  reportCode: string
  reportName?: string
  companyId?: Id
  startPeriod?: string
  endPeriod?: string
  /** REALTIME / SNAPSHOT / PROVISIONAL */
  dataBasis?: string
  /** 取数时间 */
  dataAsOf?: string
  /** 区间内已结账（含预结）期间 */
  closedPeriods?: string[]
  columns?: ReportColumn[]
  rows?: Array<Record<string, string | number | null>>
  /** 服务端截断标记：为真时提示收窄条件 */
  truncated?: boolean
  totalRows?: number
}

/** `/export` 固定字段行（服务端合同字段，前端按此拼 CSV 表头） */
export interface ReportRow {
  periodKey?: string | null
  dimensionName?: string | null
  dimensionCode?: string | null
  currencyCode?: string | null
  procurementAmount?: string | null
  acceptanceAmount?: string | null
  invoiceAmount?: string | null
  paymentAmount?: string | null
  diffAmount?: string | null
  quantity?: string | null
  rowCount?: number | null
  note?: string | null
}

/** `/export-logs` 导出留痕（D05：含筛选条件与数据范围快照） */
export interface ReportExportLog {
  id: Id
  reportCode?: string
  reportName?: string
  exporterId?: Id
  exporterName?: string
  exportTime?: string
  filterJson?: string
  scopeSnapshot?: string
  dataBasis?: string
  periodKey?: string
  rowCount?: number | null
  fileName?: string
}

/** 数据状态口径标签（未知编码原样展示，不翻译瞎猜） */
export const DATA_BASIS_LABELS: Record<string, string> = {
  REALTIME: '实时',
  SNAPSHOT: '已结账快照',
  PROVISIONAL: '预结'
}

export const DATA_BASIS_TAG_TYPES: Record<string, 'info' | 'success' | 'warning'> = {
  REALTIME: 'info',
  SNAPSHOT: 'success',
  PROVISIONAL: 'warning'
}

/** 留痕面板默认条数；后端 limit 上限未合同化，前端自夹 */
export const EXPORT_LOGS_DEFAULT_LIMIT = 20
export const EXPORT_LOGS_LIMIT_MAX = 100
