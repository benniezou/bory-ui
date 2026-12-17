import type { TagType } from '@/utils/gad/common/display'

export type ConfigValueType = 'STRING' | 'NUMBER' | 'BOOLEAN' | 'JSON'

export interface ServiceConfigQuery {
  companyId: string
  pageNum: number
  pageSize: number
  configGroup?: string
  configKey?: string
  isEnabled?: number
}

export interface ServiceConfigVO {
  id: string
  companyId: string
  configGroup: string
  configKey: string
  configName: string
  configValue?: string | null
  valueType?: ConfigValueType | string | null
  description?: string | null
  isEnabled?: number | null
  versionNo?: number | null
  effectiveAt?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface ServiceConfigHistoryVO {
  id: string
  companyId?: string | null
  configId?: string | null
  versionNo?: number | null
  beforeValue?: string | null
  afterValue?: string | null
  changeReason?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  reviewerId?: string | null
  reviewedAt?: string | null
  reviewResult?: string | null
  reviewComment?: string | null
  createdAt?: string | null
}

export interface ServiceConfigUpsertPayload {
  id?: string | number
  companyId: string
  configGroup?: string
  configKey?: string
  configName: string
  configValue: string
  valueType?: ConfigValueType
  description?: string | null
  isEnabled?: number
  effectiveAt?: string | null
  changeReason?: string | null
}

export const SERVICE_CONFIG_VALUE_TYPES: ConfigValueType[] = ['STRING', 'NUMBER', 'BOOLEAN', 'JSON']

export const SERVICE_CONFIG_VALUE_TYPE_LABELS: Record<ConfigValueType, string> = {
  STRING: 'STRING',
  NUMBER: 'NUMBER',
  BOOLEAN: 'BOOLEAN',
  JSON: 'JSON'
}

export const SERVICE_CONFIG_VALUE_TYPE_OPTIONS: Array<{ value: ConfigValueType; label: string }> = [
  { value: 'STRING', label: 'STRING（字符串）' },
  { value: 'NUMBER', label: 'NUMBER（数字）' },
  { value: 'BOOLEAN', label: 'BOOLEAN（布尔）' },
  { value: 'JSON', label: 'JSON（对象/数组）' }
]

export function configValueTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return value
}

export function isConfigEnabled(value?: number | null): boolean {
  return value === 1
}

export function configEnabledLabel(value?: number | null): string {
  return isConfigEnabled(value) ? '启用' : '停用'
}

export function configEnabledTagType(value?: number | null): TagType {
  return isConfigEnabled(value) ? 'success' : 'info'
}

/**
 * 配置值列是 MySQL JSON；解析成功时按 JSON 美化展示，否则原样返回。
 */
export function formatConfigValue(value?: string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}
