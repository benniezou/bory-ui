import type {
  OfficeLocationAction,
  OfficeLocationStatus
} from '@/types/gad/office-location'

/**
 * 办公场所单动作放行判定（GAD-FE-04.4.6.6）。
 *
 * 这里只做「点下去会不会发请求」的本地判定，权限最终仍由后端
 * `@PreAuthorize` 与状态机裁决。四条必须同时满足：
 *
 * 1. 当前用户拥有该动作对应的权限码（由调用方用 checkPermi 解析后传入）；
 * 2. 当前没有同动作请求在途，避免重复提交；
 * 3. 后端 `availableActions` 明确下发该动作，且 `enabled === true`；
 * 4. 档案未处于 CLOSED 终态（关闭后不可恢复，按钮一律不放行）。
 */
export interface GadOfficeLocationActionInput {
  hasPermission: boolean
  actionCode: string
  availableActions: OfficeLocationAction[]
  loading: boolean
  /** 可选：传入后 CLOSED 终态一律不放行 */
  status?: OfficeLocationStatus
}

export function canExecuteGadOfficeLocationAction(
  input: GadOfficeLocationActionInput
): boolean {
  if (!input.hasPermission || input.loading) return false
  if (input.status === 'CLOSED') return false
  if (input.actionCode.trim() === '') return false

  return input.availableActions.some(
    (item) => item.code === input.actionCode && item.enabled === true
  )
}
