import type { BaseEntity } from '../../../common'

/** 月度对账单（表 os_reconcile_statement） */
export interface OsReconcileStatement extends BaseEntity {
  id?: string
  /** 对账单号（编码规则 OS_STATEMENT） */
  statementNo?: string
  supplierId?: string
  supplierName?: string
  /** 对账期间（yyyy-MM） */
  period?: string
  totalAmount?: number
  deductAmount?: number
  adjustAmount?: number
  payableAmount?: number
  invoiceNo?: string
  invoiceDate?: string
  paidAmount?: number
  /** 对账状态：字典 erp_os_statement_status */
  statementStatus?: string
  confirmedBy?: string
  confirmedTime?: string
  delFlag?: string
}

/** 费用记录（表 os_cost_record） */
export interface OsCostRecord extends BaseEntity {
  id?: string
  costNo?: string
  orderId?: string
  orderDetailId?: string
  receiptDetailId?: string
  supplierId?: string
  /** 费用类型：字典 erp_os_fee_type */
  feeType?: string
  qty?: number
  unitPrice?: number
  amount?: number
  untaxedAmount?: number
  /** 责任方：字典 erp_os_duty_party */
  dutyParty?: string
  bizDate?: string
  reconcileStatus?: string
  reconcileNo?: string
}

/** 生成对账单入参（OsStatementGenerateDTO） */
export interface OsStatementGenerateForm {
  supplierId: string
  /** 对账期间（yyyy-MM） */
  period: string
  remark?: string
}

/** 对账单开票入参（OsStatementInvoiceDTO） */
export interface OsStatementInvoiceForm {
  invoiceNo: string
  invoiceDate: string
}

/** 对账单付款入参（OsStatementPayDTO） */
export interface OsStatementPayForm {
  amount: number
}

/** 对账单详情（OsStatementDetailVO） */
export interface OsStatementDetailVO {
  statement?: OsReconcileStatement
  costs?: OsCostRecord[]
}
