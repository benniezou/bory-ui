import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  ConvertFromCnyResult,
  CurrencyEditForm,
  ExchangeRateConvertForm,
  ExchangeRateConvertResult,
  ExchangeRatePoint,
  ExchangeRatePointQuery,
  ExchangeRateQuery,
  ExchangeRateSyncQuery,
  ExchangeRateVO,
  MdCurrency,
  MdExchangeRateSync,
  MdExchangeRateSyncDetail,
  SyncStatusVO,
} from '@/types/api/fms/exchangeRate'

// ==================== 币种档案 ====================

/** 分页查询币种档案（编码/中文名/状态过滤） */
export function listCurrency(params?: {
  currencyCode?: string
  currencyNameCn?: string
  status?: number
  pageNum?: number
  pageSize?: number
}): Promise<TableDataInfo<MdCurrency[]>> {
  return request({ url: '/md/currency/list', method: 'get', params })
}

/** 查询启用币种选项（供换算/单据下拉） */
export function listCurrencyOptions(): Promise<AjaxResult<MdCurrency[]>> {
  return request({ url: '/md/currency/options', method: 'get' })
}

/** 查询单个币种详情 */
export function getCurrency(currencyCode: string): Promise<AjaxResult<MdCurrency>> {
  return request({ url: '/md/currency/' + currencyCode, method: 'get' })
}

/** 修改币种（V1.0 仅允许状态/排序/备注，CNY 不可停用） */
export function updateCurrency(data: CurrencyEditForm): Promise<AjaxResult> {
  return request({ url: '/md/currency', method: 'put', data })
}

// ==================== 汇率档案 ====================

/** 分页查询汇率档案（币种/类型/数据源/日期区间过滤） */
export function listExchangeRate(params?: ExchangeRateQuery): Promise<TableDataInfo<ExchangeRateVO[]>> {
  return request({ url: '/md/exchange-rate/list', method: 'get', params })
}

/** 各币种最新存量汇率（is_latest=1） */
export function listLatestExchangeRate(params?: {
  rateType?: string
  providerCode?: string
}): Promise<AjaxResult<ExchangeRateVO[]>> {
  return request({ url: '/md/exchange-rate/latest', method: 'get', params })
}

/** 单币种历史汇率（按生效日期倒序，最多 2000 条） */
export function listExchangeRateHistory(params: {
  currencyCode: string
  rateType?: string
  providerCode?: string
  startDate?: string
  endDate?: string
}): Promise<AjaxResult<ExchangeRateVO[]>> {
  return request({ url: '/md/exchange-rate/history', method: 'get', params })
}

/** 取指定业务日期的汇率（1 外币 = N 人民币，取该日或此前最近有效日；字段在响应顶层） */
export function getExchangeRate(params: ExchangeRatePointQuery): Promise<AjaxResult & ExchangeRatePoint> {
  return request({ url: '/md/exchange-rate/rate', method: 'get', params })
}

/** 外币金额换算为人民币 */
export function convertToCny(data: ExchangeRateConvertForm): Promise<AjaxResult<ExchangeRateConvertResult>> {
  return request({ url: '/md/exchange-rate/convert', method: 'post', data })
}

/** 人民币金额换算为指定外币（字段在响应顶层） */
export function convertFromCny(params: {
  currencyCode: string
  amount: number
  rateType?: string
  effectiveDate?: string
}): Promise<AjaxResult & ConvertFromCnyResult> {
  return request({ url: '/md/exchange-rate/convert-from-cny', method: 'post', params })
}

// ==================== 同步管理 ====================

/** 查询同步状态快照（含最近批次与明细，供页面顶部汇总/轮询） */
export function getSyncStatus(): Promise<AjaxResult<SyncStatusVO>> {
  return request({ url: '/md/exchange-rate/sync/status', method: 'get' })
}

/** 分页查询同步批次 */
export function listSyncBatch(params?: ExchangeRateSyncQuery): Promise<TableDataInfo<MdExchangeRateSync[]>> {
  return request({ url: '/md/exchange-rate/sync/list', method: 'get', params })
}

/** 查询批次明细（每币种一行结果） */
export function listSyncDetails(syncId: string): Promise<AjaxResult<MdExchangeRateSyncDetail[]>> {
  return request({ url: '/md/exchange-rate/sync/' + syncId, method: 'get' })
}

/** 手工触发同步（后端分布式锁防重，前端 10s 防重复提交） */
export function triggerSync(): Promise<AjaxResult<MdExchangeRateSync>> {
  return request({ url: '/md/exchange-rate/sync', method: 'post' })
}
