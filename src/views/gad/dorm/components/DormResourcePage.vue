<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'

import DormFieldControl from './DormFieldControl.vue'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import {
  DORM_RESOURCES,
  DORM_RESOURCE_LIST,
  resolveDormField,
  resolveDormFields
} from '@/types/gad/dorm/resources'
import type {
  DormActionConfig,
  DormFieldMeta,
  DormOption,
  DormResourceConfig
} from '@/types/gad/dorm/resource'
import {
  createDormRow,
  deleteDormRow,
  getDormRow,
  invokeDormAction,
  listDormRows,
  replaceDormChildren,
  updateDormRow,
  upsertDormStatus
} from '@/api/gad/dorm/common'
import type { DormRow } from '@/api/gad/dorm/common'
import { createDormRefResolver } from '@/api/gad/dorm/refs'
import type { DormRefResolver } from '@/api/gad/dorm/refs'

const props = defineProps<{ resourceKey: string }>()

const resource = computed<DormResourceConfig>(
  () => DORM_RESOURCES[props.resourceKey] ?? DORM_RESOURCE_LIST[0]
)

const queryFields = computed<DormFieldMeta[]>(() =>
  resolveDormFields(resource.value.queryFields, resource.value.fieldOverrides)
)
const formFields = computed<DormFieldMeta[]>(() =>
  resolveDormFields(resource.value.formFields, resource.value.fieldOverrides)
)
const columns = computed<DormFieldMeta[]>(() =>
  resolveDormFields(resource.value.columns, resource.value.fieldOverrides)
)
const replaceFields = computed<DormFieldMeta[]>(() => resource.value.replace?.itemFields ?? [])

const rowActions = computed<DormActionConfig[]>(() =>
  (resource.value.actions ?? []).filter((action: DormActionConfig) => action.row !== false && canAction(action))
)
const toolbarActions = computed<DormActionConfig[]>(() =>
  (resource.value.toolbarActions ?? []).filter((action: DormActionConfig) => canAction(action))
)

function can(permission?: string): boolean {
  return permission ? checkPermi([permission]) : false
}

function canAction(action: DormActionConfig): boolean {
  return !action.permission || can(action.permission)
}

const canAdd = computed(
  () => !resource.value.readonly && !resource.value.noCreate && can(`${resource.value.permissionPrefix}:add`)
)
const canEdit = computed(
  () => !resource.value.readonly && !resource.value.noEdit && can(`${resource.value.permissionPrefix}:edit`)
)
const canDelete = computed(
  () => !resource.value.readonly && !resource.value.noDelete && can(`${resource.value.permissionPrefix}:delete`)
)
const canStatus = computed(
  () =>
    !resource.value.readonly
    && resource.value.allowStatusAction === true
    && !!resource.value.statusField
    && !!resource.value.statusOptions?.length
    && can(`${resource.value.permissionPrefix}:status`)
)
const canReplace = computed(
  () => !!resource.value.replace && can(resource.value.replace.permission)
)

const { companyId, error: companyError, loading: companyLoading } = useGadCompany()

const rows = ref<DormRow[]>([])
const total = ref(0)
const pageNum = ref(1)
const pageSize = ref(10)
const listLoading = ref(false)
const listError = ref('')
let listRequestSeq = 0
const queryModel = reactive<Record<string, any>>({})

const resolver: DormRefResolver = createDormRefResolver()
const labelCache = reactive<Record<string, string>>({})
const pendingLabels = new Set<string>()
const refOptions = reactive<Record<string, DormOption[]>>({})

const OBJECT_REF_MAP: Record<string, string> = {
  BUILDING: 'building',
  FLOOR: 'floor',
  ROOM: 'room',
  BED: 'bed',
  FACILITY: 'facility'
}
const BUSINESS_REF_MAP: Record<string, string> = {
  APPLICATION: 'application',
  ALLOCATION: 'allocation',
  TRANSFER: 'transfer',
  CHECKOUT: 'checkout',
  BILL: 'bill',
  MAINTENANCE: 'maintenance',
  INSPECTION: 'inspection'
}
const SOURCE_REF_MAP: Record<string, string> = {
  APPLICATION: 'application',
  ALLOCATION: 'allocation',
  ROOM: 'room',
  MAINTENANCE: 'maintenance',
  INSPECTION: 'inspection',
  FEE: 'bill'
}

function describeError(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId
    ? `${normalized.message}（追踪号：${normalized.traceId}）`
    : normalized.message
}

function dynamicRefResource(field: DormFieldMeta, row?: DormRow): string | undefined {
  if (field.type === 'employee') return 'employee'
  if (field.type === 'department') return 'department'
  if (field.type === 'location') return 'location'
  if (field.type === 'ref') return field.refResource
  if (row) {
    if (field.prop === 'objectId' && row.objectType) {
      return OBJECT_REF_MAP[String(row.objectType)]
    }
    if (field.prop === 'businessId' && row.businessType) {
      return BUSINESS_REF_MAP[String(row.businessType)]
    }
    if (field.prop === 'sourceId' && row.sourceType) {
      return SOURCE_REF_MAP[String(row.sourceType)]
    }
  }
  return undefined
}

async function ensureLabel(refKey: string, id: string): Promise<void> {
  const key = `${refKey}:${id}`
  if (key in labelCache || pendingLabels.has(key)) return
  pendingLabels.add(key)
  try {
    const label = await resolver.resolve(refKey, id)
    labelCache[key] = label || ''
  } catch {
    labelCache[key] = ''
  } finally {
    pendingLabels.delete(key)
  }
}

function optionLabel(field: DormFieldMeta, value: unknown): string | undefined {
  const options = field.options ?? (field.refResource ? refOptions[field.refResource] : undefined)
  if (!options) return undefined
  return options.find((item: DormOption) => String(item.value) === String(value))?.label
}

function displayValue(field: DormFieldMeta, value: unknown, row?: DormRow): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  const refKey = dynamicRefResource(field, row)
  if (refKey) {
    const id = String(value)
    const key = `${refKey}:${id}`
    if (key in labelCache) return labelCache[key] || '—'
    void ensureLabel(refKey, id)
    return '加载中…'
  }
  if (field.type === 'select') {
    return optionLabel(field, value) ?? String(value)
  }
  if (field.type === 'bool') {
    const truthy = value === true || value === 1 || value === '1' || value === 'true'
    return truthy ? '是' : '否'
  }
  if (field.type === 'date') {
    return String(value).replace('T', ' ').slice(0, 10)
  }
  if (field.type === 'datetime') {
    return formatDateTime(String(value))
  }
  return String(value)
}

function prefetchRowLabels(list: DormRow[]): void {
  list.forEach((row) => {
    columns.value.forEach((field: DormFieldMeta) => {
      const refKey = dynamicRefResource(field, row)
      const value = row[field.prop]
      if (refKey && value !== null && value !== undefined && String(value) !== '') {
        void ensureLabel(refKey, String(value))
      }
    })
  })
}

function isStatusColumn(prop: string): boolean {
  return prop === resource.value.statusField
}

function statusTagType(value: unknown): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  const raw = String(value ?? '').toUpperCase()
  if (
    ['ACTIVE', 'COMPLETED', 'VERIFIED', 'PAID', 'CONFIRMED', 'CHECKED_IN', 'SUCCESS', 'LEFT', 'NORMAL', 'AVAILABLE'].includes(raw)
  ) {
    return 'success'
  }
  if (['FAILED', 'REJECTED', 'OVERDUE', 'VOID', 'FAULTY', 'TERMINATED', 'CRITICAL'].includes(raw)) {
    return 'danger'
  }
  if (['SUSPENDED', 'PENDING', 'PROCESSING', 'SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'PARTIAL_PAID', 'REGISTERED', 'ARRIVED', 'OPEN', 'RESERVED', 'DRAFT'].includes(raw)) {
    return 'warning'
  }
  if (['IN_USE', 'CHECKED_OUT', 'ALLOCATED'].includes(raw)) return 'primary'
  return 'info'
}

function columnWidth(field: DormFieldMeta): number {
  if (field.type === 'datetime') return 170
  if (field.type === 'date') return 125
  if (field.type === 'number') return 110
  if (field.type === 'textarea' || field.type === 'json') return 220
  if (
    field.type === 'employee'
    || field.type === 'department'
    || field.type === 'location'
    || field.type === 'ref'
    || field.prop === 'objectId'
    || field.prop === 'businessId'
    || field.prop === 'sourceId'
  ) {
    return 180
  }
  return field.prop.endsWith('Name') || field.prop.endsWith('Code') ? 150 : 130
}

const actionColumnWidth = computed(() => {
  const buttons = rowActions.value.length + 1 + (canEdit.value ? 1 : 0) + (canStatus.value ? 1 : 0) + (canDelete.value ? 1 : 0)
  return Math.max(180, buttons * 78 + 48)
})

function resetQueryModel(): void {
  Object.keys(queryModel).forEach((key) => {
    delete queryModel[key]
  })
}

function isWideField(field: DormFieldMeta): boolean {
  return (
    field.type === 'textarea'
    || field.type === 'json'
    || field.type === 'employee'
    || field.type === 'department'
    || field.type === 'location'
    || field.type === 'ref'
  )
}

function handleSearch(): void {
  pageNum.value = 1
  void loadList()
}

function handleReset(): void {
  resetQueryModel()
  pageNum.value = 1
  void loadList()
}

function handlePageChange(value: number): void {
  pageNum.value = value
  void loadList()
}

function handleSizeChange(value: number): void {
  pageSize.value = value
  pageNum.value = 1
  void loadList()
}

async function loadList(): Promise<void> {
  const cid = companyId.value
  if (!cid) return
  const seq = ++listRequestSeq
  listLoading.value = true
  listError.value = ''
  try {
    const result = await listDormRows(resource.value, {
      companyId: cid,
      pageNum: pageNum.value,
      pageSize: pageSize.value,
      query: { ...queryModel }
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    prefetchRowLabels(rows.value)
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    listError.value = describeError(error)
  } finally {
    if (seq === listRequestSeq) {
      listLoading.value = false
    }
  }
}

function collectRefResourceKeys(): Set<string> {
  const keys = new Set<string>()
  const fields = [
    ...queryFields.value,
    ...formFields.value,
    ...columns.value,
    ...rowActions.value.flatMap((action: DormActionConfig) => action.fields ?? []),
    ...toolbarActions.value.flatMap((action: DormActionConfig) => action.fields ?? []),
    ...replaceFields.value
  ]
  fields.forEach((field: DormFieldMeta) => {
    if (field.type === 'ref' && field.refResource) keys.add(field.refResource)
  })
  Object.values(OBJECT_REF_MAP).forEach((key) => keys.add(key))
  Object.values(BUSINESS_REF_MAP).forEach((key) => keys.add(key))
  Object.values(SOURCE_REF_MAP).forEach((key) => keys.add(key))
  if (resource.value.replace?.parentRefResource) keys.add(resource.value.replace.parentRefResource)
  return keys
}

async function preloadRefOptions(): Promise<void> {
  const cid = companyId.value
  if (!cid) return
  resolver.reset(cid)
  Object.keys(labelCache).forEach((key) => delete labelCache[key])
  Object.keys(refOptions).forEach((key) => delete refOptions[key])
  const keys = collectRefResourceKeys()
  await Promise.all([
    resolver.loadBase(),
    ...[...keys].map(async (key) => {
      const map = await resolver.loadResourceMap(key)
      refOptions[key] = Array.from(map.entries()).map(([value, label]) => ({ value, label }))
    })
  ])
}

let lastCompanyId = ''
watch(
  companyId,
  async (cid: string) => {
    if (!cid) return
    if (cid === lastCompanyId && rows.value.length > 0) return
    lastCompanyId = cid
    resetQueryModel()
    pageNum.value = 1
    listError.value = ''
    await preloadRefOptions()
    await loadList()
  },
  { immediate: true }
)

/* ---------- detail ---------- */
const detailVisible = ref(false)
const detailLoading = ref(false)
const detailError = ref('')
const detailRow = ref<DormRow>({})

const detailFields = computed<DormFieldMeta[]>(() => {
  const rowKeys = Object.keys(detailRow.value).filter((key) => key !== 'companyId')
  const ordered: string[] = []
  const seen = new Set<string>()
  const add = (prop: string): void => {
    if (!seen.has(prop)) {
      seen.add(prop)
      ordered.push(prop)
    }
  }
  resource.value.columns.forEach(add)
  resource.value.formFields.forEach(add)
  rowKeys.forEach(add)
  return ordered
    .filter((prop) => rowKeys.includes(prop))
    .map((prop) => resolveDormField(prop, resource.value.fieldOverrides))
})

async function openDetail(row: DormRow): Promise<void> {
  detailVisible.value = true
  detailLoading.value = true
  detailError.value = ''
  detailRow.value = { ...row }
  const cid = companyId.value
  if (!cid) {
    detailLoading.value = false
    return
  }
  try {
    const detail = await getDormRow(resource.value, String(row.id), cid)
    detailRow.value = detail
  } catch (error) {
    detailError.value = describeError(error)
  } finally {
    detailLoading.value = false
  }
}

/* ---------- create / edit ---------- */
const formVisible = ref(false)
const formLoading = ref(false)
const formSubmitting = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formError = ref('')
const formModel = reactive<Record<string, any>>({})
const formRef = ref<FormInstance>()

const formTitle = computed(
  () => `${formMode.value === 'create' ? '新增' : '编辑'}${resource.value.title}`
)
const formRules = computed<FormRules>(() => {
  const rules: FormRules = {}
  formFields.value.forEach((field: DormFieldMeta) => {
    if (field.required) {
      rules[field.prop] = [{ required: true, message: `请填写${field.label}`, trigger: 'change' }]
    }
  })
  return rules
})

function clearReactive(target: Record<string, any>): void {
  Object.keys(target).forEach((key) => {
    delete target[key]
  })
}

function fillFormDefaults(): void {
  formFields.value.forEach((field: DormFieldMeta) => {
    formModel[field.prop] = field.defaultValue ?? undefined
  })
}

function fillFormFromDetail(detail: DormRow): void {
  formFields.value.forEach((field: DormFieldMeta) => {
    const value = detail[field.prop]
    formModel[field.prop] = value === null || value === '' ? undefined : value
  })
}

function openCreate(): void {
  formMode.value = 'create'
  editingId.value = ''
  formError.value = ''
  clearReactive(formModel)
  fillFormDefaults()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function openEdit(row: DormRow): Promise<void> {
  const cid = companyId.value
  if (!cid) return
  formMode.value = 'edit'
  editingId.value = String(row.id)
  formError.value = ''
  clearReactive(formModel)
  formVisible.value = true
  formLoading.value = true
  void nextTick(() => formRef.value?.clearValidate())
  try {
    const detail = await getDormRow(resource.value, String(row.id), cid)
    fillFormFromDetail(detail)
  } catch (error) {
    formVisible.value = false
    ElMessage.error(describeError(error))
  } finally {
    formLoading.value = false
  }
}

function buildPayload(fields: DormFieldMeta[], source: Record<string, any>): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  fields.forEach((field) => {
    const value = source[field.prop]
    if (value === undefined || value === null) return
    if (typeof value === 'string' && value.trim() === '') return
    if (field.type === 'number' && typeof value === 'string') {
      const parsed = Number(value)
      payload[field.prop] = Number.isFinite(parsed) ? parsed : value
      return
    }
    if (field.type === 'bool' && typeof value === 'string' && (value === '0' || value === '1')) {
      payload[field.prop] = Number(value)
      return
    }
    payload[field.prop] = value
  })
  return payload
}

async function onFormFieldUpdate(field: DormFieldMeta, value: unknown): Promise<void> {
  formModel[field.prop] = value
  if (value === null || value === undefined || value === '') return
  const id = String(value)
  if (field.type === 'employee') {
    await resolver.resolve('employee', id)
    const employee = resolver.getEmployeeRow(id)
    let name = employee && employee.employeeName ? String(employee.employeeName) : ''
    if (!name) {
      const cached = labelCache[`employee:${id}`]
      if (cached) name = cached.split(' - ').slice(1).join(' - ') || cached
    }
    if (!name) return
    if (field.prop === 'employeeId' && formFields.value.some((item: DormFieldMeta) => item.prop === 'employeeName')) {
      formModel.employeeName = name
    }
    if (field.prop === 'applicantEmployeeId' && formFields.value.some((item: DormFieldMeta) => item.prop === 'applicantName')) {
      formModel.applicantName = name
    }
  }
  if (field.type === 'department' && field.prop === 'departmentId') {
    if (!formFields.value.some((item: DormFieldMeta) => item.prop === 'departmentName')) return
    const label = await resolver.resolve('department', id)
    const name = label.includes(' - ') ? label.split(' - ').slice(1).join(' - ') : label
    if (name) formModel.departmentName = name
  }
}

async function submitForm(): Promise<void> {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }
  const cid = companyId.value
  if (!cid) return
  const payload = buildPayload(formFields.value, formModel)
  formSubmitting.value = true
  formError.value = ''
  try {
    if (formMode.value === 'create') {
      await createDormRow(resource.value, cid, payload)
      ElMessage.success('新增成功')
    } else {
      await updateDormRow(resource.value, editingId.value, cid, payload)
      ElMessage.success('修改成功')
    }
    formVisible.value = false
    await loadList()
  } catch (error) {
    formError.value = describeError(error)
  } finally {
    formSubmitting.value = false
  }
}

async function handleDelete(row: DormRow): Promise<void> {
  try {
    await ElMessageBox.confirm(`确认删除该${resource.value.title}？`, '提示', { type: 'warning' })
  } catch {
    return
  }
  const cid = companyId.value
  if (!cid) return
  try {
    await deleteDormRow(resource.value, String(row.id), cid)
    ElMessage.success('删除成功')
    await loadList()
  } catch (error) {
    ElMessage.error(describeError(error))
  }
}

/* ---------- status ---------- */
const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusError = ref('')
const statusCurrent = ref('')
const statusModel = reactive<{ id: string; targetStatus: string; reason: string }>({
  id: '',
  targetStatus: '',
  reason: ''
})
const statusOptions = computed<DormOption[]>(() =>
  (resource.value.statusOptions ?? []).filter(
    (item: DormOption) => String(item.value) !== statusCurrent.value
  )
)

function statusLabel(value: unknown): string {
  const hit = (resource.value.statusOptions ?? []).find(
    (item: DormOption) => String(item.value) === String(value)
  )
  return hit?.label ?? String(value ?? '—')
}

function openStatus(row: DormRow): void {
  if (!resource.value.statusField) return
  statusModel.id = String(row.id)
  statusCurrent.value = String(row[resource.value.statusField] ?? '')
  statusModel.targetStatus = ''
  statusModel.reason = ''
  statusError.value = ''
  statusVisible.value = true
}

async function submitStatus(): Promise<void> {
  const cid = companyId.value
  if (!cid) return
  if (!statusModel.targetStatus) {
    statusError.value = '请选择目标状态'
    return
  }
  statusSubmitting.value = true
  statusError.value = ''
  try {
    await upsertDormStatus(
      resource.value,
      statusModel.id,
      cid,
      statusModel.targetStatus,
      statusModel.reason
    )
    ElMessage.success('状态更新成功')
    statusVisible.value = false
    await loadList()
  } catch (error) {
    statusError.value = describeError(error)
  } finally {
    statusSubmitting.value = false
  }
}

/* ---------- actions ---------- */
const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionError = ref('')
const actionResult = ref('')
const activeAction = ref<DormActionConfig | null>(null)
const actionRow = ref<DormRow | null>(null)
const actionModel = reactive<Record<string, any>>({})

const actionFields = computed(() => activeAction.value?.fields ?? [])
const actionTitle = computed(
  () => (activeAction.value ? `${resource.value.title} - ${activeAction.value.label}` : '操作')
)

function formatResult(result: unknown): string {
  if (result === undefined || result === null || result === '') return '操作成功'
  if (typeof result === 'string') return result
  try {
    return JSON.stringify(result, null, 2)
  } catch {
    return String(result)
  }
}

async function executeAction(
  action: DormActionConfig,
  row: DormRow | null,
  payload: Record<string, unknown>
): Promise<unknown> {
  const cid = companyId.value
  if (!cid) throw new Error('缺少公司信息')
  return invokeDormAction({
    path: action.path,
    method: action.method ?? 'post',
    companyId: cid,
    rowId: row ? String(row.id) : undefined,
    payload
  })
}

async function triggerRowAction(action: DormActionConfig, row?: DormRow): Promise<void> {
  const fields = action.fields ?? []
  if (fields.length === 0) {
    if (action.confirm) {
      try {
        await ElMessageBox.confirm(action.confirm, '提示', { type: 'warning' })
      } catch {
        return
      }
    }
    try {
      const result = await executeAction(action, row ?? null, {})
      ElMessage.success(action.showResult ? formatResult(result) : `${action.label}成功`)
      if (!action.showResult) {
        if (detailVisible.value && row && String(detailRow.value.id) === String(row.id)) {
          await openDetail(row)
        }
        await loadList()
      }
    } catch (error) {
      ElMessage.error(describeError(error))
    }
    return
  }
  activeAction.value = action
  actionRow.value = row ?? null
  actionError.value = ''
  actionResult.value = ''
  clearReactive(actionModel)
  fields.forEach((field) => {
    actionModel[field.prop] = field.defaultValue ?? undefined
  })
  actionVisible.value = true
}

async function submitAction(): Promise<void> {
  const action = activeAction.value
  if (!action) return
  const fields = action.fields ?? []
  for (const field of fields) {
    const value = actionModel[field.prop]
    if (field.required && (value === undefined || value === null || String(value).trim() === '')) {
      actionError.value = `请填写${field.label}`
      return
    }
  }
  actionSubmitting.value = true
  actionError.value = ''
  try {
    const payload = buildPayload(fields, actionModel)
    const result = await executeAction(action, actionRow.value, payload)
    if (action.showResult) {
      actionResult.value = formatResult(result)
      return
    }
    ElMessage.success(`${action.label}成功`)
    actionVisible.value = false
    if (detailVisible.value && actionRow.value && String(detailRow.value.id) === String(actionRow.value.id)) {
      await openDetail(actionRow.value)
    }
    await loadList()
  } catch (error) {
    actionError.value = describeError(error)
  } finally {
    actionSubmitting.value = false
  }
}

/* ---------- replace children ---------- */
const replaceVisible = ref(false)
const replaceLoading = ref(false)
const replaceSubmitting = ref(false)
const replaceError = ref('')
const replaceParentValue = ref('')
const replaceReason = ref('')
const replaceItems = ref<Record<string, any>[]>([])
let replaceItemKeySeq = 0

function nextReplaceItemKey(): string {
  replaceItemKeySeq += 1
  return `replace-${replaceItemKeySeq}`
}

const replaceParentOptions = computed<DormOption[]>(() => {
  const refKey = resource.value.replace?.parentRefResource
  return refKey ? refOptions[refKey] ?? [] : []
})
const replaceParentLabel = computed(() => resource.value.replace?.parentLabel ?? '主单')

function openReplace(): void {
  replaceVisible.value = true
  replaceParentValue.value = ''
  replaceReason.value = ''
  replaceError.value = ''
  replaceItems.value = []
}

async function loadReplaceItems(): Promise<void> {
  const config = resource.value.replace
  const cid = companyId.value
  if (!config || !cid || !replaceParentValue.value) {
    replaceItems.value = []
    return
  }
  replaceLoading.value = true
  replaceError.value = ''
  try {
    const result = await listDormRows(resource.value, {
      companyId: cid,
      pageNum: 1,
      pageSize: 500,
      query: { [config.parentField]: replaceParentValue.value }
    })
    replaceItems.value = result.rows.map((row) => {
      const item: Record<string, any> = { _key: nextReplaceItemKey() }
      config.itemFields.forEach((field: DormFieldMeta) => {
        const value = row[field.prop]
        item[field.prop] = value === null ? undefined : value
      })
      return item
    })
  } catch (error) {
    replaceError.value = describeError(error)
  } finally {
    replaceLoading.value = false
  }
}

function handleReplaceParentChange(value: unknown): void {
  replaceParentValue.value = value === null || value === undefined ? '' : String(value)
  void loadReplaceItems()
}

function addReplaceItem(): void {
  const item: Record<string, any> = { _key: nextReplaceItemKey() }
  replaceFields.value.forEach((field: DormFieldMeta) => {
    item[field.prop] = field.defaultValue ?? undefined
  })
  replaceItems.value.push(item)
}

function removeReplaceItem(index: number): void {
  replaceItems.value.splice(index, 1)
}

function updateReplaceItem(index: number, prop: string, value: unknown): void {
  const item = replaceItems.value[index]
  if (item) item[prop] = value
}

async function submitReplace(): Promise<void> {
  const config = resource.value.replace
  const cid = companyId.value
  if (!config || !cid) return
  if (!replaceParentValue.value) {
    replaceError.value = `请选择${replaceParentLabel.value}`
    return
  }
  for (let index = 0; index < replaceItems.value.length; index += 1) {
    const item = replaceItems.value[index]
    for (const field of config.itemFields) {
      const value = item[field.prop]
      if (field.required && (value === undefined || value === null || String(value).trim() === '')) {
        replaceError.value = `第 ${index + 1} 行：请填写${field.label}`
        return
      }
    }
  }
  const items = replaceItems.value.map((item: Record<string, any>) => buildPayload(config.itemFields, item))
  replaceSubmitting.value = true
  replaceError.value = ''
  try {
    await replaceDormChildren(
      resource.value,
      replaceParentValue.value,
      cid,
      config.parentField,
      items,
      config.hasReason === false ? undefined : replaceReason.value
    )
    ElMessage.success('明细保存成功')
    replaceVisible.value = false
    await loadList()
  } catch (error) {
    replaceError.value = describeError(error)
  } finally {
    replaceSubmitting.value = false
  }
}
</script>

<template>
  <div class="dorm-page app-container">
    <el-alert
      v-if="companyError || listError"
      type="error"
      :closable="false"
      show-icon
      class="dorm-page__alert"
      :title="companyError || listError"
    />

    <el-card shadow="never" class="dorm-page__card">
      <template #header>
        <div class="dorm-page__header">
          <span class="dorm-page__title">{{ resource.title }}</span>
          <div class="dorm-page__toolbar">
            <el-button v-if="canAdd" type="primary" @click="openCreate">新增</el-button>
            <el-button v-if="canReplace" type="success" plain @click="openReplace">
              {{ resource.replace?.label }}
            </el-button>
            <el-button
              v-for="action in toolbarActions"
              :key="action.key"
              type="primary"
              plain
              @click="triggerRowAction(action)"
            >
              {{ action.label }}
            </el-button>
            <el-button plain :loading="listLoading" @click="loadList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-form
        v-if="queryFields.length > 0"
        :model="queryModel"
        inline
        class="dorm-page__query"
        @submit.prevent="handleSearch"
      >
        <el-form-item v-for="field in queryFields" :key="field.prop" :label="field.label">
          <div class="dorm-page__query-control">
            <DormFieldControl
              :field="field"
              :model-value="queryModel[field.prop]"
              :company-id="companyId"
              :ref-options="refOptions"
              compact
              @update:model-value="queryModel[field.prop] = $event"
            />
          </div>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="listLoading" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table
        v-loading="listLoading || companyLoading"
        :data="rows"
        border
        stripe
        row-key="id"
        style="width: 100%"
        empty-text="暂无数据"
      >
        <el-table-column
          v-for="field in columns"
          :key="field.prop"
          :prop="field.prop"
          :label="field.label"
          :min-width="columnWidth(field)"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <el-tag
              v-if="isStatusColumn(field.prop)"
              :type="statusTagType(row[field.prop])"
              size="small"
            >
              {{ displayValue(field, row[field.prop], row) }}
            </el-tag>
            <span v-else>{{ displayValue(field, row[field.prop], row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" fixed="right" :width="actionColumnWidth">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">详情</el-button>
            <el-button v-if="canEdit" link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button v-if="canStatus" link type="primary" @click="openStatus(row)">
              状态变更
            </el-button>
            <el-button
              v-for="action in rowActions"
              :key="action.key"
              link
              type="primary"
              @click="triggerRowAction(action, row)"
            >
              {{ action.label }}
            </el-button>
            <el-button v-if="canDelete" link type="danger" @click="handleDelete(row)">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="dorm-page__pagination">
        <el-pagination
          background
          layout="total, sizes, prev, pager, next, jumper"
          :total="total"
          :current-page="pageNum"
          :page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          @current-change="handlePageChange"
          @size-change="handleSizeChange"
        />
      </div>
    </el-card>

    <el-drawer v-model="detailVisible" :title="`${resource.title}详情`" size="720px">
      <el-alert
        v-if="detailError"
        type="error"
        :closable="false"
        show-icon
        class="dorm-page__alert"
        :title="detailError"
      />
      <el-descriptions v-loading="detailLoading" :column="2" border>
        <el-descriptions-item
          v-for="field in detailFields"
          :key="field.prop"
          :label="field.label"
          :span="field.type === 'textarea' || field.type === 'json' ? 2 : 1"
        >
          <span class="dorm-page__detail-value">
            {{ displayValue(field, detailRow[field.prop], detailRow) }}
          </span>
        </el-descriptions-item>
      </el-descriptions>
    </el-drawer>

    <el-dialog
      v-model="formVisible"
      :title="formTitle"
      width="860px"
      destroy-on-close
      :close-on-click-modal="false"
    >
      <el-alert
        v-if="formError"
        type="error"
        :closable="false"
        show-icon
        class="dorm-page__alert"
        :title="formError"
      />
      <el-form
        ref="formRef"
        v-loading="formLoading"
        :model="formModel"
        :rules="formRules"
        label-width="130px"
      >
        <el-row :gutter="16">
          <el-col
            v-for="field in formFields"
            :key="field.prop"
            :span="isWideField(field) ? 24 : 12"
          >
            <el-form-item :label="field.label" :prop="field.prop">
              <DormFieldControl
                :field="field"
                :model-value="formModel[field.prop]"
                :company-id="companyId"
                :ref-options="refOptions"
                @update:model-value="onFormFieldUpdate(field, $event)"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="statusVisible" :title="`${resource.title}状态变更`" width="480px">
      <el-alert
        v-if="statusError"
        type="error"
        :closable="false"
        show-icon
        class="dorm-page__alert"
        :title="statusError"
      />
      <el-form label-width="100px">
        <el-form-item label="当前状态">
          <el-tag :type="statusTagType(statusCurrent)" size="small">
            {{ statusLabel(statusCurrent) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusModel.targetStatus" placeholder="请选择目标状态" style="width: 100%">
            <el-option
              v-for="item in statusOptions"
              :key="String(item.value)"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="原因">
          <el-input v-model="statusModel.reason" type="textarea" :rows="3" placeholder="请输入变更原因" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="actionVisible"
      :title="actionTitle"
      width="640px"
      :close-on-click-modal="false"
    >
      <el-alert
        v-if="actionError"
        type="error"
        :closable="false"
        show-icon
        class="dorm-page__alert"
        :title="actionError"
      />
      <el-form v-if="actionFields.length > 0" label-width="120px">
        <el-form-item
          v-for="field in actionFields"
          :key="field.prop"
          :label="field.label"
          :required="field.required === true"
        >
          <DormFieldControl
            :field="field"
            :model-value="actionModel[field.prop]"
            :company-id="companyId"
            :ref-options="refOptions"
            @update:model-value="actionModel[field.prop] = $event"
          />
        </el-form-item>
      </el-form>
      <div v-if="actionResult" class="dorm-page__result">
        <div class="dorm-page__result-title">检查结果</div>
        <pre class="dorm-page__result-body">{{ actionResult }}</pre>
      </div>
      <template #footer>
        <el-button @click="actionVisible = false">关闭</el-button>
        <el-button type="primary" :loading="actionSubmitting" @click="submitAction">
          确认
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="replaceVisible"
      :title="resource.replace?.label ?? '维护明细'"
      width="1080px"
      :close-on-click-modal="false"
    >
      <el-alert
        v-if="replaceError"
        type="error"
        :closable="false"
        show-icon
        class="dorm-page__alert"
        :title="replaceError"
      />
      <el-form inline label-width="90px">
        <el-form-item :label="replaceParentLabel" required>
          <el-select
            :model-value="replaceParentValue || undefined"
            :placeholder="`请选择${replaceParentLabel}`"
            filterable
            style="width: 320px"
            @update:model-value="handleReplaceParentChange"
          >
            <el-option
              v-for="item in replaceParentOptions"
              :key="String(item.value)"
              :label="item.label"
              :value="String(item.value)"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="resource.replace?.hasReason !== false" label="变更原因">
          <el-input v-model="replaceReason" placeholder="请输入变更原因" style="width: 320px" />
        </el-form-item>
      </el-form>

      <div v-loading="replaceLoading" class="dorm-page__replace-list">
        <div
          v-for="(item, index) in replaceItems"
          :key="item._key"
          class="dorm-page__replace-item"
        >
          <div class="dorm-page__replace-item-header">
            <span>第 {{ Number(index) + 1 }} 行</span>
            <el-button link type="danger" @click="removeReplaceItem(index)">删除</el-button>
          </div>
          <el-row :gutter="12">
            <el-col
              v-for="field in replaceFields"
              :key="field.prop"
              :span="isWideField(field) ? 24 : 8"
            >
              <el-form-item :label="field.label" :required="field.required === true">
                <DormFieldControl
                  :field="field"
                  :model-value="item[field.prop]"
                  :company-id="companyId"
                  :ref-options="refOptions"
                  compact
                  @update:model-value="updateReplaceItem(index, field.prop, $event)"
                />
              </el-form-item>
            </el-col>
          </el-row>
        </div>
        <el-empty v-if="!replaceLoading && replaceItems.length === 0" description="暂无明细，可点击下方按钮添加" />
        <el-button plain type="primary" @click="addReplaceItem">添加明细</el-button>
      </div>
      <template #footer>
        <el-button @click="replaceVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="replaceSubmitting"
          :disabled="!replaceParentValue"
          @click="submitReplace"
        >
          保存明细
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.dorm-page__alert {
  margin-bottom: 12px;
}

.dorm-page__card {
  margin-bottom: 16px;
}

.dorm-page__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.dorm-page__title {
  font-size: 16px;
  font-weight: 600;
}

.dorm-page__toolbar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.dorm-page__query {
  margin-bottom: 4px;
}

.dorm-page__query-control {
  width: 190px;
}

.dorm-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.dorm-page__detail-value {
  white-space: pre-wrap;
  word-break: break-word;
}

.dorm-page__result {
  margin-top: 12px;
}

.dorm-page__result-title {
  font-weight: 600;
  margin-bottom: 8px;
}

.dorm-page__result-body {
  margin: 0;
  padding: 12px;
  background: #f5f7fa;
  border-radius: 4px;
  max-height: 320px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.dorm-page__replace-list {
  max-height: 460px;
  overflow: auto;
}

.dorm-page__replace-item {
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 12px 12px 0;
  margin-bottom: 12px;
}

.dorm-page__replace-item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-weight: 600;
}
</style>
