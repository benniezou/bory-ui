import request from '@/utils/request'

import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ItemCategoryNode,
  ItemCategoryStatus,
  ItemCategoryUpdatePayload,
  ItemCategoryUpsertPayload
} from '@/types/gad/purchase/item-category'
import type { Id } from '@/types/gad/purchase/item'

/**
 * GAD-02.1.1 行政物品分类 API（后端 `SupplyItemCategoryController`，
 * 基路径 `/gad/supply/item-category`，与物品档案分开挂避免 `/{id}` 抢匹配）。
 *
 * - 编码/路径/层级服务端生成，前端不传；
 * - 启停走独立 `POST /{id}/status`（companyId/status/version/reason 均为 query 参数）；
 * - 删除接口只传 companyId（服务端校验有无物品/子级后拒绝，IT-E13）；
 * - 本模块写接口后端未设 Idempotency-Key 必校验，沿用 `@RepeatSubmit` 防重即可。
 */

const BASE_URL = '/gad/supply/item-category'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政物品分类必须按公司隔离查询')
  }
  return value
}

/** 叶子节点后端 children 为空数组；置 undefined 以免树形表格出现无效展开箭头 */
function normalizeTree(nodes: ItemCategoryNode[]): ItemCategoryNode[] {
  return nodes.map((node) => {
    const children = Array.isArray(node.children) ? normalizeTree(node.children) : []
    return { ...node, children: children.length > 0 ? children : undefined }
  })
}

export async function getItemCategoryTree(
  companyId: Id,
  status?: ItemCategoryStatus
): Promise<ItemCategoryNode[]> {
  const response = await request({
    url: `${BASE_URL}/tree`,
    method: 'get',
    params: { companyId: requireCompany(companyId), status }
  })
  return normalizeTree(normalizeRows<ItemCategoryNode>(unwrapResponse<unknown>(response)))
}

export async function getItemCategory(id: Id, companyId: Id): Promise<ItemCategoryNode> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ItemCategoryNode>(response)
}

export async function createItemCategory(
  data: ItemCategoryUpsertPayload
): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) }
  })
  return unwrapResponse<Id>(response)
}

export async function updateItemCategory(
  id: Id,
  data: ItemCategoryUpdatePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) }
  })
}

/** 启停：version 必传；停用要求子树无在用物品（服务端校验，前端展示拒绝原因） */
export async function changeItemCategoryStatus(
  id: Id,
  params: {
    companyId: Id
    status: ItemCategoryStatus
    version: number
    reason?: string
  }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      status: params.status,
      version: params.version,
      ...(params.reason !== undefined && params.reason !== ''
        ? { reason: params.reason }
        : {})
    }
  })
}

export async function removeItemCategory(
  id: Id,
  companyId: Id
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) }
  })
}
