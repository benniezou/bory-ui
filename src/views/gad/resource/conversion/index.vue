<script setup name="GadResourceConversion" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelConversion,
  completeConversion,
  createConversion,
  getConversion,
  listConversions,
  reviewConversion,
  submitConversion,
  updateConversion
} from '@/api/gad/resource/conversion'
import {
  CONVERSION_CANCELLABLE_STATUSES,
  CONVERSION_STATUS_OPTIONS,
  MANAGEMENT_MODE_OPTIONS,
  conversionStatusLabel,
  conversionStatusTagType,
  managementModeLabel,
  type ResourceConversionLinePayload,
  type ResourceConversionLineVO,
  type ResourceConversionStatus,
  type ResourceConversionUpsertPayload,
  type ResourceConversionVO,
  type ResourceManagementMode
} from '@/types/gad/resource/conversion'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源转换单（逐件/批量/共享形态互转）列表与全流程动作页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:conversion:list',
  query: 'gad:resource:conversion:query',
  add: 'gad:resource:conversion:add',
  edit: 'gad:resource:conversion:edit',
  submit: 'gad:resource:conversion:submit',
  review: 'gad:resource:conversion:review',
  complete: 'gad:resource:conversion:complete',
  cancel: 'gad:resource:conversion:cancel'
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

function normalizeMode(value?: string | null): ResourceManagementMode | '' {
  if (value === 'INDIVIDUAL' || value === 'BATCH' || value === 'SHARED') return value
  return ''
}

function toNumberOrUndefined(value?: string | number | null): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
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

const loading = ref(false)
const actionBusy = ref(false)
const rows = ref<ResourceConversionVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  sourceResourceId: '',
  status: '' as ResourceConversionStatus | '',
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
    const result = await listConversions({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      sourceResourceId: query.sourceResourceId.trim() || undefined,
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
  query.sourceResourceId = ''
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
const detail = ref<ResourceConversionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getConversion(detailId.value, companyKey.value)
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

async function openDetail(row: ResourceConversionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源转换详情的权限')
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

interface ConversionLineForm {
  sourceResourceId: string
  convertedQty: number | undefined
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formLoading = ref(false)
const formSaving = ref(false)
let formDetailSeq = 0

const form = reactive({
  sourceResourceId: '',
  sourceMode: '' as ResourceManagementMode | '',
  targetMode: '' as ResourceManagementMode | '',
  sourceQty: undefined as number | undefined,
  targetQty: undefined as number | undefined,
  conversionReason: ''
})

const formLines = ref<ConversionLineForm[]>([])

function resetForm(): void {
  form.sourceResourceId = ''
  form.sourceMode = ''
  form.targetMode = ''
  form.sourceQty = undefined
  form.targetQty = undefined
  form.conversionReason = ''
  formLines.value = []
}

function fillForm(detailValue: ResourceConversionVO): void {
  form.sourceResourceId = detailValue.sourceResourceId ?? ''
  form.sourceMode = normalizeMode(detailValue.sourceMode)
  form.targetMode = normalizeMode(detailValue.targetMode)
  form.sourceQty = toNumberOrUndefined(detailValue.sourceQty)
  form.targetQty = toNumberOrUndefined(detailValue.targetQty)
  form.conversionReason = detailValue.conversionReason ?? ''
  formLines.value = (detailValue.lines ?? []).map((line: ResourceConversionLineVO): ConversionLineForm => ({
    sourceResourceId: line.sourceResourceId ?? '',
    convertedQty: toNumberOrUndefined(line.convertedQty)
  }))
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增资源转换权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: ResourceConversionVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资源转换权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的转换单可编辑')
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
    const result = await getConversion(row.id, companyKey.value)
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
  formLines.value.push({ sourceResourceId: '', convertedQty: undefined })
}

function removeFormLine(index: number): void {
  formLines.value.splice(index, 1)
}

async function saveForm(): Promise<void> {
  if (formSaving.value) return
  const sourceResourceId = form.sourceResourceId.trim()
  if (!isPositiveId(sourceResourceId)) {
    ElMessage.warning('原资源ID必须为正整数')
    return
  }
  if (form.sourceMode === '' || form.targetMode === '') {
    ElMessage.warning('请选择原管理形态与目标管理形态')
    return
  }
  if (form.sourceMode === form.targetMode) {
    ElMessage.warning('原管理形态与目标管理形态不能相同')
    return
  }
  if (form.sourceQty === undefined || form.sourceQty <= 0) {
    ElMessage.warning('转换来源数量必须大于 0')
    return
  }
  if (form.targetQty === undefined || form.targetQty <= 0) {
    ElMessage.warning('转换目标数量必须大于 0')
    return
  }
  if (form.targetMode === 'INDIVIDUAL' && (!Number.isInteger(form.targetQty) || form.targetQty > 1000)) {
    ElMessage.warning('逐件转换的目标数量必须为不超过 1000 的整数')
    return
  }
  const conversionReason = form.conversionReason.trim()
  if (conversionReason === '') {
    ElMessage.warning('请输入转换原因')
    return
  }
  if (conversionReason.length > 1000) {
    ElMessage.warning('转换原因不能超过 1000 个字符')
    return
  }
  const lines: ResourceConversionLinePayload[] = []
  for (const [index, line] of formLines.value.entries()) {
    const lineSource = line.sourceResourceId.trim()
    if (lineSource !== '' && !isPositiveId(lineSource)) {
      ElMessage.warning(`第 ${index + 1} 行原资源ID必须为正整数`)
      return
    }
    if (line.convertedQty === undefined || line.convertedQty <= 0) {
      ElMessage.warning(`第 ${index + 1} 行转换数量必须大于 0`)
      return
    }
    lines.push({
      lineNo: index + 1,
      sourceResourceId: lineSource === '' ? null : lineSource,
      convertedQty: line.convertedQty
    })
  }
  const payload: ResourceConversionUpsertPayload = {
    companyId: companyKey.value,
    sourceResourceId,
    sourceMode: form.sourceMode,
    targetMode: form.targetMode,
    sourceQty: form.sourceQty,
    targetQty: form.targetQty,
    conversionReason,
    lines
  }
  formSaving.value = true
  try {
    if (formMode.value === 'edit') {
      await updateConversion(editingId.value, payload)
      ElMessage.success('资源转换单已更新')
    } else {
      await createConversion(payload)
      ElMessage.success('资源转换单已创建')
    }
    formVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSaving.value = false
  }
}

async function handleSubmit(row: ResourceConversionVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交资源转换权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的转换单可提交')
    return
  }
  if (!(await confirmAction(`确认提交转换单 ${row.conversionNo} ？提交后不可再编辑。`, '提交转换'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await submitConversion(row.id, companyKey.value)
    ElMessage.success('转换单已提交')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

const reviewVisible = ref(false)
const reviewSaving = ref(false)
const reviewTarget = ref<ResourceConversionVO | null>(null)
const reviewForm = reactive({
  approved: true,
  reviewOpinion: ''
})

function openReview(row: ResourceConversionVO): void {
  if (!hasPermission(PERM.review)) {
    ElMessage.warning('当前用户没有审核资源转换权限')
    return
  }
  if (row.status !== 'SUBMITTED') {
    ElMessage.warning('仅已提交状态的转换单可审核')
    return
  }
  reviewTarget.value = row
  reviewForm.approved = true
  reviewForm.reviewOpinion = ''
  reviewVisible.value = true
}

async function saveReview(): Promise<void> {
  const target = reviewTarget.value
  if (target === null || reviewSaving.value) return
  const opinion = reviewForm.reviewOpinion.trim()
  if (opinion.length > 1000) {
    ElMessage.warning('审核意见不能超过 1000 个字符')
    return
  }
  reviewSaving.value = true
  try {
    await reviewConversion(target.id, companyKey.value, {
      approved: reviewForm.approved,
      reviewOpinion: opinion === '' ? null : opinion
    })
    ElMessage.success(reviewForm.approved ? '转换单已审核通过' : '转换单已驳回')
    reviewVisible.value = false
    refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reviewSaving.value = false
  }
}

async function handleComplete(row: ResourceConversionVO): Promise<void> {
  if (!hasPermission(PERM.complete)) {
    ElMessage.warning('当前用户没有完成资源转换权限')
    return
  }
  if (row.status !== 'APPROVED') {
    ElMessage.warning('仅审核通过状态的转换单可完成')
    return
  }
  const message = row.targetMode === 'INDIVIDUAL'
    ? `确认完成转换单 ${row.conversionNo} ？将按目标数量 ${textOrDash(row.targetQty)} 生成逐件目标资源，完成后不可撤销。`
    : `确认完成转换单 ${row.conversionNo} ？将生成目标资源，完成后不可撤销。`
  if (!(await confirmAction(message, '完成转换'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    const codes = await completeConversion(row.id, companyKey.value)
    ElMessage.success(codes.length > 0 ? `转换完成，生成目标资源编码：${codes.join('、')}` : '转换完成')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleCancel(row: ResourceConversionVO): Promise<void> {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消资源转换权限')
    return
  }
  if (!CONVERSION_CANCELLABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('当前状态不允许取消')
    return
  }
  const reason = await promptReason(`取消转换 - ${row.conversionNo}`, '取消原因', 1000)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await cancelConversion(row.id, companyKey.value, reason)
    ElMessage.success('转换单已取消')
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
  reviewVisible.value = false
  detailVisible.value = false
  formDetailSeq += 1
  detailRequestSeq += 1
  formLoading.value = false
  detailLoading.value = false
  detail.value = null
  reviewTarget.value = null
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
  <div class="conv-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="conv-page__alert"
      title="当前未解析到公司上下文，无法加载资源转换数据，请先选择公司。"
    />

    <el-card shadow="never" class="conv-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="原资源ID">
          <el-input
            v-model="query.sourceResourceId"
            clearable
            maxlength="19"
            placeholder="精确匹配资源ID"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in CONVERSION_STATUS_OPTIONS"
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
            placeholder="转换单号/原因"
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
        <div class="conv-page__toolbar">
          <span class="conv-page__title">资源转换</span>
          <div class="conv-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增转换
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
        empty-text="暂无资源转换单"
      >
        <el-table-column label="转换单号" prop="conversionNo" min-width="170" show-overflow-tooltip />
        <el-table-column label="原资源ID" prop="sourceResourceId" min-width="120" show-overflow-tooltip />
        <el-table-column label="原形态" width="100" align="center">
          <template #default="{ row }">
            {{ managementModeLabel(row.sourceMode) }}
          </template>
        </el-table-column>
        <el-table-column label="目标形态" width="100" align="center">
          <template #default="{ row }">
            {{ managementModeLabel(row.targetMode) }}
          </template>
        </el-table-column>
        <el-table-column label="来源数量" width="100" align="right">
          <template #default="{ row }">
            {{ textOrDash(row.sourceQty) }}
          </template>
        </el-table-column>
        <el-table-column label="目标数量" width="100" align="right">
          <template #default="{ row }">
            {{ textOrDash(row.targetQty) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="conversionStatusTagType(row.status)" size="small">
              {{ conversionStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="转换原因" prop="conversionReason" min-width="180" show-overflow-tooltip />
        <el-table-column label="申请人" min-width="100">
          <template #default="{ row }">
            {{ textOrDash(row.applicantId) }}
          </template>
        </el-table-column>
        <el-table-column label="审核人" min-width="100">
          <template #default="{ row }">
            {{ textOrDash(row.reviewerId) }}
          </template>
        </el-table-column>
        <el-table-column label="审核时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.reviewedAt) }}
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
              v-if="hasPermission(PERM.submit) && row.status === 'DRAFT'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleSubmit(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.review) && row.status === 'SUBMITTED'"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="openReview(row)"
            >
              审核
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && row.status === 'APPROVED'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleComplete(row)"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && CONVERSION_CANCELLABLE_STATUSES.includes(row.status)"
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

      <div class="conv-page__pagination">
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
      :title="formMode === 'edit' ? '编辑资源转换' : '新增资源转换'"
      width="980px"
      top="5vh"
      :close-on-click-modal="false"
      @closed="handleFormClosed"
    >
      <el-form :model="form" label-width="120px" v-loading="formLoading">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="原资源ID" required>
              <el-input
                v-model="form.sourceResourceId"
                maxlength="19"
                placeholder="原资源档案数字ID"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="原管理形态" required>
              <el-select v-model="form.sourceMode" placeholder="请选择原管理形态" style="width: 100%">
                <el-option
                  v-for="item in MANAGEMENT_MODE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="目标管理形态" required>
              <el-select v-model="form.targetMode" placeholder="请选择目标管理形态" style="width: 100%">
                <el-option
                  v-for="item in MANAGEMENT_MODE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="转换来源数量" required>
              <el-input-number
                v-model="form.sourceQty"
                :min="0"
                :controls="false"
                placeholder="必须大于 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="转换目标数量" required>
              <el-input-number
                v-model="form.targetQty"
                :min="0"
                :controls="false"
                placeholder="必须大于 0"
                style="width: 100%"
              />
              <p v-if="form.targetMode === 'INDIVIDUAL'" class="conv-page__hint">
                逐件转换时目标数量必须为整数，且单次不超过 1000（即生成逐件资源数量）。
              </p>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="转换原因" required>
              <el-input
                v-model="form.conversionReason"
                type="textarea"
                :rows="2"
                maxlength="1000"
                show-word-limit
                placeholder="请输入转换原因（不超过 1000 个字符）"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="转换明细">
          <div class="conv-page__lines">
            <div class="conv-page__lines-actions">
              <el-button type="primary" plain size="small" @click="addFormLine">添加明细</el-button>
              <span class="conv-page__hint">明细为选填；原资源ID留空时默认取表头原资源ID。</span>
            </div>
            <el-table :data="formLines" border size="small" empty-text="暂无转换明细">
              <el-table-column label="行号" width="66" align="center">
                <template #default="{ $index }">
                  {{ $index + 1 }}
                </template>
              </el-table-column>
              <el-table-column label="原资源ID（选填）" min-width="180">
                <template #default="{ row }">
                  <el-input v-model="row.sourceResourceId" maxlength="19" placeholder="留空默认同表头" />
                </template>
              </el-table-column>
              <el-table-column label="转换数量" min-width="170">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.convertedQty"
                    :min="0"
                    :controls="false"
                    placeholder="必须大于 0"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="80" align="center">
                <template #default="{ $index }">
                  <el-button link type="danger" size="small" @click="removeFormLine($index)">
                    删除
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <div class="conv-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSaving" @click="saveForm">
            {{ formMode === 'edit' ? '保存修改' : '新增转换' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="reviewVisible" title="审核资源转换" width="520px" :close-on-click-modal="false">
      <el-form label-width="96px">
        <el-form-item label="转换单号">
          <el-input :model-value="reviewTarget?.conversionNo ?? ''" disabled />
        </el-form-item>
        <el-form-item label="审核结论" required>
          <el-radio-group v-model="reviewForm.approved">
            <el-radio :value="true">通过</el-radio>
            <el-radio :value="false">驳回</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="审核意见">
          <el-input
            v-model="reviewForm.reviewOpinion"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，不超过 1000 个字符"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="conv-page__footer">
          <el-button @click="reviewVisible = false">取 消</el-button>
          <el-button type="primary" :loading="reviewSaving" @click="saveReview">提交审核</el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      v-model="detailVisible"
      title="资源转换详情"
      size="860px"
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="conv-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="转换单号">{{ textOrDash(detail.conversionNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="conversionStatusTagType(detail.status)" size="small">
              {{ conversionStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="原资源ID">{{ textOrDash(detail.sourceResourceId) }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ textOrDash(detail.companyId) }}</el-descriptions-item>
          <el-descriptions-item label="原管理形态">{{ managementModeLabel(detail.sourceMode) }}</el-descriptions-item>
          <el-descriptions-item label="目标管理形态">{{ managementModeLabel(detail.targetMode) }}</el-descriptions-item>
          <el-descriptions-item label="转换来源数量">{{ textOrDash(detail.sourceQty) }}</el-descriptions-item>
          <el-descriptions-item label="转换目标数量">{{ textOrDash(detail.targetQty) }}</el-descriptions-item>
          <el-descriptions-item label="转换原因" :span="2">
            {{ textOrDash(detail.conversionReason) }}
          </el-descriptions-item>
          <el-descriptions-item label="申请人">{{ textOrDash(detail.applicantId) }}</el-descriptions-item>
          <el-descriptions-item label="审核人">{{ textOrDash(detail.reviewerId) }}</el-descriptions-item>
          <el-descriptions-item label="审核时间">{{ formatDateTime(detail.reviewedAt) }}</el-descriptions-item>
          <el-descriptions-item label="审核结果">{{ textOrDash(detail.reviewResult) }}</el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ formatDateTime(detail.completedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <div class="conv-page__detail-title">转换明细</div>
          <el-table :data="detail.lines ?? []" border size="small" empty-text="暂无转换明细">
            <el-table-column label="行号" width="70" align="center">
              <template #default="{ row }">
                {{ textOrDash(row.lineNo) }}
              </template>
            </el-table-column>
            <el-table-column label="原资源ID" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.sourceResourceId) }}
              </template>
            </el-table-column>
            <el-table-column label="目标资源ID" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.targetResourceId) }}
              </template>
            </el-table-column>
            <el-table-column label="转换数量" width="120" align="right">
              <template #default="{ row }">
                {{ textOrDash(row.convertedQty) }}
              </template>
            </el-table-column>
            <el-table-column label="创建时间" width="165">
              <template #default="{ row }">
                {{ formatDateTime(row.createdAt) }}
              </template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.conv-page__alert {
  margin-bottom: 12px;
}

.conv-page__filter {
  margin-bottom: 12px;
}

.conv-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.conv-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.conv-page__title {
  font-size: 15px;
  font-weight: 600;
}

.conv-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.conv-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.conv-page__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.conv-page__lines {
  width: 100%;
}

.conv-page__lines-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.conv-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.conv-page__detail-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
}
</style>
