/**
 * GAD-03 资源批次类型（`/gad/resource/batch`）。
 */

export interface ResourceBatchQuery {
  pageNum: number
  pageSize: number
  companyId: string
  resourceId?: string
  keyword?: string
}

export interface ResourceBatchVO {
  id: string
  resourceId?: string | null
  batchNo?: string | null
  totalQty?: string | null
  availableQty?: string | null
  assignedQty?: string | null
  borrowedQty?: string | null
  maintenanceQty?: string | null
  scrappedQty?: string | null
  unitCode?: string | null
  versionNo?: number | null
  createdAt?: string | null
  updatedAt?: string | null
}
