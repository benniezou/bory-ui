/**
 * GAD-05.1 访客档案域类型（对齐后端 `vo/VisitorProfileVO`、`vo/VisitorProfileDetailVO`、
 * `vo/VisitorIdentityVO`、`vo/VisitorOrganizationContactVO`、`vo/VisitorQualificationVO`、
 * `vo/VisitorCategoryVO`、`vo/VisitorDataAccessLogVO`、导入/导出 VO 与对应 Request）。
 *
 * 口径：
 * - ID 一律 string（后端显式 String 出参，避免 JS 精度丢失）；version 为 number；
 * - 列表与详情只返回掩码，敏感明文仅通过带原因的 reveal 端点获取并落访问审计；
 * - 导入行结构禁止证件号字段；导出字段仅白名单 8 项，前端不提供任何绕过入口。
 */

export type Id = string

export type VisitorCategoryCode = 'CUSTOMER' | 'SUPPLIER' | 'PARTNER' | 'GOVERNMENT' | 'OTHER'
export type VisitorProfileStatus = 'ACTIVE' | 'MERGED'
export type VisitorProfileSource = 'VERIFIED_ON_SITE' | 'LEGACY_IMPORT'
export type VisitorCategoryStatus = 'ACTIVE' | 'DISABLED'

/** 访客档案列表行 / 详情平铺字段 */
export interface VisitorProfileVO {
  id: Id
  companyId: Id
  visitorCode: string
  visitorName: string
  unitName?: string
  visitorCategory?: VisitorCategoryCode | string
  visitorStatus: VisitorProfileStatus
  source?: VisitorProfileSource | string
  mobileMasked?: string
  mergedIntoId?: Id
  firstVerifiedAt?: string
  anonymizedAt?: string
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  primaryDocType?: string
  primaryDocMasked?: string
  primaryVerifyStatus?: string
}

/** 访客证件（仅掩码；cleared 为证件号清除状态） */
export interface VisitorIdentityVO {
  id: Id
  companyId: Id
  visitorId: Id
  docType: string
  docNoMasked?: string
  verifyStatus?: string
  verifyAt?: string
  verifyChannel?: string
  verifiedBy?: string
  clearDueAt?: string
  clearedAt?: string
  cleared?: boolean
  isPrimary?: boolean
  remark?: string
  version?: number
}

/** 访客单位联系人（手机号仅掩码） */
export interface VisitorOrganizationContactVO {
  id: Id
  companyId: Id
  visitorId: Id
  organizationName?: string
  contactName?: string
  contactMobileMasked?: string
  contactEmail?: string
  relationshipDesc?: string
  isPrimary?: boolean
  version?: number
}

/** 访客资质 */
export interface VisitorQualificationVO {
  id: Id
  companyId: Id
  visitorId: Id
  qualType: string
  qualName?: string
  qualNo?: string
  issuer?: string
  validFrom?: string
  validTo?: string
  attachmentRefs?: string
  status?: string
  remark?: string
  version?: number
}

/** 档案详情：平铺字段 + 证件 / 单位联系人 / 资质明细 */
export interface VisitorProfileDetailVO extends VisitorProfileVO {
  identities?: VisitorIdentityVO[]
  contacts?: VisitorOrganizationContactVO[]
  qualifications?: VisitorQualificationVO[]
}

/** 访客分类字典 */
export interface VisitorCategoryVO {
  id: Id
  companyId: Id
  categoryCode: string
  categoryName: string
  parentId?: Id
  description?: string
  sortOrder?: number
  status: VisitorCategoryStatus | string
  version?: number
}

/** 敏感资料访问审计日志 */
export interface VisitorDataAccessLogVO {
  id: Id
  companyId: Id
  visitorId?: Id
  dataType?: string
  accessAction?: string
  accessReason?: string
  operatorId?: string
  accessResult?: string
  accessedAt?: string
  clientIp?: string
}

/** 导入批次明细行 */
export interface VisitorImportLineVO {
  id: Id
  batchId: Id
  lineNo: number
  sourceKey?: string
  sourceSnapshot?: string
  normalizedSnapshot?: string
  targetVisitorId?: Id
  lineStatus?: string
  errorMessage?: string
}

/** 导入批次（列表不含 lines，详情返回 lines） */
export interface VisitorImportBatchVO {
  id: Id
  companyId: Id
  batchNo: string
  fileRelationId?: string
  importType?: string
  totalCount?: number
  successCount?: number
  failureCount?: number
  batchStatus?: string
  uploadedBy?: string
  uploadedAt?: string
  confirmedBy?: string
  confirmedAt?: string
  completedAt?: string
  resultSummary?: string
  createdAt?: string
  updatedAt?: string
  version?: number
  lines?: VisitorImportLineVO[]
}

/** 导出任务（完成时 resultSnapshot 为 JSON 字符串，过期后置空） */
export interface VisitorExportTaskVO {
  id: Id
  companyId: Id
  exportNo: string
  exportType?: string
  querySnapshot?: string
  fieldSnapshot?: string
  maskingConfig?: string
  exportStatus?: string
  requestedBy?: string
  requestedAt?: string
  completedAt?: string
  fileRelationId?: string
  expiresAt?: string
  failureReason?: string
  resultRowCount?: number
  resultSnapshot?: string
  createdAt?: string
  updatedAt?: string
}

/** 导出结果快照解析后的单行（动态列） */
export type VisitorExportResultRow = Record<string, unknown>

// ---------------------------------------------------------------- 查询参数

export interface VisitorProfileQueryParams {
  companyId: Id
  keyword?: string
  visitorCategory?: string
  visitorStatus?: string
  source?: string
  pageNum: number
  pageSize: number
}

export interface VisitorProfilePage {
  rows: VisitorProfileVO[]
  total: number
}

export interface VisitorCategoryQueryParams {
  companyId: Id
  status?: string
  keyword?: string
}

export interface VisitorDataAccessQueryParams {
  companyId: Id
  visitorId?: Id
  dataType?: string
  accessAction?: string
  pageNum: number
  pageSize: number
}

export interface VisitorDataAccessPage {
  rows: VisitorDataAccessLogVO[]
  total: number
}

export interface VisitorImportBatchQueryParams {
  companyId: Id
  status?: string
  pageNum: number
  pageSize: number
}

export interface VisitorImportBatchPage {
  rows: VisitorImportBatchVO[]
  total: number
}

export interface VisitorExportQueryParams {
  companyId: Id
  exportStatus?: string
  pageNum: number
  pageSize: number
}

export interface VisitorExportPage {
  rows: VisitorExportTaskVO[]
  total: number
}

// ---------------------------------------------------------------- 写入入参

export interface VisitorProfileUpdatePayload {
  companyId: Id
  version: number
  visitorName: string
  unitName?: string
  visitorCategory?: string
  remark?: string
}

export interface VisitorProfileMergeBody {
  targetVisitorId: Id
  mergeReason: string
}

export interface VisitorRevealBody {
  companyId: Id
  reason: string
}

export interface VisitorContactUpsertPayload {
  companyId: Id
  organizationName: string
  contactName?: string
  /** 明文手机号；编辑时留空/掩码表示不修改 */
  contactMobile?: string
  contactEmail?: string
  relationshipDesc?: string
  isPrimary: boolean
}

export interface VisitorContactUpdatePayload extends VisitorContactUpsertPayload {
  version: number
}

export interface VisitorQualificationUpsertPayload {
  companyId: Id
  qualType: string
  qualName: string
  qualNo?: string
  issuer?: string
  /** yyyy-MM-dd */
  validFrom?: string
  /** yyyy-MM-dd */
  validTo?: string
  attachmentRefs?: string
  remark?: string
}

export interface VisitorQualificationUpdatePayload extends VisitorQualificationUpsertPayload {
  version: number
}

export interface VisitorCategoryUpsertPayload {
  companyId: Id
  categoryCode: string
  categoryName: string
  parentId?: Id
  description?: string
  sortOrder?: number
  status: VisitorCategoryStatus
}

export interface VisitorCategoryUpdatePayload extends VisitorCategoryUpsertPayload {
  version: number
}

/** 导入单行入参：结构上刻意不含证件号 / 证件类型字段 */
export interface VisitorImportRowInput {
  lineNo?: number
  sourceKey?: string
  visitorName: string
  unitName?: string
  mobile?: string
  visitorCategory?: string
}

export interface VisitorImportBatchCreatePayload {
  companyId: Id
  fileRelationId?: string
  rows: VisitorImportRowInput[]
}

export interface VisitorExportQuerySnapshot {
  keyword?: string
  visitorCategory?: string
  visitorStatus?: string
  source?: string
}

export interface VisitorExportCreatePayload {
  companyId: Id
  exportType: 'VISITOR'
  querySnapshot: VisitorExportQuerySnapshot
  fields: string[]
}

// ---------------------------------------------------------------- 展示口径

export const VISITOR_PROFILE_STATUS_LABELS: Record<VisitorProfileStatus, string> = {
  ACTIVE: '正常',
  MERGED: '已合并'
}

export const VISITOR_PROFILE_SOURCE_LABELS: Record<VisitorProfileSource, string> = {
  VERIFIED_ON_SITE: '现场核验',
  LEGACY_IMPORT: '历史导入'
}

export const VISITOR_CATEGORY_LABELS: Record<VisitorCategoryCode, string> = {
  CUSTOMER: '客户',
  SUPPLIER: '供应商',
  PARTNER: '合作伙伴',
  GOVERNMENT: '政府机构',
  OTHER: '其他'
}

export const VISITOR_CATEGORY_STATUS_LABELS: Record<VisitorCategoryStatus, string> = {
  ACTIVE: '启用',
  DISABLED: '停用'
}

export const VISITOR_IMPORT_BATCH_STATUS_LABELS: Record<string, string> = {
  UPLOADED: '已上传',
  PRECHECKED: '预检完成',
  CONFIRMED: '已确认',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
  FAILED: '失败',
  CANCELLED: '已取消'
}

export const VISITOR_IMPORT_LINE_STATUS_LABELS: Record<string, string> = {
  PENDING: '待处理',
  VALID: '有效',
  INVALID: '无效',
  IMPORTED: '已导入',
  SKIPPED: '已跳过'
}

export const VISITOR_EXPORT_STATUS_LABELS: Record<string, string> = {
  PENDING: '排队中',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
  FAILED: '失败',
  EXPIRED: '已过期'
}

export const VISITOR_DATA_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'IDENTITY', label: '证件信息' },
  { value: 'MOBILE', label: '手机号' },
  { value: 'EMAIL', label: '邮箱' },
  { value: 'ATTACHMENT', label: '附件' },
  { value: 'PROFILE', label: '档案资料' }
]

export const VISITOR_ACCESS_ACTION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'VIEW', label: '查看' },
  { value: 'EXPORT', label: '导出' },
  { value: 'DOWNLOAD', label: '下载' },
  { value: 'UPDATE', label: '修改' }
]

/** 导出字段白名单（与后端 ALLOWED_FIELDS 一致，永不含证件号） */
export const VISITOR_EXPORT_FIELD_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'visitorCode', label: '访客编码' },
  { value: 'visitorName', label: '姓名' },
  { value: 'unitName', label: '单位' },
  { value: 'visitorCategory', label: '分类' },
  { value: 'visitorStatus', label: '状态' },
  { value: 'mobileMasked', label: '脱敏手机' },
  { value: 'source', label: '来源' },
  { value: 'firstVerifiedAt', label: '首次核验时间' }
]

export const VISITOR_EXPORT_FIELD_LABELS: Record<string, string> = {
  visitorCode: '访客编码',
  visitorName: '姓名',
  unitName: '单位',
  visitorCategory: '分类',
  visitorStatus: '状态',
  mobileMasked: '脱敏手机',
  source: '来源',
  firstVerifiedAt: '首次核验时间'
}
