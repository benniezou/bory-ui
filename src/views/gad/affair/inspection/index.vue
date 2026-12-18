<script setup name="GadAffairInspection" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelInspectionRecord,
  cancelInspectionRectification,
  changeInspectionPlanStatus,
  completeInspectionRecord,
  completeInspectionRectification,
  confirmInspectionRecord,
  createInspectionPlan,
  createInspectionRecord,
  getInspectionPlan,
  getInspectionRecord,
  getInspectionRectification,
  listInspectionPlanItems,
  listInspectionPlans,
  listInspectionRecords,
  listInspectionRectifications,
  processInspectionRectification,
  recheckInspectionRectification,
  replaceInspectionPlanItems,
  updateInspectionPlan,
  updateInspectionRecord
} from '@/api/gad/affair/inspection'
import {
  INSPECTION_FAILURE_SEVERITY_OPTIONS,
  INSPECTION_FREQUENCY_OPTIONS,
  INSPECTION_ITEM_RESULT_TYPE_OPTIONS,
  INSPECTION_PLAN_EDITABLE_STATUSES,
  INSPECTION_PLAN_STATUS_OPTIONS,
  INSPECTION_RECHECK_DECISION_OPTIONS,
  INSPECTION_RECORD_STATUS_OPTIONS,
  INSPECTION_RECTIFICATION_STATUS_OPTIONS,
  INSPECTION_RESULT_OPTIONS,
  INSPECTION_RESULT_STATUS_OPTIONS,
  INSPECTION_TYPE_OPTIONS,
  inspectionFailureSeverityLabel,
  inspectionFrequencyLabel,
  inspectionItemResultTypeLabel,
  inspectionPlanNextStatuses,
  inspectionPlanStatusLabel,
  inspectionPlanStatusTagType,
  inspectionRecordStatusLabel,
  inspectionRecordStatusTagType,
  inspectionRectificationStatusLabel,
  inspectionRectificationStatusTagType,
  inspectionResultLabel,
  inspectionResultStatusLabel,
  inspectionResultStatusTagType,
  inspectionResultTagType,
  inspectionTypeLabel,
  type InspectionItemInputPayload,
  type InspectionItemVO,
  type InspectionPlanStatus,
  type InspectionPlanUpsertPayload,
  type InspectionPlanVO,
  type InspectionRecordDetailVO,
  type InspectionRecordUpsertPayload,
  type InspectionRecordVO,
  type InspectionRectificationVO,
  type InspectionResultVO
} from '@/types/gad/affair/inspection'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-09 行政事务 - 行政巡检页面（菜单组件 gad/affair/inspection/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:affair:inspection:list',
  query: 'gad:affair:inspection:query',
  plan: 'gad:affair:inspection:plan',
  item: 'gad:affair:inspection:item',
  record: 'gad:affair:inspection:record',
  confirm: 'gad:affair:inspection:confirm',
  cancel: 'gad:affair:inspection:cancel',
  rectify: 'gad:affair:inspection:rectify',
  recheck: 'gad:affair:inspection:recheck'
} as const

type TabName = 'plans' | 'records' | 'rectifications'
type RectActionMode = 'process' | 'complete' | 'recheck' | 'cancel'

const RECT_ACTION_TITLES: Record<RectActionMode, string> = {
  process: '开始整改处理',
  complete: '提交整改完成',
  recheck: '整改复查',
  cancel: '取消整改'
}

const RECT_ACTION_SUCCESS: Record<RectActionMode, string> = {
  process: '整改处理已更新',
  complete: '整改完成已提交，等待复查',
  recheck: '整改复查已完成',
  cancel: '整改已取消'
}

const RECT_CANCELLABLE_STATUSES: string[] = ['OPEN', 'PROCESSING', 'WAITING_RECHECK']
const RECT_PROCESSABLE_STATUSES: string[] = ['OPEN', 'PROCESSING']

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

function recheckResultLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_RECHECK_DECISION_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

function recheckResultTagType(value?: string | null): 'success' | 'danger' | 'info' {
  if (value === 'PASS') return 'success'
  if (value === 'FAIL') return 'danger'
  return 'info'
}

// ---------------------------------------------------------------- Tab

const activeTab = ref<TabName>('plans')

function handleTabChange(name: string | number): void {
  const tab = String(name)
  if (tab === 'records') {
    activeTab.value = 'records'
    if (!recordsLoaded.value) void getRecordList()
  } else if (tab === 'rectifications') {
    activeTab.value = 'rectifications'
    if (!rectLoaded.value) void getRectList()
  } else {
    activeTab.value = 'plans'
    if (!plansLoaded.value) void getPlanList()
  }
}

// ---------------------------------------------------------------- 计划选项（供记录页引用）

const planOptions = ref<InspectionPlanVO[]>([])

async function loadPlanOptions(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    planOptions.value = []
    return
  }
  try {
    const result = await listInspectionPlans({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    planOptions.value = result.rows
  } catch {
    planOptions.value = []
  }
}

function planLabel(planId?: string | null): string {
  if (!planId) return '—'
  const found = planOptions.value.find((item: InspectionPlanVO) => item.id === planId)
  if (!found) return planId
  return `${found.planName || found.planCode || found.id}（${inspectionPlanStatusLabel(found.planStatus)}）`
}

// ================================================================ 巡检计划

const plansLoading = ref(false)
const plansLoaded = ref(false)
const planRows = ref<InspectionPlanVO[]>([])
const planTotal = ref(0)

const planQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  inspectionType: '',
  planStatus: '',
  frequencyType: '',
  keyword: ''
})

let planListSeq = 0

async function getPlanList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    planRows.value = []
    planTotal.value = 0
    plansLoaded.value = true
    return
  }
  const seq = planListSeq + 1
  planListSeq = seq
  plansLoading.value = true
  try {
    const result = await listInspectionPlans({
      companyId: companyKey.value,
      pageNum: planQuery.pageNum,
      pageSize: planQuery.pageSize,
      inspectionType: planQuery.inspectionType || undefined,
      planStatus: planQuery.planStatus || undefined,
      frequencyType: planQuery.frequencyType || undefined,
      keyword: planQuery.keyword.trim() || undefined
    })
    if (seq !== planListSeq) return
    planRows.value = result.rows
    planTotal.value = result.total
    plansLoaded.value = true
  } catch (error) {
    if (seq !== planListSeq) return
    planRows.value = []
    planTotal.value = 0
    plansLoaded.value = true
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === planListSeq) plansLoading.value = false
  }
}

function handlePlanQuery(): void {
  planQuery.pageNum = 1
  void getPlanList()
}

function resetPlanQuery(): void {
  planQuery.inspectionType = ''
  planQuery.planStatus = ''
  planQuery.frequencyType = ''
  planQuery.keyword = ''
  planQuery.pageNum = 1
  void getPlanList()
}

function handlePlanPageChange(page: number): void {
  planQuery.pageNum = page
  void getPlanList()
}

function handlePlanSizeChange(size: number): void {
  planQuery.pageSize = size
  planQuery.pageNum = 1
  void getPlanList()
}

// ---------------------------------------------------------------- 计划详情

const planDetailVisible = ref(false)
const planDetailLoading = ref(false)
const planDetail = ref<InspectionPlanVO | null>(null)
const planDetailItems = ref<InspectionItemVO[]>([])
let planDetailSeq = 0

async function fetchPlanDetail(id: string, seq: number): Promise<void> {
  const result = await getInspectionPlan(id, companyKey.value)
  if (seq !== planDetailSeq) return
  planDetail.value = result
  try {
    const items = await listInspectionPlanItems(id, companyKey.value)
    if (seq !== planDetailSeq) return
    planDetailItems.value = items
  } catch {
    if (seq !== planDetailSeq) return
    planDetailItems.value = []
  }
}

async function openPlanDetail(row: InspectionPlanVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看巡检计划详情的权限')
    return
  }
  const seq = planDetailSeq + 1
  planDetailSeq = seq
  planDetail.value = null
  planDetailItems.value = []
  planDetailVisible.value = true
  planDetailLoading.value = true
  try {
    await fetchPlanDetail(row.id, seq)
  } catch (error) {
    if (seq !== planDetailSeq) return
    ElMessage.error(errorMessage(error))
    planDetailVisible.value = false
  } finally {
    if (seq === planDetailSeq) planDetailLoading.value = false
  }
}

async function refreshPlanDetailIfOpen(id: string): Promise<void> {
  if (!planDetailVisible.value || planDetail.value?.id !== id) return
  const seq = planDetailSeq + 1
  planDetailSeq = seq
  try {
    await fetchPlanDetail(id, seq)
  } catch {
    // 详情静默刷新失败不提示
  }
}

watch(planDetailVisible, (visible: boolean) => {
  if (!visible) {
    planDetailSeq += 1
    planDetailLoading.value = false
    planDetail.value = null
    planDetailItems.value = []
  }
})

// ---------------------------------------------------------------- 计划新增 / 编辑

interface PlanFormModel {
  planCode: string
  planName: string
  inspectionType: string
  frequencyType: string
  locationId: string
  responsibleDepartmentId: string
  responsibleEmployeeId: string
  effectiveFrom: string
  effectiveTo: string
  remark: string
}

const planFormVisible = ref(false)
const planFormMode = ref<'create' | 'edit'>('create')
const planFormLoading = ref(false)
const planFormSubmitting = ref(false)
const editingPlanId = ref('')
const planFormRef = ref<FormInstance>()
let planFormSeq = 0

const planForm = reactive<PlanFormModel>({
  planCode: '',
  planName: '',
  inspectionType: '',
  frequencyType: 'AD_HOC',
  locationId: '',
  responsibleDepartmentId: '',
  responsibleEmployeeId: '',
  effectiveFrom: '',
  effectiveTo: '',
  remark: ''
})

function resetPlanForm(): void {
  Object.assign(planForm, {
    planCode: '',
    planName: '',
    inspectionType: '',
    frequencyType: 'AD_HOC',
    locationId: '',
    responsibleDepartmentId: '',
    responsibleEmployeeId: '',
    effectiveFrom: '',
    effectiveTo: '',
    remark: ''
  })
  editingPlanId.value = ''
}

const planRules: FormRules = {
  planCode: [
    { required: true, message: '请输入计划编码', trigger: 'blur' },
    { max: 64, message: '计划编码不能超过 64 个字符', trigger: 'blur' }
  ],
  planName: [
    { required: true, message: '请输入计划名称', trigger: 'blur' },
    { max: 128, message: '计划名称不能超过 128 个字符', trigger: 'blur' }
  ],
  inspectionType: [{ required: true, message: '请选择巡检类型', trigger: 'change' }],
  locationId: [{ validator: numericIdValidator('巡检地点ID', false), trigger: 'blur' }],
  responsibleDepartmentId: [{ validator: numericIdValidator('责任部门ID', false), trigger: 'blur' }],
  responsibleEmployeeId: [{ validator: numericIdValidator('责任员工ID', false), trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function openPlanCreate(): Promise<void> {
  if (!hasPermission(PERM.plan)) {
    ElMessage.warning('当前用户没有新增巡检计划的权限')
    return
  }
  planFormSeq += 1
  planFormMode.value = 'create'
  resetPlanForm()
  planFormVisible.value = true
  await nextTick()
  planFormRef.value?.clearValidate()
}

async function openPlanEdit(row: InspectionPlanVO): Promise<void> {
  if (!hasPermission(PERM.plan)) {
    ElMessage.warning('当前用户没有编辑巡检计划的权限')
    return
  }
  if (!INSPECTION_PLAN_EDITABLE_STATUSES.includes(row.planStatus ?? '')) {
    ElMessage.warning('仅草稿、启用、暂停状态的巡检计划允许编辑')
    return
  }
  planFormMode.value = 'edit'
  resetPlanForm()
  editingPlanId.value = row.id
  planFormVisible.value = true
  await nextTick()
  planFormRef.value?.clearValidate()
  const seq = planFormSeq + 1
  planFormSeq = seq
  planFormLoading.value = true
  try {
    const data = await getInspectionPlan(row.id, companyKey.value)
    if (seq !== planFormSeq) return
    Object.assign(planForm, {
      planCode: data.planCode ?? '',
      planName: data.planName ?? '',
      inspectionType: data.inspectionType ?? '',
      frequencyType: data.frequencyType ?? 'AD_HOC',
      locationId: data.locationId ?? '',
      responsibleDepartmentId: data.responsibleDepartmentId ?? '',
      responsibleEmployeeId: data.responsibleEmployeeId ?? '',
      effectiveFrom: data.effectiveFrom ?? '',
      effectiveTo: data.effectiveTo ?? '',
      remark: data.remark ?? ''
    })
  } catch (error) {
    if (seq !== planFormSeq) return
    ElMessage.error(errorMessage(error))
    planFormVisible.value = false
  } finally {
    if (seq === planFormSeq) planFormLoading.value = false
  }
}

watch(planFormVisible, (visible: boolean) => {
  if (!visible) {
    planFormSeq += 1
    planFormLoading.value = false
  }
})

async function submitPlanForm(): Promise<void> {
  if (planFormSubmitting.value) return
  const instance = planFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存巡检计划')
    return
  }
  if (planForm.effectiveFrom && planForm.effectiveTo && planForm.effectiveFrom > planForm.effectiveTo) {
    ElMessage.warning('生效开始日期不能晚于结束日期')
    return
  }
  const payload: InspectionPlanUpsertPayload = {
    companyId: companyKey.value,
    planCode: planForm.planCode.trim(),
    planName: planForm.planName.trim(),
    inspectionType: planForm.inspectionType,
    locationId: planForm.locationId.trim() || null,
    frequencyType: planForm.frequencyType || null,
    responsibleDepartmentId: planForm.responsibleDepartmentId.trim() || null,
    responsibleEmployeeId: planForm.responsibleEmployeeId.trim() || null,
    effectiveFrom: planForm.effectiveFrom || null,
    effectiveTo: planForm.effectiveTo || null,
    remark: planForm.remark.trim() || null
  }
  planFormSubmitting.value = true
  try {
    if (planFormMode.value === 'edit') {
      if (editingPlanId.value === '') throw new Error('缺少巡检计划 ID')
      await updateInspectionPlan(editingPlanId.value, companyKey.value, payload)
      ElMessage.success('巡检计划已更新')
    } else {
      await createInspectionPlan(payload)
      ElMessage.success('巡检计划已创建')
    }
    planFormVisible.value = false
    void getPlanList()
    void loadPlanOptions()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    planFormSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 计划状态变更

const planStatusVisible = ref(false)
const planStatusSubmitting = ref(false)
const planStatusRow = ref<InspectionPlanVO | null>(null)
const planStatusTarget = ref('')
const planStatusOptions = ref<InspectionPlanStatus[]>([])

function openPlanStatus(row: InspectionPlanVO): void {
  if (!hasPermission(PERM.plan)) {
    ElMessage.warning('当前用户没有变更巡检计划状态的权限')
    return
  }
  const next = inspectionPlanNextStatuses(row.planStatus)
  if (next.length === 0) {
    ElMessage.warning('当前状态没有可变更的目标状态')
    return
  }
  planStatusRow.value = row
  planStatusOptions.value = next
  planStatusTarget.value = next[0]
  planStatusVisible.value = true
}

async function submitPlanStatus(): Promise<void> {
  if (planStatusSubmitting.value) return
  const row = planStatusRow.value
  if (!row) return
  if (!planStatusOptions.value.includes(planStatusTarget.value as InspectionPlanStatus)) {
    ElMessage.warning('请选择合法的目标状态')
    return
  }
  planStatusSubmitting.value = true
  try {
    await changeInspectionPlanStatus(row.id, companyKey.value, planStatusTarget.value)
    ElMessage.success(`巡检计划状态已变更为「${inspectionPlanStatusLabel(planStatusTarget.value)}」`)
    planStatusVisible.value = false
    void getPlanList()
    void loadPlanOptions()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    planStatusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 计划检查项目维护

interface PlanItemRow {
  itemCode: string
  itemName: string
  itemDescription: string
  resultType: string
  requiredFlag: number
  failureSeverity: string
  sortOrder: number | undefined
}

const itemsVisible = ref(false)
const itemsLoading = ref(false)
const itemsSubmitting = ref(false)
const itemsTarget = ref<InspectionPlanVO | null>(null)
const itemRows = ref<PlanItemRow[]>([])
let itemsSeq = 0

const itemsEditable = computed<boolean>(
  () =>
    hasPermission(PERM.item) &&
    INSPECTION_PLAN_EDITABLE_STATUSES.includes(itemsTarget.value?.planStatus ?? '')
)

function emptyPlanItemRow(index: number): PlanItemRow {
  return {
    itemCode: '',
    itemName: '',
    itemDescription: '',
    resultType: 'PASS_FAIL',
    requiredFlag: 1,
    failureSeverity: '',
    sortOrder: index + 1
  }
}

async function openPlanItems(row: InspectionPlanVO): Promise<void> {
  if (!hasPermission(PERM.query) && !hasPermission(PERM.item)) {
    ElMessage.warning('当前用户没有查看或维护检查项目的权限')
    return
  }
  itemsTarget.value = row
  itemRows.value = []
  itemsVisible.value = true
  const seq = itemsSeq + 1
  itemsSeq = seq
  itemsLoading.value = true
  try {
    const result = await listInspectionPlanItems(row.id, companyKey.value)
    if (seq !== itemsSeq) return
    itemRows.value = result.map((item: InspectionItemVO, index: number) => ({
      itemCode: item.itemCode ?? '',
      itemName: item.itemName ?? '',
      itemDescription: item.itemDescription ?? '',
      resultType: item.resultType ?? 'PASS_FAIL',
      requiredFlag: item.requiredFlag ?? 1,
      failureSeverity: item.failureSeverity ?? '',
      sortOrder: item.sortOrder ?? index + 1
    }))
  } catch (error) {
    if (seq !== itemsSeq) return
    ElMessage.error(errorMessage(error))
    itemsVisible.value = false
  } finally {
    if (seq === itemsSeq) itemsLoading.value = false
  }
}

function addPlanItemRow(): void {
  itemRows.value.push(emptyPlanItemRow(itemRows.value.length))
}

function removePlanItemRow(index: number): void {
  itemRows.value.splice(index, 1)
}

function validatePlanItemRows(): string {
  const codes = new Set<string>()
  for (let index = 0; index < itemRows.value.length; index += 1) {
    const row = itemRows.value[index]
    const no = index + 1
    const code = row.itemCode.trim()
    if (code === '') return `第 ${no} 行项目编码不能为空`
    if (code.length > 64) return `第 ${no} 行项目编码不能超过 64 个字符`
    if (codes.has(code)) return `项目编码「${code}」重复，同一计划内必须唯一`
    codes.add(code)
    const name = row.itemName.trim()
    if (name === '') return `第 ${no} 行项目名称不能为空`
    if (name.length > 128) return `第 ${no} 行项目名称不能超过 128 个字符`
    if (row.itemDescription.trim().length > 1000) {
      return `第 ${no} 行项目说明不能超过 1000 个字符`
    }
    if (!INSPECTION_ITEM_RESULT_TYPE_OPTIONS.some((item) => item.value === row.resultType)) {
      return `第 ${no} 行结果类型不合法`
    }
  }
  return ''
}

async function submitPlanItems(): Promise<void> {
  if (itemsSubmitting.value) return
  const plan = itemsTarget.value
  if (!plan) return
  if (!itemsEditable.value) {
    ElMessage.warning('仅草稿、启用、暂停状态且具备项目维护权限时可保存')
    return
  }
  const validation = validatePlanItemRows()
  if (validation !== '') {
    ElMessage.warning(validation)
    return
  }
  const payload: InspectionItemInputPayload[] = itemRows.value.map(
    (row: PlanItemRow, index: number) => ({
      itemCode: row.itemCode.trim(),
      itemName: row.itemName.trim(),
      itemDescription: row.itemDescription.trim() || null,
      resultType: row.resultType || null,
      requiredFlag: row.requiredFlag,
      failureSeverity: row.failureSeverity || null,
      sortOrder: row.sortOrder ?? index + 1
    })
  )
  itemsSubmitting.value = true
  try {
    const updated = await replaceInspectionPlanItems(plan.id, companyKey.value, payload)
    itemRows.value = updated.map((item: InspectionItemVO, index: number) => ({
      itemCode: item.itemCode ?? '',
      itemName: item.itemName ?? '',
      itemDescription: item.itemDescription ?? '',
      resultType: item.resultType ?? 'PASS_FAIL',
      requiredFlag: item.requiredFlag ?? 1,
      failureSeverity: item.failureSeverity ?? '',
      sortOrder: item.sortOrder ?? index + 1
    }))
    ElMessage.success('检查项目已保存')
    itemsVisible.value = false
    void refreshPlanDetailIfOpen(plan.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    itemsSubmitting.value = false
  }
}

watch(itemsVisible, (visible: boolean) => {
  if (!visible) {
    itemsSeq += 1
    itemsLoading.value = false
    itemsSubmitting.value = false
    itemsTarget.value = null
    itemRows.value = []
  }
})

// ================================================================ 巡检记录

const recordsLoading = ref(false)
const recordsLoaded = ref(false)
const recordRows = ref<InspectionRecordVO[]>([])
const recordTotal = ref(0)

const recordQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  planId: '',
  recordStatus: '',
  inspectionResult: '',
  inspectionType: '',
  locationId: '',
  inspectorId: '',
  keyword: '',
  inspectionFrom: '',
  inspectionTo: ''
})

let recordListSeq = 0

async function getRecordList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    recordRows.value = []
    recordTotal.value = 0
    recordsLoaded.value = true
    return
  }
  const planId = recordQuery.planId.trim()
  if (planId !== '' && !/^\d+$/.test(planId)) {
    ElMessage.warning('巡检计划ID必须为数字')
    return
  }
  const locationId = recordQuery.locationId.trim()
  if (locationId !== '' && !/^\d+$/.test(locationId)) {
    ElMessage.warning('巡检地点ID必须为数字')
    return
  }
  const inspectorId = recordQuery.inspectorId.trim()
  if (inspectorId !== '' && !/^\d+$/.test(inspectorId)) {
    ElMessage.warning('巡检人ID必须为数字')
    return
  }
  if (recordQuery.inspectionFrom && recordQuery.inspectionTo && recordQuery.inspectionFrom > recordQuery.inspectionTo) {
    ElMessage.warning('巡检开始时间不能晚于结束时间')
    return
  }
  const seq = recordListSeq + 1
  recordListSeq = seq
  recordsLoading.value = true
  try {
    const result = await listInspectionRecords({
      companyId: companyKey.value,
      pageNum: recordQuery.pageNum,
      pageSize: recordQuery.pageSize,
      planId: planId || undefined,
      recordStatus: recordQuery.recordStatus || undefined,
      inspectionResult: recordQuery.inspectionResult || undefined,
      inspectionType: recordQuery.inspectionType || undefined,
      locationId: locationId || undefined,
      inspectorId: inspectorId || undefined,
      keyword: recordQuery.keyword.trim() || undefined,
      inspectionFrom: recordQuery.inspectionFrom || undefined,
      inspectionTo: recordQuery.inspectionTo || undefined
    })
    if (seq !== recordListSeq) return
    recordRows.value = result.rows
    recordTotal.value = result.total
    recordsLoaded.value = true
  } catch (error) {
    if (seq !== recordListSeq) return
    recordRows.value = []
    recordTotal.value = 0
    recordsLoaded.value = true
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === recordListSeq) recordsLoading.value = false
  }
}

function handleRecordQuery(): void {
  recordQuery.pageNum = 1
  void getRecordList()
}

function resetRecordQuery(): void {
  recordQuery.planId = ''
  recordQuery.recordStatus = ''
  recordQuery.inspectionResult = ''
  recordQuery.inspectionType = ''
  recordQuery.locationId = ''
  recordQuery.inspectorId = ''
  recordQuery.keyword = ''
  recordQuery.inspectionFrom = ''
  recordQuery.inspectionTo = ''
  recordQuery.pageNum = 1
  void getRecordList()
}

function handleRecordPageChange(page: number): void {
  recordQuery.pageNum = page
  void getRecordList()
}

function handleRecordSizeChange(size: number): void {
  recordQuery.pageSize = size
  recordQuery.pageNum = 1
  void getRecordList()
}

function isRecordUnconfirmedCompleted(row: InspectionRecordVO): boolean {
  return row.recordStatus === 'COMPLETED' && !row.confirmedAt
}

function isRecordCancellable(row: InspectionRecordVO): boolean {
  return row.recordStatus === 'DRAFT' || isRecordUnconfirmedCompleted(row)
}

// ---------------------------------------------------------------- 记录详情

const recordDetailVisible = ref(false)
const recordDetailLoading = ref(false)
const recordDetail = ref<InspectionRecordDetailVO | null>(null)
const recordDetailResults = ref<InspectionResultVO[]>([])
let recordDetailSeq = 0

async function openRecordDetail(row: InspectionRecordVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看巡检记录详情的权限')
    return
  }
  const seq = recordDetailSeq + 1
  recordDetailSeq = seq
  recordDetail.value = null
  recordDetailResults.value = []
  recordDetailVisible.value = true
  recordDetailLoading.value = true
  try {
    const result = await getInspectionRecord(row.id, companyKey.value)
    if (seq !== recordDetailSeq) return
    recordDetail.value = result
    recordDetailResults.value = result.results ?? []
  } catch (error) {
    if (seq !== recordDetailSeq) return
    ElMessage.error(errorMessage(error))
    recordDetailVisible.value = false
  } finally {
    if (seq === recordDetailSeq) recordDetailLoading.value = false
  }
}

async function refreshRecordDetailIfOpen(id: string): Promise<void> {
  if (!recordDetailVisible.value || recordDetail.value?.id !== id) return
  const seq = recordDetailSeq + 1
  recordDetailSeq = seq
  try {
    const result = await getInspectionRecord(id, companyKey.value)
    if (seq !== recordDetailSeq) return
    recordDetail.value = result
    recordDetailResults.value = result.results ?? []
  } catch {
    // 详情静默刷新失败不提示
  }
}

watch(recordDetailVisible, (visible: boolean) => {
  if (!visible) {
    recordDetailSeq += 1
    recordDetailLoading.value = false
    recordDetail.value = null
    recordDetailResults.value = []
  }
})

// ---------------------------------------------------------------- 记录新增 / 编辑

interface ResultFormRow {
  inspectionItemId: string
  itemNameSnapshot: string
  resultValue: string
  resultStatus: string
  problemDescription: string
  rectificationRequired: number
  fileRelationId: string
}

interface RecordFormModel {
  planId: string
  inspectionType: string
  locationId: string
  locationSnapshot: string
  inspectionAt: string
  summary: string
  results: ResultFormRow[]
}

function emptyResultRow(): ResultFormRow {
  return {
    inspectionItemId: '',
    itemNameSnapshot: '',
    resultValue: '',
    resultStatus: 'PASS',
    problemDescription: '',
    rectificationRequired: 0,
    fileRelationId: ''
  }
}

function isBlankResultRow(row: ResultFormRow): boolean {
  return (
    row.inspectionItemId === '' &&
    row.itemNameSnapshot.trim() === '' &&
    row.resultValue.trim() === '' &&
    row.problemDescription.trim() === '' &&
    row.fileRelationId.trim() === ''
  )
}

const recordFormVisible = ref(false)
const recordFormMode = ref<'create' | 'edit'>('create')
const recordFormLoading = ref(false)
const recordFormSubmitting = ref(false)
const editingRecordId = ref('')
const recordFormRef = ref<FormInstance>()
const recordPlanItems = ref<InspectionItemVO[]>([])
let recordFormSeq = 0
let recordItemsSeq = 0

const recordForm = reactive<RecordFormModel>({
  planId: '',
  inspectionType: '',
  locationId: '',
  locationSnapshot: '',
  inspectionAt: '',
  summary: '',
  results: []
})

function resetRecordForm(): void {
  Object.assign(recordForm, {
    planId: '',
    inspectionType: '',
    locationId: '',
    locationSnapshot: '',
    inspectionAt: '',
    summary: '',
    results: [emptyResultRow()]
  })
  editingRecordId.value = ''
  recordPlanItems.value = []
  recordItemsSeq += 1
}

const recordRules: FormRules = {
  planId: [{ validator: numericIdValidator('巡检计划ID', false), trigger: 'blur' }],
  inspectionType: [{ required: true, message: '请选择巡检类型', trigger: 'change' }],
  locationId: [{ validator: numericIdValidator('巡检地点ID', false), trigger: 'blur' }],
  locationSnapshot: [{ max: 500, message: '地点描述不能超过 500 个字符', trigger: 'blur' }],
  summary: [{ max: 2000, message: '巡检总结不能超过 2000 个字符', trigger: 'blur' }]
}

async function loadRecordPlanItems(planId: string): Promise<void> {
  const seq = recordItemsSeq + 1
  recordItemsSeq = seq
  const text = planId.trim()
  if (text === '' || !/^\d+$/.test(text) || companyKey.value === '' || !hasPermission(PERM.query)) {
    recordPlanItems.value = []
    return
  }
  try {
    const items = await listInspectionPlanItems(text, companyKey.value)
    if (seq !== recordItemsSeq) return
    recordPlanItems.value = items
  } catch {
    if (seq !== recordItemsSeq) return
    recordPlanItems.value = []
  }
}

function prefillResultsFromPlan(): void {
  if (recordPlanItems.value.length === 0) return
  if (recordForm.results.length === 1 && isBlankResultRow(recordForm.results[0])) {
    recordForm.results = []
  }
  const existing = new Set(
    recordForm.results.map((row: ResultFormRow) => row.inspectionItemId).filter((id: string) => id !== '')
  )
  const activeItems = recordPlanItems.value
    .filter(
      (item: InspectionItemVO) =>
        item.status === null || item.status === undefined || item.status === 'ACTIVE'
    )
    .slice()
    .sort((a: InspectionItemVO, b: InspectionItemVO) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  for (const item of activeItems) {
    if (existing.has(item.id)) continue
    recordForm.results.push({
      inspectionItemId: item.id,
      itemNameSnapshot: item.itemName ?? '',
      resultValue: '',
      resultStatus: '',
      problemDescription: '',
      rectificationRequired: 0,
      fileRelationId: ''
    })
  }
}

async function handleRecordPlanChange(value: string): Promise<void> {
  await loadRecordPlanItems(value)
  const planId = value.trim()
  if (/^\d+$/.test(planId)) {
    const found = planOptions.value.find((item: InspectionPlanVO) => item.id === planId)
    if (found) {
      if (recordForm.inspectionType === '' && found.inspectionType) {
        recordForm.inspectionType = found.inspectionType
      }
      if (recordForm.locationId.trim() === '' && found.locationId) {
        recordForm.locationId = found.locationId
      }
    }
  }
  prefillResultsFromPlan()
}

function handleResultItemSelect(row: ResultFormRow): void {
  const found = recordPlanItems.value.find(
    (item: InspectionItemVO) => item.id === row.inspectionItemId
  )
  if (!found) return
  row.itemNameSnapshot = found.itemName ?? ''
}

function handleResultStatusChange(row: ResultFormRow): void {
  if (row.resultStatus !== 'FAIL') {
    row.rectificationRequired = 0
  }
}

function addResultRow(): void {
  recordForm.results.push(emptyResultRow())
}

function removeResultRow(index: number): void {
  recordForm.results.splice(index, 1)
}

function validateRecordResults(): string {
  if (recordForm.results.length === 0) return '至少需要填写一条检查结果明细'
  for (let index = 0; index < recordForm.results.length; index += 1) {
    const row = recordForm.results[index]
    const no = index + 1
    const itemId = row.inspectionItemId.trim()
    if (itemId !== '' && !/^\d+$/.test(itemId)) return `第 ${no} 行检查项目ID必须为数字`
    if (
      itemId !== '' &&
      recordPlanItems.value.length > 0 &&
      !recordPlanItems.value.some((item: InspectionItemVO) => item.id === itemId)
    ) {
      return `第 ${no} 行检查项目不属于所选巡检计划`
    }
    const name = row.itemNameSnapshot.trim()
    if (name === '') return `第 ${no} 行检查项目名称不能为空`
    if (name.length > 128) return `第 ${no} 行检查项目名称不能超过 128 个字符`
    if (!['PASS', 'FAIL', 'NOT_APPLICABLE'].includes(row.resultStatus)) {
      return `第 ${no} 行请选择检查结果`
    }
    if (row.resultValue.trim().length > 500) return `第 ${no} 行检查值不能超过 500 个字符`
    const problem = row.problemDescription.trim()
    if (row.resultStatus === 'FAIL' && problem === '') {
      return `第 ${no} 行检查结果为不合格时必须填写问题描述`
    }
    if (problem.length > 2000) return `第 ${no} 行问题描述不能超过 2000 个字符`
    if (row.rectificationRequired === 1 && row.resultStatus !== 'FAIL') {
      return `第 ${no} 行仅不合格结果可要求整改`
    }
    const fileId = row.fileRelationId.trim()
    if (fileId !== '' && !/^\d+$/.test(fileId)) return `第 ${no} 行附件ID必须为数字`
  }
  return ''
}

function buildRecordPayload(): InspectionRecordUpsertPayload {
  return {
    companyId: companyKey.value,
    planId: recordForm.planId.trim() || null,
    inspectionType: recordForm.inspectionType || null,
    locationId: recordForm.locationId.trim() || null,
    locationSnapshot: recordForm.locationSnapshot.trim() || null,
    inspectionAt: recordForm.inspectionAt || null,
    summary: recordForm.summary.trim() || null,
    results: recordForm.results.map((row: ResultFormRow) => ({
      inspectionItemId: row.inspectionItemId.trim() || null,
      itemNameSnapshot: row.itemNameSnapshot.trim() || null,
      resultValue: row.resultValue.trim() || null,
      resultStatus: row.resultStatus,
      problemDescription: row.problemDescription.trim() || null,
      rectificationRequired: row.rectificationRequired,
      fileRelationId: row.fileRelationId.trim() || null
    }))
  }
}

async function openRecordCreate(): Promise<void> {
  if (!hasPermission(PERM.record)) {
    ElMessage.warning('当前用户没有新增巡检记录的权限')
    return
  }
  recordFormSeq += 1
  recordFormMode.value = 'create'
  resetRecordForm()
  recordFormVisible.value = true
  await nextTick()
  recordFormRef.value?.clearValidate()
}

async function openRecordEdit(row: InspectionRecordVO): Promise<void> {
  if (!hasPermission(PERM.record)) {
    ElMessage.warning('当前用户没有编辑巡检记录的权限')
    return
  }
  if (row.recordStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的巡检记录允许编辑')
    return
  }
  recordFormMode.value = 'edit'
  resetRecordForm()
  editingRecordId.value = row.id
  recordFormVisible.value = true
  await nextTick()
  recordFormRef.value?.clearValidate()
  const seq = recordFormSeq + 1
  recordFormSeq = seq
  recordFormLoading.value = true
  try {
    const data = await getInspectionRecord(row.id, companyKey.value)
    if (seq !== recordFormSeq) return
    Object.assign(recordForm, {
      planId: data.planId ?? '',
      inspectionType: data.inspectionType ?? '',
      locationId: data.locationId ?? '',
      locationSnapshot: data.locationSnapshot ?? '',
      inspectionAt: data.inspectionAt ?? '',
      summary: data.summary ?? '',
      results:
        data.results && data.results.length > 0
          ? data.results.map((item: InspectionResultVO) => ({
              inspectionItemId: item.inspectionItemId ?? '',
              itemNameSnapshot: item.itemNameSnapshot ?? '',
              resultValue: item.resultValue ?? '',
              resultStatus: item.resultStatus ?? '',
              problemDescription: item.problemDescription ?? '',
              rectificationRequired: item.rectificationRequired ?? 0,
              fileRelationId: item.fileRelationId ?? ''
            }))
          : [emptyResultRow()]
    })
    await loadRecordPlanItems(recordForm.planId)
  } catch (error) {
    if (seq !== recordFormSeq) return
    ElMessage.error(errorMessage(error))
    recordFormVisible.value = false
  } finally {
    if (seq === recordFormSeq) recordFormLoading.value = false
  }
}

watch(recordFormVisible, (visible: boolean) => {
  if (!visible) {
    recordFormSeq += 1
    recordFormLoading.value = false
    recordItemsSeq += 1
    recordPlanItems.value = []
  }
})

async function submitRecordForm(): Promise<void> {
  if (recordFormSubmitting.value) return
  const instance = recordFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存巡检记录')
    return
  }
  const resultError = validateRecordResults()
  if (resultError !== '') {
    ElMessage.warning(resultError)
    return
  }
  const payload = buildRecordPayload()
  recordFormSubmitting.value = true
  try {
    if (recordFormMode.value === 'edit') {
      if (editingRecordId.value === '') throw new Error('缺少巡检记录 ID')
      await updateInspectionRecord(editingRecordId.value, companyKey.value, payload)
      ElMessage.success('巡检记录草稿已更新')
    } else {
      await createInspectionRecord(payload)
      ElMessage.success('巡检记录草稿已创建')
    }
    recordFormVisible.value = false
    void getRecordList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    recordFormSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 记录完成 / 复核 / 取消

async function handleCompleteRecord(row: InspectionRecordVO): Promise<void> {
  if (!hasPermission(PERM.record)) {
    ElMessage.warning('当前用户没有完成巡检记录的权限')
    return
  }
  const ok = await confirmAction(
    `确认完成巡检记录「${row.inspectionNo || row.id}」？完成时将校验计划内必检项目均已作答，不合格项目可能生成整改单，完成后记录不可再编辑。`,
    '完成巡检记录'
  )
  if (!ok) return
  try {
    await completeInspectionRecord(row.id, companyKey.value)
    ElMessage.success('巡检记录已完成')
    void getRecordList()
    void refreshRecordDetailIfOpen(row.id)
    if (rectLoaded.value) void getRectList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function handleConfirmRecord(row: InspectionRecordVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有复核巡检记录的权限')
    return
  }
  const ok = await confirmAction(
    `确认复核通过巡检记录「${row.inspectionNo || row.id}」？复核人不能为巡检人本人。`,
    '复核巡检记录'
  )
  if (!ok) return
  try {
    await confirmInspectionRecord(row.id, companyKey.value)
    ElMessage.success('巡检记录已复核确认')
    void getRecordList()
    void refreshRecordDetailIfOpen(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

const recordCancelVisible = ref(false)
const recordCancelSubmitting = ref(false)
const recordCancelRow = ref<InspectionRecordVO | null>(null)
const recordCancelReason = ref('')

function openRecordCancel(row: InspectionRecordVO): void {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消巡检记录的权限')
    return
  }
  recordCancelRow.value = row
  recordCancelReason.value = ''
  recordCancelVisible.value = true
}

async function submitRecordCancel(): Promise<void> {
  if (recordCancelSubmitting.value) return
  const row = recordCancelRow.value
  if (!row) return
  const reason = recordCancelReason.value.trim()
  if (reason === '') {
    ElMessage.warning('请输入取消原因')
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('取消原因不能超过 1000 个字符')
    return
  }
  recordCancelSubmitting.value = true
  try {
    await cancelInspectionRecord(row.id, companyKey.value, { reason })
    ElMessage.success('巡检记录已取消')
    recordCancelVisible.value = false
    void getRecordList()
    void refreshRecordDetailIfOpen(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    recordCancelSubmitting.value = false
  }
}

// ================================================================ 整改记录

const rectLoading = ref(false)
const rectLoaded = ref(false)
const rectRows = ref<InspectionRectificationVO[]>([])
const rectTotal = ref(0)

const rectQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  rectificationStatus: '',
  responsibleEmployeeId: '',
  inspectionResultId: '',
  keyword: '',
  overdueOnly: false
})

let rectListSeq = 0

async function getRectList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rectRows.value = []
    rectTotal.value = 0
    rectLoaded.value = true
    return
  }
  const responsibleEmployeeId = rectQuery.responsibleEmployeeId.trim()
  if (responsibleEmployeeId !== '' && !/^\d+$/.test(responsibleEmployeeId)) {
    ElMessage.warning('责任人ID必须为数字')
    return
  }
  const inspectionResultId = rectQuery.inspectionResultId.trim()
  if (inspectionResultId !== '' && !/^\d+$/.test(inspectionResultId)) {
    ElMessage.warning('检查结果ID必须为数字')
    return
  }
  const seq = rectListSeq + 1
  rectListSeq = seq
  rectLoading.value = true
  try {
    const result = await listInspectionRectifications({
      companyId: companyKey.value,
      pageNum: rectQuery.pageNum,
      pageSize: rectQuery.pageSize,
      rectificationStatus: rectQuery.rectificationStatus || undefined,
      responsibleEmployeeId: responsibleEmployeeId || undefined,
      inspectionResultId: inspectionResultId || undefined,
      keyword: rectQuery.keyword.trim() || undefined,
      overdueOnly: rectQuery.overdueOnly ? true : undefined
    })
    if (seq !== rectListSeq) return
    rectRows.value = result.rows
    rectTotal.value = result.total
    rectLoaded.value = true
  } catch (error) {
    if (seq !== rectListSeq) return
    rectRows.value = []
    rectTotal.value = 0
    rectLoaded.value = true
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === rectListSeq) rectLoading.value = false
  }
}

function handleRectQuery(): void {
  rectQuery.pageNum = 1
  void getRectList()
}

function resetRectQuery(): void {
  rectQuery.rectificationStatus = ''
  rectQuery.responsibleEmployeeId = ''
  rectQuery.inspectionResultId = ''
  rectQuery.keyword = ''
  rectQuery.overdueOnly = false
  rectQuery.pageNum = 1
  void getRectList()
}

function handleRectPageChange(page: number): void {
  rectQuery.pageNum = page
  void getRectList()
}

function handleRectSizeChange(size: number): void {
  rectQuery.pageSize = size
  rectQuery.pageNum = 1
  void getRectList()
}

// ---------------------------------------------------------------- 整改详情

const rectDetailVisible = ref(false)
const rectDetailLoading = ref(false)
const rectDetail = ref<InspectionRectificationVO | null>(null)
let rectDetailSeq = 0

async function openRectDetail(row: InspectionRectificationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看整改记录详情的权限')
    return
  }
  const seq = rectDetailSeq + 1
  rectDetailSeq = seq
  rectDetail.value = null
  rectDetailVisible.value = true
  rectDetailLoading.value = true
  try {
    const result = await getInspectionRectification(row.id, companyKey.value)
    if (seq !== rectDetailSeq) return
    rectDetail.value = result
  } catch (error) {
    if (seq !== rectDetailSeq) return
    ElMessage.error(errorMessage(error))
    rectDetailVisible.value = false
  } finally {
    if (seq === rectDetailSeq) rectDetailLoading.value = false
  }
}

watch(rectDetailVisible, (visible: boolean) => {
  if (!visible) {
    rectDetailSeq += 1
    rectDetailLoading.value = false
    rectDetail.value = null
  }
})

// ---------------------------------------------------------------- 整改动作

const rectActionVisible = ref(false)
const rectActionSubmitting = ref(false)
const rectActionMode = ref<RectActionMode>('process')
const rectActionRow = ref<InspectionRectificationVO | null>(null)

const rectActionForm = reactive({
  responsibleDepartmentId: '',
  responsibleEmployeeId: '',
  expectedCompleteAt: '',
  completionDescription: '',
  decision: 'PASS',
  remark: '',
  reason: ''
})

const rectActionTitle = computed(() => RECT_ACTION_TITLES[rectActionMode.value as RectActionMode])

function openRectAction(row: InspectionRectificationVO, mode: RectActionMode): void {
  const permMap: Record<RectActionMode, string> = {
    process: PERM.rectify,
    complete: PERM.rectify,
    recheck: PERM.recheck,
    cancel: PERM.rectify
  }
  if (!hasPermission(permMap[mode])) {
    ElMessage.warning('当前用户没有执行该操作的权限')
    return
  }
  rectActionMode.value = mode
  rectActionRow.value = row
  Object.assign(rectActionForm, {
    responsibleDepartmentId: row.responsibleDepartmentId ?? '',
    responsibleEmployeeId: row.responsibleEmployeeId ?? '',
    expectedCompleteAt: row.expectedCompleteAt ?? '',
    completionDescription: '',
    decision: 'PASS',
    remark: '',
    reason: ''
  })
  rectActionVisible.value = true
}

function validateRectAction(): string {
  const formData = rectActionForm
  switch (rectActionMode.value) {
    case 'process': {
      const deptId = formData.responsibleDepartmentId.trim()
      const empId = formData.responsibleEmployeeId.trim()
      if (deptId !== '' && !/^\d+$/.test(deptId)) return '责任部门ID必须为数字'
      if (empId !== '' && !/^\d+$/.test(empId)) return '责任人ID必须为数字'
      return ''
    }
    case 'complete':
      if (formData.completionDescription.trim() === '') return '请输入整改完成说明'
      if (formData.completionDescription.trim().length > 2000) return '整改完成说明不能超过 2000 个字符'
      return ''
    case 'recheck':
      if (formData.decision !== 'PASS' && formData.decision !== 'FAIL') return '请选择复查决定'
      if (formData.remark.trim().length > 1000) return '复查备注不能超过 1000 个字符'
      return ''
    case 'cancel':
      if (formData.reason.trim() === '') return '请输入取消原因'
      if (formData.reason.trim().length > 1000) return '取消原因不能超过 1000 个字符'
      return ''
    default:
      return ''
  }
}

async function submitRectAction(): Promise<void> {
  if (rectActionSubmitting.value) return
  const row = rectActionRow.value
  if (!row) return
  const validation = validateRectAction()
  if (validation !== '') {
    ElMessage.warning(validation)
    return
  }
  const mode = rectActionMode.value as RectActionMode
  const formData = rectActionForm
  rectActionSubmitting.value = true
  try {
    if (mode === 'process') {
      await processInspectionRectification(row.id, companyKey.value, {
        responsibleDepartmentId: formData.responsibleDepartmentId.trim() || null,
        responsibleEmployeeId: formData.responsibleEmployeeId.trim() || null,
        expectedCompleteAt: formData.expectedCompleteAt || null
      })
    } else if (mode === 'complete') {
      await completeInspectionRectification(row.id, companyKey.value, {
        completionDescription: formData.completionDescription.trim()
      })
    } else if (mode === 'recheck') {
      await recheckInspectionRectification(row.id, companyKey.value, {
        decision: formData.decision,
        remark: formData.remark.trim() || null
      })
    } else {
      await cancelInspectionRectification(row.id, companyKey.value, {
        reason: formData.reason.trim() || null
      })
    }
    ElMessage.success(RECT_ACTION_SUCCESS[mode])
    rectActionVisible.value = false
    void getRectList()
    if (rectDetailVisible.value && rectDetail.value?.id === row.id) {
      const seq = rectDetailSeq + 1
      rectDetailSeq = seq
      try {
        const refreshed = await getInspectionRectification(row.id, companyKey.value)
        if (seq === rectDetailSeq) rectDetail.value = refreshed
      } catch {
        // 详情静默刷新失败不提示
      }
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    rectActionSubmitting.value = false
  }
}

watch(rectActionVisible, (visible: boolean) => {
  if (!visible) {
    rectActionSubmitting.value = false
    rectActionRow.value = null
  }
})

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  planListSeq += 1
  plansLoading.value = false
  plansLoaded.value = false
  planDetailSeq += 1
  planDetailVisible.value = false
  planDetailLoading.value = false
  planDetail.value = null
  planDetailItems.value = []
  planFormSeq += 1
  planFormVisible.value = false
  planFormLoading.value = false
  planStatusVisible.value = false
  planStatusRow.value = null
  itemsSeq += 1
  itemsVisible.value = false
  itemsLoading.value = false
  itemsTarget.value = null
  itemRows.value = []
  recordListSeq += 1
  recordsLoading.value = false
  recordsLoaded.value = false
  recordDetailSeq += 1
  recordDetailVisible.value = false
  recordDetailLoading.value = false
  recordDetail.value = null
  recordDetailResults.value = []
  recordFormSeq += 1
  recordItemsSeq += 1
  recordFormVisible.value = false
  recordFormLoading.value = false
  recordPlanItems.value = []
  recordCancelVisible.value = false
  recordCancelRow.value = null
  rectListSeq += 1
  rectLoading.value = false
  rectLoaded.value = false
  rectDetailSeq += 1
  rectDetailVisible.value = false
  rectDetailLoading.value = false
  rectDetail.value = null
  rectActionVisible.value = false
  rectActionRow.value = null
  planRows.value = []
  planTotal.value = 0
  planQuery.pageNum = 1
  recordRows.value = []
  recordTotal.value = 0
  recordQuery.pageNum = 1
  rectRows.value = []
  rectTotal.value = 0
  rectQuery.pageNum = 1
  planOptions.value = []
  if (value !== '') {
    void loadPlanOptions()
    if (activeTab.value === 'plans') void getPlanList()
    else if (activeTab.value === 'records') void getRecordList()
    else void getRectList()
  }
})

onMounted(() => {
  void loadPlanOptions()
  void getPlanList()
})
</script>

<template>
  <div class="ins-page app-container">

    <el-tabs v-model="activeTab" class="ins-page__tabs" @tab-change="handleTabChange">
      <!-- ============================== 巡检计划 ============================== -->
      <el-tab-pane label="巡检计划" name="plans">
        <el-card shadow="never" class="ins-page__filter">
          <el-form :inline="true" :model="planQuery" @submit.prevent="handlePlanQuery">
            <el-form-item label="巡检类型">
              <el-select v-model="planQuery.inspectionType" clearable placeholder="全部" style="width: 130px">
                <el-option
                  v-for="item in INSPECTION_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="计划状态">
              <el-select v-model="planQuery.planStatus" clearable placeholder="全部" style="width: 110px">
                <el-option
                  v-for="item in INSPECTION_PLAN_STATUS_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="巡检频次">
              <el-select v-model="planQuery.frequencyType" clearable placeholder="全部" style="width: 110px">
                <el-option
                  v-for="item in INSPECTION_FREQUENCY_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="关键字">
              <el-input
                v-model="planQuery.keyword"
                clearable
                maxlength="64"
                placeholder="计划编码 / 名称"
                style="width: 190px"
                @keyup.enter="handlePlanQuery"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="plansLoading" @click="handlePlanQuery">查询</el-button>
              <el-button @click="resetPlanQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never">
          <template #header>
            <div class="ins-page__toolbar">
              <span class="ins-page__title">巡检计划</span>
              <div class="ins-page__toolbar-actions">
                <el-button v-if="hasPermission(PERM.plan)" type="primary" @click="openPlanCreate">
                  新增计划
                </el-button>
              </div>
            </div>
          </template>

          <el-table v-loading="plansLoading" :data="planRows" border stripe row-key="id" empty-text="暂无巡检计划">
            <el-table-column label="计划编码" prop="planCode" min-width="125" show-overflow-tooltip />
            <el-table-column label="计划名称" prop="planName" min-width="160" show-overflow-tooltip />
            <el-table-column label="巡检类型" width="100" align="center">
              <template #default="{ row }">
                {{ inspectionTypeLabel(row.inspectionType) }}
              </template>
            </el-table-column>
            <el-table-column label="巡检频次" width="85" align="center">
              <template #default="{ row }">
                {{ inspectionFrequencyLabel(row.frequencyType) }}
              </template>
            </el-table-column>
            <el-table-column label="状态" width="85" align="center">
              <template #default="{ row }">
                <el-tag :type="inspectionPlanStatusTagType(row.planStatus)" size="small">
                  {{ inspectionPlanStatusLabel(row.planStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="生效起" width="110" align="center">
              <template #default="{ row }">
                {{ row.effectiveFrom || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="生效止" width="110" align="center">
              <template #default="{ row }">
                {{ row.effectiveTo || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="责任人" width="95" align="center">
              <template #default="{ row }">
                <GadRefLabel kind="employee" :value="row.responsibleEmployeeId" :company-id="companyKey" />
              </template>
            </el-table-column>
            <el-table-column label="更新时间" width="165">
              <template #default="{ row }">
                {{ formatDateTime(row.updatedAt) }}
              </template>
            </el-table-column>
            <el-table-column label="操作" width="280" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="hasPermission(PERM.query)"
                  link
                  type="primary"
                  size="small"
                  @click="openPlanDetail(row)"
                >
                  查看
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.plan) && INSPECTION_PLAN_EDITABLE_STATUSES.includes(row.planStatus ?? '')"
                  link
                  type="primary"
                  size="small"
                  @click="openPlanEdit(row)"
                >
                  编辑
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.query) || hasPermission(PERM.item)"
                  link
                  type="warning"
                  size="small"
                  @click="openPlanItems(row)"
                >
                  检查项目
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.plan) && inspectionPlanNextStatuses(row.planStatus).length > 0"
                  link
                  type="success"
                  size="small"
                  @click="openPlanStatus(row)"
                >
                  状态变更
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="ins-page__pagination">
            <el-pagination
              :current-page="planQuery.pageNum"
              :page-size="planQuery.pageSize"
              :total="planTotal"
              :page-sizes="[10, 20, 50, 100]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="handlePlanSizeChange"
              @current-change="handlePlanPageChange"
            />
          </div>
        </el-card>
      </el-tab-pane>

      <!-- ============================== 巡检记录 ============================== -->
      <el-tab-pane label="巡检记录" name="records">
        <el-card shadow="never" class="ins-page__filter">
          <el-form :inline="true" :model="recordQuery" @submit.prevent="handleRecordQuery">
            <el-form-item label="巡检计划">
              <el-select
                v-if="planOptions.length > 0"
                v-model="recordQuery.planId"
                clearable
                filterable
                placeholder="全部"
                style="width: 180px"
              >
                <el-option
                  v-for="item in planOptions"
                  :key="item.id"
                  :label="item.planName || item.planCode || item.id"
                  :value="item.id"
                />
              </el-select>
              <el-input
                v-else
                v-model="recordQuery.planId"
                clearable
                maxlength="19"
                placeholder="计划ID"
                style="width: 120px"
                @keyup.enter="handleRecordQuery"
              />
            </el-form-item>
            <el-form-item label="记录状态">
              <el-select v-model="recordQuery.recordStatus" clearable placeholder="全部" style="width: 110px">
                <el-option
                  v-for="item in INSPECTION_RECORD_STATUS_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="巡检结果">
              <el-select v-model="recordQuery.inspectionResult" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="item in INSPECTION_RESULT_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="巡检类型">
              <el-select v-model="recordQuery.inspectionType" clearable placeholder="全部" style="width: 125px">
                <el-option
                  v-for="item in INSPECTION_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="地点">
              <GadRefInput v-model="recordQuery.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点" style="width: 110px" @keyup.enter="handleRecordQuery" />
            </el-form-item>
            <el-form-item label="巡检人">
              <GadRefInput v-model="recordQuery.inspectorId" kind="user" :company-id="companyKey" clearable placeholder="请选择巡检人" style="width: 110px" @keyup.enter="handleRecordQuery" />
            </el-form-item>
            <el-form-item label="关键字">
              <el-input
                v-model="recordQuery.keyword"
                clearable
                maxlength="64"
                placeholder="巡检编号 / 地点"
                style="width: 165px"
                @keyup.enter="handleRecordQuery"
              />
            </el-form-item>
            <el-form-item label="巡检时间">
              <el-date-picker
                v-model="recordQuery.inspectionFrom"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="开始时间"
                style="width: 175px"
              />
              <span class="ins-page__range-sep">至</span>
              <el-date-picker
                v-model="recordQuery.inspectionTo"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="结束时间"
                style="width: 175px"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="recordsLoading" @click="handleRecordQuery">查询</el-button>
              <el-button @click="resetRecordQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never">
          <template #header>
            <div class="ins-page__toolbar">
              <span class="ins-page__title">巡检记录</span>
              <div class="ins-page__toolbar-actions">
                <el-button v-if="hasPermission(PERM.record)" type="primary" @click="openRecordCreate">
                  新增记录
                </el-button>
              </div>
            </div>
          </template>

          <el-table v-loading="recordsLoading" :data="recordRows" border stripe row-key="id" empty-text="暂无巡检记录">
            <el-table-column label="巡检编号" prop="inspectionNo" min-width="140" show-overflow-tooltip />
            <el-table-column label="巡检计划" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">
                {{ planLabel(row.planId) }}
              </template>
            </el-table-column>
            <el-table-column label="巡检类型" width="95" align="center">
              <template #default="{ row }">
                {{ inspectionTypeLabel(row.inspectionType) }}
              </template>
            </el-table-column>
            <el-table-column label="巡检地点" prop="locationSnapshot" min-width="130" show-overflow-tooltip>
              <template #default="{ row }">
                {{ row.locationSnapshot || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="巡检人" min-width="95" show-overflow-tooltip>
              <template #default="{ row }">
                <template v-if="row.inspectorName">{{ row.inspectorName }}</template><GadRefLabel v-else kind="person" :value="row.inspectorId" :company-id="companyKey" />
              </template>
            </el-table-column>
            <el-table-column label="巡检时间" width="165">
              <template #default="{ row }">
                {{ formatDateTime(row.inspectionAt) }}
              </template>
            </el-table-column>
            <el-table-column label="巡检结果" width="95" align="center">
              <template #default="{ row }">
                <el-tag :type="inspectionResultTagType(row.inspectionResult)" size="small">
                  {{ inspectionResultLabel(row.inspectionResult) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="问题数" width="75" align="center">
              <template #default="{ row }">
                {{ row.problemCount ?? 0 }}
              </template>
            </el-table-column>
            <el-table-column label="状态" width="85" align="center">
              <template #default="{ row }">
                <el-tag :type="inspectionRecordStatusTagType(row.recordStatus)" size="small">
                  {{ inspectionRecordStatusLabel(row.recordStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="280" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="hasPermission(PERM.query)"
                  link
                  type="primary"
                  size="small"
                  @click="openRecordDetail(row)"
                >
                  查看
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.record) && row.recordStatus === 'DRAFT'"
                  link
                  type="primary"
                  size="small"
                  @click="openRecordEdit(row)"
                >
                  编辑
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.record) && row.recordStatus === 'DRAFT'"
                  link
                  type="success"
                  size="small"
                  @click="handleCompleteRecord(row)"
                >
                  完成
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.confirm) && isRecordUnconfirmedCompleted(row)"
                  link
                  type="success"
                  size="small"
                  @click="handleConfirmRecord(row)"
                >
                  复核确认
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.cancel) && isRecordCancellable(row)"
                  link
                  type="danger"
                  size="small"
                  @click="openRecordCancel(row)"
                >
                  取消
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="ins-page__pagination">
            <el-pagination
              :current-page="recordQuery.pageNum"
              :page-size="recordQuery.pageSize"
              :total="recordTotal"
              :page-sizes="[10, 20, 50, 100]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="handleRecordSizeChange"
              @current-change="handleRecordPageChange"
            />
          </div>
        </el-card>
      </el-tab-pane>

      <!-- ============================== 整改记录 ============================== -->
      <el-tab-pane label="整改记录" name="rectifications">
        <el-card shadow="never" class="ins-page__filter">
          <el-form :inline="true" :model="rectQuery" @submit.prevent="handleRectQuery">
            <el-form-item label="整改状态">
              <el-select v-model="rectQuery.rectificationStatus" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="item in INSPECTION_RECTIFICATION_STATUS_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="责任人">
              <GadRefInput v-model="rectQuery.responsibleEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择责任人" style="width: 115px" @keyup.enter="handleRectQuery" />
            </el-form-item>
            <el-form-item label="检查结果ID">
              <el-input
                v-model="rectQuery.inspectionResultId"
                clearable
                maxlength="19"
                placeholder="数字ID"
                style="width: 115px"
                @keyup.enter="handleRectQuery"
              />
            </el-form-item>
            <el-form-item label="关键字">
              <el-input
                v-model="rectQuery.keyword"
                clearable
                maxlength="64"
                placeholder="整改单号 / 问题描述"
                style="width: 180px"
                @keyup.enter="handleRectQuery"
              />
            </el-form-item>
            <el-form-item label="仅逾期">
              <el-switch v-model="rectQuery.overdueOnly" @change="handleRectQuery" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="rectLoading" @click="handleRectQuery">查询</el-button>
              <el-button @click="resetRectQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never">
          <template #header>
            <div class="ins-page__toolbar">
              <span class="ins-page__title">整改记录</span>
            </div>
          </template>

          <el-table v-loading="rectLoading" :data="rectRows" border stripe row-key="id" empty-text="暂无整改记录">
            <el-table-column label="整改单号" prop="rectificationNo" min-width="140" show-overflow-tooltip />
            <el-table-column label="检查结果ID" prop="inspectionResultId" width="105" align="center">
              <template #default="{ row }">
                {{ row.inspectionResultId || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="整改问题" prop="rectificationDescription" min-width="190" show-overflow-tooltip>
              <template #default="{ row }">
                {{ row.rectificationDescription || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="责任人" width="95" align="center">
              <template #default="{ row }">
                <GadRefLabel kind="employee" :value="row.responsibleEmployeeId" :company-id="companyKey" />
              </template>
            </el-table-column>
            <el-table-column label="要求完成时间" width="165">
              <template #default="{ row }">
                {{ formatDateTime(row.expectedCompleteAt) }}
              </template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag :type="inspectionRectificationStatusTagType(row.rectificationStatus)" size="small">
                  {{ inspectionRectificationStatusLabel(row.rectificationStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="复查结果" width="100" align="center">
              <template #default="{ row }">
                <el-tag v-if="row.recheckResult" :type="recheckResultTagType(row.recheckResult)" size="small">
                  {{ recheckResultLabel(row.recheckResult) }}
                </el-tag>
                <span v-else>—</span>
              </template>
            </el-table-column>
            <el-table-column label="创建时间" width="165">
              <template #default="{ row }">
                {{ formatDateTime(row.createdAt) }}
              </template>
            </el-table-column>
            <el-table-column label="操作" width="290" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="hasPermission(PERM.query)"
                  link
                  type="primary"
                  size="small"
                  @click="openRectDetail(row)"
                >
                  查看
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.rectify) && RECT_PROCESSABLE_STATUSES.includes(row.rectificationStatus ?? '')"
                  link
                  type="warning"
                  size="small"
                  @click="openRectAction(row, 'process')"
                >
                  处理
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.rectify) && row.rectificationStatus === 'PROCESSING'"
                  link
                  type="success"
                  size="small"
                  @click="openRectAction(row, 'complete')"
                >
                  完成整改
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.recheck) && row.rectificationStatus === 'WAITING_RECHECK'"
                  link
                  type="primary"
                  size="small"
                  @click="openRectAction(row, 'recheck')"
                >
                  复查
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.rectify) && RECT_CANCELLABLE_STATUSES.includes(row.rectificationStatus ?? '')"
                  link
                  type="danger"
                  size="small"
                  @click="openRectAction(row, 'cancel')"
                >
                  取消
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="ins-page__pagination">
            <el-pagination
              :current-page="rectQuery.pageNum"
              :page-size="rectQuery.pageSize"
              :total="rectTotal"
              :page-sizes="[10, 20, 50, 100]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="handleRectSizeChange"
              @current-change="handleRectPageChange"
            />
          </div>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- ============================== 计划表单 ============================== -->
    <el-drawer
      v-model="planFormVisible"
      :title="planFormMode === 'edit' ? '编辑巡检计划' : '新增巡检计划'"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="planFormLoading" class="ins-form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="ins-form__alert"
          title="新增计划为草稿状态；仅草稿、启用、暂停状态允许修改；生效开始日期不得晚于结束日期。"
        />
        <el-form ref="planFormRef" :model="planForm" :rules="planRules" label-width="115px">
          <el-form-item label="计划编码" prop="planCode">
            <el-input v-model="planForm.planCode" maxlength="64" placeholder="如 INS-2026-001" />
          </el-form-item>
          <el-form-item label="计划名称" prop="planName">
            <el-input v-model="planForm.planName" maxlength="128" placeholder="请输入计划名称" />
          </el-form-item>
          <el-form-item label="巡检类型" prop="inspectionType">
            <el-select v-model="planForm.inspectionType" placeholder="请选择巡检类型" style="width: 200px">
              <el-option
                v-for="item in INSPECTION_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="巡检频次">
            <el-select v-model="planForm.frequencyType" style="width: 200px">
              <el-option
                v-for="item in INSPECTION_FREQUENCY_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="巡检地点" prop="locationId">
            <GadRefInput v-model="planForm.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择巡检地点" style="width: 240px" />
          </el-form-item>
          <el-form-item label="责任部门" prop="responsibleDepartmentId">
            <GadRefInput v-model="planForm.responsibleDepartmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择责任部门" style="width: 240px" />
          </el-form-item>
          <el-form-item label="责任人" prop="responsibleEmployeeId">
            <GadRefInput v-model="planForm.responsibleEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择责任人" style="width: 240px" />
          </el-form-item>
          <el-form-item label="生效开始日期">
            <el-date-picker
              v-model="planForm.effectiveFrom"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选填"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="生效结束日期">
            <el-date-picker
              v-model="planForm.effectiveTo"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选填，不得早于开始日期"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="planForm.remark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="ins-form__footer">
          <el-button @click="planFormVisible = false">取 消</el-button>
          <el-button type="primary" :loading="planFormSubmitting" @click="submitPlanForm">
            {{ planFormMode === 'edit' ? '保存修改' : '新增计划' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <!-- ============================== 计划详情 ============================== -->
    <el-drawer v-model="planDetailVisible" title="巡检计划详情" size="760px" append-to-body>
      <div v-loading="planDetailLoading">
        <template v-if="planDetail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="计划编码">
              {{ planDetail.planCode || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="计划名称">
              {{ planDetail.planName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="巡检类型">
              {{ inspectionTypeLabel(planDetail.inspectionType) }}
            </el-descriptions-item>
            <el-descriptions-item label="巡检频次">
              {{ inspectionFrequencyLabel(planDetail.frequencyType) }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="inspectionPlanStatusTagType(planDetail.planStatus)" size="small">
                {{ inspectionPlanStatusLabel(planDetail.planStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="巡检地点">
              <GadRefLabel kind="location" :value="planDetail.locationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="责任部门">
              <GadRefLabel kind="department" :value="planDetail.responsibleDepartmentId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="责任人">
              <GadRefLabel kind="employee" :value="planDetail.responsibleEmployeeId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="生效开始日期">
              {{ planDetail.effectiveFrom || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="生效结束日期">
              {{ planDetail.effectiveTo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(planDetail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(planDetail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ planDetail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="ins-detail__section">
            <h4 class="ins-detail__title">检查项目</h4>
            <el-table :data="planDetailItems" border size="small" empty-text="暂无检查项目">
              <el-table-column label="项目编码" prop="itemCode" min-width="110" show-overflow-tooltip />
              <el-table-column label="项目名称" prop="itemName" min-width="140" show-overflow-tooltip />
              <el-table-column label="结果类型" width="110" align="center">
                <template #default="{ row }">
                  {{ inspectionItemResultTypeLabel(row.resultType) }}
                </template>
              </el-table-column>
              <el-table-column label="是否必检" width="85" align="center">
                <template #default="{ row }">
                  {{ row.requiredFlag === 1 ? '必检' : '选检' }}
                </template>
              </el-table-column>
              <el-table-column label="不合格严重度" width="105" align="center">
                <template #default="{ row }">
                  <el-tag
                    v-if="row.failureSeverity"
                    :type="row.failureSeverity === 'CRITICAL' || row.failureSeverity === 'HIGH' ? 'danger' : row.failureSeverity === 'NORMAL' ? 'warning' : 'info'"
                    size="small"
                  >
                    {{ inspectionFailureSeverityLabel(row.failureSeverity) }}
                  </el-tag>
                  <span v-else>—</span>
                </template>
              </el-table-column>
              <el-table-column label="排序" width="65" align="center">
                <template #default="{ row }">
                  {{ row.sortOrder ?? '—' }}
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
        <el-empty v-else-if="!planDetailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <!-- ============================== 计划状态变更 ============================== -->
    <el-dialog
      v-model="planStatusVisible"
      title="巡检计划状态变更"
      width="460px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="ins-dialog__tip">
        目标计划：{{ planStatusRow?.planName || '—' }}（{{ planStatusRow?.planCode || '—' }}），当前状态：{{
          inspectionPlanStatusLabel(planStatusRow?.planStatus)
        }}
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="目标状态" required>
          <el-select v-model="planStatusTarget" placeholder="请选择目标状态" style="width: 200px">
            <el-option
              v-for="item in planStatusOptions"
              :key="item"
              :label="inspectionPlanStatusLabel(item)"
              :value="item"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="planStatusVisible = false">取 消</el-button>
        <el-button type="primary" :loading="planStatusSubmitting" @click="submitPlanStatus">
          确认变更
        </el-button>
      </template>
    </el-dialog>

    <!-- ============================== 计划检查项目维护 ============================== -->
    <el-drawer
      v-model="itemsVisible"
      :title="`检查项目 - ${itemsTarget?.planName || ''}`"
      size="960px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="itemsLoading" class="ins-items">
        <el-alert
          :type="itemsEditable ? 'warning' : 'info'"
          :closable="false"
          show-icon
          class="ins-items__alert"
          :title="itemsEditable
            ? '保存将整体替换该计划的全部检查项目（旧项目会被删除后重建）；项目编码在同一计划内必须唯一；允许提交空列表以清空全部项目。'
            : '仅草稿、启用、暂停状态且具备「项目维护」权限时可编辑检查项目，当前为只读查看。'"
        />
        <div v-if="itemsEditable" class="ins-items__toolbar">
          <el-button type="primary" plain size="small" @click="addPlanItemRow">新增项目行</el-button>
        </div>
        <el-table :data="itemRows" border size="small" empty-text="暂无检查项目">
          <el-table-column label="项目编码" min-width="130">
            <template #default="{ row }">
              <el-input
                v-if="itemsEditable"
                v-model="row.itemCode"
                size="small"
                maxlength="64"
                placeholder="必填，唯一"
              />
              <span v-else>{{ row.itemCode || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="项目名称" min-width="150">
            <template #default="{ row }">
              <el-input
                v-if="itemsEditable"
                v-model="row.itemName"
                size="small"
                maxlength="128"
                placeholder="必填"
              />
              <span v-else>{{ row.itemName || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="项目说明" min-width="180">
            <template #default="{ row }">
              <el-input
                v-if="itemsEditable"
                v-model="row.itemDescription"
                size="small"
                maxlength="1000"
                placeholder="选填"
              />
              <span v-else>{{ row.itemDescription || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="结果类型" width="135">
            <template #default="{ row }">
              <el-select v-if="itemsEditable" v-model="row.resultType" size="small">
                <el-option
                  v-for="item in INSPECTION_ITEM_RESULT_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
              <span v-else>{{ inspectionItemResultTypeLabel(row.resultType) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="是否必检" width="100">
            <template #default="{ row }">
              <el-select v-if="itemsEditable" v-model="row.requiredFlag" size="small">
                <el-option label="必检" :value="1" />
                <el-option label="选检" :value="0" />
              </el-select>
              <span v-else>{{ row.requiredFlag === 1 ? '必检' : '选检' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="不合格严重度" width="135">
            <template #default="{ row }">
              <el-select v-if="itemsEditable" v-model="row.failureSeverity" clearable size="small" placeholder="选填">
                <el-option
                  v-for="item in INSPECTION_FAILURE_SEVERITY_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
              <span v-else>{{ inspectionFailureSeverityLabel(row.failureSeverity) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="排序" width="115">
            <template #default="{ row }">
              <el-input-number
                v-if="itemsEditable"
                v-model="row.sortOrder"
                size="small"
                :min="0"
                :step="1"
                :precision="0"
                controls-position="right"
                style="width: 95px"
              />
              <span v-else>{{ row.sortOrder ?? '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column v-if="itemsEditable" label="操作" width="70" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" size="small" @click="removePlanItemRow($index)">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <div class="ins-form__footer">
          <el-button @click="itemsVisible = false">{{ itemsEditable ? '取 消' : '关 闭' }}</el-button>
          <el-button
            v-if="itemsEditable"
            type="primary"
            :loading="itemsSubmitting"
            @click="submitPlanItems"
          >
            保存检查项目
          </el-button>
        </div>
      </template>
    </el-drawer>

    <!-- ============================== 记录表单 ============================== -->
    <el-drawer
      v-model="recordFormVisible"
      :title="recordFormMode === 'edit' ? '编辑巡检记录（草稿）' : '新增巡检记录（草稿）'"
      size="960px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="recordFormLoading" class="ins-form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="ins-form__alert"
          title="保存后为草稿状态，仅草稿可修改；选择巡检计划后可自动带出该计划的启用检查项目；不合格结果必须填写问题描述，仅不合格结果可要求整改；完成后需逐项作答计划必检项目。"
        />
        <el-form ref="recordFormRef" :model="recordForm" :rules="recordRules" label-width="115px">
          <el-form-item label="巡检计划" prop="planId">
            <el-select
              v-if="planOptions.length > 0"
              v-model="recordForm.planId"
              clearable
              filterable
              placeholder="选填，选择后自动带出检查项目"
              style="width: 340px"
              @change="handleRecordPlanChange"
            >
              <el-option
                v-for="item in planOptions"
                :key="item.id"
                :label="`${item.planName || item.planCode || item.id}（${inspectionPlanStatusLabel(item.planStatus)}）`"
                :value="item.id"
              />
            </el-select>
            <el-input
              v-else
              v-model="recordForm.planId"
              maxlength="19"
              placeholder="选填，数字巡检计划ID"
              style="width: 300px"
              @change="handleRecordPlanChange"
            />
          </el-form-item>
          <el-form-item label="巡检类型" prop="inspectionType">
            <el-select v-model="recordForm.inspectionType" placeholder="请选择巡检类型" style="width: 200px">
              <el-option
                v-for="item in INSPECTION_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="巡检地点" prop="locationId">
            <GadRefInput v-model="recordForm.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择巡检地点" style="width: 240px" />
          </el-form-item>
          <el-form-item label="地点描述" prop="locationSnapshot">
            <el-input v-model="recordForm.locationSnapshot" maxlength="500" placeholder="选填" />
          </el-form-item>
          <el-form-item label="巡检时间">
            <el-date-picker
              v-model="recordForm.inspectionAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，留空默认当前时间"
              style="width: 230px"
            />
          </el-form-item>
          <el-form-item label="巡检总结" prop="summary">
            <el-input
              v-model="recordForm.summary"
              type="textarea"
              :rows="2"
              maxlength="2000"
              show-word-limit
              placeholder="选填，巡检总体情况说明"
            />
          </el-form-item>
        </el-form>

        <div class="ins-results">
          <div class="ins-results__header">
            <span class="ins-results__title">检查结果明细（至少 1 条）</span>
            <el-button type="primary" plain size="small" @click="addResultRow">新增明细行</el-button>
          </div>
          <el-table :data="recordForm.results" border size="small" empty-text="暂无明细，请点击「新增明细行」">
            <el-table-column label="检查项目" min-width="200">
              <template #default="{ row }">
                <el-select
                  v-if="recordPlanItems.length > 0"
                  v-model="row.inspectionItemId"
                  clearable
                  size="small"
                  placeholder="选择计划项目"
                  @change="handleResultItemSelect(row)"
                >
                  <el-option
                    v-for="item in recordPlanItems"
                    :key="item.id"
                    :label="`${item.itemName || item.itemCode || item.id}${item.requiredFlag === 1 ? '（必检）' : ''}`"
                    :value="item.id"
                  />
                </el-select>
                <el-input
                  v-else
                  v-model="row.inspectionItemId"
                  size="small"
                  maxlength="19"
                  placeholder="选填，项目ID"
                />
              </template>
            </el-table-column>
            <el-table-column label="项目名称（必填）" min-width="150">
              <template #default="{ row }">
                <el-input v-model="row.itemNameSnapshot" size="small" maxlength="128" placeholder="必填" />
              </template>
            </el-table-column>
            <el-table-column label="检查值" width="120">
              <template #default="{ row }">
                <el-input v-model="row.resultValue" size="small" maxlength="500" placeholder="选填" />
              </template>
            </el-table-column>
            <el-table-column label="检查结果（必填）" width="125">
              <template #default="{ row }">
                <el-select
                  v-model="row.resultStatus"
                  size="small"
                  placeholder="请选择"
                  @change="handleResultStatusChange(row)"
                >
                  <el-option
                    v-for="item in INSPECTION_RESULT_STATUS_OPTIONS"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="问题描述" min-width="170">
              <template #default="{ row }">
                <el-input
                  v-model="row.problemDescription"
                  size="small"
                  maxlength="2000"
                  :placeholder="row.resultStatus === 'FAIL' ? '不合格必填' : '选填'"
                />
              </template>
            </el-table-column>
            <el-table-column label="要求整改" width="95">
              <template #default="{ row }">
                <el-select
                  v-model="row.rectificationRequired"
                  size="small"
                  :disabled="row.resultStatus !== 'FAIL'"
                >
                  <el-option label="否" :value="0" />
                  <el-option label="是" :value="1" />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="附件ID" width="105">
              <template #default="{ row }">
                <el-input v-model="row.fileRelationId" size="small" maxlength="19" placeholder="选填" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="65" align="center">
              <template #default="{ $index }">
                <el-button link type="danger" size="small" @click="removeResultRow($index)">
                  删除
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </div>
      <template #footer>
        <div class="ins-form__footer">
          <el-button @click="recordFormVisible = false">取 消</el-button>
          <el-button type="primary" :loading="recordFormSubmitting" @click="submitRecordForm">
            {{ recordFormMode === 'edit' ? '保存草稿' : '创建草稿' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <!-- ============================== 记录详情 ============================== -->
    <el-drawer v-model="recordDetailVisible" title="巡检记录详情" size="820px" append-to-body>
      <div v-loading="recordDetailLoading">
        <template v-if="recordDetail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="巡检编号">
              {{ recordDetail.inspectionNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="inspectionRecordStatusTagType(recordDetail.recordStatus)" size="small">
                {{ inspectionRecordStatusLabel(recordDetail.recordStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="巡检计划">
              {{ planLabel(recordDetail.planId) }}
            </el-descriptions-item>
            <el-descriptions-item label="巡检类型">
              {{ inspectionTypeLabel(recordDetail.inspectionType) }}
            </el-descriptions-item>
            <el-descriptions-item label="巡检地点">
              <GadRefLabel kind="location" :value="recordDetail.locationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="地点描述">
              {{ recordDetail.locationSnapshot || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="巡检人">
              <template v-if="recordDetail.inspectorName">{{ recordDetail.inspectorName }}</template><GadRefLabel v-else kind="person" :value="recordDetail.inspectorId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="巡检时间">
              {{ formatDateTime(recordDetail.inspectionAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="巡检结果">
              <el-tag :type="inspectionResultTagType(recordDetail.inspectionResult)" size="small">
                {{ inspectionResultLabel(recordDetail.inspectionResult) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="问题数">
              {{ recordDetail.problemCount ?? 0 }}
            </el-descriptions-item>
            <el-descriptions-item label="复核人">
              <GadRefLabel kind="person" :value="recordDetail.confirmedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="复核时间">
              {{ formatDateTime(recordDetail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(recordDetail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="巡检总结" :span="2">
              {{ recordDetail.summary || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="ins-detail__section">
            <h4 class="ins-detail__title">检查结果明细</h4>
            <el-table :data="recordDetailResults" border size="small" empty-text="暂无检查结果">
              <el-table-column label="检查项目" prop="itemNameSnapshot" min-width="150" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.itemNameSnapshot || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="检查值" prop="resultValue" min-width="100" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.resultValue || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="结果" width="90" align="center">
                <template #default="{ row }">
                  <el-tag :type="inspectionResultStatusTagType(row.resultStatus)" size="small">
                    {{ inspectionResultStatusLabel(row.resultStatus) }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="问题描述" prop="problemDescription" min-width="180" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.problemDescription || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="要求整改" width="85" align="center">
                <template #default="{ row }">
                  {{ row.rectificationRequired === 1 ? '是' : '否' }}
                </template>
              </el-table-column>
              <el-table-column label="附件ID" width="95" align="center">
                <template #default="{ row }">
                  {{ row.fileRelationId || '—' }}
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
        <el-empty v-else-if="!recordDetailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <!-- ============================== 记录取消 ============================== -->
    <el-dialog
      v-model="recordCancelVisible"
      title="取消巡检记录"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="ins-dialog__tip">
        巡检编号：{{ recordCancelRow?.inspectionNo || '—' }}（状态：{{
          inspectionRecordStatusLabel(recordCancelRow?.recordStatus)
        }}），仅草稿或未复核的已完成记录允许取消。
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="取消原因" required>
          <el-input
            v-model="recordCancelReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="请输入取消原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="recordCancelVisible = false">取 消</el-button>
        <el-button type="danger" :loading="recordCancelSubmitting" @click="submitRecordCancel">
          确认取消
        </el-button>
      </template>
    </el-dialog>

    <!-- ============================== 整改详情 ============================== -->
    <el-drawer v-model="rectDetailVisible" title="整改记录详情" size="680px" append-to-body>
      <div v-loading="rectDetailLoading">
        <el-descriptions v-if="rectDetail" :column="2" border size="small">
          <el-descriptions-item label="整改单号">
            {{ rectDetail.rectificationNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="inspectionRectificationStatusTagType(rectDetail.rectificationStatus)" size="small">
              {{ inspectionRectificationStatusLabel(rectDetail.rectificationStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="检查结果ID">
            {{ rectDetail.inspectionResultId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="责任部门">
            <GadRefLabel kind="department" :value="rectDetail.responsibleDepartmentId" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="责任人">
            <GadRefLabel kind="employee" :value="rectDetail.responsibleEmployeeId" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="要求完成时间">
            {{ formatDateTime(rectDetail.expectedCompleteAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="完成时间">
            {{ formatDateTime(rectDetail.completedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="复查结果">
            <el-tag v-if="rectDetail.recheckResult" :type="recheckResultTagType(rectDetail.recheckResult)" size="small">
              {{ recheckResultLabel(rectDetail.recheckResult) }}
            </el-tag>
            <span v-else>—</span>
          </el-descriptions-item>
          <el-descriptions-item label="复查人">
            <GadRefLabel kind="person" :value="rectDetail.recheckedBy" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="复查时间">
            {{ formatDateTime(rectDetail.recheckedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="创建人">
            <GadRefLabel kind="person" :value="rectDetail.createdBy" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(rectDetail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间" :span="2">
            {{ formatDateTime(rectDetail.updatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="整改问题" :span="2">
            {{ rectDetail.rectificationDescription || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="整改完成说明" :span="2">
            {{ rectDetail.completionDescription || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!rectDetailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <!-- ============================== 整改动作 ============================== -->
    <el-dialog
      v-model="rectActionVisible"
      :title="rectActionTitle"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="ins-dialog__tip">
        整改单号：{{ rectActionRow?.rectificationNo || '—' }}（状态：{{
          inspectionRectificationStatusLabel(rectActionRow?.rectificationStatus)
        }}）
      </p>
      <el-form label-width="110px" @submit.prevent>
        <template v-if="rectActionMode === 'process'">
          <el-form-item label="责任部门">
            <GadRefInput v-model="rectActionForm.responsibleDepartmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择责任部门" style="width: 240px" />
          </el-form-item>
          <el-form-item label="责任人">
            <GadRefInput v-model="rectActionForm.responsibleEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择责任人" style="width: 240px" />
          </el-form-item>
          <el-form-item label="要求完成时间">
            <el-date-picker
              v-model="rectActionForm.expectedCompleteAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 220px"
            />
          </el-form-item>
        </template>
        <template v-else-if="rectActionMode === 'complete'">
          <el-form-item label="整改完成说明" required>
            <el-input
              v-model="rectActionForm.completionDescription"
              type="textarea"
              :rows="4"
              maxlength="2000"
              show-word-limit
              placeholder="请输入整改措施与完成情况说明"
            />
          </el-form-item>
        </template>
        <template v-else-if="rectActionMode === 'recheck'">
          <el-form-item label="复查决定" required>
            <el-radio-group v-model="rectActionForm.decision">
              <el-radio
                v-for="item in INSPECTION_RECHECK_DECISION_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="复查备注">
            <el-input
              v-model="rectActionForm.remark"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填；复查通过将完成整改，不通过将退回整改中"
            />
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item label="取消原因" required>
            <el-input
              v-model="rectActionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="请输入取消原因"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="rectActionVisible = false">取 消</el-button>
        <el-button
          :type="rectActionMode === 'cancel' ? 'danger' : 'primary'"
          :loading="rectActionSubmitting"
          @click="submitRectAction"
        >
          确认{{ rectActionTitle }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.ins-page__alert {
  margin-bottom: 12px;
}

.ins-page__tabs :deep(.el-tabs__header) {
  margin-bottom: 12px;
}

.ins-page__filter {
  margin-bottom: 12px;
}

.ins-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.ins-page__range-sep {
  margin: 0 6px;
  color: var(--el-text-color-secondary);
}

.ins-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ins-page__title {
  font-size: 15px;
  font-weight: 600;
}

.ins-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.ins-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.ins-form {
  padding: 0 12px;
}

.ins-form__alert {
  margin-bottom: 12px;
}

.ins-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.ins-results,
.ins-items {
  margin-top: 4px;
}

.ins-items {
  padding: 0 12px;
}

.ins-results__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.ins-results__title {
  font-size: 14px;
  font-weight: 600;
}

.ins-items__alert {
  margin-bottom: 12px;
}

.ins-items__toolbar {
  margin-bottom: 8px;
}

.ins-detail__section {
  margin-top: 16px;
}

.ins-detail__title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.ins-dialog__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
