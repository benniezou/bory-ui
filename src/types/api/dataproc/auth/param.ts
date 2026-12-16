import type { PageDomain, BaseEntity } from "../../common";

/** 接口参数配置分页查询参数 */
export interface ApiParamQueryParams extends PageDomain {
  /** 接口配置ID（关联api_config.id） */
  apiId?: number;
  /** 参数名称 */
  paramName?: string;
  /** 参数位置 */
  paramLocation?: string;
  /** 默认参数值 */
  defaultValue?: string;
  /** 参数类型 */
  paramType?: string;
  /** 排序号 */
  sortOrder?: number;
  /** 是否必填 */
  required?: number;
}

/** 接口参数配置信息 */
export interface ApiParam extends BaseEntity {
  /** 主键ID */
  id?: number;
  /** 接口配置ID（关联api_config.id） */
  apiId?: number;
  /** 参数名称 */
  paramName?: string;
  /** 参数位置 */
  paramLocation?: string;
  /** 默认参数值 */
  defaultValue?: string;
  /** 参数类型 */
  paramType?: string;
  /** 排序号 */
  sortOrder?: number;
  /** 是否必填 */
  required?: number;
  /** 逻辑删除：0-正常 1-已删除 */
  deleted?: number;
}
