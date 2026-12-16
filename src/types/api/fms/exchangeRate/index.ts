import type { BaseEntity, PageDomain } from '../../common'

/** 汇率类型（字典 erp_exchange_rate_type） */
export type ExchangeRateTypeCode = 'DAILY' | 'PERIOD_END' | 'MONTH_AVG'

/** 同步批次状态 */
export type SyncStatusCode = 'RUNNING' | 'SUCCESS' | 'PARTIAL' | 'FAILED'

/** 同步明细结果状态 */
export type SyncResultStatusCode = 'SUCCESS' | 'FAILED' | 'SKIPPED'

/** 币种档案（表 md_currency，后端 Long 序列化为字符串） */
export interface MdCurrency extends BaseEntity {
  /** 主键 */
  id?: string
  /** ISO 币种编码，如 USD */
  currencyCode?: string
  /** 英文名称 */
  currencyName?: string
  /** 中文名称 */
  currencyNameCn?: string
  /** ISO 数字编码 */
  numericCode?: string
  /** 金额小数位（不是汇率精度） */
  minorUnit?: number
  /** 货币符号 */
  currencySymbol?: string
  /** 是否本位币：1 是 / 0 否（仅 CNY 为 1） */
  isBaseCurrency?: number
  /** 启用状态：1 启用 / 0 停用 */
  status?: number
  /** 排序号 */
  sortOrder?: number
}

/** 币种修改入参（V1.0 仅允许状态/排序/备注） */
export interface CurrencyEditForm {
  id: string
  status?: number
  sortOrder?: number
  remark?: string
}

/** 汇率档案展示对象（联表补齐中文名与符号） */
export interface ExchangeRateVO {
  /** 主键 */
  id?: string
  /** 外币编码 */
  currencyCode?: string
  /** 币种中文名 */
  currencyNameCn?: string
  /** 货币符号 */
  currencySymbol?: string
  /** 本位币编码 */
  baseCurrencyCode?: string
  /** 汇率类型 */
  rateType?: ExchangeRateTypeCode
  /** 标准人民币汇率（1 外币 = N 人民币） */
  exchangeRate?: number
  /** 生效日期 yyyy-MM-dd */
  effectiveDate?: string
  /** 数据源编码 */
  providerCode?: string
  /** API 原始汇率 */
  sourceRate?: number
  /** API 原始基准币种 */
  sourceBaseCurrency?: string
  /** API 获取时间 */
  fetchedAt?: string
  /** 数据状态：1 有效 / 0 无效 */
  status?: number
  /** 是否最新记录 */
  isLatest?: number
  /** 创建时间 */
  createTime?: string
}

/** 汇率档案分页查询参数 */
export interface ExchangeRateQuery extends PageDomain {
  /** 币种编码 */
  currencyCode?: string
  /** 汇率类型 */
  rateType?: string
  /** 数据源编码 */
  providerCode?: string
  /** 生效日期起（yyyy-MM-dd） */
  startDate?: string
  /** 生效日期止（yyyy-MM-dd） */
  endDate?: string
}

/** 汇率取数入参 */
export interface ExchangeRatePointQuery {
  currencyCode: string
  baseCurrencyCode?: string
  rateType?: string
  effectiveDate?: string
  providerCode?: string
}

/** 汇率取数返回（/rate 接口字段位于 AjaxResult 顶层，不在 data 内） */
export interface ExchangeRatePoint {
  currencyCode: string
  effectiveDate: string
  exchangeRate: number
}

/** 人民币换算入参（对应后端 ExchangeRateConvertRequest） */
export interface ExchangeRateConvertForm {
  /** 外币编码（CNY 除外） */
  currencyCode: string
  /** 本位币编码，默认 CNY */
  baseCurrencyCode?: string
  /** 待换算金额 */
  amount: number
  /** 业务日期 yyyy-MM-dd */
  effectiveDate: string
  /** 汇率类型，默认 DAILY */
  rateType?: string
}

/** 人民币换算结果（对应后端 ExchangeRateConvertResult） */
export interface ExchangeRateConvertResult {
  currencyCode?: string
  currencyNameCn?: string
  baseCurrencyCode?: string
  /** 原始金额 */
  amount?: number
  /** 使用的汇率（1 外币 = N 本位币） */
  exchangeRate?: number
  /** 换算后金额（按币种 minorUnit 舍入） */
  convertedAmount?: number
  rateType?: string
  /** 请求的业务日期 */
  effectiveDate?: string
  /** 实际命中的汇率生效日期 */
  rateDate?: string
  providerCode?: string
}

/** CNY→外币换算返回（/convert-from-cny 接口字段位于 AjaxResult 顶层，不在 data 内） */
export interface ConvertFromCnyResult {
  currencyCode: string
  amount: number
  convertedAmount: number
}

/** 汇率同步批次（表 md_exchange_rate_sync） */
export interface MdExchangeRateSync {
  id?: string
  /** 同步批次号 */
  batchNo?: string
  /** 数据源编码 */
  providerCode?: string
  /** 标准基础币种 */
  baseCurrencyCode?: string
  /** 汇率类型 */
  rateType?: string
  /** 同步日期 yyyy-MM-dd */
  syncDate?: string
  /** 开始时间 */
  startTime?: string
  /** 结束时间 */
  endTime?: string
  totalCount?: number
  successCount?: number
  failureCount?: number
  /** 状态：RUNNING / SUCCESS / PARTIAL / FAILED */
  syncStatus?: SyncStatusCode
  /** 批次级错误信息 */
  errorMessage?: string
  createTime?: string
}

/** 汇率同步明细（表 md_exchange_rate_sync_detail，每币种一行） */
export interface MdExchangeRateSyncDetail {
  id?: string
  /** 同步批次ID */
  syncId?: string
  /** 币种 */
  currencyCode?: string
  /** API 原始汇率 */
  sourceRate?: number
  /** 标准化后的人民币汇率 */
  normalizedRate?: number
  /** 生效日期 */
  effectiveDate?: string
  /** 结果状态：SUCCESS / FAILED / SKIPPED */
  resultStatus?: SyncResultStatusCode
  /** 成功写入的汇率档案ID */
  exchangeRateId?: string
  /** 失败原因 */
  errorMessage?: string
  createTime?: string
}

/** 同步批次分页查询参数 */
export interface ExchangeRateSyncQuery extends PageDomain {
  /** 数据源编码 */
  providerCode?: string
  /** 状态 */
  syncStatus?: string
  /** 同步日期起 */
  startDate?: string
  /** 同步日期止 */
  endDate?: string
}

/** 同步状态快照（同步记录页顶部汇总） */
export interface SyncStatusVO {
  /** 是否存在进行中的批次 */
  running?: boolean
  /** 最近一次批次（任意状态） */
  latestBatch?: MdExchangeRateSync
  /** 最近一次批次明细 */
  latestDetails?: MdExchangeRateSyncDetail[]
  /** 最近一次成功批次（含部分成功） */
  lastSuccess?: MdExchangeRateSync
  /** 已启用币种数量（同步候选集） */
  currencyCount?: number
  /** 当前启用的数据源编码 */
  providerCode?: string
}

/** 同步批次状态标签色 */
export function syncStatusTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'PARTIAL') return 'warning'
  if (status === 'FAILED') return 'danger'
  return 'info'
}

/** 同步批次状态展示文案 */
export function syncStatusLabel(status?: string): string {
  const map: Record<string, string> = {
    RUNNING: '同步中',
    SUCCESS: '成功',
    PARTIAL: '部分成功',
    FAILED: '失败',
  }
  return map[status || ''] || status || '-'
}

/** 同步明细结果标签色 */
export function syncResultTagType(status?: string): 'success' | 'danger' | 'info' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'FAILED') return 'danger'
  return 'info'
}

/** 同步明细结果展示文案 */
export function syncResultLabel(status?: string): string {
  const map: Record<string, string> = {
    SUCCESS: '成功',
    FAILED: '失败',
    SKIPPED: '跳过（已存在）',
  }
  return map[status || ''] || status || '-'
}

/** 汇率类型展示文案（与字典 erp_exchange_rate_type 对齐） */
export function rateTypeLabel(type?: string): string {
  const map: Record<string, string> = {
    DAILY: '每日汇率',
    PERIOD_END: '期末汇率',
    MONTH_AVG: '月平均汇率',
  }
  return map[type || ''] || type || '-'
}
