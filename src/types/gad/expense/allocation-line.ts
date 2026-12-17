export interface AllocationLineQuery {
  pageNum: number
  pageSize: number
  companyId: string
  allocationId: string
  targetCompanyId?: string
  keyword?: string
}

export interface AllocationLineVO {
  id: string
  allocationId: string
  lineNo: number
  targetCompanyId?: string | null
  targetDepartmentId?: string | null
  targetCostCenter?: string | null
  targetProjectCode?: string | null
  allocationRatio?: string | null
  allocationBasisValue?: string | null
  allocatedAmount?: string | null
  currencyCode?: string | null
  lineRemark?: string | null
  createdAt?: string | null
}

export interface AllocationLineItemPayload {
  lineNo?: number | null
  targetCompanyId: string
  targetDepartmentId?: string | null
  targetCostCenter?: string | null
  targetProjectCode?: string | null
  allocationRatio?: number | null
  allocationBasisValue?: number | null
  allocatedAmount: number
  currencyCode: string
  lineRemark?: string | null
  reason?: string | null
}

export interface AllocationLineUpsertPayload extends AllocationLineItemPayload {
  companyId: string
  allocationId: string
}

export interface AllocationLineReplacePayload {
  companyId: string
  allocationId: string
  items: AllocationLineItemPayload[]
  reason?: string | null
}
