<script setup name="GadExpenseAllocation" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getAllocation, listAllocations } from '@/api/gad/expense/allocation'
import {
  ALLOCATION_STATUS_OPTIONS,
  allocationStatusLabel,
  allocationStatusTagType,
  canCancelAllocation,
  canConfirmAllocation,
  canEditAllocation,
  canRecalcAllocation,
  type AllocationVO
} from '@/types/gad/expense/allocation'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import AllocationForm from './components/AllocationForm.vue'
import AllocationActionDialog from './components/AllocationActionDialog.vue'
import AllocationValidateDialog from './components/AllocationValidateDialog.vue'

/**
 * GAD-10 费用分摊单列表页（菜单组件 gad/expense/allocation/allocation/index）。
 *
 * - 按公司维度分页查询分摊单，支持关键字/状态/来源费用单ID/分摊规则ID/分摊日期区间筛选；
 * - 动作覆盖：查看详情、新增、编辑（仅 DRAFT）、校验（只读）、重算（仅 DRAFT）、确认（仅 DRAFT）、取消（DRAFT/CONFIRMED）；
 * - 公司上下文缺失时仅提示不发请求，公司切换时关闭抽屉/弹窗、作废在途请求并重新加载列表。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:allocation:list',
  query: 'gad:expense:allocation:query',
  add: 'gad:expense:allocation:add',
  edit: 'gad:expense:allocation:edit',
  confirm: 'gad:expense:allocation:confirm',
  cancel: 'gad:expense:allocation:cancel',
  validate: 'gad:expense:allocation:validate',
  recalc: 'gad:expense:allocation:recalc'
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
const rows = ref<AllocationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  allocationStatus: '',
  sourceExpenseId: '',
  ruleId: '',
  allocationDateFrom: '',
  allocationDateTo: ''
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
    const result = await listAllocations({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId,
      keyword: query.keyword.trim() || undefined,
      allocationStatus: query.allocationStatus || undefined,
      sourceExpenseId: query.sourceExpenseId.trim() || undefined,
      ruleId: query.ruleId.trim() || undefined,
      allocationDateFrom: query.allocationDateFrom || undefined,
      allocationDateTo: query.allocationDateTo || undefined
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
    ElMessage.warning('当前缺少公司上下文，无法查询分摊单')
    return
  }
  if (
    query.allocationDateFrom !== '' &&
    query.allocationDateTo !== '' &&
    query.allocationDateFrom > query.allocationDateTo
  ) {
    ElMessage.warning('分摊日期起始不能晚于结束日期')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.allocationStatus = ''
  query.sourceExpenseId = ''
  query.ruleId = ''
  query.allocationDateFrom = ''
  query.allocationDateTo = ''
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
const formAllocationId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增分摊单权限')
    return
  }
  formMode.value = 'create'
  formAllocationId.value = undefined
  formVisible.value = true
}

function openEdit(row: AllocationVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑分摊单权限')
    return
  }
  if (!canEditAllocation(row.allocationStatus)) {
    ElMessage.warning('仅草稿状态的分摊单允许编辑')
    return
  }
  formMode.value = 'edit'
  formAllocationId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 校验 / 动作

const validateVisible = ref(false)
const validateRecord = ref<AllocationVO | null>(null)

function openValidate(row: AllocationVO): void {
  if (!hasPermission(PERM.validate)) {
    ElMessage.warning('当前用户没有校验分摊单权限')
    return
  }
  validateRecord.value = row
  validateVisible.value = true
}

const actionVisible = ref(false)
const actionType = ref<'recalc' | 'confirm' | 'cancel'>('confirm')
const actionRecord = ref<AllocationVO | null>(null)

function openAction(row: AllocationVO, action: 'recalc' | 'confirm' | 'cancel'): void {
  if (action === 'recalc') {
    if (!hasPermission(PERM.recalc)) {
      ElMessage.warning('当前用户没有重算分摊单权限')
      return
    }
    if (!canRecalcAllocation(row.allocationStatus)) {
      ElMessage.warning('仅草稿状态的分摊单允许重算')
      return
    }
  }
  if (action === 'confirm') {
    if (!hasPermission(PERM.confirm)) {
      ElMessage.warning('当前用户没有确认分摊单权限')
      return
    }
    if (!canConfirmAllocation(row.allocationStatus)) {
      ElMessage.warning('仅草稿状态的分摊单允许确认')
      return
    }
  }
  if (action === 'cancel') {
    if (!hasPermission(PERM.cancel)) {
      ElMessage.warning('当前用户没有取消分摊单权限')
      return
    }
    if (!canCancelAllocation(row.allocationStatus)) {
      ElMessage.warning('仅草稿或已确认状态的分摊单允许取消')
      return
    }
  }
  actionType.value = action
  actionRecord.value = row
  actionVisible.value = true
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<AllocationVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getAllocation(detailId.value, companyKey.value)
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

async function openDetail(row: AllocationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看分摊单详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查看分摊单详情')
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
  validateVisible.value = false
  actionVisible.value = false
  validateRecord.value = null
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
  <div class="allocation-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="allocation-page__alert"
      title="当前未解析到公司上下文，无法查询与管理费用分摊单，请先选择公司。"
    />

    <el-card shadow="never" class="allocation-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="分摊单号/分摊说明"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="分摊状态">
          <el-select v-model="query.allocationStatus" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in ALLOCATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源费用单ID">
          <el-input
            v-model="query.sourceExpenseId"
            clearable
            maxlength="19"
            placeholder="选填，数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="分摊规则ID">
          <el-input
            v-model="query.ruleId"
            clearable
            maxlength="19"
            placeholder="选填，数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="分摊日期">
          <el-date-picker
            v-model="query.allocationDateFrom"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="起始日期"
            style="width: 150px"
          />
        </el-form-item>
        <el-form-item label="至">
          <el-date-picker
            v-model="query.allocationDateTo"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="结束日期"
            style="width: 150px"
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
        <div class="allocation-page__toolbar">
          <span class="allocation-page__title">费用分摊单</span>
          <div class="allocation-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增分摊单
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
        empty-text="暂无费用分摊单"
      >
        <el-table-column label="分摊单号" prop="allocationNo" min-width="170" show-overflow-tooltip />
        <el-table-column label="来源费用单ID" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.sourceExpenseId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="分摊规则" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="row.ruleId">{{ row.ruleId }}（v{{ row.ruleVersion ?? 1 }}）</span>
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column label="分摊日期" prop="allocationDate" width="115" />
        <el-table-column label="币种" prop="currencyCode" width="75" align="center" />
        <el-table-column label="分摊总额" min-width="120" align="right">
          <template #default="{ row }">
            {{ row.totalAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="已分摊" min-width="120" align="right">
          <template #default="{ row }">
            {{ row.allocatedAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="未分摊" min-width="120" align="right">
          <template #default="{ row }">
            {{ row.remainingAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="allocationStatusTagType(row.allocationStatus)" size="small">
              {{ allocationStatusLabel(row.allocationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt ?? row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="330" fixed="right">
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
              v-if="hasPermission(PERM.edit) && canEditAllocation(row.allocationStatus)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.validate)"
              link
              type="info"
              size="small"
              @click="openValidate(row)"
            >
              校验
            </el-button>
            <el-button
              v-if="hasPermission(PERM.recalc) && canRecalcAllocation(row.allocationStatus)"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'recalc')"
            >
              重算
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && canConfirmAllocation(row.allocationStatus)"
              link
              type="success"
              size="small"
              @click="openAction(row, 'confirm')"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && canCancelAllocation(row.allocationStatus)"
              link
              type="danger"
              size="small"
              @click="openAction(row, 'cancel')"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="allocation-page__pagination">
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

    <AllocationForm
      v-model="formVisible"
      :mode="formMode"
      :allocation-id="formAllocationId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <AllocationValidateDialog
      v-model="validateVisible"
      :record="validateRecord"
      :company-id="companyKey"
    />

    <AllocationActionDialog
      v-model="actionVisible"
      :action="actionType"
      :record="actionRecord"
      :company-id="companyKey"
      @done="handleSaved"
    />

    <el-drawer
      v-model="detailVisible"
      title="分摊单详情"
      size="680px"
      append-to-body
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="allocation-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="分摊单号">
            {{ detail.allocationNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分摊状态">
            <el-tag :type="allocationStatusTagType(detail.allocationStatus)" size="small">
              {{ allocationStatusLabel(detail.allocationStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="来源费用单ID">
            {{ detail.sourceExpenseId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分摊规则">
            <span v-if="detail.ruleId">{{ detail.ruleId }}（v{{ detail.ruleVersion ?? 1 }}）</span>
            <span v-else>—</span>
          </el-descriptions-item>
          <el-descriptions-item label="分摊日期">
            {{ detail.allocationDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="币种">
            {{ detail.currencyCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分摊总额">
            {{ detail.totalAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="已分摊金额">
            {{ detail.allocatedAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="未分摊金额">
            {{ detail.remainingAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="确认人">
            {{ detail.confirmedBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="确认时间">
            {{ formatDateTime(detail.confirmedAt) }}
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
          <el-descriptions-item label="分摊说明" :span="2">
            {{ detail.allocationRemark || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.allocation-page__alert {
  margin-bottom: 12px;
}

.allocation-page__filter {
  margin-bottom: 12px;
}

.allocation-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.allocation-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.allocation-page__title {
  font-size: 15px;
  font-weight: 600;
}

.allocation-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.allocation-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.allocation-page__detail {
  min-height: 120px;
}
</style>
