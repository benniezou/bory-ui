<script setup name="GadResourceArchive" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  changeResourceArchiveLocation,
  changeResourceArchiveOwnership,
  changeResourceArchiveStatus,
  confirmResourceArchive,
  createResourceArchive,
  getResourceArchive,
  listResourceArchiveLocationHistory,
  listResourceArchiveOwnerships,
  listResourceArchiveSources,
  listResourceArchiveStatusHistory,
  listResourceArchiveVersions,
  listResourceArchives,
  updateResourceArchive
} from '@/api/gad/resource/archive'
import {
  ARCHIVE_ACQUISITION_TYPE_OPTIONS,
  ARCHIVE_ATTRIBUTE_FIELD_TYPE_OPTIONS,
  ARCHIVE_LOCATION_ROLE_OPTIONS,
  ARCHIVE_MANAGEMENT_MODE_OPTIONS,
  ARCHIVE_OWNERSHIP_RELATION_OPTIONS,
  ARCHIVE_OWNERSHIP_STATUS_OPTIONS,
  ARCHIVE_OWNER_TYPE_OPTIONS,
  ARCHIVE_SOURCE_TYPE_OPTIONS,
  ARCHIVE_STATUS_OPTIONS,
  archiveAcquisitionTypeLabel,
  archiveFieldTypeLabel,
  archiveIsTerminal,
  archiveLocationRoleLabel,
  archiveManagementModeLabel,
  archiveManualTargets,
  archiveOwnerTypeLabel,
  archiveOwnershipStatusLabel,
  archiveOwnershipStatusTagType,
  archiveSourceTypeLabel,
  archiveStatusLabel,
  archiveStatusTagType,
  type ResourceArchiveDetailVO,
  type ResourceArchiveStatusPayload,
  type ResourceArchiveUpsertPayload,
  type ResourceArchiveVO,
  type ResourceAttributeValuePayload,
  type ResourceAttributeValueVO,
  type ResourceLocationChangePayload,
  type ResourceLocationHistoryVO,
  type ResourceOwnershipChangePayload,
  type ResourceOwnershipVO,
  type ResourceSourcePayload,
  type ResourceSourceVO,
  type ResourceStatusHistoryVO,
  type ResourceVersionVO
} from '@/types/gad/resource/archive'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 办公资源档案页（菜单组件 gad/resource/archive/index）。
 *
 * - 列表按公司上下文展示资源档案，支持分类、管理模式、状态、归属状态、关键字筛选；
 * - 新增生成草稿且不提交资源编码，草稿可编辑与确认（确认后发放编码并转可用）；
 * - 动态属性值随建档/草稿编辑整体替换，来源记录仅建档时可录入；
 * - 状态变更按人工流转矩阵限制目标状态并强制填写原因；地点/归属变更要求非草稿非终态并推进版本；
 * - 详情抽屉按权限加载版本、状态历史、来源、地点历史、归属记录等全量追踪数据。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:archive:list',
  query: 'gad:resource:archive:query',
  add: 'gad:resource:archive:add',
  edit: 'gad:resource:archive:edit',
  status: 'gad:resource:archive:status',
  confirm: 'gad:resource:archive:confirm',
  version: 'gad:resource:archive:version',
  source: 'gad:resource:archive:source',
  location: 'gad:resource:archive:location',
  ownership: 'gad:resource:archive:ownership'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function textOf(value?: string | null): string {
  return (value ?? '').trim()
}

function trimOrNull(value?: string | null): string | null {
  const text = textOf(value)
  return text === '' ? null : text
}

function isPositiveId(text: string): boolean {
  return /^[1-9]\d*$/.test(text)
}

function isNumberText(text: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(text)
}

function isPositiveNumberText(text: string): boolean {
  return isNumberText(text) && Number(text) > 0
}

function isNonNegativeNumberText(text: string): boolean {
  return isNumberText(text) && Number(text) >= 0
}

function isJsonText(text: string): boolean {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

function toDateInput(value?: string | null): string {
  const text = textOf(value).replace('T', ' ')
  return text === '' ? '' : text.slice(0, 10)
}

function toDateTimeInput(value?: string | null): string {
  const text = textOf(value).replace('T', ' ')
  return text === '' ? '' : text.slice(0, 19)
}

function canMutateRow(row: ResourceArchiveVO): boolean {
  const status = row.status ?? ''
  return status !== '' && status !== 'DRAFT' && !archiveIsTerminal(status)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ResourceArchiveVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  categoryId: '',
  managementMode: '',
  status: '',
  ownershipStatus: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const categoryId = query.categoryId.trim()
  if (categoryId !== '' && !isPositiveId(categoryId)) {
    ElMessage.warning('资源分类ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listResourceArchives({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      categoryId: categoryId || undefined,
      managementMode: query.managementMode.trim() || undefined,
      status: query.status.trim() || undefined,
      ownershipStatus: query.ownershipStatus.trim() || undefined,
      keyword: query.keyword.trim() || undefined
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  const categoryId = query.categoryId.trim()
  if (categoryId !== '' && !isPositiveId(categoryId)) {
    ElMessage.warning('资源分类ID必须为正整数')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.categoryId = ''
  query.managementMode = ''
  query.status = ''
  query.ownershipStatus = ''
  query.keyword = ''
  query.pageNum = 1
  void getList()
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 新建 / 编辑

interface AttributeValueFormState {
  fieldCode: string
  fieldType: string
  valueText: string
  valueNumber: string
  valueDate: string
  valueDatetime: string
  valueBoolean: number | ''
  valueJson: string
  definitionSnapshot: string
}

interface SourceFormState {
  sourceType: string
  sourceBusinessId: string
  sourceLineId: string
  sourceDocumentNo: string
  supplierId: string
  sourceSystem: string
  sourceRecordKey: string
  originalQty: string
  acquisitionPrice: string
  currencyCode: string
  sourceSnapshot: string
}

interface ArchiveFormState {
  categoryId: string
  resourceName: string
  managementMode: string
  brand: string
  model: string
  specification: string
  serialNo: string
  assetCardId: string
  assetCardNo: string
  acquisitionType: string
  acquisitionDate: string
  warrantyStart: string
  warrantyEnd: string
  usefulLifeMonths: number | null
  quantity: string
  unitCode: string
  managerDeptId: string
  managerEmployeeId: string
  description: string
  remark: string
  attributeValues: AttributeValueFormState[]
  sources: SourceFormState[]
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const saving = ref(false)
const currentId = ref('')

const form = reactive<ArchiveFormState>({
  categoryId: '',
  resourceName: '',
  managementMode: 'INDIVIDUAL',
  brand: '',
  model: '',
  specification: '',
  serialNo: '',
  assetCardId: '',
  assetCardNo: '',
  acquisitionType: 'OTHER',
  acquisitionDate: '',
  warrantyStart: '',
  warrantyEnd: '',
  usefulLifeMonths: null,
  quantity: '',
  unitCode: '',
  managerDeptId: '',
  managerEmployeeId: '',
  description: '',
  remark: '',
  attributeValues: [],
  sources: []
})

let formRequestSeq = 0

function newAttributeValueForm(): AttributeValueFormState {
  return {
    fieldCode: '',
    fieldType: 'TEXT',
    valueText: '',
    valueNumber: '',
    valueDate: '',
    valueDatetime: '',
    valueBoolean: '',
    valueJson: '',
    definitionSnapshot: ''
  }
}

function newSourceForm(): SourceFormState {
  return {
    sourceType: 'PURCHASE',
    sourceBusinessId: '',
    sourceLineId: '',
    sourceDocumentNo: '',
    supplierId: '',
    sourceSystem: '',
    sourceRecordKey: '',
    originalQty: '',
    acquisitionPrice: '',
    currencyCode: '',
    sourceSnapshot: ''
  }
}

function resetForm(): void {
  form.categoryId = ''
  form.resourceName = ''
  form.managementMode = 'INDIVIDUAL'
  form.brand = ''
  form.model = ''
  form.specification = ''
  form.serialNo = ''
  form.assetCardId = ''
  form.assetCardNo = ''
  form.acquisitionType = 'OTHER'
  form.acquisitionDate = ''
  form.warrantyStart = ''
  form.warrantyEnd = ''
  form.usefulLifeMonths = null
  form.quantity = ''
  form.unitCode = ''
  form.managerDeptId = ''
  form.managerEmployeeId = ''
  form.description = ''
  form.remark = ''
  form.attributeValues = []
  form.sources = []
}

function addAttributeValue(): void {
  form.attributeValues.push(newAttributeValueForm())
}

function removeAttributeValue(index: number): void {
  form.attributeValues.splice(index, 1)
}

function addSource(): void {
  form.sources.push(newSourceForm())
}

function removeSource(index: number): void {
  form.sources.splice(index, 1)
}

function mapAttributeValueVoToForm(item: ResourceAttributeValueVO): AttributeValueFormState {
  return {
    fieldCode: item.fieldCode ?? '',
    fieldType: item.fieldType ?? 'TEXT',
    valueText: item.valueText ?? '',
    valueNumber: item.valueNumber ?? '',
    valueDate: toDateInput(item.valueDate),
    valueDatetime: toDateTimeInput(item.valueDatetime),
    valueBoolean: item.valueBoolean === null || item.valueBoolean === undefined ? '' : item.valueBoolean,
    valueJson: item.valueJson ?? '',
    definitionSnapshot: item.definitionSnapshot ?? ''
  }
}

function applyDetailToForm(detail: ResourceArchiveDetailVO): void {
  form.categoryId = detail.categoryId ?? ''
  form.resourceName = detail.resourceName ?? ''
  form.managementMode = detail.managementMode ?? 'INDIVIDUAL'
  form.brand = detail.brand ?? ''
  form.model = detail.model ?? ''
  form.specification = detail.specification ?? ''
  form.serialNo = detail.serialNo ?? ''
  form.assetCardId = detail.assetCardId ?? ''
  form.assetCardNo = detail.assetCardNo ?? ''
  form.acquisitionType = detail.acquisitionType ?? 'OTHER'
  form.acquisitionDate = toDateInput(detail.acquisitionDate)
  form.warrantyStart = toDateInput(detail.warrantyStart)
  form.warrantyEnd = toDateInput(detail.warrantyEnd)
  form.usefulLifeMonths = detail.usefulLifeMonths ?? null
  form.quantity = detail.quantity === null || detail.quantity === undefined ? '' : String(detail.quantity)
  form.unitCode = detail.unitCode ?? ''
  form.managerDeptId = detail.managerDeptId ?? ''
  form.managerEmployeeId = detail.managerEmployeeId ?? ''
  form.description = detail.description ?? ''
  form.remark = detail.remark ?? ''
  form.attributeValues = (detail.attributeValues ?? []).map(mapAttributeValueVoToForm)
  form.sources = []
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增资源档案权限')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  resetForm()
  formMode.value = 'create'
  currentId.value = ''
  formVisible.value = true
}

async function openEdit(row: ResourceArchiveVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资源档案权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的资源档案可编辑')
    return
  }
  resetForm()
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getResourceArchive(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    applyDetailToForm(detail)
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    formRequestSeq += 1
    formLoading.value = false
  }
}

function validateAttributeValues(): string | null {
  const seen: string[] = []
  for (let i = 0; i < form.attributeValues.length; i += 1) {
    const item = form.attributeValues[i]
    const fieldCode = item.fieldCode.trim()
    if (fieldCode === '') return `第 ${i + 1} 条属性值必须填写字段编码`
    if (fieldCode.length > 64) return `第 ${i + 1} 条属性值字段编码长度不能超过 64 个字符`
    if (seen.includes(fieldCode)) return `属性值字段编码重复：${fieldCode}`
    seen.push(fieldCode)
    if (!ARCHIVE_ATTRIBUTE_FIELD_TYPE_OPTIONS.some((option: { value: string; label: string }) => option.value === item.fieldType)) {
      return `第 ${i + 1} 条属性值字段类型不合法`
    }
    if (item.fieldType === 'INTEGER' || item.fieldType === 'DECIMAL') {
      const valueNumber = textOf(item.valueNumber)
      if (valueNumber !== '' && !isNumberText(valueNumber)) {
        return `第 ${i + 1} 条属性值数值格式不合法`
      }
    }
    const valueJson = textOf(item.valueJson)
    if (valueJson !== '' && !isJsonText(valueJson)) {
      return `第 ${i + 1} 条属性值 JSON 值必须为合法 JSON`
    }
    const snapshot = textOf(item.definitionSnapshot)
    if (snapshot !== '' && !isJsonText(snapshot)) {
      return `第 ${i + 1} 条属性值定义快照必须为合法 JSON`
    }
  }
  return null
}

function validateSources(): string | null {
  for (let i = 0; i < form.sources.length; i += 1) {
    const item = form.sources[i]
    if (!ARCHIVE_SOURCE_TYPE_OPTIONS.some((option: { value: string; label: string }) => option.value === item.sourceType)) {
      return `第 ${i + 1} 条来源必须选择合法的来源类型`
    }
    const sourceBusinessId = textOf(item.sourceBusinessId)
    if (sourceBusinessId !== '' && !isPositiveId(sourceBusinessId)) return `第 ${i + 1} 条来源业务ID必须为正整数`
    const sourceLineId = textOf(item.sourceLineId)
    if (sourceLineId !== '' && !isPositiveId(sourceLineId)) return `第 ${i + 1} 条来源业务行ID必须为正整数`
    const supplierId = textOf(item.supplierId)
    if (supplierId !== '' && !isPositiveId(supplierId)) return `第 ${i + 1} 条来源供应商ID必须为正整数`
    if (textOf(item.sourceDocumentNo).length > 64) return `第 ${i + 1} 条来源单据号长度不能超过 64 个字符`
    if (textOf(item.sourceSystem).length > 64) return `第 ${i + 1} 条来源系统长度不能超过 64 个字符`
    if (textOf(item.sourceRecordKey).length > 128) return `第 ${i + 1} 条来源记录键长度不能超过 128 个字符`
    const originalQty = textOf(item.originalQty)
    if (originalQty !== '' && !isPositiveNumberText(originalQty)) return `第 ${i + 1} 条来源原始数量必须大于 0`
    const acquisitionPrice = textOf(item.acquisitionPrice)
    if (acquisitionPrice !== '' && !isNonNegativeNumberText(acquisitionPrice)) return `第 ${i + 1} 条来源取得价格不能小于 0`
    if (textOf(item.currencyCode).length > 8) return `第 ${i + 1} 条来源币种长度不能超过 8 个字符`
    const snapshot = textOf(item.sourceSnapshot)
    if (snapshot !== '' && !isJsonText(snapshot)) return `第 ${i + 1} 条来源快照必须为合法 JSON`
  }
  return null
}

function validateForm(): string | null {
  const categoryId = textOf(form.categoryId)
  if (categoryId === '') return '请输入资源分类ID'
  if (!isPositiveId(categoryId)) return '资源分类ID必须为正整数'
  const resourceName = textOf(form.resourceName)
  if (resourceName === '') return '请输入资源名称'
  if (resourceName.length > 200) return '资源名称长度不能超过 200 个字符'
  if (!['INDIVIDUAL', 'BATCH', 'SHARED'].includes(form.managementMode)) return '请选择合法的管理模式'
  if (textOf(form.brand).length > 100) return '品牌长度不能超过 100 个字符'
  if (textOf(form.model).length > 128) return '型号长度不能超过 128 个字符'
  if (textOf(form.specification).length > 500) return '规格长度不能超过 500 个字符'
  if (textOf(form.serialNo).length > 128) return '序列号长度不能超过 128 个字符'
  const assetCardId = textOf(form.assetCardId)
  if (assetCardId !== '' && !isPositiveId(assetCardId)) return '资产卡片ID必须为正整数'
  if (textOf(form.assetCardNo).length > 64) return '资产卡片编号长度不能超过 64 个字符'
  if (!['PURCHASE', 'IMPORT', 'TRANSFER', 'OTHER'].includes(form.acquisitionType)) {
    return '请选择合法的取得方式'
  }
  const warrantyStart = textOf(form.warrantyStart)
  const warrantyEnd = textOf(form.warrantyEnd)
  if (warrantyStart !== '' && warrantyEnd !== '' && warrantyStart > warrantyEnd) {
    return '保修开始日期不得晚于结束日期'
  }
  if (form.usefulLifeMonths !== null) {
    if (!Number.isInteger(form.usefulLifeMonths) || form.usefulLifeMonths <= 0) {
      return '预计使用年限（月）必须为正整数'
    }
  }
  const quantity = textOf(form.quantity)
  if (form.managementMode === 'BATCH') {
    if (quantity === '') return '批量模式必须填写数量'
    if (!isPositiveNumberText(quantity)) return '数量必须为大于 0 的数值'
  } else if (form.managementMode === 'SHARED') {
    if (quantity !== '' && !isPositiveNumberText(quantity)) return '数量必须为大于 0 的数值'
  }
  if (textOf(form.unitCode).length > 32) return '单位编码长度不能超过 32 个字符'
  const managerDeptId = textOf(form.managerDeptId)
  if (managerDeptId === '') return '请输入管理部门ID'
  if (!isPositiveId(managerDeptId)) return '管理部门ID必须为正整数'
  const managerEmployeeId = textOf(form.managerEmployeeId)
  if (managerEmployeeId !== '' && !isPositiveId(managerEmployeeId)) return '管理人员ID必须为正整数'
  if (textOf(form.description).length > 2000) return '描述长度不能超过 2000 个字符'
  if (textOf(form.remark).length > 500) return '备注长度不能超过 500 个字符'
  const attrMessage = validateAttributeValues()
  if (attrMessage !== null) return attrMessage
  if (formMode.value === 'create') {
    const sourceMessage = validateSources()
    if (sourceMessage !== null) return sourceMessage
  }
  return null
}

function toAttributeValuePayload(item: AttributeValueFormState): ResourceAttributeValuePayload {
  const fieldType = item.fieldType
  const usesText = fieldType === 'TEXT' || fieldType === 'ENUM' || fieldType === 'UNIT'
  const usesNumber = fieldType === 'INTEGER' || fieldType === 'DECIMAL'
  return {
    fieldCode: item.fieldCode.trim(),
    fieldType,
    valueText: usesText ? trimOrNull(item.valueText) : null,
    valueNumber: usesNumber ? trimOrNull(item.valueNumber) : null,
    valueDate: fieldType === 'DATE' ? trimOrNull(item.valueDate) : null,
    valueDatetime: fieldType === 'DATETIME' ? trimOrNull(item.valueDatetime) : null,
    valueBoolean: fieldType === 'BOOLEAN' && item.valueBoolean !== '' ? item.valueBoolean : null,
    valueJson: trimOrNull(item.valueJson),
    definitionSnapshot: trimOrNull(item.definitionSnapshot)
  }
}

function toSourcePayload(item: SourceFormState): ResourceSourcePayload {
  return {
    sourceType: item.sourceType,
    sourceBusinessId: trimOrNull(item.sourceBusinessId),
    sourceLineId: trimOrNull(item.sourceLineId),
    sourceDocumentNo: trimOrNull(item.sourceDocumentNo),
    supplierId: trimOrNull(item.supplierId),
    sourceSystem: trimOrNull(item.sourceSystem),
    sourceRecordKey: trimOrNull(item.sourceRecordKey),
    originalQty: trimOrNull(item.originalQty),
    acquisitionPrice: trimOrNull(item.acquisitionPrice),
    currencyCode: trimOrNull(item.currencyCode),
    sourceSnapshot: trimOrNull(item.sourceSnapshot)
  }
}

function buildUpsertPayload(): ResourceArchiveUpsertPayload {
  const attributeValues = form.attributeValues.map((item: AttributeValueFormState) => toAttributeValuePayload(item))
  const sources =
    formMode.value === 'create'
      ? form.sources.map((item: SourceFormState) => toSourcePayload(item))
      : undefined
  const quantityValue =
    form.managementMode === 'INDIVIDUAL' ? null : trimOrNull(form.quantity)
  return {
    companyId: companyKey.value,
    categoryId: textOf(form.categoryId),
    resourceName: textOf(form.resourceName),
    managementMode: form.managementMode,
    brand: trimOrNull(form.brand),
    model: trimOrNull(form.model),
    specification: trimOrNull(form.specification),
    serialNo: trimOrNull(form.serialNo),
    assetCardId: trimOrNull(form.assetCardId),
    assetCardNo: trimOrNull(form.assetCardNo),
    acquisitionType: trimOrNull(form.acquisitionType),
    acquisitionDate: trimOrNull(form.acquisitionDate),
    warrantyStart: trimOrNull(form.warrantyStart),
    warrantyEnd: trimOrNull(form.warrantyEnd),
    usefulLifeMonths: form.usefulLifeMonths,
    quantity: quantityValue,
    unitCode: trimOrNull(form.unitCode),
    managerDeptId: textOf(form.managerDeptId),
    managerEmployeeId: trimOrNull(form.managerEmployeeId),
    description: trimOrNull(form.description),
    remark: trimOrNull(form.remark),
    attributeValues,
    sources
  }
}

async function handleSubmit(): Promise<void> {
  if (saving.value) return
  const message = validateForm()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const payload = buildUpsertPayload()
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createResourceArchive(payload)
      ElMessage.success('资源档案创建成功')
    } else {
      await updateResourceArchive(currentId.value, payload)
      ElMessage.success('资源档案更新成功')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 详情 / 追踪

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ResourceArchiveDetailVO | null>(null)
const detailTab = ref('basic')
const versions = ref<ResourceVersionVO[]>([])
const versionsLoading = ref(false)
const statusHistory = ref<ResourceStatusHistoryVO[]>([])
const statusHistoryLoading = ref(false)
const sources = ref<ResourceSourceVO[]>([])
const sourcesLoading = ref(false)
const locationHistory = ref<ResourceLocationHistoryVO[]>([])
const locationHistoryLoading = ref(false)
const ownerships = ref<ResourceOwnershipVO[]>([])
const ownershipsLoading = ref(false)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  detailTab.value = 'basic'
  versions.value = []
  statusHistory.value = []
  sources.value = []
  locationHistory.value = []
  ownerships.value = []
  try {
    const result = await getResourceArchive(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
    return
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
  const tasks: Promise<void>[] = []
  if (hasPermission(PERM.version)) {
    versionsLoading.value = true
    tasks.push(
      listResourceArchiveVersions(id, companyKey.value)
        .then((result: ResourceVersionVO[]) => {
          if (seq === detailRequestSeq) versions.value = result
        })
        .catch((error: unknown) => {
          if (seq === detailRequestSeq) ElMessage.error(errorMessage(error))
        })
        .finally(() => {
          if (seq === detailRequestSeq) versionsLoading.value = false
        })
    )
    statusHistoryLoading.value = true
    tasks.push(
      listResourceArchiveStatusHistory(id, companyKey.value)
        .then((result: ResourceStatusHistoryVO[]) => {
          if (seq === detailRequestSeq) statusHistory.value = result
        })
        .catch((error: unknown) => {
          if (seq === detailRequestSeq) ElMessage.error(errorMessage(error))
        })
        .finally(() => {
          if (seq === detailRequestSeq) statusHistoryLoading.value = false
        })
    )
  }
  if (hasPermission(PERM.source)) {
    sourcesLoading.value = true
    tasks.push(
      listResourceArchiveSources(id, companyKey.value)
        .then((result: ResourceSourceVO[]) => {
          if (seq === detailRequestSeq) sources.value = result
        })
        .catch((error: unknown) => {
          if (seq === detailRequestSeq) ElMessage.error(errorMessage(error))
        })
        .finally(() => {
          if (seq === detailRequestSeq) sourcesLoading.value = false
        })
    )
  }
  if (hasPermission(PERM.location)) {
    locationHistoryLoading.value = true
    tasks.push(
      listResourceArchiveLocationHistory(id, companyKey.value)
        .then((result: ResourceLocationHistoryVO[]) => {
          if (seq === detailRequestSeq) locationHistory.value = result
        })
        .catch((error: unknown) => {
          if (seq === detailRequestSeq) ElMessage.error(errorMessage(error))
        })
        .finally(() => {
          if (seq === detailRequestSeq) locationHistoryLoading.value = false
        })
    )
  }
  if (hasPermission(PERM.ownership)) {
    ownershipsLoading.value = true
    tasks.push(
      listResourceArchiveOwnerships(id, companyKey.value)
        .then((result: ResourceOwnershipVO[]) => {
          if (seq === detailRequestSeq) ownerships.value = result
        })
        .catch((error: unknown) => {
          if (seq === detailRequestSeq) ElMessage.error(errorMessage(error))
        })
        .finally(() => {
          if (seq === detailRequestSeq) ownershipsLoading.value = false
        })
    )
  }
  await Promise.all(tasks)
}

function openDetail(row: ResourceArchiveVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源档案详情的权限')
    return
  }
  detail.value = null
  detailVisible.value = true
  void loadDetail(row.id)
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    versionsLoading.value = false
    statusHistoryLoading.value = false
    sourcesLoading.value = false
    locationHistoryLoading.value = false
    ownershipsLoading.value = false
    detail.value = null
    versions.value = []
    statusHistory.value = []
    sources.value = []
    locationHistory.value = []
    ownerships.value = []
  }
}

// ---------------------------------------------------------------- 建档确认

const confirmActing = ref('')

async function handleConfirm(row: ResourceArchiveVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有资源建档确认的权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的资源档案可确认建档')
    return
  }
  if (confirmActing.value !== '') return
  try {
    await ElMessageBox.confirm(
      `确认对资源档案「${row.resourceName || row.id}」执行建档确认吗？确认后将生成资源编码并转为可用状态。`,
      '资源建档确认',
      { type: 'warning', confirmButtonText: '确认建档', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  confirmActing.value = row.id
  try {
    await confirmResourceArchive(row.id, companyKey.value)
    ElMessage.success('资源建档确认成功')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    confirmActing.value = ''
  }
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSaving = ref(false)
const statusRow = ref<ResourceArchiveVO | null>(null)
const statusForm = reactive({
  targetStatus: '',
  changeReason: ''
})

const statusTargetOptions = computed<Array<{ value: string; label: string }>>(() => {
  const targets = archiveManualTargets(statusRow.value?.status)
  return targets.map((item: string) => ({ value: item, label: archiveStatusLabel(item) }))
})

function openStatus(row: ResourceArchiveVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更资源档案状态的权限')
    return
  }
  const targets = archiveManualTargets(row.status)
  if (targets.length === 0) {
    ElMessage.warning('当前状态不支持人工状态变更')
    return
  }
  statusRow.value = row
  statusForm.targetStatus = ''
  statusForm.changeReason = ''
  statusVisible.value = true
}

function handleStatusVisibleChange(value: boolean): void {
  statusVisible.value = value
  if (!value) {
    statusSaving.value = false
    statusRow.value = null
  }
}

async function handleStatusSubmit(): Promise<void> {
  if (statusSaving.value) return
  const row = statusRow.value
  if (row === null) return
  const allowed = archiveManualTargets(row.status)
  if (statusForm.targetStatus === '' || !allowed.includes(statusForm.targetStatus)) {
    ElMessage.warning('请选择合法的目标状态')
    return
  }
  const reason = statusForm.changeReason.trim()
  if (reason === '') {
    ElMessage.warning('请输入状态变更原因')
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('变更原因长度不能超过 1000 个字符')
    return
  }
  const payload: ResourceArchiveStatusPayload = {
    targetStatus: statusForm.targetStatus as ResourceArchiveStatusPayload['targetStatus'],
    changeReason: reason
  }
  statusSaving.value = true
  try {
    await changeResourceArchiveStatus(row.id, payload, companyKey.value)
    ElMessage.success('资源档案状态变更成功')
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSaving.value = false
  }
}

// ---------------------------------------------------------------- 地点变更

const locationVisible = ref(false)
const locationSaving = ref(false)
const locationRow = ref<ResourceArchiveVO | null>(null)
const locationForm = reactive({
  locationRole: 'STORAGE',
  afterLocationId: '',
  confirmerId: '',
  effectiveAt: '',
  changeReason: ''
})

function openLocation(row: ResourceArchiveVO): void {
  if (!hasPermission(PERM.location)) {
    ElMessage.warning('当前用户没有变更资源档案地点的权限')
    return
  }
  if (!canMutateRow(row)) {
    ElMessage.warning('草稿或终态资源档案不可变更地点')
    return
  }
  locationRow.value = row
  locationForm.locationRole = 'STORAGE'
  locationForm.afterLocationId = ''
  locationForm.confirmerId = ''
  locationForm.effectiveAt = ''
  locationForm.changeReason = ''
  locationVisible.value = true
}

function handleLocationVisibleChange(value: boolean): void {
  locationVisible.value = value
  if (!value) {
    locationSaving.value = false
    locationRow.value = null
  }
}

async function handleLocationSubmit(): Promise<void> {
  if (locationSaving.value) return
  const row = locationRow.value
  if (row === null) return
  if (!['STORAGE', 'USAGE', 'RESPONSIBILITY'].includes(locationForm.locationRole)) {
    ElMessage.warning('请选择合法的地点角色')
    return
  }
  const afterLocationId = locationForm.afterLocationId.trim()
  if (afterLocationId === '') {
    ElMessage.warning('请输入变更后地点ID')
    return
  }
  if (!isPositiveId(afterLocationId)) {
    ElMessage.warning('变更后地点ID必须为正整数')
    return
  }
  const confirmerId = locationForm.confirmerId.trim()
  if (confirmerId !== '' && !isPositiveId(confirmerId)) {
    ElMessage.warning('确认人ID必须为正整数')
    return
  }
  const reason = locationForm.changeReason.trim()
  if (reason === '') {
    ElMessage.warning('请输入地点变更原因')
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('变更原因长度不能超过 1000 个字符')
    return
  }
  const payload: ResourceLocationChangePayload = {
    locationRole: locationForm.locationRole,
    afterLocationId,
    changeReason: reason,
    confirmerId: confirmerId === '' ? null : confirmerId,
    effectiveAt: trimOrNull(locationForm.effectiveAt)
  }
  locationSaving.value = true
  try {
    await changeResourceArchiveLocation(row.id, payload, companyKey.value)
    ElMessage.success('资源档案地点变更成功')
    locationVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    locationSaving.value = false
  }
}

// ---------------------------------------------------------------- 归属变更

const ownershipVisible = ref(false)
const ownershipSaving = ref(false)
const ownershipRow = ref<ResourceArchiveVO | null>(null)
const ownershipForm = reactive({
  relationType: 'MANAGEMENT',
  ownerType: '',
  deptId: '',
  employeeId: '',
  locationId: '',
  validFrom: '',
  changeReason: '',
  sourceType: '',
  sourceId: ''
})

function openOwnership(row: ResourceArchiveVO): void {
  if (!hasPermission(PERM.ownership)) {
    ElMessage.warning('当前用户没有变更资源档案归属的权限')
    return
  }
  if (!canMutateRow(row)) {
    ElMessage.warning('草稿或终态资源档案不可变更归属')
    return
  }
  ownershipRow.value = row
  ownershipForm.relationType = 'MANAGEMENT'
  ownershipForm.ownerType = ''
  ownershipForm.deptId = ''
  ownershipForm.employeeId = ''
  ownershipForm.locationId = ''
  ownershipForm.validFrom = ''
  ownershipForm.changeReason = ''
  ownershipForm.sourceType = ''
  ownershipForm.sourceId = ''
  ownershipVisible.value = true
}

function handleOwnershipVisibleChange(value: boolean): void {
  ownershipVisible.value = value
  if (!value) {
    ownershipSaving.value = false
    ownershipRow.value = null
  }
}

function validateOwnershipForm(): string | null {
  if (!['MANAGEMENT', 'USAGE'].includes(ownershipForm.relationType)) {
    return '请选择合法的归属关系类型'
  }
  const deptId = textOf(ownershipForm.deptId)
  const employeeId = textOf(ownershipForm.employeeId)
  const locationId = textOf(ownershipForm.locationId)
  const idChecks: Array<{ value: string; label: string }> = [
    { value: deptId, label: '归属部门ID' },
    { value: employeeId, label: '归属人员ID' },
    { value: locationId, label: '归属地点ID' },
    { value: textOf(ownershipForm.sourceId), label: '来源ID' }
  ]
  for (const item of idChecks) {
    if (item.value !== '' && !isPositiveId(item.value)) {
      return `${item.label}必须为正整数`
    }
  }
  const hasAnyTarget = deptId !== '' || employeeId !== '' || locationId !== ''
  if (hasAnyTarget) {
    const ownerType = ownershipForm.ownerType
    if (ownerType === 'UNASSIGNED') {
      return '存在归属对象ID时归属类型不能选择解除归属'
    }
    if (ownerType === 'DEPARTMENT' && deptId === '') return '归属类型为部门时必须填写归属部门ID'
    if (ownerType === 'PERSON' && employeeId === '') return '归属类型为人员时必须填写归属人员ID'
    if (ownerType === 'PUBLIC_AREA' && locationId === '') return '归属类型为公共区域时必须填写归属地点ID'
    if (ownerType !== '' && !['DEPARTMENT', 'PERSON', 'PUBLIC_AREA'].includes(ownerType)) {
      return '请选择合法的归属类型'
    }
  }
  if (textOf(ownershipForm.sourceType).length > 32) return '来源类型长度不能超过 32 个字符'
  const reason = textOf(ownershipForm.changeReason)
  if (reason === '') return '请输入归属变更原因'
  if (reason.length > 1000) return '变更原因长度不能超过 1000 个字符'
  return null
}

async function handleOwnershipSubmit(): Promise<void> {
  if (ownershipSaving.value) return
  const row = ownershipRow.value
  if (row === null) return
  const message = validateOwnershipForm()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const deptId = trimOrNull(ownershipForm.deptId)
  const employeeId = trimOrNull(ownershipForm.employeeId)
  const locationId = trimOrNull(ownershipForm.locationId)
  const hasAnyTarget = deptId !== null || employeeId !== null || locationId !== null
  const ownerTypeValue = hasAnyTarget && ownershipForm.ownerType !== '' ? ownershipForm.ownerType : null
  const payload: ResourceOwnershipChangePayload = {
    relationType: ownershipForm.relationType,
    ownerType: ownerTypeValue,
    deptId,
    employeeId,
    locationId,
    validFrom: trimOrNull(ownershipForm.validFrom),
    changeReason: textOf(ownershipForm.changeReason),
    sourceType: trimOrNull(ownershipForm.sourceType),
    sourceId: trimOrNull(ownershipForm.sourceId)
  }
  ownershipSaving.value = true
  try {
    await changeResourceArchiveOwnership(row.id, payload, companyKey.value)
    ElMessage.success('资源档案归属变更成功')
    ownershipVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    ownershipSaving.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formRequestSeq += 1
  formVisible.value = false
  formLoading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  versionsLoading.value = false
  statusHistoryLoading.value = false
  sourcesLoading.value = false
  locationHistoryLoading.value = false
  ownershipsLoading.value = false
  detail.value = null
  versions.value = []
  statusHistory.value = []
  sources.value = []
  locationHistory.value = []
  ownerships.value = []
  statusVisible.value = false
  locationVisible.value = false
  ownershipVisible.value = false
  confirmActing.value = ''
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="archive-page app-container">

    <el-card shadow="never" class="archive-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="资源分类ID">
          <el-input
            v-model="query.categoryId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="管理模式">
          <el-select v-model="query.managementMode" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in ARCHIVE_MANAGEMENT_MODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in ARCHIVE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="归属状态">
          <el-select v-model="query.ownershipStatus" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in ARCHIVE_OWNERSHIP_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="200"
            placeholder="资源编码/名称/序列号"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="archive-page__toolbar">
          <span class="archive-page__title">资源档案</span>
          <div class="archive-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增档案
            </el-button>
          </div>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无资源档案"
      >
        <el-table-column label="资源编码" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.resourceCode || '—（未确认）' }}</template>
        </el-table-column>
        <el-table-column label="资源名称" prop="resourceName" min-width="150" show-overflow-tooltip />
        <el-table-column label="资源分类ID" prop="categoryId" min-width="105" show-overflow-tooltip />
        <el-table-column label="管理模式" width="90" align="center">
          <template #default="{ row }">{{ archiveManagementModeLabel(row.managementMode) }}</template>
        </el-table-column>
        <el-table-column label="数量" width="85" align="right">
          <template #default="{ row }">{{ row.quantity ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="单位" width="75" align="center">
          <template #default="{ row }">{{ row.unitCode || '—' }}</template>
        </el-table-column>
        <el-table-column label="管理部门" prop="managerDeptId" min-width="105" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="department" :value="row.managerDeptId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="当前地点" min-width="105" show-overflow-tooltip>
          <template #default="{ row }"><GadRefLabel kind="location" :value="row.currentLocationId" :company-id="companyKey" /></template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="archiveStatusTagType(row.status)" size="small">
              {{ archiveStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="归属状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="archiveOwnershipStatusTagType(row.ownershipStatus)" size="small">
              {{ archiveOwnershipStatusLabel(row.ownershipStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">v{{ row.versionNo ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="340" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              查看
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit) && row.status === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.status === 'DRAFT'"
              link
              type="success"
              size="small"
              :loading="confirmActing === row.id"
              @click="handleConfirm(row)"
            >
              确认建档
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && archiveManualTargets(row.status).length > 0"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
            <el-button
              v-if="hasPermission(PERM.location) && canMutateRow(row)"
              link
              type="primary"
              size="small"
              @click="openLocation(row)"
            >
              地点变更
            </el-button>
            <el-button
              v-if="hasPermission(PERM.ownership) && canMutateRow(row)"
              link
              type="primary"
              size="small"
              @click="openOwnership(row)"
            >
              归属变更
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="archive-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-dialog
      :model-value="formVisible"
      :title="formMode === 'create' ? '新增资源档案' : '编辑资源档案'"
      width="980px"
      top="4vh"
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form v-loading="formLoading" label-width="112px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="资源分类ID" required>
              <el-input v-model="form.categoryId" clearable maxlength="19" placeholder="正整数ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资源名称" required>
              <el-input v-model="form.resourceName" clearable maxlength="200" placeholder="最多 200 个字符" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="管理模式" required>
              <el-select v-model="form.managementMode" placeholder="请选择管理模式" style="width: 100%">
                <el-option
                  v-for="item in ARCHIVE_MANAGEMENT_MODE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="管理部门" required>
              <GadRefInput v-model="form.managerDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择管理部门" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="管理人员">
              <GadRefInput v-model="form.managerEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择管理人员" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="单位编码">
              <el-input v-model="form.unitCode" clearable maxlength="32" placeholder="选填，最多 32 个字符" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col v-if="form.managementMode !== 'INDIVIDUAL'" :span="12">
            <el-form-item label="数量" :required="form.managementMode === 'BATCH'">
              <el-input
                v-model="form.quantity"
                clearable
                maxlength="20"
                :placeholder="form.managementMode === 'BATCH' ? '批量模式必填，大于 0' : '选填，默认 1，大于 0'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="取得方式">
              <el-select v-model="form.acquisitionType" placeholder="取得方式" style="width: 100%">
                <el-option
                  v-for="item in ARCHIVE_ACQUISITION_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="8">
            <el-form-item label="取得日期">
              <el-date-picker
                v-model="form.acquisitionDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选填"
                clearable
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="保修开始">
              <el-date-picker
                v-model="form.warrantyStart"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选填"
                clearable
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="保修结束">
              <el-date-picker
                v-model="form.warrantyEnd"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选填"
                clearable
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="8">
            <el-form-item label="使用年限(月)">
              <el-input-number v-model="form.usefulLifeMonths" :min="1" :precision="0" controls-position="right" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="品牌">
              <el-input v-model="form.brand" clearable maxlength="100" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="型号">
              <el-input v-model="form.model" clearable maxlength="128" placeholder="选填" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="8">
            <el-form-item label="规格">
              <el-input v-model="form.specification" clearable maxlength="500" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="序列号">
              <el-input v-model="form.serialNo" clearable maxlength="128" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="资产卡片ID">
              <el-input v-model="form.assetCardId" clearable maxlength="19" placeholder="选填，正整数ID" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="8">
            <el-form-item label="资产卡片编号">
              <el-input v-model="form.assetCardNo" clearable maxlength="64" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="描述">
              <el-input v-model="form.description" clearable maxlength="2000" placeholder="选填，最多 2000 个字符" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填，最多 500 个字符"
          />
        </el-form-item>

        <el-form-item label="属性值">
          <div class="archive-page__item-list">
            <div class="archive-page__item-actions">
              <el-button size="small" @click="addAttributeValue">添加属性值</el-button>
              <span class="archive-page__item-hint">字段编码 + 字段类型必填，按字段类型填写对应值</span>
            </div>
            <div v-for="(attr, aIndex) in form.attributeValues" :key="aIndex" class="archive-page__item-card">
              <el-row :gutter="8">
                <el-col :span="8">
                  <el-input v-model="attr.fieldCode" clearable maxlength="64" placeholder="字段编码（必填）" />
                </el-col>
                <el-col :span="8">
                  <el-select v-model="attr.fieldType" placeholder="字段类型" style="width: 100%">
                    <el-option
                      v-for="item in ARCHIVE_ATTRIBUTE_FIELD_TYPE_OPTIONS"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-col>
                <el-col :span="8" class="archive-page__item-del">
                  <el-button link type="danger" size="small" @click="removeAttributeValue(aIndex)">删除</el-button>
                </el-col>
              </el-row>
              <el-row :gutter="8" class="archive-page__item-line">
                <el-col :span="8">
                  <el-input
                    v-if="attr.fieldType === 'TEXT' || attr.fieldType === 'ENUM' || attr.fieldType === 'UNIT'"
                    v-model="attr.valueText"
                    clearable
                    placeholder="文本值"
                  />
                  <el-input
                    v-else-if="attr.fieldType === 'INTEGER' || attr.fieldType === 'DECIMAL'"
                    v-model="attr.valueNumber"
                    clearable
                    placeholder="数值"
                  />
                  <el-date-picker
                    v-else-if="attr.fieldType === 'DATE'"
                    v-model="attr.valueDate"
                    type="date"
                    value-format="YYYY-MM-DD"
                    placeholder="日期值"
                    clearable
                    style="width: 100%"
                  />
                  <el-date-picker
                    v-else-if="attr.fieldType === 'DATETIME'"
                    v-model="attr.valueDatetime"
                    type="datetime"
                    value-format="YYYY-MM-DD HH:mm:ss"
                    placeholder="日期时间值"
                    clearable
                    style="width: 100%"
                  />
                  <el-select v-else-if="attr.fieldType === 'BOOLEAN'" v-model="attr.valueBoolean" clearable placeholder="布尔值" style="width: 100%">
                    <el-option label="TRUE（1）" :value="1" />
                    <el-option label="FALSE（0）" :value="0" />
                  </el-select>
                </el-col>
                <el-col :span="8">
                  <el-input v-model="attr.valueJson" clearable placeholder="JSON 值（选填，合法 JSON）" />
                </el-col>
                <el-col :span="8">
                  <el-input v-model="attr.definitionSnapshot" clearable placeholder="定义快照（选填，合法 JSON）" />
                </el-col>
              </el-row>
            </div>
          </div>
        </el-form-item>

        <el-form-item v-if="formMode === 'create'" label="来源记录">
          <div class="archive-page__item-list">
            <div class="archive-page__item-actions">
              <el-button size="small" @click="addSource">添加来源</el-button>
              <span class="archive-page__item-hint">仅建档时可录入来源记录</span>
            </div>
            <div v-for="(src, sIndex) in form.sources" :key="sIndex" class="archive-page__item-card">
              <el-row :gutter="8">
                <el-col :span="6">
                  <el-select v-model="src.sourceType" placeholder="来源类型" style="width: 100%">
                    <el-option
                      v-for="item in ARCHIVE_SOURCE_TYPE_OPTIONS"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-col>
                <el-col :span="6">
                  <el-input v-model="src.sourceBusinessId" clearable maxlength="19" placeholder="来源业务ID" />
                </el-col>
                <el-col :span="6">
                  <el-input v-model="src.sourceLineId" clearable maxlength="19" placeholder="来源业务行ID" />
                </el-col>
                <el-col :span="6" class="archive-page__item-del">
                  <el-button link type="danger" size="small" @click="removeSource(sIndex)">删除</el-button>
                </el-col>
              </el-row>
              <el-row :gutter="8" class="archive-page__item-line">
                <el-col :span="6">
                  <el-input v-model="src.sourceDocumentNo" clearable maxlength="64" placeholder="来源单据号" />
                </el-col>
                <el-col :span="6">
                  <el-input v-model="src.supplierId" clearable maxlength="19" placeholder="供应商ID" />
                </el-col>
                <el-col :span="6">
                  <el-input v-model="src.sourceSystem" clearable maxlength="64" placeholder="来源系统" />
                </el-col>
                <el-col :span="6">
                  <el-input v-model="src.sourceRecordKey" clearable maxlength="128" placeholder="来源记录键" />
                </el-col>
              </el-row>
              <el-row :gutter="8" class="archive-page__item-line">
                <el-col :span="4">
                  <el-input v-model="src.originalQty" clearable maxlength="20" placeholder="原始数量" />
                </el-col>
                <el-col :span="5">
                  <el-input v-model="src.acquisitionPrice" clearable maxlength="20" placeholder="取得价格" />
                </el-col>
                <el-col :span="4">
                  <el-input v-model="src.currencyCode" clearable maxlength="8" placeholder="币种" />
                </el-col>
                <el-col :span="11">
                  <el-input v-model="src.sourceSnapshot" clearable placeholder="来源快照（选填，合法 JSON）" />
                </el-col>
              </el-row>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleFormVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">
          {{ formMode === 'create' ? '创建' : '保存' }}
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="资源档案详情"
      size="920px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-tabs v-model="detailTab">
          <el-tab-pane label="基本信息" name="basic">
            <el-descriptions v-if="detail" :column="2" border>
              <el-descriptions-item label="资源编码">{{ detail.resourceCode || '—（未确认）' }}</el-descriptions-item>
              <el-descriptions-item label="资源名称">{{ detail.resourceName || '—' }}</el-descriptions-item>
              <el-descriptions-item label="资源分类ID">{{ detail.categoryId || '—' }}</el-descriptions-item>
              <el-descriptions-item label="管理模式">{{ archiveManagementModeLabel(detail.managementMode) }}</el-descriptions-item>
              <el-descriptions-item label="品牌">{{ detail.brand || '—' }}</el-descriptions-item>
              <el-descriptions-item label="型号">{{ detail.model || '—' }}</el-descriptions-item>
              <el-descriptions-item label="规格">{{ detail.specification || '—' }}</el-descriptions-item>
              <el-descriptions-item label="序列号">{{ detail.serialNo || '—' }}</el-descriptions-item>
              <el-descriptions-item label="资产卡片ID">{{ detail.assetCardId || '—' }}</el-descriptions-item>
              <el-descriptions-item label="资产卡片编号">{{ detail.assetCardNo || '—' }}</el-descriptions-item>
              <el-descriptions-item label="取得方式">{{ archiveAcquisitionTypeLabel(detail.acquisitionType) }}</el-descriptions-item>
              <el-descriptions-item label="取得日期">{{ formatDateTime(detail.acquisitionDate) }}</el-descriptions-item>
              <el-descriptions-item label="保修开始">{{ formatDateTime(detail.warrantyStart) }}</el-descriptions-item>
              <el-descriptions-item label="保修结束">{{ formatDateTime(detail.warrantyEnd) }}</el-descriptions-item>
              <el-descriptions-item label="使用年限(月)">{{ detail.usefulLifeMonths ?? '—' }}</el-descriptions-item>
              <el-descriptions-item label="数量">{{ detail.quantity ?? '—' }}</el-descriptions-item>
              <el-descriptions-item label="单位">{{ detail.unitCode || '—' }}</el-descriptions-item>
              <el-descriptions-item label="状态">
                <el-tag :type="archiveStatusTagType(detail.status)" size="small">
                  {{ archiveStatusLabel(detail.status) }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="分配状态">{{ detail.assignmentStatus || '—' }}</el-descriptions-item>
              <el-descriptions-item label="归属状态">
                <el-tag :type="archiveOwnershipStatusTagType(detail.ownershipStatus)" size="small">
                  {{ archiveOwnershipStatusLabel(detail.ownershipStatus) }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="存放地点"><GadRefLabel kind="location" :value="detail.currentLocationId" :company-id="companyKey" /></el-descriptions-item>
              <el-descriptions-item label="使用地点"><GadRefLabel kind="location" :value="detail.currentUseLocationId" :company-id="companyKey" /></el-descriptions-item>
              <el-descriptions-item label="管理部门"><GadRefLabel kind="department" :value="detail.managerDeptId" :company-id="companyKey" /></el-descriptions-item>
              <el-descriptions-item label="管理人员"><GadRefLabel kind="employee" :value="detail.managerEmployeeId" :company-id="companyKey" /></el-descriptions-item>
              <el-descriptions-item label="来源批次">{{ detail.sourceBatchId || '—' }}</el-descriptions-item>
              <el-descriptions-item label="版本号">v{{ detail.versionNo ?? 0 }}</el-descriptions-item>
              <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
              <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
              <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
              <el-descriptions-item label="描述" :span="2">{{ detail.description || '—' }}</el-descriptions-item>
              <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
            </el-descriptions>
            <el-empty v-else description="暂无详情" />
          </el-tab-pane>

          <el-tab-pane label="属性值" name="attributes">
            <el-table :data="detail?.attributeValues ?? []" border stripe size="small" empty-text="暂无属性值">
              <el-table-column label="字段编码" prop="fieldCode" min-width="120" show-overflow-tooltip />
              <el-table-column label="字段类型" width="95" align="center">
                <template #default="{ row }">{{ archiveFieldTypeLabel(row.fieldType) }}</template>
              </el-table-column>
              <el-table-column label="文本值" prop="valueText" min-width="120" show-overflow-tooltip />
              <el-table-column label="数值" prop="valueNumber" width="100" show-overflow-tooltip />
              <el-table-column label="日期值" prop="valueDate" width="110" show-overflow-tooltip />
              <el-table-column label="日期时间值" width="160">
                <template #default="{ row }">{{ formatDateTime(row.valueDatetime) }}</template>
              </el-table-column>
              <el-table-column label="布尔值" width="80" align="center">
                <template #default="{ row }">
                  {{ row.valueBoolean === null || row.valueBoolean === undefined ? '—' : row.valueBoolean === 1 ? '1（TRUE）' : '0（FALSE）' }}
                </template>
              </el-table-column>
              <el-table-column label="JSON 值" prop="valueJson" min-width="150" show-overflow-tooltip />
              <el-table-column label="定义快照" prop="definitionSnapshot" min-width="150" show-overflow-tooltip />
              <el-table-column label="更新时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane v-if="hasPermission(PERM.source)" label="来源记录" name="sources">
            <el-table v-loading="sourcesLoading" :data="sources" border stripe size="small" empty-text="暂无来源记录">
              <el-table-column label="来源类型" width="110" align="center">
                <template #default="{ row }">{{ archiveSourceTypeLabel(row.sourceType) }}</template>
              </el-table-column>
              <el-table-column label="来源单据号" prop="sourceDocumentNo" min-width="130" show-overflow-tooltip />
              <el-table-column label="来源系统" prop="sourceSystem" width="110" show-overflow-tooltip />
              <el-table-column label="来源记录键" prop="sourceRecordKey" min-width="130" show-overflow-tooltip />
              <el-table-column label="业务ID" prop="sourceBusinessId" width="95" show-overflow-tooltip />
              <el-table-column label="业务行ID" prop="sourceLineId" width="95" show-overflow-tooltip />
              <el-table-column label="供应商ID" prop="supplierId" width="95" show-overflow-tooltip />
              <el-table-column label="原始数量" prop="originalQty" width="90" align="right" />
              <el-table-column label="取得价格" prop="acquisitionPrice" width="95" align="right" />
              <el-table-column label="币种" prop="currencyCode" width="70" align="center" />
              <el-table-column label="来源快照" prop="sourceSnapshot" min-width="150" show-overflow-tooltip />
              <el-table-column label="创建时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane v-if="hasPermission(PERM.version)" label="版本记录" name="versions">
            <el-table v-loading="versionsLoading" :data="versions" border stripe size="small" empty-text="暂无版本记录">
              <el-table-column label="版本" width="70" align="center">
                <template #default="{ row }">v{{ row.versionNo ?? 0 }}</template>
              </el-table-column>
              <el-table-column label="变更类型" prop="changeType" width="100" show-overflow-tooltip />
              <el-table-column label="变更原因" prop="changeReason" min-width="140" show-overflow-tooltip />
              <el-table-column label="变更前快照" prop="beforeSnapshot" min-width="170" show-overflow-tooltip />
              <el-table-column label="变更后快照" prop="afterSnapshot" min-width="170" show-overflow-tooltip />
              <el-table-column label="提交人" prop="submitterId" width="95" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.submitterId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="提交时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.submittedAt) }}</template>
              </el-table-column>
              <el-table-column label="复核结果" prop="reviewResult" width="95" show-overflow-tooltip />
              <el-table-column label="复核意见" prop="reviewComment" min-width="130" show-overflow-tooltip />
              <el-table-column label="生效时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.effectiveAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane v-if="hasPermission(PERM.version)" label="状态历史" name="status-history">
            <el-table v-loading="statusHistoryLoading" :data="statusHistory" border stripe size="small" empty-text="暂无状态历史">
              <el-table-column label="变更前" width="100" align="center">
                <template #default="{ row }">{{ archiveStatusLabel(row.beforeStatus) }}</template>
              </el-table-column>
              <el-table-column label="变更后" width="100" align="center">
                <template #default="{ row }">{{ archiveStatusLabel(row.afterStatus) }}</template>
              </el-table-column>
              <el-table-column label="变更原因" prop="changeReason" min-width="160" show-overflow-tooltip />
              <el-table-column label="来源类型" prop="sourceType" width="100" show-overflow-tooltip />
              <el-table-column label="来源ID" prop="sourceId" width="95" show-overflow-tooltip />
              <el-table-column label="规则版本" prop="ruleVersion" width="85" align="center" />
              <el-table-column label="操作人" prop="operatorId" width="95" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.operatorId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="操作时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.operatedAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane v-if="hasPermission(PERM.location)" label="地点历史" name="location-history">
            <el-table v-loading="locationHistoryLoading" :data="locationHistory" border stripe size="small" empty-text="暂无地点历史">
              <el-table-column label="地点角色" width="100" align="center">
                <template #default="{ row }">{{ archiveLocationRoleLabel(row.locationRole) }}</template>
              </el-table-column>
              <el-table-column label="变更前地点" prop="beforeLocationId" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.beforeLocationId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="变更后地点" prop="afterLocationId" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.afterLocationId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="变更原因" prop="changeReason" min-width="150" show-overflow-tooltip />
              <el-table-column label="操作人" prop="operatorId" width="95" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.operatorId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="确认人" prop="confirmerId" width="95" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.confirmerId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="确认时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.confirmedAt) }}</template>
              </el-table-column>
              <el-table-column label="生效时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.effectiveAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane v-if="hasPermission(PERM.ownership)" label="归属记录" name="ownership">
            <el-table v-loading="ownershipsLoading" :data="ownerships" border stripe size="small" empty-text="暂无归属记录">
              <el-table-column label="关系类型" prop="relationType" width="100" show-overflow-tooltip />
              <el-table-column label="归属类型" width="105" align="center">
                <template #default="{ row }">{{ archiveOwnerTypeLabel(row.ownerType) }}</template>
              </el-table-column>
              <el-table-column label="归属部门" prop="deptId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="department" :value="row.deptId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="归属人员" prop="employeeId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="employee" :value="row.employeeId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="归属地点" prop="locationId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="当前" width="70" align="center">
                <template #default="{ row }">{{ row.isCurrent === 1 ? '是' : '否' }}</template>
              </el-table-column>
              <el-table-column label="生效开始" width="160">
                <template #default="{ row }">{{ formatDateTime(row.validFrom) }}</template>
              </el-table-column>
              <el-table-column label="生效结束" width="160">
                <template #default="{ row }">{{ formatDateTime(row.validTo) }}</template>
              </el-table-column>
              <el-table-column label="变更原因" prop="changeReason" min-width="140" show-overflow-tooltip />
              <el-table-column label="来源类型" prop="sourceType" width="95" show-overflow-tooltip />
              <el-table-column label="确认人" prop="confirmedBy" width="95" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="确认时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.confirmedAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-drawer>

    <el-dialog
      :model-value="statusVisible"
      title="资源档案状态变更"
      width="560px"
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="资源名称">{{ statusRow?.resourceName || '—' }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="archiveStatusTagType(statusRow?.status)" size="small">
            {{ archiveStatusLabel(statusRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.targetStatus" placeholder="请选择目标状态" style="width: 100%">
            <el-option
              v-for="item in statusTargetOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因" required>
          <el-input
            v-model="statusForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="必填，最多 1000 个字符"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleStatusVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="statusSaving" @click="handleStatusSubmit">确认变更</el-button>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="locationVisible"
      title="资源档案地点变更"
      width="580px"
      :close-on-click-modal="false"
      @update:model-value="handleLocationVisibleChange"
    >
      <el-form label-width="110px">
        <el-form-item label="资源名称">{{ locationRow?.resourceName || '—' }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="archiveStatusTagType(locationRow?.status)" size="small">
            {{ archiveStatusLabel(locationRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="当前地点">
          存放：<GadRefLabel kind="location" :value="locationRow?.currentLocationId" :company-id="companyKey" /> / 使用：<GadRefLabel kind="location" :value="locationRow?.currentUseLocationId" :company-id="companyKey" />
        </el-form-item>
        <el-form-item label="地点角色" required>
          <el-select v-model="locationForm.locationRole" placeholder="请选择地点角色" style="width: 100%">
            <el-option
              v-for="item in ARCHIVE_LOCATION_ROLE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更后地点" required>
          <GadRefInput v-model="locationForm.afterLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择变更后地点" />
        </el-form-item>
        <el-form-item label="确认人">
          <GadRefInput v-model="locationForm.confirmerId" kind="user" :company-id="companyKey" clearable placeholder="请选择确认人" />
        </el-form-item>
        <el-form-item label="生效时间">
          <el-date-picker
            v-model="locationForm.effectiveAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填"
            clearable
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="变更原因" required>
          <el-input
            v-model="locationForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="必填，最多 1000 个字符"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleLocationVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="locationSaving" @click="handleLocationSubmit">确认变更</el-button>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="ownershipVisible"
      title="资源档案归属变更"
      width="660px"
      :close-on-click-modal="false"
      @update:model-value="handleOwnershipVisibleChange"
    >
      <el-form label-width="110px">
        <el-form-item label="资源名称">{{ ownershipRow?.resourceName || '—' }}</el-form-item>
        <el-form-item label="归属关系" required>
          <el-select v-model="ownershipForm.relationType" placeholder="归属关系类型" style="width: 100%">
            <el-option
              v-for="item in ARCHIVE_OWNERSHIP_RELATION_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="归属类型">
          <el-select v-model="ownershipForm.ownerType" clearable placeholder="留空则按已填归属对象自动推导" style="width: 100%">
            <el-option
              v-for="item in ARCHIVE_OWNER_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="归属部门">
          <GadRefInput v-model="ownershipForm.deptId" kind="department" :company-id="companyKey" clearable placeholder="请选择归属部门" />
        </el-form-item>
        <el-form-item label="归属人员">
          <GadRefInput v-model="ownershipForm.employeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择归属人员" />
        </el-form-item>
        <el-form-item label="归属地点">
          <GadRefInput v-model="ownershipForm.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择归属地点" />
        </el-form-item>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="archive-page__form-tip"
          title="部门/人员/地点全部留空表示解除归属（UNASSIGNED）；存在任一归属对象时归属类型不可选择解除归属。"
        />
        <el-form-item label="生效时间">
          <el-date-picker
            v-model="ownershipForm.validFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填"
            clearable
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="来源类型">
          <el-input v-model="ownershipForm.sourceType" clearable maxlength="32" placeholder="选填，最多 32 个字符" />
        </el-form-item>
        <el-form-item label="来源ID">
          <el-input v-model="ownershipForm.sourceId" clearable maxlength="19" placeholder="选填，正整数ID" />
        </el-form-item>
        <el-form-item label="变更原因" required>
          <el-input
            v-model="ownershipForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="必填，最多 1000 个字符"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleOwnershipVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="ownershipSaving" @click="handleOwnershipSubmit">确认变更</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.archive-page__alert {
  margin-bottom: 12px;
}

.archive-page__filter {
  margin-bottom: 12px;
}

.archive-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.archive-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.archive-page__title {
  font-weight: 600;
}

.archive-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.archive-page__item-list {
  width: 100%;
}

.archive-page__item-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.archive-page__item-hint {
  font-size: 12px;
  color: #909399;
}

.archive-page__item-card {
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 10px;
  margin-bottom: 8px;
  background-color: #fafafa;
}

.archive-page__item-line {
  margin-top: 8px;
}

.archive-page__item-del {
  text-align: right;
}

.archive-page__form-tip {
  margin-bottom: 12px;
}
</style>
