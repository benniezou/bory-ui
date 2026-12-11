import type { BaseEntity, PageDomain } from '../common'

/** 应付发票明细行（表 fm_ap_invoice_line，expense_subject_id 为行级借方科目） */
export interface FmApInvoiceLine extends BaseEntity {
  id?: string
  invoiceId?: string
  lineNo?: number
  expenseSubjectId?: string
  itemCode?: string
  itemName?: string
  qty?: number
  priceExclTax?: number
  /** 0.13 = 13% */
  taxRate?: number
  amountExclTax?: number
  taxAmount?: number
  amountInclTax?: number
}

/** 应付发票（表 fm_ap_invoice，金额由行汇总派生，paid/outstanding 由核销维护） */
export interface FmApInvoice extends BaseEntity {
  id?: string
  invoiceNo?: string
  invoiceDate?: string
  dueDate?: string
  supplierId?: string
  supplierCode?: string
  supplierName?: string
  currencyCode?: string
  exchangeRate?: number
  amountExclTax?: number
  taxAmount?: number
  amountInclTax?: number
  paidAmount?: number
  outstandingAmount?: number
  /** DRAFT / REVIEWED / POSTED / REVERSED */
  status?: string
  voucherId?: string
  reversalVoucherId?: string
  postedAt?: string
  reversedAt?: string
  sourceSystem?: string
  sourceType?: string
  sourceId?: string
  sourceNo?: string
  sourceKey?: string
  version?: number
}

export interface FmApInvoiceQuery extends PageDomain {
  invoiceNo?: string
  supplierName?: string
  status?: string
  beginDate?: string
  endDate?: string
}

/** 应付付款单（表 fm_ap_payment，applied/unapplied 由核销维护） */
export interface FmApPayment extends BaseEntity {
  id?: string
  paymentNo?: string
  paymentDate?: string
  supplierId?: string
  supplierCode?: string
  supplierName?: string
  paymentMethod?: string
  currencyCode?: string
  exchangeRate?: number
  amount?: number
  appliedAmount?: number
  unappliedAmount?: number
  /** DRAFT / REVIEWED / POSTED / REVERSED */
  status?: string
  voucherId?: string
  reversalVoucherId?: string
  postedAt?: string
  reversedAt?: string
  version?: number
}

export interface FmApPaymentQuery extends PageDomain {
  paymentNo?: string
  supplierName?: string
  status?: string
  beginDate?: string
  endDate?: string
}

/** 应付核销明细（表 fm_ap_writeoff，含单据号快照） */
export interface FmApWriteoff extends BaseEntity {
  id?: string
  paymentId?: string
  invoiceId?: string
  writeOffAmount?: number
  writeOffDate?: string
  /** ACTIVE / REVERSED */
  status?: string
  reversedAt?: string
  reversedBy?: string
  reversedReason?: string
  invoiceNo?: string
  invoiceDate?: string
  paymentNo?: string
  paymentDate?: string
}

export interface ApInvoiceLinePayload {
  expenseSubjectId?: string
  itemCode?: string
  itemName?: string
  qty?: number
  priceExclTax?: number
  taxRate?: number
  taxAmount?: number
}

export interface ApInvoiceSaveRequest {
  id?: string
  version?: number
  invoiceDate?: string
  dueDate?: string
  supplierId?: string
  supplierCode?: string
  supplierName?: string
  currencyCode?: string
  remark?: string
  lines: ApInvoiceLinePayload[]
}

export interface ApPaymentSaveRequest {
  id?: string
  version?: number
  paymentDate?: string
  supplierId?: string
  supplierCode?: string
  supplierName?: string
  paymentMethod?: string
  currencyCode?: string
  amount?: number
  remark?: string
}

export interface ApWriteoffRequest {
  invoiceId?: string
  paymentId?: string
  amount?: number
  writeOffDate?: string
}

export interface ApInvoiceDetail {
  invoice: FmApInvoice
  lines: FmApInvoiceLine[]
  writeoffs: FmApWriteoff[]
}

export interface ApPaymentDetail {
  payment: FmApPayment
  writeoffs: FmApWriteoff[]
}
