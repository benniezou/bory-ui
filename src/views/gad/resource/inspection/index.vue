<script setup name="GadResourceInspection" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelInspection,
  createInspection,
  getInspection,
  listInspections,
  updateInspection
} from '@/api/gad/resource/inspection'
import {
  INSPECTION_FINDING_REQUIRED_RESULTS,
  INSPECTION_RESULT_STATUS_OPTIONS,
  INSPECTION_STATUS_OPTIONS,
  INSPECTION_TYPE_OPTIONS,
  inspectionResultStatusLabel,
  inspectionResultStatusTagType,
  inspectionStatusLabel,
  inspectionStatusTagType,
  inspectionTypeLabel,
  type ResourceInspectionResultStatus,
  type ResourceInspectionStatus,
  type ResourceInspectionType,
  type ResourceInspectionUpsertPayload,
  type ResourceInspectionVO
} from '@/types/gad/resource/inspection'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源巡检（检查）记录登记、编辑与取消页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:inspection:list',
  query: 'gad:resource:inspection:query',
  add: 'gad:resource:inspection:add',
  edit: 'gad:resource:inspection:edit',
  cancel: 'gad:resource:inspection:cancel'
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

function normalizeDateTime(value?: string | null): string {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 19)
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

const loading = ref(false)
const actionBusy = ref(false)
const rows = ref<ResourceInspectionVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  resourceId: '',
  status: '' as ResourceInspectionStatus | '',
  inspectionType: '' as ResourceInspectionType | '',
  resultStatus: '' as ResourceInspectionResultStatus | '',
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
    const result = await listInspections({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      resourceId: query.resourceId.trim() || undefined,
      status: query.status || undefined,
      inspectionType: query.inspectionType || undefined,
      resultStatus: query.resultStatus || undefined,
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
  query.inspectionType = ''
  query.resultStatus = ''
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
const detail = ref<ResourceInspectionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getInspection(detailId.value, companyKey.value)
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

async function openDetail(row: ResourceInspectionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源巡检详情的权限')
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
  inspectionType: '' as ResourceInspectionType | '',
  resultStatus: '' as ResourceInspectionResultStatus | '',
  findingDescription: '',
  correctiveAction: '',
  plannedAt: '',
  inspectedAt: '',
  nextInspectionAt: '',
  inspectorId: '',
  ruleVersion: undefined as number | undefined
})

function resetForm(): void {
  form.resourceId = ''
  form.inspectionType = ''
  form.resultStatus = ''
  form.findingDescription = ''
  form.correctiveAction = ''
  form.plannedAt = ''
  form.inspectedAt = ''
  form.nextInspectionAt = ''
  form.inspectorId = ''
  form.ruleVersion = undefined
}

function isInspectionType(value?: string | null): value is ResourceInspectionType {
  return value === 'PERIODIC' || value === 'TEMPORARY' || value === 'SAFETY' || value === 'OTHER'
}

function isResultStatus(value?: string | null): value is ResourceInspectionResultStatus {
  return value === 'PASS' || value === 'FAIL' || value === 'CONDITIONAL'
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增资源巡检权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: ResourceInspectionVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资源巡检权限')
    return
  }
  if (row.status === 'CANCELLED') {
    ElMessage.warning('已取消的巡检记录不可编辑')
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
    const result = await getInspection(row.id, companyKey.value)
    if (seq !== formDetailSeq) return
    form.resourceId = result.resourceId ?? ''
    form.inspectionType = isInspectionType(result.inspectionType) ? result.inspectionType : ''
    form.resultStatus = isResultStatus(result.resultStatus) ? result.resultStatus : ''
    form.findingDescription = result.findingDescription ?? ''
    form.correctiveAction = result.correctiveAction ?? ''
    form.plannedAt = normalizeDateTime(result.plannedAt)
    form.inspectedAt = normalizeDateTime(result.inspectedAt)
    form.nextInspectionAt = normalizeDateTime(result.nextInspectionAt)
    form.inspectorId = result.inspectorId ?? ''
    form.ruleVersion = result.ruleVersion === null || result.ruleVersion === undefined
      ? undefined : result.ruleVersion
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
    ElMessage.warning('资源ID必须为正整数')
    return
  }
  if (form.inspectionType === '') {
    ElMessage.warning('请选择检查类型')
    return
  }
  if (form.resultStatus === '') {
    ElMessage.warning('请选择检查结果')
    return
  }
  const findingDescription = form.findingDescription.trim()
  if (INSPECTION_FINDING_REQUIRED_RESULTS.includes(form.resultStatus) && findingDescription === '') {
    ElMessage.warning('检查结果为不通过或有条件通过时必须填写检查发现')
    return
  }
  if (findingDescription.length > 2000) {
    ElMessage.warning('检查发现不能超过 2000 个字符')
    return
  }
  const correctiveAction = form.correctiveAction.trim()
  if (correctiveAction.length > 2000) {
    ElMessage.warning('整改措施不能超过 2000 个字符')
    return
  }
  const inspectorId = form.inspectorId.trim()
  if (inspectorId !== '' && !isPositiveId(inspectorId)) {
    ElMessage.warning('检查人员工ID必须为正整数')
    return
  }
  const payload: ResourceInspectionUpsertPayload = {
    companyId: companyKey.value,
    resourceId,
    inspectionType: form.inspectionType,
    plannedAt: form.plannedAt.trim() === '' ? null : form.plannedAt.trim(),
    inspectedAt: form.inspectedAt.trim() === '' ? null : form.inspectedAt.trim(),
    inspectorId: inspectorId === '' ? null : inspectorId,
    resultStatus: form.resultStatus,
    findingDescription: findingDescription === '' ? null : findingDescription,
    correctiveAction: correctiveAction === '' ? null : correctiveAction,
    nextInspectionAt: form.nextInspectionAt.trim() === '' ? null : form.nextInspectionAt.trim(),
    ruleVersion: form.ruleVersion === undefined ? null : form.ruleVersion
  }
  formSaving.value = true
  try {
    if (formMode.value === 'edit') {
      await updateInspection(editingId.value, payload)
      ElMessage.success('资源巡检记录已更新')
    } else {
      await createInspection(payload)
      ElMessage.success('资源巡检记录已登记')
    }
    formVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSaving.value = false
  }
}

async function handleCancel(row: ResourceInspectionVO): Promise<void> {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消资源巡检权限')
    return
  }
  if (row.status === 'CANCELLED') {
    ElMessage.warning('巡检记录已取消，不能重复取消')
    return
  }
  const reason = await promptOptionalReason(`取消巡检 - ${row.inspectionNo}`, '取消原因', 500)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await cancelInspection(row.id, companyKey.value, reason)
    ElMessage.success('巡检记录已取消')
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
  <div class="ins-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="ins-page__alert"
      title="当前未解析到公司上下文，无法加载资源巡检数据，请先选择公司。"
    />

    <el-card shadow="never" class="ins-page__filter">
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
        <el-form-item label="检查类型">
          <el-select v-model="query.inspectionType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in INSPECTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检查结果">
          <el-select v-model="query.resultStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in INSPECTION_RESULT_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in INSPECTION_STATUS_OPTIONS"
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
            placeholder="检查单号"
            style="width: 170px"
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
        <div class="ins-page__toolbar">
          <span class="ins-page__title">资源巡检</span>
          <div class="ins-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增巡检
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
        empty-text="暂无资源巡检记录"
      >
        <el-table-column label="检查单号" prop="inspectionNo" min-width="165" show-overflow-tooltip />
        <el-table-column label="资源ID" prop="resourceId" min-width="105" show-overflow-tooltip />
        <el-table-column label="检查类型" width="100" align="center">
          <template #default="{ row }">
            {{ inspectionTypeLabel(row.inspectionType) }}
          </template>
        </el-table-column>
        <el-table-column label="计划时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.plannedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="检查时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.inspectedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="检查人" min-width="95">
          <template #default="{ row }">
            {{ textOrDash(row.inspectorId) }}
          </template>
        </el-table-column>
        <el-table-column label="检查结果" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="inspectionResultStatusTagType(row.resultStatus)" size="small">
              {{ inspectionResultStatusLabel(row.resultStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="检查发现" prop="findingDescription" min-width="180" show-overflow-tooltip />
        <el-table-column label="整改措施" prop="correctiveAction" min-width="180" show-overflow-tooltip />
        <el-table-column label="下次检查时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.nextInspectionAt) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="inspectionStatusTagType(row.status)" size="small">
              {{ inspectionStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.status !== 'CANCELLED'"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && row.status !== 'CANCELLED'"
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

      <div class="ins-page__pagination">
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
      :title="formMode === 'edit' ? '编辑资源巡检' : '新增资源巡检'"
      width="860px"
      top="5vh"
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
              <p v-if="formMode === 'edit'" class="ins-page__hint">资源档案创建后不支持更换。</p>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="检查类型" required>
              <el-select v-model="form.inspectionType" placeholder="请选择检查类型" style="width: 100%">
                <el-option
                  v-for="item in INSPECTION_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="检查结果" required>
              <el-select v-model="form.resultStatus" placeholder="请选择检查结果" style="width: 100%">
                <el-option
                  v-for="item in INSPECTION_RESULT_STATUS_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="检查人ID">
              <el-input v-model="form.inspectorId" maxlength="19" placeholder="选填，留空默认当前操作人" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划检查时间">
              <el-date-picker
                v-model="form.plannedAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="实际检查时间">
              <el-date-picker
                v-model="form.inspectedAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填，新增留空默认当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="下次检查时间">
              <el-date-picker
                v-model="form.nextInspectionAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="规则版本">
              <el-input-number
                v-model="form.ruleVersion"
                :step="1"
                :precision="0"
                controls-position="right"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="检查发现" :required="INSPECTION_FINDING_REQUIRED_RESULTS.includes(form.resultStatus)">
              <el-input
                v-model="form.findingDescription"
                type="textarea"
                :rows="3"
                maxlength="2000"
                show-word-limit
                placeholder="检查结果为不通过或有条件通过时必填（不超过 2000 个字符）"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="整改措施">
              <el-input
                v-model="form.correctiveAction"
                type="textarea"
                :rows="3"
                maxlength="2000"
                show-word-limit
                placeholder="选填，不超过 2000 个字符"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="新增巡检记录保存后状态由后端固定为已完成（COMPLETED）；已取消记录不可编辑。"
        />
      </el-form>
      <template #footer>
        <div class="ins-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSaving" @click="saveForm">
            {{ formMode === 'edit' ? '保存修改' : '新增巡检' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="资源巡检详情" size="820px" @closed="handleDetailClosed">
      <div v-loading="detailLoading" class="ins-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="检查单号">{{ textOrDash(detail.inspectionNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="inspectionStatusTagType(detail.status)" size="small">
              {{ inspectionStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="资源ID">{{ textOrDash(detail.resourceId) }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ textOrDash(detail.companyId) }}</el-descriptions-item>
          <el-descriptions-item label="检查类型">{{ inspectionTypeLabel(detail.inspectionType) }}</el-descriptions-item>
          <el-descriptions-item label="检查结果">
            <el-tag :type="inspectionResultStatusTagType(detail.resultStatus)" size="small">
              {{ inspectionResultStatusLabel(detail.resultStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="计划检查时间">{{ formatDateTime(detail.plannedAt) }}</el-descriptions-item>
          <el-descriptions-item label="实际检查时间">{{ formatDateTime(detail.inspectedAt) }}</el-descriptions-item>
          <el-descriptions-item label="检查人">{{ textOrDash(detail.inspectorId) }}</el-descriptions-item>
          <el-descriptions-item label="下次检查时间">{{ formatDateTime(detail.nextInspectionAt) }}</el-descriptions-item>
          <el-descriptions-item label="规则版本">{{ textOrDash(detail.ruleVersion) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="检查发现" :span="2">
            {{ textOrDash(detail.findingDescription) }}
          </el-descriptions-item>
          <el-descriptions-item label="整改措施" :span="2">
            {{ textOrDash(detail.correctiveAction) }}
          </el-descriptions-item>
        </el-descriptions>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.ins-page__alert {
  margin-bottom: 12px;
}

.ins-page__filter {
  margin-bottom: 12px;
}

.ins-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.ins-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ins-page__title {
  font-size: 15px;
  font-weight: 600;
}

.ins-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.ins-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.ins-page__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.ins-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
