import type { PageDomain } from "../../common";

/** 看板信息配置分页查询参数 */
export interface DashboardQueryParams extends PageDomain {
  /** 公司ID */
  companyId?: number | string;
  /** 工厂ID */
  factoryId?: number | string;
  /** 工厂编码 */
  plantCode?: string;
  /** 看板编码 */
  code?: string;
  /** 看板名称 */
  name?: string;
  /** 状态：0-正常，1-停用 */
  status?: string;
}

/**
 * 看板信息配置信息（后端 Dashboard，对应 auth_dashboard）
 * 后端实体未继承 BaseEntity，审计字段为 createBy/updateBy(Long) + gmtCreate/gmtModified，
 * 并含创建人/更新人姓名快照 createName/updateName。
 */
export interface Dashboard {
  /** 主键ID（后端 ToStringSerializer，JSON 为字符串） */
  id?: number | string;
  /** 公司ID（后端 ToStringSerializer，JSON 为字符串） */
  companyId?: number | string;
  /** 工厂ID（后端 ToStringSerializer，JSON 为字符串） */
  factoryId?: number | string;
  /** 工厂编码 */
  plantCode?: string;
  /** 看板编码（人工登记，活行唯一） */
  code?: string;
  /** 看板名称 */
  name?: string;
  /** IP地址 */
  ipAddress?: string;
  /** MAC地址 */
  macAddress?: string;
  /** 首次链接地址 */
  firstLinkUrl?: string;
  /** 状态：0-正常，1-停用 */
  status?: string;
  /** 排序号 */
  sortOrder?: number;
  /** 备注 */
  remark?: string;
  /** 创建人ID */
  createBy?: number;
  /** 创建人姓名（快照） */
  createName?: string;
  /** 创建时间 */
  gmtCreate?: string;
  /** 更新人ID */
  updateBy?: number;
  /** 更新人姓名（快照） */
  updateName?: string;
  /** 更新时间 */
  gmtModified?: string;
  /** 逻辑删除：0-正常 1-已删除 */
  deleted?: number;
  /** 乐观锁版本号 */
  version?: number;
  /**
   * 前端遗留字段：后端 Dashboard 实体与 auth_dashboard 表均无此列，
   * 提交/回显均不生效，待后端支持或前端移除该功能。
   */
  definitionIds?: Array<number | string>;
}