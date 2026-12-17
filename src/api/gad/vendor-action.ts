import request from '@/utils/request'

import type { GadId } from '@/types/gad/vendor'
import type {
  VendorActionCheckResult,
  VendorActionExecuteRequest,
  VendorActionExecuteResult
} from '@/types/gad/vendor-action'
import { unwrapGadResponse } from '@/utils/gad/response'

/**
 * 服务商业务动作接口（GAD-FE-04.4.7.6）。
 *
 * 与办公场所 / 服务商档案同口径：基路径 `/gad/base/provider`（规格的
 * `/gad/v1/gad01/vendors` 在后端不存在），companyId 随请求显式传递。
 *
 * `check` 只读；执行接口必须由后端重新跑全部前置检查，
 * 前端拿到的检查结果不能当作执行凭据。
 */
const BASE_URL = '/gad/base/provider'

function requireCompany(companyId?: GadId): GadId {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，服务商业务动作必须按公司隔离执行')
  }
  return value
}

function idPath(id: GadId): string {
  return encodeURIComponent(id)
}

export async function checkVendorAction(
  id: GadId,
  data: { actionCode: string; version?: number; companyId: GadId }
): Promise<VendorActionCheckResult> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions/check`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) }
  })
  const result = unwrapGadResponse<VendorActionCheckResult>(response)
  return {
    ...result,
    blockers: result?.blockers ?? [],
    warnings: result?.warnings ?? []
  }
}

export async function executeVendorAction(
  id: GadId,
  data: VendorActionExecuteRequest
): Promise<VendorActionExecuteResult> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) }
  })
  return unwrapGadResponse<VendorActionExecuteResult>(response)
}

/** 版本冲突判定：后端 409 或业务码 409 都算 */
export function isVendorVersionConflict(httpStatus?: number, code?: number): boolean {
  return httpStatus === 409 || code === 409
}
