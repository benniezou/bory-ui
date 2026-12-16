/**
 * GAD-02.2.3 库存退库类型（本线只做 STOCK_RETURN；ACCEPTANCE_RETURN 属到货验收线，仅只读展示）。
 *
 * 双状态分列：`reviewResult`（ACCEPTED/REJECTED/PARTIAL，入库检查结论）× `status`（业务态）。
 */

export type Id = string

/** `gad_stock_return.status` */
export type StockReturnStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'REVERSED'

export type StockReturnReviewResult = 'ACCEPTED' | 'REJECTED' | 'PARTIAL'

export type StockReturnType = 'STOCK_RETURN' | 'ACCEPTANCE_RETURN'

/** 质量状况：GOOD 回可用；OPENED/OTHER 回隔离（frozen）；DAMAGED 不进库存 */
export type QualityCondition = 'GOOD' | 'DAMAGED' | 'OPENED' | 'OTHER'

export type StockReturnActionCode =
  | 'VIEW'
  | 'EDIT'
  | 'SUBMIT'
  | 'REVIEW'
  | 'CONFIRM'
  | 'CANCEL'
  | 'REMOVE'

export interface StockReturnLine {
  id: Id
  returnId?: Id
  lineNo?: number
  issueLineId: Id
  itemId: Id
  itemCode?: string
  itemName?: string
  locationId?: Id
  lotNo?: string
  unitCode?: string
  returnedQty: string
  acceptedQty?: string
  rejectedQty?: string
  qualityCondition?: QualityCondition
  remark?: string
  createdAt?: string
}

export interface StockReturn {
  id: Id
  companyId: Id
  returnNo: string
  returnDate?: string
  issueId?: Id
  issueNo?: string
  returnerId?: Id
  returnReason?: string
  returnType: StockReturnType
  acceptanceLineId?: Id
  reviewResult?: StockReturnReviewResult
  reviewComment?: string
  reviewerId?: Id
  reviewedAt?: string
  status: StockReturnStatus
  confirmedBy?: Id
  confirmedAt?: string
  remark?: string
  createdBy?: Id
  createdAt?: string
  lines?: StockReturnLine[]
  availableActions?: StockReturnActionCode[]
}

export interface StockReturnQueryParams {
  pageNum: number
  pageSize: number
  companyId?: Id
  status?: StockReturnStatus
  returnType?: StockReturnType
  issueId?: Id
  returnerId?: Id
  keyword?: string
  beginDate?: string
  endDate?: string
}

export interface StockReturnPage {
  rows: StockReturn[]
  total: number
}

export interface StockReturnLineInput {
  /** 编辑/检查定位用 */
  id?: Id
  issueLineId: Id
  returnedQty: string
  acceptedQty?: string
  rejectedQty?: string
  qualityCondition?: QualityCondition
  remark?: string
}

/** `dto/StockReturnUpsertRequest`；returnNo/returnType/status 由服务端写入 */
export interface StockReturnUpsertPayload {
  companyId: Id
  returnDate?: string
  issueId: Id
  returnerId?: Id
  returnReason: string
  remark?: string
  lines: StockReturnLineInput[]
}

/** 检查动作提交行（`POST /{id}/review` body） */
export interface StockReturnReviewInput {
  id: Id
  acceptedQty: string
  rejectedQty: string
  qualityCondition: QualityCondition
  remark?: string
}

export const STOCK_RETURN_STATUS_LABELS: Record<StockReturnStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '待检查/确认',
  CONFIRMED: '已确认入库',
  REJECTED: '已拒收',
  CANCELLED: '已取消',
  REVERSED: '已冲销'
}

export const QUALITY_CONDITION_OPTIONS: Array<{ value: QualityCondition; label: string }> = [
  { value: 'GOOD', label: '完好（回可用）' },
  { value: 'OPENED', label: '已拆封待检（回隔离）' },
  { value: 'OTHER', label: '其他待检（回隔离）' },
  { value: 'DAMAGED', label: '破损（不进库存）' }
]
