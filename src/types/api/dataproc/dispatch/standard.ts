import type { BaseEntity, PageDomain } from "../../common";

/** 数据标准 · 表登记 */
export interface DispatchSourceTable extends BaseEntity {
  id?: number;
  /** 数据源ID(dispatch_source.id) */
  sourceId?: number;
  /** 目标数据源ID */
  targetSourceId?: number;
  /** 数据组ID */
  groupId?: number;
  /** 数据标准项ID(三级树第二级 dispatch_data_standard.id) */
  stdId?: number;
  /** 源表名 */
  code?: string;
  /** 表显示名称 */
  name?: string;
  /** 表备注 */
  tableComment?: string;
  /** 源数据库 */
  sourceDatabase?: string;
  /** 目标表名 */
  targetTable?: string;
  /** 主键列 */
  pkColumn?: string;
  /** 是否启用同步(0否/1是) */
  syncEnabled?: number;
  /** 同步方向(I入/O出/B双向) */
  syncDirection?: string;
  /** 同步周期(cron) */
  syncCron?: string;
  /** 过滤条件 */
  whereCondition?: string;
  /** 最后同步时间 */
  lastSyncTime?: string;
  /** 数据源名称(联查) */
  sourceName?: string;
  /** 联合搜索关键字 */
  keyword?: string;
  /** 列信息列表 */
  columns?: DispatchSourceColumn[];
  createUser?: { nickName?: string };
  updateUser?: { nickName?: string };
}

/** 表登记查询参数 */
export interface SourceTableQueryParams extends PageDomain {
  sourceId?: number;
  groupId?: number;
  code?: string;
  name?: string;
  targetTable?: string;
  sourceDatabase?: string;
  keyword?: string;
  syncDirection?: string;
  syncEnabled?: number;
}

/** 数据标准 · 字段登记 */
export interface DispatchSourceColumn extends BaseEntity {
  id?: number;
  /** 数据源表ID */
  tableId?: number;
  /** 源列名 */
  code?: string;
  /** 列显示名称 */
  name?: string;
  /** 列备注 */
  columnComment?: string;
  /** 源数据类型 */
  sourceType?: string;
  /** 数据长度 */
  dataLength?: number;
  /** 目标列名 */
  targetColumn?: string;
  /** 目标数据类型 */
  targetType?: string;
  /** 转换表达式 */
  transformExpr?: string;
  /** 默认值 */
  defaultValue?: string;
  /** 是否主键列(0否/1是) */
  isPk?: number;
  /** 是否必填(0否/1是) */
  isRequired?: number;
  /** 是否启用(0否/1是) */
  isEnabled?: number;
  /** 排序号 */
  sortOrder?: number;
  /** 联合搜索关键字 */
  keyword?: string;
  createUser?: { nickName?: string };
  updateUser?: { nickName?: string };
}

/** 字段登记查询参数 */
export interface SourceColumnQueryParams extends PageDomain {
  tableId?: number;
  code?: string;
  targetColumn?: string;
  sourceType?: string;
  targetType?: string;
  keyword?: string;
  isPk?: number;
  isEnabled?: number;
}

/** 数据标准 · 标准项（三级树第二级） */
export interface DispatchStandard extends BaseEntity {
  /** 主键ID */
  id?: number;
  /** 标准项名称（树节点显示） */
  name?: string;
  /** 关联数据源ID(dispatch_source.id) */
  sourceId?: number;
  /** 数据源类型(MYSQL/ORACLE/SQLSERVER...) */
  sourceType?: string;
  /** 数据库/模式名 */
  dbSchema?: string;
  /** 状态(0正常 1停用) */
  status?: string;
  /** 排序号 */
  sortOrder?: number;
  /** 数据源名称（联查） */
  sourceName?: string;
  /** 数据源编码（联查） */
  sourceCode?: string;
  /** 下属表列表（树展开时填充） */
  tables?: DispatchSourceTable[];
}

/** 标准项查询参数 */
export interface StandardItemQueryParams extends PageDomain {
  name?: string;
  sourceId?: number;
  sourceType?: string;
  status?: string;
}
