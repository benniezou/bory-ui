import request from '@/utils/request'
import type {
  AjaxResult,
  NumberFieldOption,
  NumberLogQueryParams,
  NumberLogStat,
  NumberOption,
  NumberPreviewRequest,
  NumberRuleDesign,
  NumberRuleQueryParams,
  NumberRuleSegments,
  SysNumberLog,
  SysNumberRule,
  SysNumberRuleSegment,
  TableDataInfo
} from '@/types'

// ---------------------------------------------------------------------------
// 目录枚举显示名补全
// 后端目录接口只下发 code（reset-types / sequence-scopes 无 label，rule-statuses 只有英文
// name），前端按 code 补中文显示名；未识别的 code 原样透出，保证后端新增枚举不会被前端吞掉。
// ---------------------------------------------------------------------------
const RESET_TYPE_LABELS: Record<string, string> = {
  NEVER: '不重置',
  DAILY: '按日',
  MONTHLY: '按月',
  YEARLY: '按年'
}

const SEQUENCE_SCOPE_LABELS: Record<string, string> = {
  GLOBAL: '全局',
  COMPANY: '按公司',
  SITE: '按工厂/仓库',
  CATEGORY: '按分类',
  CUSTOM: '自定义'
}

const RULE_STATUS_LABELS: Record<string, string> = {
  '0': '草稿',
  '1': '启用',
  '2': '停用'
}

/** 把后端目录行统一整理成 { code, value, label } */
function toOptions(rows: any[], labels: Record<string, string>, pickValue: (row: any) => string | number): NumberOption[] {
  return (rows || []).map(row => {
    const value = pickValue(row)
    return {
      code: typeof value === 'string' ? value : row.code,
      value,
      label: row.label || labels[String(value)] || row.name || String(value),
      description: row.description
    }
  })
}

function withData(res: AjaxResult, data: NumberOption[]): AjaxResult<NumberOption[]> {
  return { ...res, data }
}

// ---------------------------------------------------------------------------
// 规则管理
// ---------------------------------------------------------------------------

/** 规则分页列表 */
export function listRule(query: NumberRuleQueryParams): Promise<TableDataInfo<SysNumberRule[]>> {
  return request({
    url: '/system/number/rule/list',
    method: 'get',
    params: query
  })
}

/** 规则详情（data 为规则本体，segments 在响应顶层） */
export function getRule(id: string): Promise<AjaxResult<SysNumberRule> & NumberRuleSegments> {
  return request({
    url: `/system/number/rule/${id}`,
    method: 'get'
  })
}

/** 某规则标识的全部版本 */
export function listVersions(ruleCode: string): Promise<AjaxResult<SysNumberRule[]>> {
  return request({
    url: `/system/number/rule/versions/${ruleCode}`,
    method: 'get'
  })
}

/** 规则版本的片段组合 */
export function listSegments(ruleId: string): Promise<AjaxResult<SysNumberRuleSegment[]>> {
  return request({
    url: `/system/number/rule/segments/${ruleId}`,
    method: 'get'
  })
}

/** 新增规则草稿 */
export function addRule(data: NumberRuleDesign): Promise<AjaxResult> {
  return request({
    url: '/system/number/rule',
    method: 'post',
    data
  })
}

/** 修改草稿（仅 status=0） */
export function updateRule(data: NumberRuleDesign): Promise<AjaxResult> {
  return request({
    url: '/system/number/rule',
    method: 'put',
    data
  })
}

/** 删除草稿（逻辑删除） */
export function delRule(id: string): Promise<AjaxResult> {
  return request({
    url: `/system/number/rule/${id}`,
    method: 'delete'
  })
}

/** 复制为下一版本草稿，返回新规则 id */
export function copyRule(id: string): Promise<AjaxResult<string>> {
  return request({
    url: `/system/number/rule/copy/${id}`,
    method: 'post'
  })
}

/** 校验规则（不落库） */
export function validateRule(data: NumberRuleDesign): Promise<AjaxResult> {
  return request({
    url: '/system/number/rule/validate',
    method: 'post',
    data
  })
}

/** 编码预览（不消耗流水；结果在 res.msg；设计器实时调用，需绕过防重复提交拦截） */
export function previewNumber(data: NumberPreviewRequest): Promise<AjaxResult> {
  return request({
    url: '/system/number/rule/preview',
    method: 'post',
    data,
    headers: { repeatSubmit: false, noDuplicateSubmit: false }
  })
}

/** 发布草稿（启用并停用同标识旧版本） */
export function publishRule(id: string): Promise<AjaxResult> {
  return request({
    url: `/system/number/rule/publish/${id}`,
    method: 'post'
  })
}

/** 停用启用中的规则版本 */
export function disableRule(id: string): Promise<AjaxResult> {
  return request({
    url: `/system/number/rule/disable/${id}`,
    method: 'post'
  })
}

// ---------------------------------------------------------------------------
// 生成日志
// ---------------------------------------------------------------------------

/** 日志分页 */
export function listLog(query: NumberLogQueryParams): Promise<TableDataInfo<SysNumberLog[]>> {
  return request({
    url: '/system/number/log/list',
    method: 'get',
    params: query
  })
}

/** 日志详情 */
export function getLog(id: string): Promise<AjaxResult<SysNumberLog>> {
  return request({
    url: `/system/number/log/${id}`,
    method: 'get'
  })
}

/** 按业务类型 + 业务主键查编码历史 */
export function listLogByBusiness(businessType: string, businessId: string): Promise<AjaxResult<SysNumberLog[]>> {
  return request({
    url: `/system/number/log/business/${businessType}/${businessId}`,
    method: 'get'
  })
}

/** 生成量统计 */
export function getLogStatistics(params?: { beginTime?: string; endTime?: string }): Promise<AjaxResult<NumberLogStat[]>> {
  return request({
    url: '/system/number/log/statistics',
    method: 'get',
    params
  })
}

// ---------------------------------------------------------------------------
// 字段目录与枚举（只读，前端所有下拉的唯一来源）
// ---------------------------------------------------------------------------

/** 某业务类型可用字段 */
export function listFields(businessType?: string): Promise<AjaxResult<NumberFieldOption[]>> {
  return request({
    url: '/system/number/field/list',
    method: 'get',
    params: { businessType }
  })
}

/** 已注册字段的业务类型（后端下发字符串数组，这里统一成下拉选项） */
export function listBusinessTypes(): Promise<AjaxResult<NumberOption[]>> {
  return request({
    url: '/system/number/field/business',
    method: 'get'
  }).then((res: AjaxResult<string[] | NumberOption[]>) => {
    const rows = res.data || []
    const options = rows.map(item => (typeof item === 'string' ? { value: item, label: item } : item))
    return withData(res, options)
  })
}

/** 片段类型目录 */
export function getSegmentTypes(): Promise<AjaxResult<NumberOption[]>> {
  return request({
    url: '/system/number/field/segment-types',
    method: 'get'
  }).then((res: AjaxResult) => withData(res, toOptions(res.data, {}, row => row.code)))
}

/** 推荐日期格式目录 */
export function getDateFormats(): Promise<AjaxResult<NumberOption[]>> {
  return request({
    url: '/system/number/field/date-formats',
    method: 'get'
  }).then((res: AjaxResult) => withData(res, toOptions(res.data, {}, row => row.value)))
}

/** 重置周期目录 */
export function getResetTypes(): Promise<AjaxResult<NumberOption[]>> {
  return request({
    url: '/system/number/field/reset-types',
    method: 'get'
  }).then((res: AjaxResult) => withData(res, toOptions(res.data, RESET_TYPE_LABELS, row => row.code)))
}

/** 流水范围目录 */
export function getSequenceScopes(): Promise<AjaxResult<NumberOption[]>> {
  return request({
    url: '/system/number/field/sequence-scopes',
    method: 'get'
  }).then((res: AjaxResult) => withData(res, toOptions(res.data, SEQUENCE_SCOPE_LABELS, row => row.code)))
}

/** 规则状态目录（后端 code 为 0/1/2，name 为英文枚举名） */
export function getRuleStatuses(): Promise<AjaxResult<NumberOption[]>> {
  return request({
    url: '/system/number/field/rule-statuses',
    method: 'get'
  }).then((res: AjaxResult) => withData(res, toOptions(res.data, RULE_STATUS_LABELS, row => Number(row.code))))
}
