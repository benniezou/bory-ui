<script setup name="GadResourceException" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  assignException,
  createException,
  getException,
  listExceptions,
  processException,
  resolveException,
  updateException,
  verifyException
} from '@/api/gad/resource/exception'
import {
  EXCEPTION_SEVERITY_OPTIONS,
  EXCEPTION_STATUS_OPTIONS,
  EXCEPTION_TYPE_OPTIONS,
  exceptionSeverityLabel,
  exceptionSeverityTagType,
  exceptionStatusLabel,
  exceptionStatusTagType,
  exceptionTypeLabel,
  type ResourceExceptionSeverity,
  type ResourceExceptionStatus,
  type ResourceExceptionType,
  type ResourceExceptionUpsertPayload,
  type ResourceExceptionVO
} from '@/types/gad/resource/exception'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源异常登记、分配、处理、解决与复核页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:exception:list',
  query: 'gad:resource:exception:query',
  add: 'gad:resource:exception:add',
  edit: 'gad:resource:exception:edit',
  assign: 'gad:resource:exception:assign',
  process: 'gad:resource:exception:process',
  resolve: 'gad:resource:exception:resolve',
  verify: 'gad:resource:exception:verify'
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

const loading = ref(false)
const actionBusy = ref(false)
const rows = ref<ResourceExceptionVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  resourceId: '',
  status: '' as ResourceExceptionStatus | '',
  exceptionType: '' as ResourceExceptionType | '',
  severity: '' as ResourceExceptionSeverity | '',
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
    const result = await listExceptions({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      resourceId: query.resourceId.trim() || undefined,
      status: query.status || undefined,
      exceptionType: query.exceptionType || undefined,
      severity: query.severity || undefined,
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
  query.resourceId = ''
  query.status = ''
  query.exceptionType = ''
  query.severity = ''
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
const detail = ref<ResourceExceptionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getException(detailId.value, companyKey.value)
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

async function openDetail(row: ResourceExceptionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源异常详情的权限')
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
  exceptionType: '' as ResourceExceptionType | '',
  severity: '' as ResourceExceptionSeverity | '',
  description: '',
  occurredAt: ''
})

function resetForm(): void {
  form.resourceId = ''
  form.exceptionType = ''
  form.severity = ''
  form.description = ''
  form.occurredAt = ''
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增资源异常权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: ResourceExceptionVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资源异常权限')
    return
  }
  if (row.status !== 'OPEN' && row.status !== 'ASSIGNED') {
    ElMessage.warning('仅待处理或已分配状态的异常可编辑')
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
    const result = await getException(row.id, companyKey.value)
    if (seq !== formDetailSeq) return
    form.resourceId = result.resourceId ?? ''
    form.exceptionType = isExceptionType(result.exceptionType) ? result.exceptionType : ''
    form.severity = isExceptionSeverity(result.severity) ? result.severity : ''
    form.description = result.description ?? ''
    form.occurredAt = result.occurredAt ? result.occurredAt.replace('T', ' ').slice(0, 19) : ''
  } catch (error) {
    if (seq !== formDetailSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formDetailSeq) formLoading.value = false
  }
}

function isExceptionType(value?: string | null): value is ResourceExceptionType {
  return value === 'DAMAGE' || value === 'LOSS' || value === 'FAULT' || value === 'LOCATION'
    || value === 'OWNERSHIP' || value === 'OVERDUE' || value === 'OTHER'
}

function isExceptionSeverity(value?: string | null): value is ResourceExceptionSeverity {
  return value === 'LOW' || value === 'MEDIUM' || value === 'HIGH' || value === 'CRITICAL'
}

function handleFormClosed(): void {
  formDetailSeq += 1
  formLoading.value = false
}

async function saveForm(): Promise<void> {
  if (formSaving.value) return
  const resourceId = form.resourceId.trim()
  if (!isPositiveId(resourceId)) {
    ElMessage.warning('资源ID必须为正整数')
    return
  }
  if (form.exceptionType === '') {
    ElMessage.warning('请选择异常类型')
    return
  }
  const description = form.description.trim()
  if (description === '') {
    ElMessage.warning('请输入异常描述')
    return
  }
  if (description.length > 2000) {
    ElMessage.warning('异常描述不能超过 2000 个字符')
    return
  }
  const payload: ResourceExceptionUpsertPayload = {
    companyId: companyKey.value,
    resourceId,
    exceptionType: form.exceptionType,
    severity: form.severity === '' ? null : form.severity,
    description,
    occurredAt: form.occurredAt.trim() === '' ? null : form.occurredAt.trim()
  }
  formSaving.value = true
  try {
    if (formMode.value === 'edit') {
      await updateException(editingId.value, payload)
      ElMessage.success('资源异常已更新')
    } else {
      await createException(payload)
      ElMessage.success('资源异常已登记')
    }
    formVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSaving.value = false
  }
}

const assignVisible = ref(false)
const assignSaving = ref(false)
const assignTarget = ref<ResourceExceptionVO | null>(null)
const assignForm = reactive({ assignedTo: '' })

function openAssign(row: ResourceExceptionVO): void {
  if (!hasPermission(PERM.assign)) {
    ElMessage.warning('当前用户没有分配资源异常权限')
    return
  }
  if (row.status !== 'OPEN') {
    ElMessage.warning('仅待处理状态的异常可分配')
    return
  }
  assignTarget.value = row
  assignForm.assignedTo = ''
  assignVisible.value = true
}

async function saveAssign(): Promise<void> {
  const target = assignTarget.value
  if (target === null || assignSaving.value) return
  const assignedTo = assignForm.assignedTo.trim()
  if (!isPositiveId(assignedTo)) {
    ElMessage.warning('处理人ID必须为正整数')
    return
  }
  assignSaving.value = true
  try {
    await assignException(target.id, companyKey.value, assignedTo)
    ElMessage.success('异常已分配')
    assignVisible.value = false
    refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    assignSaving.value = false
  }
}

async function handleProcess(row: ResourceExceptionVO): Promise<void> {
  if (!hasPermission(PERM.process)) {
    ElMessage.warning('当前用户没有处理资源异常权限')
    return
  }
  if (row.status !== 'ASSIGNED') {
    ElMessage.warning('仅已分配状态的异常可开始处理')
    return
  }
  if (!(await confirmAction(`确认开始处理异常 ${row.exceptionNo} ？`, '开始处理'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await processException(row.id, companyKey.value)
    ElMessage.success('异常已进入处理中')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

const resolveVisible = ref(false)
const resolveSaving = ref(false)
const resolveTarget = ref<ResourceExceptionVO | null>(null)
const resolveForm = reactive({ resolution: '' })

function openResolve(row: ResourceExceptionVO): void {
  if (!hasPermission(PERM.resolve)) {
    ElMessage.warning('当前用户没有解决资源异常权限')
    return
  }
  if (row.status !== 'PROCESSING') {
    ElMessage.warning('仅处理中状态的异常可解决')
    return
  }
  resolveTarget.value = row
  resolveForm.resolution = ''
  resolveVisible.value = true
}

async function saveResolve(): Promise<void> {
  const target = resolveTarget.value
  if (target === null || resolveSaving.value) return
  const resolution = resolveForm.resolution.trim()
  if (resolution === '') {
    ElMessage.warning('请输入解决说明')
    return
  }
  if (resolution.length > 2000) {
    ElMessage.warning('解决说明不能超过 2000 个字符')
    return
  }
  resolveSaving.value = true
  try {
    await resolveException(target.id, companyKey.value, resolution)
    ElMessage.success('异常已解决，待复核')
    resolveVisible.value = false
    refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    resolveSaving.value = false
  }
}

async function handleVerify(row: ResourceExceptionVO): Promise<void> {
  if (!hasPermission(PERM.verify)) {
    ElMessage.warning('当前用户没有复核资源异常权限')
    return
  }
  if (row.status !== 'RESOLVED') {
    ElMessage.warning('仅已解决状态的异常可复核关闭')
    return
  }
  if (!(await confirmAction(`确认复核通过并关闭异常 ${row.exceptionNo} ？`, '复核关闭'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await verifyException(row.id, companyKey.value)
    ElMessage.success('异常已复核关闭')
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
  assignVisible.value = false
  resolveVisible.value = false
  detailVisible.value = false
  formDetailSeq += 1
  detailRequestSeq += 1
  formLoading.value = false
  detailLoading.value = false
  detail.value = null
  assignTarget.value = null
  resolveTarget.value = null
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
  <div class="exc-page app-container">

    <el-card shadow="never" class="exc-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="资源ID">
          <el-input
            v-model="query.resourceId"
            clearable
            maxlength="19"
            placeholder="精确匹配资源ID"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="异常类型">
          <el-select v-model="query.exceptionType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in EXCEPTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="严重程度">
          <el-select v-model="query.severity" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in EXCEPTION_SEVERITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in EXCEPTION_STATUS_OPTIONS"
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
            placeholder="异常单号/描述"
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
        <div class="exc-page__toolbar">
          <span class="exc-page__title">资源异常</span>
          <div class="exc-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              登记异常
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
        empty-text="暂无资源异常"
      >
        <el-table-column label="异常单号" prop="exceptionNo" min-width="170" show-overflow-tooltip />
        <el-table-column label="资源ID" prop="resourceId" min-width="110" show-overflow-tooltip />
        <el-table-column label="异常类型" width="110" align="center">
          <template #default="{ row }">
            {{ exceptionTypeLabel(row.exceptionType) }}
          </template>
        </el-table-column>
        <el-table-column label="严重程度" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="exceptionSeverityTagType(row.severity)" size="small">
              {{ exceptionSeverityLabel(row.severity) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常描述" prop="description" min-width="200" show-overflow-tooltip />
        <el-table-column label="发生时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.occurredAt) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="exceptionStatusTagType(row.status)" size="small">
              {{ exceptionStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="报告人" min-width="100">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.reportedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="处理人" min-width="100">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.assignedTo" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="290" fixed="right">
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
              v-if="hasPermission(PERM.edit) && (row.status === 'OPEN' || row.status === 'ASSIGNED')"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.assign) && row.status === 'OPEN'"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openAssign(row)"
            >
              分配
            </el-button>
            <el-button
              v-if="hasPermission(PERM.process) && row.status === 'ASSIGNED'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleProcess(row)"
            >
              开始处理
            </el-button>
            <el-button
              v-if="hasPermission(PERM.resolve) && row.status === 'PROCESSING'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="openResolve(row)"
            >
              解决
            </el-button>
            <el-button
              v-if="hasPermission(PERM.verify) && row.status === 'RESOLVED'"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="handleVerify(row)"
            >
              复核
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="exc-page__pagination">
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
      :title="formMode === 'edit' ? '编辑资源异常' : '登记资源异常'"
      width="720px"
      :close-on-click-modal="false"
      @closed="handleFormClosed"
    >
      <el-form :model="form" label-width="110px" v-loading="formLoading">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="资源ID" required>
              <el-input
                v-model="form.resourceId"
                :disabled="formMode === 'edit'"
                maxlength="19"
                placeholder="资源档案数字ID"
              />
              <p v-if="formMode === 'edit'" class="exc-page__hint">资源档案创建后不支持更换。</p>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="异常类型" required>
              <el-select v-model="form.exceptionType" placeholder="请选择异常类型" style="width: 100%">
                <el-option
                  v-for="item in EXCEPTION_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="严重程度">
              <el-select v-model="form.severity" clearable placeholder="默认中" style="width: 100%">
                <el-option
                  v-for="item in EXCEPTION_SEVERITY_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发生时间">
              <el-date-picker
                v-model="form.occurredAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填，发生时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="异常描述" required>
              <el-input
                v-model="form.description"
                type="textarea"
                :rows="3"
                maxlength="2000"
                show-word-limit
                placeholder="请输入异常描述（不超过 2000 个字符）"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="exc-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSaving" @click="saveForm">
            {{ formMode === 'edit' ? '保存修改' : '登记异常' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="assignVisible" title="分配异常处理人" width="460px" :close-on-click-modal="false">
      <el-form label-width="92px">
        <el-form-item label="异常单号">
          <el-input :model-value="assignTarget?.exceptionNo ?? ''" disabled />
        </el-form-item>
        <el-form-item label="处理人" required>
          <GadRefInput v-model="assignForm.assignedTo" kind="user" :company-id="companyKey" clearable placeholder="请选择处理人" />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="exc-page__footer">
          <el-button @click="assignVisible = false">取 消</el-button>
          <el-button type="primary" :loading="assignSaving" @click="saveAssign">确认分配</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="resolveVisible" title="解决资源异常" width="560px" :close-on-click-modal="false">
      <el-form label-width="92px">
        <el-form-item label="异常单号">
          <el-input :model-value="resolveTarget?.exceptionNo ?? ''" disabled />
        </el-form-item>
        <el-form-item label="解决说明" required>
          <el-input
            v-model="resolveForm.resolution"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="请输入解决说明（不超过 2000 个字符）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="exc-page__footer">
          <el-button @click="resolveVisible = false">取 消</el-button>
          <el-button type="primary" :loading="resolveSaving" @click="saveResolve">提交解决</el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="资源异常详情" size="820px" @closed="handleDetailClosed">
      <div v-loading="detailLoading" class="exc-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="异常单号">{{ textOrDash(detail.exceptionNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="exceptionStatusTagType(detail.status)" size="small">
              {{ exceptionStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="资源ID">{{ textOrDash(detail.resourceId) }}</el-descriptions-item>
          <el-descriptions-item label="异常类型">{{ exceptionTypeLabel(detail.exceptionType) }}</el-descriptions-item>
          <el-descriptions-item label="严重程度">
            <el-tag :type="exceptionSeverityTagType(detail.severity)" size="small">
              {{ exceptionSeverityLabel(detail.severity) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="发生时间">{{ formatDateTime(detail.occurredAt) }}</el-descriptions-item>
          <el-descriptions-item label="报告人"><GadRefLabel kind="person" :value="detail.reportedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="异常描述" :span="2">
            {{ textOrDash(detail.description) }}
          </el-descriptions-item>
          <el-descriptions-item label="处理人"><GadRefLabel kind="person" :value="detail.assignedTo" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="解决人"><GadRefLabel kind="person" :value="detail.resolvedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="解决说明" :span="2">
            {{ textOrDash(detail.resolution) }}
          </el-descriptions-item>
          <el-descriptions-item label="解决时间">{{ formatDateTime(detail.resolvedAt) }}</el-descriptions-item>
          <el-descriptions-item label="复核人"><GadRefLabel kind="person" :value="detail.verifiedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="复核时间">{{ formatDateTime(detail.verifiedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.exc-page__alert {
  margin-bottom: 12px;
}

.exc-page__filter {
  margin-bottom: 12px;
}

.exc-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.exc-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.exc-page__title {
  font-size: 15px;
  font-weight: 600;
}

.exc-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.exc-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.exc-page__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.exc-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
