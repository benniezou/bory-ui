<script setup name="GadExpenseBudgetTransaction" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createExpenseBudgetTransaction,
  getExpenseBudgetTransaction,
  listExpenseBudgetTransactions
} from '@/api/gad/expense/budget/budget-transaction'
import {
  TRANSACTION_TYPE_OPTIONS,
  transactionTypeLabel,
  transactionTypeTagType,
  type BudgetTransactionType,
  type ExpenseBudgetTransactionVO
} from '@/types/gad/expense/budget/budget-transaction'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-10 预算流水列表与登记页（菜单组件 gad/expense/budget/transaction/index）。
 *
 * - 列表按公司 + 预算/流水类型/来源业务/发生日期过滤，日期为 LocalDate（yyyy-MM-dd）；
 * - 登记流水：仅 ACTIVE/FROZEN 预算可登记且币种须与预算一致；流水编号与幂等键由系统生成，
 *   流水金额必须大于 0 且最多 6 位小数，来源业务类型必填最多 48 字符，备注选填最多 1000 字符。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:budget-transaction:list',
  query: 'gad:expense:budget-transaction:query',
  add: 'gad:expense:budget-transaction:add'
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

function validateTransactionAmount(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入流水金额'))
    return
  }
  if (!POSITIVE_DECIMAL_PATTERN.test(text)) {
    callback(new Error('流水金额必须为数字，最多 14 位整数、6 位小数'))
    return
  }
  if (!/[1-9]/.test(text)) {
    callback(new Error('流水金额必须大于 0'))
    return
  }
  callback()
}

function currentDateTime(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpenseBudgetTransactionVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  budgetId: '',
  transactionType: '',
  sourceBusinessType: '',
  sourceBusinessId: '',
  transactionDateFrom: '',
  transactionDateTo: ''
})

let listRequestSeq = 0

function resetQueryFields(): void {
  query.keyword = ''
  query.budgetId = ''
  query.transactionType = ''
  query.sourceBusinessType = ''
  query.sourceBusinessId = ''
  query.transactionDateFrom = ''
  query.transactionDateTo = ''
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
    { label: '来源业务ID', value: query.sourceBusinessId.trim() }
  ]
  for (const item of idFilters) {
    if (item.value !== '' && !ID_PATTERN.test(item.value)) {
      ElMessage.warning(`${item.label}必须为正整数`)
      return
    }
  }
  if (
    query.transactionDateFrom !== '' &&
    query.transactionDateTo !== '' &&
    query.transactionDateFrom > query.transactionDateTo
  ) {
    ElMessage.warning('流水开始日期不能晚于结束日期')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenseBudgetTransactions({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      budgetId: query.budgetId.trim() || undefined,
      transactionType: query.transactionType || undefined,
      sourceBusinessType: query.sourceBusinessType.trim() || undefined,
      sourceBusinessId: query.sourceBusinessId.trim() || undefined,
      transactionDateFrom: query.transactionDateFrom || undefined,
      transactionDateTo: query.transactionDateTo || undefined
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

// ---------------------------------------------------------------- 登记流水

interface TransactionFormModel {
  budgetId: string
  transactionType: string
  sourceBusinessType: string
  sourceBusinessId: string
  sourceLineId: string
  transactionAmount: string
  currencyCode: string
  transactionDate: string
  remark: string
}

const formVisible = ref(false)
const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive<TransactionFormModel>({
  budgetId: '',
  transactionType: 'RESERVE',
  sourceBusinessType: '',
  sourceBusinessId: '',
  sourceLineId: '',
  transactionAmount: '',
  currencyCode: 'CNY',
  transactionDate: '',
  remark: ''
})

const rules: FormRules = {
  budgetId: [{ validator: validateIdField('预算ID', true), trigger: 'blur' }],
  transactionType: [{ required: true, message: '请选择流水类型', trigger: 'change' }],
  sourceBusinessType: [{ validator: validateRequiredText('来源业务类型', 48), trigger: 'blur' }],
  sourceBusinessId: [{ validator: validateIdField('来源业务ID', true), trigger: 'blur' }],
  sourceLineId: [{ validator: validateIdField('来源明细ID', false), trigger: 'blur' }],
  transactionAmount: [{ validator: validateTransactionAmount, trigger: 'blur' }],
  currencyCode: [
    { required: true, message: '请输入币种', trigger: 'blur' },
    { validator: validateCurrency, trigger: 'blur' }
  ],
  transactionDate: [{ required: true, message: '请选择流水发生时间', trigger: 'change' }],
  remark: [{ validator: validateOptionalText('备注', 1000), trigger: 'blur' }]
}

function resetFormModel(): void {
  Object.assign(form, {
    budgetId: '',
    transactionType: 'RESERVE',
    sourceBusinessType: '',
    sourceBusinessId: '',
    sourceLineId: '',
    transactionAmount: '',
    currencyCode: 'CNY',
    transactionDate: currentDateTime(),
    remark: ''
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有登记预算流水权限')
    return
  }
  resetFormModel()
  formVisible.value = true
  void formRef.value?.clearValidate()
}

watch(formVisible, (isVisible: boolean) => {
  if (!isVisible) {
    submitting.value = false
  }
})

async function submitForm(): Promise<void> {
  if (submitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法登记预算流水')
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
    const id = await createExpenseBudgetTransaction({
      companyId: companyKey.value,
      budgetId: form.budgetId.trim(),
      transactionType: form.transactionType.trim().toUpperCase() as BudgetTransactionType,
      sourceBusinessType: form.sourceBusinessType.trim(),
      sourceBusinessId: form.sourceBusinessId.trim(),
      sourceLineId: form.sourceLineId.trim() || null,
      transactionAmount: form.transactionAmount.trim(),
      currencyCode: form.currencyCode.trim().toUpperCase(),
      transactionDate: form.transactionDate,
      remark: form.remark.trim() || null
    })
    ElMessage.success(`预算流水已登记（ID：${id}）`)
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
const detail = ref<ExpenseBudgetTransactionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseBudgetTransaction(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseBudgetTransactionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看预算流水详情权限')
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
  formVisible.value = false
  detailVisible.value = false
  submitting.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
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
  <div class="budget-tx-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="budget-tx-page__alert"
      title="当前未解析到公司上下文：预算流水必须按公司隔离，请先选择公司后再查询与登记。"
    />

    <el-card shadow="never" class="budget-tx-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="流水编号等"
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
        <el-form-item label="流水类型">
          <el-select v-model="query.transactionType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in TRANSACTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源业务类型">
          <el-input
            v-model="query.sourceBusinessType"
            clearable
            maxlength="48"
            placeholder="如 EXPENSE_BILL"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="来源业务ID">
          <el-input
            v-model="query.sourceBusinessId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="发生日期">
          <el-date-picker
            v-model="query.transactionDateFrom"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="开始日期"
            style="width: 140px"
          />
          <span class="budget-tx-page__range-sep">至</span>
          <el-date-picker
            v-model="query.transactionDateTo"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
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
        <div class="budget-tx-page__toolbar">
          <span class="budget-tx-page__title">预算流水</span>
          <div class="budget-tx-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              登记流水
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
        empty-text="暂无预算流水"
      >
        <el-table-column label="流水编号" prop="transactionNo" min-width="170" show-overflow-tooltip />
        <el-table-column label="预算ID" prop="budgetId" width="140" show-overflow-tooltip />
        <el-table-column label="流水类型" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="transactionTypeTagType(row.transactionType)" size="small">
              {{ transactionTypeLabel(row.transactionType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="流水金额" prop="transactionAmount" width="120" align="right" />
        <el-table-column label="币种" prop="currencyCode" width="75" align="center" />
        <el-table-column label="来源业务类型" prop="sourceBusinessType" min-width="150" show-overflow-tooltip />
        <el-table-column label="来源业务ID" prop="sourceBusinessId" width="120" show-overflow-tooltip />
        <el-table-column label="来源明细ID" prop="sourceLineId" width="120" show-overflow-tooltip />
        <el-table-column label="发生时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.transactionDate) }}
          </template>
        </el-table-column>
        <el-table-column label="备注" prop="remark" min-width="160" show-overflow-tooltip />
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

      <div class="budget-tx-page__pagination">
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
      title="登记预算流水"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div class="budget-tx-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="budget-tx-page__form-alert"
          title="流水编号与幂等键由系统自动生成；仅启用(ACTIVE)或冻结(FROZEN)预算允许登记，流水币种须与预算币种一致；预占/释放/冲销等类型将按规则联动预算可用余额。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="预算ID" prop="budgetId">
            <el-input v-model="form.budgetId" maxlength="19" placeholder="必填，数字ID" />
          </el-form-item>
          <el-form-item label="流水类型" prop="transactionType">
            <el-select v-model="form.transactionType" style="width: 200px">
              <el-option
                v-for="item in TRANSACTION_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="来源业务类型" prop="sourceBusinessType">
            <el-input
              v-model="form.sourceBusinessType"
              maxlength="48"
              placeholder="必填，最多 48 字符（如 EXPENSE_BILL）"
            />
          </el-form-item>
          <el-form-item label="来源业务ID" prop="sourceBusinessId">
            <el-input v-model="form.sourceBusinessId" maxlength="19" placeholder="必填，数字ID" />
          </el-form-item>
          <el-form-item label="来源明细ID" prop="sourceLineId">
            <el-input v-model="form.sourceLineId" maxlength="19" placeholder="选填，数字ID" />
          </el-form-item>
          <el-form-item label="流水金额" prop="transactionAmount">
            <el-input v-model="form.transactionAmount" maxlength="21" placeholder="大于 0，最多 6 位小数" />
          </el-form-item>
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="form.currencyCode" maxlength="3" placeholder="3 位字母，如 CNY" style="width: 160px" />
          </el-form-item>
          <el-form-item label="发生时间" prop="transactionDate">
            <el-date-picker
              v-model="form.transactionDate"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              format="YYYY-MM-DD HH:mm:ss"
              placeholder="请选择流水发生时间"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="form.remark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填，最多 1000 字符"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="budget-tx-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">登记流水</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer
      :model-value="detailVisible"
      title="预算流水详情"
      size="660px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="budget-tx-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="流水ID">{{ detail.id || '—' }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="流水编号">{{ detail.transactionNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="预算ID">{{ detail.budgetId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="流水类型">
            <el-tag :type="transactionTypeTagType(detail.transactionType)" size="small">
              {{ transactionTypeLabel(detail.transactionType) }}
            </el-tag>
            （{{ detail.transactionType || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="流水金额">{{ detail.transactionAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="发生时间">{{ formatDateTime(detail.transactionDate) }}</el-descriptions-item>
          <el-descriptions-item label="来源业务类型">{{ detail.sourceBusinessType || '—' }}</el-descriptions-item>
          <el-descriptions-item label="来源业务ID">{{ detail.sourceBusinessId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="来源明细ID">{{ detail.sourceLineId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="幂等键" :span="2">
            {{ detail.idempotencyKey || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.budget-tx-page__alert {
  margin-bottom: 12px;
}

.budget-tx-page__filter {
  margin-bottom: 12px;
}

.budget-tx-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.budget-tx-page__range-sep {
  margin: 0 6px;
  color: #909399;
}

.budget-tx-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.budget-tx-page__title {
  font-size: 15px;
  font-weight: 600;
}

.budget-tx-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.budget-tx-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.budget-tx-page__form {
  padding: 0 12px;
}

.budget-tx-page__form-alert {
  margin-bottom: 12px;
}

.budget-tx-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.budget-tx-page__detail {
  padding: 0 12px;
}
</style>
