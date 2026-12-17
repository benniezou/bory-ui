<script setup name="GadReportCatalogDataset" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeReportDatasetStatus,
  getReportDataset,
  listReportDatasets
} from '@/api/gad/report/catalog-dataset'
import {
  DATASET_SCOPE_OPTIONS,
  DATASET_STATUS_OPTIONS,
  DATASET_TYPE_OPTIONS,
  REFRESH_MODE_OPTIONS,
  allowedDatasetTargets,
  canEditDataset,
  datasetScopeLabel,
  datasetStatusLabel,
  datasetStatusTagType,
  datasetTypeLabel,
  refreshModeLabel,
  type ReportDatasetScopeType,
  type ReportDatasetStatus,
  type ReportDatasetType,
  type ReportDatasetVO,
  type ReportRefreshMode
} from '@/types/gad/report/catalog-dataset'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import DatasetForm from './components/DatasetForm.vue'
import DatasetDetail from './components/DatasetDetail.vue'

/**
 * GAD-11 报表数据集列表页（菜单组件 gad/report/catalog/dataset/index）。
 *
 * - 列表按公司上下文查询，结果包含集团公共与本公司专属数据集；
 * - 仅 DRAFT 可编辑；状态流转：DRAFT → ACTIVE/INACTIVE、ACTIVE ⇄ INACTIVE；
 * - 按钮按权限 + 状态显隐。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:dataset:list',
  query: 'gad:report:dataset:query',
  add: 'gad:report:dataset:add',
  edit: 'gad:report:dataset:edit',
  status: 'gad:report:dataset:status'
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
const rows = ref<ReportDatasetVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  scopeType: ReportDatasetScopeType | ''
  sourceDomain: string
  datasetType: ReportDatasetType | ''
  refreshMode: ReportRefreshMode | ''
  datasetStatus: ReportDatasetStatus | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  scopeType: '',
  sourceDomain: '',
  datasetType: '',
  refreshMode: '',
  datasetStatus: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportDatasets({
      companyId: companyKey.value,
      scopeType: query.scopeType || undefined,
      sourceDomain: query.sourceDomain.trim() || undefined,
      datasetType: query.datasetType || undefined,
      refreshMode: query.refreshMode || undefined,
      datasetStatus: query.datasetStatus || undefined,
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
  query.scopeType = ''
  query.sourceDomain = ''
  query.datasetType = ''
  query.refreshMode = ''
  query.datasetStatus = ''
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
    ElMessage.warning('当前用户没有新增报表数据集权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: ReportDatasetVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑报表数据集权限')
    return
  }
  if (!canEditDataset(row.datasetStatus)) {
    ElMessage.warning('仅草稿(DRAFT)状态的报表数据集允许修改')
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
const detail = ref<ReportDatasetVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getReportDataset(detailId.value, companyKey.value)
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

async function openDetail(row: ReportDatasetVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看报表数据集详情的权限')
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
const statusTarget = ref<ReportDatasetVO | null>(null)
const statusForm = reactive<{ targetStatus: ReportDatasetStatus | ''; reason: string }>({
  targetStatus: '',
  reason: ''
})

const statusTargetOptions = computed<Array<{ value: ReportDatasetStatus; label: string }>>(() =>
  allowedDatasetTargets(statusTarget.value?.datasetStatus).map((value) => ({
    value,
    label: datasetStatusLabel(value)
  }))
)

function openStatus(row: ReportDatasetVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有报表数据集状态变更权限')
    return
  }
  const allowed = allowedDatasetTargets(row.datasetStatus)
  if (allowed.length === 0) {
    ElMessage.warning('当前报表数据集状态不可变更')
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
    await changeReportDatasetStatus(target.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('报表数据集状态已变更')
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
  <div class="report-dataset-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="report-dataset-page__alert"
      title="当前未解析到公司上下文，无法查询报表数据集，请先选择公司。"
    />

    <el-card shadow="never" class="report-dataset-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="编码/名称"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="归属范围">
          <el-select v-model="query.scopeType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in DATASET_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源业务域">
          <el-input
            v-model="query.sourceDomain"
            clearable
            maxlength="32"
            placeholder="如 GAD-01"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="数据集类型">
          <el-select v-model="query.datasetType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in DATASET_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="刷新方式">
          <el-select v-model="query.refreshMode" clearable placeholder="全部" style="width: 100px">
            <el-option
              v-for="item in REFRESH_MODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.datasetStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in DATASET_STATUS_OPTIONS"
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
        <div class="report-dataset-page__toolbar">
          <span class="report-dataset-page__title">报表数据集</span>
          <div class="report-dataset-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增数据集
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
        empty-text="暂无报表数据集"
      >
        <el-table-column label="数据集编码" prop="datasetCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="数据集名称" prop="datasetName" min-width="160" show-overflow-tooltip />
        <el-table-column label="归属范围" width="95" align="center">
          <template #default="{ row }">
            {{ datasetScopeLabel(row.scopeType) }}
          </template>
        </el-table-column>
        <el-table-column label="来源业务域" prop="sourceDomain" width="110" align="center" />
        <el-table-column label="类型" width="85" align="center">
          <template #default="{ row }">
            {{ datasetTypeLabel(row.datasetType) }}
          </template>
        </el-table-column>
        <el-table-column label="刷新方式" width="90" align="center">
          <template #default="{ row }">
            {{ refreshModeLabel(row.refreshMode) }}
          </template>
        </el-table-column>
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">
            V{{ row.datasetVersion ?? 1 }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="datasetStatusTagType(row.datasetStatus)" size="small">
              {{ datasetStatusLabel(row.datasetStatus) }}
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
              v-if="hasPermission(PERM.edit) && canEditDataset(row.datasetStatus)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && allowedDatasetTargets(row.datasetStatus).length > 0"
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

      <div class="report-dataset-page__pagination">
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

    <DatasetForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <DatasetDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="statusVisible"
      title="报表数据集状态变更"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-dataset-page__dialog-alert"
        :title="`当前数据集「${statusTarget?.datasetName ?? ''}」状态为「${datasetStatusLabel(statusTarget?.datasetStatus)}」，请选择目标状态。`"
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
.report-dataset-page__alert {
  margin-bottom: 12px;
}

.report-dataset-page__filter {
  margin-bottom: 12px;
}

.report-dataset-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.report-dataset-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-dataset-page__title {
  font-size: 15px;
  font-weight: 600;
}

.report-dataset-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.report-dataset-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.report-dataset-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
