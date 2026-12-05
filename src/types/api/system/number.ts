import type { PageDomain } from "../common";

/** 业务编码规则分页查询参数 */
export interface NumberRuleQueryParams extends PageDomain {
  /** 规则标识 */
  ruleCode?: string;
  /** 规则名称 */
  ruleName?: string;
  /** 业务类型 */
  businessType?: string;
  /** 状态（0草稿 1启用 2停用） */
  status?: number;
}

/** 编码生成日志分页查询参数 */
export interface NumberLogQueryParams extends PageDomain {
  /** 业务类型 */
  businessType?: string;
  /** 规则标识 */
  ruleCode?: string;
  /** 业务编码 */
  businessCode?: string;
  /** 生成时间起（yyyy-MM-dd HH:mm:ss） */
  beginTime?: string;
  /** 生成时间止（yyyy-MM-dd HH:mm:ss） */
  endTime?: string;
}

/** 编码规则（sys_number_rule，同一 ruleCode 每个版本一行） */
export interface SysNumberRule {
  /** 规则主键（雪花 id 按字符串下发，避免 JS 精度丢失） */
  id?: string;
  /** 规则标识（业务侧取号用的键） */
  ruleCode?: string;
  /** 规则名称 */
  ruleName?: string;
  /** 业务类型，如 PURCHASE_ORDER */
  businessType?: string;
  /** 规则版本 */
  version?: number;
  /** 匹配优先级，数字越小优先级越高 */
  priority?: number;
  /** 适用条件 JSON 字符串：{"operator":"AND","conditions":[{"field":"purchaseType","operator":"EQ","value":"RAW"}]} */
  conditionConfig?: string | null;
  /** 重置周期 NEVER/DAILY/MONTHLY/YEARLY */
  resetType?: string;
  /** 流水范围 GLOBAL/COMPANY/SITE/CATEGORY/CUSTOM */
  sequenceScope?: string;
  /** 自定义流水范围字段 JSON：{"fields":["companyCode","purchaseType"]} */
  scopeFields?: string | null;
  /** 流水起始值 */
  sequenceStart?: number;
  /** 流水递增步长 */
  sequenceStep?: number;
  /** 流水号最小显示长度（不足补零） */
  sequenceLength?: number;
  /** 流水号最大值，null 不限 */
  sequenceMax?: number | null;
  /** 超长/超限处理 ERROR/EXPAND */
  overflowPolicy?: string;
  /** 生效时间，null 立即生效 */
  effectiveTime?: string | null;
  /** 失效时间，null 长期有效 */
  expireTime?: string | null;
  /** 状态（0草稿 1启用 2停用） */
  status?: number;
  /** 备注 */
  remark?: string;
  /** 创建者 */
  createBy?: string;
  /** 创建时间（BaseEntity 下发 gmtCreate） */
  gmtCreate?: string;
  /** 更新者 */
  updateBy?: string;
  /** 更新时间（BaseEntity 下发 gmtModified） */
  gmtModified?: string;
}

/** 规则片段（sys_number_rule_segment） */
export interface SysNumberRuleSegment {
  /** 片段主键（雪花 id 按字符串下发） */
  id?: string;
  /** 规则版本主键 */
  ruleId?: string;
  /** 片段标识（规则内唯一） */
  segmentCode?: string;
  /** 片段名称 */
  segmentName?: string;
  /** FIXED / SEPARATOR / DATE / COMPANY / SITE / DEPARTMENT / CATEGORY / FIELD / MAPPING / SEQUENCE */
  segmentType?: string;
  /** 固定文本或配置值（FIXED 文本 / SEPARATOR 分隔符） */
  segmentValue?: string | null;
  /** 业务字段标识 */
  sourceField?: string | null;
  /** 格式化表达式（DATE 日期格式） */
  formatPattern?: string | null;
  /** 映射字典 JSON：{"RAW":"RAW","EQUIPMENT":"EQP"} */
  mappingConfig?: string | null;
  /** 排列顺序（从 1 开始） */
  segmentOrder?: number;
  /** 是否启用（1启用 0停用） */
  enabled?: number;
  /** 备注 */
  remark?: string;
  /** 创建时间 */
  gmtCreate?: string;
}

/** 规则保存/校验请求体（rule + segments） */
export interface NumberRuleDesign {
  rule: SysNumberRule;
  segments: SysNumberRuleSegment[];
}

/** 规则详情响应：data 为规则本体，segments 由后端平铺在响应顶层 */
export interface NumberRuleSegments {
  segments?: SysNumberRuleSegment[];
}

/** 预览请求：设计器预览带 rule+segments；已保存规则预览只带 ruleCode */
export interface NumberPreviewRequest {
  ruleCode?: string;
  rule?: SysNumberRule;
  segments?: SysNumberRuleSegment[];
  context?: Record<string, unknown>;
}

/** 生成日志（sys_number_log） */
export interface SysNumberLog {
  /** 日志主键（雪花 id 按字符串下发） */
  id?: string;
  /** 使用的规则版本主键 */
  ruleId?: string;
  /** 规则标识 */
  ruleCode?: string;
  /** 规则版本 */
  ruleVersion?: number;
  /** 业务类型 */
  businessType?: string;
  /** 业务数据主键 */
  businessId?: string | null;
  /** 生成的业务编码 */
  businessCode?: string;
  /** 本次分配的流水号 */
  sequenceValue?: number | null;
  /** 流水范围键 */
  sequenceKey?: string | null;
  /** 流水周期键 */
  periodKey?: string | null;
  /** 生成时业务上下文快照 JSON */
  contextSnapshot?: string | null;
  /** 生成时间（实体下发的属性名为 gmtCreate） */
  gmtCreate?: string;
}

/** 业务字段目录项 */
export interface NumberFieldOption {
  /** 字段标识（context key） */
  field: string;
  /** 字段名称 */
  label: string;
  /** 说明 */
  description?: string;
  /** 是否可用于条件匹配（后端未下发时视为可用） */
  conditionField?: boolean;
  /** 是否可用于流水范围（后端未下发时视为可用） */
  scopeField?: boolean;
}

/** 目录枚举项（api 层统一归一化为 value/label） */
export interface NumberOption {
  /** 后端原始枚举 code（片段类型/状态等） */
  code?: string;
  /** 下拉绑定值 */
  value: string | number;
  /** 下拉显示名 */
  label: string;
  /** 说明 */
  description?: string;
}

/** 条件配置结构（前端组织 conditionConfig 时使用） */
export interface NumberCondition {
  field: string;
  operator: "EQ" | "NE" | "IN" | "NOT_IN" | "IS_NULL" | "NOT_NULL";
  /** 表单值；IN/NOT_IN 以英文逗号分隔，序列化时拆成数组 */
  value?: string;
}

export interface NumberConditionConfig {
  operator: "AND";
  conditions: NumberCondition[];
}

/** 生成统计结果（GET /system/number/log/statistics） */
export interface NumberLogStat {
  businessType?: string;
  ruleCode?: string;
  total: number;
  lastCreateTime?: string;
}

/** 规则状态常量（与后端 NumberRuleStatus 一致） */
export const RULE_STATUS = {
  DRAFT: 0,
  ENABLED: 1,
  DISABLED: 2
} as const;
