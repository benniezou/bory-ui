import { computed, type ComputedRef } from 'vue'

import type {
  VendorAvailableAction,
  VendorAvailableActionCode
} from '@/types/gad/vendor/vendor'

/**
 * 服务商动作可用性（GAD-FE-04.4.7.6，GAD-FE-04.4.7.7 收敛）。
 *
 * 三个条件缺一不可：
 * 1. `availableActions` 里 `code` 命中且 `enabled === true`：后端按业务状态给的可执行性；
 * 2. 当前用户拥有对应权限码；
 * 3. 该记录没有在途请求（loading / submitting）。
 *
 * 与规格稿的差异（真实类型决定）：
 * - 规格写 `availableActions: Ref<VendorActionCode[]>`，真实是
 *   `{ code, enabled, disabledReason }` 对象数组，字符串 includes 恒为假；
 * - 权限码用本仓库已冻结的 `gad:base:provider:*`（规格的 `gad:vendor:*`
 *   在权限字典里不存在），SUSPEND 对应 `:disable`；
 * - 动作码含 EDIT，与三个状态动作共用同一套判定，避免两处各写一份。
 */

export const VENDOR_ACTION_PERMISSION_MAP: Record<
  VendorAvailableActionCode,
  string
> = {
  EDIT: 'gad:base:provider:edit',
  ACTIVATE: 'gad:base:provider:edit',
  SUSPEND: 'gad:base:provider:disable',
  CLOSE: 'gad:base:provider:close'
}

export interface VendorActionAvailability {
  canEdit: ComputedRef<boolean>
  canActivate: ComputedRef<boolean>
  canSuspend: ComputedRef<boolean>
  canClose: ComputedRef<boolean>
  /** 后端是否下发了该动作（只看业务状态，不看权限与在途状态） */
  isOffered: (actionCode: VendorAvailableActionCode) => boolean
  /** 任意动作此刻是否可执行（含在途判断），供页面按行动态取值 */
  canExecute: (actionCode: VendorAvailableActionCode) => ComputedRef<boolean>
}

export function useVendorActions(
  availableActions: () => VendorAvailableAction[] | undefined,
  hasPermission: (permissionCode: string) => boolean,
  isBusy: () => boolean = () => false
): VendorActionAvailability {
  function isOffered(actionCode: VendorAvailableActionCode): boolean {
    return (availableActions() ?? []).some((item) => item.code === actionCode)
  }

  function canExecute(
    actionCode: VendorAvailableActionCode
  ): ComputedRef<boolean> {
    return computed(() => {
      if (isBusy()) return false
      const offered = (availableActions() ?? []).some(
        (item) => item.code === actionCode && item.enabled === true
      )
      if (!offered) return false
      const permission = VENDOR_ACTION_PERMISSION_MAP[actionCode]
      return permission !== undefined && hasPermission(permission)
    })
  }

  return {
    canEdit: canExecute('EDIT'),
    canActivate: canExecute('ACTIVATE'),
    canSuspend: canExecute('SUSPEND'),
    canClose: canExecute('CLOSE'),
    isOffered,
    canExecute
  }
}
