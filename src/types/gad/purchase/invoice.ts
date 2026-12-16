/**
 * GAD-02.1.8 §7 行政采购发票登记类型（对齐后端 `vo/InvoiceRegisterVO`、`dto/InvoiceQuery`、
 * `dto/InvoiceUpsertRequest`）。
 *
 * 口径：
 * - 去重键 `(supplierId, invoiceNo, invoiceDate)` 由服务端强制：精确命中拒绝，
 *   同票号不同开票日只标 `isDuplicate = 1` 交人工确认，前端不自行判重；
 * - 更正允许清空税额/引用/附件，但**改票号或开票日期必须填更正说明**（服务端拒绝）；
 * - 作废是逻辑删除，且仅限「手工登记 + 未结账期间」；`FMS_SYNC` 渠道发票由财务侧红冲，GAD 不改；
 * - 金额/税率字符串小数展示，ID 一律 `string`。
 */

import type { Id } from './ledger'

export type { Id }

/** `gad_invoice_register.register_channel` */
export type InvoiceRegisterChannel = 'MANUAL' | 'FMS_SYNC'

/** 后端 `LedgerRules.INVOICE_TYPES` 白名单 */
export type InvoiceType = 'VAT_SPECIAL' | 'VAT_COMMON' | 'OTHER'

/** 列表行 `availableActions`：后端按渠道 + 结账期 + 权限码算，前端只照单渲染 */
export type InvoiceActionCode = 'VIEW' | 'EDIT' | 'REMOVE' | 'SYNC'

/** 与后端 `InvoiceRegisterVO` 一一对应 */
export interface SupplyInvoice {
  id: Id
  companyId: Id
  supplierId?: Id
  supplierName?: string
  invoiceNo?: string
  invoiceCode?: string
  /** yyyy-MM-dd */
  invoiceDate?: string
  invoiceType?: InvoiceType
  /** 价税合计（字符串小数） */
  amount?: string | null
  taxAmount?: string | null
  taxRate?: string | null
  currencyCode?: string
  /** 关联执行单（服务端把 JSON 数组解成字符串列表） */
  executionIds?: Id[]
  requestIds?: Id[]
  attachmentRefs?: string[]
  /** 1 疑似重复（同票号不同开票日） */
  isDuplicate?: number
  duplicateOfId?: Id
  duplicateOfInvoiceNo?: string
  registerChannel?: InvoiceRegisterChannel
  syncBatchNo?: string
  remark?: string
  createdBy?: Id
  createdByName?: string
  createdAt?: string
  updatedBy?: Id
  updatedByName?: string
  updatedAt?: string
  /** 乐观锁版本：更正/作废必须回传列表返回的值 */
  version?: number
  availableActions?: InvoiceActionCode[]
}

/** 与后端 `dto/InvoiceUpsertRequest` 一一对应（金额提交字符串，服务端转 BigDecimal） */
export interface InvoiceUpsertPayload {
  companyId: Id
  /** 更正必填，新增留空 */
  id?: Id
  supplierId: Id
  invoiceNo: string
  invoiceCode?: string
  /** yyyy-MM-dd */
  invoiceDate: string
  invoiceType: InvoiceType
  amount: string
  taxAmount?: string
  taxRate?: string
  /** 3 位 ISO 代码 */
  currencyCode: string
  executionIds?: Id[]
  requestIds?: Id[]
  attachmentRefs?: string[]
  remark?: string
  /** 更正必填 */
  version?: number
}

/** 与后端 `dto/InvoiceQuery` 一一对应（期间按开票日归属，期间优先于日期区间） */
export interface InvoiceQueryParams {
  companyId: Id
  /** 票号 / 供应商名 模糊 */
  keyword?: string
  supplierId?: Id
  /** yyyyMM */
  periodKey?: string
  /** yyyy-MM-dd */
  startDate?: string
  endDate?: string
  registerChannel?: InvoiceRegisterChannel
  /** 1 只看疑似重复 */
  duplicateOnly?: number
  pageNum: number
  pageSize: number
}

export interface InvoicePage {
  rows: SupplyInvoice[]
  total: number
}

// ---------------------------------------------------------------- 展示口径

export const INVOICE_TYPE_OPTIONS: Array<{ value: InvoiceType; label: string }> = [
  { value: 'VAT_SPECIAL', label: '增值税专用发票' },
  { value: 'VAT_COMMON', label: '增值税普通发票' },
  { value: 'OTHER', label: '其他' }
]

export const INVOICE_TYPE_LABELS: Record<InvoiceType, string> = {
  VAT_SPECIAL: '增值税专用发票',
  VAT_COMMON: '增值税普通发票',
  OTHER: '其他'
}

export const REGISTER_CHANNEL_OPTIONS: Array<{ value: InvoiceRegisterChannel; label: string }> = [
  { value: 'MANUAL', label: '手工登记' },
  { value: 'FMS_SYNC', label: '财务同步' }
]

export const REGISTER_CHANNEL_LABELS: Record<InvoiceRegisterChannel, string> = {
  MANUAL: '手工登记',
  FMS_SYNC: '财务同步'
}

/** 服务端 `PAGE_MAX_SIZE = 200`（InvoiceServiceImpl） */
export const INVOICE_PAGE_SIZE_MAX = 200

export const INVOICE_PAGE_SIZES = [10, 20, 50, 100]
