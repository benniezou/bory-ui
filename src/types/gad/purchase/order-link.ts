export type Id = string

export interface PurchaseOrderLinkVO {
  id: Id
  companyId: Id
  requestId?: Id
  requestNo?: string | null
  requestLineId?: Id
  purchaseOrderId?: Id
  purchaseOrderNo?: string | null
  purchaseOrderLineId?: Id | null
  supplierId?: Id | null
  orderedQty?: string
  orderStatus?: string | null
  sourceEventId?: string | null
  linkedAt?: string | null
  createdAt?: string | null
}

export interface PurchaseOrderLinkQuery {
  companyId?: Id
  requestId?: Id
  purchaseOrderId?: Id
  keyword?: string
  pageNum?: number
  pageSize?: number
}

export interface PurchaseOrderLinkUpsertPayload {
  companyId: Id
  requestId: Id
  requestLineId: Id
  purchaseOrderId: Id
  purchaseOrderNo: string | null
  purchaseOrderLineId: Id | null
  supplierId: Id | null
  orderedQty: string
  orderStatus: string | null
  sourceEventId: string | null
}
