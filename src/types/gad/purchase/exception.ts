/**
 * GAD-02.1.10 异常工单类型（对齐后端 `vo/ExceptionVO`、`vo/ExceptionActionVO`、
 * `dto/ExceptionQuery`、`dto/ExceptionUpsertRequest`、`dto/ExceptionActionRequest`）。
 *
 * 口径：
 * - ID 一律按字符串传输与展示（后端 Long 序列化为 string），禁止 `Number()` 参与运算；
 * - `availableActions` 是服务端裁决（状态 × 权限码 × 自审禁止），前端只按它显示按钮，
 *   不复制状态机做客户端推断；
 * - 后端动作码是 `LedgerRules.ACTION_*`（大写），端点段是小写/连字符（§动作映射见
 *   EXCEPTION_ACTION_ENDPOINTS）；`UPDATE` 不是状态动作端点，映射到 `PUT /{id}` 更正；
 * - REOPENED 不是常驻状态：重开直接回 PROCESSING（裁决 4），`reopenCount` 累加。
 */

export type Id = string

/** `gad_exception.status` 状态机（服务端强校验） */
export type ExceptionStatus =
  | 'OPEN'
  | 'ASSIGNED'
  | 'PROCESSING'
  | 'RESOLVED'
  | 'PENDING_REVIEW'
  | 'RETURNED'
  | 'CLOSED'
  | 'CANCELLED'

/** `gad_exception.severity` */
export type ExceptionSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

/** `gad_exception.resolution_type`（resolve 动作必填） */
export type ExceptionResolutionType =
  | 'CORRECTED'
  | 'REVERSED'
  | 'WAIVED'
  | 'CLOSED_WITH_NOTE'
  | 'OTHER'

/**
 * 服务端 `availableActions` 下发的动作码（大写）。
 * `REVIEW_APPROVE` → `POST /review`，`REVIEW_REJECT` → `POST /reject-review`；
 * `UPDATE` → 更正对话框（`PUT /{id}`，权限沿用 add，后端没有独立 edit 码）。
 */
export type ExceptionActionCode =
  | 'UPDATE'
  | 'ASSIGN'
  | 'PROCESS'
  | 'RESOLVE'
  | 'SUBMIT_REVIEW'
  | 'REVIEW_APPROVE'
  | 'REVIEW_REJECT'
  | 'CLOSE'
  | 'REOPEN'
  | 'CANCEL'
  | 'ESCALATE'

/** 状态动作端点段（不含 UPDATE） */
export type ExceptionActionEndpoint =
  | 'assign'
  | 'process'
  | 'resolve'
  | 'submit-review'
  | 'review'
  | 'reject-review'
  | 'close'
  | 'reopen'
  | 'cancel'
  | 'escalate'

export const EXCEPTION_ACTION_ENDPOINTS: Record<ExceptionActionCode, ExceptionActionEndpoint | ''> = {
  UPDATE: '',
  ASSIGN: 'assign',
  PROCESS: 'process',
  RESOLVE: 'resolve',
  SUBMIT_REVIEW: 'submit-review',
  REVIEW_APPROVE: 'review',
  REVIEW_REJECT: 'reject-review',
  CLOSE: 'close',
  REOPEN: 'reopen',
  CANCEL: 'cancel',
  ESCALATE: 'escalate'
}

/** 与后端 `ExceptionActionVO` 一一对应（处理留痕时间线） */
export interface ExceptionActionVO {
  id: Id
  exceptionId: Id
  /** 动作码：CREATE/ASSIGN/PROCESS/RESOLVE/SUBMIT_REVIEW/REVIEW_APPROVE/REVIEW_REJECT/CLOSE/REOPEN/CANCEL/ESCALATE/UPDATE 等 */
  actionCode?: string
  fromStatus?: string
  toStatus?: string
  actionNote?: string
  attachmentRefs?: string[]
  operatorId?: Id
  operatorName?: string
  createdAt?: string
}

/** 与后端 `ExceptionVO` 一一对应（业务字段全部字符串，overdueDays 等计数为 number） */
export interface ExceptionVO {
  id: Id
  companyId: Id
  exceptionNo: string
  domainCode?: string
  exceptionType?: string
  exceptionTypeName?: string
  severity?: ExceptionSeverity
  status: ExceptionStatus
  dueDate?: string
  overdueDays?: number
  escalationLevel?: number
  escalatedAt?: string
  sourceType?: string
  sourceId?: Id
  sourceLineId?: Id
  sourceNo?: string
  exceptionTitle?: string
  exceptionDetail?: string
  evidenceSnapshot?: string
  assignedTo?: Id
  assignedToName?: string
  orgId?: Id
  assignedAt?: string
  resolution?: string
  resolutionType?: ExceptionResolutionType
  attachmentRefs?: string[]
  reopenCount?: number
  resolvedBy?: Id
  resolvedByName?: string
  resolvedAt?: string
  verifiedBy?: Id
  verifiedByName?: string
  verifiedAt?: string
  closedBy?: Id
  closedByName?: string
  closedAt?: string
  createdBy?: Id
  createdByName?: string
  createdAt?: string
  version?: number
  availableActions?: ExceptionActionCode[]
  actions?: ExceptionActionVO[]
}

export interface ExceptionQuery {
  companyId: Id
  keyword?: string
  domainCode?: string
  exceptionType?: string
  severity?: ExceptionSeverity | ''
  status?: ExceptionStatus | ''
  assignedTo?: Id
  sourceType?: string
  sourceId?: Id
  /** 1 = 仅逾期（未完成且 dueDate 已过） */
  overdueOnly?: 0 | 1
  /** 1 = 仅重开过（reopenCount > 0） */
  reopenedOnly?: 0 | 1
  pageNum: number
  pageSize: number
}

export interface ExceptionPage {
  rows: ExceptionVO[]
  total: number
}

/** `ExceptionUpsertRequest`（新建 + 更正共用；更正是非空即覆盖的语义） */
export interface ExceptionUpsertForm {
  companyId: Id
  id?: Id
  domainCode?: string
  exceptionType: string
  severity: ExceptionSeverity
  /** yyyy-MM-dd */
  dueDate?: string
  /** 新建必填（服务端校验白名单与来源存在性）；更正不重建来源锚点，可选 */
  sourceType?: string
  sourceId?: Id
  sourceLineId?: Id
  exceptionTitle: string
  exceptionDetail?: string
  evidenceSnapshot?: string
  assignedTo?: Id
  orgId?: Id
  attachmentRefs?: string[]
  remark?: string
  version?: number
}

/** `ExceptionActionRequest`（动作端点 body；UPDATE 更正不走这里） */
export interface ExceptionActionForm {
  companyId: Id
  id?: Id
  version: number
  note?: string
  assignedTo?: Id
  orgId?: Id
  resolution?: string
  resolutionType?: ExceptionResolutionType
  /** yyyy-MM-dd，resolve 动作可顺带修订期限 */
  dueDate?: string
  attachmentRefs?: string[]
}

// ---------------------------------------------------------------- 展示口径

export const EXCEPTION_STATUS_OPTIONS: Array<{ value: ExceptionStatus; label: string }> = [
  { value: 'OPEN', label: '待分派' },
  { value: 'ASSIGNED', label: '已分派' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'RESOLVED', label: '已提交结论' },
  { value: 'PENDING_REVIEW', label: '待复核' },
  { value: 'RETURNED', label: '复核退回' },
  { value: 'CLOSED', label: '已关闭' },
  { value: 'CANCELLED', label: '已取消' }
]

export const EXCEPTION_STATUS_LABELS: Record<ExceptionStatus, string> = Object.fromEntries(
  EXCEPTION_STATUS_OPTIONS.map((item) => [item.value, item.label])
) as Record<ExceptionStatus, string>

export const EXCEPTION_SEVERITY_OPTIONS: Array<{ value: ExceptionSeverity; label: string }> = [
  { value: 'LOW', label: '低' },
  { value: 'MEDIUM', label: '中' },
  { value: 'HIGH', label: '高' },
  { value: 'CRITICAL', label: '紧急' }
]

export const EXCEPTION_SEVERITY_LABELS: Record<ExceptionSeverity, string> = {
  LOW: '低',
  MEDIUM: '中',
  HIGH: '高',
  CRITICAL: '紧急'
}

/**
 * 异常类型兜底常量（GAD-02.1.10 §6 表）。字典 `gad_exception_type` 可取到则优先用字典，
 * 取不到（后端字典白名单暂未开放 / 无权限）时回退这里并在页面注明。
 */
export const EXCEPTION_TYPE_FALLBACK_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'EX-01', label: 'EX-01 请购异常' },
  { value: 'EX-02', label: 'EX-02 任务异常' },
  { value: 'EX-03', label: 'EX-03 采购执行异常' },
  { value: 'EX-04', label: 'EX-04 到货验收异常' },
  { value: 'EX-05', label: 'EX-05 退换货异常' },
  { value: 'EX-06', label: 'EX-06 库存交付异常' },
  { value: 'EX-07', label: 'EX-07 账务月结异常' },
  { value: 'EX-08', label: 'EX-08 数据与权限异常' }
]

/** 后端 `ExceptionServiceImpl.SOURCE_TYPES` 白名单（建单必填来源） */
export const EXCEPTION_SOURCE_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'PURCHASE_REQUEST', label: '请购单' },
  { value: 'PURCHASE_TASK', label: '采购任务' },
  { value: 'PURCHASE_EXECUTION', label: '采购执行' },
  { value: 'ARRIVAL', label: '到货登记' },
  { value: 'ACCEPTANCE', label: '验收单' },
  { value: 'STOCK_INBOUND', label: '入库单' },
  { value: 'RECONCILIATION_DIFF', label: '对账差异' }
]

export const EXCEPTION_RESOLUTION_TYPE_OPTIONS: Array<{
  value: ExceptionResolutionType
  label: string
}> = [
  { value: 'CORRECTED', label: '已更正' },
  { value: 'REVERSED', label: '已冲销' },
  { value: 'WAIVED', label: '让步豁免' },
  { value: 'CLOSED_WITH_NOTE', label: '附注关闭' },
  { value: 'OTHER', label: '其他' }
]
