<script setup name="GadExpenseBudgetPeriod" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getBudgetPeriod, listBudgetPeriods } from '@/api/gad/expense/budget-period'
import {
  BUDGET_PERIOD_STATUS_OPTIONS,
  BUDGET_PERIOD_TYPE_OPTIONS,
  budgetPeriodStatusLabel,
  budgetPeriodStatusTagType,
  budgetPeriodStatusTargets,
  budgetPeriodTypeLabel,
  budgetPeriodTypeTagType,
  canEditBudgetPeriod,
  type BudgetPeriodVO
} from '@/types/gad/expense/budget-period'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import BudgetPeriodForm from './components/BudgetPeriodForm.vue'
import BudgetPeriodStatusDialog from './components/BudgetPeriodStatusDialog.vue'

/**
 * GAD-10 费用预算期间列表页（菜单组件 gad/expense/base/budget-period/index）。
 *
 * - 按公司维度分页查询预算期间，支持关键字/期间类型/状态筛选；
 * - 动作覆盖：查看详情、新增（默认 OPEN）、编辑（仅 OPEN，periodCode 不可变）、关闭（OPEN→CLOSED）；
 * - 公司上下文缺失时仅提示不发请求，公司切换时关闭抽屉/弹窗、作废在途请求并重新加载列表。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:budget-period:list',
  query: 'gad:expense:budget-period:query',
  add: 'gad:expense:budget-period:add',
  edit: 'gad:expense:budget-period:edit',
  status: 'gad:expense:budget-period:status'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<BudgetPeriodVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  periodType: '',
  status: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const companyId = companyKey.value
  if (companyId === '') {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listBudgetPeriods({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId,
      keyword: query.keyword.trim() || undefined,
      periodType: query.periodType || undefined,
      status: query.status || undefined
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
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查询预算期间')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.periodType = ''
  query.status = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formPeriodId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增预算期间权限')
    return
  }
  formMode.value = 'create'
  formPeriodId.value = undefined
  formVisible.value = true
}

function openEdit(row: BudgetPeriodVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑预算期间权限')
    return
  }
  if (!canEditBudgetPeriod(row.periodStatus)) {
    ElMessage.warning('预算期间已关闭，不允许修改')
    return
  }
  formMode.value = 'edit'
  formPeriodId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 状态（关闭）

const statusVisible = ref(false)
const statusRecord = ref<BudgetPeriodVO | null>(null)

function openStatus(row: BudgetPeriodVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更预算期间状态权限')
    return
  }
  if (budgetPeriodStatusTargets(row.periodStatus).length === 0) {
    ElMessage.warning('当前状态不允许变更')
    return
  }
  statusRecord.value = row
  statusVisible.value = true
}

function handleStatusDone(): void {
  statusVisible.value = false
  statusRecord.value = null
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<BudgetPeriodVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getBudgetPeriod(detailId.value, companyKey.value)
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

async function openDetail(row: BudgetPeriodVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看预算期间详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查看预算期间详情')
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

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  statusVisible.value = false
  statusRecord.value = null
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="period-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="period-page__alert"
      title="当前未解析到公司上下文，无法查询与管理费用预算期间，请先选择公司。"
    />

    <el-card shadow="never" class="period-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="期间编码/名称"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="期间类型">
          <el-select v-model="query.periodType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in BUDGET_PERIOD_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="期间状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in BUDGET_PERIOD_STATUS_OPTIONS"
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
        <div class="period-page__toolbar">
          <span class="period-page__title">费用预算期间</span>
          <div class="period-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增预算期间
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
        empty-text="暂无预算期间"
      >
        <el-table-column label="期间编码" prop="periodCode" min-width="140" show-overflow-tooltip />
        <el-table-column label="期间名称" prop="periodName" min-width="180" show-overflow-tooltip />
        <el-table-column label="期间类型" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="budgetPeriodTypeTagType(row.periodType)" size="small">
              {{ budgetPeriodTypeLabel(row.periodType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="开始日期" prop="startDate" width="120" />
        <el-table-column label="结束日期" prop="endDate" width="120" />
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="budgetPeriodStatusTagType(row.periodStatus)" size="small">
              {{ budgetPeriodStatusLabel(row.periodStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建人" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.createdBy || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt ?? row.createdAt) }}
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
              查看
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit) && canEditBudgetPeriod(row.periodStatus)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.status) && budgetPeriodStatusTargets(row.periodStatus).length > 0
              "
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              关闭
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="period-page__pagination">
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

    <BudgetPeriodForm
      v-model="formVisible"
      :mode="formMode"
      :period-id="formPeriodId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <BudgetPeriodStatusDialog
      v-model="statusVisible"
      :record="statusRecord"
      :company-id="companyKey"
      @done="handleStatusDone"
    />

    <el-drawer
      v-model="detailVisible"
      title="预算期间详情"
      size="600px"
      append-to-body
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="period-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="期间编码">
            {{ detail.periodCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="期间名称">
            {{ detail.periodName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="期间类型">
            <el-tag :type="budgetPeriodTypeTagType(detail.periodType)" size="small">
              {{ budgetPeriodTypeLabel(detail.periodType) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="期间状态">
            <el-tag :type="budgetPeriodStatusTagType(detail.periodStatus)" size="small">
              {{ budgetPeriodStatusLabel(detail.periodStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="开始日期">
            {{ detail.startDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="结束日期">
            {{ detail.endDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ detail.companyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建人">
            {{ detail.createdBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.period-page__alert {
  margin-bottom: 12px;
}

.period-page__filter {
  margin-bottom: 12px;
}

.period-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.period-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.period-page__title {
  font-size: 15px;
  font-weight: 600;
}

.period-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.period-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.period-page__detail {
  min-height: 120px;
}
</style>
