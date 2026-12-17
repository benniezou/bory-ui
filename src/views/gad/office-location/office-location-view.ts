import type {
  OfficeLocationBlocker,
  OfficeLocationStatus
} from '@/types/gad/office-location'

/**
 * 办公场所页面的展示型纯函数（GAD-FE-04.4.6）。
 *
 * 抽出来的目的只有一个：这些映射和格式化不依赖组件实例，
 * 可以在没有 @vue/test-utils 的环境里直接单测，避免把口径散落在模板表达式里。
 */

export type GadTagType = 'info' | 'success' | 'warning' | 'danger'

const STATUS_LABELS: Record<OfficeLocationStatus, string> = {
  DRAFT: '草稿',
  ACTIVE: '启用',
  SUSPENDED: '暂停',
  CLOSED: '关闭'
}

const STATUS_TAG_TYPES: Record<OfficeLocationStatus, GadTagType> = {
  DRAFT: 'info',
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  CLOSED: 'danger'
}

const ACTION_TAG_TYPES: Record<string, GadTagType> = {
  CREATED: 'info',
  UPDATED: 'info',
  ACTIVATED: 'success',
  SUSPENDED: 'warning',
  CLOSED: 'danger'
}

/** 状态中文名；未知状态原样返回，不猜一个「正常」糊过去 */
export function officeLocationStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STATUS_LABELS[status as OfficeLocationStatus] ?? status
}

export function officeLocationStatusTagType(status?: string | null): GadTagType {
  if (!status) return 'info'
  return STATUS_TAG_TYPES[status as OfficeLocationStatus] ?? 'info'
}

export function officeLocationActionTagType(actionType?: string | null): GadTagType {
  if (!actionType) return 'info'
  return ACTION_TAG_TYPES[actionType] ?? 'info'
}

/** 后端时间可能是 ISO 带 T/Z，统一成 yyyy-MM-dd HH:mm:ss 便于对齐表格列 */
export function formatOfficeLocationDateTime(value?: string | null): string {
  if (!value) return '—'
  return value.replace('T', ' ').replace(/(\+|Z).*$/, '').slice(0, 19)
}

/** 责任人：姓名优先，其次显式标注员工 ID，不伪造姓名 */
export function officeLocationResponsibleText(detail: {
  responsibleEmployeeName?: string
  responsibleEmployeeId?: string
}): string {
  if (detail.responsibleEmployeeName) return detail.responsibleEmployeeName
  if (detail.responsibleEmployeeId) return `员工 ${detail.responsibleEmployeeId}`
  return '—'
}

/** 阻止事项的关联单据展示：单号优先，其次主键，都没有给占位符 */
export function officeLocationBlockerRelatedText(blocker: OfficeLocationBlocker): string {
  if (blocker.relatedBusinessNo) return blocker.relatedBusinessNo
  if (blocker.relatedBusinessId) return blocker.relatedBusinessId
  return '—'
}

/** 是否展示「查看关联单据」入口：没有主键时不给死链 */
export function canOpenOfficeLocationBlockerRelated(blocker: OfficeLocationBlocker): boolean {
  return Boolean(blocker.relatedBusinessId)
}

/** 阻止事项一句话摘要，用于 action 结果消息旁的补充说明 */
export function officeLocationBlockerSummary(blockers: OfficeLocationBlocker[]): string {
  if (blockers.length === 0) return ''
  const total = blockers.reduce((sum, item) => sum + (item.count ?? 1), 0)
  return `${blockers.length} 类阻止事项，共 ${total} 条待处理业务`
}

/** 电话校验：手机号或带区号固话；空值放行，必填由表单规则决定 */
export function isValidOfficeLocationPhone(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === '') return true
  return /^1[3-9]\d{9}$/.test(trimmed) || /^0\d{2,3}-\d{7,8}$/.test(trimmed)
}

/** 日期校验：只接受 yyyy-MM-dd，空值放行 */
export function isValidOfficeLocationDate(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === '') return true
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
}
