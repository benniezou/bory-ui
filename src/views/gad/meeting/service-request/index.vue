<script setup name="GadMeetingServiceRequest" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'

import {
  assignMeetingServiceRequest,
  cancelMeetingServiceRequest,
  completeMeetingServiceRequest,
  confirmMeetingServiceRequest,
  createMeetingServiceRequest,
  getMeetingServiceRequest,
  listMeetingServiceRequests,
  processMeetingServiceRequest,
  rejectMeetingServiceRequest,
  submitMeetingServiceRequest,
  updateMeetingServiceRequest
} from '@/api/gad/meeting/service-request'
import {
  MEETING_SERVICE_ITEM_TYPE_OPTIONS,
  MEETING_SERVICE_REQUEST_STATUS_OPTIONS,
  MEETING_SERVICE_TYPE_OPTIONS,
  SERVICE_REQUEST_CURRENCY_MAX_LEN,
  SERVICE_REQUEST_DESCRIPTION_MAX_LEN,
  SERVICE_REQUEST_ITEM_NAME_MAX_LEN,
  SERVICE_REQUEST_LINE_REMARK_MAX_LEN,
  SERVICE_REQUEST_REASON_MAX_LEN,
  SERVICE_REQUEST_RESULT_MAX_LEN,
  SERVICE_REQUEST_SPECIFICATION_MAX_LEN,
  SERVICE_REQUEST_UNIT_CODE_MAX_LEN,
  canAssignServiceRequest,
  canCancelServiceRequest,
  canCompleteServiceRequest,
  canConfirmServiceRequest,
  canProcessServiceRequest,
  canRejectServiceRequest,
  canSubmitServiceRequest,
  isServiceRequestEditable,
  serviceItemTypeLabel,
  serviceRequestStatusLabel,
  serviceRequestStatusTagType,
  serviceTypeLabel,
  type MeetingServiceRequestLinePayload,
  type MeetingServiceRequestLineVO,
  type MeetingServiceRequestVO
} from '@/types/gad/meeting/service-request'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 会议服务申请页（菜单组件 gad/meeting/service-request/index）。
 *
 * - 分页查询、详情、新增、编辑（仅 DRAFT，明细整单替换）、提交、确认、驳回、指派、开始处理、完成、取消全端点覆盖；
 * - 状态机：DRAFT →(submit) SUBMITTED →(confirm) CONFIRMED / →(reject，必填原因) REJECTED；
 *   CONFIRMED/REJECTED →(assign/process) PROCESSING；PROCESSING →(assign 改派) PROCESSING；
 *   PROCESSING →(complete，必填执行结果) COMPLETED；DRAFT/SUBMITTED/CONFIRMED/PROCESSING →(cancel，必填原因) CANCELLED；
 * - 确认人不得为申请人；服务申请单号由后端自动发号（GAD-MS），不提交 serviceNo。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:service-request:list',
  query: 'gad:meeting:service-request:query',
  add: 'gad:meeting:service-request:add',
  edit: 'gad:meeting:service-request:edit',
  submit: 'gad:meeting:service-request:submit',
  confirm: 'gad:meeting:service-request:confirm',
  reject: 'gad:meeting:service-request:reject',
  assign: 'gad:meeting:service-request:assign',
  process: 'gad:meeting:service-request:process',
  complete: 'gad:meeting:service-request:complete',
  cancel: 'gad:meeting:service-request:cancel'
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

function isPositiveId(value: string): boolean {
  return /^[1-9]\d*$/.test(value.trim())
}

function positiveIdRule(label: string, required: boolean): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        if (required) {
          callback(new Error(`请输入${label}`))
        } else {
          callback()
        }
        return
      }
      if (!/^[1-9]\d*$/.test(text)) {
        callback(new Error(`${label}必须为正整数`))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

function requiredTrimmedRule(message: string): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        callback(new Error(message))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

function decimalFromString(value?: string | null): number | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  if (text === '') return undefined
  const num = Number(text)
  return Number.isNaN(num) ? undefined : num
}

// ---------------------------------------------------------------- 列表查询

const loading = ref(false)
const rows = ref<MeetingServiceRequestVO[]>([])
const total = ref(0)

const query = reactive({
  meetingId: '',
  serviceType: '',
  status: '',
  requestedBy: '',
  assignedTo: '',
  keyword: '',
  pageNum: 1,
  pageSize: 10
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
  const meetingId = query.meetingId.trim()
  if (meetingId !== '' && !isPositiveId(meetingId)) {
    ElMessage.warning('会议ID必须为正整数')
    return
  }
  const requestedBy = query.requestedBy.trim()
  if (requestedBy !== '' && !isPositiveId(requestedBy)) {
    ElMessage.warning('申请人ID必须为正整数')
    return
  }
  const assignedTo = query.assignedTo.trim()
  if (assignedTo !== '' && !isPositiveId(assignedTo)) {
    ElMessage.warning('执行责任人ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingServiceRequests({
      companyId: companyKey.value,
      meetingId: meetingId || undefined,
      serviceType: query.serviceType || undefined,
      status: query.status || undefined,
      requestedBy: requestedBy || undefined,
      assignedTo: assignedTo || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    if (result.rows.length === 0 && result.total > 0 && query.pageNum > 1) {
      query.pageNum = Math.max(1, Math.ceil(result.total / query.pageSize))
      void getList()
    }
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
  query.meetingId = ''
  query.serviceType = ''
  query.status = ''
  query.requestedBy = ''
  query.assignedTo = ''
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

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<MeetingServiceRequestVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingServiceRequestVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少会议服务申请查看权限')
    return
  }
  detailVisible.value = true
  detail.value = row
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingServiceRequest(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

async function refreshDetail(id: string): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingServiceRequest(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 明细表单模型与校验

interface ServiceLineFormModel {
  itemType: string
  resourceId: string
  itemName: string
  specification: string
  quantity?: number
  unitCode: string
  estimatedUnitPrice?: number
  actualAmount?: number
  remark: string
}

function newLineForm(): ServiceLineFormModel {
  return {
    itemType: '',
    resourceId: '',
    itemName: '',
    specification: '',
    quantity: 1,
    unitCode: '',
    estimatedUnitPrice: undefined,
    actualAmount: undefined,
    remark: ''
  }
}

function toLineForm(line: MeetingServiceRequestLineVO): ServiceLineFormModel {
  return {
    itemType: line.itemType ?? '',
    resourceId: line.resourceId ?? '',
    itemName: line.itemName ?? '',
    specification: line.specification ?? '',
    quantity: decimalFromString(line.quantity),
    unitCode: line.unitCode ?? '',
    estimatedUnitPrice: decimalFromString(line.estimatedUnitPrice),
    actualAmount: decimalFromString(line.actualAmount),
    remark: line.remark ?? ''
  }
}

function validateLine(line: ServiceLineFormModel, index: number): string | null {
  const prefix = `第 ${index + 1} 行明细：`
  if (line.itemType.trim() === '') return `${prefix}请选择明细类型`
  const resourceId = line.resourceId.trim()
  if (resourceId !== '' && !isPositiveId(resourceId)) return `${prefix}资源ID必须为正整数`
  const itemName = line.itemName.trim()
  if (itemName === '') return `${prefix}请输入项目名称`
  if (itemName.length > SERVICE_REQUEST_ITEM_NAME_MAX_LEN) {
    return `${prefix}项目名称不能超过 ${SERVICE_REQUEST_ITEM_NAME_MAX_LEN} 个字符`
  }
  if (line.specification.trim().length > SERVICE_REQUEST_SPECIFICATION_MAX_LEN) {
    return `${prefix}规格不能超过 ${SERVICE_REQUEST_SPECIFICATION_MAX_LEN} 个字符`
  }
  if (line.quantity !== undefined && line.quantity <= 0) return `${prefix}数量必须大于 0`
  if (line.unitCode.trim().length > SERVICE_REQUEST_UNIT_CODE_MAX_LEN) {
    return `${prefix}单位不能超过 ${SERVICE_REQUEST_UNIT_CODE_MAX_LEN} 个字符`
  }
  if (line.estimatedUnitPrice !== undefined && line.estimatedUnitPrice < 0) {
    return `${prefix}预计单价不能小于 0`
  }
  if (line.actualAmount !== undefined && line.actualAmount < 0) {
    return `${prefix}实际金额不能小于 0`
  }
  if (line.remark.trim().length > SERVICE_REQUEST_LINE_REMARK_MAX_LEN) {
    return `${prefix}明细备注不能超过 ${SERVICE_REQUEST_LINE_REMARK_MAX_LEN} 个字符`
  }
  return null
}

function validateLines(lines: ServiceLineFormModel[]): string | null {
  for (let index = 0; index < lines.length; index += 1) {
    const message = validateLine(lines[index], index)
    if (message !== null) return message
  }
  return null
}

function buildLinesPayload(lines: ServiceLineFormModel[]): MeetingServiceRequestLinePayload[] {
  return lines.map((line: ServiceLineFormModel, index: number): MeetingServiceRequestLinePayload => ({
    lineNo: index + 1,
    itemType: line.itemType,
    resourceId: line.resourceId.trim() || undefined,
    itemName: line.itemName.trim(),
    specification: line.specification.trim() || undefined,
    quantity: line.quantity,
    unitCode: line.unitCode.trim() || undefined,
    estimatedUnitPrice: line.estimatedUnitPrice,
    actualAmount: line.actualAmount,
    remark: line.remark.trim() || undefined
  }))
}

// ---------------------------------------------------------------- 新增 / 编辑服务申请

const formVisible = ref(false)
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<string | null>(null)
let formRequestSeq = 0

interface ServiceRequestFormModel {
  meetingId: string
  serviceType: string
  requestedBy: string
  requiredAt: string
  serviceLocationId: string
  serviceDescription: string
  estimatedCost?: number
  currencyCode: string
  lines: ServiceLineFormModel[]
}

const form = reactive<ServiceRequestFormModel>({
  meetingId: '',
  serviceType: '',
  requestedBy: '',
  requiredAt: '',
  serviceLocationId: '',
  serviceDescription: '',
  estimatedCost: undefined,
  currencyCode: 'CNY',
  lines: []
})

const formRules: FormRules = {
  meetingId: [positiveIdRule('会议ID', true)],
  serviceType: [{ required: true, message: '请选择服务类型', trigger: 'change' }],
  requestedBy: [positiveIdRule('申请人ID', false)],
  requiredAt: [{ required: true, message: '请选择要求完成时间', trigger: 'change' }],
  serviceLocationId: [positiveIdRule('服务地点ID', false)],
  serviceDescription: [
    { max: SERVICE_REQUEST_DESCRIPTION_MAX_LEN, message: `服务要求不能超过 ${SERVICE_REQUEST_DESCRIPTION_MAX_LEN} 个字符`, trigger: 'blur' }
  ],
  currencyCode: [
    { max: SERVICE_REQUEST_CURRENCY_MAX_LEN, message: `币种不能超过 ${SERVICE_REQUEST_CURRENCY_MAX_LEN} 个字符`, trigger: 'blur' }
  ]
}

function resetForm(): void {
  form.meetingId = ''
  form.serviceType = ''
  form.requestedBy = ''
  form.requiredAt = ''
  form.serviceLocationId = ''
  form.serviceDescription = ''
  form.estimatedCost = undefined
  form.currencyCode = 'CNY'
  form.lines = []
}

function applyDetailToForm(source: MeetingServiceRequestVO): void {
  form.meetingId = source.meetingId ?? ''
  form.serviceType = source.serviceType ?? ''
  form.requestedBy = source.requestedBy ?? ''
  form.requiredAt = source.requiredAt ?? ''
  form.serviceLocationId = source.serviceLocationId ?? ''
  form.serviceDescription = source.serviceDescription ?? ''
  form.estimatedCost = decimalFromString(source.estimatedCost)
  form.currencyCode = source.currencyCode ?? 'CNY'
  form.lines = (source.lines ?? []).map((line: MeetingServiceRequestLineVO) => toLineForm(line))
}

function openCreateForm(): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('缺少会议服务申请新增权限')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  editingId.value = null
  resetForm()
  formVisible.value = true
  formRef.value?.clearValidate()
}

async function openEditForm(row: MeetingServiceRequestVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('缺少会议服务申请修改权限')
    return
  }
  if (!isServiceRequestEditable(row.status)) {
    ElMessage.warning('仅草稿（DRAFT）状态的会议服务申请允许编辑')
    return
  }
  editingId.value = row.id
  resetForm()
  formVisible.value = true
  formRef.value?.clearValidate()
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const result = await getMeetingServiceRequest(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    applyDetailToForm(result)
  } catch (error) {
    if (seq !== formRequestSeq) return
    formVisible.value = false
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    formRequestSeq += 1
    formLoading.value = false
    editingId.value = null
    formRef.value?.clearValidate()
  }
}

function addFormLine(): void {
  form.lines.push(newLineForm())
}

function removeFormLine(index: number): void {
  form.lines.splice(index, 1)
}

async function submitForm(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  const lineError = validateLines(form.lines)
  if (lineError !== null) {
    ElMessage.error(lineError)
    return
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      meetingId: form.meetingId.trim(),
      serviceType: form.serviceType,
      requestedBy: form.requestedBy.trim() || undefined,
      requiredAt: form.requiredAt,
      serviceLocationId: form.serviceLocationId.trim() || undefined,
      serviceDescription: form.serviceDescription.trim() || undefined,
      estimatedCost: form.estimatedCost,
      currencyCode: form.currencyCode.trim() || undefined,
      lines: buildLinesPayload(form.lines)
    }
    if (editingId.value !== null) {
      const id = editingId.value
      await updateMeetingServiceRequest(id, payload)
      ElMessage.success('会议服务申请已更新')
      formVisible.value = false
      await getList()
      if (detailVisible.value && detail.value && detail.value.id === id) {
        await refreshDetail(id)
      }
    } else {
      await createMeetingServiceRequest(payload)
      ElMessage.success('会议服务申请已创建')
      formVisible.value = false
      await getList()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 提交

async function handleSubmitRequest(row: MeetingServiceRequestVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('缺少会议服务申请提交权限')
    return
  }
  if (!canSubmitServiceRequest(row.status)) {
    ElMessage.warning('仅草稿（DRAFT）状态的会议服务申请允许提交')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认提交服务申请“${row.serviceNo || row.id}”？提交后进入已提交状态。`,
      '提交确认',
      { type: 'warning', confirmButtonText: '提交', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await submitMeetingServiceRequest(row.id, companyKey.value)
    ElMessage.success('会议服务申请已提交')
    await getList()
    if (detailVisible.value && detail.value && detail.value.id === row.id) {
      await refreshDetail(row.id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 动作（确认 / 驳回 / 指派 / 开始处理 / 完成 / 取消）

type ServiceActionType = 'confirm' | 'reject' | 'assign' | 'process' | 'complete' | 'cancel'

const actionVisible = ref(false)
const actionType = ref<ServiceActionType>('confirm')
const actionRow = ref<MeetingServiceRequestVO | null>(null)
const actionSubmitting = ref(false)
const actionRef = ref<FormInstance>()

const actionForm = reactive({
  reason: '',
  assignedTo: '',
  resultDescription: ''
})

const actionTitle = computed(() => {
  if (actionType.value === 'confirm') return '确认会议服务申请'
  if (actionType.value === 'reject') return '驳回会议服务申请'
  if (actionType.value === 'assign') return '指派会议服务申请'
  if (actionType.value === 'process') return '开始处理会议服务申请'
  if (actionType.value === 'complete') return '完成会议服务申请'
  return '取消会议服务申请'
})

const actionAlert = computed(() => {
  if (actionType.value === 'confirm') {
    return '仅已提交（SUBMITTED）状态可确认；确认人不得为申请人；确认后申请进入已确认（CONFIRMED）。'
  }
  if (actionType.value === 'reject') {
    return '仅已提交（SUBMITTED）状态可驳回；驳回原因必填；驳回后申请进入已驳回（REJECTED），可继续指派或开始处理。'
  }
  if (actionType.value === 'assign') {
    return '已确认/已驳回/处理中状态可指派（处理中为改派）；执行责任人必填；指派后申请进入处理中（PROCESSING）并写入执行责任人。'
  }
  if (actionType.value === 'process') {
    return '仅已确认（CONFIRMED）或已驳回（REJECTED）状态可开始处理；开始后申请进入处理中（PROCESSING）。'
  }
  if (actionType.value === 'complete') {
    return '仅处理中（PROCESSING）状态可完成；执行结果必填；完成后申请进入已完成（COMPLETED）并记录完成时间与执行结果。'
  }
  return '草稿/已提交/已确认/处理中状态可取消；取消原因必填；已完成与已取消状态不可取消。'
})

const actionRules = computed<FormRules>(() => {
  if (actionType.value === 'assign') {
    return {
      assignedTo: [positiveIdRule('执行责任人ID', true)],
      reason: [
        { max: SERVICE_REQUEST_REASON_MAX_LEN, message: `指派说明不能超过 ${SERVICE_REQUEST_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  if (actionType.value === 'complete') {
    return {
      resultDescription: [
        requiredTrimmedRule('请输入执行结果'),
        { max: SERVICE_REQUEST_RESULT_MAX_LEN, message: `执行结果不能超过 ${SERVICE_REQUEST_RESULT_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  if (actionType.value === 'reject' || actionType.value === 'cancel') {
    const label = actionType.value === 'reject' ? '驳回原因' : '取消原因'
    return {
      reason: [
        requiredTrimmedRule(`请输入${label}`),
        { max: SERVICE_REQUEST_REASON_MAX_LEN, message: `${label}不能超过 ${SERVICE_REQUEST_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  return {
    reason: [
      { max: SERVICE_REQUEST_REASON_MAX_LEN, message: `说明不能超过 ${SERVICE_REQUEST_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
    ]
  }
})

function actionPermission(type: ServiceActionType): string {
  if (type === 'confirm') return PERM.confirm
  if (type === 'reject') return PERM.reject
  if (type === 'assign') return PERM.assign
  if (type === 'process') return PERM.process
  if (type === 'complete') return PERM.complete
  return PERM.cancel
}

function openAction(row: MeetingServiceRequestVO, type: ServiceActionType): void {
  if (companyKey.value === '') return
  if (!hasPermission(actionPermission(type))) {
    ElMessage.warning(`缺少${actionTitle.value}权限`)
    return
  }
  if (type === 'confirm' && !canConfirmServiceRequest(row.status)) {
    ElMessage.warning('仅已提交（SUBMITTED）状态的会议服务申请允许确认')
    return
  }
  if (type === 'reject' && !canRejectServiceRequest(row.status)) {
    ElMessage.warning('仅已提交（SUBMITTED）状态的会议服务申请允许驳回')
    return
  }
  if (type === 'assign' && !canAssignServiceRequest(row.status)) {
    ElMessage.warning('仅已确认/已驳回/处理中状态的会议服务申请允许指派')
    return
  }
  if (type === 'process' && !canProcessServiceRequest(row.status)) {
    ElMessage.warning('仅已确认（CONFIRMED）或已驳回（REJECTED）状态的会议服务申请允许开始处理')
    return
  }
  if (type === 'complete' && !canCompleteServiceRequest(row.status)) {
    ElMessage.warning('仅处理中（PROCESSING）状态的会议服务申请允许完成')
    return
  }
  if (type === 'cancel' && !canCancelServiceRequest(row.status)) {
    ElMessage.warning('当前状态不允许取消会议服务申请')
    return
  }
  actionRow.value = row
  actionType.value = type
  actionForm.reason = ''
  actionForm.assignedTo = ''
  actionForm.resultDescription = ''
  actionVisible.value = true
  actionRef.value?.clearValidate()
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionRow.value = null
    actionRef.value?.clearValidate()
  }
}

async function submitAction(): Promise<void> {
  if (companyKey.value === '') return
  if (!actionRow.value) return
  const valid = await actionRef.value?.validate().catch(() => false)
  if (!valid) return
  actionSubmitting.value = true
  try {
    const id = actionRow.value.id
    if (actionType.value === 'confirm') {
      await confirmMeetingServiceRequest(id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim() || undefined
      })
      ElMessage.success('会议服务申请已确认')
    } else if (actionType.value === 'reject') {
      await rejectMeetingServiceRequest(id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim()
      })
      ElMessage.success('会议服务申请已驳回')
    } else if (actionType.value === 'assign') {
      await assignMeetingServiceRequest(id, {
        companyId: companyKey.value,
        assignedTo: actionForm.assignedTo.trim(),
        reason: actionForm.reason.trim() || undefined
      })
      ElMessage.success('会议服务申请已指派')
    } else if (actionType.value === 'process') {
      await processMeetingServiceRequest(id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim() || undefined
      })
      ElMessage.success('会议服务申请已开始处理')
    } else if (actionType.value === 'complete') {
      await completeMeetingServiceRequest(id, {
        companyId: companyKey.value,
        resultDescription: actionForm.resultDescription.trim()
      })
      ElMessage.success('会议服务申请已完成')
    } else {
      await cancelMeetingServiceRequest(id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim()
      })
      ElMessage.success('会议服务申请已取消')
    }
    actionVisible.value = false
    await getList()
    if (detailVisible.value && detail.value && detail.value.id === id) {
      await refreshDetail(id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

const canShowActionColumn = computed(() => {
  return (
    hasPermission(PERM.query) ||
    hasPermission(PERM.edit) ||
    hasPermission(PERM.submit) ||
    hasPermission(PERM.confirm) ||
    hasPermission(PERM.reject) ||
    hasPermission(PERM.assign) ||
    hasPermission(PERM.process) ||
    hasPermission(PERM.complete) ||
    hasPermission(PERM.cancel)
  )
})

function handleRowEdit(row: MeetingServiceRequestVO): void {
  void openEditForm(row)
}

function handleRowSubmit(row: MeetingServiceRequestVO): void {
  void handleSubmitRequest(row)
}

function handleRowConfirm(row: MeetingServiceRequestVO): void {
  openAction(row, 'confirm')
}

function handleRowReject(row: MeetingServiceRequestVO): void {
  openAction(row, 'reject')
}

function handleRowAssign(row: MeetingServiceRequestVO): void {
  openAction(row, 'assign')
}

function handleRowProcess(row: MeetingServiceRequestVO): void {
  openAction(row, 'process')
}

function handleRowComplete(row: MeetingServiceRequestVO): void {
  openAction(row, 'complete')
}

function handleRowCancel(row: MeetingServiceRequestVO): void {
  openAction(row, 'cancel')
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detail.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  formVisible.value = false
  editingId.value = null
  formRequestSeq += 1
  formLoading.value = false
  actionVisible.value = false
  actionRow.value = null
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value === '') return
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="meeting-service-request-page app-container">

    <el-card shadow="never" class="meeting-service-request-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议ID">
          <el-input
            v-model="query.meetingId"
            clearable
            maxlength="19"
            placeholder="会议ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="服务类型">
          <el-select v-model="query.serviceType" clearable placeholder="全部" style="width: 190px">
            <el-option
              v-for="item in MEETING_SERVICE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="申请状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 180px">
            <el-option
              v-for="item in MEETING_SERVICE_REQUEST_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="申请人">
          <GadRefInput v-model="query.requestedBy" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="责任人">
          <GadRefInput v-model="query.assignedTo" kind="user" :company-id="companyKey" clearable placeholder="请选择责任人" style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="100"
            placeholder="服务申请单号/服务要求"
            style="width: 210px"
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
        <div class="meeting-service-request-page__toolbar">
          <span class="meeting-service-request-page__title">会议服务申请</span>
          <div>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              :disabled="companyKey === ''"
              @click="openCreateForm"
            >
              新增服务申请
            </el-button>
            <el-button :loading="loading" @click="getList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无会议服务申请">
        <el-table-column label="服务申请单号" prop="serviceNo" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.serviceNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="会议ID" prop="meetingId" min-width="90" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.meetingId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="服务类型" width="110">
          <template #default="{ row }">
            {{ serviceTypeLabel(row.serviceType) }}
          </template>
        </el-table-column>
        <el-table-column label="要求完成时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.requiredAt) }}
          </template>
        </el-table-column>
        <el-table-column label="申请人" prop="requestedBy" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.requestedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="执行责任人" prop="assignedTo" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.assignedTo" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="预计费用" prop="estimatedCost" width="110" align="right">
          <template #default="{ row }">
            {{ row.estimatedCost ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种" prop="currencyCode" width="80">
          <template #default="{ row }">
            {{ row.currencyCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="serviceRequestStatusTagType(row.status)" size="small">
              {{ serviceRequestStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="服务要求" prop="serviceDescription" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.serviceDescription || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="执行结果" prop="resultDescription" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.resultDescription || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column v-if="canShowActionColumn" label="操作" width="400" fixed="right">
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
              v-if="hasPermission(PERM.edit) && isServiceRequestEditable(row.status)"
              link
              type="primary"
              size="small"
              @click="handleRowEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.submit) && canSubmitServiceRequest(row.status)"
              link
              type="success"
              size="small"
              @click="handleRowSubmit(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && canConfirmServiceRequest(row.status)"
              link
              type="success"
              size="small"
              @click="handleRowConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reject) && canRejectServiceRequest(row.status)"
              link
              type="danger"
              size="small"
              @click="handleRowReject(row)"
            >
              驳回
            </el-button>
            <el-button
              v-if="hasPermission(PERM.assign) && canAssignServiceRequest(row.status)"
              link
              type="primary"
              size="small"
              @click="handleRowAssign(row)"
            >
              指派
            </el-button>
            <el-button
              v-if="hasPermission(PERM.process) && canProcessServiceRequest(row.status)"
              link
              type="warning"
              size="small"
              @click="handleRowProcess(row)"
            >
              开始处理
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && canCompleteServiceRequest(row.status)"
              link
              type="success"
              size="small"
              @click="handleRowComplete(row)"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && canCancelServiceRequest(row.status)"
              link
              type="warning"
              size="small"
              @click="handleRowCancel(row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-service-request-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          background
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <!-- 详情抽屉 -->
    <el-drawer
      :model-value="detailVisible"
      title="会议服务申请详情"
      size="860px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-service-request-detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="服务申请ID">
              {{ detail.id || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="服务申请单号">
              {{ detail.serviceNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="serviceRequestStatusTagType(detail.status)" size="small">
                {{ serviceRequestStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="会议ID">
              {{ detail.meetingId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="服务类型">
              {{ serviceTypeLabel(detail.serviceType) }}
            </el-descriptions-item>
            <el-descriptions-item label="申请人">
              <GadRefLabel kind="person" :value="detail.requestedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="要求完成时间">
              {{ formatDateTime(detail.requiredAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="服务地点">
              <GadRefLabel kind="location" :value="detail.serviceLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="预计费用">
              {{ detail.estimatedCost ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="币种">
              {{ detail.currencyCode || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="执行责任人">
              <GadRefLabel kind="person" :value="detail.assignedTo" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="确认人">
              <GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="确认时间">
              {{ formatDateTime(detail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="完成时间">
              {{ formatDateTime(detail.completedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="服务要求" :span="2">
              <span class="meeting-service-request-detail__text">{{ detail.serviceDescription || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="执行结果" :span="2">
              <span class="meeting-service-request-detail__text">{{ detail.resultDescription || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>

          <div class="meeting-service-request-detail__lines">
            <div class="meeting-service-request-detail__lines-title">服务申请明细</div>
            <el-table :data="detail.lines || []" border stripe empty-text="暂无服务申请明细">
              <el-table-column label="行号" width="60" align="center">
                <template #default="{ row }">
                  {{ row.lineNo ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="明细类型" width="90">
                <template #default="{ row }">
                  {{ serviceItemTypeLabel(row.itemType) }}
                </template>
              </el-table-column>
              <el-table-column label="资源ID" prop="resourceId" min-width="100" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.resourceId || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="项目名称" prop="itemName" min-width="130" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.itemName || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="规格" prop="specification" min-width="120" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.specification || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="数量" prop="quantity" width="80" align="right">
                <template #default="{ row }">
                  {{ row.quantity ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="单位" prop="unitCode" width="70">
                <template #default="{ row }">
                  {{ row.unitCode || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="预计单价" prop="estimatedUnitPrice" width="100" align="right">
                <template #default="{ row }">
                  {{ row.estimatedUnitPrice ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="实际金额" prop="actualAmount" width="100" align="right">
                <template #default="{ row }">
                  {{ row.actualAmount ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.remark || '—' }}
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
        <el-empty v-else :image-size="72" description="暂无详情数据" />
      </div>
      <template #footer>
        <div class="meeting-service-request-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 新增 / 编辑服务申请抽屉 -->
    <el-drawer
      :model-value="formVisible"
      :title="editingId === null ? '新增会议服务申请' : '编辑会议服务申请'"
      size="1120px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-service-request-form__tip"
          title="服务申请单号由系统自动发放；仅草稿（DRAFT）状态允许编辑；申请人留空默认当前操作人；明细随主档整单替换，数量留空默认 1。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="120px">
          <el-row :gutter="12">
            <el-col :span="12">
              <el-form-item label="会议ID" prop="meetingId">
                <el-input v-model="form.meetingId" maxlength="19" placeholder="请输入正式会议ID" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="服务类型" prop="serviceType">
                <el-select v-model="form.serviceType" placeholder="请选择服务类型" style="width: 100%">
                  <el-option
                    v-for="item in MEETING_SERVICE_TYPE_OPTIONS"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="申请人" prop="requestedBy">
                <GadRefInput v-model="form.requestedBy" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="要求完成时间" prop="requiredAt">
                <el-date-picker
                  v-model="form.requiredAt"
                  type="datetime"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  format="YYYY-MM-DD HH:mm:ss"
                  placeholder="请选择要求完成时间"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="服务地点" prop="serviceLocationId">
                <GadRefInput v-model="form.serviceLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择服务地点" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="预计费用" prop="estimatedCost">
                <el-input-number
                  v-model="form.estimatedCost"
                  :min="0"
                  :precision="2"
                  :controls="false"
                  placeholder="可选，>= 0"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="币种" prop="currencyCode">
                <el-input v-model="form.currencyCode" maxlength="8" placeholder="可选，如 CNY" />
              </el-form-item>
            </el-col>
            <el-col :span="24">
              <el-form-item label="服务要求" prop="serviceDescription">
                <el-input
                  v-model="form.serviceDescription"
                  type="textarea"
                  :rows="3"
                  :maxlength="SERVICE_REQUEST_DESCRIPTION_MAX_LEN"
                  show-word-limit
                  placeholder="可选，服务要求说明"
                />
              </el-form-item>
            </el-col>
          </el-row>

          <div class="meeting-service-request-form__lines">
            <div class="meeting-service-request-form__lines-header">
              <span class="meeting-service-request-form__lines-title">服务申请明细（整单替换，可留空）</span>
              <el-button type="primary" link @click="addFormLine">添加明细</el-button>
            </div>
            <el-table :data="form.lines" border size="small" empty-text="暂无服务申请明细">
              <el-table-column label="行号" width="60" align="center">
                <template #default="{ $index }">
                  {{ $index + 1 }}
                </template>
              </el-table-column>
              <el-table-column label="明细类型（必填）" width="150">
                <template #default="{ row }">
                  <el-select v-model="row.itemType" size="small" placeholder="请选择">
                    <el-option
                      v-for="item in MEETING_SERVICE_ITEM_TYPE_OPTIONS"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column label="资源ID" width="110">
                <template #default="{ row }">
                  <el-input v-model="row.resourceId" size="small" maxlength="19" placeholder="可选" />
                </template>
              </el-table-column>
              <el-table-column label="项目名称（必填）" min-width="140">
                <template #default="{ row }">
                  <el-input v-model="row.itemName" size="small" maxlength="200" placeholder="项目名称" />
                </template>
              </el-table-column>
              <el-table-column label="规格" min-width="120">
                <template #default="{ row }">
                  <el-input v-model="row.specification" size="small" maxlength="500" placeholder="规格" />
                </template>
              </el-table-column>
              <el-table-column label="数量（> 0）" width="100">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.quantity"
                    size="small"
                    :min="0"
                    :precision="2"
                    :controls="false"
                    placeholder="默认 1"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="单位" width="80">
                <template #default="{ row }">
                  <el-input v-model="row.unitCode" size="small" maxlength="32" placeholder="单位" />
                </template>
              </el-table-column>
              <el-table-column label="预计单价" width="100">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.estimatedUnitPrice"
                    size="small"
                    :min="0"
                    :precision="2"
                    :controls="false"
                    placeholder="可选"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="实际金额" width="100">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.actualAmount"
                    size="small"
                    :min="0"
                    :precision="2"
                    :controls="false"
                    placeholder="可选"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="备注" min-width="130">
                <template #default="{ row }">
                  <el-input v-model="row.remark" size="small" maxlength="500" placeholder="备注" />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="70" align="center" fixed="right">
                <template #default="{ $index }">
                  <el-button link type="danger" size="small" @click="removeFormLine($index)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
            <div class="meeting-service-request-form__lines-tip">
              明细行号按列表顺序自动编号；明细类型、项目名称必填，数量必须大于 0。
            </div>
          </div>
        </el-form>
      </div>
      <template #footer>
        <div class="meeting-service-request-form__footer">
          <el-button :disabled="formSubmitting || formLoading" @click="handleFormVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" :disabled="formLoading" @click="submitForm">确 定</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 动作对话框 -->
    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="580px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-service-request-action__tip"
        :title="actionAlert"
      />
      <el-form ref="actionRef" :model="actionForm" :rules="actionRules" label-width="120px">
        <el-form-item v-if="actionRow" label="服务申请">
          <span>
            {{ actionRow.serviceNo || actionRow.id }}（{{ serviceRequestStatusLabel(actionRow.status) }}）
          </span>
        </el-form-item>
        <el-form-item v-if="actionType === 'assign'" label="执行责任人" prop="assignedTo">
          <GadRefInput v-model="actionForm.assignedTo" kind="user" :company-id="companyKey" clearable placeholder="请选择执行责任人" />
        </el-form-item>
        <el-form-item v-if="actionType === 'complete'" label="执行结果" prop="resultDescription">
          <el-input
            v-model="actionForm.resultDescription"
            type="textarea"
            :rows="4"
            :maxlength="SERVICE_REQUEST_RESULT_MAX_LEN"
            show-word-limit
            placeholder="必填，请输入执行结果"
          />
        </el-form-item>
        <el-form-item v-else :label="actionType === 'reject' ? '驳回原因' : actionType === 'cancel' ? '取消原因' : '说明'" prop="reason">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="3"
            :maxlength="SERVICE_REQUEST_REASON_MAX_LEN"
            show-word-limit
            :placeholder="
              actionType === 'reject'
                ? '必填，请输入驳回原因'
                : actionType === 'cancel'
                  ? '必填，请输入取消原因'
                  : actionType === 'assign'
                    ? '可选，指派说明'
                    : '可选，写入操作说明'
            "
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-service-request-action__footer">
          <el-button :disabled="actionSubmitting" @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确 定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-service-request-page__alert {
  margin-bottom: 12px;
}

.meeting-service-request-page__filter {
  margin-bottom: 12px;
}

.meeting-service-request-page__filter :deep(.el-form-item) {
  margin-bottom: 12px;
  margin-right: 12px;
}

.meeting-service-request-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-service-request-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-service-request-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-service-request-detail__text {
  white-space: pre-wrap;
  word-break: break-word;
}

.meeting-service-request-detail__lines {
  margin-top: 16px;
}

.meeting-service-request-detail__lines-title,
.meeting-service-request-form__lines-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
}

.meeting-service-request-form__lines {
  margin-top: 8px;
}

.meeting-service-request-form__lines-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-service-request-form__lines-header .meeting-service-request-form__lines-title {
  margin-bottom: 0;
}

.meeting-service-request-form__lines-tip {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}

.meeting-service-request-detail__footer,
.meeting-service-request-form__footer,
.meeting-service-request-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-service-request-form__tip,
.meeting-service-request-action__tip {
  margin-bottom: 12px;
}
</style>
