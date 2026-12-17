<script setup name="GadResourceHandover" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelHandover,
  confirmHandover,
  createHandover,
  getHandover,
  listHandovers,
  rejectHandover,
  submitHandover,
  updateHandover
} from '@/api/gad/resource/handover'
import {
  HANDOVER_CANCELLABLE_STATUSES,
  HANDOVER_STATUS_OPTIONS,
  HANDOVER_TYPE_OPTIONS,
  handoverStatusLabel,
  handoverStatusTagType,
  handoverTypeLabel,
  type ResourceHandoverLinePayload,
  type ResourceHandoverLineVO,
  type ResourceHandoverStatus,
  type ResourceHandoverType,
  type ResourceHandoverUpsertPayload,
  type ResourceHandoverVO
} from '@/types/gad/resource/handover'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源交接单列表与提交、确认、驳回、取消流程页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:handover:list',
  query: 'gad:resource:handover:query',
  add: 'gad:resource:handover:add',
  edit: 'gad:resource:handover:edit',
  submit: 'gad:resource:handover:submit',
  confirm: 'gad:resource:handover:confirm',
  reject: 'gad:resource:handover:reject',
  cancel: 'gad:resource:handover:cancel'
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

function nowDateTime(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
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
const rows = ref<ResourceHandoverVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  handoverType: '' as ResourceHandoverType | '',
  status: '' as ResourceHandoverStatus | '',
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
    const result = await listHandovers({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      handoverType: query.handoverType || undefined,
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
  query.handoverType = ''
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
const detail = ref<ResourceHandoverVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getHandover(detailId.value, companyKey.value)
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

async function openDetail(row: ResourceHandoverVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源交接详情的权限')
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

interface HandoverLineForm {
  resourceId: string
  allocationId: string
  handoverQty: number | undefined
  conditionNote: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formLoading = ref(false)
const formSaving = ref(false)
let formDetailSeq = 0

const form = reactive({
  handoverType: '' as ResourceHandoverType | '',
  handoverDate: '',
  fromEmployeeId: '',
  toEmployeeId: '',
  fromDeptId: '',
  toDeptId: '',
  reason: '',
  remark: ''
})

const formLines = ref<HandoverLineForm[]>([])

function resetForm(): void {
  form.handoverType = ''
  form.handoverDate = ''
  form.fromEmployeeId = ''
  form.toEmployeeId = ''
  form.fromDeptId = ''
  form.toDeptId = ''
  form.reason = ''
  form.remark = ''
  formLines.value = []
}

function isHandoverType(value?: string | null): value is ResourceHandoverType {
  return value === 'PERSON_CHANGE' || value === 'DEPT_CHANGE' || value === 'RESPONSIBILITY_CHANGE'
    || value === 'RETURN'
}

function fillForm(detailValue: ResourceHandoverVO): void {
  form.handoverType = isHandoverType(detailValue.handoverType) ? detailValue.handoverType : ''
  form.handoverDate = detailValue.handoverDate ? detailValue.handoverDate.replace('T', ' ').slice(0, 19) : ''
  form.fromEmployeeId = detailValue.fromEmployeeId ?? ''
  form.toEmployeeId = detailValue.toEmployeeId ?? ''
  form.fromDeptId = detailValue.fromDeptId ?? ''
  form.toDeptId = detailValue.toDeptId ?? ''
  form.reason = detailValue.reason ?? ''
  form.remark = detailValue.remark ?? ''
  formLines.value = (detailValue.lines ?? []).map((line: ResourceHandoverLineVO): HandoverLineForm => ({
    resourceId: line.resourceId ?? '',
    allocationId: line.allocationId ?? '',
    handoverQty: toNumberOrUndefined(line.handoverQty),
    conditionNote: line.conditionNote ?? ''
  }))
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增资源交接权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetForm()
  form.handoverDate = nowDateTime()
  formVisible.value = true
}

async function openEdit(row: ResourceHandoverVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资源交接权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的交接单可编辑')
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
    const result = await getHandover(row.id, companyKey.value)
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
  formLines.value.push({ resourceId: '', allocationId: '', handoverQty: undefined, conditionNote: '' })
}

function removeFormLine(index: number): void {
  formLines.value.splice(index, 1)
}

async function saveForm(): Promise<void> {
  if (formSaving.value) return
  if (form.handoverType === '') {
    ElMessage.warning('请选择交接类型')
    return
  }
  const handoverDate = form.handoverDate.trim()
  if (handoverDate === '') {
    ElMessage.warning('请选择交接时间')
    return
  }
  const optionalIds: Array<{ label: string; value: string }> = [
    { label: '交出人员工ID', value: form.fromEmployeeId.trim() },
    { label: '接收人员工ID', value: form.toEmployeeId.trim() },
    { label: '交出部门ID', value: form.fromDeptId.trim() },
    { label: '接收部门ID', value: form.toDeptId.trim() }
  ]
  for (const item of optionalIds) {
    if (item.value !== '' && !isPositiveId(item.value)) {
      ElMessage.warning(`${item.label}必须为正整数`)
      return
    }
  }
  const reason = form.reason.trim()
  if (reason === '') {
    ElMessage.warning('请输入交接原因')
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('交接原因不能超过 1000 个字符')
    return
  }
  const remark = form.remark.trim()
  if (remark.length > 500) {
    ElMessage.warning('备注不能超过 500 个字符')
    return
  }
  const lines: ResourceHandoverLinePayload[] = []
  for (const [index, line] of formLines.value.entries()) {
    const resourceId = line.resourceId.trim()
    if (!isPositiveId(resourceId)) {
      ElMessage.warning(`第 ${index + 1} 行资源ID必须为正整数`)
      return
    }
    const allocationId = line.allocationId.trim()
    if (allocationId !== '' && !isPositiveId(allocationId)) {
      ElMessage.warning(`第 ${index + 1} 行分配记录ID必须为正整数`)
      return
    }
    if (line.handoverQty !== undefined && line.handoverQty <= 0) {
      ElMessage.warning(`第 ${index + 1} 行交接数量必须大于 0`)
      return
    }
    const conditionNote = line.conditionNote.trim()
    if (conditionNote.length > 1000) {
      ElMessage.warning(`第 ${index + 1} 行状况说明不能超过 1000 个字符`)
      return
    }
    lines.push({
      resourceId,
      allocationId: allocationId === '' ? null : allocationId,
      handoverQty: line.handoverQty === undefined ? null : line.handoverQty,
      conditionNote: conditionNote === '' ? null : conditionNote
    })
  }
  const payload: ResourceHandoverUpsertPayload = {
    companyId: companyKey.value,
    handoverType: form.handoverType,
    handoverDate,
    fromEmployeeId: form.fromEmployeeId.trim() === '' ? null : form.fromEmployeeId.trim(),
    toEmployeeId: form.toEmployeeId.trim() === '' ? null : form.toEmployeeId.trim(),
    fromDeptId: form.fromDeptId.trim() === '' ? null : form.fromDeptId.trim(),
    toDeptId: form.toDeptId.trim() === '' ? null : form.toDeptId.trim(),
    reason,
    remark: remark === '' ? null : remark,
    lines
  }
  formSaving.value = true
  try {
    if (formMode.value === 'edit') {
      await updateHandover(editingId.value, payload)
      ElMessage.success('资源交接单已更新')
    } else {
      await createHandover(payload)
      ElMessage.success('资源交接单已创建')
    }
    formVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSaving.value = false
  }
}

async function handleSubmit(row: ResourceHandoverVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交资源交接权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的交接单可提交')
    return
  }
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    const full = await getHandover(row.id, companyKey.value)
    if ((full.lines ?? []).length === 0) {
      ElMessage.warning('请先维护至少一条交接明细后再提交')
      return
    }
    if (!(await confirmAction(`确认提交交接单 ${row.handoverNo} ？提交后不可再编辑。`, '提交交接'))) return
    await submitHandover(row.id, companyKey.value)
    ElMessage.success('交接单已提交')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleConfirm(row: ResourceHandoverVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认资源交接权限')
    return
  }
  if (row.status !== 'SUBMITTED') {
    ElMessage.warning('仅已提交状态的交接单可确认')
    return
  }
  if (!(await confirmAction(`确认接收交接单 ${row.handoverNo} ？确认后交接完成。`, '确认交接'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await confirmHandover(row.id, companyKey.value)
    ElMessage.success('交接单已确认')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleReject(row: ResourceHandoverVO): Promise<void> {
  if (!hasPermission(PERM.reject)) {
    ElMessage.warning('当前用户没有驳回资源交接权限')
    return
  }
  if (row.status !== 'SUBMITTED') {
    ElMessage.warning('仅已提交状态的交接单可驳回')
    return
  }
  const reason = await promptReason(`驳回交接 - ${row.handoverNo}`, '驳回原因', 1000)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await rejectHandover(row.id, companyKey.value, reason)
    ElMessage.success('交接单已驳回')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleCancel(row: ResourceHandoverVO): Promise<void> {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消资源交接权限')
    return
  }
  if (!HANDOVER_CANCELLABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('当前状态不允许取消')
    return
  }
  const reason = await promptReason(`取消交接 - ${row.handoverNo}`, '取消原因', 1000)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await cancelHandover(row.id, companyKey.value, reason)
    ElMessage.success('交接单已取消')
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
  detailVisible.value = false
  formDetailSeq += 1
  detailRequestSeq += 1
  formLoading.value = false
  detailLoading.value = false
  detail.value = null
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
  <div class="ho-page app-container">

    <el-card shadow="never" class="ho-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="交接类型">
          <el-select v-model="query.handoverType" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in HANDOVER_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in HANDOVER_STATUS_OPTIONS"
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
            placeholder="交接单号/原因"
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
        <div class="ho-page__toolbar">
          <span class="ho-page__title">资源交接</span>
          <div class="ho-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增交接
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
        empty-text="暂无资源交接单"
      >
        <el-table-column label="交接单号" prop="handoverNo" min-width="170" show-overflow-tooltip />
        <el-table-column label="交接类型" width="115" align="center">
          <template #default="{ row }">
            {{ handoverTypeLabel(row.handoverType) }}
          </template>
        </el-table-column>
        <el-table-column label="交接时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.handoverDate) }}
          </template>
        </el-table-column>
        <el-table-column label="交出人员工" min-width="110">
          <template #default="{ row }">
            <GadRefLabel kind="employee" :value="row.fromEmployeeId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="接收人员工" min-width="110">
          <template #default="{ row }">
            <GadRefLabel kind="employee" :value="row.toEmployeeId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="交出部门" min-width="100">
          <template #default="{ row }">
            <GadRefLabel kind="department" :value="row.fromDeptId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="接收部门" min-width="100">
          <template #default="{ row }">
            <GadRefLabel kind="department" :value="row.toDeptId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="交接原因" prop="reason" min-width="180" show-overflow-tooltip />
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="handoverStatusTagType(row.status)" size="small">
              {{ handoverStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="提交人" min-width="100">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.submittedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.submittedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="确认人" min-width="100">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="确认时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.confirmedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="270" fixed="right">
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
              v-if="hasPermission(PERM.confirm) && row.status === 'SUBMITTED'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reject) && row.status === 'SUBMITTED'"
              link
              type="danger"
              size="small"
              :disabled="actionBusy"
              @click="handleReject(row)"
            >
              驳回
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && HANDOVER_CANCELLABLE_STATUSES.includes(row.status)"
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

      <div class="ho-page__pagination">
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
      :title="formMode === 'edit' ? '编辑资源交接' : '新增资源交接'"
      width="980px"
      top="5vh"
      :close-on-click-modal="false"
      @closed="handleFormClosed"
    >
      <el-form :model="form" label-width="120px" v-loading="formLoading">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="交接类型" required>
              <el-select v-model="form.handoverType" placeholder="请选择交接类型" style="width: 100%">
                <el-option
                  v-for="item in HANDOVER_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="交接时间" required>
              <el-date-picker
                v-model="form.handoverDate"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="请选择交接时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="交出人员工">
              <GadRefInput v-model="form.fromEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择交出人员工" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接收人员工">
              <GadRefInput v-model="form.toEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择接收人员工" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="交出部门">
              <GadRefInput v-model="form.fromDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择交出部门" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接收部门">
              <GadRefInput v-model="form.toDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择接收部门" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="交接原因" required>
              <el-input
                v-model="form.reason"
                type="textarea"
                :rows="2"
                maxlength="1000"
                show-word-limit
                placeholder="请输入交接原因（不超过 1000 个字符）"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input
                v-model="form.remark"
                type="textarea"
                :rows="2"
                maxlength="500"
                show-word-limit
                placeholder="选填，不超过 500 个字符"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="交接明细">
          <div class="ho-page__lines">
            <div class="ho-page__lines-actions">
              <el-button type="primary" plain size="small" @click="addFormLine">添加明细</el-button>
              <span class="ho-page__hint">提交交接单前至少需要一条交接明细；交接数量留空默认为 1。</span>
            </div>
            <el-table :data="formLines" border size="small" empty-text="暂无交接明细">
              <el-table-column label="行号" width="66" align="center">
                <template #default="{ $index }">
                  {{ $index + 1 }}
                </template>
              </el-table-column>
              <el-table-column label="资源ID" min-width="150">
                <template #default="{ row }">
                  <el-input v-model="row.resourceId" maxlength="19" placeholder="资源档案数字ID" />
                </template>
              </el-table-column>
              <el-table-column label="分配记录ID（选填）" min-width="160">
                <template #default="{ row }">
                  <GadRefInput v-model="row.allocationId" kind="location" :company-id="companyKey" clearable placeholder="请选择分配记录ID（选填）" />
                </template>
              </el-table-column>
              <el-table-column label="交接数量" min-width="140">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.handoverQty"
                    :min="0"
                    :controls="false"
                    placeholder="留空默认 1"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="状况说明" min-width="180">
                <template #default="{ row }">
                  <el-input v-model="row.conditionNote" maxlength="1000" placeholder="选填" />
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
        <div class="ho-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSaving" @click="saveForm">
            {{ formMode === 'edit' ? '保存修改' : '新增交接' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="资源交接详情" size="860px" @closed="handleDetailClosed">
      <div v-loading="detailLoading" class="ho-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="交接单号">{{ textOrDash(detail.handoverNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="handoverStatusTagType(detail.status)" size="small">
              {{ handoverStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="交接类型">{{ handoverTypeLabel(detail.handoverType) }}</el-descriptions-item>
          <el-descriptions-item label="交接时间">{{ formatDateTime(detail.handoverDate) }}</el-descriptions-item>
          <el-descriptions-item label="交出人员工"><GadRefLabel kind="employee" :value="detail.fromEmployeeId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="接收人员工"><GadRefLabel kind="employee" :value="detail.toEmployeeId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="交出部门"><GadRefLabel kind="department" :value="detail.fromDeptId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="接收部门"><GadRefLabel kind="department" :value="detail.toDeptId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="提交人"><GadRefLabel kind="person" :value="detail.submittedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="交接原因" :span="2">
            {{ textOrDash(detail.reason) }}
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">
            {{ textOrDash(detail.remark) }}
          </el-descriptions-item>
          <el-descriptions-item label="提交时间">{{ formatDateTime(detail.submittedAt) }}</el-descriptions-item>
          <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <div class="ho-page__detail-title">交接明细</div>
          <el-table :data="detail.lines ?? []" border size="small" empty-text="暂无交接明细">
            <el-table-column label="行号" width="66" align="center">
              <template #default="{ row }">
                {{ textOrDash(row.lineNo) }}
              </template>
            </el-table-column>
            <el-table-column label="资源ID" min-width="120" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.resourceId) }}
              </template>
            </el-table-column>
            <el-table-column label="分配记录ID" min-width="120" show-overflow-tooltip>
              <template #default="{ row }">
                <GadRefLabel kind="location" :value="row.allocationId" :company-id="companyKey" />
              </template>
            </el-table-column>
            <el-table-column label="交接数量" width="95" align="right">
              <template #default="{ row }">
                {{ textOrDash(row.handoverQty) }}
              </template>
            </el-table-column>
            <el-table-column label="交前状态" width="95" align="center">
              <template #default="{ row }">
                {{ textOrDash(row.beforeStatus) }}
              </template>
            </el-table-column>
            <el-table-column label="交后状态" width="95" align="center">
              <template #default="{ row }">
                {{ textOrDash(row.afterStatus) }}
              </template>
            </el-table-column>
            <el-table-column label="接收确认" width="90" align="center">
              <template #default="{ row }">
                {{ row.receiverConfirmed === 1 ? '已确认' : '未确认' }}
              </template>
            </el-table-column>
            <el-table-column label="状况说明" min-width="160" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.conditionNote) }}
              </template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.ho-page__alert {
  margin-bottom: 12px;
}

.ho-page__filter {
  margin-bottom: 12px;
}

.ho-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.ho-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ho-page__title {
  font-size: 15px;
  font-weight: 600;
}

.ho-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.ho-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.ho-page__hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.ho-page__lines {
  width: 100%;
}

.ho-page__lines-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.ho-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.ho-page__detail-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
}
</style>
