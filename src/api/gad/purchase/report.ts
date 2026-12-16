import request from '@/utils/request'

import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  ReportCatalogItem,
  ReportExportLog,
  ReportQuery,
  ReportRow,
  ReportVO
} from '@/types/gad/purchase/report'
import { EXPORT_LOGS_DEFAULT_LIMIT, EXPORT_LOGS_LIMIT_MAX } from '@/types/gad/purchase/report'

/**
 * GAD-02.1.9 行政采购统计报表 API（后端基路径 `/gad/supply/report`，统一 AjaxResult）。
 *
 * 合同要点（逐条对齐，无其他端点）：
 * - `GET  /catalog` → `[{code,name}]` 固定目录，权限 `gad:supply:report:list`；
 * - `POST /query` body=ReportQuery → ReportVO，权限 `gad:supply:report:query`；
 * - `POST /drill/supplier` / `POST /drill/execution` 同样走 query 权限，
 *   服务端对下钻目标**二次鉴权重跑数据范围**（防 IDOR），前端不判断角色；
 * - `POST /export?fileName=` body=ReportQuery → ReportRow[]，权限 `gad:supply:report:export`；
 *   服务端同步写导出留痕；超 5 万行服务端直接拒绝，文案原样透出，前端 catch 后展示；
 * - `GET /export-logs?companyId=&reportCode=&limit=` → 留痕列表；
 * - ReportQuery 空字段一律不下发，防止服务端 trim 后误判。
 */

const BASE_URL = '/gad/supply/report'

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').toString().trim()
  if (value === '') {
    throw new Error('缺少公司上下文，统计报表必须按公司隔离查询')
  }
  return value
}

/** 下发表单清洗：只保留有值字段，数字/Long 转字符串仍由后端解析 */
function cleanQuery(query: ReportQuery): Record<string, unknown> {
  const out: Record<string, unknown> = {
    companyId: requireCompany(query.companyId),
    reportCode: (query.reportCode ?? '').trim()
  }
  if (out.reportCode === '') {
    throw new Error('请先选择报表')
  }
  const optional = [
    'periodKey',
    'startPeriod',
    'endPeriod',
    'currencyCode',
    'supplierId',
    'categoryId',
    'executorId',
    'drillSupplierId',
    'drillExecutionId'
  ] as const
  optional.forEach((key) => {
    const value = query[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      out[key] = String(value).trim()
    }
  })
  if (query.topN !== undefined && query.topN !== null && query.topN > 0) {
    out.topN = query.topN
  }
  if (query.includeZero === 0 || query.includeZero === 1) {
    out.includeZero = query.includeZero
  }
  return out
}

export async function getReportCatalog(): Promise<ReportCatalogItem[]> {
  const response = await request({
    url: `${BASE_URL}/catalog`,
    method: 'get'
  })
  return normalizeRows<ReportCatalogItem>(unwrapResponse<unknown>(response))
}

export async function queryReport(query: ReportQuery): Promise<ReportVO> {
  const response = await request({
    url: `${BASE_URL}/query`,
    method: 'post',
    data: cleanQuery(query)
  })
  return unwrapResponse<ReportVO>(response)
}

/** 供应商排行下钻交易明细：drillSupplierId 必填，服务端二次鉴权 */
export async function drillSupplierReport(query: ReportQuery): Promise<ReportVO> {
  const response = await request({
    url: `${BASE_URL}/drill/supplier`,
    method: 'post',
    data: cleanQuery(query)
  })
  return unwrapResponse<ReportVO>(response)
}

/** 台账行下钻执行单（PR-08）：drillExecutionId 必填，服务端二次鉴权 */
export async function drillExecutionReport(query: ReportQuery): Promise<ReportVO> {
  const response = await request({
    url: `${BASE_URL}/drill/execution`,
    method: 'post',
    data: cleanQuery(query)
  })
  return unwrapResponse<ReportVO>(response)
}

/** 导出取数：服务端同步写留痕；超行数阈值时 reject，文案由页面原样展示 */
export async function exportReportRows(
  query: ReportQuery,
  fileName?: string
): Promise<ReportRow[]> {
  const response = await request({
    url: `${BASE_URL}/export`,
    method: 'post',
    params: fileName && fileName.trim() !== '' ? { fileName: fileName.trim() } : undefined,
    data: cleanQuery(query)
  })
  return normalizeRows<ReportRow>(unwrapResponse<unknown>(response))
}

export async function listReportExportLogs(
  companyId: Id,
  reportCode?: string,
  limit?: number
): Promise<ReportExportLog[]> {
  const safeLimit = Math.min(Math.max(limit ?? EXPORT_LOGS_DEFAULT_LIMIT, 1), EXPORT_LOGS_LIMIT_MAX)
  const response = await request({
    url: `${BASE_URL}/export-logs`,
    method: 'get',
    params: {
      companyId: requireCompany(companyId),
      ...(reportCode && reportCode.trim() !== '' ? { reportCode: reportCode.trim() } : {}),
      limit: safeLimit
    }
  })
  return normalizeRows<ReportExportLog>(unwrapResponse<unknown>(response))
}
