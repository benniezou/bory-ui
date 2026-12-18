<script setup name="GadVisitorBelongings" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  approveBelonging,
  checkBelonging,
  createBelonging,
  getBelonging,
  listBelongings,
  listVisitorCheckinOptions
} from '@/api/gad/visitor/belonging'
import {
  createVehicle,
  enterVehicle,
  exitVehicle,
  getVehicle,
  listVehicles,
  recordVehicleParking
} from '@/api/gad/visitor/vehicle'
import type {
  BelongingApprovalResult,
  BelongingCheckResult,
  BelongingEntryStatus,
  BelongingEventType,
  BelongingEventVO,
  BelongingType,
  BelongingVO,
  Id,
  VisitorCheckinOption
} from '@/types/gad/visitor/belonging'
import {
  BELONGING_APPROVAL_RESULT_LABELS,
  BELONGING_CHECK_RESULT_LABELS,
  BELONGING_ENTRY_STATUS_LABELS,
  BELONGING_EVENT_TYPE_LABELS,
  BELONGING_TYPE_LABELS,
  CHECKIN_STATUS_LABELS
} from '@/types/gad/visitor/belonging'
import type {
  VehicleParkingRecordVO,
  VehicleParkingStatus,
  VehicleRecordSource,
  VehicleStatus,
  VehicleVO
} from '@/types/gad/visitor/vehicle'
import {
  VEHICLE_PARKING_STATUS_LABELS,
  VEHICLE_RECORD_SOURCE_LABELS,
  VEHICLE_STATUS_LABELS
} from '@/types/gad/visitor/vehicle'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime, type TagType } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05 访客管理 - 物品与车辆页（菜单目录 belongings）。
 *
 * 口径（与后端 `/gad/visitor/belonging`、`/gad/visitor/vehicle` 合同一致）：
 * - 按钮显隐 = 记录状态 + 权限码 v-if，后端状态机强校验，动作失败原样透出后端中文提示；
 * - 数量一律字符串小数（不做 Number() 运算）；批准/校验/停车动作携带乐观锁 version；
 * - checkinId 录入：具备 `gad:visitor:checkin:list` 时加载 `/gad/visitor/checkin/list`（pageSize=200）下拉，
 *   否则退回普通输入框；
 * - 车辆入场/离场确认后直接调用（时间缺省由后端取当前时间），不再弹时间表单。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  belongingList: 'gad:visitor:belonging:list',
  belongingAdd: 'gad:visitor:belonging:add',
  belongingApprove: 'gad:visitor:belonging:approve',
  belongingCheck: 'gad:visitor:belonging:check',
  vehicleQuery: 'gad:visitor:vehicle:query',
  vehicleAdd: 'gad:visitor:vehicle:add',
  vehicleEntry: 'gad:visitor:vehicle:entry',
  vehicleParking: 'gad:visitor:vehicle:parking',
  vehicleExit: 'gad:visitor:vehicle:exit',
  checkinList: 'gad:visitor:checkin:list'
} as const

const DECIMAL_PATTERN = /^\d+(\.\d{1,6})?$/

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

/** 正数小数字符串（> 0，最多 6 位小数） */
function isPositiveDecimal(value: string): boolean {
  const text = value.trim()
  return DECIMAL_PATTERN.test(text) && !/^0+(\.0+)?$/.test(text)
}

function qtyText(value?: string | null): string {
  const text = (value ?? '').toString().trim()
  return text === '' ? '—' : text
}

function textOrDash(value?: string | null): string {
  const text = (value ?? '').toString().trim()
  return text === '' ? '—' : text
}

function booleanText(value?: boolean | null): string {
  if (value === true) return '是'
  if (value === false) return '否'
  return '—'
}

// ---------------------------------------------------------------- 枚举文案 / 标签色

function belongingStatusTagType(status?: string): TagType {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'danger'
  if (status === 'EXITED') return 'info'
  return 'warning'
}

function belongingStatusLabel(status?: string): string {
  if (!status) return '—'
  return BELONGING_ENTRY_STATUS_LABELS[status as BelongingEntryStatus] ?? status
}

function belongingTypeLabel(type?: string): string {
  if (!type) return '—'
  return BELONGING_TYPE_LABELS[type as BelongingType] ?? type
}

function belongingApprovalLabel(result?: string): string {
  if (!result) return '—'
  return BELONGING_APPROVAL_RESULT_LABELS[result as BelongingApprovalResult] ?? result
}

function belongingEventLabel(type?: string): string {
  if (!type) return '—'
  return BELONGING_EVENT_TYPE_LABELS[type as BelongingEventType] ?? type
}

function belongingCheckResultLabel(result?: string): string {
  if (!result) return '—'
  return BELONGING_CHECK_RESULT_LABELS[result as BelongingCheckResult] ?? result
}

function belongingCheckTagType(result?: string): TagType {
  if (result === 'MATCHED') return 'success'
  if (result === 'DIFFERENT') return 'warning'
  return 'danger'
}

function vehicleStatusTagType(status?: string): TagType {
  if (status === 'PARKED') return 'success'
  if (status === 'ENTERED') return 'warning'
  if (status === 'ABNORMAL') return 'danger'
  return 'info'
}

function vehicleStatusLabel(status?: string): string {
  if (!status) return '—'
  return VEHICLE_STATUS_LABELS[status as VehicleStatus] ?? status
}

function vehicleRecordSourceLabel(source?: string): string {
  if (!source) return '—'
  return VEHICLE_RECORD_SOURCE_LABELS[source as VehicleRecordSource] ?? source
}

function vehicleParkingStatusLabel(status?: string): string {
  if (!status) return '—'
  return VEHICLE_PARKING_STATUS_LABELS[status as VehicleParkingStatus] ?? status
}

// ---------------------------------------------------------------- 页签与入访登记下拉

type TabKey = 'belonging' | 'vehicle'

const activeTab = ref<TabKey>(
  checkPermi([PERM.belongingList]) || !checkPermi([PERM.vehicleQuery]) ? 'belonging' : 'vehicle'
)

const checkinSelectEnabled = ref<boolean>(checkPermi([PERM.checkinList]))
const checkinOptions = ref<VisitorCheckinOption[]>([])
const checkinOptionsLoading = ref(false)
let checkinOptionsLoaded = false

async function ensureCheckinOptions(): Promise<void> {
  checkinSelectEnabled.value = checkPermi([PERM.checkinList])
  if (!checkinSelectEnabled.value || checkinOptionsLoaded || companyKey.value === '') return
  checkinOptionsLoading.value = true
  try {
    checkinOptions.value = await listVisitorCheckinOptions(companyKey.value)
    checkinOptionsLoaded = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    checkinOptionsLoading.value = false
  }
}

function checkinOptionLabel(option: VisitorCheckinOption): string {
  const no = option.checkinNo || option.id
  const name = option.visitorName || '—'
  const status = option.status ? (CHECKIN_STATUS_LABELS[option.status] ?? option.status) : '—'
  return `${no}｜${name}｜${status}`
}

// ---------------------------------------------------------------- 物品登记列表

const belongingLoading = ref(false)
const belongingRows = ref<BelongingVO[]>([])
const belongingTotal = ref(0)
const belongingBusy = ref(false)
let belongingRequestSeq = 0

const belongingQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  checkinId: '',
  keyword: '',
  entryStatus: '' as BelongingEntryStatus | '',
  belongingType: '' as BelongingType | ''
})

async function getBelongingList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询物品登记')
    return
  }
  if (!checkPermi([PERM.belongingList])) {
    ElMessage.warning('当前用户没有物品登记查询权限')
    return
  }
  const seq = belongingRequestSeq + 1
  belongingRequestSeq = seq
  belongingLoading.value = true
  try {
    const result = await listBelongings({
      companyId: companyKey.value,
      pageNum: belongingQuery.pageNum,
      pageSize: belongingQuery.pageSize,
      checkinId: belongingQuery.checkinId.trim() || undefined,
      keyword: belongingQuery.keyword.trim() || undefined,
      entryStatus: belongingQuery.entryStatus || undefined,
      belongingType: belongingQuery.belongingType || undefined
    })
    if (seq !== belongingRequestSeq) return
    belongingRows.value = result.rows
    belongingTotal.value = result.total
  } catch (error) {
    if (seq !== belongingRequestSeq) return
    belongingRows.value = []
    belongingTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === belongingRequestSeq) belongingLoading.value = false
  }
}

function handleBelongingQuery(): void {
  belongingQuery.pageNum = 1
  void getBelongingList()
}

function resetBelongingQuery(): void {
  belongingQuery.checkinId = ''
  belongingQuery.keyword = ''
  belongingQuery.entryStatus = ''
  belongingQuery.belongingType = ''
  belongingQuery.pageNum = 1
  void getBelongingList()
}

function handleBelongingSizeChange(size: number): void {
  belongingQuery.pageSize = size
  belongingQuery.pageNum = 1
  void getBelongingList()
}

function handleBelongingCurrentChange(page: number): void {
  belongingQuery.pageNum = page
  void getBelongingList()
}

// ---------------------------------------------------------------- 登记物品对话框

const belongDialogVisible = ref(false)
const belongSaving = ref(false)
const belongFormRef = ref<FormInstance>()

const belongForm = reactive({
  checkinId: '' as Id,
  belongingType: 'EQUIPMENT' as BelongingType,
  belongingName: '',
  specification: '',
  serialNo: '',
  quantity: '1',
  unitCode: '',
  remark: ''
})

const belongRules = reactive<FormRules>({
  checkinId: [{ required: true, message: '请选择或填写入访登记 ID', trigger: ['blur', 'change'] }],
  belongingType: [{ required: true, message: '请选择物品类型', trigger: 'change' }],
  belongingName: [
    { required: true, message: '请输入物品名称', trigger: 'blur' },
    { max: 128, message: '物品名称不能超过 128 字', trigger: 'blur' }
  ],
  quantity: [
    { required: true, message: '请输入数量', trigger: 'blur' },
    { pattern: DECIMAL_PATTERN, message: '数量须为正数小数（最多 6 位小数）', trigger: 'blur' }
  ]
})

function openBelongCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法登记物品')
    return
  }
  Object.assign(belongForm, {
    checkinId: '',
    belongingType: 'EQUIPMENT' as BelongingType,
    belongingName: '',
    specification: '',
    serialNo: '',
    quantity: '1',
    unitCode: '',
    remark: ''
  })
  belongDialogVisible.value = true
  void ensureCheckinOptions()
  void nextTick(() => {
    belongFormRef.value?.clearValidate()
  })
}

async function handleBelongSave(): Promise<void> {
  if (belongSaving.value) return
  const formEl = belongFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  if (!isPositiveDecimal(belongForm.quantity)) {
    ElMessage.warning('数量须为正数小数（最多 6 位小数）')
    return
  }
  belongSaving.value = true
  try {
    await createBelonging({
      companyId: companyKey.value,
      checkinId: belongForm.checkinId.trim(),
      belongingType: belongForm.belongingType,
      belongingName: belongForm.belongingName.trim(),
      specification: belongForm.specification.trim() || undefined,
      serialNo: belongForm.serialNo.trim() || undefined,
      quantity: belongForm.quantity.trim(),
      unitCode: belongForm.unitCode.trim() || undefined,
      remark: belongForm.remark.trim() || undefined
    })
    ElMessage.success('物品登记已创建')
    belongDialogVisible.value = false
    await getBelongingList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    belongSaving.value = false
  }
}

// ---------------------------------------------------------------- 批准对话框

const approveVisible = ref(false)
const approveSaving = ref(false)
const approveTarget = ref<BelongingVO | null>(null)
const approveFormRef = ref<FormInstance>()

const approveForm = reactive({
  result: 'APPROVED' as BelongingApprovalResult,
  remark: ''
})

const approveRules = reactive<FormRules>({
  result: [{ required: true, message: '请选择批准结论', trigger: 'change' }]
})

function openApprove(row: BelongingVO): void {
  if (belongingBusy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  approveTarget.value = row
  Object.assign(approveForm, {
    result: 'APPROVED' as BelongingApprovalResult,
    remark: ''
  })
  approveVisible.value = true
  void nextTick(() => {
    approveFormRef.value?.clearValidate()
  })
}

async function handleApprove(): Promise<void> {
  if (approveSaving.value) return
  const target = approveTarget.value
  if (!target) return
  const version = target.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  const formEl = approveFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  approveSaving.value = true
  try {
    const result = approveForm.result
    await approveBelonging(target.id, {
      companyId: companyKey.value,
      version,
      result,
      remark: approveForm.remark.trim() || undefined
    })
    ElMessage.success(result === 'APPROVED' ? '物品登记已批准' : '物品登记已驳回')
    approveVisible.value = false
    await getBelongingList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    approveSaving.value = false
  }
}

// ---------------------------------------------------------------- 进出校验对话框

const checkVisible = ref(false)
const checkSaving = ref(false)
const checkTarget = ref<BelongingVO | null>(null)
const checkFormRef = ref<FormInstance>()

const checkForm = reactive({
  eventType: 'ENTRY' as BelongingEventType,
  quantity: '1',
  checkResult: 'MATCHED' as BelongingCheckResult,
  differenceNote: ''
})

const checkRules = computed<FormRules>(() => ({
  eventType: [{ required: true, message: '请选择进出方向', trigger: 'change' }],
  quantity: [
    { required: true, message: '请输入数量', trigger: 'blur' },
    { pattern: DECIMAL_PATTERN, message: '数量须为正数小数（最多 6 位小数）', trigger: 'blur' }
  ],
  checkResult: [{ required: true, message: '请选择校验结果', trigger: 'change' }],
  differenceNote:
    checkForm.checkResult !== 'MATCHED'
      ? [{ required: true, message: '校验结果不一致或异常时请填写差异说明', trigger: 'blur' }]
      : []
}))

function openCheck(row: BelongingVO): void {
  if (belongingBusy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  checkTarget.value = row
  Object.assign(checkForm, {
    eventType: 'ENTRY' as BelongingEventType,
    quantity: '1',
    checkResult: 'MATCHED' as BelongingCheckResult,
    differenceNote: ''
  })
  checkVisible.value = true
  void nextTick(() => {
    checkFormRef.value?.clearValidate()
  })
}

async function handleCheckSave(): Promise<void> {
  if (checkSaving.value) return
  const target = checkTarget.value
  if (!target) return
  const version = target.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  const formEl = checkFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  if (!isPositiveDecimal(checkForm.quantity)) {
    ElMessage.warning('数量须为正数小数（最多 6 位小数）')
    return
  }
  const differenceNote = checkForm.differenceNote.trim()
  if (checkForm.checkResult !== 'MATCHED' && differenceNote === '') {
    ElMessage.warning('校验结果不一致或异常时请填写差异说明')
    return
  }
  checkSaving.value = true
  try {
    await checkBelonging(target.id, {
      companyId: companyKey.value,
      version,
      eventType: checkForm.eventType,
      quantity: checkForm.quantity.trim(),
      checkResult: checkForm.checkResult,
      differenceNote: differenceNote || undefined
    })
    ElMessage.success('物品进出校验已登记')
    checkVisible.value = false
    await getBelongingList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    checkSaving.value = false
  }
}

// ---------------------------------------------------------------- 物品详情抽屉

const belongDetailVisible = ref(false)
const belongDetailLoading = ref(false)
const belongDetail = ref<BelongingVO | null>(null)
let belongDetailSeq = 0

async function openBelongDetail(id: Id): Promise<void> {
  belongDetail.value = null
  belongDetailVisible.value = true
  const seq = belongDetailSeq + 1
  belongDetailSeq = seq
  belongDetailLoading.value = true
  try {
    const loaded = await getBelonging(id, companyKey.value)
    if (seq !== belongDetailSeq) return
    belongDetail.value = loaded
  } catch (error) {
    if (seq !== belongDetailSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === belongDetailSeq) belongDetailLoading.value = false
  }
}

// ---------------------------------------------------------------- 车辆登记列表

const vehicleLoading = ref(false)
const vehicleRows = ref<VehicleVO[]>([])
const vehicleTotal = ref(0)
const vehicleBusy = ref(false)
let vehicleRequestSeq = 0

const vehicleQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  checkinId: '',
  keyword: '',
  vehicleStatus: '' as VehicleStatus | ''
})

async function getVehicleList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询车辆登记')
    return
  }
  if (!checkPermi([PERM.vehicleQuery])) {
    ElMessage.warning('当前用户没有车辆登记查询权限')
    return
  }
  const seq = vehicleRequestSeq + 1
  vehicleRequestSeq = seq
  vehicleLoading.value = true
  try {
    const result = await listVehicles({
      companyId: companyKey.value,
      pageNum: vehicleQuery.pageNum,
      pageSize: vehicleQuery.pageSize,
      checkinId: vehicleQuery.checkinId.trim() || undefined,
      keyword: vehicleQuery.keyword.trim() || undefined,
      vehicleStatus: vehicleQuery.vehicleStatus || undefined
    })
    if (seq !== vehicleRequestSeq) return
    vehicleRows.value = result.rows
    vehicleTotal.value = result.total
  } catch (error) {
    if (seq !== vehicleRequestSeq) return
    vehicleRows.value = []
    vehicleTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === vehicleRequestSeq) vehicleLoading.value = false
  }
}

function handleVehicleQuery(): void {
  vehicleQuery.pageNum = 1
  void getVehicleList()
}

function resetVehicleQuery(): void {
  vehicleQuery.checkinId = ''
  vehicleQuery.keyword = ''
  vehicleQuery.vehicleStatus = ''
  vehicleQuery.pageNum = 1
  void getVehicleList()
}

function handleVehicleSizeChange(size: number): void {
  vehicleQuery.pageSize = size
  vehicleQuery.pageNum = 1
  void getVehicleList()
}

function handleVehicleCurrentChange(page: number): void {
  vehicleQuery.pageNum = page
  void getVehicleList()
}

// ---------------------------------------------------------------- 登记车辆对话框

const vehicleDialogVisible = ref(false)
const vehicleSaving = ref(false)
const vehicleFormRef = ref<FormInstance>()

const vehicleForm = reactive({
  checkinId: '' as Id,
  vehiclePlate: '',
  vehicleType: '',
  vehicleBrand: '',
  vehicleColor: '',
  driverName: '',
  driverMobile: '',
  parkingRequired: false,
  parkingLocationId: '',
  parkingSpace: '',
  recordSource: 'MANUAL' as VehicleRecordSource,
  remark: ''
})

const vehicleRules = reactive<FormRules>({
  checkinId: [{ required: true, message: '请选择或填写入访登记 ID', trigger: ['blur', 'change'] }],
  vehiclePlate: [
    { required: true, message: '请输入车牌号', trigger: 'blur' },
    { max: 32, message: '车牌号不能超过 32 位', trigger: 'blur' }
  ],
  recordSource: [{ required: true, message: '请选择登记来源', trigger: 'change' }]
})

function openVehicleCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法登记车辆')
    return
  }
  Object.assign(vehicleForm, {
    checkinId: '',
    vehiclePlate: '',
    vehicleType: '',
    vehicleBrand: '',
    vehicleColor: '',
    driverName: '',
    driverMobile: '',
    parkingRequired: false,
    parkingLocationId: '',
    parkingSpace: '',
    recordSource: 'MANUAL' as VehicleRecordSource,
    remark: ''
  })
  vehicleDialogVisible.value = true
  void ensureCheckinOptions()
  void nextTick(() => {
    vehicleFormRef.value?.clearValidate()
  })
}

async function handleVehicleSave(): Promise<void> {
  if (vehicleSaving.value) return
  const formEl = vehicleFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const plate = vehicleForm.vehiclePlate.trim().toUpperCase()
  if (plate === '') {
    ElMessage.warning('请输入车牌号')
    return
  }
  vehicleSaving.value = true
  try {
    await createVehicle({
      companyId: companyKey.value,
      checkinId: vehicleForm.checkinId.trim(),
      vehiclePlate: plate,
      vehicleType: vehicleForm.vehicleType.trim() || undefined,
      vehicleBrand: vehicleForm.vehicleBrand.trim() || undefined,
      vehicleColor: vehicleForm.vehicleColor.trim() || undefined,
      driverName: vehicleForm.driverName.trim() || undefined,
      driverMobile: vehicleForm.driverMobile.trim() || undefined,
      parkingRequired: vehicleForm.parkingRequired,
      parkingLocationId: vehicleForm.parkingLocationId.trim() || undefined,
      parkingSpace: vehicleForm.parkingSpace.trim() || undefined,
      recordSource: vehicleForm.recordSource,
      remark: vehicleForm.remark.trim() || undefined
    })
    ElMessage.success('车辆登记已创建')
    vehicleDialogVisible.value = false
    await getVehicleList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    vehicleSaving.value = false
  }
}

// ---------------------------------------------------------------- 入场 / 离场 / 登记停车

async function handleVehicleEntry(row: VehicleVO): Promise<void> {
  if (vehicleBusy.value) return
  const version = row.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认车辆「${row.vehiclePlate}」入场？入场时间缺省由后端取当前时间。`,
      '车辆入场确认',
      { confirmButtonText: '确认入场', cancelButtonText: '取消', type: 'info' }
    )
  } catch {
    return
  }
  vehicleBusy.value = true
  try {
    await enterVehicle(row.id, { companyId: companyKey.value, version })
    ElMessage.success('车辆已入场')
    await getVehicleList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    vehicleBusy.value = false
  }
}

async function handleVehicleExit(row: VehicleVO): Promise<void> {
  if (vehicleBusy.value) return
  const version = row.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认车辆「${row.vehiclePlate}」离场？离场时间缺省由后端取当前时间。`,
      '车辆离场确认',
      { confirmButtonText: '确认离场', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  vehicleBusy.value = true
  try {
    await exitVehicle(row.id, { companyId: companyKey.value, version })
    ElMessage.success('车辆已离场')
    await getVehicleList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    vehicleBusy.value = false
  }
}

const parkingVisible = ref(false)
const parkingSaving = ref(false)
const parkingTarget = ref<VehicleVO | null>(null)
const parkingFormRef = ref<FormInstance>()

const parkingForm = reactive({
  parkingLocationId: '',
  parkingSpace: ''
})

const parkingRules = reactive<FormRules>({
  parkingLocationId: [{ required: true, message: '请输入停车位置 ID', trigger: 'blur' }]
})

function openParking(row: VehicleVO): void {
  if (vehicleBusy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  parkingTarget.value = row
  Object.assign(parkingForm, {
    parkingLocationId: row.parkingLocationId ?? '',
    parkingSpace: row.parkingSpace ?? ''
  })
  parkingVisible.value = true
  void nextTick(() => {
    parkingFormRef.value?.clearValidate()
  })
}

async function handleParkingSave(): Promise<void> {
  if (parkingSaving.value) return
  const target = parkingTarget.value
  if (!target) return
  const version = target.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  const formEl = parkingFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  parkingSaving.value = true
  try {
    await recordVehicleParking(target.id, {
      companyId: companyKey.value,
      version,
      parkingLocationId: parkingForm.parkingLocationId.trim(),
      parkingSpace: parkingForm.parkingSpace.trim() || undefined
    })
    ElMessage.success('停车登记已保存')
    parkingVisible.value = false
    await getVehicleList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    parkingSaving.value = false
  }
}

// ---------------------------------------------------------------- 车辆详情抽屉

const vehicleDetailVisible = ref(false)
const vehicleDetailLoading = ref(false)
const vehicleDetail = ref<VehicleVO | null>(null)
let vehicleDetailSeq = 0

async function openVehicleDetail(id: Id): Promise<void> {
  vehicleDetail.value = null
  vehicleDetailVisible.value = true
  const seq = vehicleDetailSeq + 1
  vehicleDetailSeq = seq
  vehicleDetailLoading.value = true
  try {
    const loaded = await getVehicle(id, companyKey.value)
    if (seq !== vehicleDetailSeq) return
    vehicleDetail.value = loaded
  } catch (error) {
    if (seq !== vehicleDetailSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === vehicleDetailSeq) vehicleDetailLoading.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

function reloadActiveTab(): void {
  if (activeTab.value === 'vehicle') {
    void getVehicleList()
  } else {
    void getBelongingList()
  }
}

watch(activeTab, (tab: TabKey, previous: TabKey) => {
  if (tab === previous) return
  reloadActiveTab()
})

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  checkinOptionsLoaded = false
  checkinOptions.value = []
  reloadActiveTab()
})

onMounted(() => {
  reloadActiveTab()
})
</script>

<template>
  <div class="app-container gad-visitor-belongings">

    <el-tabs v-model="activeTab" class="vb__tabs">
      <!-- ============================ 物品登记 ============================ -->
      <el-tab-pane label="物品登记" name="belonging">
        <el-card shadow="never" class="vb__card">
          <el-form :inline="true" :model="belongingQuery" class="vb__filters" @submit.prevent>
            <el-form-item label="入访登记ID">
              <el-input
                v-model="belongingQuery.checkinId"
                clearable
                placeholder="入访登记 ID"
                style="width: 150px"
                @keyup.enter="handleBelongingQuery"
              />
            </el-form-item>
            <el-form-item label="关键字">
              <el-input
                v-model="belongingQuery.keyword"
                clearable
                placeholder="物品编号 / 名称 / 序列号"
                style="width: 190px"
                @keyup.enter="handleBelongingQuery"
              />
            </el-form-item>
            <el-form-item label="登记状态">
              <el-select v-model="belongingQuery.entryStatus" clearable placeholder="全部" style="width: 130px">
                <el-option
                  v-for="(label, value) in BELONGING_ENTRY_STATUS_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="物品类型">
              <el-select v-model="belongingQuery.belongingType" clearable placeholder="全部" style="width: 130px">
                <el-option
                  v-for="(label, value) in BELONGING_TYPE_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Search" @click="handleBelongingQuery">查询</el-button>
              <el-button icon="Refresh" @click="resetBelongingQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never" class="vb__card">
          <el-row :gutter="10" class="vb__toolbar">
            <el-col :span="1.5">
              <el-button
                v-if="checkPermi([PERM.belongingAdd])"
                type="primary"
                plain
                icon="Plus"
                @click="openBelongCreate"
              >
                登记物品
              </el-button>
            </el-col>
            <el-col :span="1.5">
              <el-button icon="Refresh" @click="getBelongingList">刷新</el-button>
            </el-col>
          </el-row>

          <el-table v-loading="belongingLoading" :data="belongingRows" row-key="id" border>
            <el-table-column prop="belongingNo" label="物品编号" width="150" show-overflow-tooltip />
            <el-table-column prop="checkinId" label="入访登记ID" width="150" show-overflow-tooltip />
            <el-table-column label="物品类型" width="100" align="center">
              <template #default="scope">{{ belongingTypeLabel((scope.row as BelongingVO).belongingType) }}</template>
            </el-table-column>
            <el-table-column prop="belongingName" label="物品名称" min-width="140" show-overflow-tooltip />
            <el-table-column label="规格" min-width="100" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as BelongingVO).specification) }}</template>
            </el-table-column>
            <el-table-column label="序列号" min-width="120" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as BelongingVO).serialNo) }}</template>
            </el-table-column>
            <el-table-column label="数量" width="90" align="right">
              <template #default="scope">{{ qtyText((scope.row as BelongingVO).quantity) }}</template>
            </el-table-column>
            <el-table-column label="单位" width="70" align="center">
              <template #default="scope">{{ textOrDash((scope.row as BelongingVO).unitCode) }}</template>
            </el-table-column>
            <el-table-column label="登记状态" width="100" align="center">
              <template #default="scope">
                <el-tag :type="belongingStatusTagType((scope.row as BelongingVO).entryStatus)" size="small">
                  {{ belongingStatusLabel((scope.row as BelongingVO).entryStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="批准结果" width="100" align="center">
              <template #default="scope">{{ belongingApprovalLabel((scope.row as BelongingVO).approvalResult) }}</template>
            </el-table-column>
            <el-table-column label="带出校验" width="90" align="center">
              <template #default="scope">{{ booleanText((scope.row as BelongingVO).exitChecked) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="220" fixed="right">
              <template #default="scope">
                <el-button link type="primary" @click="openBelongDetail((scope.row as BelongingVO).id)">详情</el-button>
                <el-button
                  v-if="(scope.row as BelongingVO).entryStatus === 'REGISTERED' && checkPermi([PERM.belongingApprove])"
                  link
                  type="primary"
                  @click="openApprove(scope.row as BelongingVO)"
                >
                  批准
                </el-button>
                <el-button
                  v-if="(scope.row as BelongingVO).entryStatus === 'APPROVED' && checkPermi([PERM.belongingCheck])"
                  link
                  type="primary"
                  @click="openCheck(scope.row as BelongingVO)"
                >
                  进出校验
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无物品登记" />
            </template>
          </el-table>

          <el-pagination
            :current-page="belongingQuery.pageNum"
            :page-size="belongingQuery.pageSize"
            :total="belongingTotal"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            class="vb__pagination"
            @size-change="handleBelongingSizeChange"
            @current-change="handleBelongingCurrentChange"
          />
        </el-card>
      </el-tab-pane>

      <!-- ============================ 车辆登记 ============================ -->
      <el-tab-pane label="车辆登记" name="vehicle">
        <el-card shadow="never" class="vb__card">
          <el-form :inline="true" :model="vehicleQuery" class="vb__filters" @submit.prevent>
            <el-form-item label="入访登记ID">
              <el-input
                v-model="vehicleQuery.checkinId"
                clearable
                placeholder="入访登记 ID"
                style="width: 150px"
                @keyup.enter="handleVehicleQuery"
              />
            </el-form-item>
            <el-form-item label="车牌号">
              <el-input
                v-model="vehicleQuery.keyword"
                clearable
                placeholder="车牌号"
                style="width: 170px"
                @keyup.enter="handleVehicleQuery"
              />
            </el-form-item>
            <el-form-item label="车辆状态">
              <el-select v-model="vehicleQuery.vehicleStatus" clearable placeholder="全部" style="width: 130px">
                <el-option
                  v-for="(label, value) in VEHICLE_STATUS_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Search" @click="handleVehicleQuery">查询</el-button>
              <el-button icon="Refresh" @click="resetVehicleQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never" class="vb__card">
          <el-row :gutter="10" class="vb__toolbar">
            <el-col :span="1.5">
              <el-button
                v-if="checkPermi([PERM.vehicleAdd])"
                type="primary"
                plain
                icon="Plus"
                @click="openVehicleCreate"
              >
                登记车辆
              </el-button>
            </el-col>
            <el-col :span="1.5">
              <el-button icon="Refresh" @click="getVehicleList">刷新</el-button>
            </el-col>
          </el-row>

          <el-table v-loading="vehicleLoading" :data="vehicleRows" row-key="id" border>
            <el-table-column prop="vehiclePlate" label="车牌号" width="130" show-overflow-tooltip />
            <el-table-column prop="checkinId" label="入访登记ID" width="150" show-overflow-tooltip />
            <el-table-column label="车辆类型" width="100">
              <template #default="scope">{{ textOrDash((scope.row as VehicleVO).vehicleType) }}</template>
            </el-table-column>
            <el-table-column label="驾驶员" width="100">
              <template #default="scope">{{ textOrDash((scope.row as VehicleVO).driverName) }}</template>
            </el-table-column>
            <el-table-column label="驾驶员手机" width="120">
              <template #default="scope">{{ textOrDash((scope.row as VehicleVO).driverMobile) }}</template>
            </el-table-column>
            <el-table-column label="停车位置" width="140" show-overflow-tooltip>
              <template #default="scope"><GadRefLabel kind="location" :value="scope.row.parkingLocationId" /></template>
            </el-table-column>
            <el-table-column label="车位号" width="90">
              <template #default="scope">{{ textOrDash((scope.row as VehicleVO).parkingSpace) }}</template>
            </el-table-column>
            <el-table-column label="入场时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as VehicleVO).entryAt) }}</template>
            </el-table-column>
            <el-table-column label="离场时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as VehicleVO).exitAt) }}</template>
            </el-table-column>
            <el-table-column label="车辆状态" width="100" align="center">
              <template #default="scope">
                <el-tag :type="vehicleStatusTagType((scope.row as VehicleVO).vehicleStatus)" size="small">
                  {{ vehicleStatusLabel((scope.row as VehicleVO).vehicleStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="登记来源" width="100" align="center">
              <template #default="scope">{{ vehicleRecordSourceLabel((scope.row as VehicleVO).recordSource) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="260" fixed="right">
              <template #default="scope">
                <el-button link type="primary" @click="openVehicleDetail((scope.row as VehicleVO).id)">详情</el-button>
                <el-button
                  v-if="(scope.row as VehicleVO).vehicleStatus === 'REGISTERED' && checkPermi([PERM.vehicleEntry])"
                  link
                  type="primary"
                  :disabled="vehicleBusy"
                  @click="handleVehicleEntry(scope.row as VehicleVO)"
                >
                  入场
                </el-button>
                <el-button
                  v-if="(scope.row as VehicleVO).vehicleStatus === 'ENTERED' && checkPermi([PERM.vehicleParking])"
                  link
                  type="primary"
                  :disabled="vehicleBusy"
                  @click="openParking(scope.row as VehicleVO)"
                >
                  登记停车
                </el-button>
                <el-button
                  v-if="((scope.row as VehicleVO).vehicleStatus === 'ENTERED' || (scope.row as VehicleVO).vehicleStatus === 'PARKED') && checkPermi([PERM.vehicleExit])"
                  link
                  type="danger"
                  :disabled="vehicleBusy"
                  @click="handleVehicleExit(scope.row as VehicleVO)"
                >
                  离场
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无车辆登记" />
            </template>
          </el-table>

          <el-pagination
            :current-page="vehicleQuery.pageNum"
            :page-size="vehicleQuery.pageSize"
            :total="vehicleTotal"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            class="vb__pagination"
            @size-change="handleVehicleSizeChange"
            @current-change="handleVehicleCurrentChange"
          />
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- ============================ 登记物品对话框 ============================ -->
    <el-dialog v-model="belongDialogVisible" title="登记物品" width="680px">
      <el-form ref="belongFormRef" :model="belongForm" :rules="belongRules" label-width="100px">
        <el-form-item label="入访登记" prop="checkinId">
          <el-select
            v-if="checkinSelectEnabled"
            v-model="belongForm.checkinId"
            filterable
            clearable
            :loading="checkinOptionsLoading"
            placeholder="选择入访登记"
            style="width: 100%"
          >
            <el-option
              v-for="item in checkinOptions"
              :key="item.id"
              :label="checkinOptionLabel(item)"
              :value="item.id"
            />
          </el-select>
          <el-input v-else v-model="belongForm.checkinId" clearable placeholder="请输入入访登记 ID" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="物品类型" prop="belongingType">
              <el-select v-model="belongForm.belongingType" placeholder="请选择" style="width: 100%">
                <el-option
                  v-for="(label, value) in BELONGING_TYPE_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="物品名称" prop="belongingName">
              <el-input v-model="belongForm.belongingName" maxlength="128" placeholder="物品名称" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="规格">
              <el-input v-model="belongForm.specification" maxlength="128" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="序列号">
              <el-input v-model="belongForm.serialNo" maxlength="128" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="数量" prop="quantity">
              <el-input v-model="belongForm.quantity" placeholder="正数小数，如 1 或 1.5" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="单位">
              <el-input v-model="belongForm.unitCode" maxlength="32" placeholder="选填，如 台 / 件" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input v-model="belongForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="belongDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="belongSaving" @click="handleBelongSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 批准对话框 ============================ -->
    <el-dialog v-model="approveVisible" title="物品批准" width="520px">
      <el-form ref="approveFormRef" :model="approveForm" :rules="approveRules" label-width="90px">
        <el-form-item v-if="approveTarget" label="物品">
          <span>{{ approveTarget.belongingName }}（{{ approveTarget.belongingNo }}）</span>
        </el-form-item>
        <el-form-item label="批准结论" prop="result">
          <el-radio-group v-model="approveForm.result">
            <el-radio value="APPROVED">批准</el-radio>
            <el-radio value="REJECTED">驳回</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="approveForm.remark"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="批准/驳回说明（选填）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="approveVisible = false">取消</el-button>
        <el-button type="primary" :loading="approveSaving" @click="handleApprove">确定</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 进出校验对话框 ============================ -->
    <el-dialog v-model="checkVisible" title="物品进出校验" width="560px">
      <el-form ref="checkFormRef" :model="checkForm" :rules="checkRules" label-width="100px">
        <el-form-item v-if="checkTarget" label="物品">
          <span>{{ checkTarget.belongingName }}（{{ checkTarget.belongingNo }}）</span>
        </el-form-item>
        <el-form-item label="进出方向" prop="eventType">
          <el-radio-group v-model="checkForm.eventType">
            <el-radio value="ENTRY">带入</el-radio>
            <el-radio value="EXIT">带出</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="数量" prop="quantity">
          <el-input v-model="checkForm.quantity" placeholder="正数小数" style="width: 200px" />
        </el-form-item>
        <el-form-item label="校验结果" prop="checkResult">
          <el-radio-group v-model="checkForm.checkResult">
            <el-radio value="MATCHED">一致</el-radio>
            <el-radio value="DIFFERENT">不符</el-radio>
            <el-radio value="EXCEPTION">异常</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="差异说明" prop="differenceNote">
          <el-input
            v-model="checkForm.differenceNote"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="校验结果不一致或异常时必填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="checkVisible = false">取消</el-button>
        <el-button type="primary" :loading="checkSaving" @click="handleCheckSave">确定</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 物品详情抽屉 ============================ -->
    <el-drawer v-model="belongDetailVisible" title="物品登记详情" size="760px">
      <div v-loading="belongDetailLoading">
        <template v-if="belongDetail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="物品编号">{{ belongDetail.belongingNo }}</el-descriptions-item>
            <el-descriptions-item label="登记状态">
              <el-tag :type="belongingStatusTagType(belongDetail.entryStatus)" size="small">
                {{ belongingStatusLabel(belongDetail.entryStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="入访登记ID">{{ belongDetail.checkinId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="物品类型">{{ belongingTypeLabel(belongDetail.belongingType) }}</el-descriptions-item>
            <el-descriptions-item label="物品名称">{{ belongDetail.belongingName }}</el-descriptions-item>
            <el-descriptions-item label="规格">{{ textOrDash(belongDetail.specification) }}</el-descriptions-item>
            <el-descriptions-item label="序列号">{{ textOrDash(belongDetail.serialNo) }}</el-descriptions-item>
            <el-descriptions-item label="数量">{{ qtyText(belongDetail.quantity) }}</el-descriptions-item>
            <el-descriptions-item label="单位">{{ textOrDash(belongDetail.unitCode) }}</el-descriptions-item>
            <el-descriptions-item label="批准结果">{{ belongingApprovalLabel(belongDetail.approvalResult) }}</el-descriptions-item>
            <el-descriptions-item label="批准人"><GadRefLabel kind="person" :value="belongDetail.approvedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="批准时间">{{ formatDateTime(belongDetail.approvedAt) }}</el-descriptions-item>
            <el-descriptions-item label="带出校验">{{ booleanText(belongDetail.exitChecked) }}</el-descriptions-item>
            <el-descriptions-item label="校验人"><GadRefLabel kind="person" :value="belongDetail.exitCheckedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="校验时间">{{ formatDateTime(belongDetail.exitCheckedAt) }}</el-descriptions-item>
            <el-descriptions-item label="版本">{{ belongDetail.version ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ textOrDash(belongDetail.remark) }}</el-descriptions-item>
            <el-descriptions-item label="登记人"><GadRefLabel kind="person" :value="belongDetail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="登记时间">{{ formatDateTime(belongDetail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="belongDetail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(belongDetail.updatedAt) }}</el-descriptions-item>
          </el-descriptions>

          <div class="vb__section-title">进出校验记录</div>
          <el-table :data="belongDetail.events || []" border size="small">
            <el-table-column label="进出方向" width="90" align="center">
              <template #default="scope">{{ belongingEventLabel((scope.row as BelongingEventVO).eventType) }}</template>
            </el-table-column>
            <el-table-column label="事件时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as BelongingEventVO).eventAt) }}</template>
            </el-table-column>
            <el-table-column label="数量" width="90" align="right">
              <template #default="scope">{{ qtyText((scope.row as BelongingEventVO).quantity) }}</template>
            </el-table-column>
            <el-table-column label="校验人" width="110">
              <template #default="scope"><GadRefLabel kind="person" :value="scope.row.checkedBy" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="校验结果" width="100" align="center">
              <template #default="scope">
                <el-tag
                  v-if="(scope.row as BelongingEventVO).checkResult"
                  :type="belongingCheckTagType((scope.row as BelongingEventVO).checkResult)"
                  size="small"
                >
                  {{ belongingCheckResultLabel((scope.row as BelongingEventVO).checkResult) }}
                </el-tag>
                <span v-else>—</span>
              </template>
            </el-table-column>
            <el-table-column label="差异说明" min-width="160" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as BelongingEventVO).differenceNote) }}</template>
            </el-table-column>
            <template #empty>
              <span class="vb__muted">暂无进出校验记录</span>
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>

    <!-- ============================ 登记车辆对话框 ============================ -->
    <el-dialog v-model="vehicleDialogVisible" title="登记车辆" width="760px">
      <el-form ref="vehicleFormRef" :model="vehicleForm" :rules="vehicleRules" label-width="100px">
        <el-form-item label="入访登记" prop="checkinId">
          <el-select
            v-if="checkinSelectEnabled"
            v-model="vehicleForm.checkinId"
            filterable
            clearable
            :loading="checkinOptionsLoading"
            placeholder="选择入访登记"
            style="width: 100%"
          >
            <el-option
              v-for="item in checkinOptions"
              :key="item.id"
              :label="checkinOptionLabel(item)"
              :value="item.id"
            />
          </el-select>
          <el-input v-else v-model="vehicleForm.checkinId" clearable placeholder="请输入入访登记 ID" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="车牌号" prop="vehiclePlate">
              <el-input v-model="vehicleForm.vehiclePlate" maxlength="32" placeholder="车牌号（自动转为大写）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车辆类型">
              <el-input v-model="vehicleForm.vehicleType" maxlength="64" placeholder="如 轿车 / 货车" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="品牌">
              <el-input v-model="vehicleForm.vehicleBrand" maxlength="64" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="颜色">
              <el-input v-model="vehicleForm.vehicleColor" maxlength="32" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="驾驶员">
              <el-input v-model="vehicleForm.driverName" maxlength="64" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="驾驶员手机">
              <el-input v-model="vehicleForm.driverMobile" maxlength="20" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="登记来源" prop="recordSource">
              <el-select v-model="vehicleForm.recordSource" style="width: 100%">
                <el-option
                  v-for="(label, value) in VEHICLE_RECORD_SOURCE_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="需要停车">
              <el-checkbox v-model="vehicleForm.parkingRequired">需要安排停车</el-checkbox>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="停车位置">
              <GadRefInput v-model="vehicleForm.parkingLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择停车位置" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车位号">
              <el-input v-model="vehicleForm.parkingSpace" maxlength="64" placeholder="选填" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input v-model="vehicleForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="vehicleDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="vehicleSaving" @click="handleVehicleSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 登记停车对话框 ============================ -->
    <el-dialog v-model="parkingVisible" title="登记停车" width="480px">
      <el-form ref="parkingFormRef" :model="parkingForm" :rules="parkingRules" label-width="100px">
        <el-form-item v-if="parkingTarget" label="车辆">
          <span>{{ parkingTarget.vehiclePlate }}</span>
        </el-form-item>
        <el-form-item label="停车位置" prop="parkingLocationId">
          <GadRefInput v-model="parkingForm.parkingLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择停车位置" />
        </el-form-item>
        <el-form-item label="车位号">
          <el-input v-model="parkingForm.parkingSpace" maxlength="64" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="parkingVisible = false">取消</el-button>
        <el-button type="primary" :loading="parkingSaving" @click="handleParkingSave">确定</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 车辆详情抽屉 ============================ -->
    <el-drawer v-model="vehicleDetailVisible" title="车辆登记详情" size="760px">
      <div v-loading="vehicleDetailLoading">
        <template v-if="vehicleDetail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="车牌号">{{ vehicleDetail.vehiclePlate }}</el-descriptions-item>
            <el-descriptions-item label="车辆状态">
              <el-tag :type="vehicleStatusTagType(vehicleDetail.vehicleStatus)" size="small">
                {{ vehicleStatusLabel(vehicleDetail.vehicleStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="入访登记ID">{{ vehicleDetail.checkinId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="登记来源">{{ vehicleRecordSourceLabel(vehicleDetail.recordSource) }}</el-descriptions-item>
            <el-descriptions-item label="车辆类型">{{ textOrDash(vehicleDetail.vehicleType) }}</el-descriptions-item>
            <el-descriptions-item label="品牌">{{ textOrDash(vehicleDetail.vehicleBrand) }}</el-descriptions-item>
            <el-descriptions-item label="颜色">{{ textOrDash(vehicleDetail.vehicleColor) }}</el-descriptions-item>
            <el-descriptions-item label="需要停车">{{ booleanText(vehicleDetail.parkingRequired) }}</el-descriptions-item>
            <el-descriptions-item label="驾驶员">{{ textOrDash(vehicleDetail.driverName) }}</el-descriptions-item>
            <el-descriptions-item label="驾驶员手机">{{ textOrDash(vehicleDetail.driverMobile) }}</el-descriptions-item>
            <el-descriptions-item label="停车位置"><GadRefLabel kind="location" :value="vehicleDetail.parkingLocationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="车位号">{{ textOrDash(vehicleDetail.parkingSpace) }}</el-descriptions-item>
            <el-descriptions-item label="入场时间">{{ formatDateTime(vehicleDetail.entryAt) }}</el-descriptions-item>
            <el-descriptions-item label="离场时间">{{ formatDateTime(vehicleDetail.exitAt) }}</el-descriptions-item>
            <el-descriptions-item label="版本">{{ vehicleDetail.version ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注">{{ textOrDash(vehicleDetail.remark) }}</el-descriptions-item>
            <el-descriptions-item label="登记人"><GadRefLabel kind="person" :value="vehicleDetail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="登记时间">{{ formatDateTime(vehicleDetail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="vehicleDetail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(vehicleDetail.updatedAt) }}</el-descriptions-item>
          </el-descriptions>

          <div class="vb__section-title">停车记录</div>
          <el-table :data="vehicleDetail.parkingRecords || []" border size="small">
            <el-table-column label="停车位置" width="150" show-overflow-tooltip>
              <template #default="scope"><GadRefLabel kind="location" :value="scope.row.parkingLocationId" /></template>
            </el-table-column>
            <el-table-column label="车位号" width="100">
              <template #default="scope">{{ textOrDash((scope.row as VehicleParkingRecordVO).parkingSpace) }}</template>
            </el-table-column>
            <el-table-column label="停放时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as VehicleParkingRecordVO).parkedAt) }}</template>
            </el-table-column>
            <el-table-column label="驶离时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as VehicleParkingRecordVO).departedAt) }}</template>
            </el-table-column>
            <el-table-column label="停车状态" width="100" align="center">
              <template #default="scope">
                <el-tag
                  v-if="(scope.row as VehicleParkingRecordVO).parkingStatus"
                  :type="(scope.row as VehicleParkingRecordVO).parkingStatus === 'PARKED' ? 'success' : 'info'"
                  size="small"
                >
                  {{ vehicleParkingStatusLabel((scope.row as VehicleParkingRecordVO).parkingStatus) }}
                </el-tag>
                <span v-else>—</span>
              </template>
            </el-table-column>
            <el-table-column label="备注" min-width="140" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as VehicleParkingRecordVO).remark) }}</template>
            </el-table-column>
            <template #empty>
              <span class="vb__muted">暂无停车记录</span>
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.gad-visitor-belongings {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vb__alert {
  margin-bottom: 4px;
}

.vb__card {
  margin-bottom: 10px;
}

.vb__filters {
  margin-bottom: 0;
}

.vb__toolbar {
  margin-bottom: 8px;
}

.vb__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.vb__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.vb__section-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
</style>
