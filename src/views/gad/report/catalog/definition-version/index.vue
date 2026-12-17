<script setup name="GadReportCatalogDefinitionVersion" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  getReportDefinitionVersion,
  listReportDefinitionVersions
} from '@/api/gad/report/catalog-definition-version'
import {
  versionNoLabel,
  type ReportDefinitionVersionVO
} from '@/types/gad/report/catalog-definition-version'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import DefinitionVersionDetail from './components/DefinitionVersionDetail.vue'

/**
 * GAD-11 报表定义版本历史列表页（菜单组件 gad/report/catalog/definition-version/index）。
 *
 * - append-only 只读快照，仅提供列表与详情查询；
 * - 列表必须指定报表定义ID与公司上下文；可按版本号筛选；
 * - 无新增/修改/状态流转入口。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:definition-version:list',
  query: 'gad:report:definition-version:query'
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
const rows = ref<ReportDefinitionVersionVO[]>([])
const total = ref(0)
const reportIdMissing = ref(true)

const query = reactive<{
  pageNum: number
  pageSize: number
  reportId: string
  versionNo: string
}>({
  pageNum: 1,
  pageSize: 10,
  reportId: '',
  versionNo: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    reportIdMissing.value = true
    return
  }
  const reportId = query.reportId.trim()
  if (reportId === '') {
    rows.value = []
    total.value = 0
    reportIdMissing.value = true
    return
  }
  if (!/^[1-9]\d*$/.test(reportId)) {
    ElMessage.warning('报表定义ID必须为正整数')
    return
  }
  const versionNo = query.versionNo.trim()
  if (versionNo !== '' && !/^[1-9]\d*$/.test(versionNo)) {
    ElMessage.warning('版本号必须为正整数')
    return
  }
  reportIdMissing.value = false
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportDefinitionVersions({
      companyId: companyKey.value,
      reportId,
      versionNo: versionNo || undefined,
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
  if (companyKey.value !== '' && query.reportId.trim() === '') {
    ElMessage.warning('请输入报表定义ID后再查询版本历史')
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
  reportIdMissing.value = true
  query.reportId = ''
  query.versionNo = ''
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ReportDefinitionVersionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getReportDefinitionVersion(detailId.value, companyKey.value)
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

async function openDetail(row: ReportDefinitionVersionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看报表版本快照详情的权限')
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
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  const reportId = query.reportId.trim()
  if (value !== '' && /^[1-9]\d*$/.test(reportId)) {
    void getList()
  } else {
    reportIdMissing.value = true
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="report-definition-version-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="report-definition-version-page__alert"
      title="当前未解析到公司上下文，无法查询报表版本历史，请先选择公司。"
    />

    <el-card shadow="never" class="report-definition-version-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="报表定义ID" required>
          <el-input
            v-model="query.reportId"
            clearable
            maxlength="19"
            placeholder="数字报表定义ID"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="版本号">
          <el-input
            v-model="query.versionNo"
            clearable
            maxlength="10"
            placeholder="选填，正整数"
            style="width: 130px"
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
        <div class="report-definition-version-page__toolbar">
          <span class="report-definition-version-page__title">报表版本历史（只读快照）</span>
        </div>
      </template>

      <el-alert
        v-if="hasPermission(PERM.list)"
        type="info"
        :closable="false"
        show-icon
        class="report-definition-version-page__hint"
        title="版本快照在报表发布与版本升级时由系统追加写入，不支持修改或删除；请先输入报表定义ID后查询。"
      />

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        :empty-text="reportIdMissing ? '请输入报表定义ID后查询版本历史' : '暂无版本历史快照'"
      >
        <el-table-column label="报表定义ID" prop="reportId" width="110" align="center" />
        <el-table-column label="版本号" width="90" align="center">
          <template #default="{ row }">
            <el-tag type="info" size="small">{{ versionNoLabel(row.versionNo) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="数据集ID" width="100" align="center">
          <template #default="{ row }">
            {{ row.datasetId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="变更原因" prop="changeReason" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.changeReason || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="发布人" width="100" align="center">
          <template #default="{ row }">
            {{ row.publishedBy || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="发布时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.publishedAt) }}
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

      <div class="report-definition-version-page__pagination">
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

    <DefinitionVersionDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />
  </div>
</template>

<style scoped>
.report-definition-version-page__alert {
  margin-bottom: 12px;
}

.report-definition-version-page__filter {
  margin-bottom: 12px;
}

.report-definition-version-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.report-definition-version-page__hint {
  margin-bottom: 12px;
}

.report-definition-version-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-definition-version-page__title {
  font-size: 15px;
  font-weight: 600;
}

.report-definition-version-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
