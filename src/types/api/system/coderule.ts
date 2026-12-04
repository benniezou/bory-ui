import type { PageDomain } from "../common";

/** 业务编码规则分页查询参数 */
export interface CodeRuleQueryParams extends PageDomain {
  /** 规则标识 */
  ruleCode?: string;
  /** 规则名称 */
  ruleName?: string;
  /** 状态（0正常 1停用） */
  status?: string;
}

/** 业务编码规则信息 */
export interface SysCodeRule {
  /** 规则主键（雪花 id 按字符串下发，19 位数字放进 JS Number 会丢精度） */
  id?: string;
  /** 规则标识（业务侧取号用的键） */
  ruleCode?: string;
  /** 规则名称 */
  ruleName?: string;
  /** 编码前缀 */
  prefix?: string;
  /** 日期段格式（如 yyyyMM、yyyyMMdd，留空则编码不带日期段） */
  dateFormat?: string;
  /** 流水位数 */
  sequenceLength?: number;
  /** 重置周期（NEVER/YEAR/MONTH/DAY） */
  resetType?: string;
  /** 状态（0正常 1停用） */
  status?: string;
  /** 创建时间 */
  gmtCreate?: string;
  /** 更新时间 */
  gmtModified?: string;
}
