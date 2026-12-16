import type { PageDomain } from "../../common";
import type { ApiParam } from "./param";
import type { ApiApp } from "./info";

/** 接口定义分页查询参数 */
export interface DefinitionQueryParams extends PageDomain {
  /** 接口名称 */
  apiName?: string;
  /** 所属应用ID */
  appId?: number | string;
  /** 相对路径 */
  apiUrl?: string;
  /** 请求方式 */
  requestMethod?: string;
  /** 是否启用（后端为 String） */
  status?: string;
}

/** 接口定义信息（后端 AuthDefinition） */
export interface Definition {
  /** 主键ID（后端 ToStringSerializer，JSON 为字符串） */
  id?: number | string;
  /** 接口名称 */
  apiName?: string;
  /** 所属应用ID（后端 ToStringSerializer，JSON 为字符串） */
  appId?: number | string;
  /** 相对路径 */
  apiUrl?: string;
  /** 请求方式 */
  requestMethod?: string;
  /** 是否启用 */
  status?: string;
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
  /** 接口参数信息 */
  apiParamList?: ApiParam[];
  /** 所属应用信息（列表接口填充，非数据库字段） */
  app?: ApiApp;
}


