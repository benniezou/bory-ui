/**
 * GAD-02.2.2 库存领用出库类型（前端契约以后端 `StockIssueVO/DTO` 为唯一来源）。
 *
 * 口径：
 * - ID 一律 string（雪花 ID 超出 JS 安全整数）；数量/单价是字符串小数，不做 number 往返；
 * - 双状态分列：`status` 业务态（DRAFT→SUBMITTED→APPROVED→ISSUED）与 `reviewResult` 审核维度；
 * - `availableActions` 由后端在列表/详情 VO 直接下发，按钮显隐只认它，前端不推断状态机。
 */

export type Id = string

/** `gad_stock_issue.status` */
export type StockIssueStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'ISSUED'
  | 'CANCELLED'
  | 'REVERSED'

/** `gad_stock_issue.review_result` */
export type StockIssueReviewResult = 'APPROVED' | 'REJECTED' | 'RETURNED'

export type StockIssueType = 'ROUTINE' | 'PROJECT' | 'TEMP'

/** 后端动作码（含发放字面量 ISSUE，SupplyActions 无对应项） */
export type StockIssueActionCode =
  | 'VIEW'
  | 'EDIT'
  | 'SUBMIT'
  | 'CONFIRM'
  | 'REJECT'
  | 'ISSUE'
  | 'CANCEL'
  | 'REMOVE'

export interface StockIssueLine {
  id: Id
  issueId?: Id
  lineNo?: number
  itemId: Id
  itemCode?: string
  itemName?: string
  locationId?: Id
  lotNo?: string
  unitCode?: string
  requestedQty: string
  approvedQty?: string
  issuedQty?: string
  returnedQty?: string
  unitCost?: string
  lineStatus?: 'PENDING' | 'ISSUED' | 'PARTIAL' | 'CLOSED' | 'CANCELLED'
  remark?: string
}

export interface StockIssue {
  id: Id
  companyId: Id
  issueNo: string
  issueDate?: string
  issueType?: StockIssueType
  applicantId?: Id
  applicantDeptId?: Id
  recipientId?: Id
  recipientDeptId?: Id
  targetLocationId?: Id
  purpose?: string
  status: StockIssueStatus
  reviewResult?: StockIssueReviewResult
  reviewComment?: string
  reviewerId?: Id
  reviewedAt?: string
  submittedBy?: Id
  submittedAt?: string
  issuedBy?: Id
  issuedAt?: string
  cancelledBy?: Id
  cancelledAt?: string
  cancelReason?: string
  remark?: string
  createdBy?: Id
  createdAt?: string
  lines?: StockIssueLine[]
  availableActions?: StockIssueActionCode[]
}

export interface StockIssueQueryParams {
  pageNum: number
  pageSize: number
  companyId?: Id
  status?: StockIssueStatus
  issueType?: StockIssueType
  applicantId?: Id
  recipientId?: Id
  keyword?: string
  beginDate?: string
  endDate?: string
}

export interface StockIssuePage {
  rows: StockIssue[]
  total: number
}

export interface StockIssueLineInput {
  itemId: Id
  locationId?: Id
  lotNo?: string
  requestedQty: string
  remark?: string
}

/** `dto/StockIssueUpsertRequest`；issueNo/status 由服务端写入，不在请求类型中 */
export interface StockIssueUpsertPayload {
  companyId: Id
  issueDate?: string
  issueType?: StockIssueType
  applicantId?: Id
  applicantDeptId?: Id
  recipientId?: Id
  recipientDeptId?: Id
  targetLocationId?: Id
  purpose: string
  remark?: string
  lines: StockIssueLineInput[]
}

export const STOCK_ISSUE_TYPE_OPTIONS: Array<{ value: StockIssueType; label: string }> = [
  { value: 'ROUTINE', label: '日常领用' },
  { value: 'PROJECT', label: '项目领用' },
  { value: 'TEMP', label: '临时领用' }
]

export const STOCK_ISSUE_STATUS_LABELS: Record<StockIssueStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  APPROVED: '已审批',
  REJECTED: '已驳回',
  ISSUED: '已发放',
  CANCELLED: '已取消',
  REVERSED: '已冲销'
}
