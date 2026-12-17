<script setup name="GadReportCatalogMetric" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeReportMetricStatus,
  getReportMetric,
  listReportMetrics
} from '@/api/gad/report/catalog-metric'
import {
  CURRENCY_MODE_OPTIONS,
  METRIC_SCOPE_OPTIONS,
  METRIC_STATUS_OPTIONS,
  METRIC_TYPE_OPTIONS,
  allowedMetricTargets,
  currencyModeLabel,
  metricScopeLabel,
  metricStatusLabel,
  metricStatusTagType,
  metricTypeLabel,
  type ReportCurrencyMode,
  type ReportMetricScopeType,
  type ReportMetricStatus,
  type ReportMetricType,
  type ReportMetricVO
} from '@/types/gad/report/catalog-metric'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import MetricForm from './components/MetricForm.vue'
import MetricDetail from './components/MetricDetail.vue'

/**
 * GAD-11 指标列表页（菜单组件 gad/report/catalog/metric/index）。
 *
 * - 列表按公司上下文查询，含集团公共与本公司专属指标；
 * - 可按归属范围/业务域/指标类型/数据集/币种模式/状态/关键字筛选；
 * - 指标可编辑（提交携带版本做乐观锁校验），状态 ACTIVE ⇄ INACTIVE。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:metric:list',
  query: 'gad:report:metric:query',
  add: 'gad:report:metric:add',
  edit: 'gad:report:metric:edit',
  status: 'gad:report:metric:status'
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
const rows = ref<ReportMetricVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  scopeType: ReportMetricScopeType | ''
  metricDomain: string
  metricType: ReportMetricType | ''
  datasetId: string
  currencyMode: ReportCurrencyMode | ''
  metricStatus: ReportMetricStatus | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  scopeType: '',
  metricDomain: '',
  metricType: '',
  datasetId: '',
  currencyMode: '',
  metricStatus: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const datasetId = query.datasetId.trim()
  if (datasetId !== '' && !/^[1-9]\d*$/.test(datasetId)) {
    ElMessage.warning('数据集ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportMetrics({
      companyId: companyKey.value,
      scopeType: query.scopeType || undefined,
      metricDomain: query.metricDomain.trim() || undefined,
      metricType: query.metricType || undefined,
      datasetId: datasetId || undefined,
      currencyMode: query.currencyMode || undefined,
      metricStatus: query.metricStatus || undefined,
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
  query.metricDomain = ''
  query.metricType = ''
  query.datasetId = ''
  query.currencyMode = ''
  query.metricStatus = ''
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
    ElMessage.warning('当前用户没有新增指标权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: ReportMetricVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑指标权限')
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
const detail = ref<ReportMetricVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getReportMetric(detailId.value, companyKey.value)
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

async function openDetail(row: ReportMetricVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看指标详情的权限')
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
const statusTarget = ref<ReportMetricVO | null>(null)
const statusForm = reactive<{ targetStatus: ReportMetricStatus | ''; reason: string }>({
  targetStatus: '',
  reason: ''
})

const statusTargetOptions = computed<Array<{ value: ReportMetricStatus; label: string }>>(() =>
  allowedMetricTargets(statusTarget.value?.metricStatus).map((value) => ({
    value,
    label: metricStatusLabel(value)
  }))
)

function openStatus(row: ReportMetricVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有指标状态变更权限')
    return
  }
  const allowed = allowedMetricTargets(row.metricStatus)
  if (allowed.length === 0) {
    ElMessage.warning('当前指标状态不可变更')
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
    await changeReportMetricStatus(target.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('指标状态已变更')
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
  <div class="report-metric-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="report-metric-page__alert"
      title="当前未解析到公司上下文，无法查询指标，请先选择公司。"
    />

    <el-card shadow="never" class="report-metric-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="指标编码/名称"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="归属范围">
          <el-select v-model="query.scopeType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in METRIC_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="业务域">
          <el-input
            v-model="query.metricDomain"
            clearable
            maxlength="32"
            placeholder="指标业务域"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="指标类型">
          <el-select v-model="query.metricType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in METRIC_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="数据集ID">
          <el-input
            v-model="query.datasetId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="币种模式">
          <el-select v-model="query.currencyMode" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CURRENCY_MODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.metricStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in METRIC_STATUS_OPTIONS"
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
        <div class="report-metric-page__toolbar">
          <span class="report-metric-page__title">指标</span>
          <div class="report-metric-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增指标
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
        empty-text="暂无指标"
      >
        <el-table-column label="指标编码" prop="metricCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="指标名称" prop="metricName" min-width="170" show-overflow-tooltip />
        <el-table-column label="归属范围" width="100" align="center">
          <template #default="{ row }">
            {{ metricScopeLabel(row.scopeType) }}
          </template>
        </el-table-column>
        <el-table-column label="业务域" width="110" align="center" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.metricDomain || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="指标类型" width="90" align="center">
          <template #default="{ row }">
            {{ metricTypeLabel(row.metricType) }}
          </template>
        </el-table-column>
        <el-table-column label="数据集ID" width="100" align="center">
          <template #default="{ row }">
            {{ row.datasetId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种模式" width="100" align="center">
          <template #default="{ row }">
            {{ currencyModeLabel(row.currencyMode) }}
          </template>
        </el-table-column>
        <el-table-column label="精度" width="70" align="center">
          <template #default="{ row }">
            {{ row.precisionScale ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">
            V{{ row.metricVersion ?? 1 }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="metricStatusTagType(row.metricStatus)" size="small">
              {{ metricStatusLabel(row.metricStatus) }}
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
              v-if="hasPermission(PERM.edit)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && allowedMetricTargets(row.metricStatus).length > 0"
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

      <div class="report-metric-page__pagination">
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

    <MetricForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <MetricDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="statusVisible"
      title="指标状态变更"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-metric-page__dialog-alert"
        :title="`当前指标「${statusTarget?.metricName ?? ''}」状态为「${metricStatusLabel(statusTarget?.metricStatus)}」，请选择目标状态。`"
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
.report-metric-page__alert {
  margin-bottom: 12px;
}

.report-metric-page__filter {
  margin-bottom: 12px;
}

.report-metric-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.report-metric-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-metric-page__title {
  font-size: 15px;
  font-weight: 600;
}

.report-metric-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.report-metric-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.report-metric-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
