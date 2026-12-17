export interface ExpenseBillLineQuery {
  pageNum: number
  pageSize: number
  companyId: string
  expenseId: string
  expenseCategoryId?: string
  keyword?: string
}

export interface ExpenseBillLineVO {
  id: string
  expenseId: string
  lineNo: number
  sourceLineId?: string | null
  lineDescription?: string | null
  expenseCategoryId?: string | null
  quantity?: string | null
  unitCode?: string | null
  unitPrice?: string | null
  netAmount?: string | null
  taxRate?: string | null
  taxAmount?: string | null
  grossAmount?: string | null
  departmentId?: string | null
  costCenterCode?: string | null
  projectCode?: string | null
  remark?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface ExpenseBillLineItemPayload {
  lineNo?: number | null
  sourceLineId?: string | null
  lineDescription: string
  expenseCategoryId: string
  quantity?: number | null
  unitCode?: string | null
  unitPrice?: number | null
  netAmount?: number | null
  taxRate?: number | null
  taxAmount?: number | null
  grossAmount?: number | null
  departmentId?: string | null
  costCenterCode?: string | null
  projectCode?: string | null
  remark?: string | null
  reason?: string | null
}

export interface ExpenseBillLineUpsertPayload extends ExpenseBillLineItemPayload {
  companyId: string
  expenseId: string
}

export interface ExpenseBillLineReplacePayload {
  companyId: string
  expenseId: string
  items: ExpenseBillLineItemPayload[]
  reason?: string | null
}
