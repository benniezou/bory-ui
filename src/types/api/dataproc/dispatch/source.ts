import type { BaseEntity, PageDomain } from "../../common";

/** 数据源(数据管理) */
export interface DispatchSource extends BaseEntity {
  /** 主键ID */
  id?: number;
  /** 数据源编码(业务主键) */
  code?: string;
  /** 数据源名称 */
  name?: string;
  /** 数据源分类 */
  sourceCategory?: string;
  /** 数据库类型 */
  dbType?: string;
  /** 主机地址 */
  host?: string;
  /** 端口号 */
  port?: number;
  /** 用户名 */
  userName?: string;
  /** 密码(加密存储，界面不回显) */
  password?: string;
  /** 完整JDBC连接串 */
  jdbcUrl?: string;
  /** SQL Server链接服务器名 */
  dbLinkName?: string;
  /** 默认数据库/模式名 */
  databaseName?: string;
  /** 连接参数(JSON) */
  connectParams?: string;
  /** 状态 */
  status?: string;
  /** 最近测试连接时间 */
  lastTestTime?: string;
  /** 最近测试结果 */
  lastTestResult?: string;
  /** 最近测试返回信息 */
  lastTestMsg?: string;
  /** 最近心跳成功时间 */
  heartbeatTime?: string;
  /** 创建人信息 */
  createUser?: { nickName?: string };
  /** 更新人信息 */
  updateUser?: { nickName?: string };
}

/** 数据源查询参数 */
export interface SourceQueryParams extends PageDomain {
  code?: string;
  name?: string;
  sourceCategory?: string;
  dbType?: string;
  status?: string;
}

/** 远程数据库表信息 */
export interface RemoteTableInfo {
  tableName: string;
  tableType?: string;
  remarks?: string;
}

/** 远程数据库列信息 */
export interface RemoteColumnInfo {
  columnName: string;
  dataType: string;
  typeName: string;
  columnSize?: number;
  decimalDigits?: number;
  nullable?: boolean;
  remarks?: string;
  isPk?: boolean;
  ordinalPosition?: number;
}
