import { ref } from 'vue'

import { canExecuteGadAction } from '@/utils/gad/action-guard'
import type {
  GadAvailableAction,
  GadAvailableActionLike
} from '@/types/gad/common/api'

/**
 * 业务动作执行器（GAD-FE-04.4.2）。
 *
 * 与文档草案的差异：权限来源不复制一份 permissions 数组，而是注入现有的权限判断函数
 * （BORY 用 `checkPermi`），避免新建平行权限体系。动作码到权限码的映射必须显式传入，
 * 因为 `SUSPEND` 不等于 `gad:base:place:disable`。
 */
export interface GadBusinessActionsOptions {
  hasPermission: (permission: string) => boolean
  permissionByAction: Record<string, string>
}

function normalizeAction(item: GadAvailableActionLike): GadAvailableAction {
  if (typeof item === 'string') {
    return { code: item, enabled: true }
  }
  return {
    code: item.code,
    label: item.label,
    enabled: item.enabled,
    disabledReason: item.disabledReason
  }
}

export function useBusinessActions(options: GadBusinessActionsOptions) {
  const availableActions = ref<GadAvailableAction[]>([])
  const loadingActions = ref<string[]>([])

  function setAvailableActions(actions: GadAvailableActionLike[]): void {
    availableActions.value = actions.map(normalizeAction)
  }

  function hasPermission(permission: string): boolean {
    return options.hasPermission(permission)
  }

  function canExecute(action: string): boolean {
    const permission = options.permissionByAction[action]
    if (permission === undefined) {
      return false
    }
    return canExecuteGadAction({
      action,
      permission,
      permissions: hasPermission(permission) ? [permission] : [],
      availableActions: availableActions.value,
      loading: loadingActions.value.includes(action)
    })
  }

  function isLoading(action: string): boolean {
    return loadingActions.value.includes(action)
  }

  function startAction(action: string): boolean {
    if (!canExecute(action)) {
      return false
    }
    loadingActions.value = [...loadingActions.value, action]
    return true
  }

  function finishAction(action: string): void {
    loadingActions.value = loadingActions.value.filter((item: string) => item !== action)
  }

  return {
    availableActions,
    loadingActions,
    hasPermission,
    canExecute,
    isLoading,
    setAvailableActions,
    startAction,
    finishAction
  }
}
