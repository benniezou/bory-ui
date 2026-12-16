/**
 * GAD 公共接口形状（GAD-FE-04.4.1）。
 *
 * 只描述前后端已经约定的结构，不把候选接口写成已实现接口。
 * 分页与业务阻止的字段名以 BORY `TableDataInfo` / `AjaxResult` 为准，
 * 前端不额外发明 `data.rows` 这类第二层信封。
 */

export interface PageRequest {
  pageNum: number
  pageSize: number
  orderByColumn?: string
  isAsc?: 'asc' | 'desc'
}

export interface PageResult<T> {
  rows: T[]
  total: number
}

export interface BusinessBlocker {
  code: string
  message: string
  /** 后端 `OfficeSiteBlockerVO.description` 的兼容字段 */
  description?: string
  count?: number
  /** 后端 `OfficeSiteBlockerVO` 的业务定位字段，前端可据此跳转处理 */
  businessType?: string
  businessNo?: string
  businessId?: string
  relatedIds?: string[]
  relatedNames?: string[]
}

export interface BusinessResult<T> {
  success: boolean
  data?: T
  message?: string
  code?: string
  traceId?: string
  blockers?: BusinessBlocker[]
}

export interface AvailableAction {
  code: string
  label?: string
  enabled: boolean
  disabledReason?: string
}

/** 后端 `availableActions` 当前是纯字符串数组；统一成可判断的对象。 */
export type AvailableActionLike = string | AvailableAction
