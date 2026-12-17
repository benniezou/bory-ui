<script setup name="GadExpenseAdjustment" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getExpenseAdjustment, listExpenseAdjustments } from '@/api/gad/expense/adjustment'
import {
  ADJUSTMENT_STATUS_OPTIONS,
  ADJUSTMENT_TYPE_OPTIONS,
  adjustmentStatusLabel,
  adjustmentStatusTagType,
  adjustmentTypeLabel,
  adjustmentTypeTagType,
  canCancelAdjustment,
  canConfirmAdjustment,
  canEditAdjustment,
  canPostAdjustment,
  type ExpenseAdjustmentVO
} from '@/types/gad/expense/adjustment'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import AdjustmentForm from './components/AdjustmentForm.vue'
import AdjustmentActionDialog from './components/AdjustmentActionDialog.vue'

/**
 * GAD-10 费用调整列表页（菜单组件 gad/expense/bill/adjustment/index）。
 *
 * - 按公司维度分页查询费用调整单，支持关键字/原费用单ID/调整类型/调整状态筛选；
 * - 动作覆盖：查看详情、新增（DRAFT，系统发号）、编辑（仅 DRAFT，原费用单不可变）、
 *   确认（DRAFT→CONFIRMED，确认人不得为创建人）、过账（CONFIRMED→POSTED）、取消（DRAFT/CONFIRMED→CANCELLED）；
 * - 公司上下文缺失时仅提示不发请求，公司切换时关闭抽屉/弹窗、作废在途请求并重新加载列表。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:adjustment:list',
  query: 'gad:expense:adjustment:query',
  add: 'gad:expense:adjustment:add',
  edit: 'gad:expense:adjustment:edit',
  confirm: 'gad:expense:adjustment:confirm',
  post: 'gad:expense:adjustment:post',
  cancel: 'gad:expense:adjustment:cancel'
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
const rows = ref<ExpenseAdjustmentVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  originalExpenseId: '',
  adjustmentType: '',
  adjustmentStatus: ''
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
    const result = await listExpenseAdjustments({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId,
      keyword: query.keyword.trim() || undefined,
      originalExpenseId: query.originalExpenseId.trim() || undefined,
      adjustmentType: query.adjustmentType || undefined,
      adjustmentStatus: query.adjustmentStatus || undefined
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
    ElMessage.warning('当前缺少公司上下文，无法查询费用调整单')
    return
  }
  const originalId = query.originalExpenseId.trim()
  if (originalId !== '' && !/^\d+$/.test(originalId)) {
    ElMessage.warning('原费用单ID必须为数字')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.originalExpenseId = ''
  query.adjustmentType = ''
  query.adjustmentStatus = ''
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
const formAdjustmentId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增费用调整单权限')
    return
  }
  formMode.value = 'create'
  formAdjustmentId.value = undefined
  formVisible.value = true
}

function openEdit(row: ExpenseAdjustmentVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑费用调整单权限')
    return
  }
  if (!canEditAdjustment(row.adjustmentStatus)) {
    ElMessage.warning('仅草稿状态的费用调整单允许修改')
    return
  }
  formMode.value = 'edit'
  formAdjustmentId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 动作（确认 / 过账 / 取消）

type AdjustmentAction = 'confirm' | 'post' | 'cancel'

const actionVisible = ref(false)
const actionType = ref<AdjustmentAction>('confirm')
const actionRecord = ref<ExpenseAdjustmentVO | null>(null)

function openAction(action: AdjustmentAction, row: ExpenseAdjustmentVO): void {
  const permissionMap: Record<AdjustmentAction, string> = {
    confirm: PERM.confirm,
    post: PERM.post,
    cancel: PERM.cancel
  }
  if (!hasPermission(permissionMap[action])) {
    ElMessage.warning('当前用户没有该操作权限')
    return
  }
  if (action === 'confirm' && !canConfirmAdjustment(row.adjustmentStatus)) {
    ElMessage.warning('仅草稿状态的费用调整单允许确认')
    return
  }
  if (action === 'post' && !canPostAdjustment(row.adjustmentStatus)) {
    ElMessage.warning('仅已确认状态的费用调整单允许过账')
    return
  }
  if (action === 'cancel' && !canCancelAdjustment(row.adjustmentStatus)) {
    ElMessage.warning('当前状态不允许取消费用调整单')
    return
  }
  actionType.value = action
  actionRecord.value = row
  actionVisible.value = true
}

function handleActionDone(): void {
  actionVisible.value = false
  actionRecord.value = null
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ExpenseAdjustmentVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseAdjustment(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseAdjustmentVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看费用调整单详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查看费用调整单详情')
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
  actionVisible.value = false
  actionRecord.value = null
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
  <div class="adjustment-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="adjustment-page__alert"
      title="当前未解析到公司上下文，无法查询与管理费用调整单，请先选择公司。"
    />

    <el-card shadow="never" class="adjustment-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="调整单号/调整原因"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="原费用单ID">
          <el-input
            v-model="query.originalExpenseId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="调整类型">
          <el-select v-model="query.adjustmentType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in ADJUSTMENT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="调整状态">
          <el-select
            v-model="query.adjustmentStatus"
            clearable
            placeholder="全部"
            style="width: 130px"
          >
            <el-option
              v-for="item in ADJUSTMENT_STATUS_OPTIONS"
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
        <div class="adjustment-page__toolbar">
          <span class="adjustment-page__title">费用调整</span>
          <div class="adjustment-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增调整单
            </el-button>
          </div>
        </div>
      </template>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="adjustment-page__notice"
        title="仅已确认/已过账/已关闭的原费用单允许登记调整或冲销；调整单号由系统发号（GAD-EADJ），原费用单不可变更，调整币种需与原费用单一致；确认人不得为创建人本人。"
      />

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无费用调整单"
      >
        <el-table-column label="调整单号" prop="adjustmentNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="原费用单ID" width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.originalExpenseId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="调整类型" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="adjustmentTypeTagType(row.adjustmentType)" size="small">
              {{ adjustmentTypeLabel(row.adjustmentType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="调整金额" width="150" align="right">
          <template #default="{ row }">
            {{ row.adjustmentAmount ?? '—' }} {{ row.currencyCode || '' }}
          </template>
        </el-table-column>
        <el-table-column label="调整日期" prop="adjustmentDate" width="115" />
        <el-table-column label="调整原因" prop="adjustmentReason" min-width="180" show-overflow-tooltip />
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="adjustmentStatusTagType(row.adjustmentStatus)" size="small">
              {{ adjustmentStatusLabel(row.adjustmentStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="复核人" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.reviewedBy || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="复核时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.reviewedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="240" fixed="right">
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
              v-if="hasPermission(PERM.edit) && canEditAdjustment(row.adjustmentStatus)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && canConfirmAdjustment(row.adjustmentStatus)"
              link
              type="success"
              size="small"
              @click="openAction('confirm', row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.post) && canPostAdjustment(row.adjustmentStatus)"
              link
              type="primary"
              size="small"
              @click="openAction('post', row)"
            >
              过账
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && canCancelAdjustment(row.adjustmentStatus)"
              link
              type="danger"
              size="small"
              @click="openAction('cancel', row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="adjustment-page__pagination">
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

    <AdjustmentForm
      v-model="formVisible"
      :mode="formMode"
      :adjustment-id="formAdjustmentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <AdjustmentActionDialog
      v-model="actionVisible"
      :action="actionType"
      :record="actionRecord"
      :company-id="companyKey"
      @done="handleActionDone"
    />

    <el-drawer
      v-model="detailVisible"
      title="费用调整单详情"
      size="620px"
      append-to-body
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="adjustment-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="调整单号">
            {{ detail.adjustmentNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="调整状态">
            <el-tag :type="adjustmentStatusTagType(detail.adjustmentStatus)" size="small">
              {{ adjustmentStatusLabel(detail.adjustmentStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="原费用单ID">
            {{ detail.originalExpenseId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="调整类型">
            <el-tag :type="adjustmentTypeTagType(detail.adjustmentType)" size="small">
              {{ adjustmentTypeLabel(detail.adjustmentType) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="调整金额">
            {{ detail.adjustmentAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="调整币种">
            {{ detail.currencyCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="调整日期">
            {{ detail.adjustmentDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="复核人">
            {{ detail.reviewedBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="复核时间">
            {{ formatDateTime(detail.reviewedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="创建人">
            {{ detail.createdBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ detail.companyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="调整原因" :span="2">
            {{ detail.adjustmentReason || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.adjustment-page__alert {
  margin-bottom: 12px;
}

.adjustment-page__filter {
  margin-bottom: 12px;
}

.adjustment-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.adjustment-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.adjustment-page__title {
  font-size: 15px;
  font-weight: 600;
}

.adjustment-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.adjustment-page__notice {
  margin-bottom: 12px;
}

.adjustment-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.adjustment-page__detail {
  min-height: 120px;
}
</style>
