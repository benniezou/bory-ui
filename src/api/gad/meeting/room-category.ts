import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingRoomCategoryQuery,
  MeetingRoomCategoryRelPayload,
  MeetingRoomCategoryRelQuery,
  MeetingRoomCategoryRelVO,
  MeetingRoomCategoryUpsertPayload,
  MeetingRoomCategoryVO,
  MeetingRoomConfigStatusPayload
} from '@/types/gad/meeting/room-category'

/**
 * GAD-04 会议室分类与分类关联 API。
 *
 * - 分类档案 `/gad/meeting/room-category`：列表、树、详情、新增、编辑、启停；
 * - 分类关联 `/gad/meeting/room-category-rel`：列表、绑定、解绑（DELETE 走 query 参数）；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/room-category'
const REL_BASE_URL = '/gad/meeting/room-category-rel'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议室分类必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-cat-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildCategoryBody(payload: MeetingRoomCategoryUpsertPayload): Record<string, unknown> {
  const scopeType = payload.scopeType
  const companyId = scopeType === 'GROUP' ? null : requireCompany(payload.companyId)
  return {
    scopeType,
    companyId,
    categoryCode: payload.categoryCode.trim(),
    categoryName: payload.categoryName.trim(),
    parentId: idOrNull(payload.parentId),
    description: trimOrNull(payload.description),
    sortOrder: payload.sortOrder ?? null
  }
}

export async function listRoomCategories(
  query: MeetingRoomCategoryQuery
): Promise<PageResult<MeetingRoomCategoryVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      scopeType: query.scopeType || undefined,
      status: query.status || undefined,
      parentId: query.parentId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingRoomCategoryVO>(unwrapResponse<unknown>(response))
}

export async function listRoomCategoryTree(
  companyId: Id,
  status?: string
): Promise<MeetingRoomCategoryVO[]> {
  const response = await request({
    url: `${BASE_URL}/tree`,
    method: 'get',
    params: {
      companyId: requireCompany(companyId),
      status: status || undefined
    }
  })
  return normalizeRows<MeetingRoomCategoryVO>(unwrapResponse<unknown>(response))
}

export async function getRoomCategory(id: Id, companyId: Id): Promise<MeetingRoomCategoryVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingRoomCategoryVO>(response)
}

export async function createRoomCategory(
  payload: MeetingRoomCategoryUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildCategoryBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateRoomCategory(
  id: Id,
  payload: MeetingRoomCategoryUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildCategoryBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeRoomCategoryStatus(
  id: Id,
  payload: MeetingRoomConfigStatusPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      targetStatus: payload.targetStatus,
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function listRoomCategoryRels(
  query: MeetingRoomCategoryRelQuery
): Promise<PageResult<MeetingRoomCategoryRelVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${REL_BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      roomId: query.roomId?.trim() || undefined,
      categoryId: query.categoryId?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingRoomCategoryRelVO>(unwrapResponse<unknown>(response))
}

export async function bindRoomCategory(payload: MeetingRoomCategoryRelPayload): Promise<string> {
  const response = await request({
    url: REL_BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(payload.companyId),
      roomId: idOrNull(payload.roomId),
      categoryId: idOrNull(payload.categoryId)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function unbindRoomCategory(payload: MeetingRoomCategoryRelPayload): Promise<void> {
  await request({
    url: REL_BASE_URL,
    method: 'delete',
    params: {
      companyId: requireCompany(payload.companyId),
      roomId: idOrNull(payload.roomId),
      categoryId: idOrNull(payload.categoryId)
    },
    headers: idempotentHeaders()
  })
}
