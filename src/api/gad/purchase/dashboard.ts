import request from '@/utils/request'

import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  SupplyDashboardAmount,
  SupplyDashboardTodo
} from '@/types/gad/purchase/dashboard'

/**
 * GAD-02 行政零星采购·采购看板 API（后端 `SupplyDashboardController`，基路径 `/gad/supply/dashboard`）。
 *
 * 契约要点：
 * - 页面权限 `gad:supply:dashboard:view` 由路由（sys_menu 4700）把关；
 *   单据级数据查询权限是后端注解裁决，前端不做角色推断——
 *   无权表现为计数 `null` + `deniedCodes` 命中，页面渲染「无权查看」而不是 0；
 * - `companyId` 一律必传（服务端 `CompanyScopeResolver` 只收窄不放宽）；
 * - `amounts` 的 `periodKey` 可选（yyyyMM），缺省为全部期间；
 *   返回按币种分组的数组，跨币种金额永不相加，前端也不做 Number() 相加。
 */

const BASE_URL = '/gad/supply/dashboard'

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，采购看板必须按公司隔离查询')
  }
  return value
}

/** 待办汇总卡（14 项计数 + 数据时点 + 无权编码） */
export async function getSupplyDashboardTodos(companyId: Id): Promise<SupplyDashboardTodo> {
  const response = await request({
    url: `${BASE_URL}/todos`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SupplyDashboardTodo>(response)
}

/** 四类金额（按币种分组，字符串小数；null = 无数据） */
export async function listSupplyDashboardAmounts(params: {
  companyId: Id
  periodKey?: string
}): Promise<SupplyDashboardAmount[]> {
  const response = await request({
    url: `${BASE_URL}/amounts`,
    method: 'get',
    params: {
      companyId: requireCompany(params.companyId),
      periodKey: params.periodKey?.trim() === '' ? undefined : params.periodKey?.trim()
    }
  })
  return normalizeRows<SupplyDashboardAmount>(unwrapResponse<unknown>(response))
}
