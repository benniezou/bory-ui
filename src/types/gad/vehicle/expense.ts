import type { TagType } from '@/utils/gad/common/display'

/** GAD-08 车辆费用登记及 GAD-10 归集交接类型定义（对应 /gad/vehicle/expense）。 */

export type Id = string | number

export type ExpenseType =
  | 'FUEL'
  | 'CHARGING'
  | 'REPAIR'
  | 'INSURANCE'
  | 'INSPECTION'
  | 'TOLL'
  | 'PARKING'
  | 'RENTAL'
  | 'VIOLATION'
  | 'OTHER'

export type ExpenseSourceType = 'ENERGY' | 'MAINTENANCE' | 'INSURANCE' | 'INSPECTION' | 'MANUAL' | 'OTHER'

export type ExpenseStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'

export type ExpenseCollectStatus = 'PENDING' | 'SYNCED' | 'FAILED' | 'REVERSED'

export type ExpenseSyncStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED'

export type ExpenseSyncResultStatus = 'SUCCESS' | 'FAILED'

export interface ExpenseOption<T extends string> {
  value: T
  label: string
}

export const EXPENSE_TYPE_OPTIONS: ReadonlyArray<ExpenseOption<ExpenseType>> = [
  { value: 'FUEL', label: '燃油费' },
  { value: 'CHARGING', label: '充电费' },
  { value: 'REPAIR', label: '维修费' },
  { value: 'INSURANCE', label: '保险费' },
  { value: 'INSPECTION', label: '年检费' },
  { value: 'TOLL', label: '过路过桥费' },
  { value: 'PARKING', label: '停车费' },
  { value: 'RENTAL', label: '租赁费' },
  { value: 'VIOLATION', label: '违章罚款' },
  { value: 'OTHER', label: '其他' }
]

export const EXPENSE_TYPE_LABELS: Readonly<Record<ExpenseType, string>> = {
  FUEL: '燃油费',
  CHARGING: '充电费',
  REPAIR: '维修费',
  INSURANCE: '保险费',
  INSPECTION: '年检费',
  TOLL: '过路过桥费',
  PARKING: '停车费',
  RENTAL: '租赁费',
  VIOLATION: '违章罚款',
  OTHER: '其他'
}

export const EXPENSE_SOURCE_TYPE_OPTIONS: ReadonlyArray<ExpenseOption<ExpenseSourceType>> = [
  { value: 'ENERGY', label: '能源' },
  { value: 'MAINTENANCE', label: '维保' },
  { value: 'INSURANCE', label: '保险' },
  { value: 'INSPECTION', label: '年检' },
  { value: 'MANUAL', label: '手工' },
  { value: 'OTHER', label: '其他' }
]

export const EXPENSE_SOURCE_TYPE_LABELS: Readonly<Record<ExpenseSourceType, string>> = {
  ENERGY: '能源',
  MAINTENANCE: '维保',
  INSURANCE: '保险',
  INSPECTION: '年检',
  MANUAL: '手工',
  OTHER: '其他'
}

export const EXPENSE_STATUS_OPTIONS: ReadonlyArray<ExpenseOption<ExpenseStatus>> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'CANCELLED', label: '已取消' }
]

export const EXPENSE_STATUS_LABELS: Readonly<Record<ExpenseStatus, string>> = {
  DRAFT: '草稿',
  CONFIRMED: '已确认',
  CANCELLED: '已取消'
}

export const EXPENSE_COLLECT_STATUS_OPTIONS: ReadonlyArray<ExpenseOption<ExpenseCollectStatus>> = [
  { value: 'PENDING', label: '待归集' },
  { value: 'SYNCED', label: '已归集' },
  { value: 'FAILED', label: '归集失败' },
  { value: 'REVERSED', label: '已冲回' }
]

export const EXPENSE_COLLECT_STATUS_LABELS: Readonly<Record<ExpenseCollectStatus, string>> = {
  PENDING: '待归集',
  SYNCED: '已归集',
  FAILED: '归集失败',
  REVERSED: '已冲回'
}

export const EXPENSE_SYNC_STATUS_OPTIONS: ReadonlyArray<ExpenseOption<ExpenseSyncStatus>> = [
  { value: 'PENDING', label: '待处理' },
  { value: 'SUCCESS', label: '成功' },
  { value: 'FAILED', label: '失败' },
  { value: 'REVERSED', label: '已冲回' }
]

export const EXPENSE_SYNC_STATUS_LABELS: Readonly<Record<ExpenseSyncStatus, string>> = {
  PENDING: '待处理',
  SUCCESS: '成功',
  FAILED: '失败',
  REVERSED: '已冲回'
}

export const EXPENSE_SYNC_RESULT_OPTIONS: ReadonlyArray<ExpenseOption<ExpenseSyncResultStatus>> = [
  { value: 'SUCCESS', label: '成功' },
  { value: 'FAILED', label: '失败' }
]

export function expenseTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return EXPENSE_TYPE_LABELS[value as ExpenseType] ?? value
}

export function expenseSourceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return EXPENSE_SOURCE_TYPE_LABELS[value as ExpenseSourceType] ?? value
}

export function expenseStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return EXPENSE_STATUS_LABELS[value as ExpenseStatus] ?? value
}

export function expenseStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'DRAFT':
      return 'warning'
    case 'CONFIRMED':
      return 'success'
    case 'CANCELLED':
      return 'danger'
    default:
      return 'info'
  }
}

export function expenseCollectStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return EXPENSE_COLLECT_STATUS_LABELS[value as ExpenseCollectStatus] ?? value
}

export function expenseCollectStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'PENDING':
      return 'warning'
    case 'SYNCED':
      return 'success'
    case 'FAILED':
      return 'danger'
    case 'REVERSED':
      return 'info'
    default:
      return 'info'
  }
}

export function expenseSyncStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return EXPENSE_SYNC_STATUS_LABELS[value as ExpenseSyncStatus] ?? value
}

export function expenseSyncStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'PENDING':
      return 'warning'
    case 'SUCCESS':
      return 'success'
    case 'FAILED':
      return 'danger'
    case 'REVERSED':
      return 'info'
    default:
      return 'info'
  }
}

export function isExpenseCancellable(row: VehicleExpenseVO): boolean {
  if (row.status === 'DRAFT') return true
  return row.status === 'CONFIRMED'
    && (row.gad10CollectStatus === 'PENDING' || row.gad10CollectStatus === 'FAILED')
}

export function isSyncResultMarkable(log: VehicleExpenseSyncLogVO): boolean {
  return log.syncStatus === 'PENDING' || log.syncStatus === 'FAILED'
}

export interface VehicleExpenseQuery {
  companyId: Id
  siteId?: string
  vehicleId?: string
  expenseType?: ExpenseType
  status?: ExpenseStatus
  gad10CollectStatus?: ExpenseCollectStatus
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface VehicleExpenseVO {
  id: string
  companyId: string
  siteId: string
  expenseNo: string | null
  vehicleId: string
  tripId: string | null
  expenseType: string | null
  expenseDate: string | null
  expenseDescription: string | null
  supplierId: string | null
  sourceType: string | null
  sourceId: string | null
  amount: string | null
  taxAmount: string | null
  currencyCode: string | null
  costDepartmentId: string | null
  status: string | null
  gad10CollectStatus: string | null
  gad10ExpenseId: string | null
  confirmedBy: string | null
  confirmedAt: string | null
  remark: string | null
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface VehicleExpenseUpsertPayload {
  companyId: Id
  siteId: string
  vehicleId: string
  tripId?: string | null
  expenseType: ExpenseType
  expenseDate: string
  expenseDescription: string
  supplierId?: string | null
  sourceType?: ExpenseSourceType | null
  sourceId?: string | null
  amount: number
  taxAmount?: number | null
  currencyCode: string
  costDepartmentId?: string | null
  remark?: string | null
}

export interface VehicleExpenseCancelPayload {
  companyId: Id
  reason?: string | null
}

export interface VehicleExpenseSyncLogQuery {
  companyId: Id
  sourceId?: string
  syncStatus?: ExpenseSyncStatus
  pageNum: number
  pageSize: number
}

export interface VehicleExpenseSyncLogVO {
  id: string
  companyId: string
  sourceType: string | null
  sourceId: string | null
  syncKey: string | null
  targetModule: string | null
  targetRecordId: string | null
  payloadSnapshot: string | null
  syncStatus: string | null
  attemptCount: number | null
  lastAttemptAt: string | null
  resultMessage: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface VehicleExpenseSyncResultPayload {
  companyId: Id
  targetRecordId?: string | null
  syncStatus: ExpenseSyncResultStatus
  resultMessage?: string | null
}
