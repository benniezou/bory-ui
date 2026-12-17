export type DormOptionValue = string | number

export interface DormOption {
  label: string
  value: DormOptionValue
}

export type DormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'datetime'
  | 'select'
  | 'bool'
  | 'json'
  | 'employee'
  | 'department'
  | 'location'
  | 'ref'

export interface DormFieldMeta {
  prop: string
  label: string
  type: DormFieldType
  refResource?: string
  options?: DormOption[]
  required?: boolean
  placeholder?: string
  hiddenInTable?: boolean
  defaultValue?: DormOptionValue
}

export interface DormActionConfig {
  key: string
  label: string
  path: string
  method?: 'post' | 'put' | 'get'
  permission?: string
  confirm?: string
  fields?: DormFieldMeta[]
  row?: boolean
  showResult?: boolean
  statusAction?: boolean
}

export interface DormReplaceConfig {
  label: string
  path: string
  parentField: string
  parentLabel: string
  parentRefResource?: string
  permission?: string
  itemFields: DormFieldMeta[]
  itemLabel?: string
  hasReason?: boolean
}

export interface DormResourceConfig {
  key: string
  title: string
  baseUrl: string
  permissionPrefix: string
  readonly?: boolean
  noCreate?: boolean
  noEdit?: boolean
  noDelete?: boolean
  allowStatusAction?: boolean
  statusField?: string
  statusOptions?: DormOption[]
  columns: string[]
  queryFields: string[]
  formFields: string[]
  fieldOverrides?: Record<string, Partial<DormFieldMeta>>
  actions?: DormActionConfig[]
  toolbarActions?: DormActionConfig[]
  replace?: DormReplaceConfig
}
