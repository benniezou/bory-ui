/**
 * GAD 行政服务商档案类型（GAD-FE-04.4.7.1）。
 *
 * 三条边界，写死在类型里，不靠调用方自觉：
 * 1. 供应商主档归供应商模块：GAD 只提交 `supplierId`，快照字段（编码/名称/税号/地址）
 *    一律只读，请求类型里根本不提供这些字段，页面想传也传不出去；
 * 2. 联系人：`gad_service_provider_contact` 是 GAD 自己的联系人表，
 *    供应商模块的联系人只作为可选引用，不复制、不改写；
 * 3. 合同归 GAD 合同模块，本文件只提供「关联合同」的只读视图类型。
 *
 * 与规格稿的偏差（都有 DDL 依据，见 §7 落地说明）：
 * - `status` 只有 ACTIVE / SUSPENDED / CLOSED：`gad_service_provider.status` 默认 ACTIVE，
 *   DDL 里没有 DRAFT；规格稿的 DRAFT 属待裁决项，代码不先造一个跑不出来的状态；
 * - `version` 是可选字段：`gad_service_provider` 没有乐观锁列，
 *   DDL 未补列之前前端不伪造版本号，动作冲突由后端业务校验兜底。
 */

export type GadId = string

/** 与 `gad_service_provider.status` 取值一致 */
export type VendorStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED'

/** 后端下发、前端只读的业务动作 */
export interface VendorAvailableAction {
  /** 与 `vendor-page.ts` 的动作码映射、`VendorActionCode` 保持一致 */
  code: VendorAvailableActionCode
  enabled: boolean
  disabledReason?: string
}

/**
 * 动作码的两个口径要分开：
 * - `VendorAvailableActionCode` 含 EDIT：后端在详情/列表里下发的可编辑标记；
 * - `VendorActionCode`（见 vendor-action.ts）只有三个状态动作。
 * 混成一个联合会让「EDIT 也能 check」这种错误在类型层面通过。
 */
export type VendorAvailableActionCode = 'EDIT' | 'ACTIVATE' | 'SUSPEND' | 'CLOSE'

/**
 * 供应商模块的只读引用（业务快照）。
 * 页面只展示，不提供任何编辑入口，也不参与提交。
 */
export interface SupplierReference {
  supplierId: GadId
  supplierCode?: string
  supplierName?: string
  taxNumber?: string
  registeredAddress?: string
  supplierStatus?: string
}

/** GAD 自有联系人（`gad_service_provider_contact`） */
export interface VendorContact {
  id: GadId
  contactName: string
  contactRole?: string
  phone?: string
  email?: string
  isPrimary: boolean
  status: 'ACTIVE' | 'INACTIVE'
  remark?: string
}

/**
 * 附件。
 * `gad_service_provider` 没有附件列，也没有附件关系表；文件服务接入前该数组恒为空，
 * 页面不得提供上传入口。
 */
export interface VendorAttachment {
  fileId: GadId
  fileName: string
  fileSize: number
  contentType?: string
}

/** 列表行：字段与 `gad_service_provider` 列一一对应 */
export interface VendorListItem {
  id: GadId
  companyId: GadId
  companyName?: string

  providerCode: string
  providerName: string

  /** 供应商模块引用；DDL 允许为空（历史数据/未挂供应商） */
  supplierId?: GadId
  supplierCode?: string
  supplierName?: string

  /** `service_category`：类别编码，字典待后端提供 */
  serviceCategory: string
  serviceCategoryName?: string

  /** `service_scope`：服务范围说明 */
  serviceScope?: string
  /** `service_area`：服务区域说明（文本列，不是地点关联表） */
  serviceArea?: string

  contactName?: string
  contactPhone?: string
  contactEmail?: string

  status: VendorStatus
  qualificationNote?: string
  remark?: string

  /** DDL 无乐观锁列；后端补列后才有值 */
  version?: number
  availableActions: VendorAvailableAction[]

  createdAt: string
  updatedAt?: string
}

/** 详情：列表行 + 只读供应商快照 + 联系人 + 附件 */
export interface VendorDetail extends VendorListItem {
  supplierReference?: SupplierReference
  contacts: VendorContact[]
  attachments: VendorAttachment[]
  /** 文件服务是否可用；false 时页面不提供上传入口 */
  attachmentServiceAvailable?: boolean
  createdByName?: string
  updatedByName?: string
  suspendedAt?: string
  suspendedReason?: string
  closedAt?: string
  closedReason?: string
}

export interface VendorQuery {
  pageNum: number
  pageSize: number

  companyId?: GadId
  providerCode?: string
  providerName?: string

  /** 精确按供应商 ID 过滤（供应商选择器可用后的正式口径） */
  supplierId?: GadId
  /** 供应商选择器未接入前的临时口径：编码/名称模糊匹配，必须显式说明 */
  supplierKeyword?: string

  serviceCategory?: string
  status?: VendorStatus

  orderByColumn?: string
  isAsc?: 'asc' | 'desc'
}

export interface VendorPage {
  rows: VendorListItem[]
  total: number
}

/**
 * 新建请求：只有 GAD 自己维护的字段。
 * 刻意不含 supplierCode / supplierName / taxNumber / registeredAddress，
 * 供应商信息一律由后端按 supplierId 回查供应商模块。
 */
export interface VendorCreateRequest {
  companyId: GadId
  supplierId?: GadId

  providerName: string
  serviceCategory: string

  serviceScope?: string
  serviceArea?: string

  /** 主要联系人（GAD 自有联系人表）；不是供应商模块联系人 */
  contactName?: string
  contactPhone?: string
  contactEmail?: string

  qualificationNote?: string
  remark?: string

  attachmentFileIds?: GadId[]
}

export interface VendorUpdateRequest extends VendorCreateRequest {
  /** DDL 无乐观锁列；后端补列前为空 */
  version?: number
}

/**
 * 表单模型（GAD-FE-04.4.7.4）。
 *
 * 字段与 `gad_service_provider` 一一对应，不用规格稿里的
 * `providerCategoryCode / serviceLocationIds / primaryContactId`：
 * - 分类列名是 `service_category`；
 * - 主要联系人是主表三列快照（`contact_name/contact_phone/contact_email`），
 *   没有 `primary_contact_id`；
 * - 服务区域只有 `service_area` 文本，地理关联表待 D-6 裁决。
 */
export interface VendorFormModel {
  companyId?: GadId
  supplierId?: GadId

  providerName: string
  /** DDL `service_category`，必填 */
  serviceCategory: string

  /** DDL `service_scope`：服务范围说明 */
  serviceScope?: string
  /** DDL `service_area`：服务区域说明（地点多选待 D-6 后的关联表） */
  serviceArea?: string

  contactName?: string
  contactPhone?: string
  contactEmail?: string

  qualificationNote?: string
  remark?: string

  attachmentFileIds: GadId[]

  /** 编辑态用于回显与提交；DDL 无该列时为空 */
  version?: number
}

/** 服务商分类选项（分类字典接口落地前，表单允许直接填编码） */
export interface VendorCategoryOption {
  code: string
  name: string
  disabled?: boolean
}

/** 供应商远程选择结果 */
export interface SupplierSelectOption {
  id: GadId
  code: string
  name: string
  status?: string
  disabled?: boolean
}

/**
 * 业务阻止事项。
 *
 * 后端只有 `code / message / relatedBusiness*`：没有 severity、没有 description。
 * 需要分级时用「blockers / warnings 两个数组」表达，不给这个类型硬加不存在的字段。
 */
export interface VendorBlocker {
  code: string
  message: string
  relatedBusinessType?: string
  relatedBusinessId?: GadId
  relatedBusinessNo?: string
}

/**
 * 旧动作契约（`/actions/activate|suspend|close` + `{success, blockers}`）已删除。
 * 现行动作契约见 `types/gad/vendor-action.ts`：
 * `check` 返回可执行性与 blockers/warnings，`execute` 返回 from/to 状态与幂等结果。
 */

export interface VendorHistoryItem {
  id: GadId
  actionType: string
  actionLabel: string
  operatorId: GadId
  operatorName?: string
  operatedAt: string
  reason?: string
  beforeStatus?: VendorStatus
  afterStatus?: VendorStatus
  remark?: string
}

export interface VendorHistoryPage {
  rows: VendorHistoryItem[]
  total: number
}

/** 关联合同（GAD 合同模块提供，只读） */
export interface VendorContractItem {
  contractId: GadId
  contractNo: string
  contractName?: string
  contractTypeName?: string
  /** 合同起止：合同模块字段名可能是 effectiveFrom 或 startDate，页面两个都认 */
  effectiveFrom?: string
  effectiveTo?: string
  startDate?: string
  endDate?: string
  currencyCode?: string
  /** 金额用字符串，避免金额精度在 JS 里被 number 吃掉 */
  contractAmount?: string
  status?: string
  statusName?: string
  version?: number
}

export interface VendorContractPage {
  rows: VendorContractItem[]
  total: number
}

/**
 * 主要联系人展示模型（GAD-FE-04.4.7.5）。
 *
 * 当前主表只有 `contact_name / contact_phone / contact_email` 三列，
 * 没有职位（position）、没有独立手机/固话拆分、也没有 active 标记。
 * 这三个字段先保留在类型里，后端补齐后再填；`active === undefined` 时页面显示「—」，
 * 不能默认成「已停用」——那是凭空造出来的状态。
 */
export interface VendorContactInfo {
  contactId?: GadId
  contactName?: string
  mobile?: string
  telephone?: string
  email?: string
  position?: string
  active?: boolean
}

/**
 * 状态变更历史展示模型。
 *
 * 后端没有独立 `/status-history` 端点，这份数据来自 `/histories` 中
 * `beforeStatus/afterStatus` 的派生；见 `api/gad/vendor.ts`。
 */
export interface VendorStatusHistoryItem {
  id: GadId
  fromStatus?: string
  fromStatusName?: string
  toStatus: string
  toStatusName: string
  reason?: string
  operatorId: GadId
  operatorName?: string
  operatedAt: string
}

export interface VendorStatusHistoryPage {
  rows: VendorStatusHistoryItem[]
  total: number
  /** 后端是否按 historyType=STATUS 生效过滤；false 表示前端兜底过滤 */
  backendFiltered: boolean
}

/**
 * 详情展示模型：在 VendorDetail 之上补三块聚合内容。
 * 字段是否由详情接口一次返回，还是前端分别取，由后端定；
 * 页面不假设一定存在（全部可选）。
 */
export interface VendorDetailView extends VendorDetail {
  supplierReference?: SupplierReference
  primaryContact?: VendorContactInfo
  contracts?: VendorContractItem[]
  /** 后端给出的当前业务限制；没有就不显示限制卡片 */
  blockers?: VendorBlocker[]
}
