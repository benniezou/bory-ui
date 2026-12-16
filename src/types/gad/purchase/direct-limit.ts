/**
 * GAD-02.1.5 §4 零星采购限额类型（前端契约以后端 VO/DTO 为唯一来源）。
 *
 * 口径（见 `vo/DirectPurchaseLimitVO`、`dto/DirectPurchaseLimitUpsertRequest`）：
 * - 限额 = 角色（roleKey）+ 分类（categoryId，可空 = 全分类）+ 金额上限三元组；
 * - 三个金额上限字符串化（雪花无关，但金额统一走 string 避免精度往返）；
 *   maxSupplierDailyAmount / maxMonthlyAmount 为空表示对应拆单式不启用；
 * - 状态仅 ACTIVE（启用）/ DISABLED（停用）；分类名 categoryName 由服务端读取展示。
 */

import type { Id } from '@/types/gad/purchase/item'

export type { Id }

/** `gad_direct_purchase_limit.status` */
export type LimitStatus = 'ACTIVE' | 'DISABLED'

/** 与后端 `DirectPurchaseLimitVO` 字段一一对应 */
export interface DirectPurchaseLimit {
  id: Id
  companyId: Id
  limitName: string
  roleKey: string
  categoryId?: Id
  categoryName?: string
  maxSingleAmount: string
  maxMonthlyAmount?: string
  maxSupplierDailyAmount?: string
  currencyCode?: string
  effectiveFrom?: string
  effectiveTo?: string
  status: LimitStatus
  reason?: string
  version?: number
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
}

/** 列表查询条件（`dto/DirectPurchaseLimitQuery`） */
export interface LimitQueryParams {
  pageNum: number
  pageSize: number
  companyId?: Id
  keyword?: string
  roleKey?: string
  categoryId?: Id
  status?: LimitStatus
}

export interface LimitPage {
  rows: DirectPurchaseLimit[]
  total: number
}

/** 新建/调整请求（`dto/DirectPurchaseLimitUpsertRequest`；调整必带 version） */
export interface LimitUpsertPayload {
  companyId: Id
  limitName: string
  roleKey: string
  categoryId?: Id
  maxSingleAmount: string
  maxMonthlyAmount?: string
  maxSupplierDailyAmount?: string
  currencyCode?: string
  effectiveFrom?: string
  effectiveTo?: string
  reason?: string
}

export interface LimitUpdatePayload extends LimitUpsertPayload {
  version: number
}
