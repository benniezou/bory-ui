/**
 * GAD-02.1.1 行政物品分类类型（对齐后端 `vo/ItemCategoryVO`、`dto/ItemCategoryUpsertRequest`）。
 *
 * - 编码由层级串接自动生成（GAD-C 前缀），请求类型不提供 `categoryCode`；
 * - 最多五级（IT-E03/E13 由后端裁决，前端只展示拒绝原因）；
 * - `itemCount` 为该分类直挂物品数，`version` 供启停/编辑的乐观锁回传。
 */

import type { Id } from './item'

/** 分类状态：后端 changeStatus 仅接受 ACTIVE/DISABLED */
export type ItemCategoryStatus = 'ACTIVE' | 'DISABLED'

export interface ItemCategoryNode {
  id: Id
  companyId: Id
  parentId?: Id
  categoryCode: string
  categoryName: string
  categoryPath?: string
  level?: number
  sortOrder?: number
  description?: string
  status: ItemCategoryStatus
  version?: number
  itemCount: number
  /** 叶子节点后端返回空数组；api 层归一化为 undefined，避免表格出现空展开箭头 */
  children?: ItemCategoryNode[]
}

/** 新增请求（编码/路径/层级由服务端生成） */
export interface ItemCategoryUpsertPayload {
  companyId: Id
  parentId?: Id
  categoryName: string
  description?: string
  sortOrder?: number
}

/** 修改请求：version 必传；父节点变更在有物品/子级时后端会拒绝（IT-E13） */
export interface ItemCategoryUpdatePayload extends ItemCategoryUpsertPayload {
  version: number
}
