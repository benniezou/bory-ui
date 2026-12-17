<script setup name="GadExpenseFinanceBatchLine" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  addExpenseFinanceBatchLine,
  getExpenseFinanceBatchLine,
  listExpenseFinanceBatchLines,
  markExpenseFinanceBatchLineResult,
  removeExpenseFinanceBatchLine
} from '@/api/gad/expense/finance/finance-batch-line'
import {
  FINANCE_BATCH_LINE_RESULT_STATUS_OPTIONS,
  FINANCE_BATCH_LINE_STATUS_OPTIONS,
  financeBatchLineNextStatuses,
  financeBatchLineStatusLabel,
  financeBatchLineStatusTagType,
  type FinanceBatchLineStatus,
  type ExpenseFinanceBatchLineVO
} from '@/types/gad/expense/finance/finance-batch-line'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-10 财务交接明细列表与维护页（菜单组件 gad/expense/finance/batch-line/index）。
 *
 * - 列表必须指定交接批次ID（batchId），按公司隔离；
 * - 新增明细：仅 CREATED/VALIDATING/READY 批次可维护，费用单须同公司、可交接状态、币种与批次一致且金额等于费用单含税金额；
 * - 移除明细仅 PENDING 可执行；结果回写仅 SENDING 批次可执行，状态流转 PENDING → SUCCESS/FAILED/REJECTED、
 *   FAILED → PENDING/SUCCESS/REJECTED；SUCCESS 必须填写财务系统单据号，FAILED/REJECTED 必须填写错误说明。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:finance-batch-line:list',
  query: 'gad:expense:finance-batch-line:query',
  add: 'gad:expense:finance-batch-line:add',
  remove: 'gad:expense:finance-batch-line:remove',
  result: 'gad:expense:finance-batch-line:result'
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

function validateLineAmount(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入交接金额'))
    return
  }
  if (!POSITIVE_DECIMAL_PATTERN.test(text)) {
    callback(new Error('交接金额必须为数字，最多 14 位整数、6 位小数'))
    return
  }
  if (!/[1-9]/.test(text)) {
    callback(new Error('交接金额必须大于 0'))
    return
  }
  callback()
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpenseFinanceBatchLineVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  batchId: '',
  expenseId: '',
  lineStatus: '',
  keyword: ''
})

let listRequestSeq = 0

function resetQueryFields(): void {
  query.batchId = ''
  query.expenseId = ''
  query.lineStatus = ''
  query.keyword = ''
}

async function getList(options?: { silent?: boolean }): Promise<void> {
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
  const batchId = query.batchId.trim()
  if (batchId === '') {
    rows.value = []
    total.value = 0
    if (!options?.silent) {
      ElMessage.warning('请先指定交接批次ID')
    }
    return
  }
  if (!ID_PATTERN.test(batchId)) {
    ElMessage.warning('交接批次ID必须为正整数')
    return
  }
  const expenseId = query.expenseId.trim()
  if (expenseId !== '' && !ID_PATTERN.test(expenseId)) {
    ElMessage.warning('费用单ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenseFinanceBatchLines({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      batchId,
      expenseId: expenseId || undefined,
      lineStatus: query.lineStatus || undefined,
      keyword: query.keyword.trim() || undefined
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

// ---------------------------------------------------------------- 新增明细

interface LineAddFormModel {
  batchId: string
  expenseId: string
  expenseNoSnapshot: string
  lineAmount: string
  currencyCode: string
  reason: string
}

const addVisible = ref(false)
const addFormRef = ref<FormInstance>()
const addSubmitting = ref(false)

const addForm = reactive<LineAddFormModel>({
  batchId: '',
  expenseId: '',
  expenseNoSnapshot: '',
  lineAmount: '',
  currencyCode: 'CNY',
  reason: ''
})

const addRules: FormRules = {
  batchId: [{ validator: validateIdField('交接批次ID', true), trigger: 'blur' }],
  expenseId: [{ validator: validateIdField('费用单ID', true), trigger: 'blur' }],
  expenseNoSnapshot: [{ validator: validateOptionalText('费用单号快照', 64), trigger: 'blur' }],
  lineAmount: [{ validator: validateLineAmount, trigger: 'blur' }],
  currencyCode: [
    { required: true, message: '请输入币种', trigger: 'blur' },
    { validator: validateCurrency, trigger: 'blur' }
  ],
  reason: [{ validator: validateOptionalText('原因', 500), trigger: 'blur' }]
}

function openAdd(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增财务交接明细权限')
    return
  }
  Object.assign(addForm, {
    batchId: query.batchId.trim(),
    expenseId: '',
    expenseNoSnapshot: '',
    lineAmount: '',
    currencyCode: 'CNY',
    reason: ''
  })
  addVisible.value = true
  void nextTick(() => addFormRef.value?.clearValidate())
}

watch(addVisible, (value: boolean) => {
  if (!value) {
    addSubmitting.value = false
  }
})

async function submitAdd(): Promise<void> {
  if (addSubmitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增财务交接明细')
    return
  }
  const instance = addFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  addSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      batchId: addForm.batchId.trim(),
      expenseId: addForm.expenseId.trim(),
      expenseNoSnapshot: addForm.expenseNoSnapshot.trim() || null,
      lineAmount: addForm.lineAmount.trim(),
      currencyCode: addForm.currencyCode.trim().toUpperCase(),
      reason: addForm.reason.trim() || null
    }
    const id = await addExpenseFinanceBatchLine(payload)
    ElMessage.success(`财务交接明细已新增（ID：${id}）`)
    addVisible.value = false
    if (query.batchId.trim() === '') {
      query.batchId = payload.batchId
      query.pageNum = 1
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    addSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ExpenseFinanceBatchLineVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseFinanceBatchLine(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseFinanceBatchLineVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看财务交接明细详情权限')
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
    detailId.value = ''
  }
}

// ---------------------------------------------------------------- 移除

const removeVisible = ref(false)
const removeRow = ref<ExpenseFinanceBatchLineVO | null>(null)
const removeSubmitting = ref(false)
const removeForm = reactive({
  reason: ''
})

function openRemove(row: ExpenseFinanceBatchLineVO): void {
  if (!hasPermission(PERM.remove)) {
    ElMessage.warning('当前用户没有移除财务交接明细权限')
    return
  }
  if ((row.lineStatus ?? '').trim().toUpperCase() !== 'PENDING') {
    ElMessage.warning('仅待处理(PENDING)状态的明细允许移除')
    return
  }
  removeRow.value = row
  removeForm.reason = ''
  removeVisible.value = true
}

function handleRemoveVisibleChange(value: boolean): void {
  removeVisible.value = value
  if (!value) {
    removeSubmitting.value = false
    removeRow.value = null
  }
}

async function submitRemove(): Promise<void> {
  if (removeSubmitting.value) return
  const row = removeRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法移除财务交接明细')
    return
  }
  if (removeForm.reason.trim().length > 500) {
    ElMessage.warning('原因不能超过 500 个字符')
    return
  }
  removeSubmitting.value = true
  try {
    await removeExpenseFinanceBatchLine(row.id, {
      companyId: companyKey.value,
      reason: removeForm.reason.trim() || null
    })
    ElMessage.success('财务交接明细已移除')
    removeVisible.value = false
    if (detailVisible.value && detail.value?.id === row.id) {
      handleDetailVisibleChange(false)
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    removeSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 回写结果

const resultVisible = ref(false)
const resultRow = ref<ExpenseFinanceBatchLineVO | null>(null)
const resultFormRef = ref<FormInstance>()
const resultSubmitting = ref(false)

const resultForm = reactive<{
  lineStatus: FinanceBatchLineStatus | ''
  externalDocumentNo: string
  errorCode: string
  errorMessage: string
  processedAt: string
  reason: string
}>({
  lineStatus: '',
  externalDocumentNo: '',
  errorCode: '',
  errorMessage: '',
  processedAt: '',
  reason: ''
})

function resultNextStatuses(): FinanceBatchLineStatus[] {
  return resultRow.value ? financeBatchLineNextStatuses(resultRow.value.lineStatus) : []
}

const resultStatusOptions = computed(() => {
  const allowed = resultNextStatuses()
  return FINANCE_BATCH_LINE_RESULT_STATUS_OPTIONS.filter(
    (option: { value: FinanceBatchLineStatus }) => allowed.includes(option.value)
  )
})

function validateResultLineStatus(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim().toUpperCase()
  if (text === '') {
    callback(new Error('请选择明细结果状态'))
    return
  }
  if (!resultNextStatuses().includes(text as FinanceBatchLineStatus)) {
    callback(new Error('明细状态流转不合法，请重新选择'))
    return
  }
  callback()
}

function validateExternalDocumentNo(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (resultForm.lineStatus === 'SUCCESS' && text === '') {
    callback(new Error('成功状态必须填写财务系统单据号'))
    return
  }
  if (text.length > 128) {
    callback(new Error('财务系统单据号不能超过 128 个字符'))
    return
  }
  callback()
}

function validateErrorCode(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text.length > 64) {
    callback(new Error('错误代码不能超过 64 个字符'))
    return
  }
  callback()
}

function validateResultErrorMessage(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  const status = resultForm.lineStatus
  if ((status === 'FAILED' || status === 'REJECTED') && text === '') {
    callback(new Error('失败或已拒绝状态必须填写错误说明'))
    return
  }
  if (text.length > 2000) {
    callback(new Error('错误说明不能超过 2000 个字符'))
    return
  }
  callback()
}

const resultRules: FormRules = {
  lineStatus: [{ validator: validateResultLineStatus, trigger: 'change' }],
  externalDocumentNo: [{ validator: validateExternalDocumentNo, trigger: 'blur' }],
  errorCode: [{ validator: validateErrorCode, trigger: 'blur' }],
  errorMessage: [{ validator: validateResultErrorMessage, trigger: 'blur' }],
  reason: [{ validator: validateOptionalText('原因', 500), trigger: 'blur' }]
}

watch(
  () => resultForm.lineStatus,
  () => {
    void nextTick(() => resultFormRef.value?.clearValidate(['externalDocumentNo', 'errorCode', 'errorMessage']))
  }
)

function openResult(row: ExpenseFinanceBatchLineVO): void {
  if (!hasPermission(PERM.result)) {
    ElMessage.warning('当前用户没有回写财务交接明细结果权限')
    return
  }
  const nextStatuses = financeBatchLineNextStatuses(row.lineStatus)
  if (nextStatuses.length === 0) {
    ElMessage.warning('当前明细状态为终态(SUCCESS/REJECTED)，不允许回写结果')
    return
  }
  resultRow.value = row
  Object.assign(resultForm, {
    lineStatus: nextStatuses[0],
    externalDocumentNo: row.externalDocumentNo ?? '',
    errorCode: row.errorCode ?? '',
    errorMessage: row.errorMessage ?? '',
    processedAt: '',
    reason: ''
  })
  resultVisible.value = true
  void nextTick(() => resultFormRef.value?.clearValidate())
}

function handleResultVisibleChange(value: boolean): void {
  resultVisible.value = value
  if (!value) {
    resultSubmitting.value = false
    resultRow.value = null
  }
}

async function submitResult(): Promise<void> {
  if (resultSubmitting.value) return
  const row = resultRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法回写明细结果')
    return
  }
  const instance = resultFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  const status = resultForm.lineStatus
  if (status === '') return
  const externalDocumentNo =
    status === 'PENDING' ? null : resultForm.externalDocumentNo.trim() || null
  const errorCode = status === 'PENDING' || status === 'SUCCESS'
    ? null
    : resultForm.errorCode.trim() || null
  const errorMessage =
    status === 'FAILED' || status === 'REJECTED' ? resultForm.errorMessage.trim() : null
  const processedAt = status === 'PENDING' ? null : (resultForm.processedAt ?? '').trim() || null
  resultSubmitting.value = true
  try {
    const updated = await markExpenseFinanceBatchLineResult(row.id, {
      companyId: companyKey.value,
      lineStatus: status,
      externalDocumentNo,
      errorCode,
      errorMessage,
      processedAt,
      reason: resultForm.reason.trim() || null
    })
    ElMessage.success(`明细结果已回写，当前状态：${financeBatchLineStatusLabel(updated.lineStatus)}`)
    resultVisible.value = false
    if (detailVisible.value && detail.value?.id === row.id) {
      detail.value = updated
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    resultSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  addVisible.value = false
  detailVisible.value = false
  removeVisible.value = false
  resultVisible.value = false
  addSubmitting.value = false
  removeSubmitting.value = false
  removeRow.value = null
  resultSubmitting.value = false
  resultRow.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  detailId.value = ''
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  resetQueryFields()
  query.pageNum = 1
  if (value !== '') {
    void getList({ silent: true })
  }
})

onMounted(() => {
  void getList({ silent: true })
})
</script>

<template>
  <div class="fin-line-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="fin-line-page__alert"
      title="当前未解析到公司上下文：财务交接明细必须按公司隔离，请先选择公司后再查询与维护。"
    />

    <el-card shadow="never" class="fin-line-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="交接批次ID" required>
          <el-input
            v-model="query.batchId"
            clearable
            maxlength="19"
            placeholder="必填，数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="费用单ID">
          <el-input
            v-model="query.expenseId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="明细状态">
          <el-select v-model="query.lineStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in FINANCE_BATCH_LINE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="费用单号/财务单据号"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-alert
      v-if="companyKey !== ''"
      type="info"
      :closable="false"
      show-icon
      class="fin-line-page__hint"
      title="交接明细按交接批次查询：请在筛选条件中填写交接批次ID后点击查询。"
    />

    <el-card shadow="never">
      <template #header>
        <div class="fin-line-page__toolbar">
          <span class="fin-line-page__title">财务交接明细</span>
          <div class="fin-line-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openAdd">
              新增明细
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
        empty-text="暂无财务交接明细"
      >
        <el-table-column label="费用单号快照" prop="expenseNoSnapshot" min-width="160" show-overflow-tooltip />
        <el-table-column label="费用单ID" prop="expenseId" width="130" show-overflow-tooltip />
        <el-table-column label="交接金额" prop="lineAmount" width="120" align="right" />
        <el-table-column label="币种" prop="currencyCode" width="75" align="center" />
        <el-table-column label="财务系统单据号" prop="externalDocumentNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="明细状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="financeBatchLineStatusTagType(row.lineStatus)" size="small">
              {{ financeBatchLineStatusLabel(row.lineStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="错误代码" prop="errorCode" width="120" show-overflow-tooltip />
        <el-table-column label="错误说明" prop="errorMessage" min-width="180" show-overflow-tooltip />
        <el-table-column label="处理时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.processedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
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
              v-if="hasPermission(PERM.result) && financeBatchLineNextStatuses(row.lineStatus).length > 0"
              link
              type="success"
              size="small"
              @click="openResult(row)"
            >
              回写结果
            </el-button>
            <el-button
              v-if="hasPermission(PERM.remove) && (row.lineStatus ?? '').trim().toUpperCase() === 'PENDING'"
              link
              type="danger"
              size="small"
              @click="openRemove(row)"
            >
              移除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="fin-line-page__pagination">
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
      v-model="addVisible"
      title="新增财务交接明细"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div class="fin-line-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="fin-line-page__form-alert"
          title="仅 CREATED/VALIDATING/READY 批次可新增明细；费用单须同公司且处于可交接状态，明细币种须与批次及费用单一致，交接金额必须等于费用单含税金额；同一费用单不可重复交接。"
        />
        <el-form ref="addFormRef" :model="addForm" :rules="addRules" label-width="120px">
          <el-form-item label="交接批次ID" prop="batchId">
            <el-input v-model="addForm.batchId" maxlength="19" placeholder="必填，数字ID" />
          </el-form-item>
          <el-form-item label="费用单ID" prop="expenseId">
            <el-input v-model="addForm.expenseId" maxlength="19" placeholder="必填，数字ID" />
          </el-form-item>
          <el-form-item label="费用单号快照" prop="expenseNoSnapshot">
            <el-input
              v-model="addForm.expenseNoSnapshot"
              maxlength="64"
              placeholder="选填；填写时须与费用单号一致，留空取费用单号"
            />
          </el-form-item>
          <el-form-item label="交接金额" prop="lineAmount">
            <el-input
              v-model="addForm.lineAmount"
              maxlength="21"
              placeholder="必须等于费用单含税金额，大于 0，最多 6 位小数"
            />
          </el-form-item>
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="addForm.currencyCode" maxlength="3" placeholder="3 位字母，如 CNY" style="width: 160px" />
          </el-form-item>
          <el-form-item label="原因" prop="reason">
            <el-input
              v-model="addForm.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，操作原因说明"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="fin-line-page__footer">
          <el-button @click="addVisible = false">取 消</el-button>
          <el-button type="primary" :loading="addSubmitting" @click="submitAdd">新增明细</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      :model-value="removeVisible"
      title="移除财务交接明细"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleRemoveVisibleChange"
    >
      <div v-if="removeRow" class="fin-line-page__action">
        <el-alert
          type="warning"
          :closable="false"
          show-icon
          class="fin-line-page__action-alert"
          title="仅待处理(PENDING)状态明细允许移除，且批次须处于 CREATED/VALIDATING/READY 状态；移除后将同步刷新批次单据数与金额合计。"
        />
        <el-descriptions :column="2" border size="small" class="fin-line-page__action-info">
          <el-descriptions-item label="费用单号">
            {{ removeRow.expenseNoSnapshot || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="费用单ID">{{ removeRow.expenseId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="交接金额">
            {{ removeRow.lineAmount ?? '—' }} {{ removeRow.currencyCode || '' }}
          </el-descriptions-item>
          <el-descriptions-item label="明细状态">
            <el-tag :type="financeBatchLineStatusTagType(removeRow.lineStatus)" size="small">
              {{ financeBatchLineStatusLabel(removeRow.lineStatus) }}
            </el-tag>
          </el-descriptions-item>
        </el-descriptions>
        <el-form label-width="80px">
          <el-form-item label="原因">
            <el-input
              v-model="removeForm.reason"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="选填，留空使用系统默认原因"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="fin-line-page__footer">
          <el-button @click="handleRemoveVisibleChange(false)">取 消</el-button>
          <el-button type="danger" :loading="removeSubmitting" @click="submitRemove">确认移除</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="resultVisible"
      title="回写财务交接明细结果"
      width="640px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleResultVisibleChange"
    >
      <div v-if="resultRow" class="fin-line-page__action">
        <el-descriptions :column="2" border size="small" class="fin-line-page__action-info">
          <el-descriptions-item label="费用单号">
            {{ resultRow.expenseNoSnapshot || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="当前明细状态">
            <el-tag :type="financeBatchLineStatusTagType(resultRow.lineStatus)" size="small">
              {{ financeBatchLineStatusLabel(resultRow.lineStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="交接金额">
            {{ resultRow.lineAmount ?? '—' }} {{ resultRow.currencyCode || '' }}
          </el-descriptions-item>
          <el-descriptions-item label="财务系统单据号">
            {{ resultRow.externalDocumentNo || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="fin-line-page__action-alert"
          title="仅 SENDING 状态批次允许回写明细结果；SUCCESS 必须填写财务系统单据号并清空错误信息；FAILED/REJECTED 必须填写错误说明；回写为 PENDING 将清空外部单据与错误信息并重置处理时间。"
        />
        <el-form ref="resultFormRef" :model="resultForm" :rules="resultRules" label-width="120px">
          <el-form-item label="结果状态" prop="lineStatus">
            <el-select v-model="resultForm.lineStatus" style="width: 200px">
              <el-option
                v-for="item in resultStatusOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <template v-if="resultForm.lineStatus !== 'PENDING'">
            <el-form-item label="财务系统单据号" prop="externalDocumentNo">
              <el-input
                v-model="resultForm.externalDocumentNo"
                maxlength="128"
                :placeholder="resultForm.lineStatus === 'SUCCESS' ? '必填，最多 128 字符' : '选填，最多 128 字符'"
              />
            </el-form-item>
            <template v-if="resultForm.lineStatus !== 'SUCCESS'">
              <el-form-item label="错误代码" prop="errorCode">
                <el-input v-model="resultForm.errorCode" maxlength="64" placeholder="选填，最多 64 字符" />
              </el-form-item>
              <el-form-item label="错误说明" prop="errorMessage">
                <el-input
                  v-model="resultForm.errorMessage"
                  type="textarea"
                  :rows="3"
                  maxlength="2000"
                  show-word-limit
                  placeholder="必填，最多 2000 字符"
                />
              </el-form-item>
            </template>
            <el-form-item label="处理时间" prop="processedAt">
              <el-date-picker
                v-model="resultForm.processedAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填，留空取当前时间"
                style="width: 220px"
              />
            </el-form-item>
          </template>
          <el-form-item label="原因" prop="reason">
            <el-input
              v-model="resultForm.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，操作原因说明"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="fin-line-page__footer">
          <el-button @click="handleResultVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="resultSubmitting" @click="submitResult">
            回写结果
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="财务交接明细详情"
      size="640px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="fin-line-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="明细ID">{{ detail.id || '—' }}</el-descriptions-item>
          <el-descriptions-item label="交接批次ID">{{ detail.batchId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="费用单ID">{{ detail.expenseId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="费用单号快照">{{ detail.expenseNoSnapshot || '—' }}</el-descriptions-item>
          <el-descriptions-item label="交接金额">{{ detail.lineAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="明细状态">
            <el-tag :type="financeBatchLineStatusTagType(detail.lineStatus)" size="small">
              {{ financeBatchLineStatusLabel(detail.lineStatus) }}
            </el-tag>
            （{{ detail.lineStatus || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="财务系统单据号">
            {{ detail.externalDocumentNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="错误代码">{{ detail.errorCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="处理时间">{{ formatDateTime(detail.processedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="错误说明" :span="2">
            <div class="fin-line-page__pre">{{ detail.errorMessage || '—' }}</div>
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.fin-line-page__alert {
  margin-bottom: 12px;
}

.fin-line-page__filter {
  margin-bottom: 12px;
}

.fin-line-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.fin-line-page__hint {
  margin-bottom: 12px;
}

.fin-line-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.fin-line-page__title {
  font-size: 15px;
  font-weight: 600;
}

.fin-line-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.fin-line-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.fin-line-page__form {
  padding: 0 12px;
}

.fin-line-page__form-alert {
  margin-bottom: 12px;
}

.fin-line-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.fin-line-page__action-info {
  margin-bottom: 12px;
}

.fin-line-page__action-alert {
  margin-bottom: 12px;
}

.fin-line-page__detail {
  padding: 0 12px;
}

.fin-line-page__pre {
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
