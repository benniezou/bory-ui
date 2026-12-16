import type { PageDomain } from "../../common";

/** 公司信息配置分页查询参数 */
export interface ApiCorpQueryParams extends PageDomain {
  /** 公司名称 */
  corpName?: string;
  /** 三方平台企业标识 */
  corpId?: string;
  /** API基础地址 */
  baseUrl?: string;
  /** 接口类型 */
  apiType?: string;
}

/** 公司信息配置信息（后端 AuthCorp） */
export interface ApiCorp {
  /** 主键ID（后端 ToStringSerializer，JSON 为字符串） */
  id?: number | string;
  /** 公司名称 */
  corpName?: string;
  /** 三方平台企业标识 */
  corpId?: string;
  /** API基础地址 */
  baseUrl?: string;
  /** 接口类型 */
  apiType?: string;
  /** 创建人 */
  createBy?: number;
  /** 创建时间 */
  gmtCreate?: string;
  /** 更新人 */
  updateBy?: number;
  /** 更新时间 */
  gmtModified?: string;
  /** 逻辑删除：0-正常 1-已删除 */
  deleted?: number;
  /** 创建人名称（列表接口填充，非数据库字段） */
  createByName?: string;
  /** 更新人名称（列表接口填充，非数据库字段） */
  updateByName?: string;
}
