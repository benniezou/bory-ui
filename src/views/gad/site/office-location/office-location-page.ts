import type {
  OfficeLocationAction,
  OfficeLocationActionCode,
  OfficeLocationStatus
} from '@/types/gad/site/office-location'
import {
  canExecuteOfficeLocationAction
} from '@/utils/gad/site/office-location-action'

/**
 * 办公场所页面动作判定（GAD-FE-04.4.6.6 可单测部分）。
 *
 * 权限码固定为后端冻结口径，不把动作名当权限名：
 * SUSPEND → gad:base:place:disable，ACTIVATE 复用 edit。
 */
export const OFFICE_LOCATION_ACTION_PERMISSIONS: Record<string, string> = {
  EDIT: 'gad:base:place:edit',
  ACTIVATE: 'gad:base:place:edit',
  SUSPEND: 'gad:base:place:disable',
  CLOSE: 'gad:base:place:close'
}

export interface OfficeLocationActionDecision {
  action: OfficeLocationActionCode
  permission: string
  hasPermission: boolean
  availableActions: OfficeLocationAction[]
  loading: boolean
  status: OfficeLocationStatus
}

/**
 * 三重判断：权限、后端动作、在途请求。
 * CLOSED 是终态，任何动作按钮都不再放行；后端仍会再拒绝一次。
 *
 * 判定实现统一收敛到 `@/utils/gad/site/office-location-action`，
 * 页面层只负责把权限码解析成 hasPermission，避免两处各写一套规则。
 */
export function canRunOfficeLocationAction(decision: OfficeLocationActionDecision): boolean {
  if (decision.permission.trim() === '') return false
  return canExecuteOfficeLocationAction({
    hasPermission: decision.hasPermission,
    actionCode: decision.action,
    availableActions: decision.availableActions,
    loading: decision.loading,
    status: decision.status
  })
}

export class OfficeLocationVersionMissingError extends Error {
  constructor(message = '详情缺少版本号，无法安全提交') {
    super(message)
    this.name = 'OfficeLocationVersionMissingError'
  }
}

export interface OfficeLocationCompanyScopedIds {
  locationId: string
  responsibleEmployeeId: string
}

/**
 * 公司切换时必须清掉的旧公司关联 ID。
 * 目的、名称、说明等非 ID 字段可以保留，由用户决定是否继续编辑。
 */
export function clearOfficeLocationCompanyScopedIds(
  model: OfficeLocationCompanyScopedIds
): void {
  model.locationId = ''
  model.responsibleEmployeeId = ''
}

/**
 * 列表接口不返回 version；动用动作前必须从详情接口拿到 number。
 * 缺失时直接失败，不用 0 或当前时间兜底，避免把并发保护变成摆设。
 */
export function requireOfficeLocationVersion(version?: number): number {
  if (typeof version !== 'number' || !Number.isFinite(version) || version < 0) {
    throw new OfficeLocationVersionMissingError()
  }
  return version
}
