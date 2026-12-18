import type { BaseEntity, PageDomain } from '../../common'

/** 地点用途编码（与后端 SiteV2Constants.USAGES 一致；SYSTEM 仅用于系统顶级领域根） */
export type SiteUsageCode =
  | 'WAREHOUSE'
  | 'ZONE'
  | 'BIN'
  | 'PRODUCTION'
  | 'EQUIPMENT'
  | 'OFFICE'
  | 'MEETING'
  | 'TRAINING'
  | 'DORMITORY'
  | 'DUTY'
  | 'SAFETY'
  | 'IT_EQUIPMENT'
  | 'GENERAL'
  | 'SYSTEM'

/** 五大顶级领域编码（固定，由系统顶级根承载） */
export type SiteDomainCode = 'OFFICE' | 'WAREHOUSE' | 'DUTY' | 'DORMITORY' | 'PRODUCTION'

/** 地点物理结构类型 */
export type SiteLocationType =
  | 'BUILDING'
  | 'FLOOR'
  | 'AREA'
  | 'ROOM'
  | 'WORKSHOP'
  | 'LINE'
  | 'CELL'
  | 'STATION'
  | 'DOCK'
  | 'UTILITY'
  | 'WAREHOUSE'
  | 'ZONE'
  | 'BIN'
  | 'OTHER'

/** 地点状态（字典 erp_site_status） */
export type SiteStatusCode = 'ENABLED' | 'DISABLED'

/** 地点变更日志操作类型 */
export type SiteLogOperationType =
  | 'CREATE'
  | 'UPDATE'
  | 'MOVE'
  | 'ENABLE'
  | 'DISABLE'
  | 'DELETE'
  | 'USAGE_CHANGE'
  | 'MIGRATE'

/** 地点主档（表 site，后端 Long 序列化为字符串） */
export interface Site extends BaseEntity {
  /** 主键 */
  id?: string
  /** 地点编码（全局唯一，创建后不可变更） */
  siteCode?: string
  /** 地点名称 */
  siteName?: string
  /** 父节点ID，根节点为 '0' */
  parentId?: string
  /** 物化路径，格式如 /0/1/5/ */
  nodePath?: string
  /** 树层级：1厂区 2楼宇 3库区/产线/房间 4库位/工位/点位 */
  nodeLevel?: number
  /** 同级排序号 */
  sortOrder?: number
  /** 主要用途：字典 erp_site_usage；SYSTEM 仅用于系统顶级领域根 */
  primaryUsage?: SiteUsageCode
  /** 所属顶级领域（由顶级根继承，创建/移动不可跨领域） */
  domainCode?: SiteDomainCode
  /** 物理结构类型（受上级类型约束） */
  locationType?: SiteLocationType
  /** 是否可作为业务选择器候选项：1 是 0 否（系统根固定 0） */
  isSelectable?: number
  /** 二维码存储内容（手工录入，最多 32 字符） */
  qrContent?: string | null
  /** 经度（WGS84，可选） */
  longitude?: number | string | null
  /** 纬度（WGS84，可选） */
  latitude?: number | string | null
  /** 物理地址或位置描述 */
  address?: string
  /** 负责人 */
  managerName?: string
  /** 状态：字典 erp_site_status */
  status?: SiteStatusCode
  /** 删除标志：0存在 2删除 */
  delFlag?: string
}

/** 地点用途配置（表 site_usage） */
export interface SiteUsage extends BaseEntity {
  id?: string
  /** 地点ID */
  siteId?: string
  /** 用途编码：字典 erp_site_usage */
  usageCode?: SiteUsageCode
  /** 是否主要用途：1是 0否 */
  isPrimary?: number
  /** 主用途唯一守卫键（主用途固定 1，非主用途为递增正整数） */
  primaryGuard?: string
  /** 状态：字典 erp_site_status */
  status?: SiteStatusCode
  delFlag?: string
}

/** 地点树节点（详情/树接口出参，含用途与子节点） */
export interface SiteNode extends Site {
  /** 用途配置（详情接口填充） */
  usages?: SiteUsage[]
  /** 子节点（树接口填充） */
  children?: SiteNode[]
}

/** 地点新增/修改入参（对应后端 SiteFormDTO） */
export interface SiteForm {
  siteCode: string
  siteName: string
  parentId: string
  /** 新增顶级节点时必填；下级节点由后端从上级继承 */
  domainCode?: SiteDomainCode | ''
  sortOrder?: number
  primaryUsage: SiteUsageCode
  locationType?: SiteLocationType | ''
  qrContent?: string
  longitude?: number | null
  latitude?: number | null
  address?: string
  managerName?: string
  status?: SiteStatusCode
  remark?: string
}

/** 树节点移动入参（对应后端 SiteMoveDTO） */
export interface SiteMoveForm {
  siteId: string
  targetParentId: string
  sortOrder?: number
  reason?: string
}

/** 启停入参（对应后端 SiteStatusDTO） */
export interface SiteStatusForm {
  status: SiteStatusCode
  reason?: string
}

/** 用途保存入参（对应后端 SiteUsageDTO） */
export interface SiteUsageForm {
  id?: string
  siteId?: string
  usageCode: SiteUsageCode
  isPrimary: number
  status?: SiteStatusCode
  remark?: string
}

/** 地点变更审计日志（表 site_change_log，只追加不可变） */
export interface SiteChangeLog {
  id?: string
  siteId?: string
  siteCode?: string
  operationType?: SiteLogOperationType
  /** 变更前快照（JSON 字符串） */
  beforeSnapshot?: string
  /** 变更后快照（JSON 字符串） */
  afterSnapshot?: string
  /** 变更原因 */
  changeReason?: string
  /** 操作人 */
  operator?: string
  /** 操作时间 yyyy-MM-dd HH:mm:ss */
  operateTime?: string
}

/** 地点树查询参数 */
export interface SiteQueryParams {
  /** 编码/名称关键字（模糊） */
  keyword?: string
  /** 用途编码 */
  usageCode?: string
  /** 状态 */
  status?: string
  /** 顶级领域编码 */
  domainCode?: string
  /** 物理结构类型 */
  locationType?: string
}

/** 地点选择器查询参数 */
export interface SiteSelectableQuery {
  /** 用途编码 */
  usageCode?: string
  /** 是否只查启用地点，默认 true */
  onlyEnabled?: boolean
  /** 编码/名称关键字 */
  keyword?: string
  /** 父节点ID（下钻时传，返回其子树） */
  parentId?: string
  /** 顶级领域编码（推荐业务选择器显式传入） */
  domainCode?: string
  /** 物理类型白名单 */
  locationTypes?: string[]
  /** 是否排除系统顶级根与不可选节点，默认 true */
  excludeRoots?: boolean
}

/** 地点 V2 元数据单项 */
export interface SiteOptionMeta {
  code: string
  label: string
}

/** 领域元数据 */
export interface SiteDomainMeta extends SiteOptionMeta {
  code: SiteDomainCode
  rootCode: string
  allowedUsages: SiteUsageCode[]
}

/** 地点 V2 元数据（GET /site/meta，服务端单一事实源） */
export interface SiteMeta {
  domains: SiteDomainMeta[]
  usages: SiteOptionMeta[]
  locationTypes: SiteOptionMeta[]
  domainUsages: Record<SiteDomainCode, SiteUsageCode[]>
  childTypes: Record<SiteLocationType, SiteLocationType[]>
  systemRootUsage: string
}

/** 五大领域顶级根汇总（GET /site/domains） */
export interface SiteDomainSummary {
  domainCode: SiteDomainCode
  label: string
  rootId: string | null
  rootCode: string
  rootName: string | null
  totalCount: number
  enabledCount: number
  disabledCount: number
}

/** 地点结构化业务引用（GET /site/{id}/references） */
export interface SiteReferenceItem {
  module?: string
  tableName?: string
  label?: string
  count?: number
  description?: string
}

/** 变更日志分页查询参数 */
export interface SiteChangeLogQuery extends PageDomain {
  /** 当前页码 */
  pageNum?: number
  /** 每页条数 */
  pageSize?: number
}

/** 变更日志操作类型展示文案 */
export const SITE_LOG_OPERATION_LABELS: Record<string, string> = {
  CREATE: '新增地点',
  UPDATE: '编辑属性',
  MOVE: '树节点移动',
  ENABLE: '启用地点',
  DISABLE: '停用地点',
  DELETE: '删除地点',
  USAGE_CHANGE: '用途变更',
  MIGRATE: 'V2 数据迁移',
}

/** 变更日志操作类型标签色 */
export function siteLogTagType(op?: string): 'success' | 'warning' | 'danger' | 'info' {
  if (op === 'CREATE') return 'success'
  if (op === 'MOVE' || op === 'USAGE_CHANGE' || op === 'MIGRATE') return 'warning'
  if (op === 'DISABLE' || op === 'DELETE') return 'danger'
  return 'info'
}
