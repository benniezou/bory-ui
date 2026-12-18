<script setup name="GadResourceAllocationApplication" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelAllocationApplication,
  confirmAllocationApplication,
  createAllocationApplication,
  getAllocationApplication,
  listAllocationApplications,
  reviewAllocationApplication,
  submitAllocationApplication,
  updateAllocationApplication,
  withdrawAllocationApplication
} from '@/api/gad/resource/allocation-application'
import {
  ALLOCATION_APPLICATION_STATUS_OPTIONS,
  ALLOCATION_APPLICATION_TYPE_OPTIONS,
  ALLOCATION_CANCELLABLE_STATUSES,
  ALLOCATION_EDITABLE_STATUSES,
  ALLOCATION_REVIEW_RESULT_OPTIONS,
  ALLOCATION_TARGET_TYPE_OPTIONS,
  allocationApplicationStatusLabel,
  allocationApplicationStatusTagType,
  allocationApplicationTypeLabel,
  allocationLineStatusLabel,
  allocationLineStatusTagType,
  allocationReviewResultLabel,
  allocationTargetTypeLabel,
  type AllocationApplicationLinePayload,
  type AllocationApplicationUpsertPayload,
  type AllocationApplicationVO,
  type AllocationReviewLineDecision,
  type AllocationReviewPayload,
  type AllocationReviewResult
} from '@/types/gad/resource/allocation-application'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 资源分配申请页（菜单组件 gad/resource/allocation-application/index）。
 *
 * - 列表按公司上下文展示分配申请单，支持类型、目标类型、状态、申请人、关键字筛选；
 * - 新增/编辑仅草稿与退回状态可用，多明细行按资源维度填写申请数量；
 * - 流程动作：提交（申请人、草稿/退回）、审核（待审批，可选择逐行批准数量）、确认（已审批，
 *   多部门目标必须指定部门清单）、撤回（申请人、已提交）、取消（草稿/已提交/退回/已审批/已驳回）；
 * - 详情抽屉展示申请单全部字段与明细行快照。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:alloc-app:list',
  query: 'gad:resource:alloc-app:query',
  add: 'gad:resource:alloc-app:add',
  edit: 'gad:resource:alloc-app:edit',
  submit: 'gad:resource:alloc-app:submit',
  review: 'gad:resource:alloc-app:review',
  confirm: 'gad:resource:alloc-app:confirm',
  withdraw: 'gad:resource:alloc-app:withdraw',
  cancel: 'gad:resource:alloc-app:cancel'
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

function isPositiveId(text: string): boolean {
  return /^[1-9]\d*$/.test(text)
}

function canEditRow(row: AllocationApplicationVO): boolean {
  return row.status !== null && row.status !== undefined && ALLOCATION_EDITABLE_STATUSES.includes(row.status)
}

function canCancelRow(row: AllocationApplicationVO): boolean {
  return row.status !== null && row.status !== undefined && ALLOCATION_CANCELLABLE_STATUSES.includes(row.status)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<AllocationApplicationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  applicationType: '',
  targetType: '',
  status: '',
  applicantId: '',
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
    const result = await listAllocationApplications({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      applicationType: query.applicationType.trim() || undefined,
      targetType: query.targetType.trim() || undefined,
      status: query.status.trim() || undefined,
      applicantId: query.applicantId.trim() || undefined,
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
  const applicantId = query.applicantId.trim()
  if (applicantId !== '' && !isPositiveId(applicantId)) {
    ElMessage.warning('申请人ID必须为正整数')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.applicationType = ''
  query.targetType = ''
  query.status = ''
  query.applicantId = ''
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

// ---------------------------------------------------------------- 新建 / 编辑

interface LineFormState {
  resourceId: string
  requestedQty: number
  remark: string
}

interface ApplicationFormState {
  applicationType: string
  applicantDeptId: string
  targetType: string
  targetDeptId: string
  targetEmployeeId: string
  targetLocationId: string
  purpose: string
  expectedStartAt: string
  expectedEndAt: string
  remark: string
  lines: LineFormState[]
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const saving = ref(false)
const currentId = ref('')

const form = reactive<ApplicationFormState>({
  applicationType: 'LONG_TERM',
  applicantDeptId: '',
  targetType: 'COMPANY',
  targetDeptId: '',
  targetEmployeeId: '',
  targetLocationId: '',
  purpose: '',
  expectedStartAt: '',
  expectedEndAt: '',
  remark: '',
  lines: []
})

let formRequestSeq = 0

function newLineForm(): LineFormState {
  return { resourceId: '', requestedQty: 1, remark: '' }
}

function resetForm(): void {
  form.applicationType = 'LONG_TERM'
  form.applicantDeptId = ''
  form.targetType = 'COMPANY'
  form.targetDeptId = ''
  form.targetEmployeeId = ''
  form.targetLocationId = ''
  form.purpose = ''
  form.expectedStartAt = ''
  form.expectedEndAt = ''
  form.remark = ''
  form.lines = []
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增资源分配申请权限')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  resetForm()
  form.lines.push(newLineForm())
  formMode.value = 'create'
  currentId.value = ''
  formVisible.value = true
}

function addLine(): void {
  form.lines.push(newLineForm())
}

function removeLine(index: number): void {
  form.lines.splice(index, 1)
}

function applyDetailToForm(detail: AllocationApplicationVO): void {
  form.applicationType = detail.applicationType ?? 'LONG_TERM'
  form.applicantDeptId = detail.applicantDeptId ?? ''
  form.targetType = detail.targetType ?? 'COMPANY'
  form.targetDeptId = detail.targetDeptId ?? ''
  form.targetEmployeeId = detail.targetEmployeeId ?? ''
  form.targetLocationId = detail.targetLocationId ?? ''
  form.purpose = detail.purpose ?? ''
  form.expectedStartAt = detail.expectedStartAt ?? ''
  form.expectedEndAt = detail.expectedEndAt ?? ''
  form.remark = detail.remark ?? ''
  const detailLines = detail.lines ?? []
  form.lines = detailLines.map((line) => ({
    resourceId: line.resourceId ?? '',
    requestedQty: line.requestedQty ?? 1,
    remark: line.remark ?? ''
  }))
}

async function openEdit(row: AllocationApplicationVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资源分配申请权限')
    return
  }
  if (!canEditRow(row)) {
    ElMessage.warning('仅草稿或已退回状态的申请单可编辑')
    return
  }
  resetForm()
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getAllocationApplication(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    applyDetailToForm(detail)
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    formRequestSeq += 1
    formLoading.value = false
  }
}

function validateForm(): string | null {
  if (!['LONG_TERM', 'TEMPORARY'].includes(form.applicationType)) return '请选择合法的申请类型'
  const applicantDeptId = form.applicantDeptId.trim()
  if (applicantDeptId !== '' && !isPositiveId(applicantDeptId)) return '申请部门ID必须为正整数'
  if (!['COMPANY', 'DEPARTMENT', 'PERSON', 'PUBLIC_AREA', 'MULTI_DEPARTMENT'].includes(form.targetType)) {
    return '请选择合法的目标类型'
  }
  const targetDeptId = form.targetDeptId.trim()
  const targetEmployeeId = form.targetEmployeeId.trim()
  const targetLocationId = form.targetLocationId.trim()
  if (targetDeptId !== '' && !isPositiveId(targetDeptId)) return '目标部门必须为正整数'
  if (targetEmployeeId !== '' && !isPositiveId(targetEmployeeId)) return '目标人员ID必须为正整数'
  if (targetLocationId !== '' && !isPositiveId(targetLocationId)) return '目标地点ID必须为正整数'
  if (form.targetType === 'PERSON' && targetEmployeeId === '') return '人员目标必须填写目标人员ID'
  if (form.targetType === 'DEPARTMENT' && targetDeptId === '') return '部门目标必须填写目标部门'
  if (form.targetType === 'PUBLIC_AREA' && targetLocationId === '') return '公共区域目标必须填写目标地点ID'
  const purpose = form.purpose.trim()
  if (purpose === '') return '请输入申请用途'
  if (purpose.length > 1000) return '申请用途长度不能超过 1000 个字符'
  const expectedStartAt = form.expectedStartAt.trim()
  if (expectedStartAt === '') return '请选择期望开始时间'
  const expectedEndAt = form.expectedEndAt.trim()
  if (expectedEndAt !== '' && expectedEndAt <= expectedStartAt) {
    return '期望结束时间必须晚于期望开始时间'
  }
  if (form.remark.trim().length > 500) return '备注长度不能超过 500 个字符'
  for (let i = 0; i < form.lines.length; i += 1) {
    const line = form.lines[i]
    const resourceId = line.resourceId.trim()
    if (resourceId === '') return `第 ${i + 1} 行明细必须填写资源ID`
    if (!isPositiveId(resourceId)) return `第 ${i + 1} 行明细资源ID必须为正整数`
    if (!Number.isInteger(line.requestedQty) || line.requestedQty < 1) {
      return `第 ${i + 1} 行明细申请数量必须为正整数`
    }
    if (line.remark.trim().length > 500) return `第 ${i + 1} 行明细备注长度不能超过 500 个字符`
  }
  return null
}

function buildUpsertPayload(): AllocationApplicationUpsertPayload {
  const lines: AllocationApplicationLinePayload[] = form.lines.map((line: LineFormState) => ({
    resourceId: line.resourceId.trim(),
    requestedQty: line.requestedQty,
    remark: line.remark.trim() === '' ? null : line.remark.trim()
  }))
  const targetType = form.targetType
  return {
    companyId: companyKey.value,
    applicationType: form.applicationType,
    applicantDeptId: form.applicantDeptId.trim() === '' ? null : form.applicantDeptId.trim(),
    targetType,
    targetDeptId: targetType === 'DEPARTMENT' ? form.targetDeptId.trim() : null,
    targetEmployeeId: targetType === 'PERSON' ? form.targetEmployeeId.trim() : null,
    targetLocationId: targetType === 'PUBLIC_AREA' ? form.targetLocationId.trim() : null,
    purpose: form.purpose.trim(),
    expectedStartAt: form.expectedStartAt.trim(),
    expectedEndAt: form.expectedEndAt.trim() === '' ? null : form.expectedEndAt.trim(),
    remark: form.remark.trim() === '' ? null : form.remark.trim(),
    lines
  }
}

async function handleSubmit(): Promise<void> {
  if (saving.value) return
  const message = validateForm()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const payload = buildUpsertPayload()
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createAllocationApplication(payload)
      ElMessage.success('资源分配申请创建成功')
    } else {
      await updateAllocationApplication(currentId.value, payload)
      ElMessage.success('资源分配申请更新成功')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<AllocationApplicationVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getAllocationApplication(id, companyKey.value)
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

function openDetail(row: AllocationApplicationVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源分配申请详情的权限')
    return
  }
  detail.value = null
  detailVisible.value = true
  void loadDetail(row.id)
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 提交

const submitActing = ref('')

async function handleSubmitAction(row: AllocationApplicationVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交资源分配申请的权限')
    return
  }
  if (!canEditRow(row)) {
    ElMessage.warning('仅草稿或已退回状态的申请单可提交')
    return
  }
  if (submitActing.value !== '') return
  try {
    await ElMessageBox.confirm(
      `确认提交申请单「${row.applicationNo || row.id}」吗？`,
      '提交资源分配申请',
      { type: 'warning', confirmButtonText: '确认提交', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  submitActing.value = row.id
  try {
    await submitAllocationApplication(row.id, companyKey.value)
    ElMessage.success('资源分配申请提交成功')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitActing.value = ''
  }
}

// ---------------------------------------------------------------- 审核

interface ReviewDecisionState {
  lineId: string
  lineNo: number | null
  resourceId: string
  resourceName: string
  requestedQty: number
  approvedQty: number
}

const reviewVisible = ref(false)
const reviewLoading = ref(false)
const reviewSaving = ref(false)
const reviewRow = ref<AllocationApplicationVO | null>(null)
const reviewDecisions = ref<ReviewDecisionState[]>([])
const reviewForm = reactive({
  reviewResult: 'APPROVED' as AllocationReviewResult,
  reviewComment: ''
})

let reviewRequestSeq = 0

async function openReview(row: AllocationApplicationVO): Promise<void> {
  if (!hasPermission(PERM.review)) {
    ElMessage.warning('当前用户没有审核资源分配申请的权限')
    return
  }
  if (row.status !== 'SUBMITTED') {
    ElMessage.warning('仅已提交状态的申请单可审核')
    return
  }
  reviewRow.value = row
  reviewDecisions.value = []
  reviewForm.reviewResult = 'APPROVED'
  reviewForm.reviewComment = ''
  reviewVisible.value = true
  const seq = reviewRequestSeq + 1
  reviewRequestSeq = seq
  reviewLoading.value = true
  try {
    const detailResult = await getAllocationApplication(row.id, companyKey.value)
    if (seq !== reviewRequestSeq) return
    reviewRow.value = detailResult
    const lines = detailResult.lines ?? []
    reviewDecisions.value = lines.map((line) => ({
      lineId: line.id,
      lineNo: line.lineNo ?? null,
      resourceId: line.resourceId ?? '',
      resourceName: line.resourceNameSnapshot ?? '',
      requestedQty: line.requestedQty ?? 1,
      approvedQty: line.requestedQty ?? 1
    }))
  } catch (error) {
    if (seq !== reviewRequestSeq) return
    ElMessage.error(errorMessage(error))
    reviewVisible.value = false
  } finally {
    if (seq === reviewRequestSeq) reviewLoading.value = false
  }
}

function handleReviewVisibleChange(value: boolean): void {
  reviewVisible.value = value
  if (!value) {
    reviewRequestSeq += 1
    reviewLoading.value = false
    reviewSaving.value = false
    reviewRow.value = null
    reviewDecisions.value = []
  }
}

async function handleReviewSubmit(): Promise<void> {
  if (reviewSaving.value) return
  const row = reviewRow.value
  if (row === null) return
  if (!['APPROVED', 'REJECTED', 'RETURNED'].includes(reviewForm.reviewResult)) {
    ElMessage.warning('请选择审核结果')
    return
  }
  const reviewComment = reviewForm.reviewComment.trim()
  if (reviewComment.length > 1000) {
    ElMessage.warning('审核意见长度不能超过 1000 个字符')
    return
  }
  let lineDecisions: AllocationReviewLineDecision[] | undefined = undefined
  if (reviewForm.reviewResult === 'APPROVED') {
    lineDecisions = []
    for (const decision of reviewDecisions.value) {
      const approvedQty = decision.approvedQty
      if (!Number.isInteger(approvedQty) || approvedQty < 1) {
        ElMessage.warning('批准数量必须为正整数')
        return
      }
      if (approvedQty > decision.requestedQty) {
        ElMessage.warning(`批准数量不能超过申请数量（行 ${decision.lineNo ?? decision.resourceId}）`)
        return
      }
      lineDecisions.push({ lineId: decision.lineId, approvedQty })
    }
  }
  const payload: AllocationReviewPayload = {
    reviewResult: reviewForm.reviewResult,
    reviewComment: reviewComment === '' ? null : reviewComment,
    lineDecisions
  }
  reviewSaving.value = true
  try {
    await reviewAllocationApplication(row.id, payload, companyKey.value)
    ElMessage.success('资源分配申请审核成功')
    reviewVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reviewSaving.value = false
  }
}

// ---------------------------------------------------------------- 确认

const confirmVisible = ref(false)
const confirmSaving = ref(false)
const confirmRow = ref<AllocationApplicationVO | null>(null)
const confirmDeptIds = ref<string[]>([])
const confirmDeptKeys = ref<string[]>([])
let confirmDeptKeySeq = 0

function nextConfirmDeptKey(): string {
  confirmDeptKeySeq += 1
  return `dept-${confirmDeptKeySeq}`
}

function openConfirm(row: AllocationApplicationVO): void {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认资源分配申请的权限')
    return
  }
  if (row.status !== 'APPROVED') {
    ElMessage.warning('仅已审批状态的申请单可确认')
    return
  }
  confirmRow.value = row
  if (row.targetType === 'MULTI_DEPARTMENT') {
    confirmDeptIds.value = ['']
    confirmDeptKeys.value = [nextConfirmDeptKey()]
  } else {
    confirmDeptIds.value = []
    confirmDeptKeys.value = []
  }
  confirmVisible.value = true
}

function handleConfirmVisibleChange(value: boolean): void {
  confirmVisible.value = value
  if (!value) {
    confirmSaving.value = false
    confirmRow.value = null
    confirmDeptIds.value = []
    confirmDeptKeys.value = []
  }
}

function addConfirmDept(): void {
  confirmDeptIds.value.push('')
  confirmDeptKeys.value.push(nextConfirmDeptKey())
}

function removeConfirmDept(index: number): void {
  confirmDeptIds.value.splice(index, 1)
  confirmDeptKeys.value.splice(index, 1)
}

async function handleConfirmSubmit(): Promise<void> {
  if (confirmSaving.value) return
  const row = confirmRow.value
  if (row === null) return
  let targetDeptIds: string[] | undefined = undefined
  if (row.targetType === 'MULTI_DEPARTMENT') {
    if (confirmDeptIds.value.length === 0) {
      ElMessage.warning('多部门目标必须至少填写一个目标部门')
      return
    }
    const normalized: string[] = []
    for (let i = 0; i < confirmDeptIds.value.length; i += 1) {
      const deptId = confirmDeptIds.value[i].trim()
      if (deptId === '') {
        ElMessage.warning(`第 ${i + 1} 个目标部门不能为空`)
        return
      }
      if (!isPositiveId(deptId)) {
        ElMessage.warning(`第 ${i + 1} 个目标部门必须为正整数`)
        return
      }
      if (!normalized.includes(deptId)) normalized.push(deptId)
    }
    targetDeptIds = normalized
  }
  confirmSaving.value = true
  try {
    await confirmAllocationApplication(
      row.id,
      targetDeptIds === undefined ? null : { targetDeptIds },
      companyKey.value
    )
    ElMessage.success('资源分配申请确认成功')
    confirmVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    confirmSaving.value = false
  }
}

// ---------------------------------------------------------------- 撤回 / 取消

const actionVisible = ref(false)
const actionSaving = ref(false)
const actionMode = ref<'withdraw' | 'cancel'>('withdraw')
const actionRow = ref<AllocationApplicationVO | null>(null)
const actionForm = reactive({
  changeReason: ''
})

function actionLabel(mode: 'withdraw' | 'cancel'): string {
  return mode === 'withdraw' ? '撤回' : '取消'
}

function openAction(row: AllocationApplicationVO, mode: 'withdraw' | 'cancel'): void {
  if (mode === 'withdraw') {
    if (!hasPermission(PERM.withdraw)) {
      ElMessage.warning('当前用户没有撤回资源分配申请的权限')
      return
    }
    if (row.status !== 'SUBMITTED') {
      ElMessage.warning('仅已提交状态的申请单可撤回')
      return
    }
  } else {
    if (!hasPermission(PERM.cancel)) {
      ElMessage.warning('当前用户没有取消资源分配申请的权限')
      return
    }
    if (!canCancelRow(row)) {
      ElMessage.warning('当前状态不支持取消申请')
      return
    }
  }
  actionRow.value = row
  actionMode.value = mode
  actionForm.changeReason = ''
  actionVisible.value = true
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionSaving.value = false
    actionRow.value = null
  }
}

async function handleActionSubmit(): Promise<void> {
  if (actionSaving.value) return
  const row = actionRow.value
  if (row === null) return
  const reason = actionForm.changeReason.trim()
  if (reason.length > 1000) {
    ElMessage.warning('变更原因长度不能超过 1000 个字符')
    return
  }
  actionSaving.value = true
  try {
    const payload = reason === '' ? null : { changeReason: reason }
    if (actionMode.value === 'withdraw') {
      await withdrawAllocationApplication(row.id, payload, companyKey.value)
    } else {
      await cancelAllocationApplication(row.id, payload, companyKey.value)
    }
    ElMessage.success(`资源分配申请${actionLabel(actionMode.value)}成功`)
    actionVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSaving.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formRequestSeq += 1
  formVisible.value = false
  formLoading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  reviewRequestSeq += 1
  reviewVisible.value = false
  reviewLoading.value = false
  reviewRow.value = null
  reviewDecisions.value = []
  confirmVisible.value = false
  actionVisible.value = false
  submitActing.value = ''
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="alloc-app-page app-container">

    <el-card shadow="never" class="alloc-app-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="申请类型">
          <el-select v-model="query.applicationType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in ALLOCATION_APPLICATION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="目标类型">
          <el-select v-model="query.targetType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in ALLOCATION_TARGET_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in ALLOCATION_APPLICATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="申请人">
          <GadRefInput v-model="query.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" style="width: 130px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="1000"
            placeholder="申请单号/用途"
            style="width: 160px"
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
        <div class="alloc-app-page__toolbar">
          <span class="alloc-app-page__title">资源分配申请</span>
          <div class="alloc-app-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增申请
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
        empty-text="暂无资源分配申请"
      >
        <el-table-column label="申请单号" prop="applicationNo" min-width="150" show-overflow-tooltip />
        <el-table-column label="申请类型" width="100" align="center">
          <template #default="{ row }">{{ allocationApplicationTypeLabel(row.applicationType) }}</template>
        </el-table-column>
        <el-table-column label="申请人" prop="applicantId" min-width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.applicantId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="目标类型" width="100" align="center">
          <template #default="{ row }">{{ allocationTargetTypeLabel(row.targetType) }}</template>
        </el-table-column>
        <el-table-column label="申请用途" prop="purpose" min-width="170" show-overflow-tooltip />
        <el-table-column label="期望开始" width="165">
          <template #default="{ row }">{{ formatDateTime(row.expectedStartAt) }}</template>
        </el-table-column>
        <el-table-column label="期望结束" width="165">
          <template #default="{ row }">{{ formatDateTime(row.expectedEndAt) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="allocationApplicationStatusTagType(row.status)" size="small">
              {{ allocationApplicationStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.submittedAt) }}</template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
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
              v-if="hasPermission(PERM.edit) && canEditRow(row)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.submit) && canEditRow(row)"
              link
              type="success"
              size="small"
              :loading="submitActing === row.id"
              @click="handleSubmitAction(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.review) && row.status === 'SUBMITTED'"
              link
              type="warning"
              size="small"
              @click="openReview(row)"
            >
              审核
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.status === 'APPROVED'"
              link
              type="success"
              size="small"
              @click="openConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.withdraw) && row.status === 'SUBMITTED'"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'withdraw')"
            >
              撤回
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && canCancelRow(row)"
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

      <div class="alloc-app-page__pagination">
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
      :model-value="formVisible"
      :title="formMode === 'create' ? '新增资源分配申请' : '编辑资源分配申请'"
      width="860px"
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form v-loading="formLoading" label-width="110px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="申请类型" required>
              <el-select v-model="form.applicationType" placeholder="请选择申请类型" style="width: 100%">
                <el-option
                  v-for="item in ALLOCATION_APPLICATION_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="申请部门">
              <GadRefInput v-model="form.applicantDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择申请部门" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="目标类型" required>
          <el-radio-group v-model="form.targetType">
            <el-radio
              v-for="item in ALLOCATION_TARGET_TYPE_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.targetType === 'DEPARTMENT'" label="目标部门" required>
          <GadRefInput v-model="form.targetDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择目标部门" />
        </el-form-item>
        <el-form-item v-if="form.targetType === 'PERSON'" label="目标人员" required>
          <GadRefInput v-model="form.targetEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择目标人员" />
        </el-form-item>
        <el-form-item v-if="form.targetType === 'PUBLIC_AREA'" label="目标地点" required>
          <GadRefInput v-model="form.targetLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择目标地点" />
        </el-form-item>
        <el-alert
          v-if="form.targetType === 'MULTI_DEPARTMENT'"
          type="info"
          :closable="false"
          show-icon
          class="alloc-app-page__form-tip"
          title="多部门目标的具体部门清单在确认环节填写。"
        />
        <el-form-item label="申请用途" required>
          <el-input
            v-model="form.purpose"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="必填，最多 1000 个字符"
          />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="期望开始" required>
              <el-date-picker
                v-model="form.expectedStartAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="请选择开始时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="期望结束">
              <el-date-picker
                v-model="form.expectedEndAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填，需晚于开始时间"
                clearable
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填，最多 500 个字符"
          />
        </el-form-item>

        <el-form-item label="申请明细">
          <div class="alloc-app-page__lines">
            <div class="alloc-app-page__lines-actions">
              <el-button size="small" @click="addLine">添加明细行</el-button>
              <span class="alloc-app-page__lines-hint">提交申请前至少需要 1 条明细行</span>
            </div>
            <el-table :data="form.lines" border size="small" empty-text="暂无明细行">
              <el-table-column label="#" width="50" align="center">
                <template #default="{ $index }">{{ $index + 1 }}</template>
              </el-table-column>
              <el-table-column label="资源ID" min-width="150">
                <template #default="{ row }">
                  <el-input v-model="row.resourceId" clearable maxlength="19" placeholder="正整数ID" />
                </template>
              </el-table-column>
              <el-table-column label="申请数量" width="140">
                <template #default="{ row }">
                  <el-input-number v-model="row.requestedQty" :min="1" :precision="0" controls-position="right" style="width: 110px" />
                </template>
              </el-table-column>
              <el-table-column label="行备注" min-width="180">
                <template #default="{ row }">
                  <el-input v-model="row.remark" clearable maxlength="500" placeholder="选填，最多 500 个字符" />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="80" align="center">
                <template #default="{ $index }">
                  <el-button link type="danger" size="small" @click="removeLine($index)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleFormVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">
          {{ formMode === 'create' ? '创建' : '保存' }}
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="资源分配申请详情"
      size="900px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="申请单号">{{ detail.applicationNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="申请类型">{{ allocationApplicationTypeLabel(detail.applicationType) }}</el-descriptions-item>
            <el-descriptions-item label="申请人"><GadRefLabel kind="person" :value="detail.applicantId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="申请部门"><GadRefLabel kind="department" :value="detail.applicantDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="目标类型">{{ allocationTargetTypeLabel(detail.targetType) }}</el-descriptions-item>
            <el-descriptions-item label="目标部门"><GadRefLabel kind="department" :value="detail.targetDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="目标人员"><GadRefLabel kind="employee" :value="detail.targetEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="目标地点"><GadRefLabel kind="location" :value="detail.targetLocationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="申请用途" :span="2">{{ detail.purpose || '—' }}</el-descriptions-item>
            <el-descriptions-item label="期望开始">{{ formatDateTime(detail.expectedStartAt) }}</el-descriptions-item>
            <el-descriptions-item label="期望结束">{{ formatDateTime(detail.expectedEndAt) }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="allocationApplicationStatusTagType(detail.status)" size="small">
                {{ allocationApplicationStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="提交时间">{{ formatDateTime(detail.submittedAt) }}</el-descriptions-item>
            <el-descriptions-item label="审核人"><GadRefLabel kind="person" :value="detail.reviewerId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="审核时间">{{ formatDateTime(detail.reviewedAt) }}</el-descriptions-item>
            <el-descriptions-item label="审核结果">{{ allocationReviewResultLabel(detail.reviewResult) }}</el-descriptions-item>
            <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
            <el-descriptions-item label="审核意见" :span="2">{{ detail.reviewComment || '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          </el-descriptions>

          <div class="alloc-app-page__section-title">申请明细行</div>
          <el-table :data="detail.lines ?? []" border stripe size="small" empty-text="暂无明细行">
            <el-table-column label="行号" width="60" align="center">
              <template #default="{ row }">{{ row.lineNo ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="资源ID" prop="resourceId" min-width="100" show-overflow-tooltip />
            <el-table-column label="资源编码" prop="resourceCodeSnapshot" min-width="120" show-overflow-tooltip />
            <el-table-column label="资源名称" prop="resourceNameSnapshot" min-width="130" show-overflow-tooltip />
            <el-table-column label="管理模式" prop="managementMode" width="100" show-overflow-tooltip />
            <el-table-column label="申请数量" width="85" align="right">
              <template #default="{ row }">{{ row.requestedQty ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="批准数量" width="85" align="right">
              <template #default="{ row }">{{ row.approvedQty ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="行状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag :type="allocationLineStatusTagType(row.lineStatus)" size="small">
                  {{ allocationLineStatusLabel(row.lineStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="当前资源状态" prop="currentStatusSnapshot" width="110" show-overflow-tooltip />
            <el-table-column label="当前地点" prop="currentLocationSnapshot" width="110" show-overflow-tooltip />
            <el-table-column label="备注" prop="remark" min-width="120" show-overflow-tooltip />
          </el-table>
        </template>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      :model-value="reviewVisible"
      title="审核资源分配申请"
      width="860px"
      :close-on-click-modal="false"
      @update:model-value="handleReviewVisibleChange"
    >
      <div v-loading="reviewLoading">
        <el-form label-width="100px">
          <el-form-item label="申请单号">{{ reviewRow?.applicationNo || reviewRow?.id || '—' }}</el-form-item>
          <el-form-item label="申请用途">{{ reviewRow?.purpose || '—' }}</el-form-item>
          <el-form-item label="审核结果" required>
            <el-radio-group v-model="reviewForm.reviewResult">
              <el-radio
                v-for="item in ALLOCATION_REVIEW_RESULT_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="审核意见">
            <el-input
              v-model="reviewForm.reviewComment"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填，最多 1000 个字符"
            />
          </el-form-item>
          <el-form-item v-if="reviewForm.reviewResult === 'APPROVED'" label="逐行批准数量">
            <el-table :data="reviewDecisions" border size="small" empty-text="暂无明细行">
              <el-table-column label="行号" width="60" align="center">
                <template #default="{ row }">{{ row.lineNo ?? '—' }}</template>
              </el-table-column>
              <el-table-column label="资源ID" prop="resourceId" min-width="100" show-overflow-tooltip />
              <el-table-column label="资源名称" prop="resourceName" min-width="140" show-overflow-tooltip />
              <el-table-column label="申请数量" width="90" align="right">
                <template #default="{ row }">{{ row.requestedQty }}</template>
              </el-table-column>
              <el-table-column label="批准数量" width="150">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.approvedQty"
                    :min="1"
                    :max="row.requestedQty"
                    :precision="0"
                    controls-position="right"
                    style="width: 120px"
                  />
                </template>
              </el-table-column>
            </el-table>
          </el-form-item>
          <el-alert
            v-else
            type="info"
            :closable="false"
            show-icon
            title="仅审核通过（APPROVED）时可指定逐行批准数量；驳回或退回将按整单处理明细行。"
          />
        </el-form>
      </div>
      <template #footer>
        <el-button @click="handleReviewVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="reviewSaving" @click="handleReviewSubmit">提交审核</el-button>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="confirmVisible"
      title="确认资源分配申请"
      width="600px"
      :close-on-click-modal="false"
      @update:model-value="handleConfirmVisibleChange"
    >
      <el-form label-width="110px">
        <el-form-item label="申请单号">{{ confirmRow?.applicationNo || confirmRow?.id || '—' }}</el-form-item>
        <el-form-item label="目标类型">{{ allocationTargetTypeLabel(confirmRow?.targetType) }}</el-form-item>
        <el-form-item label="目标部门"><GadRefLabel kind="department" :value="confirmRow?.targetDeptId" :company-id="companyKey" /></el-form-item>
        <el-form-item label="目标人员"><GadRefLabel kind="employee" :value="confirmRow?.targetEmployeeId" :company-id="companyKey" /></el-form-item>
        <el-form-item label="目标地点"><GadRefLabel kind="location" :value="confirmRow?.targetLocationId" :company-id="companyKey" /></el-form-item>
        <el-form-item v-if="confirmRow?.targetType === 'MULTI_DEPARTMENT'" label="目标部门清单" required>
          <div class="alloc-app-page__dept-list">
            <div v-for="(item, index) in confirmDeptIds" :key="confirmDeptKeys[index]" class="alloc-app-page__dept-row">
              <GadRefInput
                v-model="confirmDeptIds[index]"
                kind="department"
                :company-id="companyKey"
                clearable
                placeholder="请选择目标部门"
                style="width: 260px"
              />
              <el-button link type="danger" size="small" @click="removeConfirmDept(index)">删除</el-button>
            </div>
            <el-button size="small" @click="addConfirmDept">添加目标部门</el-button>
          </div>
        </el-form-item>
        <el-alert
          v-if="confirmRow?.targetType !== 'MULTI_DEPARTMENT'"
          type="info"
          :closable="false"
          show-icon
          title="确认后将按明细行生成生效分配记录，并将资源置为使用中/已分配。"
        />
      </el-form>
      <template #footer>
        <el-button @click="handleConfirmVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="confirmSaving" @click="handleConfirmSubmit">确认分配</el-button>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="actionVisible"
      :title="`${actionLabel(actionMode)}资源分配申请`"
      width="520px"
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="申请单号">{{ actionRow?.applicationNo || '—' }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="allocationApplicationStatusTagType(actionRow?.status)" size="small">
            {{ allocationApplicationStatusLabel(actionRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="actionForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            :placeholder="`选填，请输入${actionLabel(actionMode)}原因`"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleActionVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="actionSaving" @click="handleActionSubmit">
          确认{{ actionLabel(actionMode) }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.alloc-app-page__alert {
  margin-bottom: 12px;
}

.alloc-app-page__filter {
  margin-bottom: 12px;
}

.alloc-app-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.alloc-app-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.alloc-app-page__title {
  font-weight: 600;
}

.alloc-app-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.alloc-app-page__section-title {
  margin: 16px 0 8px;
  font-weight: 600;
}

.alloc-app-page__form-tip {
  margin-bottom: 12px;
}

.alloc-app-page__lines {
  width: 100%;
}

.alloc-app-page__lines-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.alloc-app-page__lines-hint {
  font-size: 12px;
  color: #909399;
}

.alloc-app-page__dept-list {
  width: 100%;
}

.alloc-app-page__dept-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
</style>
