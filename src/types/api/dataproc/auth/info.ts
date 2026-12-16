import type { PageDomain } from "../../common";
import type { ApiCorp } from "./corp";

/** 应用信息配置分页查询参数 */
export interface ApiAppQueryParams extends PageDomain {
  /** 应用名称 */
  appName?: string;
  /** 应用Key */
  appKey?: string;
  /** 应用Secret */
  appSecret?: string;
  /** 密钥版本号 */
  secretVersion?: number;
  /** 加密方式 */
  encryptType?: string;
  /** 扩展认证 */
  authConfig?: string;
  /** 所属公司 */
  corpId?: number | string;
}

/** 应用信息配置信息（后端 AuthInfo） */
export interface ApiApp {
  /** 主键ID（后端 ToStringSerializer，JSON 为字符串） */
  id?: number | string;
  /** 应用名称 */
  appName?: string;
  /** 应用Key */
  appKey?: string;
  /** 应用Secret */
  appSecret?: string;
  /** 密钥版本号 */
  secretVersion?: number;
  /** 加密方式 */
  encryptType?: string;
  /** 扩展认证 */
  authConfig?: string;
  /** 所属公司ID（后端 ToStringSerializer，JSON 为字符串） */
  corpId?: number | string;
  /** 所属公司信息（列表接口填充，非数据库字段） */
  corp?: ApiCorp;
  /** 备注 */
  remark?: string;
  /** 创建人（后端 BaseEntity，String 类型的用户名） */
  createBy?: string;
  /** 创建时间 */
  gmtCreate?: string;
  /** 更新人（后端 BaseEntity，String 类型的用户名） */
  updateBy?: string;
  /** 更新时间 */
  gmtModified?: string;
  /** 逻辑删除：0-正常 1-已删除 */
  deleted?: number;
}
