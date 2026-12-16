/**
 * GAD-02.1.6 到货登记类型（对齐后端 `vo/ArrivalVO`、`vo/ArrivalItemVO`、`dto/ArrivalUpsertRequest`）。
 *
 * 口径（与 `types/gad/purchase/item.ts` 一致）：
 * - ID 一律 string：雪花 ID 超出 JS 安全整数范围，数量/金额同样是字符串小数；
 * - `availableActions` 列表与详情都由服务端下发（`GET /{id}/actions` 用于即时刷新），按钮显隐只认它，前端不推断状态机；
 * - 到货登记与验收是两个独立事实（GAD-02.1.7 前置约束）：本页只写实到量与凭证，不动库存。
 */

export type Id = string

/** `gad_arrival.status`（库表枚举为准） */
export type ArrivalStatus =
  | 'REGISTERED'
  | 'PARTIAL_ACCEPTED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED'

/** 后端 availableActions 到货动作码（查看走列表权限，后端不下发 VIEW） */
export type ArrivalActionCode = 'EDIT' | 'ACCEPT' | 'INBOUND' | 'CANCEL'

/** 与后端 `ArrivalVO` 字段一一对应 */
export interface SupplyArrival {
  id: Id
  companyId: Id
  arrivalNo: string
  arrivalDate?: string
  taskId?: Id
  executionId?: Id
  requestId?: Id
  supplierId?: Id
  supplierName?: string
  receiverId?: string
  receiverDeptId?: Id
  deliveryLocationId?: Id
  deliveryAddress?: string
  status: ArrivalStatus
  arrivedQtyTotal?: string
  /** 已验收合格量（明细汇总，只读） */
  acceptedQtyTotal?: string
  attachmentRefs?: string
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  items?: ArrivalItem[]
  availableActions?: ArrivalActionCode[]
}

/** 与后端 `ArrivalItemVO` 字段一一对应 */
export interface ArrivalItem {
  id: Id
  arrivalId: Id
  arrivalLineNo?: number
  executionItemId?: Id
  requestLineId?: Id
  itemId?: Id
  itemCode?: string
  itemName?: string
  unitCode?: string
  /** 实到数量（到货登记唯一写入的量） */
  arrivedQty?: string
  /** 已验合格数量（验收回写） */
  acceptedQty?: string
  /** 已验不合格数量（验收回写） */
  unacceptedQty?: string
  /** 待验数量 = arrivedQty - acceptedQty - unacceptedQty（服务端派生） */
  uninspectedQty?: string
  lotNo?: string
  createdAt?: string
}

/** 明细录入（后端 `ArrivalItemInput`）：三量不在此表，登记只提交实到量 */
export interface ArrivalItemInput {
  executionItemId?: Id
  /** 必填：服务端按请购明细回写数量链并校验物品一致性 */
  requestLineId: Id
  itemId: Id
  unitCode?: string
  arrivedQty: string
  lotNo?: string
}

export interface ArrivalUpsertPayload {
  companyId: Id
  /** 编辑必传（乐观锁 `@Version`），新建不传 */
  version?: number
  /** 到货必须挂在已确认的执行单上（服务端按 executionId 反查锚点） */
  executionId: Id
  taskId?: Id
  arrivalDate?: string
  receiverDeptId?: Id
  deliveryLocationId?: Id
  deliveryAddressSnapshot?: string
  attachmentRefs?: string
  remark?: string
  items: ArrivalItemInput[]
}

export interface ArrivalUpdatePayload extends ArrivalUpsertPayload {
  id: Id
  version: number
}

export interface ArrivalQueryParams {
  companyId: Id
  keyword?: string
  taskId?: Id
  executionId?: Id
  requestId?: Id
  /** 空串表示不过滤 */
  status?: string
  arrivalDateFrom?: string
  arrivalDateTo?: string
  pageNum: number
  pageSize: number
}

export interface ArrivalPage {
  rows: SupplyArrival[]
  total: number
}

// ---------------------------------------------------------------- 展示口径

export const ARRIVAL_STATUS_LABELS: Record<ArrivalStatus, string> = {
  REGISTERED: '已登记',
  PARTIAL_ACCEPTED: '部分验收',
  ACCEPTED: '验收完成',
  REJECTED: '验收驳回',
  CANCELLED: '已作废'
}

export const ARRIVAL_ACTION_LABELS: Record<ArrivalActionCode, string> = {
  EDIT: '修改',
  ACCEPT: '发起验收',
  INBOUND: '发起入库',
  CANCEL: '作废'
}
