/**
 * GAD-07 员工餐厅：费用归集交接类型契约（菜单 gad/canteen/finance/expense-sync）。
 */

export type CanteenExpenseSyncStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED'

export type CanteenExpenseSyncSourceType = 'CANTEEN_EXPENSE' | 'MEAL_SUBSIDY' | 'OTHER'

export interface CanteenSelectOption<T extends string = string> {
  value: T
  label: string
}

export interface CanteenExpenseSyncLogQuery {
  pageNum: number
  pageSize: number
  companyId?: string | number
  sourceType?: string
  sourceId?: string | number
  syncStatus?: string
  keyword?: string
}

export interface CanteenExpenseSyncLogVO {
  id: string
  companyId: string
  sourceType: string
  sourceId: string
  syncKey: string
  targetModule: string
  targetRecordId: string | null
  payloadSnapshot: string | null
  syncStatus: string
  attemptCount: number | null
  lastAttemptAt: string | null
  resultMessage: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface CanteenExpenseSyncCheckVO {
  expenseId: string
  expenseNo: string
  expenseStatus: string
  expenseCollectStatus: string
  gad10ExpenseId: string | null
  syncLogId: string | null
  syncKey: string | null
  syncStatus: string | null
  targetRecordId: string | null
  attemptCount: number | null
  consistent: boolean | null
  differences: string[] | null
  checkedAt: string | null
}

export interface CanteenExpenseSyncCollectPayload {
  companyId: string | number
  expenseId: string
}

export interface CanteenExpenseSyncSuccessPayload {
  companyId: string | number
  targetRecordId: string
  resultMessage?: string | null
}

export interface CanteenExpenseSyncFailPayload {
  companyId: string | number
  resultMessage: string
}

export interface CanteenExpenseSyncReversePayload {
  companyId: string | number
  reason: string
}

export const CANTEEN_EXPENSE_SYNC_STATUS_OPTIONS: CanteenSelectOption<CanteenExpenseSyncStatus>[] = [
  { value: 'PENDING', label: '待处理' },
  { value: 'SUCCESS', label: '成功' },
  { value: 'FAILED', label: '失败' },
  { value: 'REVERSED', label: '已冲销' }
]

export const CANTEEN_EXPENSE_SYNC_SOURCE_OPTIONS: CanteenSelectOption<CanteenExpenseSyncSourceType>[] = [
  { value: 'CANTEEN_EXPENSE', label: '餐厅费用' },
  { value: 'MEAL_SUBSIDY', label: '就餐补贴' },
  { value: 'OTHER', label: '其他' }
]

const SYNC_STATUS_LABEL_MAP: Record<string, string> = {
  PENDING: '待处理',
  SUCCESS: '成功',
  FAILED: '失败',
  REVERSED: '已冲销'
}

const SOURCE_TYPE_LABEL_MAP: Record<string, string> = {
  CANTEEN_EXPENSE: '餐厅费用',
  MEAL_SUBSIDY: '就餐补贴',
  OTHER: '其他'
}

export function expenseSyncStatusLabel(status: string | null | undefined): string {
  if (!status) return '—'
  return SYNC_STATUS_LABEL_MAP[status] ?? status
}

export function expenseSyncStatusTagType(
  status: string | null | undefined
): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'FAILED') return 'danger'
  if (status === 'REVERSED') return 'warning'
  if (status === 'PENDING') return 'info'
  return 'info'
}

export function expenseSyncSourceLabel(sourceType: string | null | undefined): string {
  if (!sourceType) return '—'
  return SOURCE_TYPE_LABEL_MAP[sourceType] ?? sourceType
}
