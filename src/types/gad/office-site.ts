/**
 * GAD-01 办公场所档案 —— 与 bory-gad `com.bory.gad.officesite` 对齐的前端类型。
 *
 * 字段来源以 `gad_office_site` 22 列为准：
 * - `officeLocationCode/Name` 是接口展示名，对应 DDL `site_code/site_name`；
 * - `contactEmployeeId` 对应 `contact_employee_id`，不是设计草案里的 `managerName`；
 * - 所有 Snowflake ID 一律 string，前端任何环节都不转 number；
 * - `availableActions` 由后端裁决，页面不按 status 自行推断。
 */

export type OfficeSiteStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED'

export type OfficeSiteAction = 'EDIT' | 'ACTIVATE' | 'SUSPEND' | 'CLOSE'

export interface OfficeSiteItem {
  id: string
  officeLocationCode: string
  officeLocationName: string
  companyId: string
  companyName?: string | null
  locationId: string
  locationName?: string | null
  purposeCode: string
  purposeName?: string | null
  status: OfficeSiteStatus
  contactEmployeeId?: string | null
  contactPhone?: string | null
  description?: string | null
  siteType?: string | null
  addressDetail?: string | null
  effectiveDate?: string | null
  remark?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  availableActions: OfficeSiteAction[]
}

export interface OfficeSiteDetail extends OfficeSiteItem {
  createdByName?: string | null
  updatedByName?: string | null
  suspendedAt?: string | null
  suspendedReason?: string | null
  closedAt?: string | null
  closedReason?: string | null
  statusReason?: string | null
  /** 乐观锁版本号，编辑与状态动作提交时原样回传 */
  version?: number
}

/**
 * 新建/修改请求。
 *
 * 后端 `OfficeSiteUpdateRequest` 的地点与用途不可变，编辑时仍原样回传，服务端会校验是否被改动。
 */
export interface OfficeSiteSaveRequest {
  companyId: string
  locationId: string
  officeLocationName: string
  purposeCode: string
  contactEmployeeId?: string | null
  contactPhone?: string | null
  description?: string | null
  siteType?: string | null
  addressDetail?: string | null
  effectiveDate?: string | null
  remark?: string | null
  /** 仅编辑时必填 */
  version?: number
}

export interface OfficeSiteActionRequest {
  reason?: string
  expectedVersion?: number
  idempotencyKey?: string
}

export interface OfficeSiteBlocker {
  code: string
  description: string
  count?: number
  businessType?: string
  businessNo?: string
  businessId?: string
}

export interface OfficeSiteActionResult {
  success: boolean
  message: string
  blockers?: OfficeSiteBlocker[]
  currentStatus?: OfficeSiteStatus
}

export interface OfficeSiteHistoryItem {
  id: string
  historyType: string
  operationName: string
  operatorId: string
  operatorName?: string | null
  operatedAt: string
  reason?: string | null
  beforeStatus?: OfficeSiteStatus | null
  afterStatus?: OfficeSiteStatus | null
  changeSummary?: string | null
}

export interface OfficeSitePurposeOption {
  id: string
  label: string
  code?: string
  disabled?: boolean
}

export interface OfficeSiteSelectOption {
  id: string
  label: string
  disabled?: boolean
  /** 仅前端回显用：历史值不在有效选项里时补的占位项，不参与业务提交 */
  fallback?: boolean
}

export interface OfficeSitePageResult<T> {
  rows: T[]
  total: number
}
