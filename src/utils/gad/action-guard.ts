import type { GadAvailableActionLike } from '@/types/gad/common/api'

/**
 * 业务动作三重判断（GAD-FE-04.4.2）。
 *
 * 1. 当前用户拥有该动作对应的权限；
 * 2. 后端 `availableActions` 明确包含该动作且 enabled；
 * 3. 当前没有同动作请求在途。
 *
 * 任何一条不满足都不能发请求。权限最终仍由后端 `@PreAuthorize` 与状态机裁决。
 */

export interface GadActionContext {
  action: string
  /** 真实权限码，例如 gad:base:place:close；不等于 action 本身 */
  permission: string
  permissions: string[]
  availableActions: GadAvailableActionLike[]
  loading: boolean
}

function isActionEnabled(
  action: string,
  availableActions: GadAvailableActionLike[]
): boolean {
  return availableActions.some((item) => {
    if (typeof item === 'string') {
      return item === action
    }
    return item.code === action && item.enabled === true
  })
}

export function canExecuteGadAction(context: GadActionContext): boolean {
  if (context.loading) {
    return false
  }
  if (context.permission.trim() === '' || !context.permissions.includes(context.permission)) {
    return false
  }
  return isActionEnabled(context.action, context.availableActions)
}
