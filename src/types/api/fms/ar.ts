import type { BaseEntity, PageDomain } from '../common'

/** 应收发票明细行（表 fm_ar_invoice_line，金额由数量×单价派生） */
export interface ArInvoiceLine extends BaseEntity {
  id?: string
  invoiceId?: string
  lineNo?: number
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

/** 应收发票（表 fm_ar_invoice） */
export interface ArInvoice extends BaseEntity {
  id?: string
  invoiceNo?: string
  invoiceDate?: string
  dueDate?: string
  customerId?: string
  customerCode?: string
  customerName?: string
  currencyCode?: string
  exchangeRate?: number
  amountExclTax?: number
  taxAmount?: number
  amountInclTax?: number
  receivedAmount?: number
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

export interface ArInvoiceQuery extends PageDomain {
  invoiceNo?: string
  customerName?: string
  status?: string
  beginDate?: string
  endDate?: string
}

/** 应收收款单（表 fm_ar_receipt） */
export interface ArReceipt extends BaseEntity {
  id?: string
  receiptNo?: string
  receiptDate?: string
  customerId?: string
  customerCode?: string
  customerName?: string
  receiptMethod?: string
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

export interface ArReceiptQuery extends PageDomain {
  receiptNo?: string
  customerName?: string
  status?: string
  beginDate?: string
  endDate?: string
}

/** 应收核销明细（表 fm_ar_writeoff，含单据号快照） */
export interface ArWriteoff extends BaseEntity {
  id?: string
  receiptId?: string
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
  receiptNo?: string
  receiptDate?: string
}

export interface ArInvoiceLinePayload {
  itemCode?: string
  itemName?: string
  qty?: number
  priceExclTax?: number
  taxRate?: number
  taxAmount?: number
}

export interface ArInvoiceSaveRequest {
  id?: string
  version?: number
  invoiceDate?: string
  dueDate?: string
  customerId?: string
  customerCode?: string
  customerName?: string
  currencyCode?: string
  remark?: string
  lines: ArInvoiceLinePayload[]
}

export interface ArReceiptSaveRequest {
  id?: string
  version?: number
  receiptDate?: string
  customerId?: string
  customerCode?: string
  customerName?: string
  receiptMethod?: string
  currencyCode?: string
  amount?: number
  remark?: string
}

export interface ArWriteoffRequest {
  invoiceId?: string
  receiptId?: string
  amount?: number
  writeOffDate?: string
}

export interface ArInvoiceDetail {
  invoice: ArInvoice
  lines: ArInvoiceLine[]
  writeoffs: ArWriteoff[]
}

export interface ArReceiptDetail {
  receipt: ArReceipt
  writeoffs: ArWriteoff[]
}
