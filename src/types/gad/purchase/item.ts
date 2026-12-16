/**
 * GAD-02.1.1 行政物品档案类型（前端契约以后端 VO/DTO 为唯一来源）。
 *
 * 口径（见 `vo/ItemVO`、`dto/ItemUpsertRequest`、`dto/ItemQuery`）：
 * - ID 一律 string：雪花 ID 超出 JS 安全整数范围；
 * - 金额/数量是字符串小数（后端 `BigDecimal.toPlainString()`），前端不做 number 往返；
 * - `availableActions` 是纯字符串数组（后端 `SupplyActions` 常量），且列表/详情 VO
 *   当前不落值，只有 `GET /{id}/actions` 返回，按钮显隐只认它，不在前端推断状态机；
 * - 编码由系统发号（IT-E12 手工传编码后端直接拒绝），请求类型不提供 `itemCode`；
 * - 展示名称用快照字段：分类名用 `categoryName`（建档时快照），不再二次查分类。
 */

export type Id = string

/** `gad_supply_item.status`（§10 状态机） */
export type ItemStatus = 'DRAFT' | 'PENDING_CONFIRM' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED'

/** 确认维度（APPROVED ≠ 业务生效，与 status 分列） */
export type ItemConfirmStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED'

/** 建档入口（§6.3 Q3） */
export type ItemCreatedFrom = 'FORMAL' | 'PURCHASE_QUICK'

/** 后端 availableActions 动作码（SupplyActions 中物品切片会用到的子集） */
export type ItemActionCode =
  | 'VIEW'
  | 'EDIT'
  | 'SUBMIT'
  | 'CONFIRM'
  | 'REJECT'
  | 'SUSPEND'
  | 'RESUME'
  | 'CLOSE'
  | 'REMOVE'

/** 与后端 `ItemVO` 字段一一对应 */
export interface SupplyItem {
  id: Id
  companyId: Id
  categoryId: Id
  categoryName?: string
  itemCode: string
  itemName: string
  aliasNames?: string
  specification?: string
  brand?: string
  unitCode?: string
  purchaseUnitCode?: string
  stockUnitCode?: string
  purchaseConversion?: string
  itemType?: string
  inventoryControl?: number
  lotControl?: number
  qualityControl?: number
  minStockQty?: string
  maxStockQty?: string
  safetyStockQty?: string
  defaultPrice?: string
  currencyCode?: string
  description?: string
  usageScene?: string
  status: ItemStatus
  confirmStatus?: ItemConfirmStatus
  submittedBy?: string
  submittedAt?: string
  confirmedBy?: string
  confirmedAt?: string
  confirmRemark?: string
  suspendReason?: string
  createdFrom?: ItemCreatedFrom
  sourceBillId?: Id
  supersededByItemId?: Id
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  /** 列表页取 `GET /{id}/actions` 后回填；后端 VO 里存在但读侧不落值 */
  availableActions?: ItemActionCode[]
}

/** 列表查询条件（`dto/ItemQuery`，分页口径 rows/total/pageNum/pageSize） */
export interface ItemQueryParams {
  pageNum: number
  pageSize: number
  companyId?: Id
  keyword?: string
  categoryId?: Id
  itemType?: string
  status?: ItemStatus
  inventoryControl?: number
}

export interface ItemPage {
  rows: SupplyItem[]
  total: number
}

/**
 * 新增请求（`dto/ItemUpsertRequest` 中服务端接受的部分）。
 * 不含 itemCode（系统发号）、createdBy/companyId 归属等审计字段由服务端写入。
 */
export interface ItemUpsertPayload {
  companyId: Id
  categoryId?: Id
  itemName: string
  aliasNames?: string
  specification?: string
  brand?: string
  unitCode: string
  purchaseUnitCode?: string
  stockUnitCode?: string
  purchaseConversion?: string
  itemType?: string
  inventoryControl?: number
  lotControl?: number
  qualityControl?: number
  minStockQty?: string
  maxStockQty?: string
  safetyStockQty?: string
  defaultPrice?: string
  currencyCode?: string
  description?: string
  usageScene?: string
}

/** 修改请求：version 必传（取详情返回值，409 冲突需刷新重试） */
export interface ItemUpdatePayload extends ItemUpsertPayload {
  version: number
}

/** 快速新增（入口 B）：来源请购单必传 */
export interface ItemQuickAddPayload extends ItemUpsertPayload {
  sourceBillId: Id
}

/** 物品类别枚举：与后端 ItemRules.ITEM_TYPES 一致 */
export const ITEM_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'CONSUMABLE', label: '消耗品' },
  { value: 'DURABLE', label: '耐用品' },
  { value: 'OTHER', label: '其他' }
]
