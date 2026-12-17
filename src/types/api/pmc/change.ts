import type { PageDomain } from '../common'

/**
 * PMC 计划变更单（后端 /pmc/change，表 pmc_change_order + pmc_change_line）
 *
 * - 雪花 Long id（id/sourceDocId/bizId/changeId）后端 ToStringSerializer 输出为字符串，前端一律 string
 * - 状态机：auditStatus DRAFT→PENDING→APPROVED/REJECTED；仅 APPROVED 可生效，
 *   effectStatus PENDING/APPLIED/FAILED（REJECTED 单的 effectStatus 恒为 PENDING，可生效性以 auditStatus 为准）
 * - 日期时间后端 @JsonFormat yyyy-MM-dd HH:mm:ss；行上 old/new 值为规范化文本快照，直接展示
 */

/** 字段元数据（IPmcChangeService.ChangeFieldMeta，白名单与排除项共用形状） */
export interface PmcChangeFieldMeta {
  /** 字段名（实体属性名，如 planQty / planStartDate） */
  fieldName: string
  /** 中文名 */
  fieldLabel: string
  /** 值类型：DECIMAL/DATE/INTEGER/LONG/STRING（显式排除项为 EXCLUDED） */
  valueType: string
  /** 变更行里该字段的新值是否必填 */
  required?: boolean
  /** 取值范围中文说明（排除项时为排除原因） */
  valueRange?: string
}

/** 某个目标类型的字段清单（ChangeFieldGroup，/pmc/change/fields 返回单元） */
export interface PmcChangeFieldGroup {
  /** 被变更对象类型：MPS_LINE/SCHEDULE_TASK */
  bizType: string
  /** 类型中文名（服务端 bizLabel，前端不硬编码） */
  bizLabel: string
  /** 允许变更的字段白名单 */
  fields: PmcChangeFieldMeta[]
  /** 不允许变更的字段（含排除原因，供业务提示） */
  excludedFields: PmcChangeFieldMeta[]
}

/** 变更明细行（PmcChangeLineVO） */
export interface PmcChangeLine {
  id?: string
  changeId?: string
  /** 行号（10 步进，服务端重编） */
  lineNo?: number
  bizType?: string
  bizId?: string
  /** 被变更对象单号快照（如 MPS-202612-00001-L10） */
  bizNo?: string
  fieldName?: string
  fieldLabel?: string
  /** 变更前值（服务端读目标对象当前值生成的文本快照） */
  oldValue?: string
  /** 变更后值（规范化文本；DECIMAL scale6、DATE yyyy-MM-dd） */
  newValue?: string
  /** 是否已生效 */
  appliedFlag?: boolean
  applyTime?: string
  /** 生效结果（成功说明或失败原因） */
  applyResult?: string
  createBy?: string
  createTime?: string
}

/** 变更单头（PmcChangeOrderVO；详情接口额外挂 lines） */
export interface PmcChangeOrder {
  id?: string
  /** 变更单号（CHG-YYYYMM-XXXXX，编码中心 PMC_CHANGE 发号） */
  changeNo?: string
  /** 变更类型：字典 erp_pmc_change_type（MPS/SCHEDULE/QTY/DATE/CANCEL） */
  changeType?: string
  /** 被变更对象类型：MPS_LINE/SCHEDULE_TASK */
  sourceDocType?: string
  sourceDocId?: string
  /** 被变更对象单号快照 */
  sourceDocNo?: string
  changeReason?: string
  applyBy?: string
  applyTime?: string
  /** 审核状态：字典 erp_pmc_audit_status（DRAFT/PENDING/APPROVED/REJECTED） */
  auditStatus?: string
  auditBy?: string
  auditTime?: string
  auditRemark?: string
  /** 生效状态：字典 erp_pmc_effect_status（PENDING/APPLIED/FAILED） */
  effectStatus?: string
  effectTime?: string
  effectMessage?: string
  remark?: string
  createBy?: string
  gmtCreate?: string
  gmtModified?: string
  /** 明细行数（列表批量聚合回填，可能为空 → 展示 0） */
  lineCount?: number
  /** 明细行（仅详情接口返回） */
  lines?: PmcChangeLine[]
}

/** 列表查询参数（单号/来源单号模糊，类型/状态精确；changeType 后端当前未过滤，见页面注释） */
export interface PmcChangeOrderQuery extends PageDomain {
  changeNo?: string
  changeType?: string
  sourceDocType?: string
  auditStatus?: string
  effectStatus?: string
  sourceDocNo?: string
}

/** 变更行入参：只传字段名 + 新值文本，old 值与行号由服务端回填（PmcChangeSaveRequest.Line） */
export interface PmcChangeLineSave {
  fieldName: string
  newValue: string
}

/** 新建/修改入参（PmcChangeSaveRequest；一张单锁定一个目标对象） */
export interface PmcChangeSaveRequest {
  /** 修改必填，新建为空 */
  id?: string
  bizType: string
  bizId: string
  changeType: string
  /** 变更原因（必填，≤500 字） */
  changeReason: string
  remark?: string
  lines: PmcChangeLineSave[]
}

/** 审核入参（PmcChangeSaveRequest.AuditRequest；驳回必填意见由前端拦截） */
export interface PmcChangeAuditRequest {
  approved: boolean
  auditRemark?: string
}

/** 生效结果逐行（PmcChangeApplyResultVO.LineResult） */
export interface PmcChangeApplyLineResult {
  lineNo?: number
  fieldName?: string
  fieldLabel?: string
  appliedFlag?: boolean
  applyResult?: string
}

/** 生效执行结果（PmcChangeApplyResultVO；部分失败不回滚，头 FAILED 时可重试补失败行） */
export interface PmcChangeApplyResult {
  changeId?: string
  changeNo?: string
  /** 执行后的头生效状态：APPLIED/FAILED */
  effectStatus?: string
  /** 本次处理的明细行数（已生效行跳过，不计入） */
  totalLines?: number
  appliedCount?: number
  failedCount?: number
  effectMessage?: string
  lines?: PmcChangeApplyLineResult[]
}
