import type { BaseEntity, PageDomain } from "../../common";

/** 运行日志 · 调度批次(dispatch_run_log) */
export interface DispatchLog extends BaseEntity {
  id?: number;
  /** 调度配置ID */
  dispatchId?: number;
  /** 调度名称 */
  dispatchName?: string;
  /** 源数据源 */
  sourceName?: string;
  /** 目标数据源 */
  targetName?: string;
  /** 目标表 */
  targetTable?: string;
  /** 操作类型 */
  operationType?: string;
  /** 成功行数 */
  successCount?: number;
  /** 失败行数 */
  failCount?: number;
  /** 总行数 */
  totalCount?: number;
  /** 状态(0成功/1失败/2运行中/3已取消) */
  status?: string;
  /** 本批从源端实际读取行数 */
  rowsRead?: number;
  /** 提交批次数 */
  batchCount?: number;
  /** 本次同步起点(增量水位) */
  wmFrom?: string;
  /** 本次同步到的位置(增量水位) */
  wmTo?: string;
  /** 执行阶段(PREPARING/READING/WRITING/DONE/CANCELED/FAILED) */
  phase?: string;
  /** 错误信息 */
  errorMsg?: string;
  /** 执行耗时(ms) */
  executeTime?: number;
  /** 开始时间 */
  startTime?: string;
  /** 结束时间 */
  endTime?: string;
}

/** 调度批次日志查询参数 */
export interface RunLogQueryParams extends PageDomain {
  dispatchId?: number;
  dispatchName?: string;
  status?: string;
}
