<script setup name="GadVisitorException" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  createException,
  getException,
  listExceptions,
  processException,
  resolveException,
  verifyException
} from '@/api/gad/visitor/exception'
import {
  confirmRestriction,
  createRestriction,
  extendRestriction,
  getRestriction,
  listRestrictions,
  rejectRestriction,
  revokeRestriction
} from '@/api/gad/visitor/restriction'
import type {
  VisitorExceptionSeverity,
  VisitorExceptionStatus,
  VisitorExceptionVO
} from '@/types/gad/visitor/exception'
import {
  EXCEPTION_SEVERITY_LABELS,
  EXCEPTION_STATUS_LABELS
} from '@/types/gad/visitor/exception'
import type {
  RestrictionReasonCode,
  RestrictionStatus,
  RestrictionType,
  VisitorRestrictionReviewVO,
  VisitorRestrictionVO
} from '@/types/gad/visitor/restriction'
import {
  RESTRICTION_REASON_CODE_LABELS,
  RESTRICTION_REVIEW_ACTION_LABELS,
  RESTRICTION_REVIEW_RESULT_LABELS,
  RESTRICTION_STATUS_LABELS,
  RESTRICTION_TYPE_LABELS
} from '@/types/gad/visitor/restriction'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime, type TagType } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05 访客管理 - 异常与限制名单页（菜单目录 exception）。
 *
 * 两个页签（与后端 `/gad/visitor/exception`、`/gad/visitor/restriction` 合同一致）：
 * - 异常事件：登记、处理（OPEN）、解决（OPEN/PROCESSING）、关闭验证（RESOLVED），动作带 version；
 * - 限制名单：申请（需由提出人以外的审批人复核确认）、复核确认/驳回（PENDING）、
 *   撤销（PENDING/ACTIVE，原因必填）、延期（ACTIVE，带 version）。
 *
 * 按钮显隐 = 记录状态 + 权限码 v-if，后端状态机强校验，动作失败原样透出后端中文提示。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  exceptionList: 'gad:visitor:exception:list',
  exceptionAdd: 'gad:visitor:exception:add',
  exceptionProcess: 'gad:visitor:exception:process',
  exceptionResolve: 'gad:visitor:exception:resolve',
  exceptionVerify: 'gad:visitor:exception:verify',
  restrictionQuery: 'gad:visitor:restriction:query',
  restrictionAdd: 'gad:visitor:restriction:add',
  restrictionConfirm: 'gad:visitor:restriction:confirm',
  restrictionReject: 'gad:visitor:restriction:reject',
  restrictionRevoke: 'gad:visitor:restriction:revoke',
  restrictionExtend: 'gad:visitor:restriction:extend'
} as const

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function textOrDash(value?: string | null): string {
  const text = (value ?? '').toString().trim()
  return text === '' ? '—' : text
}

// ---------------------------------------------------------------- 枚举文案 / 标签色

function exceptionSeverityLabel(severity?: string): string {
  if (!severity) return '—'
  return EXCEPTION_SEVERITY_LABELS[severity as VisitorExceptionSeverity] ?? severity
}

function exceptionSeverityTagType(severity?: string): TagType {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'danger'
  if (severity === 'MEDIUM') return 'warning'
  return 'info'
}

function exceptionStatusLabel(status?: string): string {
  if (!status) return '—'
  return EXCEPTION_STATUS_LABELS[status as VisitorExceptionStatus] ?? status
}

function exceptionStatusTagType(status?: string): TagType {
  if (status === 'OPEN') return 'danger'
  if (status === 'PROCESSING') return 'warning'
  if (status === 'RESOLVED') return 'success'
  return 'info'
}

function restrictionTypeLabel(type?: string): string {
  if (!type) return '—'
  return RESTRICTION_TYPE_LABELS[type as RestrictionType] ?? type
}

function restrictionTypeTagType(type?: string): TagType {
  if (type === 'DENY') return 'danger'
  if (type === 'REVIEW') return 'warning'
  return 'info'
}

function restrictionReasonCodeLabel(code?: string): string {
  if (!code) return '—'
  return RESTRICTION_REASON_CODE_LABELS[code as RestrictionReasonCode] ?? code
}

function restrictionStatusLabel(status?: string): string {
  if (!status) return '—'
  return RESTRICTION_STATUS_LABELS[status as RestrictionStatus] ?? status
}

function restrictionStatusTagType(status?: string): TagType {
  if (status === 'PENDING') return 'warning'
  if (status === 'ACTIVE') return 'danger'
  return 'info'
}

function reviewActionLabel(action?: string): string {
  if (!action) return '—'
  return RESTRICTION_REVIEW_ACTION_LABELS[action as keyof typeof RESTRICTION_REVIEW_ACTION_LABELS] ?? action
}

function reviewResultLabel(result?: string): string {
  if (!result) return '—'
  return RESTRICTION_REVIEW_RESULT_LABELS[result as keyof typeof RESTRICTION_REVIEW_RESULT_LABELS] ?? result
}

// ---------------------------------------------------------------- 页签

type TabKey = 'exception' | 'restriction'

function initialTab(): TabKey {
  if (checkPermi([PERM.exceptionList])) return 'exception'
  if (checkPermi([PERM.restrictionQuery])) return 'restriction'
  return 'exception'
}

const activeTab = ref<TabKey>(initialTab())

// ================================================================ Tab1 异常事件

const exceptionLoading = ref(false)
const exceptionRows = ref<VisitorExceptionVO[]>([])
const exceptionTotal = ref(0)
let exceptionRequestSeq = 0

const exceptionQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  exceptionType: '',
  severity: '' as VisitorExceptionSeverity | '',
  status: '' as VisitorExceptionStatus | '',
  dateRange: null as [string, string] | null
})

async function getExceptionList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询异常事件')
    return
  }
  if (!checkPermi([PERM.exceptionList])) {
    ElMessage.warning('当前用户没有异常事件查询权限')
    return
  }
  const seq = exceptionRequestSeq + 1
  exceptionRequestSeq = seq
  exceptionLoading.value = true
  try {
    const result = await listExceptions({
      companyId: companyKey.value,
      pageNum: exceptionQuery.pageNum,
      pageSize: exceptionQuery.pageSize,
      keyword: exceptionQuery.keyword.trim() || undefined,
      exceptionType: exceptionQuery.exceptionType.trim() || undefined,
      severity: exceptionQuery.severity || undefined,
      status: exceptionQuery.status || undefined,
      dateFrom: exceptionQuery.dateRange?.[0],
      dateTo: exceptionQuery.dateRange?.[1]
    })
    if (seq !== exceptionRequestSeq) return
    exceptionRows.value = result.rows
    exceptionTotal.value = result.total
  } catch (error) {
    if (seq !== exceptionRequestSeq) return
    exceptionRows.value = []
    exceptionTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === exceptionRequestSeq) exceptionLoading.value = false
  }
}

function handleExceptionQuery(): void {
  exceptionQuery.pageNum = 1
  void getExceptionList()
}

function resetExceptionQuery(): void {
  exceptionQuery.keyword = ''
  exceptionQuery.exceptionType = ''
  exceptionQuery.severity = ''
  exceptionQuery.status = ''
  exceptionQuery.dateRange = null
  exceptionQuery.pageNum = 1
  void getExceptionList()
}

function handleExceptionSizeChange(size: number): void {
  exceptionQuery.pageSize = size
  exceptionQuery.pageNum = 1
  void getExceptionList()
}

function handleExceptionCurrentChange(page: number): void {
  exceptionQuery.pageNum = page
  void getExceptionList()
}

// ---------------------------------------------------------------- 登记异常对话框

const exDialogVisible = ref(false)
const exSaving = ref(false)
const exFormRef = ref<FormInstance>()

const exForm = reactive({
  visitorId: '',
  appointmentId: '',
  checkinId: '',
  exceptionType: '',
  severity: 'MEDIUM' as VisitorExceptionSeverity,
  description: '',
  occurredAt: '',
  assignedTo: '',
  remark: ''
})

const exRules = reactive<FormRules>({
  exceptionType: [{ required: true, message: '请输入异常类型', trigger: 'blur' }],
  severity: [{ required: true, message: '请选择异常级别', trigger: 'change' }],
  description: [{ required: true, message: '请填写异常描述', trigger: 'blur' }]
})

function openExceptionCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法登记异常')
    return
  }
  Object.assign(exForm, {
    visitorId: '',
    appointmentId: '',
    checkinId: '',
    exceptionType: '',
    severity: 'MEDIUM' as VisitorExceptionSeverity,
    description: '',
    occurredAt: '',
    assignedTo: '',
    remark: ''
  })
  exDialogVisible.value = true
  void nextTick(() => {
    exFormRef.value?.clearValidate()
  })
}

async function handleExceptionSave(): Promise<void> {
  if (exSaving.value) return
  const formEl = exFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  exSaving.value = true
  try {
    await createException({
      companyId: companyKey.value,
      visitorId: exForm.visitorId.trim() || undefined,
      appointmentId: exForm.appointmentId.trim() || undefined,
      checkinId: exForm.checkinId.trim() || undefined,
      exceptionType: exForm.exceptionType.trim(),
      severity: exForm.severity,
      description: exForm.description.trim(),
      occurredAt: exForm.occurredAt || undefined,
      assignedTo: exForm.assignedTo.trim() || undefined,
      remark: exForm.remark.trim() || undefined
    })
    ElMessage.success('异常事件已登记')
    exDialogVisible.value = false
    await getExceptionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    exSaving.value = false
  }
}

// ---------------------------------------------------------------- 处理异常对话框

const processVisible = ref(false)
const processSaving = ref(false)
const processTarget = ref<VisitorExceptionVO | null>(null)
const processForm = reactive({
  assignedTo: ''
})

function openProcess(row: VisitorExceptionVO): void {
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  processTarget.value = row
  processForm.assignedTo = row.assignedTo ?? ''
  processVisible.value = true
}

async function handleProcessSave(): Promise<void> {
  if (processSaving.value) return
  const target = processTarget.value
  if (!target) return
  const version = target.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  processSaving.value = true
  try {
    await processException(target.id, {
      companyId: companyKey.value,
      version,
      assignedTo: processForm.assignedTo.trim() || undefined
    })
    ElMessage.success('异常事件已进入处理')
    processVisible.value = false
    await getExceptionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    processSaving.value = false
  }
}

// ---------------------------------------------------------------- 解决异常对话框

const resolveVisible = ref(false)
const resolveSaving = ref(false)
const resolveTarget = ref<VisitorExceptionVO | null>(null)
const resolveFormRef = ref<FormInstance>()
const resolveForm = reactive({
  resolution: ''
})

const resolveRules = reactive<FormRules>({
  resolution: [
    { required: true, message: '请填写解决说明', trigger: 'blur' },
    { max: 2000, message: '解决说明不能超过 2000 字', trigger: 'blur' }
  ]
})

function openResolve(row: VisitorExceptionVO): void {
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  resolveTarget.value = row
  resolveForm.resolution = ''
  resolveVisible.value = true
  void nextTick(() => {
    resolveFormRef.value?.clearValidate()
  })
}

async function handleResolveSave(): Promise<void> {
  if (resolveSaving.value) return
  const target = resolveTarget.value
  if (!target) return
  const version = target.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  const formEl = resolveFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  resolveSaving.value = true
  try {
    await resolveException(target.id, {
      companyId: companyKey.value,
      version,
      resolution: resolveForm.resolution.trim()
    })
    ElMessage.success('异常事件已解决')
    resolveVisible.value = false
    await getExceptionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    resolveSaving.value = false
  }
}

// ---------------------------------------------------------------- 关闭验证对话框

const exVerifyVisible = ref(false)
const exVerifySaving = ref(false)
const exVerifyTarget = ref<VisitorExceptionVO | null>(null)
const exVerifyForm = reactive({
  comment: ''
})

function openExceptionVerify(row: VisitorExceptionVO): void {
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  exVerifyTarget.value = row
  exVerifyForm.comment = ''
  exVerifyVisible.value = true
}

async function handleExceptionVerify(): Promise<void> {
  if (exVerifySaving.value) return
  const target = exVerifyTarget.value
  if (!target) return
  const version = target.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  exVerifySaving.value = true
  try {
    await verifyException(target.id, {
      companyId: companyKey.value,
      version,
      comment: exVerifyForm.comment.trim() || undefined
    })
    ElMessage.success('异常事件已关闭')
    exVerifyVisible.value = false
    await getExceptionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    exVerifySaving.value = false
  }
}

// ---------------------------------------------------------------- 异常详情抽屉

const exDetailVisible = ref(false)
const exDetailLoading = ref(false)
const exDetail = ref<VisitorExceptionVO | null>(null)
let exDetailSeq = 0

async function openExceptionDetail(id: string): Promise<void> {
  exDetail.value = null
  exDetailVisible.value = true
  const seq = exDetailSeq + 1
  exDetailSeq = seq
  exDetailLoading.value = true
  try {
    const loaded = await getException(id, companyKey.value)
    if (seq !== exDetailSeq) return
    exDetail.value = loaded
  } catch (error) {
    if (seq !== exDetailSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === exDetailSeq) exDetailLoading.value = false
  }
}

// ================================================================ Tab2 限制名单

const restrictionLoading = ref(false)
const restrictionRows = ref<VisitorRestrictionVO[]>([])
const restrictionTotal = ref(0)
const restrictionBusy = ref(false)
let restrictionRequestSeq = 0

const restrictionQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  restrictionType: '' as RestrictionType | '',
  status: '' as RestrictionStatus | ''
})

async function getRestrictionList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询限制名单')
    return
  }
  if (!checkPermi([PERM.restrictionQuery])) {
    ElMessage.warning('当前用户没有限制名单查询权限')
    return
  }
  const seq = restrictionRequestSeq + 1
  restrictionRequestSeq = seq
  restrictionLoading.value = true
  try {
    const result = await listRestrictions({
      companyId: companyKey.value,
      pageNum: restrictionQuery.pageNum,
      pageSize: restrictionQuery.pageSize,
      keyword: restrictionQuery.keyword.trim() || undefined,
      restrictionType: restrictionQuery.restrictionType || undefined,
      status: restrictionQuery.status || undefined
    })
    if (seq !== restrictionRequestSeq) return
    restrictionRows.value = result.rows
    restrictionTotal.value = result.total
  } catch (error) {
    if (seq !== restrictionRequestSeq) return
    restrictionRows.value = []
    restrictionTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === restrictionRequestSeq) restrictionLoading.value = false
  }
}

function handleRestrictionQuery(): void {
  restrictionQuery.pageNum = 1
  void getRestrictionList()
}

function resetRestrictionQuery(): void {
  restrictionQuery.keyword = ''
  restrictionQuery.restrictionType = ''
  restrictionQuery.status = ''
  restrictionQuery.pageNum = 1
  void getRestrictionList()
}

function handleRestrictionSizeChange(size: number): void {
  restrictionQuery.pageSize = size
  restrictionQuery.pageNum = 1
  void getRestrictionList()
}

function handleRestrictionCurrentChange(page: number): void {
  restrictionQuery.pageNum = page
  void getRestrictionList()
}

// ---------------------------------------------------------------- 申请限制对话框

const rsDialogVisible = ref(false)
const rsSaving = ref(false)
const rsFormRef = ref<FormInstance>()

const rsForm = reactive({
  visitorId: '',
  restrictionType: 'DENY' as RestrictionType,
  reasonCode: 'OTHER' as RestrictionReasonCode,
  restrictionReason: '',
  evidenceRef: '',
  sourceExceptionId: '',
  effectiveFrom: '',
  effectiveTo: ''
})

const rsRules = reactive<FormRules>({
  visitorId: [{ required: true, message: '请输入访客档案 ID', trigger: 'blur' }],
  restrictionType: [{ required: true, message: '请选择限制类型', trigger: 'change' }],
  reasonCode: [{ required: true, message: '请选择限制依据编码', trigger: 'change' }],
  restrictionReason: [{ required: true, message: '请填写限制原因', trigger: 'blur' }],
  evidenceRef: [
    { required: true, message: '请填写限制依据', trigger: 'blur' },
    { max: 500, message: '限制依据不能超过 500 字', trigger: 'blur' }
  ]
})

function openRestrictionCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法申请限制')
    return
  }
  Object.assign(rsForm, {
    visitorId: '',
    restrictionType: 'DENY' as RestrictionType,
    reasonCode: 'OTHER' as RestrictionReasonCode,
    restrictionReason: '',
    evidenceRef: '',
    sourceExceptionId: '',
    effectiveFrom: '',
    effectiveTo: ''
  })
  rsDialogVisible.value = true
  void nextTick(() => {
    rsFormRef.value?.clearValidate()
  })
}

async function handleRestrictionSave(): Promise<void> {
  if (rsSaving.value) return
  const formEl = rsFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  rsSaving.value = true
  try {
    await createRestriction({
      companyId: companyKey.value,
      visitorId: rsForm.visitorId.trim(),
      restrictionType: rsForm.restrictionType,
      reasonCode: rsForm.reasonCode,
      restrictionReason: rsForm.restrictionReason.trim(),
      evidenceRef: rsForm.evidenceRef.trim(),
      sourceExceptionId: rsForm.sourceExceptionId.trim() || undefined,
      effectiveFrom: rsForm.effectiveFrom || undefined,
      effectiveTo: rsForm.effectiveTo || undefined
    })
    ElMessage.success('限制申请已提交，待复核确认')
    rsDialogVisible.value = false
    await getRestrictionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    rsSaving.value = false
  }
}

// ---------------------------------------------------------------- 复核确认对话框

const rsConfirmVisible = ref(false)
const rsConfirmSaving = ref(false)
const rsConfirmTarget = ref<VisitorRestrictionVO | null>(null)
const rsConfirmForm = reactive({
  note: ''
})

function openRestrictionConfirm(row: VisitorRestrictionVO): void {
  if (restrictionBusy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  rsConfirmTarget.value = row
  rsConfirmForm.note = ''
  rsConfirmVisible.value = true
}

async function handleRestrictionConfirm(): Promise<void> {
  if (rsConfirmSaving.value) return
  const target = rsConfirmTarget.value
  if (!target) return
  const version = target.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  rsConfirmSaving.value = true
  restrictionBusy.value = true
  try {
    await confirmRestriction(target.id, {
      companyId: companyKey.value,
      version,
      note: rsConfirmForm.note.trim() || undefined
    })
    ElMessage.success('限制名单已复核确认')
    rsConfirmVisible.value = false
    await getRestrictionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    rsConfirmSaving.value = false
    restrictionBusy.value = false
  }
}

// ---------------------------------------------------------------- 驳回 / 撤销（原因必填）

async function promptReason(title: string, placeholder: string): Promise<string | null> {
  try {
    const { value } = await ElMessageBox.prompt('', title, {
      inputType: 'textarea',
      inputPlaceholder: placeholder,
      inputValidator: (text: string) => ((text ?? '').trim() !== '' ? true : '原因必填'),
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    const result = String(value ?? '').trim()
    return result === '' ? null : result
  } catch {
    return null
  }
}

async function handleRestrictionReject(row: VisitorRestrictionVO): Promise<void> {
  if (restrictionBusy.value) return
  const version = row.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const reason = await promptReason(
    `驳回限制申请（访客：${row.visitorName || row.visitorId}）`,
    '驳回原因（必填）'
  )
  if (reason === null) return
  restrictionBusy.value = true
  try {
    await rejectRestriction(row.id, { companyId: companyKey.value, version, reason })
    ElMessage.success('限制申请已驳回')
    await getRestrictionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    restrictionBusy.value = false
  }
}

async function handleRestrictionRevoke(row: VisitorRestrictionVO): Promise<void> {
  if (restrictionBusy.value) return
  const version = row.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const reason = await promptReason(
    `撤销限制（访客：${row.visitorName || row.visitorId}）`,
    '撤销原因（必填）'
  )
  if (reason === null) return
  restrictionBusy.value = true
  try {
    await revokeRestriction(row.id, { companyId: companyKey.value, version, reason })
    ElMessage.success('限制已撤销')
    await getRestrictionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    restrictionBusy.value = false
  }
}

// ---------------------------------------------------------------- 延期对话框

const rsExtendVisible = ref(false)
const rsExtendSaving = ref(false)
const rsExtendTarget = ref<VisitorRestrictionVO | null>(null)
const rsExtendFormRef = ref<FormInstance>()

const rsExtendForm = reactive({
  newEffectiveTo: '',
  reason: ''
})

const rsExtendRules = reactive<FormRules>({
  newEffectiveTo: [{ required: true, message: '请选择新的生效截止时间', trigger: 'change' }]
})

function openRestrictionExtend(row: VisitorRestrictionVO): void {
  if (restrictionBusy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  rsExtendTarget.value = row
  Object.assign(rsExtendForm, {
    newEffectiveTo: '',
    reason: ''
  })
  rsExtendVisible.value = true
  void nextTick(() => {
    rsExtendFormRef.value?.clearValidate()
  })
}

async function handleRestrictionExtend(): Promise<void> {
  if (rsExtendSaving.value) return
  const target = rsExtendTarget.value
  if (!target) return
  const version = target.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  const formEl = rsExtendFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  rsExtendSaving.value = true
  restrictionBusy.value = true
  try {
    await extendRestriction(target.id, {
      companyId: companyKey.value,
      version,
      newEffectiveTo: rsExtendForm.newEffectiveTo,
      reason: rsExtendForm.reason.trim() || undefined
    })
    ElMessage.success('限制有效期已延期')
    rsExtendVisible.value = false
    await getRestrictionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    rsExtendSaving.value = false
    restrictionBusy.value = false
  }
}

// ---------------------------------------------------------------- 限制详情抽屉

const rsDetailVisible = ref(false)
const rsDetailLoading = ref(false)
const rsDetail = ref<VisitorRestrictionVO | null>(null)
let rsDetailSeq = 0

async function openRestrictionDetail(id: string): Promise<void> {
  rsDetail.value = null
  rsDetailVisible.value = true
  const seq = rsDetailSeq + 1
  rsDetailSeq = seq
  rsDetailLoading.value = true
  try {
    const loaded = await getRestriction(id, companyKey.value)
    if (seq !== rsDetailSeq) return
    rsDetail.value = loaded
  } catch (error) {
    if (seq !== rsDetailSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === rsDetailSeq) rsDetailLoading.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

function reloadActiveTab(): void {
  if (activeTab.value === 'exception') {
    void getExceptionList()
  } else {
    void getRestrictionList()
  }
}

watch(activeTab, (tab: TabKey, previous: TabKey) => {
  if (tab === previous) return
  reloadActiveTab()
})

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  reloadActiveTab()
})

onMounted(() => {
  reloadActiveTab()
})
</script>

<template>
  <div class="app-container gad-visitor-exception">

    <el-tabs v-model="activeTab" class="vx__tabs">
      <!-- ============================ 异常事件 ============================ -->
      <el-tab-pane label="异常事件" name="exception">
        <el-card shadow="never" class="vx__card">
          <el-form :inline="true" :model="exceptionQuery" class="vx__filters" @submit.prevent>
            <el-form-item label="关键字">
              <el-input
                v-model="exceptionQuery.keyword"
                clearable
                placeholder="异常编号 / 描述"
                style="width: 180px"
                @keyup.enter="handleExceptionQuery"
              />
            </el-form-item>
            <el-form-item label="异常类型">
              <el-input
                v-model="exceptionQuery.exceptionType"
                clearable
                placeholder="异常类型"
                style="width: 140px"
                @keyup.enter="handleExceptionQuery"
              />
            </el-form-item>
            <el-form-item label="级别">
              <el-select v-model="exceptionQuery.severity" clearable placeholder="全部" style="width: 110px">
                <el-option
                  v-for="(label, value) in EXCEPTION_SEVERITY_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="状态">
              <el-select v-model="exceptionQuery.status" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="(label, value) in EXCEPTION_STATUS_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="发生日期">
              <el-date-picker
                v-model="exceptionQuery.dateRange"
                type="daterange"
                value-format="YYYY-MM-DD"
                range-separator="至"
                start-placeholder="开始日期"
                end-placeholder="结束日期"
                style="width: 240px"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Search" @click="handleExceptionQuery">查询</el-button>
              <el-button icon="Refresh" @click="resetExceptionQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never" class="vx__card">
          <el-row :gutter="10" class="vx__toolbar">
            <el-col :span="1.5">
              <el-button
                v-if="checkPermi([PERM.exceptionAdd])"
                type="primary"
                plain
                icon="Plus"
                @click="openExceptionCreate"
              >
                登记异常
              </el-button>
            </el-col>
            <el-col :span="1.5">
              <el-button icon="Refresh" @click="getExceptionList">刷新</el-button>
            </el-col>
          </el-row>

          <el-table v-loading="exceptionLoading" :data="exceptionRows" row-key="id" border>
            <el-table-column prop="exceptionNo" label="异常编号" width="150" show-overflow-tooltip />
            <el-table-column label="访客" width="140" show-overflow-tooltip>
              <template #default="scope"><GadRefLabel kind="visitor" :value="scope.row.visitorId" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="预约ID" width="140" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as VisitorExceptionVO).appointmentId) }}</template>
            </el-table-column>
            <el-table-column label="入访登记ID" width="140" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as VisitorExceptionVO).checkinId) }}</template>
            </el-table-column>
            <el-table-column label="异常类型" width="120" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as VisitorExceptionVO).exceptionType) }}</template>
            </el-table-column>
            <el-table-column label="级别" width="80" align="center">
              <template #default="scope">
                <el-tag :type="exceptionSeverityTagType((scope.row as VisitorExceptionVO).severity)" size="small">
                  {{ exceptionSeverityLabel((scope.row as VisitorExceptionVO).severity) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="异常描述" min-width="200" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as VisitorExceptionVO).description) }}</template>
            </el-table-column>
            <el-table-column label="发生时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as VisitorExceptionVO).occurredAt) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="scope">
                <el-tag :type="exceptionStatusTagType((scope.row as VisitorExceptionVO).status)" size="small">
                  {{ exceptionStatusLabel((scope.row as VisitorExceptionVO).status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="处理人" width="100">
              <template #default="scope">{{ textOrDash((scope.row as VisitorExceptionVO).assignedTo) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="260" fixed="right">
              <template #default="scope">
                <el-button link type="primary" @click="openExceptionDetail((scope.row as VisitorExceptionVO).id)">详情</el-button>
                <el-button
                  v-if="(scope.row as VisitorExceptionVO).status === 'OPEN' && checkPermi([PERM.exceptionProcess])"
                  link
                  type="primary"
                  @click="openProcess(scope.row as VisitorExceptionVO)"
                >
                  处理
                </el-button>
                <el-button
                  v-if="((scope.row as VisitorExceptionVO).status === 'OPEN' || (scope.row as VisitorExceptionVO).status === 'PROCESSING') && checkPermi([PERM.exceptionResolve])"
                  link
                  type="primary"
                  @click="openResolve(scope.row as VisitorExceptionVO)"
                >
                  解决
                </el-button>
                <el-button
                  v-if="(scope.row as VisitorExceptionVO).status === 'RESOLVED' && checkPermi([PERM.exceptionVerify])"
                  link
                  type="primary"
                  @click="openExceptionVerify(scope.row as VisitorExceptionVO)"
                >
                  关闭验证
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无异常事件" />
            </template>
          </el-table>

          <el-pagination
            :current-page="exceptionQuery.pageNum"
            :page-size="exceptionQuery.pageSize"
            :total="exceptionTotal"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            class="vx__pagination"
            @size-change="handleExceptionSizeChange"
            @current-change="handleExceptionCurrentChange"
          />
        </el-card>
      </el-tab-pane>

      <!-- ============================ 限制名单 ============================ -->
      <el-tab-pane label="限制名单" name="restriction">
        <el-card shadow="never" class="vx__card">
          <el-form :inline="true" :model="restrictionQuery" class="vx__filters" @submit.prevent>
            <el-form-item label="关键字">
              <el-input
                v-model="restrictionQuery.keyword"
                clearable
                placeholder="访客姓名 / 限制原因"
                style="width: 190px"
                @keyup.enter="handleRestrictionQuery"
              />
            </el-form-item>
            <el-form-item label="限制类型">
              <el-select v-model="restrictionQuery.restrictionType" clearable placeholder="全部" style="width: 130px">
                <el-option
                  v-for="(label, value) in RESTRICTION_TYPE_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="状态">
              <el-select v-model="restrictionQuery.status" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="(label, value) in RESTRICTION_STATUS_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Search" @click="handleRestrictionQuery">查询</el-button>
              <el-button icon="Refresh" @click="resetRestrictionQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never" class="vx__card">
          <el-row :gutter="10" class="vx__toolbar">
            <el-col :span="1.5">
              <el-button
                v-if="checkPermi([PERM.restrictionAdd])"
                type="primary"
                plain
                icon="Plus"
                @click="openRestrictionCreate"
              >
                申请限制
              </el-button>
            </el-col>
            <el-col :span="1.5">
              <el-button icon="Refresh" @click="getRestrictionList">刷新</el-button>
            </el-col>
          </el-row>

          <el-table v-loading="restrictionLoading" :data="restrictionRows" row-key="id" border>
            <el-table-column label="访客姓名" width="100">
              <template #default="scope">{{ textOrDash((scope.row as VisitorRestrictionVO).visitorName) }}</template>
            </el-table-column>
            <el-table-column label="限制类型" width="120" align="center">
              <template #default="scope">
                <el-tag :type="restrictionTypeTagType((scope.row as VisitorRestrictionVO).restrictionType)" size="small">
                  {{ restrictionTypeLabel((scope.row as VisitorRestrictionVO).restrictionType) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="依据编码" width="110">
              <template #default="scope">{{ restrictionReasonCodeLabel((scope.row as VisitorRestrictionVO).reasonCode) }}</template>
            </el-table-column>
            <el-table-column label="限制原因" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as VisitorRestrictionVO).restrictionReason) }}</template>
            </el-table-column>
            <el-table-column label="生效时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as VisitorRestrictionVO).effectiveFrom) }}</template>
            </el-table-column>
            <el-table-column label="失效时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as VisitorRestrictionVO).effectiveTo) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="scope">
                <el-tag :type="restrictionStatusTagType((scope.row as VisitorRestrictionVO).status)" size="small">
                  {{ restrictionStatusLabel((scope.row as VisitorRestrictionVO).status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="提出人" width="100">
              <template #default="scope"><GadRefLabel kind="person" :value="scope.row.proposedBy" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="确认人" width="100">
              <template #default="scope"><GadRefLabel kind="person" :value="scope.row.confirmedBy" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="操作" width="320" fixed="right">
              <template #default="scope">
                <el-button link type="primary" @click="openRestrictionDetail((scope.row as VisitorRestrictionVO).id)">详情</el-button>
                <el-button
                  v-if="(scope.row as VisitorRestrictionVO).status === 'PENDING' && checkPermi([PERM.restrictionConfirm])"
                  link
                  type="primary"
                  :disabled="restrictionBusy"
                  @click="openRestrictionConfirm(scope.row as VisitorRestrictionVO)"
                >
                  复核确认
                </el-button>
                <el-button
                  v-if="(scope.row as VisitorRestrictionVO).status === 'PENDING' && checkPermi([PERM.restrictionReject])"
                  link
                  type="warning"
                  :disabled="restrictionBusy"
                  @click="handleRestrictionReject(scope.row as VisitorRestrictionVO)"
                >
                  驳回
                </el-button>
                <el-button
                  v-if="((scope.row as VisitorRestrictionVO).status === 'PENDING' || (scope.row as VisitorRestrictionVO).status === 'ACTIVE') && checkPermi([PERM.restrictionRevoke])"
                  link
                  type="danger"
                  :disabled="restrictionBusy"
                  @click="handleRestrictionRevoke(scope.row as VisitorRestrictionVO)"
                >
                  撤销
                </el-button>
                <el-button
                  v-if="(scope.row as VisitorRestrictionVO).status === 'ACTIVE' && checkPermi([PERM.restrictionExtend])"
                  link
                  type="primary"
                  :disabled="restrictionBusy"
                  @click="openRestrictionExtend(scope.row as VisitorRestrictionVO)"
                >
                  延期
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无限制名单" />
            </template>
          </el-table>

          <el-pagination
            :current-page="restrictionQuery.pageNum"
            :page-size="restrictionQuery.pageSize"
            :total="restrictionTotal"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            class="vx__pagination"
            @size-change="handleRestrictionSizeChange"
            @current-change="handleRestrictionCurrentChange"
          />
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- ============================ 登记异常对话框 ============================ -->
    <el-dialog v-model="exDialogVisible" title="登记异常" width="760px">
      <el-form ref="exFormRef" :model="exForm" :rules="exRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="访客">
              <GadRefInput v-model="exForm.visitorId" kind="visitor" :company-id="companyKey" clearable placeholder="请选择访客" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="预约ID">
              <el-input v-model="exForm.appointmentId" clearable placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="入访登记ID">
              <el-input v-model="exForm.checkinId" clearable placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="异常类型" prop="exceptionType">
              <el-input v-model="exForm.exceptionType" maxlength="64" placeholder="输入异常类型" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="异常级别" prop="severity">
              <el-select v-model="exForm.severity" style="width: 100%">
                <el-option
                  v-for="(label, value) in EXCEPTION_SEVERITY_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发生时间">
              <el-date-picker
                v-model="exForm.occurredAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空取当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="处理人">
              <GadRefInput v-model="exForm.assignedTo" kind="user" :company-id="companyKey" clearable placeholder="请选择处理人" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="异常描述" prop="description">
          <el-input
            v-model="exForm.description"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="请填写异常经过与影响"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="exForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="exDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="exSaving" @click="handleExceptionSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 处理异常对话框 ============================ -->
    <el-dialog v-model="processVisible" title="处理异常" width="480px">
      <el-form label-width="100px">
        <el-form-item v-if="processTarget" label="异常编号">
          <span>{{ processTarget.exceptionNo }}</span>
        </el-form-item>
        <el-form-item label="处理人">
          <GadRefInput v-model="processForm.assignedTo" kind="user" :company-id="companyKey" clearable placeholder="请选择处理人" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="processVisible = false">取消</el-button>
        <el-button type="primary" :loading="processSaving" @click="handleProcessSave">确定</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 解决异常对话框 ============================ -->
    <el-dialog v-model="resolveVisible" title="解决异常" width="560px">
      <el-form ref="resolveFormRef" :model="resolveForm" :rules="resolveRules" label-width="100px">
        <el-form-item v-if="resolveTarget" label="异常编号">
          <span>{{ resolveTarget.exceptionNo }}</span>
        </el-form-item>
        <el-form-item label="解决说明" prop="resolution">
          <el-input
            v-model="resolveForm.resolution"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="必填，不超过 2000 字"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="resolveVisible = false">取消</el-button>
        <el-button type="primary" :loading="resolveSaving" @click="handleResolveSave">确定</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 关闭验证对话框 ============================ -->
    <el-dialog v-model="exVerifyVisible" title="关闭验证" width="520px">
      <el-form label-width="100px">
        <el-form-item v-if="exVerifyTarget" label="异常编号">
          <span>{{ exVerifyTarget.exceptionNo }}</span>
        </el-form-item>
        <el-form-item label="验证意见">
          <el-input
            v-model="exVerifyForm.comment"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="exVerifyVisible = false">取消</el-button>
        <el-button type="primary" :loading="exVerifySaving" @click="handleExceptionVerify">确定</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 异常详情抽屉 ============================ -->
    <el-drawer v-model="exDetailVisible" title="异常事件详情" size="720px">
      <div v-loading="exDetailLoading">
        <template v-if="exDetail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="异常编号">{{ exDetail.exceptionNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="exceptionStatusTagType(exDetail.status)" size="small">
                {{ exceptionStatusLabel(exDetail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="访客"><GadRefLabel kind="visitor" :value="exDetail.visitorId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="预约ID">{{ textOrDash(exDetail.appointmentId) }}</el-descriptions-item>
            <el-descriptions-item label="入访登记ID">{{ textOrDash(exDetail.checkinId) }}</el-descriptions-item>
            <el-descriptions-item label="异常类型">{{ textOrDash(exDetail.exceptionType) }}</el-descriptions-item>
            <el-descriptions-item label="异常级别">
              <el-tag :type="exceptionSeverityTagType(exDetail.severity)" size="small">
                {{ exceptionSeverityLabel(exDetail.severity) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="发生时间">{{ formatDateTime(exDetail.occurredAt) }}</el-descriptions-item>
            <el-descriptions-item label="上报人"><GadRefLabel kind="person" :value="exDetail.reportedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="处理人"><GadRefLabel kind="person" :value="exDetail.assignedTo" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="异常描述" :span="2">{{ textOrDash(exDetail.description) }}</el-descriptions-item>
            <el-descriptions-item label="解决说明" :span="2">{{ textOrDash(exDetail.resolution) }}</el-descriptions-item>
            <el-descriptions-item label="解决人"><GadRefLabel kind="person" :value="exDetail.resolvedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="解决时间">{{ formatDateTime(exDetail.resolvedAt) }}</el-descriptions-item>
            <el-descriptions-item label="验证人"><GadRefLabel kind="person" :value="exDetail.verifiedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="验证时间">{{ formatDateTime(exDetail.verifiedAt) }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ textOrDash(exDetail.remark) }}</el-descriptions-item>
            <el-descriptions-item label="登记人"><GadRefLabel kind="person" :value="exDetail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="登记时间">{{ formatDateTime(exDetail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="exDetail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(exDetail.updatedAt) }}</el-descriptions-item>
            <el-descriptions-item label="版本">{{ exDetail.version ?? '—' }}</el-descriptions-item>
          </el-descriptions>
        </template>
      </div>
    </el-drawer>

    <!-- ============================ 申请限制对话框 ============================ -->
    <el-dialog v-model="rsDialogVisible" title="申请限制" width="720px">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="vx__dialog-alert"
        title="需由提出人以外的审批人复核确认"
      />
      <el-form ref="rsFormRef" :model="rsForm" :rules="rsRules" label-width="110px">
        <el-form-item label="访客档案" prop="visitorId">
          <GadRefInput v-model="rsForm.visitorId" kind="visitor" :company-id="companyKey" clearable placeholder="请选择访客档案" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="限制类型" prop="restrictionType">
              <el-select v-model="rsForm.restrictionType" style="width: 100%">
                <el-option
                  v-for="(label, value) in RESTRICTION_TYPE_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="依据编码" prop="reasonCode">
              <el-select v-model="rsForm.reasonCode" style="width: 100%">
                <el-option
                  v-for="(label, value) in RESTRICTION_REASON_CODE_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="限制原因" prop="restrictionReason">
          <el-input
            v-model="rsForm.restrictionReason"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="必填"
          />
        </el-form-item>
        <el-form-item label="限制依据" prop="evidenceRef">
          <el-input
            v-model="rsForm.evidenceRef"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="必填，不超过 500 字（事实、证据或来源说明）"
          />
        </el-form-item>
        <el-form-item label="关联异常ID">
          <el-input v-model="rsForm.sourceExceptionId" clearable placeholder="选填" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="生效时间">
              <el-date-picker
                v-model="rsForm.effectiveFrom"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空取当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="失效时间">
              <el-date-picker
                v-model="rsForm.effectiveTo"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空默认 1 年"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="rsDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="rsSaving" @click="handleRestrictionSave">提交申请</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 复核确认对话框 ============================ -->
    <el-dialog v-model="rsConfirmVisible" title="复核确认" width="500px">
      <el-form label-width="90px">
        <el-form-item v-if="rsConfirmTarget" label="访客">
          <span v-if="rsConfirmTarget.visitorName">{{ rsConfirmTarget.visitorName }}</span>
            <GadRefLabel v-else kind="visitor" :value="rsConfirmTarget.visitorId" :company-id="companyKey" />
        </el-form-item>
        <el-form-item v-if="rsConfirmTarget" label="限制类型">
          <span>{{ restrictionTypeLabel(rsConfirmTarget.restrictionType) }}</span>
        </el-form-item>
        <el-form-item label="复核备注">
          <el-input
            v-model="rsConfirmForm.note"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="rsConfirmVisible = false">取消</el-button>
        <el-button type="primary" :loading="rsConfirmSaving" @click="handleRestrictionConfirm">确认生效</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 延期对话框 ============================ -->
    <el-dialog v-model="rsExtendVisible" title="限制延期" width="520px">
      <el-form ref="rsExtendFormRef" :model="rsExtendForm" :rules="rsExtendRules" label-width="110px">
        <el-form-item v-if="rsExtendTarget" label="访客">
          <span v-if="rsExtendTarget.visitorName">{{ rsExtendTarget.visitorName }}</span>
            <GadRefLabel v-else kind="visitor" :value="rsExtendTarget.visitorId" :company-id="companyKey" />
        </el-form-item>
        <el-form-item label="新的失效时间" prop="newEffectiveTo">
          <el-date-picker
            v-model="rsExtendForm.newEffectiveTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择新的生效截止时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="延期原因">
          <el-input
            v-model="rsExtendForm.reason"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="rsExtendVisible = false">取消</el-button>
        <el-button type="primary" :loading="rsExtendSaving" @click="handleRestrictionExtend">确定</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 限制详情抽屉 ============================ -->
    <el-drawer v-model="rsDetailVisible" title="限制名单详情" size="760px">
      <div v-loading="rsDetailLoading">
        <template v-if="rsDetail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="访客"><GadRefLabel kind="visitor" :value="rsDetail.visitorId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="访客姓名">{{ textOrDash(rsDetail.visitorName) }}</el-descriptions-item>
            <el-descriptions-item label="限制类型">
              <el-tag :type="restrictionTypeTagType(rsDetail.restrictionType)" size="small">
                {{ restrictionTypeLabel(rsDetail.restrictionType) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="restrictionStatusTagType(rsDetail.status)" size="small">
                {{ restrictionStatusLabel(rsDetail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="依据编码">{{ restrictionReasonCodeLabel(rsDetail.reasonCode) }}</el-descriptions-item>
            <el-descriptions-item label="限制范围">{{ textOrDash(rsDetail.scope) }}</el-descriptions-item>
            <el-descriptions-item label="限制原因" :span="2">{{ textOrDash(rsDetail.restrictionReason) }}</el-descriptions-item>
            <el-descriptions-item label="限制依据" :span="2">{{ textOrDash(rsDetail.evidenceRef) }}</el-descriptions-item>
            <el-descriptions-item label="关联异常ID">{{ textOrDash(rsDetail.sourceExceptionId) }}</el-descriptions-item>
            <el-descriptions-item label="版本">{{ rsDetail.version ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="生效时间">{{ formatDateTime(rsDetail.effectiveFrom) }}</el-descriptions-item>
            <el-descriptions-item label="失效时间">{{ formatDateTime(rsDetail.effectiveTo) }}</el-descriptions-item>
            <el-descriptions-item label="提出人"><GadRefLabel kind="person" :value="rsDetail.proposedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="rsDetail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="确认时间">{{ formatDateTime(rsDetail.confirmedAt) }}</el-descriptions-item>
            <el-descriptions-item label="撤销人"><GadRefLabel kind="person" :value="rsDetail.revokedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="撤销时间">{{ formatDateTime(rsDetail.revokedAt) }}</el-descriptions-item>
            <el-descriptions-item label="撤销原因" :span="2">{{ textOrDash(rsDetail.revokeReason) }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ textOrDash(rsDetail.remark) }}</el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="rsDetail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(rsDetail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="rsDetail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(rsDetail.updatedAt) }}</el-descriptions-item>
          </el-descriptions>

          <div class="vx__section-title">复核轨迹</div>
          <el-table :data="rsDetail.reviews || []" border size="small">
            <el-table-column label="复核动作" width="100" align="center">
              <template #default="scope">{{ reviewActionLabel((scope.row as VisitorRestrictionReviewVO).reviewAction) }}</template>
            </el-table-column>
            <el-table-column label="复核结论" width="100" align="center">
              <template #default="scope">{{ reviewResultLabel((scope.row as VisitorRestrictionReviewVO).reviewResult) }}</template>
            </el-table-column>
            <el-table-column label="复核人" width="110">
              <template #default="scope"><GadRefLabel kind="person" :value="scope.row.reviewerId" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="复核说明" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as VisitorRestrictionReviewVO).reviewReason) }}</template>
            </el-table-column>
            <el-table-column label="复核时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as VisitorRestrictionReviewVO).reviewedAt) }}</template>
            </el-table-column>
            <template #empty>
              <span class="vx__hint">暂无复核记录</span>
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.gad-visitor-exception {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vx__alert {
  margin-bottom: 4px;
}

.vx__card {
  margin-bottom: 10px;
}

.vx__filters {
  margin-bottom: 0;
}

.vx__toolbar {
  margin-bottom: 8px;
}

.vx__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.vx__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.vx__dialog-alert {
  margin-bottom: 12px;
}

.vx__section-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
</style>
