<script setup name="GadAffairServiceRequest" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { ArrowDown } from '@element-plus/icons-vue'

import {
  acceptServiceRequest,
  assignServiceRequest,
  cancelServiceRequest,
  completeServiceRequest,
  confirmServiceRequest,
  createServiceRequest,
  evaluateServiceRequest,
  getServiceRequest,
  getServiceRequestEvaluation,
  listServiceRequestHandlingRecords,
  listServiceRequests,
  processServiceRequest,
  rejectServiceRequest,
  reopenServiceRequest,
  submitServiceRequest,
  transferServiceRequest,
  updateServiceRequest,
  waitServiceRequest,
  withdrawServiceRequest
} from '@/api/gad/affair/service-request'
import {
  listServiceItemRequirements,
  listServiceItems
} from '@/api/gad/affair/service-item'
import {
  SERVICE_LINE_STATUS_OPTIONS,
  SERVICE_PRIORITY_OPTIONS,
  SERVICE_REQUEST_STATUS_OPTIONS,
  serviceHandlingTypeLabel,
  serviceLineStatusLabel,
  serviceLineStatusTagType,
  servicePriorityLabel,
  servicePriorityTagType,
  serviceRequestStatusLabel,
  serviceRequestStatusTagType,
  serviceReviewResultLabel,
  type ServiceEvaluationVO,
  type ServiceHandlingRecordVO,
  type ServiceRequestAction,
  type ServiceRequestActionPayload,
  type ServiceRequestDetailVO,
  type ServiceRequestLineInputPayload,
  type ServiceRequestLineVO,
  type ServiceRequestUpsertPayload,
  type ServiceRequestVO
} from '@/types/gad/affair/service-request'
import type {
  ServiceItemRequirementVO,
  ServiceItemVO
} from '@/types/gad/affair/service-item'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-09 行政事务 - 行政服务申请页面（菜单组件 gad/affair/service-request/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:affair:request:list',
  query: 'gad:affair:request:query',
  add: 'gad:affair:request:add',
  edit: 'gad:affair:request:edit',
  submit: 'gad:affair:request:submit',
  review: 'gad:affair:request:review',
  handle: 'gad:affair:request:handle',
  complete: 'gad:affair:request:complete',
  confirm: 'gad:affair:request:confirm',
  reopen: 'gad:affair:request:reopen',
  withdraw: 'gad:affair:request:withdraw',
  cancel: 'gad:affair:request:cancel',
  evaluate: 'gad:affair:request:evaluate',
  itemList: 'gad:affair:item:list',
  itemQuery: 'gad:affair:item:query'
} as const

type ActionMode =
  | 'accept'
  | 'reject'
  | 'assign'
  | 'transfer'
  | 'process'
  | 'wait'
  | 'complete'
  | 'confirm'
  | 'reopen'
  | 'withdraw'
  | 'cancel'

const ACTION_CODES: Record<ActionMode, ServiceRequestAction> = {
  accept: 'ACCEPT',
  reject: 'REJECT',
  assign: 'ASSIGN',
  transfer: 'TRANSFER',
  process: 'PROCESS',
  wait: 'WAIT',
  complete: 'COMPLETE',
  confirm: 'CONFIRM',
  reopen: 'REOPEN',
  withdraw: 'WITHDRAW',
  cancel: 'CANCEL'
}

const ACTION_PERMS: Record<ActionMode, string> = {
  accept: PERM.review,
  reject: PERM.review,
  assign: PERM.handle,
  transfer: PERM.handle,
  process: PERM.handle,
  wait: PERM.handle,
  complete: PERM.complete,
  confirm: PERM.confirm,
  reopen: PERM.reopen,
  withdraw: PERM.withdraw,
  cancel: PERM.cancel
}

const ACTION_STATUSES: Record<ActionMode, string[]> = {
  accept: ['SUBMITTED'],
  reject: ['SUBMITTED'],
  assign: ['ACCEPTED'],
  transfer: ['ACCEPTED', 'PROCESSING'],
  process: ['ACCEPTED', 'PROCESSING'],
  wait: ['PROCESSING'],
  complete: ['PROCESSING'],
  confirm: ['WAITING_CONFIRM'],
  reopen: ['WAITING_CONFIRM'],
  withdraw: ['SUBMITTED'],
  cancel: ['DRAFT', 'SUBMITTED', 'ACCEPTED', 'PROCESSING']
}

const ACTION_TITLES: Record<ActionMode, string> = {
  accept: '受理服务申请',
  reject: '驳回服务申请',
  assign: '指派处理人',
  transfer: '转交服务申请',
  process: '处理服务申请',
  wait: '置为等待',
  complete: '完成服务申请',
  confirm: '确认服务完成',
  reopen: '重开服务申请',
  withdraw: '撤回服务申请',
  cancel: '取消服务申请'
}

const ACTION_SUCCESS_TEXTS: Record<ActionMode, string> = {
  accept: '服务申请已受理',
  reject: '服务申请已驳回',
  assign: '已指派处理人',
  transfer: '服务申请已转交',
  process: '处理进展已记录',
  wait: '服务申请已置为等待',
  complete: '服务申请已完成',
  confirm: '服务申请已确认完成',
  reopen: '服务申请已重开',
  withdraw: '服务申请已撤回',
  cancel: '服务申请已取消'
}

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

async function confirmAction(message: string, title: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText: '确认',
      cancelButtonText: '取消'
    })
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- 服务项目下拉

const itemOptions = ref<ServiceItemVO[]>([])

async function loadItemOptions(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.itemList)) {
    itemOptions.value = []
    return
  }
  try {
    const result = await listServiceItems({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200,
      status: 'ACTIVE'
    })
    itemOptions.value = result.rows
  } catch {
    itemOptions.value = []
  }
}

function serviceItemLabel(serviceItemId?: string | null): string {
  if (!serviceItemId) return '—'
  const found = itemOptions.value.find((item: ServiceItemVO) => item.id === serviceItemId)
  return found ? `${found.serviceName || found.serviceCode || found.id}` : serviceItemId
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ServiceRequestVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  requestStatus: '',
  priority: '',
  serviceItemId: '',
  applicantId: '',
  keyword: '',
  requestedFrom: '',
  requestedTo: ''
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
  const serviceItemId = query.serviceItemId.trim()
  if (serviceItemId !== '' && !/^\d+$/.test(serviceItemId)) {
    ElMessage.warning('服务项目ID必须为数字')
    return
  }
  const applicantId = query.applicantId.trim()
  if (applicantId !== '' && !/^\d+$/.test(applicantId)) {
    ElMessage.warning('申请人ID必须为数字')
    return
  }
  if (query.requestedFrom && query.requestedTo && query.requestedFrom > query.requestedTo) {
    ElMessage.warning('申请开始时间不能晚于结束时间')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listServiceRequests({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      requestStatus: query.requestStatus || undefined,
      priority: query.priority || undefined,
      serviceItemId: serviceItemId || undefined,
      applicantId: applicantId || undefined,
      keyword: query.keyword.trim() || undefined,
      requestedFrom: query.requestedFrom || undefined,
      requestedTo: query.requestedTo || undefined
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
  query.requestStatus = ''
  query.priority = ''
  query.serviceItemId = ''
  query.applicantId = ''
  query.keyword = ''
  query.requestedFrom = ''
  query.requestedTo = ''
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

// ---------------------------------------------------------------- 行操作可见性

function actionAllowed(row: ServiceRequestVO, action: ServiceRequestAction): boolean {
  const actions = row.availableActions
  if (!Array.isArray(actions) || actions.length === 0) return true
  return actions.includes(action)
}

function canRunAction(row: ServiceRequestVO, mode: ActionMode): boolean {
  if (!hasPermission(ACTION_PERMS[mode])) return false
  if (!ACTION_STATUSES[mode].includes(row.requestStatus ?? '')) return false
  return actionAllowed(row, ACTION_CODES[mode])
}

function canEditRow(row: ServiceRequestVO): boolean {
  return hasPermission(PERM.edit) && row.requestStatus === 'DRAFT' && actionAllowed(row, 'EDIT')
}

function canSubmitRow(row: ServiceRequestVO): boolean {
  return hasPermission(PERM.submit) && row.requestStatus === 'DRAFT' && actionAllowed(row, 'SUBMIT')
}

function canEvaluateRow(row: ServiceRequestVO): boolean {
  return hasPermission(PERM.evaluate) && row.requestStatus === 'COMPLETED' && actionAllowed(row, 'EVALUATE')
}

function hasRowMoreActions(row: ServiceRequestVO): boolean {
  const modes: ActionMode[] = [
    'accept',
    'reject',
    'assign',
    'transfer',
    'process',
    'wait',
    'complete',
    'confirm',
    'reopen',
    'withdraw',
    'cancel'
  ]
  return modes.some((mode: ActionMode) => canRunAction(row, mode))
}

function handleRowCommand(row: ServiceRequestVO, command: string | number | object): void {
  const cmd = String(command)
  if (cmd === 'evaluate') {
    openEvaluate(row)
    return
  }
  const modes: ActionMode[] = [
    'accept',
    'reject',
    'assign',
    'transfer',
    'process',
    'wait',
    'complete',
    'confirm',
    'reopen',
    'withdraw',
    'cancel'
  ]
  const mode = modes.find((item: ActionMode) => item === cmd)
  if (mode) openAction(row, mode)
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ServiceRequestDetailVO | null>(null)
const detailLines = ref<ServiceRequestLineVO[]>([])
const detailRecords = ref<ServiceHandlingRecordVO[]>([])
const detailEvaluation = ref<ServiceEvaluationVO | null>(null)
let detailRequestSeq = 0

async function fetchDetail(id: string, seq: number): Promise<void> {
  const result = await getServiceRequest(id, companyKey.value)
  if (seq !== detailRequestSeq) return
  detail.value = result
  detailLines.value = result.lines ?? []
  detailRecords.value = result.handlingRecords ?? []
  detailEvaluation.value = result.evaluation ?? null
  if (detailRecords.value.length === 0) {
    const records = await listServiceRequestHandlingRecords(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detailRecords.value = records
  }
  if (detailEvaluation.value === null) {
    try {
      const evaluation = await getServiceRequestEvaluation(id, companyKey.value)
      if (seq !== detailRequestSeq) return
      detailEvaluation.value = evaluation
    } catch {
      if (seq !== detailRequestSeq) return
      detailEvaluation.value = null
    }
  }
}

async function openDetail(row: ServiceRequestVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看服务申请详情的权限')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailLines.value = []
  detailRecords.value = []
  detailEvaluation.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    await fetchDetail(row.id, seq)
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function refreshDetailIfOpen(id: string): Promise<void> {
  if (!detailVisible.value || detail.value?.id !== id) return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  try {
    await fetchDetail(id, seq)
  } catch {
    // 列表动作已完成，详情静默刷新失败不提示
  }
}

watch(detailVisible, (visible: boolean) => {
  if (!visible) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
    detailLines.value = []
    detailRecords.value = []
    detailEvaluation.value = null
  }
})

// ---------------------------------------------------------------- 新建 / 编辑（草稿）

interface RequestLineRow {
  requirementId: string
  lineName: string
  lineDescription: string
  requestedQuantity: number | undefined
  unitCode: string
}

interface RequestFormModel {
  serviceItemId: string
  departmentId: string
  departmentName: string
  contactMobile: string
  requestTitle: string
  requestDescription: string
  priority: string
  requestedAt: string
  expectedCompleteAt: string
  locationId: string
  locationSnapshot: string
  remark: string
  lines: RequestLineRow[]
}

function emptyLineRow(): RequestLineRow {
  return {
    requirementId: '',
    lineName: '',
    lineDescription: '',
    requestedQuantity: undefined,
    unitCode: ''
  }
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const editingId = ref('')
const formRef = ref<FormInstance>()
let formLoadSeq = 0
const formRequirements = ref<ServiceItemRequirementVO[]>([])
let formReqSeq = 0

const form = reactive<RequestFormModel>({
  serviceItemId: '',
  departmentId: '',
  departmentName: '',
  contactMobile: '',
  requestTitle: '',
  requestDescription: '',
  priority: 'NORMAL',
  requestedAt: '',
  expectedCompleteAt: '',
  locationId: '',
  locationSnapshot: '',
  remark: '',
  lines: []
})

function resetForm(): void {
  Object.assign(form, {
    serviceItemId: '',
    departmentId: '',
    departmentName: '',
    contactMobile: '',
    requestTitle: '',
    requestDescription: '',
    priority: 'NORMAL',
    requestedAt: '',
    expectedCompleteAt: '',
    locationId: '',
    locationSnapshot: '',
    remark: '',
    lines: [emptyLineRow()]
  })
  editingId.value = ''
  formRequirements.value = []
  formReqSeq += 1
}

function numericIdValidator(label: string, required: boolean) {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) {
        callback(new Error(`请填写${label}`))
        return
      }
      callback()
      return
    }
    if (!/^\d+$/.test(text)) {
      callback(new Error(`${label}必须为数字`))
      return
    }
    callback()
  }
}

const rules: FormRules = {
  serviceItemId: [{ validator: numericIdValidator('服务项目', true), trigger: 'change' }],
  departmentId: [{ validator: numericIdValidator('申请部门ID', false), trigger: 'blur' }],
  departmentName: [{ max: 128, message: '申请部门名称不能超过 128 个字符', trigger: 'blur' }],
  contactMobile: [{ max: 64, message: '联系电话不能超过 64 个字符', trigger: 'blur' }],
  requestTitle: [
    { required: true, message: '请输入申请标题', trigger: 'blur' },
    { max: 255, message: '申请标题不能超过 255 个字符', trigger: 'blur' }
  ],
  requestDescription: [{ max: 3000, message: '申请说明不能超过 3000 个字符', trigger: 'blur' }],
  locationId: [{ validator: numericIdValidator('地点ID', false), trigger: 'blur' }],
  locationSnapshot: [{ max: 500, message: '地点描述不能超过 500 个字符', trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function loadFormRequirements(serviceItemId: string): Promise<void> {
  const seq = formReqSeq + 1
  formReqSeq = seq
  const text = serviceItemId.trim()
  if (text === '' || !/^\d+$/.test(text) || companyKey.value === '' || !hasPermission(PERM.itemQuery)) {
    formRequirements.value = []
    return
  }
  try {
    const result = await listServiceItemRequirements(text, companyKey.value)
    if (seq !== formReqSeq) return
    formRequirements.value = result
  } catch {
    if (seq !== formReqSeq) return
    formRequirements.value = []
  }
}

function handleFormItemChange(value: string): void {
  void loadFormRequirements(value)
  for (const line of form.lines) {
    if (
      line.requirementId !== '' &&
      !formRequirements.value.some((item: ServiceItemRequirementVO) => item.id === line.requirementId)
    ) {
      line.requirementId = ''
    }
  }
}

function handleRequirementChange(line: RequestLineRow): void {
  const found = formRequirements.value.find(
    (item: ServiceItemRequirementVO) => item.id === line.requirementId
  )
  if (!found) return
  if (line.lineName.trim() === '') line.lineName = found.requirementName ?? ''
  if (line.lineDescription.trim() === '') line.lineDescription = found.requirementDesc ?? ''
}

function addLineRow(): void {
  form.lines.push(emptyLineRow())
}

function removeLineRow(index: number): void {
  form.lines.splice(index, 1)
}

function validateLines(): string {
  if (form.lines.length === 0) return '至少需要填写一条申请明细'
  for (let index = 0; index < form.lines.length; index += 1) {
    const line = form.lines[index]
    const no = index + 1
    const name = line.lineName.trim()
    if (name === '') return `第 ${no} 行明细名称不能为空`
    if (name.length > 128) return `第 ${no} 行明细名称不能超过 128 个字符`
    if (line.lineDescription.trim().length > 1000) {
      return `第 ${no} 行明细说明不能超过 1000 个字符`
    }
    if (line.unitCode.trim().length > 32) return `第 ${no} 行单位编码不能超过 32 个字符`
    if (line.requestedQuantity !== undefined && line.requestedQuantity !== null) {
      if (!(line.requestedQuantity > 0)) return `第 ${no} 行申请数量必须大于 0`
    }
    const reqId = line.requirementId.trim()
    if (reqId !== '') {
      if (!/^\d+$/.test(reqId)) return `第 ${no} 行需求项ID必须为数字`
      if (
        formRequirements.value.length > 0 &&
        !formRequirements.value.some((item: ServiceItemRequirementVO) => item.id === reqId)
      ) {
        return `第 ${no} 行所选办理要求不属于当前服务项目`
      }
    }
  }
  return ''
}

function buildUpsertPayload(): ServiceRequestUpsertPayload {
  const lines: ServiceRequestLineInputPayload[] = form.lines.map((line: RequestLineRow) => ({
    requirementId: line.requirementId.trim() || null,
    lineName: line.lineName.trim(),
    lineDescription: line.lineDescription.trim() || null,
    requestedQuantity: line.requestedQuantity ?? null,
    unitCode: line.unitCode.trim() || null
  }))
  return {
    companyId: companyKey.value,
    serviceItemId: form.serviceItemId.trim(),
    departmentId: form.departmentId.trim() || null,
    departmentName: form.departmentName.trim() || null,
    contactMobile: form.contactMobile.trim() || null,
    requestTitle: form.requestTitle.trim(),
    requestDescription: form.requestDescription.trim() || null,
    priority: form.priority || null,
    requestedAt: form.requestedAt || null,
    expectedCompleteAt: form.expectedCompleteAt || null,
    locationId: form.locationId.trim() || null,
    locationSnapshot: form.locationSnapshot.trim() || null,
    remark: form.remark.trim() || null,
    lines
  }
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增服务申请的权限')
    return
  }
  formLoadSeq += 1
  formMode.value = 'create'
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: ServiceRequestVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑服务申请的权限')
    return
  }
  if (row.requestStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的服务申请允许编辑')
    return
  }
  if (!actionAllowed(row, 'EDIT')) {
    ElMessage.warning('当前用户无权编辑该服务申请')
    return
  }
  formMode.value = 'edit'
  resetForm()
  editingId.value = row.id
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
  const seq = formLoadSeq + 1
  formLoadSeq = seq
  formLoading.value = true
  try {
    const data = await getServiceRequest(row.id, companyKey.value)
    if (seq !== formLoadSeq) return
    Object.assign(form, {
      serviceItemId: data.serviceItemId ?? '',
      departmentId: data.departmentId ?? '',
      departmentName: data.departmentName ?? '',
      contactMobile: data.contactMobile ?? '',
      requestTitle: data.requestTitle ?? '',
      requestDescription: data.requestDescription ?? '',
      priority: data.priority ?? 'NORMAL',
      requestedAt: data.requestedAt ?? '',
      expectedCompleteAt: data.expectedCompleteAt ?? '',
      locationId: data.locationId ?? '',
      locationSnapshot: data.locationSnapshot ?? '',
      remark: data.remark ?? '',
      lines:
        data.lines && data.lines.length > 0
          ? data.lines.map((line: ServiceRequestLineVO) => ({
              requirementId: line.requirementId ?? '',
              lineName: line.lineName ?? '',
              lineDescription: line.lineDescription ?? '',
              requestedQuantity:
                line.requestedQuantity === null || line.requestedQuantity === undefined
                  ? undefined
                  : Number(line.requestedQuantity),
              unitCode: line.unitCode ?? ''
            }))
          : [emptyLineRow()]
    })
    form.lines.forEach((line: RequestLineRow) => {
      if (line.requestedQuantity !== undefined && !Number.isFinite(line.requestedQuantity)) {
        line.requestedQuantity = undefined
      }
    })
    await loadFormRequirements(form.serviceItemId)
  } catch (error) {
    if (seq !== formLoadSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formLoadSeq) formLoading.value = false
  }
}

watch(formVisible, (visible: boolean) => {
  if (!visible) {
    formLoadSeq += 1
    formLoading.value = false
    formReqSeq += 1
    formRequirements.value = []
  }
})

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存服务申请')
    return
  }
  if (form.requestedAt && form.expectedCompleteAt && form.expectedCompleteAt < form.requestedAt) {
    ElMessage.warning('预计完成时间不能早于期望办理时间')
    return
  }
  const lineError = validateLines()
  if (lineError !== '') {
    ElMessage.warning(lineError)
    return
  }
  const payload = buildUpsertPayload()
  formSubmitting.value = true
  try {
    if (formMode.value === 'edit') {
      if (editingId.value === '') throw new Error('缺少服务申请 ID')
      await updateServiceRequest(editingId.value, payload)
      ElMessage.success('服务申请草稿已更新')
    } else {
      await createServiceRequest(payload)
      ElMessage.success('服务申请草稿已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 提交 / 撤回 / 取消（简单确认）

async function handleSubmitRow(row: ServiceRequestVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交服务申请的权限')
    return
  }
  const ok = await confirmAction(
    `确认提交服务申请「${row.requestTitle || row.requestNo || row.id}」？提交后需至少一条申请明细，且服务项目必须处于启用状态。`,
    '提交服务申请'
  )
  if (!ok) return
  try {
    await submitServiceRequest(row.id, companyKey.value)
    ElMessage.success('服务申请已提交')
    void getList()
    void refreshDetailIfOpen(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 动作弹窗

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionMode = ref<ActionMode>('accept')
const actionRow = ref<ServiceRequestVO | null>(null)

const actionForm = reactive({
  reason: '',
  comment: '',
  nextHandlerId: '',
  handlingResult: '',
  handlingRemark: '',
  resultDescription: ''
})

const actionTitle = computed(() => ACTION_TITLES[actionMode.value as ActionMode])

function openAction(row: ServiceRequestVO, mode: ActionMode): void {
  if (!hasPermission(ACTION_PERMS[mode])) {
    ElMessage.warning('当前用户没有执行该操作的权限')
    return
  }
  actionMode.value = mode
  actionRow.value = row
  Object.assign(actionForm, {
    reason: '',
    comment: '',
    nextHandlerId: '',
    handlingResult: '',
    handlingRemark: '',
    resultDescription: ''
  })
  actionVisible.value = true
}

function validateActionForm(): string {
  const formData = actionForm
  switch (actionMode.value) {
    case 'accept':
      if (formData.comment.trim().length > 1000) return '受理意见不能超过 1000 个字符'
      return ''
    case 'reject':
      if (formData.reason.trim() === '') return '请输入驳回原因'
      if (formData.reason.trim().length > 1000) return '驳回原因不能超过 1000 个字符'
      return ''
    case 'assign':
    case 'transfer': {
      const nextHandlerId = formData.nextHandlerId.trim()
      if (nextHandlerId === '') return '请输入下一处理人ID'
      if (!/^\d+$/.test(nextHandlerId)) return '下一处理人ID必须为数字'
      if (formData.handlingRemark.trim().length > 1000) return '处理备注不能超过 1000 个字符'
      return ''
    }
    case 'process':
      if (formData.handlingResult.trim().length > 2000) return '处理结果不能超过 2000 个字符'
      if (formData.handlingRemark.trim().length > 1000) return '处理备注不能超过 1000 个字符'
      return ''
    case 'wait':
      if (formData.handlingRemark.trim() === '') return '置为等待时必须填写处理备注'
      if (formData.handlingRemark.trim().length > 1000) return '处理备注不能超过 1000 个字符'
      return ''
    case 'complete':
      if (formData.handlingResult.trim() === '') return '请输入处理结果'
      if (formData.handlingResult.trim().length > 2000) return '处理结果不能超过 2000 个字符'
      if (formData.handlingRemark.trim().length > 1000) return '处理备注不能超过 1000 个字符'
      if (formData.resultDescription.trim().length > 1000) return '结果说明不能超过 1000 个字符'
      return ''
    case 'confirm':
      if (formData.comment.trim().length > 1000) return '确认意见不能超过 1000 个字符'
      return ''
    case 'reopen':
      if (formData.reason.trim() === '') return '请输入重开原因'
      if (formData.reason.trim().length > 1000) return '重开原因不能超过 1000 个字符'
      return ''
    case 'withdraw':
      if (formData.reason.trim().length > 1000) return '撤回原因不能超过 1000 个字符'
      return ''
    case 'cancel':
      if (formData.reason.trim() === '') return '请输入取消原因'
      if (formData.reason.trim().length > 1000) return '取消原因不能超过 1000 个字符'
      return ''
    default:
      return ''
  }
}

function buildActionPayload(): ServiceRequestActionPayload {
  const formData = actionForm
  switch (actionMode.value) {
    case 'accept':
      return { comment: formData.comment.trim() || null }
    case 'reject':
      return { reason: formData.reason.trim() || null }
    case 'assign':
    case 'transfer':
      return {
        nextHandlerId: formData.nextHandlerId.trim() || null,
        handlingRemark: formData.handlingRemark.trim() || null
      }
    case 'process':
      return {
        handlingResult: formData.handlingResult.trim() || null,
        handlingRemark: formData.handlingRemark.trim() || null
      }
    case 'wait':
      return { handlingRemark: formData.handlingRemark.trim() || null }
    case 'complete':
      return {
        handlingResult: formData.handlingResult.trim() || null,
        handlingRemark: formData.handlingRemark.trim() || null,
        resultDescription: formData.resultDescription.trim() || null
      }
    case 'confirm':
      return { comment: formData.comment.trim() || null }
    case 'reopen':
      return { reason: formData.reason.trim() || null }
    case 'withdraw':
      return { reason: formData.reason.trim() || null }
    case 'cancel':
      return { reason: formData.reason.trim() || null }
    default:
      return {}
  }
}

async function dispatchAction(id: string, payload: ServiceRequestActionPayload): Promise<void> {
  const companyId = companyKey.value
  switch (actionMode.value) {
    case 'accept':
      await acceptServiceRequest(id, companyId, payload)
      break
    case 'reject':
      await rejectServiceRequest(id, companyId, payload)
      break
    case 'assign':
      await assignServiceRequest(id, companyId, payload)
      break
    case 'transfer':
      await transferServiceRequest(id, companyId, payload)
      break
    case 'process':
      await processServiceRequest(id, companyId, payload)
      break
    case 'wait':
      await waitServiceRequest(id, companyId, payload)
      break
    case 'complete':
      await completeServiceRequest(id, companyId, payload)
      break
    case 'confirm':
      await confirmServiceRequest(id, companyId, payload)
      break
    case 'reopen':
      await reopenServiceRequest(id, companyId, payload)
      break
    case 'withdraw':
      await withdrawServiceRequest(id, companyId, payload)
      break
    case 'cancel':
      await cancelServiceRequest(id, companyId, payload)
      break
  }
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  const validation = validateActionForm()
  if (validation !== '') {
    ElMessage.warning(validation)
    return
  }
  const mode = actionMode.value as ActionMode
  actionSubmitting.value = true
  try {
    await dispatchAction(row.id, buildActionPayload())
    ElMessage.success(ACTION_SUCCESS_TEXTS[mode])
    actionVisible.value = false
    void getList()
    void refreshDetailIfOpen(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

watch(actionVisible, (visible: boolean) => {
  if (!visible) {
    actionSubmitting.value = false
    actionRow.value = null
  }
})

// ---------------------------------------------------------------- 评价

const evalVisible = ref(false)
const evalSubmitting = ref(false)
const evalRow = ref<ServiceRequestVO | null>(null)
const evalForm = reactive({
  serviceScore: 5,
  responseScore: undefined as number | undefined,
  qualityScore: undefined as number | undefined,
  evaluationContent: ''
})

function openEvaluate(row: ServiceRequestVO): void {
  if (!hasPermission(PERM.evaluate)) {
    ElMessage.warning('当前用户没有评价服务申请的权限')
    return
  }
  evalRow.value = row
  Object.assign(evalForm, {
    serviceScore: 5,
    responseScore: undefined,
    qualityScore: undefined,
    evaluationContent: ''
  })
  evalVisible.value = true
}

function scoreValid(value: number | undefined | null): boolean {
  if (value === undefined || value === null) return true
  return Number.isInteger(value) && value >= 1 && value <= 5
}

async function submitEvaluate(): Promise<void> {
  if (evalSubmitting.value) return
  const row = evalRow.value
  if (!row) return
  if (!scoreValid(evalForm.serviceScore)) {
    ElMessage.warning('服务评分必须为 1-5 的整数')
    return
  }
  if (!scoreValid(evalForm.responseScore)) {
    ElMessage.warning('响应评分必须为 1-5 的整数')
    return
  }
  if (!scoreValid(evalForm.qualityScore)) {
    ElMessage.warning('质量评分必须为 1-5 的整数')
    return
  }
  if (evalForm.evaluationContent.trim().length > 2000) {
    ElMessage.warning('评价内容不能超过 2000 个字符')
    return
  }
  evalSubmitting.value = true
  try {
    await evaluateServiceRequest(row.id, companyKey.value, {
      serviceScore: evalForm.serviceScore,
      responseScore: evalForm.responseScore ?? null,
      qualityScore: evalForm.qualityScore ?? null,
      evaluationContent: evalForm.evaluationContent.trim() || null
    })
    ElMessage.success('评价已提交')
    evalVisible.value = false
    void getList()
    void refreshDetailIfOpen(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    evalSubmitting.value = false
  }
}

watch(evalVisible, (visible: boolean) => {
  if (!visible) {
    evalSubmitting.value = false
    evalRow.value = null
  }
})

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  detailLines.value = []
  detailRecords.value = []
  detailEvaluation.value = null
  formLoadSeq += 1
  formReqSeq += 1
  formVisible.value = false
  formLoading.value = false
  formRequirements.value = []
  actionVisible.value = false
  actionRow.value = null
  evalVisible.value = false
  evalRow.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  itemOptions.value = []
  if (value !== '') {
    void loadItemOptions()
    void getList()
  }
})

onMounted(() => {
  void loadItemOptions()
  void getList()
})
</script>

<template>
  <div class="sr-page app-container">

    <el-card shadow="never" class="sr-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="申请状态">
          <el-select v-model="query.requestStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in SERVICE_REQUEST_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="优先级">
          <el-select v-model="query.priority" clearable placeholder="全部" style="width: 100px">
            <el-option
              v-for="item in SERVICE_PRIORITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="服务项目">
          <el-select
            v-if="itemOptions.length > 0"
            v-model="query.serviceItemId"
            clearable
            filterable
            placeholder="全部"
            style="width: 180px"
          >
            <el-option
              v-for="item in itemOptions"
              :key="item.id"
              :label="item.serviceName || item.serviceCode || item.id"
              :value="item.id"
            />
          </el-select>
          <el-input
            v-else
            v-model="query.serviceItemId"
            clearable
            maxlength="19"
            placeholder="项目ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="申请人">
          <GadRefInput v-model="query.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" style="width: 120px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="申请编号 / 标题"
            style="width: 175px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="期望办理时间">
          <el-date-picker
            v-model="query.requestedFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="开始时间"
            style="width: 175px"
          />
          <span class="sr-page__range-sep">至</span>
          <el-date-picker
            v-model="query.requestedTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="结束时间"
            style="width: 175px"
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
        <div class="sr-page__toolbar">
          <span class="sr-page__title">行政服务申请</span>
          <div class="sr-page__toolbar-actions">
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
        empty-text="暂无服务申请"
      >
        <el-table-column label="申请编号" prop="requestNo" min-width="145" show-overflow-tooltip />
        <el-table-column label="申请标题" prop="requestTitle" min-width="170" show-overflow-tooltip />
        <el-table-column label="服务项目" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.serviceNameSnapshot || serviceItemLabel(row.serviceItemId) }}
          </template>
        </el-table-column>
        <el-table-column label="申请人" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            <template v-if="row.applicantName">{{ row.applicantName }}</template><GadRefLabel v-else kind="person" :value="row.applicantId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="servicePriorityTagType(row.priority)" size="small">
              {{ servicePriorityLabel(row.priority) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="serviceRequestStatusTagType(row.requestStatus)" size="small">
              {{ serviceRequestStatusLabel(row.requestStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="期望办理时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.requestedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="预计完成时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.expectedCompleteAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="250" fixed="right">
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
              v-if="canEditRow(row)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="canSubmitRow(row)"
              link
              type="success"
              size="small"
              @click="handleSubmitRow(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="canEvaluateRow(row)"
              link
              type="warning"
              size="small"
              @click="openEvaluate(row)"
            >
              评价
            </el-button>
            <el-dropdown
              v-if="hasRowMoreActions(row)"
              trigger="click"
              @command="(command: string | number | object) => handleRowCommand(row, command)"
            >
              <el-button link type="primary" size="small">
                更多
                <el-icon class="el-icon--right"><ArrowDown /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-if="canRunAction(row, 'accept')" command="accept">
                    受理
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'reject')" command="reject">
                    驳回
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'assign')" command="assign">
                    指派
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'transfer')" command="transfer">
                    转交
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'process')" command="process">
                    处理
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'wait')" command="wait">
                    等待
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'complete')" command="complete">
                    完成
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'confirm')" command="confirm">
                    确认完成
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'reopen')" command="reopen">
                    重开
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'withdraw')" command="withdraw">
                    撤回
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canRunAction(row, 'cancel')" command="cancel" divided>
                    取消
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </template>
        </el-table-column>
      </el-table>

      <div class="sr-page__pagination">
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
      :title="formMode === 'edit' ? '编辑服务申请（草稿）' : '新增服务申请（草稿）'"
      size="820px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading" class="sr-form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="sr-form__alert"
          title="保存后为草稿状态；仅草稿可修改，提交时需至少一条申请明细且服务项目处于启用状态；预计完成时间不得早于期望办理时间。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="115px">
          <el-form-item label="服务项目" prop="serviceItemId">
            <el-select
              v-if="itemOptions.length > 0"
              v-model="form.serviceItemId"
              filterable
              placeholder="请选择启用状态的服务项目"
              style="width: 340px"
              @change="handleFormItemChange"
            >
              <el-option
                v-for="item in itemOptions"
                :key="item.id"
                :label="`${item.serviceName || item.serviceCode || item.id}（${item.serviceCode || item.id}）`"
                :value="item.id"
              />
            </el-select>
            <el-input
              v-else
              v-model="form.serviceItemId"
              maxlength="19"
              placeholder="数字服务项目ID"
              style="width: 300px"
              @change="handleFormItemChange"
            />
          </el-form-item>
          <el-form-item label="申请标题" prop="requestTitle">
            <el-input v-model="form.requestTitle" maxlength="255" placeholder="请输入申请标题" />
          </el-form-item>
          <el-form-item label="优先级">
            <el-radio-group v-model="form.priority">
              <el-radio v-for="item in SERVICE_PRIORITY_OPTIONS" :key="item.value" :value="item.value">
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="申请部门" prop="departmentId">
            <GadRefInput v-model="form.departmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择申请部门" style="width: 260px" />
          </el-form-item>
          <el-form-item label="申请部门名称" prop="departmentName">
            <el-input v-model="form.departmentName" maxlength="128" placeholder="选填" style="width: 300px" />
          </el-form-item>
          <el-form-item label="联系电话" prop="contactMobile">
            <el-input v-model="form.contactMobile" maxlength="64" placeholder="选填" style="width: 240px" />
          </el-form-item>
          <el-form-item label="期望办理时间">
            <el-date-picker
              v-model="form.requestedAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="预计完成时间">
            <el-date-picker
              v-model="form.expectedCompleteAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，不得早于期望办理时间"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item label="地点" prop="locationId">
            <GadRefInput v-model="form.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点" style="width: 260px" />
          </el-form-item>
          <el-form-item label="地点描述" prop="locationSnapshot">
            <el-input v-model="form.locationSnapshot" maxlength="500" placeholder="选填" />
          </el-form-item>
          <el-form-item label="申请说明" prop="requestDescription">
            <el-input
              v-model="form.requestDescription"
              type="textarea"
              :rows="3"
              maxlength="3000"
              show-word-limit
              placeholder="选填，申请背景与详细说明"
            />
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="form.remark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>

        <div class="sr-lines">
          <div class="sr-lines__header">
            <span class="sr-lines__title">申请明细（至少 1 条）</span>
            <el-button type="primary" plain size="small" @click="addLineRow">新增明细行</el-button>
          </div>
          <el-table :data="form.lines" border size="small" empty-text="暂无明细，请点击「新增明细行」">
            <el-table-column label="办理要求" width="170">
              <template #default="{ row }">
                <el-select
                  v-if="formRequirements.length > 0"
                  v-model="row.requirementId"
                  clearable
                  size="small"
                  placeholder="选填"
                  @change="handleRequirementChange(row)"
                >
                  <el-option
                    v-for="item in formRequirements"
                    :key="item.id"
                    :label="item.requirementName || item.id"
                    :value="item.id"
                  />
                </el-select>
                <el-input
                  v-else
                  v-model="row.requirementId"
                  size="small"
                  maxlength="19"
                  placeholder="选填，ID"
                />
              </template>
            </el-table-column>
            <el-table-column label="明细名称（必填）" min-width="170">
              <template #default="{ row }">
                <el-input v-model="row.lineName" size="small" maxlength="128" placeholder="必填" />
              </template>
            </el-table-column>
            <el-table-column label="明细说明" min-width="190">
              <template #default="{ row }">
                <el-input
                  v-model="row.lineDescription"
                  size="small"
                  maxlength="1000"
                  placeholder="选填"
                />
              </template>
            </el-table-column>
            <el-table-column label="数量" width="120">
              <template #default="{ row }">
                <el-input-number
                  v-model="row.requestedQuantity"
                  size="small"
                  :min="0.01"
                  :step="1"
                  :precision="2"
                  controls-position="right"
                  style="width: 100px"
                />
              </template>
            </el-table-column>
            <el-table-column label="单位" width="95">
              <template #default="{ row }">
                <el-input v-model="row.unitCode" size="small" maxlength="32" placeholder="选填" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="70" align="center">
              <template #default="{ $index }">
                <el-button link type="danger" size="small" @click="removeLineRow($index)">
                  删除
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </div>
      <template #footer>
        <div class="sr-form__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存草稿' : '创建草稿' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="行政服务申请详情" size="840px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="申请编号">
              {{ detail.requestNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="serviceRequestStatusTagType(detail.requestStatus)" size="small">
                {{ serviceRequestStatusLabel(detail.requestStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="申请标题" :span="2">
              {{ detail.requestTitle || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="服务项目">
              {{ detail.serviceNameSnapshot || serviceItemLabel(detail.serviceItemId) }}
            </el-descriptions-item>
            <el-descriptions-item label="服务编码">
              {{ detail.serviceCodeSnapshot || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="申请人">
              {{ detail.applicantName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="申请人">
              <GadRefLabel kind="person" :value="detail.applicantId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="申请部门">
              {{ detail.departmentName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="申请部门">
              <GadRefLabel kind="department" :value="detail.departmentId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="联系电话">
              {{ detail.contactMobile || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="优先级">
              <el-tag :type="servicePriorityTagType(detail.priority)" size="small">
                {{ servicePriorityLabel(detail.priority) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="期望办理时间">
              {{ formatDateTime(detail.requestedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="预计完成时间">
              {{ formatDateTime(detail.expectedCompleteAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="地点描述">
              {{ detail.locationSnapshot || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="地点">
              <GadRefLabel kind="location" :value="detail.locationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="审核结果">
              {{ serviceReviewResultLabel(detail.reviewResult) }}
            </el-descriptions-item>
            <el-descriptions-item label="审核人">
              <GadRefLabel kind="person" :value="detail.reviewedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="审核时间">
              {{ formatDateTime(detail.reviewedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="确认时间">
              {{ formatDateTime(detail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="完成时间">
              {{ formatDateTime(detail.completedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="确认人">
              <GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="版本号">
              {{ detail.version ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="申请说明" :span="2">
              {{ detail.requestDescription || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="审核意见" :span="2">
              {{ detail.reviewComment || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ detail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="sr-detail__section">
            <h4 class="sr-detail__title">申请明细</h4>
            <el-table :data="detailLines" border size="small" empty-text="暂无明细">
              <el-table-column label="行号" prop="lineNo" width="65" align="center">
                <template #default="{ row }">
                  {{ row.lineNo ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="明细名称" prop="lineName" min-width="140" show-overflow-tooltip />
              <el-table-column label="明细说明" prop="lineDescription" min-width="170" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.lineDescription || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="数量 / 单位" width="110" align="center">
                <template #default="{ row }">
                  {{ row.requestedQuantity ?? '—' }} {{ row.unitCode || '' }}
                </template>
              </el-table-column>
              <el-table-column label="行状态" width="90" align="center">
                <template #default="{ row }">
                  <el-tag :type="serviceLineStatusTagType(row.lineStatus)" size="small">
                    {{ serviceLineStatusLabel(row.lineStatus) }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="结果说明" prop="resultDescription" min-width="150" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.resultDescription || '—' }}
                </template>
              </el-table-column>
            </el-table>
            <div class="sr-detail__legend">
              <span>行状态枚举：</span>
              <el-tag
                v-for="item in SERVICE_LINE_STATUS_OPTIONS"
                :key="item.value"
                :type="serviceLineStatusTagType(item.value)"
                size="small"
                class="sr-detail__legend-tag"
              >
                {{ item.label }}
              </el-tag>
            </div>
          </div>

          <div class="sr-detail__section">
            <h4 class="sr-detail__title">处理记录</h4>
            <el-table :data="detailRecords" border size="small" empty-text="暂无处理记录">
              <el-table-column label="处理单号" prop="handlingNo" min-width="135" show-overflow-tooltip />
              <el-table-column label="处理类型" width="85" align="center">
                <template #default="{ row }">
                  {{ serviceHandlingTypeLabel(row.handlingType) }}
                </template>
              </el-table-column>
              <el-table-column label="处理人" min-width="100" show-overflow-tooltip>
                <template #default="{ row }">
                  <template v-if="row.handlerName">{{ row.handlerName }}</template><GadRefLabel v-else kind="person" :value="row.handlerId" :company-id="companyKey" />
                </template>
              </el-table-column>
              <el-table-column label="下一处理人" width="110" align="center">
                <template #default="{ row }">
                  <GadRefLabel kind="person" :value="row.nextHandlerId" :company-id="companyKey" />
                </template>
              </el-table-column>
              <el-table-column label="处理结果" prop="handlingResult" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.handlingResult || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="处理备注" prop="handlingRemark" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.handlingRemark || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="处理时间" width="160">
                <template #default="{ row }">
                  {{ formatDateTime(row.handledAt) }}
                </template>
              </el-table-column>
            </el-table>
          </div>

          <div class="sr-detail__section">
            <h4 class="sr-detail__title">服务评价</h4>
            <el-descriptions v-if="detailEvaluation" :column="2" border size="small">
              <el-descriptions-item label="评价人">
                <template v-if="detailEvaluation.evaluatorName">{{ detailEvaluation.evaluatorName }}</template><GadRefLabel v-else kind="person" :value="detailEvaluation.evaluatorId" :company-id="companyKey" />
              </el-descriptions-item>
              <el-descriptions-item label="评价时间">
                {{ formatDateTime(detailEvaluation.evaluatedAt || detailEvaluation.createdAt) }}
              </el-descriptions-item>
              <el-descriptions-item label="服务评分">
                {{ detailEvaluation.serviceScore ?? '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="响应评分">
                {{ detailEvaluation.responseScore ?? '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="质量评分">
                {{ detailEvaluation.qualityScore ?? '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="评价内容" :span="2">
                {{ detailEvaluation.evaluationContent || '—' }}
              </el-descriptions-item>
            </el-descriptions>
            <el-empty v-else :image-size="60" description="暂无评价" />
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      :title="actionTitle"
      width="540px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="sr-dialog__tip">
        申请标题：{{ actionRow?.requestTitle || '—' }}（状态：{{ serviceRequestStatusLabel(actionRow?.requestStatus) }}）
      </p>
      <el-form label-width="105px" @submit.prevent>
        <template v-if="actionMode === 'accept' || actionMode === 'confirm'">
          <el-form-item :label="actionMode === 'accept' ? '受理意见' : '确认意见'">
            <el-input
              v-model="actionForm.comment"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </template>
        <template v-else-if="actionMode === 'reject' || actionMode === 'reopen' || actionMode === 'cancel'">
          <el-form-item label="原因" required>
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              :placeholder="actionMode === 'reject' ? '请输入驳回原因' : actionMode === 'reopen' ? '请输入重开原因' : '请输入取消原因'"
            />
          </el-form-item>
        </template>
        <template v-else-if="actionMode === 'withdraw'">
          <el-form-item label="撤回原因">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </template>
        <template v-else-if="actionMode === 'assign' || actionMode === 'transfer'">
          <el-form-item label="下一处理人" required>
            <GadRefInput v-model="actionForm.nextHandlerId" kind="user" :company-id="companyKey" clearable placeholder="请选择下一处理人" style="width: 240px" />
          </el-form-item>
          <el-form-item label="处理备注">
            <el-input
              v-model="actionForm.handlingRemark"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </template>
        <template v-else-if="actionMode === 'process'">
          <el-form-item label="处理结果">
            <el-input
              v-model="actionForm.handlingResult"
              type="textarea"
              :rows="2"
              maxlength="2000"
              show-word-limit
              placeholder="选填，当前处理进展"
            />
          </el-form-item>
          <el-form-item label="处理备注">
            <el-input
              v-model="actionForm.handlingRemark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </template>
        <template v-else-if="actionMode === 'wait'">
          <el-form-item label="处理备注" required>
            <el-input
              v-model="actionForm.handlingRemark"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="请输入等待原因与说明"
            />
          </el-form-item>
        </template>
        <template v-else-if="actionMode === 'complete'">
          <el-form-item label="处理结果" required>
            <el-input
              v-model="actionForm.handlingResult"
              type="textarea"
              :rows="2"
              maxlength="2000"
              show-word-limit
              placeholder="请输入处理结果"
            />
          </el-form-item>
          <el-form-item label="处理备注">
            <el-input
              v-model="actionForm.handlingRemark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
          <el-form-item label="结果说明">
            <el-input
              v-model="actionForm.resultDescription"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填，给申请人的结果说明"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取 消</el-button>
        <el-button
          :type="actionMode === 'reject' || actionMode === 'cancel' ? 'danger' : 'primary'"
          :loading="actionSubmitting"
          @click="submitAction"
        >
          确认{{ actionTitle }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="evalVisible"
      title="服务评价"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="sr-dialog__tip">
        申请标题：{{ evalRow?.requestTitle || '—' }}（{{ evalRow?.requestNo || '—' }}）
      </p>
      <el-form label-width="100px" @submit.prevent>
        <el-form-item label="服务评分" required>
          <el-input-number
            v-model="evalForm.serviceScore"
            :min="1"
            :max="5"
            :step="1"
            :precision="0"
            controls-position="right"
            style="width: 150px"
          />
          <span class="sr-dialog__hint">1-5 分，必填</span>
        </el-form-item>
        <el-form-item label="响应评分">
          <el-input-number
            v-model="evalForm.responseScore"
            :min="1"
            :max="5"
            :step="1"
            :precision="0"
            controls-position="right"
            placeholder="选填"
            style="width: 150px"
          />
        </el-form-item>
        <el-form-item label="质量评分">
          <el-input-number
            v-model="evalForm.qualityScore"
            :min="1"
            :max="5"
            :step="1"
            :precision="0"
            controls-position="right"
            placeholder="选填"
            style="width: 150px"
          />
        </el-form-item>
        <el-form-item label="评价内容">
          <el-input
            v-model="evalForm.evaluationContent"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="选填，评价说明"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="evalVisible = false">取 消</el-button>
        <el-button type="primary" :loading="evalSubmitting" @click="submitEvaluate">
          提交评价
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.sr-page__alert {
  margin-bottom: 12px;
}

.sr-page__filter {
  margin-bottom: 12px;
}

.sr-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.sr-page__range-sep {
  margin: 0 6px;
  color: var(--el-text-color-secondary);
}

.sr-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sr-page__title {
  font-size: 15px;
  font-weight: 600;
}

.sr-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.sr-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.sr-form {
  padding: 0 12px;
}

.sr-form__alert {
  margin-bottom: 12px;
}

.sr-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.sr-lines {
  margin-top: 4px;
}

.sr-lines__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.sr-lines__title {
  font-size: 14px;
  font-weight: 600;
}

.sr-detail__section {
  margin-top: 16px;
}

.sr-detail__title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.sr-detail__legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.sr-detail__legend-tag {
  margin-left: 2px;
}

.sr-dialog__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.sr-dialog__hint {
  margin-left: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
