import type { BaseEntity } from '../../../common'

/** 发料单（表 os_material_issue） */
export interface OsMaterialIssue extends BaseEntity {
  id?: string
  /** 发料单号（编码规则 OS_ISSUE） */
  issueNo?: string
  orderId?: string
  supplierId?: string
  outWarehouseId?: string
  issueDate?: string
  /** 发料状态：字典 erp_os_issue_status */
  issueStatus?: string
  confirmedBy?: string
  confirmedTime?: string
  delFlag?: string
}

/** 发料单行（表 os_material_issue_detail） */
export interface OsMaterialIssueDetail extends BaseEntity {
  id?: string
  issueId?: string
  lineNo?: number
  orderMaterialId?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  warehouseSiteId?: string
  warehouseName?: string
  zoneSiteId?: string
  locationSiteId?: string
  locationName?: string
  lotNo?: string
  qty?: number
  unitCost?: number
  outsideTxnId?: string
}

/** 发料行保存体（OsIssueLineDTO） */
export interface OsIssueLine {
  lineNo?: number
  orderMaterialId: string
  zoneSiteId: string
  locationSiteId: string
  lotNo?: string
  qty: number
}

/** 发料保存体（OsIssueSaveDTO） */
export interface OsIssueForm {
  id?: string
  orderId: string
  outWarehouseId: string
  issueDate: string
  remark?: string
  lines: OsIssueLine[]
}

/** 发料详情（OsMaterialIssueDetailVO） */
export interface OsMaterialIssueDetailVO {
  issue?: OsMaterialIssue
  details?: OsMaterialIssueDetail[]
}
