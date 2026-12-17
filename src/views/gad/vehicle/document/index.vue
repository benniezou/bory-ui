<script setup name="GadVehicleDocument" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { changeDocumentStatus, getDocument, listDocuments } from '@/api/gad/vehicle/document'
import {
  DOCUMENT_STATUS_OPTIONS,
  DOCUMENT_TYPE_OPTIONS,
  allowedDocumentTargets,
  documentStatusLabel,
  documentStatusTagType,
  documentTypeLabel,
  type VehicleDocumentStatus,
  type VehicleDocumentType,
  type VehicleDocumentVO
} from '@/types/gad/vehicle/document'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import DocumentForm from './components/DocumentForm.vue'
import DocumentDetail from './components/DocumentDetail.vue'

/**
 * GAD-08.7 车辆证照及其他档案列表页（菜单组件 gad/vehicle/document/index）。
 *
 * - 列表按公司隔离，可按车辆/证照类型/证照状态/关键字筛选；
 * - 新建默认 VALID；仅非 REVOKED 可编辑，且所属车辆不可变更；
 * - 状态流转：VALID ⇄ EXPIRED，VALID/EXPIRED → REVOKED（终态），按钮按权限 + 状态显隐。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:document:list',
  query: 'gad:vehicle:document:query',
  add: 'gad:vehicle:document:add',
  edit: 'gad:vehicle:document:edit',
  status: 'gad:vehicle:document:status'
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

const loading = ref(false)
const rows = ref<VehicleDocumentVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  vehicleId: string
  documentType: VehicleDocumentType | ''
  documentStatus: VehicleDocumentStatus | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  vehicleId: '',
  documentType: '',
  documentStatus: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const vehicleId = query.vehicleId.trim()
  if (vehicleId !== '' && !/^[1-9]\d*$/.test(vehicleId)) {
    ElMessage.warning('车辆ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listDocuments({
      companyId: companyKey.value,
      vehicleId: vehicleId || undefined,
      documentType: query.documentType || undefined,
      documentStatus: query.documentStatus || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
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
  query.keyword = ''
  query.vehicleId = ''
  query.documentType = ''
  query.documentStatus = ''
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

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增车辆证照权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VehicleDocumentVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑车辆证照权限')
    return
  }
  if (row.documentStatus === 'REVOKED') {
    ElMessage.warning('已吊销的车辆证照不允许修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
  if (detailVisible.value) {
    void loadDetail()
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<VehicleDocumentVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getDocument(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleDocumentVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆证照详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<VehicleDocumentVO | null>(null)
const statusForm = reactive<{ targetStatus: VehicleDocumentStatus | ''; reason: string }>({
  targetStatus: '',
  reason: ''
})

const statusTargetOptions = computed<Array<{ value: VehicleDocumentStatus; label: string }>>(() =>
  allowedDocumentTargets(statusTarget.value?.documentStatus).map((value) => ({
    value,
    label: documentStatusLabel(value)
  }))
)

function openStatus(row: VehicleDocumentVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有车辆证照状态变更权限')
    return
  }
  const allowed = allowedDocumentTargets(row.documentStatus)
  if (allowed.length === 0) {
    ElMessage.warning('已吊销的车辆证照不可再变更状态')
    return
  }
  statusTarget.value = row
  statusForm.targetStatus = allowed[0]
  statusForm.reason = ''
  statusVisible.value = true
}

function handleStatusVisibleChange(value: boolean): void {
  statusVisible.value = value
  if (!value) {
    statusTarget.value = null
  }
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const target = statusTarget.value
  if (!target) return
  if (!statusForm.targetStatus) {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusForm.reason.trim().length > 1000) {
    ElMessage.warning('状态变更原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeDocumentStatus(target.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('车辆证照状态已变更')
    statusVisible.value = false
    await getList()
    if (detailVisible.value && detailId.value === target.id) {
      await loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  statusVisible.value = false
  statusTarget.value = null
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="doc-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="doc-page__alert"
      title="当前未解析到公司上下文，无法查询车辆证照，请先选择公司。"
    />

    <el-card shadow="never" class="doc-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="证照编号/名称/发证机关"
            style="width: 210px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="证照类型">
          <el-select v-model="query.documentType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in DOCUMENT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="证照状态">
          <el-select v-model="query.documentStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in DOCUMENT_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="doc-page__toolbar">
          <span class="doc-page__title">车辆证照</span>
          <div class="doc-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增证照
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
        empty-text="暂无车辆证照"
      >
        <el-table-column label="证照名称" prop="documentName" min-width="150" show-overflow-tooltip />
        <el-table-column label="证照类型" width="105" align="center">
          <template #default="{ row }">
            {{ documentTypeLabel(row.documentType) }}
          </template>
        </el-table-column>
        <el-table-column label="证照编号" prop="documentNo" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.documentNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="车辆ID" prop="vehicleId" width="100" align="center" />
        <el-table-column label="发证机关" prop="issuingAuthority" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.issuingAuthority || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="签发日期" width="110" align="center">
          <template #default="{ row }">
            {{ row.issueDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="截止日期" width="110" align="center">
          <template #default="{ row }">
            {{ row.expiryDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="documentStatusTagType(row.documentStatus)" size="small">
              {{ documentStatusLabel(row.documentStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.documentStatus !== 'REVOKED'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && allowedDocumentTargets(row.documentStatus).length > 0"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="doc-page__pagination">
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

    <DocumentForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <DocumentDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="statusVisible"
      title="车辆证照状态变更"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="doc-page__dialog-alert"
        :title="`证照「${statusTarget?.documentName ?? ''}」当前状态为「${documentStatusLabel(statusTarget?.documentStatus)}」，请选择目标状态。`"
      />
      <el-form label-width="90px">
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.targetStatus" placeholder="请选择" style="width: 220px">
            <el-option
              v-for="item in statusTargetOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="statusForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，说明状态变更原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取 消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">
          确认变更
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.doc-page__alert {
  margin-bottom: 12px;
}

.doc-page__filter {
  margin-bottom: 12px;
}

.doc-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.doc-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.doc-page__title {
  font-size: 15px;
  font-weight: 600;
}

.doc-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.doc-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.doc-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
