<script setup name="GadReportGovernanceDataQualityCheck" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  getReportDataQualityCheck,
  listReportDataQualityChecks
} from '@/api/gad/report/governance-data-quality-check'
import {
  CHECK_RESULT_OPTIONS,
  CHECK_TYPE_OPTIONS,
  checkResultLabel,
  checkResultTagType,
  checkTypeLabel,
  type ReportDataQualityCheckResult,
  type ReportDataQualityCheckType,
  type ReportDataQualityCheckVO
} from '@/types/gad/report/governance-data-quality-check'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import DataQualityCheckForm from './components/DataQualityCheckForm.vue'
import DataQualityCheckDetail from './components/DataQualityCheckDetail.vue'

/**
 * GAD-11 数据质量检查列表页（菜单组件 gad/report/governance/data-quality-check/index）。
 *
 * - 列表按公司上下文查询，可按来源域/数据集/检查类型/结果/检查时间范围/关键字筛选；
 * - 检查记录只登记（checkNo 服务端发号），支持详情查看与登记，无修改/删除。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:data-quality-check:list',
  query: 'gad:report:data-quality-check:query',
  record: 'gad:report:data-quality-check:record'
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
const rows = ref<ReportDataQualityCheckVO[]>([])
const total = ref(0)
const checkedRange = ref<string[] | null>([])

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  sourceDomain: string
  datasetId: string
  checkType: ReportDataQualityCheckType | ''
  checkResult: ReportDataQualityCheckResult | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  sourceDomain: '',
  datasetId: '',
  checkType: '',
  checkResult: ''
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
  const range = checkedRange.value ?? []
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportDataQualityChecks({
      companyId: companyKey.value,
      sourceDomain: query.sourceDomain.trim() || undefined,
      datasetId: datasetId || undefined,
      checkType: query.checkType || undefined,
      checkResult: query.checkResult || undefined,
      checkedFrom: range[0] ?? undefined,
      checkedTo: range[1] ?? undefined,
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
  query.sourceDomain = ''
  query.datasetId = ''
  query.checkType = ''
  query.checkResult = ''
  checkedRange.value = []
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

// ---------------------------------------------------------------- 登记

const recordVisible = ref(false)

function openRecord(): void {
  if (!hasPermission(PERM.record)) {
    ElMessage.warning('当前用户没有登记数据质量检查权限')
    return
  }
  recordVisible.value = true
}

function handleRecorded(): void {
  void getList()
  if (detailVisible.value) {
    void loadDetail()
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ReportDataQualityCheckVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getReportDataQualityCheck(detailId.value, companyKey.value)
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

async function openDetail(row: ReportDataQualityCheckVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看数据质量检查详情的权限')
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

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  recordVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="report-dqc-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="report-dqc-page__alert"
      title="当前未解析到公司上下文，无法查询数据质量检查，请先选择公司。"
    />

    <el-card shadow="never" class="report-dqc-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="检查编号/描述"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源业务域">
          <el-input
            v-model="query.sourceDomain"
            clearable
            maxlength="32"
            placeholder="来源业务域"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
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
        <el-form-item label="检查类型">
          <el-select v-model="query.checkType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in CHECK_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检查结果">
          <el-select v-model="query.checkResult" clearable placeholder="全部" style="width: 100px">
            <el-option
              v-for="item in CHECK_RESULT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检查时间">
          <el-date-picker
            v-model="checkedRange"
            type="datetimerange"
            value-format="YYYY-MM-DD HH:mm:ss"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            unlink-panels
            style="width: 360px"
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
        <div class="report-dqc-page__toolbar">
          <span class="report-dqc-page__title">数据质量检查</span>
          <div class="report-dqc-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.record)" type="primary" @click="openRecord">
              登记检查记录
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
        empty-text="暂无数据质量检查记录"
      >
        <el-table-column label="检查编号" prop="checkNo" width="170" show-overflow-tooltip />
        <el-table-column label="来源业务域" prop="sourceDomain" width="110" show-overflow-tooltip />
        <el-table-column label="数据集ID" width="100" align="center">
          <template #default="{ row }">
            {{ row.datasetId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="检查类型" width="100" align="center">
          <template #default="{ row }">
            {{ checkTypeLabel(row.checkType) }}
          </template>
        </el-table-column>
        <el-table-column label="检查描述" prop="checkDescription" min-width="200" show-overflow-tooltip />
        <el-table-column label="预期值" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.expectedValue || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="实际值" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.actualValue || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="影响数量" width="90" align="center">
          <template #default="{ row }">
            {{ row.affectedCount ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="检查结果" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="checkResultTagType(row.checkResult)" size="small">
              {{ checkResultLabel(row.checkResult) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="检查时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.checkedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="90" fixed="right">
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
          </template>
        </el-table-column>
      </el-table>

      <div class="report-dqc-page__pagination">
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

    <DataQualityCheckForm
      v-model="recordVisible"
      :company-id="companyKey"
      @saved="handleRecorded"
    />

    <DataQualityCheckDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />
  </div>
</template>

<style scoped>
.report-dqc-page__alert {
  margin-bottom: 12px;
}

.report-dqc-page__filter {
  margin-bottom: 12px;
}

.report-dqc-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.report-dqc-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-dqc-page__title {
  font-size: 15px;
  font-weight: 600;
}

.report-dqc-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.report-dqc-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
