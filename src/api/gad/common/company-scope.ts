import request from '@/utils/request'

import { unwrapResponse } from '@/utils/gad/common/response'
import type { Id } from '@/types/gad/common/selector'

/**
 * GAD 行政域公司范围 API（后端 `SupplyCompanyController`，基路径 `/gad/supply/company`）。
 *
 * 库里没有公司主数据表，接口只回登录人可见的公司 ID，不回名称；
 * 这是各页面 `companyId` 的唯一运行时来源，菜单直挂（无路由 props）时也拿得到值。
 */

export interface GadCompanyScope {
  companyIds: Id[]
  defaultCompanyId: Id | null
  allCompanies: boolean
}

export async function getGadCompanyScope(): Promise<GadCompanyScope> {
  const response = await request({
    url: '/gad/supply/company/scope',
    method: 'get'
  })
  const data = unwrapResponse<Partial<GadCompanyScope>>(response)
  return {
    companyIds: Array.isArray(data?.companyIds) ? data.companyIds : [],
    defaultCompanyId: data?.defaultCompanyId ?? null,
    allCompanies: Boolean(data?.allCompanies)
  }
}
