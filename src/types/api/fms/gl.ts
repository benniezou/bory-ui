import type { BaseEntity, PageDomain } from '../common'

/** 会计科目（表 fm_gl_subject，树形返回时带 children） */
export interface FmGlSubject extends BaseEntity {
  id?: string
  parentId?: string
  subjectCode?: string
  subjectName?: string
  /** ASSET / LIABILITY / EQUITY / PROFIT / COST */
  subjectCategory?: string
  /** DEBIT / CREDIT */
  balanceDirection?: string
  levelNo?: number
  isLeaf?: number
  currencyCheck?: number
  auxiliaryCheck?: number
  cashFlowCheck?: number
  enabled?: number
  version?: number
  children?: FmGlSubject[]
}

/** 科目辅助核算规则 */
export interface FmGlSubjectAuxRule extends BaseEntity {
  id?: string
  subjectId?: string
  auxiliaryTypeId?: string
  requiredFlag?: number
  typeCode?: string
  typeName?: string
}

export interface SubjectAuxRulePayload {
  auxiliaryTypeId?: string
  requiredFlag?: number
}

/** 会计期间（表 fm_gl_period） */
export interface FmGlPeriod extends BaseEntity {
  id?: string
  fiscalYear?: number
  periodNo?: number
  startDate?: string
  endDate?: string
  /** OPEN / CLOSING / CLOSED */
  periodStatus?: string
  openedAt?: string
  closedAt?: string
  closedBy?: string
  /** 来自 fm_gl_close：PENDING / BLOCKED / READY / CLOSED */
  closeStatus?: string
}

export interface FmGlPeriodQuery extends PageDomain {
  fiscalYear?: number
  periodStatus?: string
}

/** 凭证明细辅助核算快照 */
export interface FmGlVoucherLineAux extends BaseEntity {
  id?: string
  voucherLineId?: string
  auxiliaryTypeId?: string
  auxiliaryItemId?: string
  auxiliaryCodeSnapshot?: string
  auxiliaryNameSnapshot?: string
  typeCode?: string
  typeName?: string
}

/** 凭证明细（表 fm_gl_voucher_line） */
export interface FmGlVoucherLine extends BaseEntity {
  id?: string
  voucherId?: string
  lineNo?: number
  subjectId?: string
  summary?: string
  currencyCode?: string
  exchangeRate?: number
  debitAmount?: number
  creditAmount?: number
  localDebitAmount?: number
  localCreditAmount?: number
  cashFlowItemId?: string
  subjectCode?: string
  subjectName?: string
  auxList?: FmGlVoucherLineAux[]
}

/** 会计凭证（表 fm_gl_voucher） */
export interface FmGlVoucher extends BaseEntity {
  id?: string
  voucherNo?: string
  voucherDate?: string
  periodId?: string
  voucherType?: string
  sourceType?: string
  sourceId?: string
  summary?: string
  totalDebit?: number
  totalCredit?: number
  /** DRAFT / REVIEWED / POSTED / REVERSED */
  status?: string
  reviewerId?: string
  reviewedAt?: string
  posterId?: string
  postedAt?: string
  reversalVoucherId?: string
  periodName?: string
  lineCount?: number
  version?: number
}

export interface FmGlVoucherQuery extends PageDomain {
  voucherNo?: string
  periodId?: string
  status?: string
  voucherType?: string
  sourceType?: string
  beginDate?: string
  endDate?: string
}

export interface VoucherAuxPayload {
  auxiliaryTypeId?: string
  auxiliaryItemId?: string
}

export interface VoucherLinePayload {
  lineNo?: number
  subjectId?: string
  summary?: string
  currencyCode?: string
  exchangeRate?: number
  debitAmount?: number
  creditAmount?: number
  cashFlowItemId?: string
  auxList?: VoucherAuxPayload[]
}

export interface VoucherSourcePayload {
  sourceSystem?: string
  sourceType?: string
  sourceId?: string
  sourceLineId?: string
  sourceNo?: string
  sourceKey?: string
}

export interface VoucherSaveRequest {
  id?: string
  voucherType?: string
  voucherDate?: string
  summary?: string
  version?: number
  lines: VoucherLinePayload[]
  source?: VoucherSourcePayload
}

export interface VoucherDetail {
  voucher: FmGlVoucher
  lines: FmGlVoucherLine[]
}

/** 凭证模板分录规则 */
export interface FmGlVoucherRule extends BaseEntity {
  id?: string
  templateId?: string
  lineNo?: number
  subjectId?: string
  /** DEBIT / CREDIT */
  direction?: string
  amountExpression?: string
  summaryTemplate?: string
  subjectCode?: string
  subjectName?: string
}

/** 凭证模板（表 fm_gl_voucher_template） */
export interface FmGlVoucherTemplate extends BaseEntity {
  id?: string
  templateCode?: string
  templateName?: string
  sourceSystem?: string
  sourceType?: string
  enabled?: number
  version?: number
  rules?: FmGlVoucherRule[]
}

export interface FmGlVoucherTemplateQuery extends PageDomain {
  templateCode?: string
  templateName?: string
  sourceSystem?: string
  sourceType?: string
  enabled?: number
}

export interface VoucherRulePayload {
  lineNo?: number
  subjectId?: string
  direction?: string
  amountExpression?: string
  summaryTemplate?: string
}

export interface VoucherTemplateSaveRequest {
  id?: string
  templateCode?: string
  templateName?: string
  sourceSystem?: string
  sourceType?: string
  enabled?: number
  version?: number
  rules: VoucherRulePayload[]
}

/** 明细账（表 fm_gl_ledger，查询联动科目/凭证展示字段） */
export interface FmGlLedger extends BaseEntity {
  id?: string
  voucherLineId?: string
  voucherId?: string
  periodId?: string
  subjectId?: string
  voucherDate?: string
  currencyCode?: string
  debitAmount?: number
  creditAmount?: number
  localDebitAmount?: number
  localCreditAmount?: number
  subjectCode?: string
  subjectName?: string
  voucherNo?: string
  summary?: string
  periodName?: string
}

export interface FmGlLedgerQuery extends PageDomain {
  periodId?: string
  subjectId?: string
  currencyCode?: string
  voucherNo?: string
  beginDate?: string
  endDate?: string
}

/** 科目余额（表 fm_gl_balance，净值法） */
export interface FmGlBalance {
  id?: string
  periodId?: string
  subjectId?: string
  currencyCode?: string
  openingDebit?: number
  openingCredit?: number
  periodDebit?: number
  periodCredit?: number
  endingDebit?: number
  endingCredit?: number
  subjectCode?: string
  subjectName?: string
  subjectCategory?: string
  balanceDirection?: string
  isLeaf?: number
  periodName?: string
}

/** 结账检查项/结果 */
export interface ClosePrecheckItem {
  code?: string
  label?: string
  passed?: boolean
  skipped?: boolean
  detail?: string
}

export interface ClosePrecheckResult {
  periodId?: string
  periodName?: string
  ready?: boolean
  items?: ClosePrecheckItem[]
}

/** 结账日志（表 fm_gl_close_log） */
export interface FmGlCloseLog extends BaseEntity {
  id?: string
  periodId?: string
  /** CLOSE / REOPEN */
  actionType?: string
  actionReason?: string
  operatorId?: string
  actionAt?: string
  periodName?: string
}

/** 财务工作台汇总 */
export interface FmsDashboardSummary {
  periodId?: string
  periodName?: string
  periodStatus?: string
  closeStatus?: string
  draftCount?: number
  reviewedCount?: number
  postedCount?: number
  reversedCount?: number
  periodDebit?: number
  periodCredit?: number
  subjectCount?: number
  enabledSubjectCount?: number
}
