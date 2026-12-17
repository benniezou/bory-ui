/**
 * GAD-01.4.1.2 办公场所档案类型（GAD-FE-04.4.6.1）。
 *
 * 这里是页面使用的稳定视图模型，不是后端 JSON 的逐字复制：
 * - `officeLocationNo` 映射后端 `officeLocationCode`；
 * - `responsibleEmployeeId` 映射后端 `contactEmployeeId`；
 * - `addressDescription` 映射后端 `addressDetail`；
 * - 后端 `availableActions` 当前是字符串数组，API 适配层统一成
 *   `{ code, enabled, disabledReason? }`，页面不再直接比较字符串；
 * - 所有 Snowflake ID 一律 string，`version` 使用 number（它是乐观锁计数，不是 ID）。
 *
 * 文档建议的 `/gad/v1/gad01/office-locations` 与 `attachmentFileIds` 尚未在后端落地。
 * API 适配层继续调用已实现的 `/gad/base/place`，附件字段保留类型但不伪造持久化能力。
 */

export type GadId = string

export type OfficeLocationStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED'

export type OfficeLocationActionCode = 'EDIT' | 'ACTIVATE' | 'SUSPEND' | 'CLOSE'

export interface OfficeLocationOption {
  value: string
  label: string
  code?: string
  disabled?: boolean
}

export interface OfficeLocationAction {
  code: string
  enabled: boolean
  disabledReason?: string
}

export interface OfficeLocationBlocker {
  code: string
  message: string
  relatedBusinessType?: string
  relatedBusinessId?: GadId
  relatedBusinessNo?: string
  count?: number
}

export interface OfficeLocationAttachment {
  fileId: GadId
  fileName: string
  fileSize: number
  contentType?: string
}

export interface OfficeLocationListItem {
  id: GadId
  /** 后端字段：officeLocationCode */
  officeLocationNo: string
  companyId: GadId
  companyName?: string
  locationId: GadId
  locationName?: string
  locationPath?: string
  purposeCode: string
  purposeName?: string
  officeLocationName: string
  /** 后端字段：contactEmployeeId */
  responsibleEmployeeId?: GadId
  /** 后端暂未返回姓名；有值时优先展示，不伪造 */
  responsibleEmployeeName?: string
  status: OfficeLocationStatus
  /** 列表接口当前不返回 version；动作前由详情接口补齐 */
  version?: number
  availableActions: OfficeLocationAction[]
  createdAt?: string
  updatedAt?: string
  /** 后端 DDL 的真实字段，详情/编辑需要 */
  siteType?: string
  contactPhone?: string
  effectiveDate?: string
  description?: string
  remark?: string
}

export interface OfficeLocationDetail extends OfficeLocationListItem {
  /** 后端字段：addressDetail */
  addressDescription?: string
  attachments: OfficeLocationAttachment[]
  /** 当前后端没有文件服务；true 时页面才允许上传/绑定 */
  attachmentServiceAvailable?: boolean
  createdByName?: string
  updatedByName?: string
  suspendedAt?: string
  suspendedReason?: string
  closedAt?: string
  closedReason?: string
  statusReason?: string
}

export interface OfficeLocationQuery {
  pageNum: number
  pageSize: number
  orderByColumn?: string
  isAsc?: 'asc' | 'desc'
  companyId?: GadId
  /** 后端列表接口只接受一个 keyword，编码/名称/地址合并搜索 */
  keyword?: string
  officeLocationNo?: string
  officeLocationName?: string
  locationId?: GadId
  purposeCode?: string
  status?: OfficeLocationStatus
}

export interface OfficeLocationPage {
  rows: OfficeLocationListItem[]
  total: number
}

export interface OfficeLocationSaveRequest {
  companyId: GadId
  locationId: GadId
  purposeCode: string
  officeLocationName: string
  responsibleEmployeeId?: GadId
  description?: string
  addressDescription?: string
  contactPhone?: string
  /** 后端 DDL 的真实字段 */
  siteType?: string
  effectiveDate?: string
  remark?: string
  /**
   * 文件服务与办公场所附件关系尚未落地。
   * 适配层遇到非空数组会显式失败，不会静默丢弃，也不会假装绑定成功。
   */
  attachmentFileIds?: GadId[]
}

export interface OfficeLocationUpdateRequest extends OfficeLocationSaveRequest {
  version: number
}

export interface OfficeLocationActionRequest {
  /** 动作提交时的乐观锁版本号，来自详情接口 */
  version: number
  /** 暂停/关闭必填；启用可为空 */
  reason?: string
  idempotencyKey?: string
}

export interface OfficeLocationActionResult {
  success: boolean
  message?: string
  blockers: OfficeLocationBlocker[]
  currentStatus?: OfficeLocationStatus
  detail?: OfficeLocationDetail
}

export interface OfficeLocationHistoryItem {
  id: GadId
  actionType: string
  actionLabel: string
  operatorId: GadId
  operatorName?: string
  operatedAt: string
  reason?: string
  beforeStatus?: OfficeLocationStatus
  afterStatus?: OfficeLocationStatus
  remark?: string
}

export interface OfficeLocationHistoryPage {
  rows: OfficeLocationHistoryItem[]
  total: number
}

/**
 * 状态变更历史查询（GAD-FE-04.4.6.5）。
 *
 * 后端目前只有 `/gad/base/place/{id}/histories`，没有独立 `/status-history` 端点。
 * 该查询先带 `historyType=STATUS` 请求同一接口，后端补过滤后前端不用改口径；
 * 后端忽略该参数时，适配层会再做一次 beforeStatus/afterStatus 判定，
 * 但分页 total 会以后端口径为准，这一点在页面上明确标注。
 */
export interface OfficeLocationStatusHistoryQuery {
  pageNum: number
  pageSize: number
}

export interface OfficeLocationStatusHistoryPage {
  rows: OfficeLocationHistoryItem[]
  total: number
  /** 后端是否按 historyType 生效过滤；false 表示前端做了兜底过滤 */
  backendFiltered: boolean
}
