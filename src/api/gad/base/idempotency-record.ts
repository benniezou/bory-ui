import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  IdempotencyAcquirePayload,
  IdempotencyAcquireVO,
  IdempotencyCompletePayload,
  IdempotencyFailPayload,
  IdempotencyRecordQuery,
  IdempotencyRecordVO
} from '@/types/gad/base/idempotency-record'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-01 公共幂等记录 API（`GadIdempotencyRecordController`，基路径 `/gad/base/idempotency-record`）。
 *
 * - 列表/详情/占用/完成/失败全部按 companyId 隔离且公司必填；
 * - 占用/完成/失败以 (companyId, idempotencyKey) 定位记录，requestDigest 需为 64 位十六进制；
 * - 后端控制器未声明 Idempotency-Key，写请求仅依赖统一防重复提交保护；
 * - 不提供物理删除与业务字段修改端点。
 */

const BASE_URL = '/gad/base/idempotency-record'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，幂等记录必须按公司隔离操作')
  }
  return value
}

/** 查询参数 LocalDateTime：把 `YYYY-MM-DD HH:mm:ss` 规范为 ISO `YYYY-MM-DDTHH:mm:ss`。 */
function toQueryDateTime(value?: string | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  return trimmed.replace(' ', 'T')
}

// ---------------------------------------------------------------- 查询

export async function listIdempotencyRecords(
  query: IdempotencyRecordQuery
): Promise<PageResult<IdempotencyRecordVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      idempotencyKey: query.idempotencyKey?.trim() || undefined,
      businessDomain: query.businessDomain?.trim() || undefined,
      businessType: query.businessType?.trim() || undefined,
      businessId: query.businessId?.trim() || undefined,
      actionCode: query.actionCode?.trim() || undefined,
      processStatus: query.processStatus?.trim() || undefined,
      startTime: toQueryDateTime(query.startTime),
      endTime: toQueryDateTime(query.endTime)
    }
  })
  return normalizePage<IdempotencyRecordVO>(unwrapResponse<unknown>(response))
}

export async function getIdempotencyRecord(
  id: Id,
  companyId: Id
): Promise<IdempotencyRecordVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<IdempotencyRecordVO>(response)
}

// ---------------------------------------------------------------- 状态推进

export async function acquireIdempotency(
  data: IdempotencyAcquirePayload
): Promise<IdempotencyAcquireVO> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/acquire`,
    method: 'post',
    data: {
      companyId,
      idempotencyKey: data.idempotencyKey.trim(),
      businessDomain: data.businessDomain.trim(),
      businessType: data.businessType.trim(),
      actionCode: data.actionCode.trim(),
      requestDigest: data.requestDigest.trim().toLowerCase(),
      expiresAt: data.expiresAt?.trim() || null
    }
  })
  return unwrapResponse<IdempotencyAcquireVO>(response)
}

export async function completeIdempotency(
  data: IdempotencyCompletePayload
): Promise<IdempotencyRecordVO> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/complete`,
    method: 'post',
    data: {
      companyId,
      idempotencyKey: data.idempotencyKey.trim(),
      requestDigest: data.requestDigest.trim().toLowerCase(),
      businessId: data.businessId?.trim() || null,
      responseSnapshot: data.responseSnapshot?.trim() || null,
      expiresAt: data.expiresAt?.trim() || null
    }
  })
  return unwrapResponse<IdempotencyRecordVO>(response)
}

export async function failIdempotency(
  data: IdempotencyFailPayload
): Promise<IdempotencyRecordVO> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/fail`,
    method: 'post',
    data: {
      companyId,
      idempotencyKey: data.idempotencyKey.trim(),
      requestDigest: data.requestDigest.trim().toLowerCase(),
      errorCode: data.errorCode?.trim() || null,
      errorMessage: data.errorMessage.trim()
    }
  })
  return unwrapResponse<IdempotencyRecordVO>(response)
}
