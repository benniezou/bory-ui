import type { BaseEntity, PageDomain } from '../../../common'

/** 模具主档（表 mold，后端 Long 已序列化为字符串） */
export interface Mold extends BaseEntity {
  id?: string
  /** 模具编号（唯一，创建后不可变更） */
  moldCode?: string
  /** 模具名称 */
  moldName?: string
  /** 模具类型编码（mold_type_config.type_code） */
  typeCode?: string
  /** 模具分类 */
  moldCategory?: string
  /** 规格型号 */
  specification?: string
  /** 模具型号 */
  moldModel?: string
  /** 图纸编号 */
  drawingNo?: string
  /** 所有权：字典 erp_mold_ownership（COMPANY/CUSTOMER/SUPPLIER/LEASED） */
  ownershipType?: string
  /** 所有方类型：SUPPLIER/CUSTOMER（非 COMPANY 必填） */
  ownerPartyType?: string
  /** 所有方ID（客户/供应商） */
  ownerPartyId?: string
  /** 所有方名称快照 */
  ownerPartyName?: string
  /** 租赁开始日期 */
  leaseStartDate?: string
  /** 租赁结束日期 */
  leaseEndDate?: string
  /** 合同编号 */
  contractNo?: string
  /** 固定资产ID（仅 COMPANY 允许非空） */
  assetId?: string
  /** 制造商/采购供应商ID */
  supplierId?: string
  /** 制造商名称 */
  manufacturer?: string
  /** 采购日期 */
  purchaseDate?: string
  /** 验收日期（验收通过时回填） */
  acceptanceDate?: string
  /** 寿命方式：字典 erp_mold_life_method（COUNTER/OUTPUT_QTY） */
  lifeMethod?: string
  /** 寿命单位 */
  lifeUnit?: string
  /** 设计寿命 */
  designLife?: number
  /** 提醒寿命值（建档为空时后端按类型提醒比例推算） */
  warningLife?: number
  /** 累计已使用寿命（只由寿命链路维护） */
  currentLife?: number
  /** 剩余寿命 */
  remainingLife?: number
  /** 寿命使用比例(%) */
  lifeRate?: number
  /** 超寿命放行累计额度 */
  lifeReleaseQty?: number
  /** 预警等级：NONE/WARNING/ALARM/CRITICAL */
  lifeWarningLevel?: string
  /** 穴数/工位数 */
  cavityCount?: number
  /** 状态：字典 erp_mold_status */
  status?: string
  /** 是否启用：1是/0否 */
  enabled?: number
  /** 存放地点ID（site.id） */
  siteId?: string
  /** 存放地点全路径快照 */
  siteName?: string
  /** 具体存放位置描述 */
  storagePosition?: string
  /** 重量 */
  weight?: number
  /** 重量单位 */
  weightUnit?: string
  delFlag?: string
}

/**
 * 建档/编辑入参（对应后端 MoldSaveDTO）
 *
 * 编辑时后端不接受所有权/固定资产/存放地点变更（走专用操作），表单回传原值即可；
 * 状态与寿命累计列一律不在入参内。
 */
export interface MoldForm extends Partial<Mold> {
  /** 设计寿命（必填，> 0） */
  designLife?: number
}

/** 模具档案查询参数（编码/名称模糊，类型/状态/所有权/预警等级精确） */
export interface MoldQuery extends PageDomain {
  moldCode?: string
  moldName?: string
  typeCode?: string
  status?: string
  ownershipType?: string
  lifeWarningLevel?: string
  /** 关键字（编号 OR 名称模糊） */
  keyword?: string
}

/** 模具寿命台账（表 mold_life_record，只追加） */
export interface MoldLifeRecord {
  id?: string
  moldId?: string
  usageId?: string
  /** 幂等键：INIT:<moldId> / USAGE:<usageId> 等 */
  idemKey?: string
  /** 变动类型：INITIAL/USAGE/ADJUST/REVERSAL */
  changeType?: string
  /** 来源：USAGE/MANUAL/OUTSOURCE */
  sourceType?: string
  /** 来源单号或业务引用 */
  sourceRef?: string
  /** 寿命变化量（消耗为负） */
  changeQty?: number
  /** 变化前累计寿命 */
  beforeLife?: number
  /** 变化后累计寿命 */
  afterLife?: number
  /** 寿命方式：COUNTER/OUTPUT_QTY */
  lifeMethod?: string
  /** 变化原因 */
  reason?: string
  operatorId?: string
  createBy?: string
  createTime?: string
}

/** 模具状态历史（表 mold_status_log，只追加） */
export interface MoldStatusLog {
  id?: string
  moldId?: string
  beforeStatus?: string
  afterStatus?: string
  /** 来源：USAGE/MAINTENANCE/REPAIR/MANUAL */
  sourceType?: string
  sourceId?: string
  changeReason?: string
  operatorId?: string
  createBy?: string
  createTime?: string
}

/** 模具位置历史（表 mold_location_log，只追加） */
export interface MoldLocationLog {
  id?: string
  moldId?: string
  beforeSiteId?: string
  beforeSiteName?: string
  afterSiteId?: string
  afterSiteName?: string
  changeReason?: string
  sourceType?: string
  sourceId?: string
  operatorId?: string
  createBy?: string
  createTime?: string
}

/** 模具适用产品（表 mold_product，物理删除；bom_key 生成列由库侧维护） */
export interface MoldProduct extends BaseEntity {
  id?: string
  moldId?: string
  /** 物料ID（bory-md material.id） */
  materialId?: string
  /** BOM ID（可空，不绑定具体版本） */
  bomId?: string
  /** 该产品使用穴数 */
  cavityCount?: number
  /** 标准循环时间(秒) */
  standardCycleTime?: number
  /** 标准单次循环产量 */
  standardOutput?: number
  /** 是否默认适用模具：1是/0否（同模具仅一条） */
  isDefault?: number
  /** 生效日期 */
  effectiveDate?: string
  /** 失效日期 */
  expiryDate?: string
  /** 是否启用：1是/0否 */
  enabled?: number
}

/** 适用产品新增/编辑入参（对应后端 MoldProductDTO） */
export interface MoldProductForm {
  materialId?: string
  bomId?: string
  cavityCount?: number
  standardCycleTime?: number
  standardOutput?: number
  isDefault?: number
  effectiveDate?: string
  expiryDate?: string
  enabled?: number
  remark?: string
}

/** 模具组件档案（表 mold_component，物理删除） */
export interface MoldComponent extends BaseEntity {
  id?: string
  moldId?: string
  /** 组件编号（模具内唯一） */
  componentCode?: string
  /** 组件名称 */
  componentName?: string
  /** 组件类型（模仁/镶件/顶针/滑块等） */
  componentType?: string
  /** 对应备件物料ID（仅记录，不扣库存） */
  materialId?: string
  /** 规格 */
  specification?: string
  /** 数量 */
  quantity?: number
  /** 组件寿命方式：COUNTER/OUTPUT_QTY */
  lifeMethod?: string
  /** 设计寿命 */
  designLife?: number
  /** 当前累计寿命（只由寿命链路维护） */
  currentLife?: number
  /** 状态：NORMAL/REPLACED/DISABLED */
  status?: string
}

/** 组件新增/编辑入参（对应后端 MoldComponentDTO；currentLife 不在入参内） */
export interface MoldComponentForm {
  componentCode?: string
  componentName?: string
  componentType?: string
  materialId?: string
  specification?: string
  quantity?: number
  lifeMethod?: string
  designLife?: number
  status?: string
  remark?: string
}

/** 模具附件（表 mold_file，只落元数据；物理删除） */
export interface MoldFile {
  id?: string
  moldId?: string
  /** 文件名称 */
  fileName?: string
  /** 文件存储地址（通用上传接口返回的相对路径） */
  fileUrl?: string
  /** 扩展名/MIME */
  fileType?: string
  /** 分类：DRAWING/PHOTO/MANUAL/OTHER */
  fileCategory?: string
  /** 文件大小(字节) */
  fileSize?: number
  /** 文件版本号 */
  versionNo?: string
  remark?: string
  /** 上传人 */
  createBy?: string
  /** 上传时间 */
  createTime?: string
}

/** 附件登记入参（对应后端 MoldFileDTO） */
export interface MoldFileForm {
  fileName: string
  fileUrl: string
  fileType?: string
  fileCategory?: string
  fileSize?: number
  versionNo?: string
  remark?: string
}

/** 模具档案详情（主档 + 适用产品/组件/附件 + 寿命台账/状态历史/位置历史） */
export interface MoldDetail {
  mold: Mold
  products?: MoldProduct[]
  components?: MoldComponent[]
  files?: MoldFile[]
  lifeRecords?: MoldLifeRecord[]
  statusLogs?: MoldStatusLog[]
  locationLogs?: MoldLocationLog[]
}

/**
 * 所有权变更入参（对应后端 MoldOwnershipDTO，受保护操作）
 *
 * 离开 COMPANY 时后端强制清空 assetId；非 COMPANY 时所有方类型与所有方必填。
 */
export interface MoldOwnershipForm {
  /** 所有权：COMPANY/CUSTOMER/SUPPLIER/LEASED */
  ownershipType: string
  /** 所有方类型：SUPPLIER/CUSTOMER */
  ownerPartyType?: string
  /** 所有方ID（按字符串传输，避免雪花ID精度丢失） */
  ownerPartyId?: string
  /** 所有方名称快照 */
  ownerPartyName?: string
  /** 固定资产ID（仅 COMPANY 允许） */
  assetId?: string
  /** 变更原因（必填，写入状态日志） */
  changeReason: string
}

/** 位置移动入参（对应后端 MoldSiteChangeDTO，受保护操作） */
export interface MoldSiteChangeForm {
  /** 新存放地点ID（site.id，字符串） */
  siteId: string
  /** 变更原因（必填，写入位置日志） */
  changeReason: string
}

/** 报废入参（对应后端 MoldScrapDTO，受保护操作） */
export interface MoldScrapForm {
  /** 报废原因（必填，写入状态日志） */
  changeReason: string
}

/** 寿命预警等级展示（后端无对应字典，前端硬编码） */
export const MOLD_WARNING_LEVEL_LABELS: Record<string, string> = {
  NONE: '正常',
  WARNING: '提醒',
  ALARM: '预警',
  CRITICAL: '高风险',
}

/** 寿命预警等级标签色 */
export function moldWarningLevelTagType(level?: string): 'success' | 'info' | 'warning' | 'danger' {
  if (level === 'CRITICAL') return 'danger'
  if (level === 'ALARM') return 'warning'
  if (level === 'WARNING') return 'info'
  return 'success'
}

/** 寿命台账变动类型展示 */
export const MOLD_LIFE_CHANGE_LABELS: Record<string, string> = {
  INITIAL: '建档初始化',
  USAGE: '使用消耗',
  ADJUST: '人工调整',
  REVERSAL: '冲销回退',
}

/** 台账/日志来源类型展示（寿命台账与状态日志共用） */
export const MOLD_SOURCE_TYPE_LABELS: Record<string, string> = {
  USAGE: '使用',
  MANUAL: '手工',
  OUTSOURCE: '委外',
  MAINTENANCE: '保养',
  REPAIR: '维修',
}

/** 组件状态展示 */
export const MOLD_COMPONENT_STATUS_LABELS: Record<string, string> = {
  NORMAL: '正常',
  REPLACED: '已更换',
  DISABLED: '停用',
}

/** 组件状态标签色 */
export function moldComponentStatusTagType(status?: string): 'success' | 'info' | 'warning' {
  if (status === 'REPLACED') return 'warning'
  if (status === 'DISABLED') return 'info'
  return 'success'
}

/** 附件分类展示 */
export const MOLD_FILE_CATEGORY_LABELS: Record<string, string> = {
  DRAWING: '图纸',
  PHOTO: '照片',
  MANUAL: '手册',
  OTHER: '其他',
}
