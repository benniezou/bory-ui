<script setup name="GadResourceImportBatch" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelImportBatch,
  confirmImportBatch,
  createImportBatch,
  getImportBatch,
  listImportBatches,
  precheckImportBatch,
  replaceImportLines
} from '@/api/gad/resource/import-batch'
import {
  IMPORT_CANCELLABLE_STATUSES,
  IMPORT_LINES_EDITABLE_STATUSES,
  IMPORT_PRECHECKABLE_STATUSES,
  IMPORT_STATUS_OPTIONS,
  IMPORT_TYPE_OPTIONS,
  importLineStatusLabel,
  importLineStatusTagType,
  importStatusLabel,
  importStatusTagType,
  importTypeLabel,
  type ResourceImportBatchCreatePayload,
  type ResourceImportBatchDetailVO,
  type ResourceImportBatchVO,
  type ResourceImportLinePayload,
  type ResourceImportLineVO,
  type ResourceImportStatus,
  type ResourceImportType
} from '@/types/gad/resource/import-batch'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源导入批次维护、预检、确认导入与取消页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:import:list',
  query: 'gad:resource:import:query',
  add: 'gad:resource:import:add',
  line: 'gad:resource:import:line',
  precheck: 'gad:resource:import:precheck',
  confirm: 'gad:resource:import:confirm',
  cancel: 'gad:resource:import:cancel'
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

function isJsonValue(value: string): boolean {
  const text = value.trim()
  if (text === '') return false
  try {
    const parsed: unknown = JSON.parse(text)
    return parsed !== null
  } catch {
    return false
  }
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

async function promptOptionalReason(title: string, label: string, maxLen: number): Promise<string | null> {
  try {
    const result = await ElMessageBox.prompt(`请输入${label}（选填）`, title, {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputType: 'textarea',
      inputPlaceholder: `选填，不超过 ${maxLen} 个字符`,
      inputValidator: (value: string) => {
        const text = (value ?? '').trim()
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

interface ImportLineForm {
  rowNo: number | undefined
  idempotencyKey: string
  originalRecordKey: string
  rawData: string
  normalizedData: string
  validationResult: string
  errorMessage: string
}

function newLineForm(rowNo: number): ImportLineForm {
  return {
    rowNo,
    idempotencyKey: `line-${rowNo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    originalRecordKey: '',
    rawData: '',
    normalizedData: '',
    validationResult: '',
    errorMessage: ''
  }
}

function toLineForm(line: ResourceImportLineVO): ImportLineForm {
  return {
    rowNo: line.rowNo === null || line.rowNo === undefined ? undefined : line.rowNo,
    idempotencyKey: line.idempotencyKey ?? '',
    originalRecordKey: line.originalRecordKey ?? '',
    rawData: line.rawData ?? '',
    normalizedData: line.normalizedData ?? '',
    validationResult: line.validationResult ?? '',
    errorMessage: line.errorMessage ?? ''
  }
}

function buildLinePayloads(source: ImportLineForm[]): ResourceImportLinePayload[] | null {
  const payloads: ResourceImportLinePayload[] = []
  const rowNos = new Set<number>()
  const keys = new Set<string>()
  for (const [index, line] of source.entries()) {
    const prefix = `第 ${index + 1} 行`
    if (line.rowNo === undefined || !Number.isInteger(line.rowNo) || line.rowNo <= 0) {
      ElMessage.warning(`${prefix}Excel行号必须为大于 0 的整数`)
      return null
    }
    if (rowNos.has(line.rowNo)) {
      ElMessage.warning(`导入明细行号重复：${line.rowNo}`)
      return null
    }
    rowNos.add(line.rowNo)
    const key = line.idempotencyKey.trim()
    if (key === '') {
      ElMessage.warning(`${prefix}明细幂等标识不能为空`)
      return null
    }
    if (key.length > 128) {
      ElMessage.warning(`${prefix}明细幂等标识不能超过 128 个字符`)
      return null
    }
    if (keys.has(key)) {
      ElMessage.warning(`导入明细幂等标识重复：${key}`)
      return null
    }
    keys.add(key)
    const originalRecordKey = line.originalRecordKey.trim()
    if (originalRecordKey.length > 128) {
      ElMessage.warning(`${prefix}原系统记录标识不能超过 128 个字符`)
      return null
    }
    if (!isJsonValue(line.rawData)) {
      ElMessage.warning(`${prefix}原始导入数据必须是合法的 JSON`)
      return null
    }
    if (line.normalizedData.trim() !== '' && !isJsonValue(line.normalizedData)) {
      ElMessage.warning(`${prefix}标准化数据必须是合法的 JSON`)
      return null
    }
    if (line.validationResult.trim() !== '' && !isJsonValue(line.validationResult)) {
      ElMessage.warning(`${prefix}校验结果必须是合法的 JSON`)
      return null
    }
    payloads.push({
      rowNo: line.rowNo,
      idempotencyKey: key,
      originalRecordKey: originalRecordKey === '' ? null : originalRecordKey,
      rawData: line.rawData.trim(),
      normalizedData: line.normalizedData.trim() === '' ? null : line.normalizedData.trim(),
      validationResult: line.validationResult.trim() === '' ? null : line.validationResult.trim(),
      errorMessage: line.errorMessage.trim() === '' ? null : line.errorMessage.trim()
    })
  }
  return payloads
}

const loading = ref(false)
const actionBusy = ref(false)
const rows = ref<ResourceImportBatchVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  importType: '' as ResourceImportType | '',
  status: '' as ResourceImportStatus | '',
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
    const result = await listImportBatches({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      importType: query.importType || undefined,
      status: query.status || undefined,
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
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.importType = ''
  query.status = ''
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
const detail = ref<ResourceImportBatchDetailVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getImportBatch(detailId.value, companyKey.value)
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

async function openDetail(row: ResourceImportBatchVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看导入批次详情的权限')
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

const createVisible = ref(false)
const createSaving = ref(false)
const createForm = reactive({
  importType: '' as ResourceImportType | '',
  fileName: '',
  fileRelationId: '',
  fileHash: ''
})
const createLines = ref<ImportLineForm[]>([])

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增导入批次权限')
    return
  }
  createForm.importType = ''
  createForm.fileName = ''
  createForm.fileRelationId = ''
  createForm.fileHash = ''
  createLines.value = []
  createVisible.value = true
}

function addCreateLine(): void {
  createLines.value.push(newLineForm(createLines.value.length + 1))
}

function removeCreateLine(index: number): void {
  createLines.value.splice(index, 1)
}

async function saveCreate(): Promise<void> {
  if (createSaving.value) return
  if (createForm.importType === '') {
    ElMessage.warning('请选择导入类型')
    return
  }
  const fileName = createForm.fileName.trim()
  if (fileName === '') {
    ElMessage.warning('请输入原始文件名')
    return
  }
  if (fileName.length > 255) {
    ElMessage.warning('原始文件名不能超过 255 个字符')
    return
  }
  const fileRelationId = createForm.fileRelationId.trim()
  if (fileRelationId !== '' && !isPositiveId(fileRelationId)) {
    ElMessage.warning('文件附件关系ID必须为正整数')
    return
  }
  const fileHash = createForm.fileHash.trim()
  if (fileHash.length > 128) {
    ElMessage.warning('文件摘要不能超过 128 个字符')
    return
  }
  const lines = buildLinePayloads(createLines.value)
  if (lines === null) return
  const payload: ResourceImportBatchCreatePayload = {
    companyId: companyKey.value,
    importType: createForm.importType,
    fileName,
    fileRelationId: fileRelationId === '' ? null : fileRelationId,
    fileHash: fileHash === '' ? null : fileHash,
    lines
  }
  createSaving.value = true
  try {
    await createImportBatch(payload)
    ElMessage.success('导入批次已创建')
    createVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    createSaving.value = false
  }
}

const linesVisible = ref(false)
const linesLoading = ref(false)
const linesSaving = ref(false)
const linesTarget = ref<ResourceImportBatchVO | null>(null)
const editLines = ref<ImportLineForm[]>([])
let linesRequestSeq = 0

async function openLines(row: ResourceImportBatchVO): Promise<void> {
  if (!hasPermission(PERM.line)) {
    ElMessage.warning('当前用户没有维护导入明细权限')
    return
  }
  if (!IMPORT_LINES_EDITABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('仅已上传或预检异常状态的导入批次允许维护明细')
    return
  }
  linesTarget.value = row
  editLines.value = []
  linesVisible.value = true
  const seq = linesRequestSeq + 1
  linesRequestSeq = seq
  linesLoading.value = true
  try {
    const result = await getImportBatch(row.id, companyKey.value)
    if (seq !== linesRequestSeq) return
    editLines.value = result.lines.map((line: ResourceImportLineVO) => toLineForm(line))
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
  const nextRowNo = editLines.value.reduce((max: number, item: ImportLineForm) => {
    const current = item.rowNo ?? 0
    return current > max ? current : max
  }, 0) + 1
  editLines.value.push(newLineForm(nextRowNo))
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
    await replaceImportLines(target.id, companyKey.value, payloads)
    ElMessage.success('导入明细已保存')
    linesVisible.value = false
    refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    linesSaving.value = false
  }
}

async function handlePrecheck(row: ResourceImportBatchVO): Promise<void> {
  if (!hasPermission(PERM.precheck)) {
    ElMessage.warning('当前用户没有预检导入批次权限')
    return
  }
  if (!IMPORT_PRECHECKABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('仅已上传或预检异常状态的导入批次允许预检')
    return
  }
  if (!(await confirmAction(`确认对导入批次 ${row.batchNo} 执行预检？预检将逐行校验并标记合法/异常明细。`, '预检导入批次'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await precheckImportBatch(row.id, companyKey.value)
    ElMessage.success('预检已执行，请查看批次最新状态与明细校验结果')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleConfirm(row: ResourceImportBatchVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认导入权限')
    return
  }
  if (row.status !== 'READY') {
    ElMessage.warning('仅预检就绪状态的导入批次可确认导入')
    return
  }
  if (!(await confirmAction(`确认导入批次 ${row.batchNo} ？系统将按有效明细创建资源档案。`, '确认导入'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await confirmImportBatch(row.id, companyKey.value)
    ElMessage.success('导入确认已提交，系统将执行资源导入')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleCancel(row: ResourceImportBatchVO): Promise<void> {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消导入批次权限')
    return
  }
  if (!IMPORT_CANCELLABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('当前状态不允许取消')
    return
  }
  const reason = await promptOptionalReason(`取消导入批次 - ${row.batchNo}`, '取消原因', 1000)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await cancelImportBatch(row.id, companyKey.value, reason)
    ElMessage.success('导入批次已取消')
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
  createVisible.value = false
  linesVisible.value = false
  detailVisible.value = false
  linesRequestSeq += 1
  detailRequestSeq += 1
  linesLoading.value = false
  detailLoading.value = false
  detail.value = null
  linesTarget.value = null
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
  <div class="imp-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="imp-page__alert"
      title="当前未解析到公司上下文，无法加载导入批次数据，请先选择公司。"
    />

    <el-card shadow="never" class="imp-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="导入类型">
          <el-select v-model="query.importType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in IMPORT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in IMPORT_STATUS_OPTIONS"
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
            placeholder="批次号/文件名"
            style="width: 190px"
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
        <div class="imp-page__toolbar">
          <span class="imp-page__title">导入批次</span>
          <div class="imp-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增批次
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
        empty-text="暂无导入批次"
      >
        <el-table-column label="批次号" prop="batchNo" min-width="170" show-overflow-tooltip />
        <el-table-column label="导入类型" width="100" align="center">
          <template #default="{ row }">
            {{ importTypeLabel(row.importType) }}
          </template>
        </el-table-column>
        <el-table-column label="原始文件名" prop="fileName" min-width="180" show-overflow-tooltip />
        <el-table-column label="总行数" width="80" align="right">
          <template #default="{ row }">
            {{ textOrDash(row.totalRows) }}
          </template>
        </el-table-column>
        <el-table-column label="有效行" width="80" align="right">
          <template #default="{ row }">
            {{ textOrDash(row.validRows) }}
          </template>
        </el-table-column>
        <el-table-column label="异常行" width="80" align="right">
          <template #default="{ row }">
            {{ textOrDash(row.errorRows) }}
          </template>
        </el-table-column>
        <el-table-column label="成功行" width="80" align="right">
          <template #default="{ row }">
            {{ textOrDash(row.successRows) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="importStatusTagType(row.status)" size="small">
              {{ importStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="申请人" min-width="100">
          <template #default="{ row }">
            {{ textOrDash(row.operatorId) }}
          </template>
        </el-table-column>
        <el-table-column label="预检时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.precheckAt) }}
          </template>
        </el-table-column>
        <el-table-column label="确认时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.confirmedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="完成时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.completedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="300" fixed="right">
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
              v-if="hasPermission(PERM.line) && IMPORT_LINES_EDITABLE_STATUSES.includes(row.status)"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openLines(row)"
            >
              维护明细
            </el-button>
            <el-button
              v-if="hasPermission(PERM.precheck) && IMPORT_PRECHECKABLE_STATUSES.includes(row.status)"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="handlePrecheck(row)"
            >
              预检
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.status === 'READY'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleConfirm(row)"
            >
              确认导入
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && IMPORT_CANCELLABLE_STATUSES.includes(row.status)"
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

      <div class="imp-page__pagination">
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

    <el-dialog v-model="createVisible" title="新增导入批次" width="1120px" top="5vh" :close-on-click-modal="false">
      <el-form :model="createForm" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="导入类型" required>
              <el-select v-model="createForm.importType" placeholder="请选择导入类型" style="width: 100%">
                <el-option
                  v-for="item in IMPORT_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="原始文件名" required>
              <el-input
                v-model="createForm.fileName"
                maxlength="255"
                placeholder="如 resources.xlsx"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="文件附件ID">
              <el-input v-model="createForm.fileRelationId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="文件摘要">
              <el-input v-model="createForm.fileHash" maxlength="128" placeholder="选填，不超过 128 个字符" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="导入明细">
          <div class="imp-page__lines">
            <div class="imp-page__lines-actions">
              <el-button type="primary" plain size="small" @click="addCreateLine">添加明细</el-button>
              <span class="imp-page__hint">
                明细为选填，可在批次创建后再维护；原始导入数据必须为合法 JSON 对象，如
                {"resourceName":"示例","categoryId":1,"managementMode":"INDIVIDUAL","quantity":1}。
              </span>
            </div>
            <el-table :data="createLines" border size="small" empty-text="暂无导入明细">
              <el-table-column label="行号" width="100">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.rowNo"
                    :min="1"
                    :step="1"
                    :precision="0"
                    :controls="false"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="幂等标识" min-width="170">
                <template #default="{ row }">
                  <el-input v-model="row.idempotencyKey" maxlength="128" placeholder="唯一标识" />
                </template>
              </el-table-column>
              <el-table-column label="原系统记录标识" min-width="130">
                <template #default="{ row }">
                  <el-input v-model="row.originalRecordKey" maxlength="128" placeholder="选填" />
                </template>
              </el-table-column>
              <el-table-column label="原始导入数据(JSON)" min-width="220">
                <template #default="{ row }">
                  <el-input
                    v-model="row.rawData"
                    type="textarea"
                    :autosize="{ minRows: 1, maxRows: 4 }"
                    placeholder="必须为合法 JSON"
                  />
                </template>
              </el-table-column>
              <el-table-column label="标准化数据(JSON)" min-width="160">
                <template #default="{ row }">
                  <el-input
                    v-model="row.normalizedData"
                    type="textarea"
                    :autosize="{ minRows: 1, maxRows: 4 }"
                    placeholder="选填，合法 JSON"
                  />
                </template>
              </el-table-column>
              <el-table-column label="校验结果(JSON)" min-width="150">
                <template #default="{ row }">
                  <el-input
                    v-model="row.validationResult"
                    type="textarea"
                    :autosize="{ minRows: 1, maxRows: 4 }"
                    placeholder="选填，合法 JSON"
                  />
                </template>
              </el-table-column>
              <el-table-column label="错误信息" min-width="140">
                <template #default="{ row }">
                  <el-input v-model="row.errorMessage" placeholder="选填" />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="76" align="center" fixed="right">
                <template #default="{ $index }">
                  <el-button link type="danger" size="small" @click="removeCreateLine($index)">
                    删除
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="imp-page__footer">
          <el-button @click="createVisible = false">取 消</el-button>
          <el-button type="primary" :loading="createSaving" @click="saveCreate">新增批次</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="linesVisible"
      title="维护导入明细"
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
          class="imp-page__dialog-alert"
          :title="`批次 ${linesTarget?.batchNo ?? ''}：仅已上传或预检异常状态可维护明细，保存将整体替换该批次全部明细。`"
        />
        <div class="imp-page__lines-actions">
          <el-button type="primary" plain size="small" @click="addEditLine">添加明细</el-button>
          <span class="imp-page__hint">提交预检前请确保明细原始数据包含资源名称、分类、管理形态与数量等必填信息。</span>
        </div>
        <el-table :data="editLines" border size="small" empty-text="暂无导入明细">
          <el-table-column label="行号" width="100">
            <template #default="{ row }">
              <el-input-number
                v-model="row.rowNo"
                :min="1"
                :step="1"
                :precision="0"
                :controls="false"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="幂等标识" min-width="170">
            <template #default="{ row }">
              <el-input v-model="row.idempotencyKey" maxlength="128" placeholder="唯一标识" />
            </template>
          </el-table-column>
          <el-table-column label="原系统记录标识" min-width="130">
            <template #default="{ row }">
              <el-input v-model="row.originalRecordKey" maxlength="128" placeholder="选填" />
            </template>
          </el-table-column>
          <el-table-column label="原始导入数据(JSON)" min-width="220">
            <template #default="{ row }">
              <el-input
                v-model="row.rawData"
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                placeholder="必须为合法 JSON"
              />
            </template>
          </el-table-column>
          <el-table-column label="标准化数据(JSON)" min-width="160">
            <template #default="{ row }">
              <el-input
                v-model="row.normalizedData"
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                placeholder="选填，合法 JSON"
              />
            </template>
          </el-table-column>
          <el-table-column label="校验结果(JSON)" min-width="150">
            <template #default="{ row }">
              <el-input
                v-model="row.validationResult"
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                placeholder="选填，合法 JSON"
              />
            </template>
          </el-table-column>
          <el-table-column label="错误信息" min-width="140">
            <template #default="{ row }">
              <el-input v-model="row.errorMessage" placeholder="选填" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="76" align="center" fixed="right">
            <template #default="{ $index }">
              <el-button link type="danger" size="small" @click="removeEditLine($index)">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <div class="imp-page__footer">
          <el-button @click="linesVisible = false">取 消</el-button>
          <el-button type="primary" :loading="linesSaving" @click="saveLines">保存明细</el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="导入批次详情" size="1080px" @closed="handleDetailClosed">
      <div v-loading="detailLoading" class="imp-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="批次号">{{ textOrDash(detail.batchNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="importStatusTagType(detail.status)" size="small">
              {{ importStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="导入类型">{{ importTypeLabel(detail.importType) }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ textOrDash(detail.companyId) }}</el-descriptions-item>
          <el-descriptions-item label="原始文件名">{{ textOrDash(detail.fileName) }}</el-descriptions-item>
          <el-descriptions-item label="文件附件ID">{{ textOrDash(detail.fileRelationId) }}</el-descriptions-item>
          <el-descriptions-item label="文件摘要" :span="2">{{ textOrDash(detail.fileHash) }}</el-descriptions-item>
          <el-descriptions-item label="总行数">{{ textOrDash(detail.totalRows) }}</el-descriptions-item>
          <el-descriptions-item label="有效行数">{{ textOrDash(detail.validRows) }}</el-descriptions-item>
          <el-descriptions-item label="异常行数">{{ textOrDash(detail.errorRows) }}</el-descriptions-item>
          <el-descriptions-item label="成功行数">{{ textOrDash(detail.successRows) }}</el-descriptions-item>
          <el-descriptions-item label="申请人">{{ textOrDash(detail.operatorId) }}</el-descriptions-item>
          <el-descriptions-item label="预检时间">{{ formatDateTime(detail.precheckAt) }}</el-descriptions-item>
          <el-descriptions-item label="确认人">{{ textOrDash(detail.confirmedBy) }}</el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ formatDateTime(detail.completedAt) }}</el-descriptions-item>
          <el-descriptions-item label="错误报告文件ID">{{ textOrDash(detail.errorReportFileId) }}</el-descriptions-item>
          <el-descriptions-item label="对账结果" :span="2">
            {{ textOrDash(detail.reconciliationResult) }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <div class="imp-page__detail-title">导入明细</div>
          <el-table :data="detail.lines" border size="small" empty-text="暂无导入明细">
            <el-table-column label="行号" width="66" align="center">
              <template #default="{ row }">
                {{ textOrDash(row.rowNo) }}
              </template>
            </el-table-column>
            <el-table-column label="行状态" width="96" align="center">
              <template #default="{ row }">
                <el-tag :type="importLineStatusTagType(row.status)" size="small">
                  {{ importLineStatusLabel(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="幂等标识" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.idempotencyKey) }}
              </template>
            </el-table-column>
            <el-table-column label="原系统记录标识" min-width="120" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.originalRecordKey) }}
              </template>
            </el-table-column>
            <el-table-column label="原始数据" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.rawData) }}
              </template>
            </el-table-column>
            <el-table-column label="标准化数据" min-width="160" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.normalizedData) }}
              </template>
            </el-table-column>
            <el-table-column label="校验结果" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.validationResult) }}
              </template>
            </el-table-column>
            <el-table-column label="错误信息" min-width="160" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.errorMessage) }}
              </template>
            </el-table-column>
            <el-table-column label="重复资源ID" min-width="110" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.duplicateResourceId) }}
              </template>
            </el-table-column>
            <el-table-column label="已创建资源ID" min-width="110" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.createdResourceId) }}
              </template>
            </el-table-column>
            <el-table-column label="导入时间" width="165">
              <template #default="{ row }">
                {{ formatDateTime(row.importedAt) }}
              </template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.imp-page__alert {
  margin-bottom: 12px;
}

.imp-page__filter {
  margin-bottom: 12px;
}

.imp-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.imp-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.imp-page__title {
  font-size: 15px;
  font-weight: 600;
}

.imp-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.imp-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.imp-page__hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.imp-page__lines {
  width: 100%;
}

.imp-page__lines-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.imp-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.imp-page__dialog-alert {
  margin-bottom: 10px;
}

.imp-page__detail-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
}
</style>
