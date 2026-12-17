import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  AuditQuery,
  OperationAuditVO
} from '@/types/gad/base/operation-audit'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-01 公共操作审计 API（`GadOperationAuditController`，基路径 `/gad/base/operation-audit`）。
 *
 * - 只读接口，按 companyId 隔离；列表支持业务域/对象/动作/操作人/时间区间筛选；
 * - 后端 operatedAt 为 LocalDateTime 查询参数，未声明 @DateTimeFormat 时按 ISO 格式绑定，
 *   这里统一把日期选择器的 `yyyy-MM-dd HH:mm:ss` 转为 `yyyy-MM-ddTHH:mm:ss` 再发送。
 */

const BASE_URL = '/gad/base/operation-audit'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，操作审计必须按公司隔离查询')
  }
  return value
}

/** 查询参数 LocalDateTime：把 `YYYY-MM-DD HH:mm:ss` 规范为 ISO `YYYY-MM-DDTHH:mm:ss`。 */
export function toQueryDateTime(value?: string | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  return trimmed.replace(' ', 'T')
}

export async function listOperationAudits(
  query: AuditQuery
): Promise<PageResult<OperationAuditVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessDomain: query.businessDomain?.trim() || undefined,
      businessType: query.businessType?.trim() || undefined,
      businessId: query.businessId?.trim() || undefined,
      actionCode: query.actionCode?.trim() || undefined,
      operatorId: query.operatorId?.trim() || undefined,
      operatorName: query.operatorName?.trim() || undefined,
      startTime: toQueryDateTime(query.startTime),
      endTime: toQueryDateTime(query.endTime)
    }
  })
  return normalizePage<OperationAuditVO>(unwrapResponse<unknown>(response))
}

export async function getOperationAudit(id: Id, companyId: Id): Promise<OperationAuditVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<OperationAuditVO>(response)
}
