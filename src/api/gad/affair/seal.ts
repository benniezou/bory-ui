import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  SealQuery,
  SealStatusPayload,
  SealUpsertPayload,
  SealVO
} from '@/types/gad/affair/seal'

/**
 * GAD-09 行政事务 - 印章档案 API（`/gad/affair/seal`）。
 *
 * - 列表 / 详情按公司隔离；新增默认 DRAFT，修改仅限 DRAFT/ACTIVE/SUSPENDED；
 * - 状态变更 `POST /{id}/status?companyId=`，请求体 `{ targetStatus }`，仅允许合法迁移；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/affair/seal'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，印章档案必须按公司隔离')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-af-seal-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function upsertBody(data: SealUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    sealCode: data.sealCode.trim(),
    sealName: data.sealName.trim(),
    sealType: data.sealType.trim(),
    sealNumber: trimToNull(data.sealNumber),
    applicableScope: trimToNull(data.applicableScope),
    custodianEmployeeId: data.custodianEmployeeId.trim(),
    custodianName: data.custodianName.trim(),
    storageLocationId: trimToNull(data.storageLocationId),
    imageFileRelationId: trimToNull(data.imageFileRelationId),
    remark: trimToNull(data.remark)
  }
}

export async function listSeals(query: SealQuery): Promise<PageResult<SealVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      sealType: query.sealType?.trim() || undefined,
      sealStatus: query.sealStatus?.trim() || undefined,
      custodianEmployeeId: query.custodianEmployeeId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<SealVO>(unwrapResponse<unknown>(response))
}

export async function getSeal(id: Id, companyId: Id): Promise<SealVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SealVO>(response)
}

export async function createSeal(data: SealUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateSeal(id: Id, data: SealUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeSealStatus(
  id: Id,
  companyId: Id,
  data: SealStatusPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { targetStatus: data.targetStatus.trim() },
    headers: idempotentHeaders()
  })
}
