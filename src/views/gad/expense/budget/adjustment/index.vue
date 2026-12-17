<script setup name="GadExpenseBudgetAdjustment" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelExpenseBudgetAdjustment,
  confirmExpenseBudgetAdjustment,
  createExpenseBudgetAdjustment,
  getExpenseBudgetAdjustment,
  listExpenseBudgetAdjustments,
  updateExpenseBudgetAdjustment
} from '@/api/gad/expense/budget/budget-adjustment'
import {
  ADJUSTMENT_STATUS_OPTIONS,
  ADJUSTMENT_TYPE_OPTIONS,
  adjustmentStatusLabel,
  adjustmentStatusTagType,
  adjustmentTypeLabel,
  adjustmentTypeTagType,
  type BudgetAdjustmentType,
  type ExpenseBudgetAdjustmentVO
} from '@/types/gad/expense/budget/budget-adjustment'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-10 预算调整单列表页（菜单组件 gad/expense/budget/adjustment/index）。
 *
 * - 调整类型：追加(INCREASE)/追减(DECREASE)/调剂(TRANSFER)，调剂必须分别填写调出与调入预算且两者不同；
 * - 仅草稿(DRAFT)允许修改；确认仅 DRAFT 可执行且复核人不能与创建人相同；取消支持 DRAFT/CONFIRMED；
 * - 调整金额必须大于 0 且最多 6 位小数，币种 3 位字母，调整原因必填最多 2000 字符。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:budget-adjustment:list',
  query: 'gad:expense:budget-adjustment:query',
  add: 'gad:expense:budget-adjustment:add',
  edit: 'gad:expense:budget-adjustment:edit',
  confirm: 'gad:expense:budget-adjustment:confirm',
  cancel: 'gad:expense:budget-adjustment:cancel'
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

function validateAdjustmentAmount(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入调整金额'))
    return
  }
  if (!POSITIVE_DECIMAL_PATTERN.test(text)) {
    callback(new Error('调整金额必须为数字，最多 14 位整数、6 位小数'))
    return
  }
  if (!/[1-9]/.test(text)) {
    callback(new Error('调整金额必须大于 0'))
    return
  }
  callback()
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpenseBudgetAdjustmentVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  budgetId: '',
  adjustmentType: '',
  adjustmentStatus: '',
  sourceBudgetId: '',
  targetBudgetId: ''
})

let listRequestSeq = 0

function resetQueryFields(): void {
  query.keyword = ''
  query.budgetId = ''
  query.adjustmentType = ''
  query.adjustmentStatus = ''
  query.sourceBudgetId = ''
  query.targetBudgetId = ''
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
  const idFilters: Array<{ label: string; value: string }> = [
    { label: '预算ID', value: query.budgetId.trim() },
    { label: '调出预算ID', value: query.sourceBudgetId.trim() },
    { label: '调入预算ID', value: query.targetBudgetId.trim() }
  ]
  for (const item of idFilters) {
    if (item.value !== '' && !ID_PATTERN.test(item.value)) {
      ElMessage.warning(`${item.label}必须为正整数`)
      return
    }
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenseBudgetAdjustments({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      budgetId: query.budgetId.trim() || undefined,
      adjustmentType: query.adjustmentType || undefined,
      adjustmentStatus: query.adjustmentStatus || undefined,
      sourceBudgetId: query.sourceBudgetId.trim() || undefined,
      targetBudgetId: query.targetBudgetId.trim() || undefined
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

interface AdjustmentFormModel {
  adjustmentNo: string
  budgetId: string
  adjustmentType: string
  adjustmentAmount: string
  currencyCode: string
  sourceBudgetId: string
  targetBudgetId: string
  adjustmentReason: string
  reason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formRef = ref<FormInstance>()
const formLoading = ref(false)
const submitting = ref(false)
let formRequestSeq = 0

const form = reactive<AdjustmentFormModel>({
  adjustmentNo: '',
  budgetId: '',
  adjustmentType: 'INCREASE',
  adjustmentAmount: '',
  currencyCode: 'CNY',
  sourceBudgetId: '',
  targetBudgetId: '',
  adjustmentReason: '',
  reason: ''
})

function validateTransferField(which: 'source' | 'target') {
  const label = which === 'source' ? '调出预算ID' : '调入预算ID'
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    if (form.adjustmentType !== 'TRANSFER') {
      callback()
      return
    }
    const text = (value ?? '').trim()
    if (text === '') {
      callback(new Error(`请输入${label}`))
      return
    }
    if (!ID_PATTERN.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

const rules: FormRules = {
  budgetId: [{ validator: validateIdField('预算ID', true), trigger: 'blur' }],
  adjustmentType: [{ required: true, message: '请选择调整类型', trigger: 'change' }],
  adjustmentAmount: [{ validator: validateAdjustmentAmount, trigger: 'blur' }],
  currencyCode: [
    { required: true, message: '请输入币种', trigger: 'blur' },
    { validator: validateCurrency, trigger: 'blur' }
  ],
  sourceBudgetId: [{ validator: validateTransferField('source'), trigger: 'blur' }],
  targetBudgetId: [{ validator: validateTransferField('target'), trigger: 'blur' }],
  adjustmentReason: [{ validator: validateRequiredText('调整原因', 2000), trigger: 'blur' }],
  reason: [{ validator: validateOptionalText('原因', 2000), trigger: 'blur' }]
}

function resetFormModel(): void {
  Object.assign(form, {
    adjustmentNo: '',
    budgetId: '',
    adjustmentType: 'INCREASE',
    adjustmentAmount: '',
    currencyCode: 'CNY',
    sourceBudgetId: '',
    targetBudgetId: '',
    adjustmentReason: '',
    reason: ''
  })
}

watch(
  () => form.adjustmentType,
  () => {
    void nextTick(() => formRef.value?.clearValidate(['sourceBudgetId', 'targetBudgetId']))
  }
)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增预算调整单权限')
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
    const detail = await getExpenseBudgetAdjustment(id, companyKey.value)
    if (seq !== formRequestSeq) return
    Object.assign(form, {
      adjustmentNo: detail.adjustmentNo ?? '',
      budgetId: detail.budgetId ?? '',
      adjustmentType: (detail.adjustmentType ?? 'INCREASE').toUpperCase(),
      adjustmentAmount: detail.adjustmentAmount ?? '',
      currencyCode: detail.currencyCode ?? '',
      sourceBudgetId: detail.sourceBudgetId ?? '',
      targetBudgetId: detail.targetBudgetId ?? '',
      adjustmentReason: detail.adjustmentReason ?? '',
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

async function openEdit(row: ExpenseBudgetAdjustmentVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑预算调整单权限')
    return
  }
  if ((row.adjustmentStatus ?? '').toUpperCase() !== 'DRAFT') {
    ElMessage.warning('仅草稿(DRAFT)状态的预算调整单允许修改')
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
    ElMessage.warning('缺少公司信息，无法保存预算调整单')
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
  const adjustmentType = form.adjustmentType.trim().toUpperCase() as BudgetAdjustmentType
  const isTransfer = adjustmentType === 'TRANSFER'
  if (isTransfer && form.sourceBudgetId.trim() === form.targetBudgetId.trim()) {
    ElMessage.warning('调出预算与调入预算不能相同')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      budgetId: form.budgetId.trim(),
      adjustmentType,
      adjustmentAmount: form.adjustmentAmount.trim(),
      currencyCode: form.currencyCode.trim().toUpperCase(),
      sourceBudgetId: isTransfer ? form.sourceBudgetId.trim() : null,
      targetBudgetId: isTransfer ? form.targetBudgetId.trim() : null,
      adjustmentReason: form.adjustmentReason.trim(),
      reason: form.reason.trim() || null
    }
    if (formMode.value === 'edit') {
      if (editingId.value === '') throw new Error('缺少预算调整单 ID')
      await updateExpenseBudgetAdjustment(editingId.value, payload)
      ElMessage.success('预算调整单已更新')
    } else {
      const id = await createExpenseBudgetAdjustment(payload)
      ElMessage.success(`预算调整单已创建（ID：${id}）`)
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
const detail = ref<ExpenseBudgetAdjustmentVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseBudgetAdjustment(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseBudgetAdjustmentVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看预算调整单详情权限')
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

// ---------------------------------------------------------------- 确认 / 取消

type AdjustmentActionType = 'confirm' | 'cancel'

const actionVisible = ref(false)
const actionType = ref<AdjustmentActionType>('confirm')
const actionRow = ref<ExpenseBudgetAdjustmentVO | null>(null)
const actionSubmitting = ref(false)
const actionForm = reactive({
  reason: ''
})

const actionTitle = computed(() =>
  actionType.value === 'confirm' ? '确认预算调整单' : '取消预算调整单'
)

function openConfirm(row: ExpenseBudgetAdjustmentVO): void {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认预算调整单权限')
    return
  }
  if ((row.adjustmentStatus ?? '').toUpperCase() !== 'DRAFT') {
    ElMessage.warning('仅草稿(DRAFT)状态的预算调整单允许确认')
    return
  }
  actionType.value = 'confirm'
  actionRow.value = row
  actionForm.reason = ''
  actionVisible.value = true
}

function openCancel(row: ExpenseBudgetAdjustmentVO): void {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消预算调整单权限')
    return
  }
  const status = (row.adjustmentStatus ?? '').toUpperCase()
  if (status === 'CANCELLED') {
    ElMessage.warning('预算调整单已取消(CANCELLED)，不可重复取消')
    return
  }
  if (status !== 'DRAFT' && status !== 'CONFIRMED') {
    ElMessage.warning('当前状态不允许取消预算调整单')
    return
  }
  actionType.value = 'cancel'
  actionRow.value = row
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
    ElMessage.warning('缺少公司信息，无法执行预算调整单动作')
    return
  }
  if (actionForm.reason.trim().length > 2000) {
    ElMessage.warning('原因不能超过 2000 个字符')
    return
  }
  actionSubmitting.value = true
  try {
    if (actionType.value === 'confirm') {
      await confirmExpenseBudgetAdjustment(row.id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim() || null
      })
      ElMessage.success('预算调整单已确认')
    } else {
      await cancelExpenseBudgetAdjustment(row.id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim() || null
      })
      ElMessage.success('预算调整单已取消')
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
  <div class="adjust-page app-container">

    <el-card shadow="never" class="adjust-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="调整单号等"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="预算ID">
          <el-input
            v-model="query.budgetId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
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
          <el-select v-model="query.adjustmentStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in ADJUSTMENT_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="调出预算ID">
          <el-input
            v-model="query.sourceBudgetId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="调入预算ID">
          <el-input
            v-model="query.targetBudgetId"
            clearable
            maxlength="19"
            placeholder="数字ID"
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
        <div class="adjust-page__toolbar">
          <span class="adjust-page__title">预算调整</span>
          <div class="adjust-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增调整单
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
        empty-text="暂无预算调整单"
      >
        <el-table-column label="调整单号" prop="adjustmentNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="预算ID" prop="budgetId" width="140" show-overflow-tooltip />
        <el-table-column label="调整类型" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="adjustmentTypeTagType(row.adjustmentType)" size="small">
              {{ adjustmentTypeLabel(row.adjustmentType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="调整金额" prop="adjustmentAmount" width="120" align="right" />
        <el-table-column label="币种" prop="currencyCode" width="75" align="center" />
        <el-table-column label="调出预算ID" prop="sourceBudgetId" width="130" show-overflow-tooltip />
        <el-table-column label="调入预算ID" prop="targetBudgetId" width="130" show-overflow-tooltip />
        <el-table-column label="调整原因" prop="adjustmentReason" min-width="180" show-overflow-tooltip />
        <el-table-column label="调整状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="adjustmentStatusTagType(row.adjustmentStatus)" size="small">
              {{ adjustmentStatusLabel(row.adjustmentStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="复核人" prop="reviewedBy" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.reviewedBy" :company-id="companyKey" /></template></el-table-column>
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
              v-if="hasPermission(PERM.edit) && (row.adjustmentStatus ?? '').toUpperCase() === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && (row.adjustmentStatus ?? '').toUpperCase() === 'DRAFT'"
              link
              type="success"
              size="small"
              @click="openConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && ['DRAFT', 'CONFIRMED'].includes((row.adjustmentStatus ?? '').toUpperCase())"
              link
              type="warning"
              size="small"
              @click="openCancel(row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="adjust-page__pagination">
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
      :title="formMode === 'edit' ? '编辑预算调整单' : '新增预算调整单'"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading" class="adjust-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="adjust-page__form-alert"
          title="调整单号由系统生成；仅草稿(DRAFT)允许修改；调剂(TRANSFER)必须填写调出与调入预算且两者不能相同；调整币种必须与预算币种一致。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item v-if="formMode === 'edit'" label="调整单号">
            <el-input :model-value="form.adjustmentNo || '—'" disabled />
          </el-form-item>
          <el-form-item label="预算ID" prop="budgetId">
            <el-input v-model="form.budgetId" maxlength="19" placeholder="必填，数字ID" />
          </el-form-item>
          <el-form-item label="调整类型" prop="adjustmentType">
            <el-select v-model="form.adjustmentType" style="width: 200px">
              <el-option
                v-for="item in ADJUSTMENT_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <template v-if="form.adjustmentType === 'TRANSFER'">
            <el-form-item label="调出预算ID" prop="sourceBudgetId">
              <el-input v-model="form.sourceBudgetId" maxlength="19" placeholder="必填，数字ID" />
            </el-form-item>
            <el-form-item label="调入预算ID" prop="targetBudgetId">
              <el-input v-model="form.targetBudgetId" maxlength="19" placeholder="必填，与调出预算不同" />
            </el-form-item>
          </template>
          <el-form-item label="调整金额" prop="adjustmentAmount">
            <el-input v-model="form.adjustmentAmount" maxlength="21" placeholder="大于 0，最多 6 位小数" />
          </el-form-item>
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="form.currencyCode" maxlength="3" placeholder="3 位字母，如 CNY" style="width: 160px" />
          </el-form-item>
          <el-form-item label="调整原因" prop="adjustmentReason">
            <el-input
              v-model="form.adjustmentReason"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="必填，最多 2000 字符"
            />
          </el-form-item>
          <el-form-item label="原因" prop="reason">
            <el-input
              v-model="form.reason"
              type="textarea"
              :rows="2"
              maxlength="2000"
              show-word-limit
              placeholder="选填，操作原因说明"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="adjust-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增调整单' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="540px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <div v-if="actionRow" class="adjust-page__action">
        <el-descriptions :column="2" border size="small" class="adjust-page__action-info">
          <el-descriptions-item label="调整单号">{{ actionRow.adjustmentNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="调整类型">
            {{ adjustmentTypeLabel(actionRow.adjustmentType) }}
          </el-descriptions-item>
          <el-descriptions-item label="调整金额">
            {{ actionRow.adjustmentAmount ?? '—' }} {{ actionRow.currencyCode || '' }}
          </el-descriptions-item>
          <el-descriptions-item label="当前状态">
            <el-tag :type="adjustmentStatusTagType(actionRow.adjustmentStatus)" size="small">
              {{ adjustmentStatusLabel(actionRow.adjustmentStatus) }}
            </el-tag>
          </el-descriptions-item>
        </el-descriptions>
        <el-alert
          :type="actionType === 'confirm' ? 'warning' : 'info'"
          :closable="false"
          show-icon
          class="adjust-page__action-alert"
          :title="
            actionType === 'confirm'
              ? '确认后将按调整类型更新预算金额与可用金额；复核人不能与创建人相同，且调出/调减预算可用金额不得为负数。'
              : '取消仅草稿(DRAFT)或已确认(CONFIRMED)状态可执行；取消后不可恢复。'
          "
        />
        <el-form label-width="90px">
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
        <div class="adjust-page__footer">
          <el-button @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button
            :type="actionType === 'confirm' ? 'primary' : 'warning'"
            :loading="actionSubmitting"
            @click="submitAction"
          >
            {{ actionType === 'confirm' ? '确认调整单' : '取消调整单' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="预算调整单详情"
      size="660px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="adjust-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="调整单ID">{{ detail.id || '—' }}</el-descriptions-item>
          <el-descriptions-item label="调整单号">{{ detail.adjustmentNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="预算ID">{{ detail.budgetId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="调整类型">
            <el-tag :type="adjustmentTypeTagType(detail.adjustmentType)" size="small">
              {{ adjustmentTypeLabel(detail.adjustmentType) }}
            </el-tag>
            （{{ detail.adjustmentType || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="调整状态">
            <el-tag :type="adjustmentStatusTagType(detail.adjustmentStatus)" size="small">
              {{ adjustmentStatusLabel(detail.adjustmentStatus) }}
            </el-tag>
            （{{ detail.adjustmentStatus || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="调整金额">{{ detail.adjustmentAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="调出预算ID">{{ detail.sourceBudgetId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="调入预算ID">{{ detail.targetBudgetId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="调整原因" :span="2">
            {{ detail.adjustmentReason || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="复核人"><GadRefLabel kind="person" :value="detail.reviewedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="复核时间">{{ formatDateTime(detail.reviewedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.adjust-page__alert {
  margin-bottom: 12px;
}

.adjust-page__filter {
  margin-bottom: 12px;
}

.adjust-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.adjust-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.adjust-page__title {
  font-size: 15px;
  font-weight: 600;
}

.adjust-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.adjust-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.adjust-page__form {
  padding: 0 12px;
}

.adjust-page__form-alert {
  margin-bottom: 12px;
}

.adjust-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.adjust-page__action-info {
  margin-bottom: 12px;
}

.adjust-page__action-alert {
  margin-bottom: 12px;
}

.adjust-page__detail {
  padding: 0 12px;
}
</style>
