<script setup name="GadResourceRecovery" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelRecovery,
  confirmRecovery,
  createRecovery,
  getRecovery,
  listRecoveries,
  rejectRecovery,
  submitRecovery,
  updateRecovery
} from '@/api/gad/resource/recovery'
import {
  RECOVERY_CANCELLABLE_STATUSES,
  RECOVERY_STATUS_OPTIONS,
  RECOVERY_TYPE_OPTIONS,
  recoveryStatusLabel,
  recoveryStatusTagType,
  recoveryTypeLabel,
  type ResourceRecoveryQuery,
  type ResourceRecoveryStatus,
  type ResourceRecoveryType,
  type ResourceRecoveryUpsertPayload,
  type ResourceRecoveryVO
} from '@/types/gad/resource/recovery'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源回收单列表及草稿维护、提交、确认、驳回、取消页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:recovery:list',
  query: 'gad:resource:recovery:query',
  add: 'gad:resource:recovery:add',
  edit: 'gad:resource:recovery:edit',
  submit: 'gad:resource:recovery:submit',
  confirm: 'gad:resource:recovery:confirm',
  reject: 'gad:resource:recovery:reject',
  cancel: 'gad:resource:recovery:cancel'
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
const rows = ref<ResourceRecoveryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  resourceId: '',
  status: '' as ResourceRecoveryStatus | '',
  recoveryType: '' as ResourceRecoveryType | '',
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
    const params: ResourceRecoveryQuery = {
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      resourceId: query.resourceId.trim() || undefined,
      status: query.status || undefined,
      recoveryType: query.recoveryType || undefined,
      keyword: query.keyword.trim() || undefined
    }
    const result = await listRecoveries(params)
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
  query.recoveryType = ''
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
const detail = ref<ResourceRecoveryVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getRecovery(detailId.value, companyKey.value)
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

async function openDetail(row: ResourceRecoveryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看回收单详情的权限')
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
  allocationId: '',
  recoveryType: '' as ResourceRecoveryType | '',
  recoveryReason: '',
  recoveryLocationId: '',
  resourceCondition: ''
})

function resetForm(): void {
  form.resourceId = ''
  form.allocationId = ''
  form.recoveryType = ''
  form.recoveryReason = ''
  form.recoveryLocationId = ''
  form.resourceCondition = ''
}

function isRecoveryType(value?: string | null): value is ResourceRecoveryType {
  return value === 'VOLUNTARY' || value === 'EXPIRED' || value === 'REASSIGN'
    || value === 'EMPLOYEE_EXIT' || value === 'OTHER'
}

function fillForm(detailValue: ResourceRecoveryVO): void {
  form.resourceId = detailValue.resourceId ?? ''
  form.allocationId = detailValue.allocationId ?? ''
  form.recoveryType = isRecoveryType(detailValue.recoveryType) ? detailValue.recoveryType : ''
  form.recoveryReason = detailValue.recoveryReason ?? ''
  form.recoveryLocationId = detailValue.recoveryLocationId ?? ''
  form.resourceCondition = detailValue.resourceCondition ?? ''
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增回收单权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: ResourceRecoveryVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑回收单权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的回收单可编辑')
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
    const result = await getRecovery(row.id, companyKey.value)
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

async function saveForm(): Promise<void> {
  if (formSaving.value) return
  const resourceId = form.resourceId.trim()
  if (!isPositiveId(resourceId)) {
    ElMessage.warning('回收资源ID必须为正整数')
    return
  }
  const allocationId = form.allocationId.trim()
  if (allocationId !== '' && !isPositiveId(allocationId)) {
    ElMessage.warning('分配关系ID必须为正整数')
    return
  }
  if (form.recoveryType === '') {
    ElMessage.warning('请选择回收类型')
    return
  }
  const recoveryReason = form.recoveryReason.trim()
  if (recoveryReason === '') {
    ElMessage.warning('回收原因不能为空')
    return
  }
  if (recoveryReason.length > 1000) {
    ElMessage.warning('回收原因不能超过 1000 个字符')
    return
  }
  const recoveryLocationId = form.recoveryLocationId.trim()
  if (recoveryLocationId !== '' && !isPositiveId(recoveryLocationId)) {
    ElMessage.warning('回收存放地点ID必须为正整数')
    return
  }
  const resourceCondition = form.resourceCondition.trim()
  if (resourceCondition.length > 1000) {
    ElMessage.warning('资源状况不能超过 1000 个字符')
    return
  }
  const payload: ResourceRecoveryUpsertPayload = {
    companyId: companyKey.value,
    resourceId,
    allocationId: allocationId === '' ? null : allocationId,
    recoveryType: form.recoveryType,
    recoveryReason,
    recoveryLocationId: recoveryLocationId === '' ? null : recoveryLocationId,
    resourceCondition: resourceCondition === '' ? null : resourceCondition
  }
  formSaving.value = true
  try {
    if (formMode.value === 'edit') {
      await updateRecovery(editingId.value, payload)
      ElMessage.success('回收单已更新')
    } else {
      await createRecovery(payload)
      ElMessage.success('回收单已创建')
    }
    formVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSaving.value = false
  }
}

async function handleSubmit(row: ResourceRecoveryVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交回收单权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的回收单可提交')
    return
  }
  if (!(await confirmAction(`确认提交回收单 ${row.recoveryNo} ？提交后进入待确认。`, '提交回收单'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await submitRecovery(row.id, companyKey.value)
    ElMessage.success('回收单已提交')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleConfirm(row: ResourceRecoveryVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认回收单权限')
    return
  }
  if (row.status !== 'SUBMITTED') {
    ElMessage.warning('仅已提交状态的回收单可确认')
    return
  }
  if (!(await confirmAction(`确认回收单 ${row.recoveryNo} ？确认后资源将回写为可用状态并召回生效分配。`, '确认回收'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await confirmRecovery(row.id, companyKey.value)
    ElMessage.success('回收单已确认')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleReject(row: ResourceRecoveryVO): Promise<void> {
  if (!hasPermission(PERM.reject)) {
    ElMessage.warning('当前用户没有驳回回收单权限')
    return
  }
  if (row.status !== 'SUBMITTED') {
    ElMessage.warning('仅已提交状态的回收单可驳回')
    return
  }
  const reason = await promptReason(`驳回回收单 - ${row.recoveryNo}`, '驳回原因', 1000)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await rejectRecovery(row.id, companyKey.value, reason)
    ElMessage.success('回收单已驳回')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleCancel(row: ResourceRecoveryVO): Promise<void> {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消回收单权限')
    return
  }
  if (!RECOVERY_CANCELLABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('当前状态不允许取消')
    return
  }
  const reason = await promptReason(`取消回收单 - ${row.recoveryNo}`, '取消原因', 1000)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await cancelRecovery(row.id, companyKey.value, reason)
    ElMessage.success('回收单已取消')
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
  <div class="rec-page app-container">

    <el-card shadow="never" class="rec-page__filter">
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
        <el-form-item label="回收类型">
          <el-select v-model="query.recoveryType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in RECOVERY_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in RECOVERY_STATUS_OPTIONS"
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
            placeholder="回收单号 / 回收原因"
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
        <div class="rec-page__toolbar">
          <span class="rec-page__title">回收</span>
          <div class="rec-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增回收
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
        empty-text="暂无回收单"
      >
        <el-table-column label="回收单号" prop="recoveryNo" min-width="165" show-overflow-tooltip />
        <el-table-column label="资源ID" prop="resourceId" min-width="105" show-overflow-tooltip />
        <el-table-column label="分配关系ID" min-width="105">
          <template #default="{ row }">
            <GadRefLabel kind="location" :value="row.allocationId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="回收类型" width="110" align="center">
          <template #default="{ row }">
            {{ recoveryTypeLabel(row.recoveryType) }}
          </template>
        </el-table-column>
        <el-table-column label="回收原因" prop="recoveryReason" min-width="180" show-overflow-tooltip />
        <el-table-column label="存放地点" min-width="105">
          <template #default="{ row }">
            <GadRefLabel kind="location" :value="row.recoveryLocationId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="资源状况" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ textOrDash(row.resourceCondition) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="recoveryStatusTagType(row.status)" size="small">
              {{ recoveryStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="回收人" min-width="95">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.recoveredBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="回收时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.recoveredAt) }}
          </template>
        </el-table-column>
        <el-table-column label="确认人" min-width="95">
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
        <el-table-column label="操作" width="280" fixed="right">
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
              type="warning"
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
              v-if="hasPermission(PERM.cancel) && RECOVERY_CANCELLABLE_STATUSES.includes(row.status)"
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

      <div class="rec-page__pagination">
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
      :title="formMode === 'edit' ? '编辑回收单' : '新增回收单'"
      width="720px"
      :close-on-click-modal="false"
      @closed="handleFormClosed"
    >
      <el-form :model="form" label-width="120px" v-loading="formLoading">
        <el-form-item label="回收资源ID" required>
          <el-input v-model="form.resourceId" maxlength="19" placeholder="资源档案数字ID" />
        </el-form-item>
        <el-form-item label="分配关系ID">
          <GadRefInput v-model="form.allocationId" kind="location" :company-id="companyKey" clearable placeholder="请选择分配关系ID" />
        </el-form-item>
        <el-form-item label="回收类型" required>
          <el-select v-model="form.recoveryType" placeholder="请选择回收类型" style="width: 100%">
            <el-option
              v-for="item in RECOVERY_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="回收原因" required>
          <el-input
            v-model="form.recoveryReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="必填，不超过 1000 个字符"
          />
        </el-form-item>
        <el-form-item label="存放地点">
          <GadRefInput v-model="form.recoveryLocationId" kind="location" :company-id="companyKey" clearable placeholder="请选择存放地点" />
        </el-form-item>
        <el-form-item label="资源状况">
          <el-input
            v-model="form.resourceCondition"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填，不超过 1000 个字符"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="rec-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSaving" @click="saveForm">
            {{ formMode === 'edit' ? '保存修改' : '新增回收' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="回收单详情" size="820px" @closed="handleDetailClosed">
      <div v-loading="detailLoading" class="rec-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="回收单号">{{ textOrDash(detail.recoveryNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="recoveryStatusTagType(detail.status)" size="small">
              {{ recoveryStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="资源ID">{{ textOrDash(detail.resourceId) }}</el-descriptions-item>
          <el-descriptions-item label="分配关系ID"><GadRefLabel kind="location" :value="detail.allocationId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="回收类型">{{ recoveryTypeLabel(detail.recoveryType) }}</el-descriptions-item>
          <el-descriptions-item label="存放地点"><GadRefLabel kind="location" :value="detail.recoveryLocationId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="回收原因" :span="2">
            {{ textOrDash(detail.recoveryReason) }}
          </el-descriptions-item>
          <el-descriptions-item label="资源状况" :span="2">
            {{ textOrDash(detail.resourceCondition) }}
          </el-descriptions-item>
          <el-descriptions-item label="回收人"><GadRefLabel kind="person" :value="detail.recoveredBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="回收时间">{{ formatDateTime(detail.recoveredAt) }}</el-descriptions-item>
          <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.rec-page__alert {
  margin-bottom: 12px;
}

.rec-page__filter {
  margin-bottom: 12px;
}

.rec-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.rec-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.rec-page__title {
  font-size: 15px;
  font-weight: 600;
}

.rec-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.rec-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.rec-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
