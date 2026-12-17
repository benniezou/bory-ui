<script setup name="GadExpenseBudget" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeExpenseBudgetStatus,
  createExpenseBudget,
  getExpenseBudget,
  listExpenseBudgets,
  recalcExpenseBudget,
  updateExpenseBudget
} from '@/api/gad/expense/budget/budget'
import {
  BUDGET_CONTROL_MODE_OPTIONS,
  BUDGET_STATUS_OPTIONS,
  budgetNextStatuses,
  budgetStatusLabel,
  budgetStatusTagType,
  controlModeLabel,
  controlModeTagType,
  type BudgetStatus,
  type ExpenseBudgetVO
} from '@/types/gad/expense/budget/budget'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-10 行政费用预算列表页（菜单组件 gad/expense/budget/budget/index）。
 *
 * - 列表/详情按公司隔离；仅草稿可编辑，状态按 DRAFT→ACTIVE/CLOSED、ACTIVE↔FROZEN、ACTIVE/FROZEN→CLOSED 流转；
 * - 重算可用金额 = 预算金额 + 调整金额 - 已消耗金额，关闭状态不可重算；
 * - 表单校验对齐后端：币种 3 位字母、金额大于 0 且最多 6 位小数、原因最多 2000 字符。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:budget:list',
  query: 'gad:expense:budget:query',
  add: 'gad:expense:budget:add',
  edit: 'gad:expense:budget:edit',
  status: 'gad:expense:budget:status',
  recalc: 'gad:expense:budget:recalc'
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

const POSITIVE_DECIMAL_PATTERN = /^\d{1,14}(\.\d{1,6})?$/
const CURRENCY_PATTERN = /^[A-Za-z]{3}$/
const ID_PATTERN = /^[1-9]\d*$/

function validateRequiredText(label: string, maxLength: number) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(new Error(`请输入${label}`))
      return
    }
    if (text.length > maxLength) {
      callback(new Error(`${label}不能超过 ${maxLength} 个字符`))
      return
    }
    callback()
  }
}

function validateOptionalText(label: string, maxLength: number) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text.length > maxLength) {
      callback(new Error(`${label}不能超过 ${maxLength} 个字符`))
      return
    }
    callback()
  }
}

function validateIdField(label: string, required: boolean) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) callback(new Error(`请输入${label}`))
      else callback()
      return
    }
    if (!ID_PATTERN.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

function validateCurrency(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入币种'))
    return
  }
  if (!CURRENCY_PATTERN.test(text)) {
    callback(new Error('币种必须为 3 位字母代码（如 CNY）'))
    return
  }
  callback()
}

function validateBudgetAmount(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入预算金额'))
    return
  }
  if (!POSITIVE_DECIMAL_PATTERN.test(text)) {
    callback(new Error('预算金额必须为数字，最多 14 位整数、6 位小数'))
    return
  }
  if (!/[1-9]/.test(text)) {
    callback(new Error('预算金额必须大于 0'))
    return
  }
  callback()
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpenseBudgetVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  budgetPeriodId: '',
  expenseCategoryId: '',
  departmentId: '',
  budgetStatus: '',
  controlMode: '',
  currencyCode: ''
})

let listRequestSeq = 0

function resetQueryFields(): void {
  query.keyword = ''
  query.budgetPeriodId = ''
  query.expenseCategoryId = ''
  query.departmentId = ''
  query.budgetStatus = ''
  query.controlMode = ''
  query.currencyCode = ''
}

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const optionalIds: Array<{ label: string; value: string }> = [
    { label: '预算期间ID', value: query.budgetPeriodId.trim() },
    { label: '费用分类ID', value: query.expenseCategoryId.trim() },
    { label: '预算部门ID', value: query.departmentId.trim() }
  ]
  for (const item of optionalIds) {
    if (item.value !== '' && !ID_PATTERN.test(item.value)) {
      ElMessage.warning(`${item.label}必须为正整数`)
      return
    }
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenseBudgets({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      budgetPeriodId: query.budgetPeriodId.trim() || undefined,
      expenseCategoryId: query.expenseCategoryId.trim() || undefined,
      departmentId: query.departmentId.trim() || undefined,
      budgetStatus: query.budgetStatus || undefined,
      controlMode: query.controlMode || undefined,
      currencyCode: query.currencyCode.trim() || undefined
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
  resetQueryFields()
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

interface BudgetFormModel {
  budgetNo: string
  budgetName: string
  budgetPeriodId: string
  expenseCategoryId: string
  departmentId: string
  costCenterCode: string
  currencyCode: string
  budgetAmount: string
  controlMode: string
  reason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formRef = ref<FormInstance>()
const formLoading = ref(false)
const submitting = ref(false)
let formRequestSeq = 0

const form = reactive<BudgetFormModel>({
  budgetNo: '',
  budgetName: '',
  budgetPeriodId: '',
  expenseCategoryId: '',
  departmentId: '',
  costCenterCode: '',
  currencyCode: 'CNY',
  budgetAmount: '',
  controlMode: 'WARNING',
  reason: ''
})

const rules: FormRules = {
  budgetName: [{ validator: validateRequiredText('预算名称', 128), trigger: 'blur' }],
  budgetPeriodId: [{ validator: validateIdField('预算期间ID', true), trigger: 'blur' }],
  expenseCategoryId: [{ validator: validateIdField('费用分类ID', false), trigger: 'blur' }],
  departmentId: [{ validator: validateIdField('预算部门ID', false), trigger: 'blur' }],
  costCenterCode: [{ validator: validateOptionalText('成本中心编码', 64), trigger: 'blur' }],
  currencyCode: [
    { required: true, message: '请输入币种', trigger: 'blur' },
    { validator: validateCurrency, trigger: 'blur' }
  ],
  budgetAmount: [{ validator: validateBudgetAmount, trigger: 'blur' }],
  controlMode: [{ required: true, message: '请选择控制模式', trigger: 'change' }],
  reason: [{ validator: validateOptionalText('原因', 2000), trigger: 'blur' }]
}

function resetFormModel(): void {
  Object.assign(form, {
    budgetNo: '',
    budgetName: '',
    budgetPeriodId: '',
    expenseCategoryId: '',
    departmentId: '',
    costCenterCode: '',
    currencyCode: 'CNY',
    budgetAmount: '',
    controlMode: 'WARNING',
    reason: ''
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增行政费用预算权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetFormModel()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function loadFormDetail(id: string): Promise<void> {
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getExpenseBudget(id, companyKey.value)
    if (seq !== formRequestSeq) return
    Object.assign(form, {
      budgetNo: detail.budgetNo ?? '',
      budgetName: detail.budgetName ?? '',
      budgetPeriodId: detail.budgetPeriodId ?? '',
      expenseCategoryId: detail.expenseCategoryId ?? '',
      departmentId: detail.departmentId ?? '',
      costCenterCode: detail.costCenterCode ?? '',
      currencyCode: detail.currencyCode ?? '',
      budgetAmount: detail.budgetAmount ?? '',
      controlMode: detail.controlMode ?? 'WARNING',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

async function openEdit(row: ExpenseBudgetVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑行政费用预算权限')
    return
  }
  if ((row.budgetStatus ?? '').toUpperCase() !== 'DRAFT') {
    ElMessage.warning('仅草稿(DRAFT)状态的预算允许修改')
    return
  }
  formMode.value = 'edit'
  editingId.value = row.id
  resetFormModel()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
  await loadFormDetail(row.id)
}

watch(formVisible, (isVisible: boolean) => {
  if (!isVisible) {
    formRequestSeq += 1
    formLoading.value = false
    submitting.value = false
  }
})

async function submitForm(): Promise<void> {
  if (submitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存行政费用预算')
    return
  }
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  submitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      budgetName: form.budgetName.trim(),
      budgetPeriodId: form.budgetPeriodId.trim(),
      expenseCategoryId: form.expenseCategoryId.trim() || null,
      departmentId: form.departmentId.trim() || null,
      costCenterCode: form.costCenterCode.trim() || null,
      currencyCode: form.currencyCode.trim().toUpperCase(),
      budgetAmount: form.budgetAmount.trim(),
      controlMode: form.controlMode,
      reason: form.reason.trim() || null
    }
    if (formMode.value === 'edit') {
      if (editingId.value === '') throw new Error('缺少行政费用预算 ID')
      await updateExpenseBudget(editingId.value, payload)
      ElMessage.success('行政费用预算已更新')
    } else {
      const id = await createExpenseBudget(payload)
      ElMessage.success(`行政费用预算已创建（ID：${id}）`)
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ExpenseBudgetVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseBudget(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseBudgetVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看行政费用预算详情权限')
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

// ---------------------------------------------------------------- 状态变更 / 重算

type BudgetActionType = 'status' | 'recalc'

const actionVisible = ref(false)
const actionType = ref<BudgetActionType>('status')
const actionRow = ref<ExpenseBudgetVO | null>(null)
const actionSubmitting = ref(false)
const actionForm = reactive({
  status: '' as BudgetStatus | '',
  reason: ''
})

const statusTargetOptions = computed<Array<{ value: BudgetStatus; label: string }>>(() => {
  const current = actionRow.value?.budgetStatus
  const allowed = budgetNextStatuses(current)
  return BUDGET_STATUS_OPTIONS.filter(
    (item: { value: BudgetStatus; label: string }) => allowed.includes(item.value)
  )
})

const actionTitle = computed(() =>
  actionType.value === 'status' ? '预算状态变更' : '重算预算可用金额'
)

function openStatus(row: ExpenseBudgetVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更预算状态权限')
    return
  }
  const allowed = budgetNextStatuses(row.budgetStatus)
  if (allowed.length === 0) {
    ElMessage.warning('当前预算状态不允许变更状态')
    return
  }
  actionType.value = 'status'
  actionRow.value = row
  actionForm.status = allowed[0]
  actionForm.reason = ''
  actionVisible.value = true
}

function openRecalc(row: ExpenseBudgetVO): void {
  if (!hasPermission(PERM.recalc)) {
    ElMessage.warning('当前用户没有重算预算可用金额权限')
    return
  }
  if ((row.budgetStatus ?? '').toUpperCase() === 'CLOSED') {
    ElMessage.warning('已关闭(CLOSED)的预算不允许重算')
    return
  }
  actionType.value = 'recalc'
  actionRow.value = row
  actionForm.status = ''
  actionForm.reason = ''
  actionVisible.value = true
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionSubmitting.value = false
    actionRow.value = null
  }
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法执行预算动作')
    return
  }
  if (actionForm.reason.trim().length > 2000) {
    ElMessage.warning('原因不能超过 2000 个字符')
    return
  }
  if (actionType.value === 'status' && actionForm.status === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  actionSubmitting.value = true
  try {
    if (actionType.value === 'status') {
      if (actionForm.status === '') return
      await changeExpenseBudgetStatus(row.id, {
        companyId: companyKey.value,
        status: actionForm.status,
        reason: actionForm.reason.trim() || null
      })
      ElMessage.success(`预算状态已变更为${budgetStatusLabel(actionForm.status)}`)
    } else {
      const result = await recalcExpenseBudget(row.id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim() || null
      })
      ElMessage.success(`预算可用金额已重算为 ${result.availableAmount ?? '—'}`)
    }
    actionVisible.value = false
    if (detailVisible.value && detail.value?.id === row.id) {
      await loadDetail()
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  actionVisible.value = false
  formRequestSeq += 1
  formLoading.value = false
  submitting.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  actionSubmitting.value = false
  actionRow.value = null
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  resetQueryFields()
  query.pageNum = 1
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="budget-page app-container">

    <el-card shadow="never" class="budget-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="预算编号 / 名称"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="预算状态">
          <el-select v-model="query.budgetStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in BUDGET_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="控制模式">
          <el-select v-model="query.controlMode" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in BUDGET_CONTROL_MODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="币种">
          <el-input
            v-model="query.currencyCode"
            clearable
            maxlength="3"
            placeholder="如 CNY"
            style="width: 95px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="预算期间ID">
          <el-input
            v-model="query.budgetPeriodId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="费用分类ID">
          <el-input
            v-model="query.expenseCategoryId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="预算部门">
          <GadRefInput v-model="query.departmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择预算部门" style="width: 130px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="budget-page__toolbar">
          <span class="budget-page__title">行政费用预算</span>
          <div class="budget-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增预算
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
        empty-text="暂无行政费用预算"
      >
        <el-table-column label="预算编号" prop="budgetNo" min-width="150" show-overflow-tooltip />
        <el-table-column label="预算名称" prop="budgetName" min-width="170" show-overflow-tooltip />
        <el-table-column label="预算期间ID" prop="budgetPeriodId" width="130" show-overflow-tooltip />
        <el-table-column label="费用分类ID" prop="expenseCategoryId" width="120" show-overflow-tooltip />
        <el-table-column label="预算部门" prop="departmentId" width="120" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="department" :value="row.departmentId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="成本中心" prop="costCenterCode" width="110" show-overflow-tooltip />
        <el-table-column label="币种" prop="currencyCode" width="75" align="center" />
        <el-table-column label="预算金额" prop="budgetAmount" width="120" align="right" />
        <el-table-column label="调整金额" prop="adjustedAmount" width="120" align="right" />
        <el-table-column label="已消耗金额" prop="consumedAmount" width="120" align="right" />
        <el-table-column label="可用金额" prop="availableAmount" width="120" align="right" />
        <el-table-column label="控制模式" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="controlModeTagType(row.controlMode)" size="small">
              {{ controlModeLabel(row.controlMode) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="预算状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="budgetStatusTagType(row.budgetStatus)" size="small">
              {{ budgetStatusLabel(row.budgetStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right">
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
              v-if="hasPermission(PERM.edit) && (row.budgetStatus ?? '').toUpperCase() === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && budgetNextStatuses(row.budgetStatus).length > 0"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
            <el-button
              v-if="hasPermission(PERM.recalc) && (row.budgetStatus ?? '').toUpperCase() !== 'CLOSED'"
              link
              type="success"
              size="small"
              @click="openRecalc(row)"
            >
              重算
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="budget-page__pagination">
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

    <el-drawer
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑行政费用预算' : '新增行政费用预算'"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading" class="budget-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="budget-page__form-alert"
          title="预算编号由系统生成；预算期间必须为 OPEN 状态；仅草稿(DRAFT)状态允许修改；成本控制模式支持不控制/超支预警/超支阻断。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item v-if="formMode === 'edit'" label="预算编号">
            <el-input :model-value="form.budgetNo || '—'" disabled />
          </el-form-item>
          <el-form-item label="预算名称" prop="budgetName">
            <el-input v-model="form.budgetName" maxlength="128" placeholder="请输入预算名称" />
          </el-form-item>
          <el-form-item label="预算期间ID" prop="budgetPeriodId">
            <el-input v-model="form.budgetPeriodId" maxlength="19" placeholder="必填，数字ID" />
          </el-form-item>
          <el-form-item label="费用分类ID" prop="expenseCategoryId">
            <el-input v-model="form.expenseCategoryId" maxlength="19" placeholder="选填，数字ID" />
          </el-form-item>
          <el-form-item label="预算部门" prop="departmentId">
            <GadRefInput v-model="form.departmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择预算部门" />
          </el-form-item>
          <el-form-item label="成本中心编码" prop="costCenterCode">
            <el-input v-model="form.costCenterCode" maxlength="64" placeholder="选填" />
          </el-form-item>
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="form.currencyCode" maxlength="3" placeholder="3 位字母，如 CNY" style="width: 160px" />
          </el-form-item>
          <el-form-item label="预算金额" prop="budgetAmount">
            <el-input v-model="form.budgetAmount" maxlength="21" placeholder="大于 0，最多 6 位小数" />
          </el-form-item>
          <el-form-item label="控制模式" prop="controlMode">
            <el-select v-model="form.controlMode" style="width: 200px">
              <el-option
                v-for="item in BUDGET_CONTROL_MODE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="原因" prop="reason">
            <el-input
              v-model="form.reason"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="选填，操作原因说明"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="budget-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增预算' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <div v-if="actionRow" class="budget-page__action">
        <el-descriptions :column="2" border size="small" class="budget-page__action-info">
          <el-descriptions-item label="预算编号">{{ actionRow.budgetNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="预算名称">{{ actionRow.budgetName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="当前状态">
            <el-tag :type="budgetStatusTagType(actionRow.budgetStatus)" size="small">
              {{ budgetStatusLabel(actionRow.budgetStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="可用金额">
            {{ actionRow.availableAmount ?? '—' }} {{ actionRow.currencyCode || '' }}
          </el-descriptions-item>
        </el-descriptions>

        <el-form label-width="100px">
          <template v-if="actionType === 'status'">
            <el-form-item label="目标状态" required>
              <el-select v-model="actionForm.status" style="width: 200px">
                <el-option
                  v-for="item in statusTargetOptions"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <p v-if="actionRow.controlMode === 'BLOCK' && actionForm.status === 'ACTIVE'" class="budget-page__hint">
              超支阻断模式下仅当可用金额不为负数时允许启用。
            </p>
          </template>
          <p v-else class="budget-page__hint">
            重算规则：可用金额 = 预算金额 + 调整金额 - 已消耗金额；已关闭预算不允许重算。
          </p>
          <el-form-item label="原因">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="选填，留空使用系统默认原因"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="budget-page__footer">
          <el-button @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">
            {{ actionType === 'status' ? '确认变更' : '执行重算' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="行政费用预算详情"
      size="660px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="budget-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="预算ID">{{ detail.id || '—' }}</el-descriptions-item>
          <el-descriptions-item label="预算编号">{{ detail.budgetNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="预算名称">{{ detail.budgetName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="预算期间ID">{{ detail.budgetPeriodId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="费用分类ID">{{ detail.expenseCategoryId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="预算部门"><GadRefLabel kind="department" :value="detail.departmentId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="成本中心编码">{{ detail.costCenterCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="预算状态">
            <el-tag :type="budgetStatusTagType(detail.budgetStatus)" size="small">
              {{ budgetStatusLabel(detail.budgetStatus) }}
            </el-tag>
            （{{ detail.budgetStatus || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="控制模式">
            <el-tag :type="controlModeTagType(detail.controlMode)" size="small">
              {{ controlModeLabel(detail.controlMode) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="预算金额">{{ detail.budgetAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="调整金额">{{ detail.adjustedAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="已消耗金额">{{ detail.consumedAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="实际发生金额">{{ detail.actualAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="可用金额">{{ detail.availableAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.budget-page__alert {
  margin-bottom: 12px;
}

.budget-page__filter {
  margin-bottom: 12px;
}

.budget-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.budget-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.budget-page__title {
  font-size: 15px;
  font-weight: 600;
}

.budget-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.budget-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.budget-page__form-alert {
  margin-bottom: 12px;
}

.budget-page__form {
  padding: 0 12px;
}

.budget-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.budget-page__action-info {
  margin-bottom: 12px;
}

.budget-page__hint {
  margin: 0 0 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.budget-page__detail {
  padding: 0 12px;
}
</style>
