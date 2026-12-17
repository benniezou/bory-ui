import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleContractQuery,
  VehicleContractTerminatePayload,
  VehicleContractUpsertPayload,
  VehicleContractVO
} from '@/types/gad/vehicle/contract'

/**
 * GAD-08 车辆合同 API（`/gad/vehicle/contract`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST` / 编辑 `PUT /{id}` 提交 `VehicleContractUpsertRequest`；
 * - 生效 `POST /{id}/activate`（仅 DRAFT），终止 `POST /{id}/terminate`（仅 ACTIVE，reason 必填）；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/contract'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，车辆合同必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vct-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function numOrNull(value?: number | null): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null
  return value
}

function buildUpsertBody(payload: VehicleContractUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    siteId: payload.siteId.trim(),
    vehicleId: payload.vehicleId.trim(),
    contractType: payload.contractType,
    contractNo: payload.contractNo.trim(),
    supplierId: idOrNull(payload.supplierId),
    supplierName: trimOrNull(payload.supplierName),
    startDate: payload.startDate.trim(),
    endDate: trimOrNull(payload.endDate),
    settlementMethod: trimOrNull(payload.settlementMethod),
    contractAmount: numOrNull(payload.contractAmount),
    currencyCode: trimOrNull(payload.currencyCode),
    fileRelationId: idOrNull(payload.fileRelationId),
    remark: trimOrNull(payload.remark)
  }
}

export async function listContracts(
  query: VehicleContractQuery
): Promise<PageResult<VehicleContractVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      vehicleId: query.vehicleId?.trim() || undefined,
      contractType: query.contractType || undefined,
      contractStatus: query.contractStatus || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleContractVO>(unwrapResponse<unknown>(response))
}

export async function getContract(id: Id, companyId: Id): Promise<VehicleContractVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleContractVO>(response)
}

export async function createContract(payload: VehicleContractUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateContract(id: Id, payload: VehicleContractUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function activateContract(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/activate`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function terminateContract(
  id: Id,
  payload: VehicleContractTerminatePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/terminate`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: { reason: trimOrNull(payload.reason) },
    headers: idempotentHeaders()
  })
}
