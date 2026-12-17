<script setup name="GadReportGovernanceAccessAudit" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  getReportAccessAudit,
  listReportAccessAudits
} from '@/api/gad/report/governance-access-audit'
import {
  ACCESS_RESULT_OPTIONS,
  ACCESS_TYPE_OPTIONS,
  accessResultLabel,
  accessResultTagType,
  accessTypeLabel,
  type ReportAccessAuditVO,
  type ReportAccessResult,
  type ReportAccessType
} from '@/types/gad/report/governance-access-audit'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import AccessAuditForm from './components/AccessAuditForm.vue'
import AccessAuditDetail from './components/AccessAuditDetail.vue'

/**
 * GAD-11 报表访问审计列表页（菜单组件 gad/report/governance/access-audit/index）。
 *
 * - 列表按公司上下文查询，可按访问人/报表/运行/类型/结果/时间范围/关键字筛选；
 * - 访问审计只追加，支持详情查看与手工登记（非成功结果必填失败原因），无修改/删除。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:access-audit:list',
  query: 'gad:report:access-audit:query',
  record: 'gad:report:access-audit:record'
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
const rows = ref<ReportAccessAuditVO[]>([])
const total = ref(0)
const accessedRange = ref<string[] | null>([])

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  userId: string
  reportId: string
  reportRunId: string
  accessType: ReportAccessType | ''
  accessResult: ReportAccessResult | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  userId: '',
  reportId: '',
  reportRunId: '',
  accessType: '',
  accessResult: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const userId = query.userId.trim()
  const reportId = query.reportId.trim()
  const reportRunId = query.reportRunId.trim()
  if (userId !== '' && !/^[1-9]\d*$/.test(userId)) {
    ElMessage.warning('用户ID必须为正整数')
    return
  }
  if (reportId !== '' && !/^[1-9]\d*$/.test(reportId)) {
    ElMessage.warning('报表ID必须为正整数')
    return
  }
  if (reportRunId !== '' && !/^[1-9]\d*$/.test(reportRunId)) {
    ElMessage.warning('报表运行ID必须为正整数')
    return
  }
  const range = accessedRange.value ?? []
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportAccessAudits({
      companyId: companyKey.value,
      userId: userId || undefined,
      reportId: reportId || undefined,
      reportRunId: reportRunId || undefined,
      accessType: query.accessType || undefined,
      accessResult: query.accessResult || undefined,
      accessedFrom: range[0] ?? undefined,
      accessedTo: range[1] ?? undefined,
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
  query.userId = ''
  query.reportId = ''
  query.reportRunId = ''
  query.accessType = ''
  query.accessResult = ''
  accessedRange.value = []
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
    ElMessage.warning('当前用户没有登记访问审计权限')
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
const detail = ref<ReportAccessAuditVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getReportAccessAudit(detailId.value, companyKey.value)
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

async function openDetail(row: ReportAccessAuditVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看访问审计详情的权限')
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
  <div class="report-access-audit-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="report-access-audit-page__alert"
      title="当前未解析到公司上下文，无法查询访问审计，请先选择公司。"
    />

    <el-card shadow="never" class="report-access-audit-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="客户端IP/标识"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="用户ID">
          <el-input
            v-model="query.userId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="报表ID">
          <el-input
            v-model="query.reportId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="运行ID">
          <el-input
            v-model="query.reportRunId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="访问类型">
          <el-select v-model="query.accessType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ACCESS_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="访问结果">
          <el-select v-model="query.accessResult" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ACCESS_RESULT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="访问时间">
          <el-date-picker
            v-model="accessedRange"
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
        <div class="report-access-audit-page__toolbar">
          <span class="report-access-audit-page__title">访问审计</span>
          <div class="report-access-audit-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.record)" type="primary" @click="openRecord">
              登记访问审计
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
        empty-text="暂无访问审计记录"
      >
        <el-table-column label="访问时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.accessedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="用户ID" width="100" align="center">
          <template #default="{ row }">
            {{ row.userId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="报表ID" width="100" align="center">
          <template #default="{ row }">
            {{ row.reportId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="运行ID" width="100" align="center">
          <template #default="{ row }">
            {{ row.reportRunId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="访问类型" width="90" align="center">
          <template #default="{ row }">
            {{ accessTypeLabel(row.accessType) }}
          </template>
        </el-table-column>
        <el-table-column label="访问结果" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="accessResultTagType(row.accessResult)" size="small">
              {{ accessResultLabel(row.accessResult) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="客户端IP" width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.clientIp || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="客户端标识" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.userAgent || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="失败原因" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.failureReason || '—' }}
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

      <div class="report-access-audit-page__pagination">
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

    <AccessAuditForm
      v-model="recordVisible"
      :company-id="companyKey"
      @saved="handleRecorded"
    />

    <AccessAuditDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />
  </div>
</template>

<style scoped>
.report-access-audit-page__alert {
  margin-bottom: 12px;
}

.report-access-audit-page__filter {
  margin-bottom: 12px;
}

.report-access-audit-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.report-access-audit-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-access-audit-page__title {
  font-size: 15px;
  font-weight: 600;
}

.report-access-audit-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.report-access-audit-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
