<script setup name="GadResourceLoan" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelLoan,
  confirmLoan,
  createLoan,
  getLoan,
  listLoans,
  overdueLoan,
  rejectLoan,
  returnLoan,
  submitLoan,
  updateLoan
} from '@/api/gad/resource/loan'
import {
  LOAN_CANCELLABLE_STATUSES,
  LOAN_OVERDUEABLE_STATUSES,
  LOAN_RETURNABLE_STATUSES,
  LOAN_STATUS_OPTIONS,
  loanLineStatusLabel,
  loanLineStatusTagType,
  loanStatusLabel,
  loanStatusTagType,
  type ResourceLoanLinePayload,
  type ResourceLoanLineVO,
  type ResourceLoanQuery,
  type ResourceLoanReturnLinePayload,
  type ResourceLoanStatus,
  type ResourceLoanUpsertPayload,
  type ResourceLoanVO
} from '@/types/gad/resource/loan'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-03 办公资源借用申请、确认、驳回、归还、逾期与取消流程页。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:loan:list',
  query: 'gad:resource:loan:query',
  add: 'gad:resource:loan:add',
  edit: 'gad:resource:loan:edit',
  submit: 'gad:resource:loan:submit',
  confirm: 'gad:resource:loan:confirm',
  reject: 'gad:resource:loan:reject',
  return: 'gad:resource:loan:return',
  overdue: 'gad:resource:loan:overdue',
  cancel: 'gad:resource:loan:cancel'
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

function isCancel(error: unknown): boolean {
  return error === 'cancel' || error === 'close'
}

function isPositiveId(value: string): boolean {
  return /^[1-9]\d*$/.test(value)
}

function textOrDash(value?: string | number | null): string {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}

function toNumberOrUndefined(value?: string | number | null): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

function normalizeDateTime(value?: string | null): string {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 19)
}

function dateTimeToMillis(value: string): number {
  return new Date(value.replace(' ', 'T')).getTime()
}

async function confirmAction(message: string, title: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    return true
  } catch (error) {
    if (!isCancel(error)) ElMessage.error(errorMessage(error))
    return false
  }
}

async function promptReason(title: string, label: string, maxLen: number): Promise<string | null> {
  try {
    const result = await ElMessageBox.prompt(`请输入${label}`, title, {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputType: 'textarea',
      inputPlaceholder: `请输入${label}（不超过 ${maxLen} 个字符）`,
      inputValidator: (value: string) => {
        const text = (value ?? '').trim()
        if (text === '') return `${label}不能为空`
        if (text.length > maxLen) return `${label}不能超过 ${maxLen} 个字符`
        return true
      }
    })
    return result.value.trim()
  } catch (error) {
    if (!isCancel(error)) ElMessage.error(errorMessage(error))
    return null
  }
}

async function promptOptionalReason(title: string, label: string, maxLen: number): Promise<string | null> {
  try {
    const result = await ElMessageBox.prompt(`请输入${label}（选填）`, title, {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputType: 'textarea',
      inputPlaceholder: `选填，不超过 ${maxLen} 个字符`,
      inputValidator: (value: string) => {
        const text = (value ?? '').trim()
        if (text.length > maxLen) return `${label}不能超过 ${maxLen} 个字符`
        return true
      }
    })
    return result.value.trim()
  } catch (error) {
    if (!isCancel(error)) ElMessage.error(errorMessage(error))
    return null
  }
}

const loading = ref(false)
const actionBusy = ref(false)
const rows = ref<ResourceLoanVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  borrowerId: '',
  status: '' as ResourceLoanStatus | '',
  keyword: ''
})

let listRequestSeq = 0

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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const params: ResourceLoanQuery = {
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      borrowerId: query.borrowerId.trim() || undefined,
      status: query.status || undefined,
      keyword: query.keyword.trim() || undefined
    }
    const result = await listLoans(params)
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
  query.borrowerId = ''
  query.status = ''
  query.keyword = ''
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

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ResourceLoanVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getLoan(detailId.value, companyKey.value)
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

async function openDetail(row: ResourceLoanVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源借用详情的权限')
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

function refreshAfterAction(rowId?: string): void {
  void getList()
  if (detailVisible.value && (rowId === undefined || detailId.value === rowId)) {
    void loadDetail()
  }
}

interface LoanLineForm {
  resourceId: string
  allocationId: string
  loanQty: number | undefined
  conditionBefore: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formLoading = ref(false)
const formSaving = ref(false)
let formDetailSeq = 0

const form = reactive({
  borrowerDeptId: '',
  loanPurpose: '',
  expectedReturnAt: '',
  remark: '',
  ruleVersion: undefined as number | undefined
})

const formLines = ref<LoanLineForm[]>([])

function emptyLine(): LoanLineForm {
  return { resourceId: '', allocationId: '', loanQty: 1, conditionBefore: '' }
}

function resetForm(): void {
  form.borrowerDeptId = ''
  form.loanPurpose = ''
  form.expectedReturnAt = ''
  form.remark = ''
  form.ruleVersion = undefined
  formLines.value = []
}

function fillForm(detailValue: ResourceLoanVO): void {
  form.borrowerDeptId = detailValue.borrowerDeptId ?? ''
  form.loanPurpose = detailValue.loanPurpose ?? ''
  form.expectedReturnAt = normalizeDateTime(detailValue.expectedReturnAt)
  form.remark = detailValue.remark ?? ''
  form.ruleVersion = detailValue.ruleVersion === null || detailValue.ruleVersion === undefined
    ? undefined : detailValue.ruleVersion
  formLines.value = (detailValue.lines ?? []).map((line: ResourceLoanLineVO): LoanLineForm => ({
    resourceId: line.resourceId ?? '',
    allocationId: line.allocationId ?? '',
    loanQty: toNumberOrUndefined(line.loanQty),
    conditionBefore: line.conditionBefore ?? ''
  }))
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增借用申请权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetForm()
  formLines.value = [emptyLine()]
  formVisible.value = true
}

async function openEdit(row: ResourceLoanVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑借用申请权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的借用单可编辑')
    return
  }
  formMode.value = 'edit'
  editingId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = formDetailSeq + 1
  formDetailSeq = seq
  formLoading.value = true
  try {
    const result = await getLoan(row.id, companyKey.value)
    if (seq !== formDetailSeq) return
    fillForm(result)
  } catch (error) {
    if (seq !== formDetailSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formDetailSeq) formLoading.value = false
  }
}

function handleFormClosed(): void {
  formDetailSeq += 1
  formLoading.value = false
}

function addFormLine(): void {
  formLines.value.push(emptyLine())
}

function removeFormLine(index: number): void {
  formLines.value.splice(index, 1)
}

async function saveForm(): Promise<void> {
  if (formSaving.value) return
  const borrowerDeptId = form.borrowerDeptId.trim()
  if (borrowerDeptId !== '' && !isPositiveId(borrowerDeptId)) {
    ElMessage.warning('借用部门ID必须为正整数')
    return
  }
  const loanPurpose = form.loanPurpose.trim()
  if (loanPurpose === '') {
    ElMessage.warning('请输入借用用途')
    return
  }
  if (loanPurpose.length > 1000) {
    ElMessage.warning('借用用途不能超过 1000 个字符')
    return
  }
  const expectedReturnAt = form.expectedReturnAt.trim()
  if (expectedReturnAt === '') {
    ElMessage.warning('请选择预计归还时间')
    return
  }
  if (Number.isNaN(dateTimeToMillis(expectedReturnAt)) || dateTimeToMillis(expectedReturnAt) <= Date.now()) {
    ElMessage.warning('预计归还时间必须晚于当前时间')
    return
  }
  const remark = form.remark.trim()
  if (remark.length > 500) {
    ElMessage.warning('备注不能超过 500 个字符')
    return
  }
  const lines: ResourceLoanLinePayload[] = []
  const resourceIds = new Set<string>()
  for (const [index, line] of formLines.value.entries()) {
    const resourceId = line.resourceId.trim()
    if (!isPositiveId(resourceId)) {
      ElMessage.warning(`第 ${index + 1} 行资源ID必须为正整数`)
      return
    }
    if (resourceIds.has(resourceId)) {
      ElMessage.warning(`借用明细资源ID重复：${resourceId}`)
      return
    }
    resourceIds.add(resourceId)
    const allocationId = line.allocationId.trim()
    if (allocationId !== '' && !isPositiveId(allocationId)) {
      ElMessage.warning(`第 ${index + 1} 行分配记录ID必须为正整数`)
      return
    }
    if (line.loanQty !== undefined && line.loanQty <= 0) {
      ElMessage.warning(`第 ${index + 1} 行借用数量必须大于 0`)
      return
    }
    const conditionBefore = line.conditionBefore.trim()
    if (conditionBefore.length > 1000) {
      ElMessage.warning(`第 ${index + 1} 行借前状况不能超过 1000 个字符`)
      return
    }
    lines.push({
      resourceId,
      allocationId: allocationId === '' ? null : allocationId,
      loanQty: line.loanQty === undefined ? null : line.loanQty,
      conditionBefore: conditionBefore === '' ? null : conditionBefore
    })
  }
  const payload: ResourceLoanUpsertPayload = {
    companyId: companyKey.value,
    borrowerDeptId: borrowerDeptId === '' ? null : borrowerDeptId,
    loanPurpose,
    expectedReturnAt,
    remark: remark === '' ? null : remark,
    ruleVersion: form.ruleVersion === undefined ? null : form.ruleVersion,
    lines
  }
  formSaving.value = true
  try {
    if (formMode.value === 'edit') {
      await updateLoan(editingId.value, payload)
      ElMessage.success('借用单已更新')
    } else {
      await createLoan(payload)
      ElMessage.success('借用单已创建')
    }
    formVisible.value = false
    refreshAfterAction()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSaving.value = false
  }
}

async function handleSubmit(row: ResourceLoanVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交借用申请权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的借用单可提交')
    return
  }
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    const full = await getLoan(row.id, companyKey.value)
    if ((full.lines ?? []).length === 0) {
      ElMessage.warning('请先维护至少一条借用明细后再提交')
      return
    }
    if (!(await confirmAction(`确认提交借用单 ${row.loanNo} ？提交后不可再编辑。`, '提交借用'))) return
    await submitLoan(row.id, companyKey.value)
    ElMessage.success('借用单已提交')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleConfirm(row: ResourceLoanVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认借用权限')
    return
  }
  if (row.status !== 'SUBMITTED') {
    ElMessage.warning('仅已提交状态的借用单可确认')
    return
  }
  if (!(await confirmAction(`确认借用单 ${row.loanNo} ？确认后资源将进入借用中状态。`, '确认借用'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await confirmLoan(row.id, companyKey.value)
    ElMessage.success('借用单已确认')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleReject(row: ResourceLoanVO): Promise<void> {
  if (!hasPermission(PERM.reject)) {
    ElMessage.warning('当前用户没有驳回借用申请权限')
    return
  }
  if (row.status !== 'SUBMITTED') {
    ElMessage.warning('仅已提交状态的借用单可驳回')
    return
  }
  const reason = await promptReason(`驳回借用 - ${row.loanNo}`, '驳回原因', 500)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await rejectLoan(row.id, companyKey.value, reason)
    ElMessage.success('借用单已驳回')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

interface ReturnLineForm {
  lineId: string
  lineNo: number | null
  resourceId: string
  loanQty: string | null
  returnedQty: string | null
  remaining: number
  returnQty: number | undefined
  conditionAfter: string
}

const returnVisible = ref(false)
const returnLoading = ref(false)
const returnSaving = ref(false)
const returnTarget = ref<ResourceLoanVO | null>(null)
const returnLines = ref<ReturnLineForm[]>([])
let returnRequestSeq = 0

async function openReturn(row: ResourceLoanVO): Promise<void> {
  if (!hasPermission(PERM.return)) {
    ElMessage.warning('当前用户没有归还资源权限')
    return
  }
  if (!LOAN_RETURNABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('仅借用中、部分归还或已逾期状态的借用单可归还')
    return
  }
  returnTarget.value = row
  returnLines.value = []
  returnVisible.value = true
  const seq = returnRequestSeq + 1
  returnRequestSeq = seq
  returnLoading.value = true
  try {
    const result = await getLoan(row.id, companyKey.value)
    if (seq !== returnRequestSeq) return
    returnTarget.value = result
    returnLines.value = (result.lines ?? [])
      .map((line: ResourceLoanLineVO): ReturnLineForm => {
        const loanQty = Number(line.loanQty ?? 0)
        const returnedQty = Number(line.returnedQty ?? 0)
        const remainingValue = loanQty - returnedQty
        const remaining = remainingValue > 0 ? remainingValue : 0
        return {
          lineId: line.id,
          lineNo: line.lineNo,
          resourceId: line.resourceId,
          loanQty: line.loanQty,
          returnedQty: line.returnedQty,
          remaining,
          returnQty: remaining > 0 ? remaining : undefined,
          conditionAfter: ''
        }
      })
      .filter((item: ReturnLineForm) => item.remaining > 0)
  } catch (error) {
    if (seq !== returnRequestSeq) return
    ElMessage.error(errorMessage(error))
    returnVisible.value = false
  } finally {
    if (seq === returnRequestSeq) returnLoading.value = false
  }
}

function handleReturnClosed(): void {
  returnRequestSeq += 1
  returnLoading.value = false
  returnTarget.value = null
  returnLines.value = []
}

async function saveReturn(): Promise<void> {
  const target = returnTarget.value
  if (target === null || returnSaving.value) return
  if (returnLines.value.length === 0) {
    ElMessage.warning('当前借用单没有可归还的明细')
    return
  }
  const payloadLines: ResourceLoanReturnLinePayload[] = []
  for (const [index, line] of returnLines.value.entries()) {
    const label = `第 ${line.lineNo ?? index + 1} 行`
    if (line.returnQty === undefined || line.returnQty <= 0) continue
    if (line.returnQty > line.remaining) {
      ElMessage.warning(`${label}归还数量不能超过剩余可还数量 ${line.remaining}`)
      return
    }
    const conditionAfter = line.conditionAfter.trim()
    if (conditionAfter.length > 1000) {
      ElMessage.warning(`${label}归还后状况不能超过 1000 个字符`)
      return
    }
    payloadLines.push({
      lineId: line.lineId,
      returnQty: line.returnQty,
      conditionAfter: conditionAfter === '' ? null : conditionAfter
    })
  }
  if (payloadLines.length === 0) {
    ElMessage.warning('请至少为一行填写大于 0 的归还数量')
    return
  }
  returnSaving.value = true
  try {
    await returnLoan(target.id, companyKey.value, payloadLines)
    ElMessage.success('资源归还已登记')
    returnVisible.value = false
    refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    returnSaving.value = false
  }
}

async function handleOverdue(row: ResourceLoanVO): Promise<void> {
  if (!hasPermission(PERM.overdue)) {
    ElMessage.warning('当前用户没有标记借用逾期权限')
    return
  }
  if (!LOAN_OVERDUEABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('仅借用中或部分归还状态的借用单可标记逾期')
    return
  }
  if (row.expectedReturnAt) {
    const expected = dateTimeToMillis(row.expectedReturnAt)
    if (!Number.isNaN(expected) && expected > Date.now()) {
      ElMessage.warning('预计归还时间尚未到期，无法标记逾期')
      return
    }
  }
  if (!(await confirmAction(`确认将借用单 ${row.loanNo} 标记为逾期？`, '标记逾期'))) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await overdueLoan(row.id, companyKey.value)
    ElMessage.success('借用单已标记逾期')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

async function handleCancel(row: ResourceLoanVO): Promise<void> {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消借用单权限')
    return
  }
  if (!LOAN_CANCELLABLE_STATUSES.includes(row.status)) {
    ElMessage.warning('当前状态不允许取消')
    return
  }
  const reason = await promptOptionalReason(`取消借用 - ${row.loanNo}`, '取消原因', 500)
  if (reason === null) return
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await cancelLoan(row.id, companyKey.value, reason)
    ElMessage.success('借用单已取消')
    refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    refreshAfterAction(row.id)
  } finally {
    actionBusy.value = false
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  returnVisible.value = false
  detailVisible.value = false
  formDetailSeq += 1
  returnRequestSeq += 1
  detailRequestSeq += 1
  formLoading.value = false
  returnLoading.value = false
  detailLoading.value = false
  detail.value = null
  returnTarget.value = null
  returnLines.value = []
  query.pageNum = 1
  rows.value = []
  total.value = 0
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="loan-page app-container">

    <el-card shadow="never" class="loan-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="借用人">
          <GadRefInput v-model="query.borrowerId" kind="user" :company-id="companyKey" clearable placeholder="请选择借用人" style="width: 160px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in LOAN_STATUS_OPTIONS"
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
            placeholder="借用单号/用途"
            style="width: 190px"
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
        <div class="loan-page__toolbar">
          <span class="loan-page__title">资源借用</span>
          <div class="loan-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增借用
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
        empty-text="暂无资源借用单"
      >
        <el-table-column label="借用单号" prop="loanNo" min-width="165" show-overflow-tooltip />
        <el-table-column label="借用人" min-width="95">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.borrowerId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="借用部门" min-width="95">
          <template #default="{ row }">
            <GadRefLabel kind="department" :value="row.borrowerDeptId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="借用用途" prop="loanPurpose" min-width="180" show-overflow-tooltip />
        <el-table-column label="预计归还时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.expectedReturnAt) }}
          </template>
        </el-table-column>
        <el-table-column label="实际归还时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actualReturnAt) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="loanStatusTagType(row.status)" size="small">
              {{ loanStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.submittedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="确认人" min-width="95">
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="确认时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.confirmedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="300" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit) && row.status === 'DRAFT'"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.submit) && row.status === 'DRAFT'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleSubmit(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.status === 'SUBMITTED'"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="handleConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reject) && row.status === 'SUBMITTED'"
              link
              type="danger"
              size="small"
              :disabled="actionBusy"
              @click="handleReject(row)"
            >
              驳回
            </el-button>
            <el-button
              v-if="hasPermission(PERM.return) && LOAN_RETURNABLE_STATUSES.includes(row.status)"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="openReturn(row)"
            >
              归还
            </el-button>
            <el-button
              v-if="hasPermission(PERM.overdue) && LOAN_OVERDUEABLE_STATUSES.includes(row.status)"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="handleOverdue(row)"
            >
              标记逾期
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && LOAN_CANCELLABLE_STATUSES.includes(row.status)"
              link
              type="danger"
              size="small"
              :disabled="actionBusy"
              @click="handleCancel(row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="loan-page__pagination">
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

    <el-dialog
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑资源借用' : '新增资源借用'"
      width="1000px"
      top="5vh"
      :close-on-click-modal="false"
      @closed="handleFormClosed"
    >
      <el-form :model="form" label-width="120px" v-loading="formLoading">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="借用部门">
              <GadRefInput v-model="form.borrowerDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择借用部门" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="预计归还时间" required>
              <el-date-picker
                v-model="form.expectedReturnAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="必须晚于当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="借用用途" required>
              <el-input
                v-model="form.loanPurpose"
                type="textarea"
                :rows="2"
                maxlength="1000"
                show-word-limit
                placeholder="请输入借用用途（不超过 1000 个字符）"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input
                v-model="form.remark"
                type="textarea"
                :rows="2"
                maxlength="500"
                show-word-limit
                placeholder="选填，不超过 500 个字符"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="借用明细">
          <div class="loan-page__lines">
            <div class="loan-page__lines-actions">
              <el-button type="primary" plain size="small" @click="addFormLine">添加明细</el-button>
              <span class="loan-page__hint">
                提交借用单前至少需要一条借用明细；同一借用单内资源不可重复，借用数量留空默认为 1。
              </span>
            </div>
            <el-table :data="formLines" border size="small" empty-text="暂无借用明细">
              <el-table-column label="行号" width="66" align="center">
                <template #default="{ $index }">
                  {{ $index + 1 }}
                </template>
              </el-table-column>
              <el-table-column label="资源ID" min-width="140">
                <template #default="{ row }">
                  <el-input v-model="row.resourceId" maxlength="19" placeholder="资源档案数字ID" />
                </template>
              </el-table-column>
              <el-table-column label="分配记录ID（选填）" min-width="150">
                <template #default="{ row }">
                  <GadRefInput v-model="row.allocationId" kind="location" :company-id="companyKey" clearable placeholder="请选择分配记录ID（选填）" />
                </template>
              </el-table-column>
              <el-table-column label="借用数量" min-width="130">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.loanQty"
                    :min="0"
                    :controls="false"
                    placeholder="留空默认 1"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="借前状况" min-width="180">
                <template #default="{ row }">
                  <el-input v-model="row.conditionBefore" maxlength="1000" placeholder="选填" />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="76" align="center">
                <template #default="{ $index }">
                  <el-button link type="danger" size="small" @click="removeFormLine($index)">
                    删除
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="loan-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSaving" @click="saveForm">
            {{ formMode === 'edit' ? '保存修改' : '新增借用' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="returnVisible"
      title="归还资源"
      width="960px"
      top="6vh"
      :close-on-click-modal="false"
      @closed="handleReturnClosed"
    >
      <div v-loading="returnLoading">
        <el-descriptions :column="2" border class="loan-page__return-head">
          <el-descriptions-item label="借用单号">{{ textOrDash(returnTarget?.loanNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="loanStatusTagType(returnTarget?.status)" size="small">
              {{ loanStatusLabel(returnTarget?.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="借用人"><GadRefLabel kind="person" :value="returnTarget?.borrowerId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="预计归还时间">
            {{ formatDateTime(returnTarget?.expectedReturnAt) }}
          </el-descriptions-item>
        </el-descriptions>

        <el-alert
          v-if="!returnLoading && returnLines.length === 0"
          type="info"
          :closable="false"
          show-icon
          class="loan-page__dialog-alert"
          title="当前借用单没有剩余可归还的明细。"
        />

        <el-table :data="returnLines" border size="small" empty-text="暂无可归还明细">
          <el-table-column label="行号" width="66" align="center">
            <template #default="{ row }">
              {{ textOrDash(row.lineNo) }}
            </template>
          </el-table-column>
          <el-table-column label="资源ID" min-width="110" show-overflow-tooltip>
            <template #default="{ row }">
              {{ textOrDash(row.resourceId) }}
            </template>
          </el-table-column>
          <el-table-column label="借用数量" width="90" align="right">
            <template #default="{ row }">
              {{ textOrDash(row.loanQty) }}
            </template>
          </el-table-column>
          <el-table-column label="已归还" width="90" align="right">
            <template #default="{ row }">
              {{ textOrDash(row.returnedQty) }}
            </template>
          </el-table-column>
          <el-table-column label="剩余可还" width="90" align="right">
            <template #default="{ row }">
              {{ row.remaining }}
            </template>
          </el-table-column>
          <el-table-column label="本次归还数量" min-width="150">
            <template #default="{ row }">
              <el-input-number
                v-model="row.returnQty"
                :min="0"
                :max="row.remaining"
                :controls="false"
                placeholder="大于 0 才参与归还"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="归还后状况" min-width="200">
            <template #default="{ row }">
              <el-input v-model="row.conditionAfter" maxlength="1000" placeholder="选填，不超过 1000 个字符" />
            </template>
          </el-table-column>
        </el-table>
        <p class="loan-page__hint loan-page__return-hint">
          仅本次归还数量大于 0 的明细参与归还；归还数量不得超过剩余可还数量；全部明细归还完毕后借用单变为已归还，否则为部分归还。
        </p>
      </div>
      <template #footer>
        <div class="loan-page__footer">
          <el-button @click="returnVisible = false">取 消</el-button>
          <el-button
            type="primary"
            :loading="returnSaving"
            :disabled="returnLoading || returnLines.length === 0"
            @click="saveReturn"
          >
            确认归还
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="detailVisible" title="资源借用详情" size="900px" @closed="handleDetailClosed">
      <div v-loading="detailLoading" class="loan-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="借用单号">{{ textOrDash(detail.loanNo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="loanStatusTagType(detail.status)" size="small">
              {{ loanStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="借用人"><GadRefLabel kind="person" :value="detail.borrowerId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="借用部门"><GadRefLabel kind="department" :value="detail.borrowerDeptId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="预计归还时间">{{ formatDateTime(detail.expectedReturnAt) }}</el-descriptions-item>
          <el-descriptions-item label="实际归还时间">{{ formatDateTime(detail.actualReturnAt) }}</el-descriptions-item>
          <el-descriptions-item label="借用用途" :span="2">
            {{ textOrDash(detail.loanPurpose) }}
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">
            {{ textOrDash(detail.remark) }}
          </el-descriptions-item>
          <el-descriptions-item label="提交时间">{{ formatDateTime(detail.submittedAt) }}</el-descriptions-item>
          <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="归还确认人"><GadRefLabel kind="person" :value="detail.returnConfirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="归还确认时间">{{ formatDateTime(detail.returnConfirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="规则版本">{{ textOrDash(detail.ruleVersion) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <div class="loan-page__detail-title">借用明细</div>
          <el-table :data="detail.lines ?? []" border size="small" empty-text="暂无借用明细">
            <el-table-column label="行号" width="66" align="center">
              <template #default="{ row }">
                {{ textOrDash(row.lineNo) }}
              </template>
            </el-table-column>
            <el-table-column label="资源ID" min-width="110" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.resourceId) }}
              </template>
            </el-table-column>
            <el-table-column label="分配记录ID" min-width="110" show-overflow-tooltip>
              <template #default="{ row }">
                <GadRefLabel kind="location" :value="row.allocationId" :company-id="companyKey" />
              </template>
            </el-table-column>
            <el-table-column label="借用数量" width="90" align="right">
              <template #default="{ row }">
                {{ textOrDash(row.loanQty) }}
              </template>
            </el-table-column>
            <el-table-column label="已归还数量" width="100" align="right">
              <template #default="{ row }">
                {{ textOrDash(row.returnedQty) }}
              </template>
            </el-table-column>
            <el-table-column label="行状态" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="loanLineStatusTagType(row.lineStatus)" size="small">
                  {{ loanLineStatusLabel(row.lineStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="借前状况" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.conditionBefore) }}
              </template>
            </el-table-column>
            <el-table-column label="归还后状况" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">
                {{ textOrDash(row.conditionAfter) }}
              </template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.loan-page__alert {
  margin-bottom: 12px;
}

.loan-page__filter {
  margin-bottom: 12px;
}

.loan-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.loan-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.loan-page__title {
  font-size: 15px;
  font-weight: 600;
}

.loan-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.loan-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.loan-page__hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.loan-page__lines {
  width: 100%;
}

.loan-page__lines-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.loan-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.loan-page__dialog-alert {
  margin: 10px 0;
}

.loan-page__return-head {
  margin-bottom: 12px;
}

.loan-page__return-hint {
  margin-top: 8px;
}

.loan-page__detail-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
}
</style>
