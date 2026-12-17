<script setup name="GadExpenseBill" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getExpenseBill, listExpenseBills } from '@/api/gad/expense/bill'
import {
  EXPENSE_BILL_STATUS_OPTIONS,
  EXPENSE_TYPE_OPTIONS,
  FINANCE_STATUS_OPTIONS,
  canCancelExpenseBill,
  canCloseExpenseBill,
  canEditExpenseBill,
  canPostExpenseBill,
  canReviewExpenseBill,
  canSubmitExpenseBill,
  expenseBillStatusLabel,
  expenseBillStatusTagType,
  expenseTypeLabel,
  expenseTypeTagType,
  financeStatusLabel,
  financeStatusTagType,
  reviewResultLabel,
  reviewResultTagType,
  type ExpenseBillActionType,
  type ExpenseBillVO
} from '@/types/gad/expense/bill'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import ExpenseBillForm from './components/ExpenseBillForm.vue'
import ExpenseBillActionDialog from './components/ExpenseBillActionDialog.vue'
import ExpenseBillSourceCheckDialog from './components/ExpenseBillSourceCheckDialog.vue'

/**
 * GAD-10 行政费用单列表页（菜单组件 gad/expense/bill/bill/index）。
 *
 * - 按公司维度分页查询费用单，支持关键字/费用类型/费用状态/财务状态/费用分类/来源域/来源业务类型/
 *   来源业务ID/来源事件ID/部门ID/费用日期起止筛选；
 * - 动作覆盖：查看详情、新增（DRAFT，系统发号）、来源归集新增（必须来源业务ID）、来源校验、
 *   编辑（仅 DRAFT）、提交（DRAFT→SUBMITTED）、审核通过（SUBMITTED→CONFIRMED）、
 *   驳回（SUBMITTED→REJECTED，必填审核意见）、退回（SUBMITTED→DRAFT，必填审核意见）、
 *   作废（DRAFT/SUBMITTED/REJECTED→CANCELLED）、过账（CONFIRMED→POSTED，可选财务状态/凭证号）、关闭（POSTED→CLOSED）；
 * - 公司上下文缺失时仅提示不发请求，公司切换时关闭抽屉/弹窗、作废在途请求并重新加载列表。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:bill:list',
  query: 'gad:expense:bill:query',
  add: 'gad:expense:bill:add',
  edit: 'gad:expense:bill:edit',
  submit: 'gad:expense:bill:submit',
  approve: 'gad:expense:bill:approve',
  reject: 'gad:expense:bill:reject',
  return: 'gad:expense:bill:return',
  cancel: 'gad:expense:bill:cancel',
  post: 'gad:expense:bill:post',
  close: 'gad:expense:bill:close'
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
const rows = ref<ExpenseBillVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  expenseType: '',
  expenseStatus: '',
  financeStatus: '',
  expenseCategoryId: '',
  sourceDomain: '',
  sourceBusinessType: '',
  sourceBusinessId: '',
  sourceEventId: '',
  departmentId: '',
  expenseDateFrom: '',
  expenseDateTo: ''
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
    const result = await listExpenseBills({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId,
      keyword: query.keyword.trim() || undefined,
      expenseType: query.expenseType || undefined,
      expenseStatus: query.expenseStatus || undefined,
      financeStatus: query.financeStatus || undefined,
      expenseCategoryId: query.expenseCategoryId.trim() || undefined,
      sourceDomain: query.sourceDomain.trim() || undefined,
      sourceBusinessType: query.sourceBusinessType.trim() || undefined,
      sourceBusinessId: query.sourceBusinessId.trim() || undefined,
      sourceEventId: query.sourceEventId.trim() || undefined,
      departmentId: query.departmentId.trim() || undefined,
      expenseDateFrom: query.expenseDateFrom || undefined,
      expenseDateTo: query.expenseDateTo || undefined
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

function validateQuery(): boolean {
  const categoryId = query.expenseCategoryId.trim()
  if (categoryId !== '' && !/^\d+$/.test(categoryId)) {
    ElMessage.warning('费用分类ID必须为数字')
    return false
  }
  const sourceBusinessId = query.sourceBusinessId.trim()
  if (sourceBusinessId !== '' && !/^\d+$/.test(sourceBusinessId)) {
    ElMessage.warning('来源业务ID必须为数字')
    return false
  }
  const departmentId = query.departmentId.trim()
  if (departmentId !== '' && !/^\d+$/.test(departmentId)) {
    ElMessage.warning('部门ID必须为数字')
    return false
  }
  if (
    query.expenseDateFrom !== '' &&
    query.expenseDateTo !== '' &&
    query.expenseDateFrom > query.expenseDateTo
  ) {
    ElMessage.warning('费用日期起止范围不正确，开始日期不能晚于结束日期')
    return false
  }
  return true
}

function handleQuery(): void {
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司信息，无法查询费用单')
    return
  }
  if (!validateQuery()) return
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.expenseType = ''
  query.expenseStatus = ''
  query.financeStatus = ''
  query.expenseCategoryId = ''
  query.sourceDomain = ''
  query.sourceBusinessType = ''
  query.sourceBusinessId = ''
  query.sourceEventId = ''
  query.departmentId = ''
  query.expenseDateFrom = ''
  query.expenseDateTo = ''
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

// ---------------------------------------------------------------- 新增 / 来源归集新增 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formFromSource = ref(false)
const formBillId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增费用单权限')
    return
  }
  formMode.value = 'create'
  formFromSource.value = false
  formBillId.value = undefined
  formVisible.value = true
}

function openCreateFromSource(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有来源归集新增费用单权限')
    return
  }
  formMode.value = 'create'
  formFromSource.value = true
  formBillId.value = undefined
  formVisible.value = true
}

function openEdit(row: ExpenseBillVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑费用单权限')
    return
  }
  if (!canEditExpenseBill(row.expenseStatus)) {
    ElMessage.warning('仅草稿状态的费用单允许修改')
    return
  }
  formMode.value = 'edit'
  formFromSource.value = false
  formBillId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 来源校验

const sourceCheckVisible = ref(false)

function openSourceCheck(): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有来源校验权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司信息，无法进行来源校验')
    return
  }
  sourceCheckVisible.value = true
}

// ---------------------------------------------------------------- 动作（提交 / 审核 / 驳回 / 退回 / 作废 / 过账 / 关闭）

const actionVisible = ref(false)
const actionType = ref<ExpenseBillActionType>('submit')
const actionRecord = ref<ExpenseBillVO | null>(null)

function openAction(action: ExpenseBillActionType, row: ExpenseBillVO): void {
  const permissionMap: Record<ExpenseBillActionType, string> = {
    submit: PERM.submit,
    approve: PERM.approve,
    reject: PERM.reject,
    return: PERM.return,
    cancel: PERM.cancel,
    post: PERM.post,
    close: PERM.close
  }
  if (!hasPermission(permissionMap[action])) {
    ElMessage.warning('当前用户没有该操作权限')
    return
  }
  const status = row.expenseStatus
  if (action === 'submit' && !canSubmitExpenseBill(status)) {
    ElMessage.warning('仅草稿状态的费用单允许提交')
    return
  }
  if (
    (action === 'approve' || action === 'reject' || action === 'return') &&
    !canReviewExpenseBill(status)
  ) {
    ElMessage.warning('仅已提交状态的费用单允许审核通过、驳回或退回')
    return
  }
  if (action === 'cancel' && !canCancelExpenseBill(status)) {
    ElMessage.warning('当前状态不允许作废费用单')
    return
  }
  if (action === 'post' && !canPostExpenseBill(status)) {
    ElMessage.warning('仅已确认状态的费用单允许过账')
    return
  }
  if (action === 'close' && !canCloseExpenseBill(status)) {
    ElMessage.warning('仅已过账状态的费用单允许关闭')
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
const detail = ref<ExpenseBillVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseBill(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseBillVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看费用单详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司信息，无法查看费用单详情')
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
  sourceCheckVisible.value = false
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
  <div class="bill-page app-container">

    <el-card shadow="never" class="bill-page__filter">
      <el-form :inline="true" :model="query" class="bill-page__form" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="费用单号/费用标题"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="费用类型">
          <el-select v-model="query.expenseType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in EXPENSE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="费用状态">
          <el-select v-model="query.expenseStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in EXPENSE_BILL_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="财务状态">
          <el-select v-model="query.financeStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in FINANCE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="费用分类ID">
          <el-input
            v-model="query.expenseCategoryId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源域">
          <el-input
            v-model="query.sourceDomain"
            clearable
            maxlength="32"
            placeholder="如 GAD"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源业务类型">
          <el-input
            v-model="query.sourceBusinessType"
            clearable
            maxlength="48"
            placeholder="如 VEHICLE"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源业务ID">
          <el-input
            v-model="query.sourceBusinessId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源事件ID">
          <el-input
            v-model="query.sourceEventId"
            clearable
            maxlength="128"
            placeholder="事件ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="部门">
          <GadRefInput v-model="query.departmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择部门" style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="费用日期">
          <el-date-picker
            v-model="query.expenseDateFrom"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="开始日期"
            style="width: 140px"
          />
          <span class="bill-page__range-sep">~</span>
          <el-date-picker
            v-model="query.expenseDateTo"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="结束日期"
            style="width: 140px"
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
        <div class="bill-page__toolbar">
          <span class="bill-page__title">费用单</span>
          <div class="bill-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.query)" plain @click="openSourceCheck">
              来源校验
            </el-button>
            <el-button v-if="hasPermission(PERM.add)" plain type="primary" @click="openCreateFromSource">
              来源归集新增
            </el-button>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增费用单
            </el-button>
          </div>
        </div>
      </template>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="bill-page__notice"
        title="费用单号由系统发号（GAD-EXP）；仅草稿(DRAFT)可编辑/维护明细；提交、审核、过账、关闭按状态机流转；审核确认/驳回/退回人不得为创建人本人；已确认/过账/关闭后不可直接改金额，须走费用调整；来源业务键与来源事件ID不可重复登记。"
      />

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无费用单"
      >
        <el-table-column label="费用单号" prop="expenseNo" min-width="155" show-overflow-tooltip />
        <el-table-column label="费用标题" prop="expenseTitle" min-width="170" show-overflow-tooltip />
        <el-table-column label="费用类型" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseTypeTagType(row.expenseType)" size="small">
              {{ expenseTypeLabel(row.expenseType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="费用分类" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.expenseCategorySnapshot || row.expenseCategoryId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="费用日期" prop="expenseDate" width="110" />
        <el-table-column label="币种" width="70" align="center">
          <template #default="{ row }">
            {{ row.currencyCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="含税金额" width="120" align="right">
          <template #default="{ row }">
            {{ row.grossAmount ?? '0' }}
          </template>
        </el-table-column>
        <el-table-column label="费用状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseBillStatusTagType(row.expenseStatus)" size="small">
              {{ expenseBillStatusLabel(row.expenseStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="审核结果" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="reviewResultTagType(row.reviewResult)" size="small">
              {{ reviewResultLabel(row.reviewResult) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="财务状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="financeStatusTagType(row.financeStatus)" size="small">
              {{ financeStatusLabel(row.financeStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="来源" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            <template v-if="row.sourceDomain || row.sourceBusinessType">
              {{ row.sourceDomain || '—' }} / {{ row.sourceBusinessType || '—' }}
            </template>
            <template v-else>—</template>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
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
              v-if="hasPermission(PERM.edit) && canEditExpenseBill(row.expenseStatus)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.submit) && canSubmitExpenseBill(row.expenseStatus)"
              link
              type="primary"
              size="small"
              @click="openAction('submit', row)"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.approve) && canReviewExpenseBill(row.expenseStatus)"
              link
              type="success"
              size="small"
              @click="openAction('approve', row)"
            >
              通过
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reject) && canReviewExpenseBill(row.expenseStatus)"
              link
              type="danger"
              size="small"
              @click="openAction('reject', row)"
            >
              驳回
            </el-button>
            <el-button
              v-if="hasPermission(PERM.return) && canReviewExpenseBill(row.expenseStatus)"
              link
              type="warning"
              size="small"
              @click="openAction('return', row)"
            >
              退回
            </el-button>
            <el-button
              v-if="hasPermission(PERM.post) && canPostExpenseBill(row.expenseStatus)"
              link
              type="primary"
              size="small"
              @click="openAction('post', row)"
            >
              过账
            </el-button>
            <el-button
              v-if="hasPermission(PERM.close) && canCloseExpenseBill(row.expenseStatus)"
              link
              type="primary"
              size="small"
              @click="openAction('close', row)"
            >
              关闭
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && canCancelExpenseBill(row.expenseStatus)"
              link
              type="danger"
              size="small"
              @click="openAction('cancel', row)"
            >
              作废
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="bill-page__pagination">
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

    <ExpenseBillForm
      v-model="formVisible"
      :mode="formMode"
      :from-source="formFromSource"
      :bill-id="formBillId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <ExpenseBillActionDialog
      v-model="actionVisible"
      :action="actionType"
      :record="actionRecord"
      :company-id="companyKey"
      @done="handleActionDone"
    />

    <ExpenseBillSourceCheckDialog v-model="sourceCheckVisible" :company-id="companyKey" />

    <el-drawer
      v-model="detailVisible"
      title="费用单详情"
      size="780px"
      append-to-body
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="bill-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="费用单号">
            {{ detail.expenseNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="费用状态">
            <el-tag :type="expenseBillStatusTagType(detail.expenseStatus)" size="small">
              {{ expenseBillStatusLabel(detail.expenseStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="费用标题" :span="2">
            {{ detail.expenseTitle || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="费用类型">
            <el-tag :type="expenseTypeTagType(detail.expenseType)" size="small">
              {{ expenseTypeLabel(detail.expenseType) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="费用分类">
            {{ detail.expenseCategorySnapshot || '—' }}（ID：{{ detail.expenseCategoryId || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="费用日期">
            {{ detail.expenseDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="记账日期">
            {{ detail.accountingDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源域">
            {{ detail.sourceDomain || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源业务类型">
            {{ detail.sourceBusinessType || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源业务ID">
            {{ detail.sourceBusinessId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源业务单号">
            {{ detail.sourceBusinessNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源明细ID">
            {{ detail.sourceLineId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源事件ID">
            {{ detail.sourceEventId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="部门">
            <template v-if="detail.departmentName">{{ detail.departmentName }}</template>
            <GadRefLabel v-else kind="department" :value="detail.departmentId" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="责任人">
            <template v-if="detail.responsibleName">{{ detail.responsibleName }}</template>
            <GadRefLabel v-else kind="employee" :value="detail.responsibleEmployeeId" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="供应商">
            {{ detail.supplierName || '—' }}（ID：{{ detail.supplierId || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="发票号">
            {{ detail.invoiceNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="发票日期">
            {{ detail.invoiceDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="发票类型">
            {{ detail.invoiceType || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="币种">
            {{ detail.currencyCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="汇率">
            {{ detail.exchangeRate ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="不含税金额">
            {{ detail.netAmount ?? '0' }}
          </el-descriptions-item>
          <el-descriptions-item label="税额">
            {{ detail.taxAmount ?? '0' }}
          </el-descriptions-item>
          <el-descriptions-item label="含税金额">
            {{ detail.grossAmount ?? '0' }}
          </el-descriptions-item>
          <el-descriptions-item label="本位币种">
            {{ detail.baseCurrencyCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="本位币不含税金额">
            {{ detail.baseNetAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="本位币税额">
            {{ detail.baseTaxAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="本位币含税金额">
            {{ detail.baseGrossAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="财务状态">
            <el-tag :type="financeStatusTagType(detail.financeStatus)" size="small">
              {{ financeStatusLabel(detail.financeStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="财务凭证号">
            {{ detail.financeDocumentNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="财务过账时间">
            {{ formatDateTime(detail.financePostedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="审核结果">
            <el-tag :type="reviewResultTagType(detail.reviewResult)" size="small">
              {{ reviewResultLabel(detail.reviewResult) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="审核意见" :span="2">
            {{ detail.reviewComment || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="审核人">
            <GadRefLabel kind="person" :value="detail.reviewedBy" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="审核时间">
            {{ formatDateTime(detail.reviewedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="确认人">
            <GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="确认时间">
            {{ formatDateTime(detail.confirmedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="创建人">
            <GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新人">
            <GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="版本号">
            {{ detail.version ?? 0 }}
          </el-descriptions-item>
          <el-descriptions-item label="站点">
            <GadRefLabel kind="location" :value="detail.siteId" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="费用说明" :span="2">
            {{ detail.expenseDescription || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.bill-page__alert {
  margin-bottom: 12px;
}

.bill-page__filter {
  margin-bottom: 12px;
}

.bill-page__form :deep(.el-form-item) {
  margin-bottom: 8px;
}

.bill-page__range-sep {
  margin: 0 4px;
  color: var(--el-text-color-secondary);
}

.bill-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.bill-page__title {
  font-size: 15px;
  font-weight: 600;
}

.bill-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.bill-page__notice {
  margin-bottom: 12px;
}

.bill-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.bill-page__detail {
  min-height: 120px;
}
</style>
