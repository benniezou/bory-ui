import type { GadId, VendorBlocker } from './vendor'

/**
 * 服务商业务动作（GAD-FE-04.4.7.6）。
 *
 * 边界：状态机、业务条件、权限、最终执行全部在后端。
 * 前端只做三件事：展示后端检查结果、收集原因、按后端给出的可执行性发请求。
 *
 * 与规格稿的差异（DDL 事实）：
 * - `gad_service_provider` 没有 `version` 列，所以请求/结果里的 version 一律可选；
 *   `undefined` 表示「后端尚不支持乐观锁」，此时前端不做版本比对（不是默认通过，见 dialog 注释）；
 * - 状态只有 ACTIVE / SUSPENDED / CLOSED，没有 DRAFT；矩阵里的 DRAFT 行保留在
 *   `VENDOR_STATUS_MATRIX` 中并标注待裁决（D-5）。
 */

export type VendorActionCode = 'ACTIVATE' | 'SUSPEND' | 'CLOSE'

/** 后端检查结论 */
export type VendorActionStatus = 'READY' | 'BLOCKED' | 'CONFLICT' | 'EXECUTED'

export interface VendorActionPermission {
  actionCode: VendorActionCode
  permissionCode: string
  available: boolean
}

export interface VendorActionCheckRequest {
  actionCode: VendorActionCode
  /** DDL 无乐观锁列；后端补列前不传 */
  version?: number
  companyId: GadId
}

export interface VendorActionCheckResult {
  vendorId: GadId
  actionCode: VendorActionCode
  status: VendorActionStatus
  executable: boolean
  /** 后端补 version 列后才有值 */
  currentVersion?: number
  blockers: VendorBlocker[]
  /** 风险提示：不阻止执行，但要让用户看见 */
  warnings: VendorBlocker[]
  checkedAt: string
}

export interface VendorActionExecuteRequest {
  actionCode: VendorActionCode
  /** 暂停 / 关闭必填；启用可作为说明 */
  reason: string
  version?: number
  /**
   * 幂等键：一次用户操作生成一次，超时重试必须复用，
   * 不能每次请求都新生成，否则后端幂等失效。
   */
  idempotencyKey: string
  companyId: GadId
}

export interface VendorActionExecuteResult {
  vendorId: GadId
  actionCode: VendorActionCode
  fromStatus: string
  toStatus: string
  /** 后端补 version 列后才有值 */
  version?: number
  operatedAt: string
  operatorName?: string
}

/**
 * 状态矩阵（数据，仅用于展示可用动作的说明与测试；不用于前端放行判断）。
 *
 * 放行仍只看后端 `availableActions` + 权限码。
 */
export interface VendorStatusTransition {
  from: string
  action: VendorActionCode | null
  to: string | null
  note: string
  /** true 表示该行状态在 DDL 中不存在，等业务规则冻结 */
  pendingFreeze?: boolean
}

export const VENDOR_STATUS_MATRIX: VendorStatusTransition[] = [
  { from: 'DRAFT', action: 'ACTIVATE', to: 'ACTIVE', note: '满足启用条件', pendingFreeze: true },
  { from: 'DRAFT', action: 'CLOSE', to: 'CLOSED', note: '满足关闭条件', pendingFreeze: true },
  { from: 'ACTIVE', action: 'SUSPEND', to: 'SUSPENDED', note: '满足暂停条件' },
  { from: 'SUSPENDED', action: 'ACTIVATE', to: 'ACTIVE', note: '满足恢复条件' },
  { from: 'ACTIVE', action: 'CLOSE', to: 'CLOSED', note: '满足关闭条件' },
  { from: 'SUSPENDED', action: 'CLOSE', to: 'CLOSED', note: '满足关闭条件' },
  { from: 'CLOSED', action: null, to: null, note: '关闭后不可恢复' }
]
