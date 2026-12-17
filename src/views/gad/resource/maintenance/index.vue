<script setup name="GadResourceMaintenance" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  acceptMaintenance,
  cancelMaintenance,
  createMaintenance,
  finishMaintenance,
  getMaintenance,
  listMaintenances,
  planMaintenance,
  replaceMaintenanceLines,
  startMaintenance,
  updateMaintenance
} from '@/api/gad/resource/maintenance'
import {
  MAINTENANCE_CANCELLABLE_STATUSES,
  MAINTENANCE_LINE_RESULT_STATUS_OPTIONS,
  MAINTENANCE_LINES_EDITABLE_STATUSES,
  MAINTENANCE_SOURCE_TYPE_OPTIONS,
  MAINTENANCE_STATUS_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  maintenanceLineResultStatusLabel,
  maintenanceSourceTypeLabel,
  maintenanceStatusLabel,
  maintenanceStatusTagType,
  maintenanceTypeLabel,
  type ResourceMaintenanceLinePayload,
  type ResourceMaintenanceLineResultStatus,
  type ResourceMaintenanceLineVO,
  type ResourceMaintenanceQuery,
  type ResourceMaintenanceSourceType,
  type ResourceMaintenanceStatus,
  type ResourceMaintenanceType,
  type ResourceMaintenanceUpsertPayload,
  type ResourceMaintenanceVO
} from '@/types/gad/resource/maintenance'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源维护保养单列表及计划、开始、完成、验收、取消与项目维护页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:maintenance:list',
  query: 'gad:resource:maintenance:query',
  add: 'gad:resource:maintenance:add',
  edit: 'gad:resource:maintenance:edit',
  line: 'gad:resource:maintenance:line',
  plan: 'gad:resource:maintenance:plan',
  start: 'gad:resource:maintenance:start',
  finish: 'gad:resource:maintenance:finish',
  accept: 'gad:resource:maintenance:accept',
  cancel: 'gad:resource:maintenance:cancel'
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

function isCancel(error: unknown): boolean {
  return error === 'cancel' || error === 'close'
}

function isPositiveId(value: string): boolean {
  return /^[1-9]\d*$/.test(value)
}

function textOrDash(value?: string | number | null): string {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}

function toNumberOrUndefined(value?: string | number | null): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

function normalizeDateTime(value?: string | null): string {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 19)
}

function dateTimeToMillis(value: string): number {
  return new Date(value.replace(' ', 'T')).getTime()
}

async function confirmAction(message: string, title: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    return true
  } catch (error) {
    if (!isCancel(error)) ElMessage.error(errorMessage(error))
    return false
  }
}

async function promptReason(title: string, label: string, maxLen: number): Promise<string | null> {
  try {
    const result = await ElMessageBox.prompt(`请输入${label}`, title, {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputType: 'textarea',
      inputPlaceholder: `请输入${label}（不超过 ${maxLen} 个字符）`,
      inputValidator: (value: string) => {
        const text = (value ?? '').trim()
        if (text === '') return `${label}不能为空`
        if (text.length > maxLen) return `${label}不能超过 ${maxLen} 个字符`
        return true
      }
    })
    return result.value.trim()
  } catch (error) {
    if (!isCancel(error)) ElMessage.error(errorMessage(error))
    return null
  }
}

interface MaintenanceLineForm {
  itemCode: string
  itemName: string
  standardDesc: string
  resultDesc: string
  resultStatus: '' | ResourceMaintenanceLineResultStatus
  costAmount: number | undefined
  remark: string
}

function emptyLine(): MaintenanceLineForm {
  return {
    itemCode: '',
    itemName: '',
    standardDesc: '',
    resultDesc: '',
    resultStatus: '',
    costAmount: undefined,
    remark: ''
  }
}

function toLineForm(line: ResourceMaintenanceLineVO): MaintenanceLineForm {
  return {
    itemCode: line.itemCode ?? '',
    itemName: line.itemName ?? '',
    standardDesc: line.standardDesc ?? '',
    resultDesc: line.resultDesc ?? '',
    resultStatus: isLineResultStatus(line.resultStatus) ? line.resultStatus : '',
    costAmount: toNumberOrUndefined(line.costAmount),
    remark: line.remark ?? ''
  }
}

function isLineResultStatus(value?: string | null): value is ResourceMaintenanceLineResultStatus {
  return value === 'PASS' || value === 'FAIL' || value === 'NA'
}

function buildLinePayloads(source: MaintenanceLineForm[]): ResourceMaintenanceLinePayload[] | null {
  const payloads: ResourceMaintenanceLinePayload[] = []
  for (const [index, line] of source.entries()) {
    const prefix = `第 ${index + 1} 行`
    const itemCode = line.itemCode.trim()
    if (itemCode === '') {
      ElMessage.warning(`${prefix}保养项目编码不能为空`)
      return null
    }
    if (itemCode.length > 64) {
      ElMessage.warning(`${prefix}保养项目编码不能超过 64 个字符`)
      return null
    }
    const itemName = line.itemName.trim()
    if (itemName === '') {
      ElMessage.warning(`${prefix}保养项目名称不能为空`)
      return null
    }
    if (itemName.length > 128) {
      ElMessage.warning(`${prefix}保养项目名称不能超过 128 个字符`)
      return null
    }
    const standardDesc = line.standardDesc.trim()
    if (standardDesc.length > 1000) {
      ElMessage.warning(`${prefix}标准说明不能超过 1000 个字符`)
      return null
    }
    const resultDesc = line.resultDesc.trim()
    if (resultDesc.length > 1000) {
      ElMessage.warning(`${prefix}结果说明不能超过 1000 个字符`)
      return null
    }
    if (line.costAmount !== undefined && line.costAmount < 0) {
      ElMessage.warning(`${prefix}费用金额不能为负数`)
      return null
    }
    const remark = line.remark.trim()
    if (remark.length > 500) {
      ElMessage.warning(`${prefix}备注不能超过 500 个字符`)
      return null
    }
    payloads.push({
      itemCode,
      itemName,
      standardDesc: standardDesc === '' ? null : standardDesc,
      resultDesc: resultDesc === '' ? null : resultDesc,
      resultStatus: line.resultStatus === '' ? null : line.resultStatus,
      costAmount: line.costAmount === undefined ? null : line.costAmount,
      remark: remark === '' ? null : remark
    })
  }
  return payloads
}

const loading = ref(false)
const actionBusy = ref(false)
const rows = ref<ResourceMaintenanceVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  resourceId: '',
  status: '' as ResourceMaintenanceStatus | '',
  maintenanceType: '' as ResourceMaintenanceType | '',
  sourceType: '' as ResourceMaintenanceSourceType | '',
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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const params: ResourceMaintenanceQuery = {
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      resourceId: query.resourceId.trim() || undefined,
      status: query.status || undefined,
      maintenanceType: query.maintenanceType || undefined,
      sourceType: query.sourceType || undefined,
      keyword: query.keyword.trim() || undefined
    }
    const result = await listMaintenances(params)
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
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.resourceId = ''
  query.status = ''
  query.maintenanceType = ''
  query.sourceType = ''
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

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ResourceMaintenanceVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMaintenance(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: ResourceMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看维护保养详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

function refreshAfterAction(rowId?: string): void {
  void getList()
  if (detailVisible.value && (rowId === undefined || detailId.value === rowId)) {
    void loadDetail()
  }
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formLoading = ref(false)
const formSaving = ref(false)
let formDetailSeq = 0

const form = reactive({
  resourceId: '',
  maintenanceType: '' as ResourceMaintenanceType | '',
  sourceType: '' as ResourceMaintenanceSourceType | '',
  planStartAt: '',
  planEndAt: '',
  providerId: '',
  responsibleId: '',
  maintenanceContent: '',
  resultDescription: '',
  costAmount: undefined as number | undefined,
  currencyCode: '',
  ruleVersion: undefined as number | undefined
})

const formLines = ref<MaintenanceLineForm[]>([])

function resetForm(): void {
  form.resourceId = ''
  form.maintenanceType = ''
  form.sourceType = ''
  form.planStartAt = ''
  form.planEndAt = ''
  form.providerId = ''
  form.responsibleId = ''
  form.maintenanceContent = ''
  form.resultDescription = ''
  form.costAmount = undefined
  form.currencyCode = ''
  form.ruleVersion = undefined
  formLines.value = []
}

function isMaintenanceType(value?: string | null): value is ResourceMaintenanceType {
  return value === 'PREVENTIVE' || value === 'REPAIR' || value === 'INSPECTION'
    || value === 'CALIBRATION' || value === 'OTHER'
}

function isSourceType(value?: string | null): value is ResourceMaintenanceSourceType {
  return value === 'SCHEDULED' || value === 'TEMPORARY' || value === 'FAULT'
}

function fillForm(detailValue: ResourceMaintenanceVO): void {
  form.resourceId = detailValue.resourceId ?? ''
  form.maintenanceType = isMaintenanceType(detailValue.maintenanceType) ? detailValue.maintenanceType : ''
  form.sourceType = isSourceType(detailValue.sourceType) ? detailValue.sourceType : ''
  form.planStartAt = normalizeDateTime(detailValue.planStartAt)
  form.planEndAt = normalizeDateTime(detailValue.planEndAt)
  form.providerId = detailValue.providerId ?? ''
  form.responsibleId = detailValue.responsibleId ?? ''
  form.maintenanceContent = detailValue.maintenanceContent ?? ''
  form.resultDescription = detailValue.resultDescription ?? ''
  form.costAmount = toNumberOrUndefined(detailValue.costAmount)
  form.currencyCode = detailValue.currencyCode ?? ''
  form.ruleVersion = detailValue.ruleVersion === null || detailValue.ruleVersion === undefined
    ? undefined : detailValue.ruleVersion
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增维护保养权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: ResourceMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑维护保养权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的维护保养单可编辑')
    return
  }
  formMode.value = 'edit'
  editingId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = formDetailSeq + 1
  formDetailSeq = seq
  formLoading.value = true
  try {
    const result = await getMaintenance(row.id, companyKey.value)
    if (seq !== formDetailSeq) return
    fillForm(result)
  } catch (error) {
    if (seq !== formDetailSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formDetailSeq) formLoading.value = false
  }
}

function handleFormClosed(): void {
  formDetailSeq += 1
  formLoading.value = false
}

function addFormLine(): void {
  formLines.value.push(emptyLine())
}

function removeFormLine(index: number): void {
  formLines.value.splice(index, 1)
}

async function saveForm(): Promise<void> {
  if (formSaving.value) return
  const resourceId = form.resourceId.trim()
  if (!isPositiveId(resourceId)) {
    ElMessage.warning('资源ID必须为正整数')
    return
  }
  if (form.maintenanceType === '') {
    ElMessage.warning('请选择维护类型')
    return
  }
  if (form.sourceType === '') {
    ElMessage.warning('请选择来源类型')
    return
  }
  const planStartAt = form.planStartAt.trim()
  const planEndAt = form.planEndAt.trim()
  if (planStartAt !== '' && planEndAt !== '') {
    const startMillis = dateTimeToMillis(planStartAt)
    const endMillis = dateTimeToMillis(planEndAt)
    if (!Number.isNaN(startMillis) && !Number.isNaN(endMillis) && endMillis <= startMillis) {
      ElMessage.warning('计划结束时间必须晚于计划开始时间')
      return
    }
  }
  const providerId = form.providerId.trim()
  if (providerId !== '' && !isPositiveId(providerId)) {
    ElMessage.warning('服务商ID必须为正整数')
    return
  }
  const responsibleId = form.responsibleId.trim()
  if (responsibleId !== '' && !isPositiveId(responsibleId)) {
    ElMessage.warning('负责人ID必须为正整数')
    return
  }
  const maintenanceContent = form.maintenanceContent.trim()
  if (maintenanceContent.length > 2000) {
    ElMessage.warning('维护内容不能超过 2000 个字符')
    return
  }
  const resultDescription = form.resultDescription.trim()
  if (resultDescription.length > 2000) {
    ElMessage.warning('结果说明不能超过 2000 个字符')
    return
  }
  if (form.costAmount !== undefined && form.costAmount < 0) {
    ElMessage.warning('费用金额不能为负数')
    return
  }
  const currencyCode = form.currencyCode.trim()
  if (currencyCode.length > 8) {
    ElMessage.warning('币种编码不能超过 8 个字符')
    return
  }
  const payload: ResourceMaintenanceUpsertPayload = {
    companyId: companyKey.value,
    resourceId,
    maintenanceType: form.maintenanceType,
    sourceType: form.sourceType,
    planStartAt: planStartAt === '' ? null : planStartAt,
    planEndAt: planEndAt === '' ? null : planEndAt,
    providerId: providerId === '' ? null : providerId,
    responsibleId: responsibleId === '' ? null : responsibleId,
    maintenanceContent: maintenanceContent === '' ? null : maintenanceContent,
    resultDescription: resultDescription === '' ? null : resultDescription,
    costAmount: form.costAmount === undefined ? null : form.costAmount,
    currencyCode: currencyCode === '' ? null : currencyCode,
    ruleVersion: form.ruleVersion === undefined ? null : form.ruleVersion
  }
  if (formMode.value === 'create') {
    const lines = buildLinePayloads(formLines.value)
    if (lines === null) return
    payload.lines = lines
  }
  formSaving.value = true
  try {
    if (formMode.value === 'edit') {
      await updateMaintenance(editingId.value, payload)
      ElMessage.success('维护保养单已更新（保养项目请在「维护项目」中单独维护）')
    } else {
      await createMaintenance(payload)
      ElMessage.success('维护保养单已创建')
    }
    formVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSaving.value = false
  }
}

const linesVisible = ref(false)
const linesLoading = ref(false)
const linesSaving = ref(false)
const linesTarget = ref<ResourceMaintenanceVO | null>(null)
const editLines = ref<MaintenanceLineForm[]>([])
let linesRequestSeq = 0

async function openLines(row: ResourceMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.line)) {
    ElMessage.warning('当前用户没有维护保养项目权限')
    return
  }
  if (!MAINTENANCE_LINES_EDITABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('仅草稿或已计划状态的维护保养单允许维护保养项目')
    return
  }
  linesTarget.value = row
  editLines.value = []
  linesVisible.value = true
  const seq = linesRequestSeq + 1
  linesRequestSeq = seq
  linesLoading.value = true
  try {
    const result = await getMaintenance(row.id, companyKey.value)
    if (seq !== linesRequestSeq) return
    editLines.value = (result.lines ?? []).map((line: ResourceMaintenanceLineVO) => toLineForm(line))
  } catch (error) {
    if (seq !== linesRequestSeq) return
    ElMessage.error(errorMessage(error))
    linesVisible.value = false
  } finally {
    if (seq === linesRequestSeq) linesLoading.value = false
  }
}

function handleLinesClosed(): void {
  linesRequestSeq += 1
  linesLoading.value = false
  linesTarget.value = null
}

function addEditLine(): void {
  editLines.value.push(emptyLine())
}

function removeEditLine(index: number): void {
  editLines.value.splice(index, 1)
}

async function saveLines(): Promise<void> {
  const target = linesTarget.value
  if (target === null || linesSaving.value) return
  const payloads = buildLinePayloads(editLines.value)
  if (payloads === null) return
  linesSaving.value = true
  try {
    await replaceMaintenanceLines(target.id, companyKey.value, payloads)
    ElMessage.success('保养项目已保存')
    linesVisible.value = false
    refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    linesSaving.value = false
  }
}

const finishVisible = ref(false)
const finishSaving = ref(false)
const finishTarget = ref<ResourceMaintenanceVO | null>(null)
const finishForm = reactive({ resultDescription: '' })

function openFinish(row: ResourceMaintenanceVO): void {
  if (!hasPermission(PERM.finish)) {
    ElMessage.warning('当前用户没有完成维护保养权限')
    return
  }
  if (row.status !== 'PROCESSING') {
    ElMessage.warning('仅处理中状态的维护保养单可完成')
    return
  }
  finishTarget.value = row
  finishForm.resultDescription = ''
  finishVisible.value = true
}

async function saveFinish(): Promise<void> {
  const target = finishTarget.value
  if (target === null || finishSaving.value) return
  const resultDescription = finishForm.resultDescription.trim()
  if (resultDescription === '') {
    ElMessage.warning('请输入维护结果说明')
    return
  }
  if (resultDescription.length > 2000) {
    ElMessage.warning('维护结果说明不能超过 2000 个字符')
    return
  }
  finishSaving.value = true
  try {
    await finishMaintenance(target.id, companyKey.value, resultDescription)
    ElMessage.success('维护保养已完成，待验收')
    finishVisible.value = false
    refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    finishSaving.value = false
  }
}

async function handlePlan(row: ResourceMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.plan)) {
    ElMessage.warning('当前用户没有计划维护保养权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的维护保养单可计划')
    return
  }
  if (!(await confirmAction(`确认计划维护保养单 ${row.maintenanceNo} ？`, '计划维护'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await planMaintenance(row.id, companyKey.value)
    ElMessage.success('维护保养单已计划')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleStart(row: ResourceMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.start)) {
    ElMessage.warning('当前用户没有开始维护保养权限')
    return
  }
  if (row.status !== 'PLANNED') {
    ElMessage.warning('仅已计划状态的维护保养单可开始')
    return
  }
  if (!(await confirmAction(`确认开始维护保养单 ${row.maintenanceNo} ？开始后资源将进入维护中状态。`, '开始维护'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await startMaintenance(row.id, companyKey.value)
    ElMessage.success('维护保养已开始')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleAccept(row: ResourceMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.accept)) {
    ElMessage.warning('当前用户没有验收维护保养权限')
    return
  }
  if (row.status !== 'WAIT_ACCEPTANCE') {
    ElMessage.warning('仅待验收状态的维护保养单可验收')
    return
  }
  if (!(await confirmAction(`确认验收通过维护保养单 ${row.maintenanceNo} ？验收后工单关闭。`, '验收维护'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await acceptMaintenance(row.id, companyKey.value)
    ElMessage.success('维护保养已验收完成')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleCancel(row: ResourceMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消维护保养权限')
    return
  }
  if (!MAINTENANCE_CANCELLABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('当前状态不允许取消')
    return
  }
  const reason = await promptReason(`取消维护保养 - ${row.maintenanceNo}`, '取消原因', 500)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await cancelMaintenance(row.id, companyKey.value, reason)
    ElMessage.success('维护保养单已取消')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  linesVisible.value = false
  finishVisible.value = false
  detailVisible.value = false
  formDetailSeq += 1
  linesRequestSeq += 1
  detailRequestSeq += 1
  formLoading.value = false
  linesLoading.value = false
  detailLoading.value = false
  detail.value = null
  linesTarget.value = null
  finishTarget.value = null
  query.pageNum = 1
  rows.value = []
  total.value = 0
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="mnt-page app-container">

    <el-card shadow="never" class="mnt-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="资源ID">
          <el-input
            v-model="query.resourceId"
            clearable
            maxlength="19"
            placeholder="精确匹配资源ID"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="维护类型">
          <el-select v-model="query.maintenanceType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in MAINTENANCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源类型">
          <el-select v-model="query.sourceType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in MAINTENANCE_SOURCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in MAINTENANCE_STATUS_OPTIONS"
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
            maxlength="80"
            placeholder="维护单号"
            style="width: 160px"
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
        <div class="mnt-page__toolbar">
          <span class="mnt-page__title">维护保养</span>
          <div class="mnt-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增维护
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
        empty-text="暂无维护保养单"
      >
        <el-table-column label="维护单号" prop="maintenanceNo" min-width="165" show-overflow-tooltip />
        <el-table-column label="资源ID" prop="resourceId" min-width="105" show-overflow-tooltip />
        <el-table-column label="维护类型" width="115" align="center">
          <template #default="{ row }">
            {{ maintenanceTypeLabel(row.maintenanceType) }}
          </template>
        </el-table-column>
        <el-table-column label="来源类型" width="100" align="center">
          <template #default="{ row }">
            {{ maintenanceSourceTypeLabel(row.sourceType) }}
          </template>
        </el-table-column>
        <el-table-column label="计划开始" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.planStartAt) }}
          </template>
        </el-table-column>
        <el-table-column label="计划结束" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.planEndAt) }}
          </template>
        </el-table-column>
        <el-table-column label="实际开始" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actualStartAt) }}
          </template>
        </el-table-column>
        <el-table-column label="实际结束" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actualEndAt) }}
          </template>
        </el-table-column>
        <el-table-column label="服务商" min-width="95">
          <template #default="{ row }">
            {{ textOrDash(row.providerId) }}
          </template>
        </el-table-column>
        <el-table-column label="负责人" min-width="95">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.responsibleId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="状态" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="maintenanceStatusTagType(row.status)" size="small">
              {{ maintenanceStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="费用" width="120" align="right">
          <template #default="{ row }">
            {{ textOrDash(row.costAmount) }}
            <span v-if="row.currencyCode"> {{ row.currencyCode }}</span>
          </template>
        </el-table-column>
        <el-table-column label="创建人" min-width="95">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.createdBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="310" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit) && row.status === 'DRAFT'"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.line) && MAINTENANCE_LINES_EDITABLE_STATUSES.includes(row.status)"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openLines(row)"
            >
              维护项目
            </el-button>
            <el-button
              v-if="hasPermission(PERM.plan) && row.status === 'DRAFT'"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="handlePlan(row)"
            >
              计划
            </el-button>
            <el-button
              v-if="hasPermission(PERM.start) && row.status === 'PLANNED'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleStart(row)"
            >
              开始
            </el-button>
            <el-button
              v-if="hasPermission(PERM.finish) && row.status === 'PROCESSING'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="openFinish(row)"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.accept) && row.status === 'WAIT_ACCEPTANCE'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleAccept(row)"
            >
              验收
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && MAINTENANCE_CANCELLABLE_STATUSES.includes(row.status)"
              link
              type="danger"
              size="small"
              :disabled="actionBusy"
              @click="handleCancel(row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="mnt-page__pagination">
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
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑维护保养' : '新增维护保养'"
      width="1000px"
      top="5vh"
      :close-on-click-modal="false"
      @closed="handleFormClosed"
    >
      <el-form :model="form" label-width="120px" v-loading="formLoading">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="资源ID" required>
              <el-input v-model="form.resourceId" maxlength="19" placeholder="资源档案数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="维护类型" required>
              <el-select v-model="form.maintenanceType" placeholder="请选择维护类型" style="width: 100%">
                <el-option
                  v-for="item in MAINTENANCE_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源类型" required>
              <el-select v-model="form.sourceType" placeholder="请选择来源类型" style="width: 100%">
                <el-option
                  v-for="item in MAINTENANCE_SOURCE_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划开始时间">
              <el-date-picker
                v-model="form.planStartAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划结束时间">
              <el-date-picker
                v-model="form.planEndAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填，需晚于计划开始时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="服务商ID">
              <el-input v-model="form.providerId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="负责人">
              <GadRefInput v-model="form.responsibleId" kind="user" :company-id="companyKey" clearable placeholder="请选择负责人" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="费用金额">
              <el-input-number
                v-model="form.costAmount"
                :min="0"
                :controls="false"
                placeholder="选填，不小于 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种编码">
              <el-input v-model="form.currencyCode" maxlength="8" placeholder="选填，如 CNY" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="维护内容">
              <el-input
                v-model="form.maintenanceContent"
                type="textarea"
                :rows="2"
                maxlength="2000"
                show-word-limit
                placeholder="选填，不超过 2000 个字符"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="结果说明">
              <el-input
                v-model="form.resultDescription"
                type="textarea"
                :rows="2"
                maxlength="2000"
                show-word-limit
                placeholder="选填，不超过 2000 个字符"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item v-if="formMode === 'create'" label="保养项目">
          <div class="mnt-page__lines">
            <div class="mnt-page__lines-actions">
              <el-button type="primary" plain size="small" @click="addFormLine">添加项目</el-button>
              <span class="mnt-page__hint">保养项目为选填；创建后可在草稿或已计划状态通过「维护项目」继续维护。</span>
            </div>
            <el-table :data="formLines" border size="small" empty-text="暂无保养项目">
              <el-table-column label="项目编码" min-width="120">
                <template #default="{ row }">
                  <el-input v-model="row.itemCode" maxlength="64" placeholder="必填" />
                </template>
              </el-table-column>
              <el-table-column label="项目名称" min-width="140">
                <template #default="{ row }">
                  <el-input v-model="row.itemName" maxlength="128" placeholder="必填" />
                </template>
              </el-table-column>
              <el-table-column label="标准说明" min-width="150">
                <template #default="{ row }">
                  <el-input v-model="row.standardDesc" maxlength="1000" placeholder="选填" />
                </template>
              </el-table-column>
              <el-table-column label="结果说明" min-width="140">
                <template #default="{ row }">
                  <el-input v-model="row.resultDesc" maxlength="1000" placeholder="选填" />
                </template>
              </el-table-column>
              <el-table-column label="结果判定" width="110">
                <template #default="{ row }">
                  <el-select v-model="row.resultStatus" clearable placeholder="选填" style="width: 100%">
                    <el-option
                      v-for="item in MAINTENANCE_LINE_RESULT_STATUS_OPTIONS"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column label="费用" width="120">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.costAmount"
                    :min="0"
                    :controls="false"
                    placeholder="选填"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="备注" min-width="130">
                <template #default="{ row }">
                  <el-input v-model="row.remark" maxlength="500" placeholder="选填" />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="70" align="center" fixed="right">
                <template #default="{ $index }">
                  <el-button link type="danger" size="small" @click="removeFormLine($index)">
                    删除
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </el-form-item>
        <el-alert
          v-else
          type="info"
          :closable="false"
          show-icon
          title="编辑仅更新维护单表头信息；保养项目请在列表「维护项目」中单独维护（仅草稿或已计划状态可维护）。"
        />
      </el-form>
      <template #footer>
        <div class="mnt-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSaving" @click="saveForm">
            {{ formMode === 'edit' ? '保存修改' : '新增维护' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="linesVisible"
      title="维护保养项目"
      width="1120px"
      top="5vh"
      :close-on-click-modal="false"
      @closed="handleLinesClosed"
    >
      <div v-loading="linesLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="mnt-page__dialog-alert"
          :title="`维护单 ${linesTarget?.maintenanceNo ?? ''}：保存将整体替换全部保养项目，允许保存为空列表。`"
        />
        <div class="mnt-page__lines-actions">
          <el-button type="primary" plain size="small" @click="addEditLine">添加项目</el-button>
          <span class="mnt-page__hint">项目编码与项目名称必填；费用金额不得为负数。</span>
        </div>
        <el-table :data="editLines" border size="small" empty-text="暂无保养项目">
          <el-table-column label="项目编码" min-width="120">
            <template #default="{ row }">
              <el-input v-model="row.itemCode" maxlength="64" placeholder="必填" />
            </template>
          </el-table-column>
          <el-table-column label="项目名称" min-width="140">
            <template #default="{ row }">
              <el-input v-model="row.itemName" maxlength="128" placeholder="必填" />
            </template>
          </el-table-column>
          <el-table-column label="标准说明" min-width="150">
            <template #default="{ row }">
              <el-input v-model="row.standardDesc" maxlength="1000" placeholder="选填" />
            </template>
          </el-table-column>
          <el-table-column label="结果说明" min-width="140">
            <template #default="{ row }">
              <el-input v-model="row.resultDesc" maxlength="1000" placeholder="选填" />
            </template>
          </el-table-column>
          <el-table-column label="结果判定" width="110">
            <template #default="{ row }">
              <el-select v-model="row.resultStatus" clearable placeholder="选填" style="width: 100%">
                <el-option
                  v-for="item in MAINTENANCE_LINE_RESULT_STATUS_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="费用" width="120">
            <template #default="{ row }">
              <el-input-number
                v-model="row.costAmount"
                :min="0"
                :controls="false"
                placeholder="选填"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="备注" min-width="130">
            <template #default="{ row }">
              <el-input v-model="row.remark" maxlength="500" placeholder="选填" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="70" align="center" fixed="right">
            <template #default="{ $index }">
              <el-button link type="danger" size="small" @click="removeEditLine($index)">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <div class="mnt-page__footer">
          <el-button @click="linesVisible = false">取 消</el-button>
          <el-button type="primary" :loading="linesSaving" @click="saveLines">保存项目</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="finishVisible" title="完成维护保养" width="560px" :close-on-click-modal="false">
      <el-form label-width="110px">
        <el-form-item label="维护单号">
          <el-input :model-value="finishTarget?.maintenanceNo ?? ''" disabled />
        </el-form-item>
        <el-form-item label="结果说明" required>
          <el-input
            v-model="finishForm.resultDescription"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="请输入维护结果说明（不超过 2000 个字符）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="mnt-page__footer">
          <el-button @click="finishVisible = false">取 消</el-button>
          <el-button type="primary" :loading="finishSaving" @click="saveFinish">确认完成</el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="维护保养详情" size="960px" @closed="handleDetailClosed">
      <div v-loading="detailLoading" class="mnt-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="维护单号">{{ textOrDash(detail.maintenanceNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="maintenanceStatusTagType(detail.status)" size="small">
              {{ maintenanceStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="资源ID">{{ textOrDash(detail.resourceId) }}</el-descriptions-item>
          <el-descriptions-item label="维护类型">{{ maintenanceTypeLabel(detail.maintenanceType) }}</el-descriptions-item>
          <el-descriptions-item label="来源类型">{{ maintenanceSourceTypeLabel(detail.sourceType) }}</el-descriptions-item>
          <el-descriptions-item label="计划开始时间">{{ formatDateTime(detail.planStartAt) }}</el-descriptions-item>
          <el-descriptions-item label="计划结束时间">{{ formatDateTime(detail.planEndAt) }}</el-descriptions-item>
          <el-descriptions-item label="实际开始时间">{{ formatDateTime(detail.actualStartAt) }}</el-descriptions-item>
          <el-descriptions-item label="实际结束时间">{{ formatDateTime(detail.actualEndAt) }}</el-descriptions-item>
          <el-descriptions-item label="服务商ID">{{ textOrDash(detail.providerId) }}</el-descriptions-item>
          <el-descriptions-item label="负责人"><GadRefLabel kind="person" :value="detail.responsibleId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="费用金额">{{ textOrDash(detail.costAmount) }}</el-descriptions-item>
          <el-descriptions-item label="币种编码">{{ textOrDash(detail.currencyCode) }}</el-descriptions-item>
          <el-descriptions-item label="维护内容" :span="2">
            {{ textOrDash(detail.maintenanceContent) }}
          </el-descriptions-item>
          <el-descriptions-item label="结果说明" :span="2">
            {{ textOrDash(detail.resultDescription) }}
          </el-descriptions-item>
          <el-descriptions-item label="验收人"><GadRefLabel kind="person" :value="detail.acceptedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="验收时间">{{ formatDateTime(detail.acceptedAt) }}</el-descriptions-item>
          <el-descriptions-item label="规则版本">{{ textOrDash(detail.ruleVersion) }}</el-descriptions-item>
          <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <div class="mnt-page__detail-title">保养项目</div>
          <el-table :data="detail.lines ?? []" border size="small" empty-text="暂无保养项目">
            <el-table-column label="行号" width="66" align="center">
              <template #default="{ row }">
                {{ textOrDash(row.lineNo) }}
              </template>
            </el-table-column>
            <el-table-column label="项目编码" min-width="110" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.itemCode) }}
              </template>
            </el-table-column>
            <el-table-column label="项目名称" min-width="130" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.itemName) }}
              </template>
            </el-table-column>
            <el-table-column label="标准说明" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.standardDesc) }}
              </template>
            </el-table-column>
            <el-table-column label="结果说明" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.resultDesc) }}
              </template>
            </el-table-column>
            <el-table-column label="结果判定" width="90" align="center">
              <template #default="{ row }">
                {{ maintenanceLineResultStatusLabel(row.resultStatus) }}
              </template>
            </el-table-column>
            <el-table-column label="费用" width="100" align="right">
              <template #default="{ row }">
                {{ textOrDash(row.costAmount) }}
              </template>
            </el-table-column>
            <el-table-column label="备注" min-width="130" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.remark) }}
              </template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.mnt-page__alert {
  margin-bottom: 12px;
}

.mnt-page__filter {
  margin-bottom: 12px;
}

.mnt-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.mnt-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.mnt-page__title {
  font-size: 15px;
  font-weight: 600;
}

.mnt-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.mnt-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.mnt-page__hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.mnt-page__lines {
  width: 100%;
}

.mnt-page__lines-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.mnt-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.mnt-page__dialog-alert {
  margin-bottom: 10px;
}

.mnt-page__detail-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
}
</style>
