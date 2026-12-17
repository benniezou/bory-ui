<script setup name="GadReportCatalogDatasetField" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeReportDatasetFieldStatus,
  getReportDatasetField,
  listReportDatasetFields
} from '@/api/gad/report/catalog-dataset-field'
import {
  DATASET_FIELD_STATUS_OPTIONS,
  FIELD_ROLE_OPTIONS,
  FIELD_TYPE_OPTIONS,
  SENSITIVE_OPTIONS,
  aggregationTypeLabel,
  allowedFieldTargets,
  fieldFlagLabel,
  fieldRoleLabel,
  fieldStatusLabel,
  fieldStatusTagType,
  fieldTypeLabel,
  type ReportBinaryFlag,
  type ReportDatasetFieldStatus,
  type ReportDatasetFieldVO,
  type ReportFieldRole,
  type ReportFieldType
} from '@/types/gad/report/catalog-dataset-field'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import FieldForm from './components/FieldForm.vue'
import FieldDetail from './components/FieldDetail.vue'

/**
 * GAD-11 数据集字段白名单列表页（菜单组件 gad/report/catalog/dataset-field/index）。
 *
 * - 字段列表必须指定数据集ID（后端强校验），并携带当前公司上下文；
 * - 字段仅在所属数据集 DRAFT 时可新增/修改/启停，字段编码不可修改；
 * - 状态流转：ACTIVE ⇄ INACTIVE，按钮按权限 + 状态显隐。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:dataset-field:list',
  query: 'gad:report:dataset-field:query',
  add: 'gad:report:dataset-field:add',
  edit: 'gad:report:dataset-field:edit',
  status: 'gad:report:dataset-field:status'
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
const rows = ref<ReportDatasetFieldVO[]>([])
const total = ref(0)
const datasetIdMissing = ref(true)

const query = reactive<{
  pageNum: number
  pageSize: number
  datasetId: string
  keyword: string
  fieldType: ReportFieldType | ''
  fieldRole: ReportFieldRole | ''
  fieldStatus: ReportDatasetFieldStatus | ''
  isSensitive: ReportBinaryFlag | ''
}>({
  pageNum: 1,
  pageSize: 10,
  datasetId: '',
  keyword: '',
  fieldType: '',
  fieldRole: '',
  fieldStatus: '',
  isSensitive: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    datasetIdMissing.value = true
    return
  }
  const datasetId = query.datasetId.trim()
  if (datasetId === '') {
    rows.value = []
    total.value = 0
    datasetIdMissing.value = true
    return
  }
  if (!/^[1-9]\d*$/.test(datasetId)) {
    ElMessage.warning('数据集ID必须为正整数')
    return
  }
  datasetIdMissing.value = false
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportDatasetFields({
      companyId: companyKey.value,
      datasetId,
      fieldType: query.fieldType || undefined,
      fieldRole: query.fieldRole || undefined,
      fieldStatus: query.fieldStatus || undefined,
      isSensitive: query.isSensitive === '' ? undefined : query.isSensitive,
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
  if (companyKey.value !== '' && query.datasetId.trim() === '') {
    ElMessage.warning('请输入数据集ID后再查询字段白名单')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  datasetIdMissing.value = true
  query.keyword = ''
  query.datasetId = ''
  query.fieldType = ''
  query.fieldRole = ''
  query.fieldStatus = ''
  query.isSensitive = ''
  query.pageNum = 1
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
    ElMessage.warning('当前用户没有新增数据集字段权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: ReportDatasetFieldVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑数据集字段权限')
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
const detail = ref<ReportDatasetFieldVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getReportDatasetField(detailId.value, companyKey.value)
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

async function openDetail(row: ReportDatasetFieldVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看数据集字段详情的权限')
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
const statusTarget = ref<ReportDatasetFieldVO | null>(null)
const statusForm = reactive<{ targetStatus: ReportDatasetFieldStatus | ''; reason: string }>({
  targetStatus: '',
  reason: ''
})

const statusTargetOptions = computed<Array<{ value: ReportDatasetFieldStatus; label: string }>>(() =>
  allowedFieldTargets(statusTarget.value?.fieldStatus).map((value) => ({
    value,
    label: fieldStatusLabel(value)
  }))
)

function openStatus(row: ReportDatasetFieldVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有数据集字段状态变更权限')
    return
  }
  const allowed = allowedFieldTargets(row.fieldStatus)
  if (allowed.length === 0) {
    ElMessage.warning('当前数据集字段状态不可变更')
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
    await changeReportDatasetFieldStatus(target.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('数据集字段状态已变更')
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
  const datasetId = query.datasetId.trim()
  if (value !== '' && /^[1-9]\d*$/.test(datasetId)) {
    void getList()
  } else {
    datasetIdMissing.value = true
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="report-dataset-field-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="report-dataset-field-page__alert"
      title="当前未解析到公司上下文，无法查询数据集字段，请先选择公司。"
    />

    <el-card shadow="never" class="report-dataset-field-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="数据集ID" required>
          <el-input
            v-model="query.datasetId"
            clearable
            maxlength="19"
            placeholder="数字数据集ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="字段编码/名称"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="字段类型">
          <el-select v-model="query.fieldType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in FIELD_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="字段角色">
          <el-select v-model="query.fieldRole" clearable placeholder="全部" style="width: 100px">
            <el-option
              v-for="item in FIELD_ROLE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.fieldStatus" clearable placeholder="全部" style="width: 100px">
            <el-option
              v-for="item in DATASET_FIELD_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="敏感字段">
          <el-select v-model="query.isSensitive" clearable placeholder="全部" style="width: 90px">
            <el-option
              v-for="item in SENSITIVE_OPTIONS"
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
        <div class="report-dataset-field-page__toolbar">
          <span class="report-dataset-field-page__title">数据集字段</span>
          <div class="report-dataset-field-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增字段
            </el-button>
          </div>
        </div>
      </template>

      <el-alert
        v-if="hasPermission(PERM.list)"
        type="info"
        :closable="false"
        show-icon
        class="report-dataset-field-page__hint"
        title="字段列表按数据集隔离：请先输入数据集ID后查询。仅所属数据集处于草稿(DRAFT)时可新增、修改与启停字段。"
      />

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        :empty-text="datasetIdMissing ? '请输入数据集ID后查询字段白名单' : '暂无数据集字段'"
      >
        <el-table-column label="字段编码" prop="fieldCode" min-width="130" show-overflow-tooltip />
        <el-table-column label="字段名称" prop="fieldName" min-width="140" show-overflow-tooltip />
        <el-table-column label="数据集ID" prop="datasetId" width="100" align="center" />
        <el-table-column label="字段类型" width="95" align="center">
          <template #default="{ row }">
            {{ fieldTypeLabel(row.fieldType) }}
          </template>
        </el-table-column>
        <el-table-column label="字段角色" width="80" align="center">
          <template #default="{ row }">
            {{ fieldRoleLabel(row.fieldRole) }}
          </template>
        </el-table-column>
        <el-table-column label="聚合类型" width="90" align="center">
          <template #default="{ row }">
            {{ aggregationTypeLabel(row.aggregationType) }}
          </template>
        </el-table-column>
        <el-table-column label="筛选/排序/导出" width="120" align="center">
          <template #default="{ row }">
            {{ fieldFlagLabel(row.isFilterable) }}/{{ fieldFlagLabel(row.isSortable) }}/{{ fieldFlagLabel(row.isExportable) }}
          </template>
        </el-table-column>
        <el-table-column label="敏感字段" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.isSensitive === 1 ? 'danger' : 'info'" size="small">
              {{ fieldFlagLabel(row.isSensitive) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="脱敏规则" prop="maskRule" width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.maskRule || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="排序" width="70" align="center">
          <template #default="{ row }">
            {{ row.sortOrder ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="fieldStatusTagType(row.fieldStatus)" size="small">
              {{ fieldStatusLabel(row.fieldStatus) }}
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
              v-if="hasPermission(PERM.status) && allowedFieldTargets(row.fieldStatus).length > 0"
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

      <div class="report-dataset-field-page__pagination">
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

    <FieldForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      :default-dataset-id="query.datasetId.trim()"
      @saved="handleSaved"
    />

    <FieldDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="statusVisible"
      title="数据集字段状态变更"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-dataset-field-page__dialog-alert"
        :title="`当前字段「${statusTarget?.fieldName ?? ''}」状态为「${fieldStatusLabel(statusTarget?.fieldStatus)}」，请选择目标状态。`"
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
.report-dataset-field-page__alert {
  margin-bottom: 12px;
}

.report-dataset-field-page__filter {
  margin-bottom: 12px;
}

.report-dataset-field-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.report-dataset-field-page__hint {
  margin-bottom: 12px;
}

.report-dataset-field-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-dataset-field-page__title {
  font-size: 15px;
  font-weight: 600;
}

.report-dataset-field-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.report-dataset-field-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.report-dataset-field-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
