import type { TagType } from '@/utils/gad/common/display'

export type RoleStatus = 'ACTIVE' | 'DISABLED'
export type RoleSourceType = 'GAD' | 'HRM_POSITION'
export type RoleScopeLevel = 'L0' | 'L1' | 'L2' | 'L3' | 'L4'
export type RoleScopeMode = 'ALL' | 'ASSIGNED' | 'SELF'

export interface RoleQuery {
  pageNum: number
  pageSize: number
  roleCode?: string
  roleName?: string
  roleCategory?: string
  sourceType?: string
  status?: string
}

export interface RoleVO {
  id: string
  roleCode: string
  roleName: string
  roleCategory?: string | null
  description?: string | null
  sourceType?: RoleSourceType | string | null
  sourceId?: string | null
  isSystem?: number | null
  status?: RoleStatus | string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface RolePermissionVO {
  id: string
  roleId: string
  permissionCode: string
  permissionName?: string | null
  domainCode: string
  functionCode: string
  actionCode: string
  createdBy?: string | null
  createdAt?: string | null
}

export interface RoleDataScopeVO {
  id: string
  roleId: string
  domainCode: string
  scopeLevel: RoleScopeLevel | string
  scopeMode: RoleScopeMode | string
  scopeConfig?: string | null
  isEnabled?: number | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface RoleDetailVO {
  role: RoleVO
  permissions: RolePermissionVO[]
  dataScopes: RoleDataScopeVO[]
}

export interface RoleCreatePayload {
  companyId: string
  roleCode: string
  roleName: string
  roleCategory?: string | null
  description?: string | null
  sourceType?: RoleSourceType
  sourceId?: string | null
}

export interface RoleUpdatePayload {
  companyId: string
  roleName: string
  roleCategory?: string | null
  description?: string | null
}

export interface RolePermissionItemPayload {
  domainCode: string
  functionCode: string
  actionCode: string
  permissionCode: string
  permissionName?: string | null
}

export interface RolePermissionAssignPayload {
  items: RolePermissionItemPayload[]
}

export interface RoleDataScopePayload {
  domainCode: string
  scopeLevel: RoleScopeLevel
  scopeMode?: RoleScopeMode
  scopeConfig?: string | null
}

export const ROLE_STATUS_OPTIONS: Array<{ value: RoleStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'DISABLED', label: '停用' }
]

export const ROLE_SOURCE_TYPE_OPTIONS: Array<{ value: RoleSourceType; label: string }> = [
  { value: 'GAD', label: 'GAD 自建' },
  { value: 'HRM_POSITION', label: 'HRM 岗位来源' }
]

export const ROLE_SCOPE_LEVEL_OPTIONS: Array<{
  value: RoleScopeLevel
  label: string
  description: string
}> = [
  { value: 'L0', label: 'L0（集团）', description: '集团级数据范围' },
  { value: 'L1', label: 'L1（公司）', description: '公司级数据范围' },
  { value: 'L2', label: 'L2（工厂）', description: '工厂级数据范围' },
  { value: 'L3', label: 'L3（部门）', description: '部门级数据范围' },
  { value: 'L4', label: 'L4（本人）', description: '仅本人数据' }
]

export const ROLE_SCOPE_MODE_OPTIONS: Array<{
  value: RoleScopeMode
  label: string
  description: string
}> = [
  { value: 'ALL', label: 'ALL（全部）', description: '范围内全部数据可见' },
  { value: 'ASSIGNED', label: 'ASSIGNED（指定）', description: '仅授权对象标识可见' },
  { value: 'SELF', label: 'SELF（本人）', description: '仅本人数据可见' }
]

/** 权限编码格式：gad:<域>:<功能>:<动作>，与后端 RolePermissionPattern 一致 */
export const ROLE_PERMISSION_CODE_PATTERN = /^gad:[a-z0-9-]+:[a-z0-9-]+:[a-z0-9:-]+$/

export function isSystemRole(isSystem?: number | null): boolean {
  return isSystem === 1
}

export function roleStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return value === 'ACTIVE' ? '启用' : value === 'DISABLED' ? '停用' : value
}

export function roleStatusTagType(value?: string | null): TagType {
  return value === 'ACTIVE' ? 'success' : 'info'
}

export function sourceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'GAD') return 'GAD 自建'
  if (value === 'HRM_POSITION') return 'HRM 岗位来源'
  return value
}

export function scopeLevelLabel(value?: string | null): string {
  if (!value) return '—'
  const found = ROLE_SCOPE_LEVEL_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function scopeModeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = ROLE_SCOPE_MODE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}
