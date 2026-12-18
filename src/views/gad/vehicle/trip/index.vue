<script setup name="GadVehicleTrip" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelTrip,
  completeTrip,
  createTrip,
  departTrip,
  getTrip,
  listTrips,
  replaceTripStops,
  returnTrip,
  updateTrip
} from '@/api/gad/vehicle/trip'
import {
  TRIP_ABNORMAL_FLAG_OPTIONS,
  TRIP_STATUS_OPTIONS,
  TRIP_STOP_TYPE_OPTIONS,
  TRIP_TYPE_OPTIONS,
  tripAbnormalFlagLabel,
  tripAbnormalFlagTagType,
  tripStatusLabel,
  tripStatusTagType,
  tripStopTypeLabel,
  tripTypeLabel,
  type TripDetailVO,
  type TripStopInput,
  type TripStopType,
  type TripStopVO,
  type TripType,
  type TripVO
} from '@/types/gad/vehicle/trip'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 车辆行程页（菜单组件 gad/vehicle/trip/index）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（新增）、PUT /{id}（编辑）、PUT /{id}/stops（停靠点整体替换）、
 *   POST /{id}/depart（出车）、POST /{id}/return（收车）、POST /{id}/complete（完成）、
 *   POST /{id}/cancel（取消）；
 * - 状态机：PREPARED→DEPARTED→RETURNED→COMPLETED；PREPARED→CANCELLED；
 * - 仅 PREPARED 可编辑/出车/取消；PREPARED/DEPARTED 可维护停靠点；DEPARTED 可收车；RETURNED 可完成；
 * - 出车里程/运行小时不得低于车辆当前值，收车里程/运行小时不得低于出车值（由后端校验）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:trip:list',
  query: 'gad:vehicle:trip:query',
  add: 'gad:vehicle:trip:add',
  edit: 'gad:vehicle:trip:edit',
  depart: 'gad:vehicle:trip:depart',
  returnTrip: 'gad:vehicle:trip:return',
  complete: 'gad:vehicle:trip:complete',
  cancel: 'gad:vehicle:trip:cancel',
  stop: 'gad:vehicle:trip:stop'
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

function formDateTime(value?: string | null): string {
  const text = formatDateTime(value)
  return text === '—' ? '' : text
}

function numericOrNull(value?: number | string | null): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isNaN(parsed) ? null : parsed
}

const loading = ref(false)
const rows = ref<TripVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  siteId: '',
  vehicleId: '',
  driverId: '',
  dispatchId: '',
  taskId: '',
  applicationId: '',
  tripType: '',
  tripStatus: '',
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
  for (const item of [
    { label: '站点ID', value: query.siteId },
    { label: '车辆ID', value: query.vehicleId },
    { label: '司机ID', value: query.driverId },
    { label: '调度ID', value: query.dispatchId },
    { label: '任务ID', value: query.taskId },
    { label: '申请ID', value: query.applicationId }
  ]) {
    if (item.value.trim() !== '' && !/^\d+$/.test(item.value.trim())) {
      ElMessage.warning(`${item.label}必须为数字`)
      return
    }
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listTrips({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      driverId: query.driverId.trim() || undefined,
      dispatchId: query.dispatchId.trim() || undefined,
      taskId: query.taskId.trim() || undefined,
      applicationId: query.applicationId.trim() || undefined,
      tripType: query.tripType || undefined,
      tripStatus: query.tripStatus || undefined,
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
  query.siteId = ''
  query.vehicleId = ''
  query.driverId = ''
  query.dispatchId = ''
  query.taskId = ''
  query.applicationId = ''
  query.tripType = ''
  query.tripStatus = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

interface TripFormModel {
  siteId: string
  dispatchId: string
  taskId: string
  applicationId: string
  vehicleId: string
  driverId: string
  tripType: TripType
  plannedDepartureAt: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<TripFormModel>({
  siteId: '',
  dispatchId: '',
  taskId: '',
  applicationId: '',
  vehicleId: '',
  driverId: '',
  tripType: 'OFFICIAL',
  plannedDepartureAt: ''
})

function validateNumericId(
  label: string,
  optional: boolean
): (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule, value, callback) => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (optional) {
        callback()
      } else {
        callback(new Error(`请输入${label}`))
      }
      return
    }
    if (!/^\d+$/.test(text) || Number(text) <= 0) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

const rules: FormRules = {
  siteId: [{ validator: validateNumericId('站点ID', false), trigger: 'blur' }],
  dispatchId: [{ validator: validateNumericId('调度ID', true), trigger: 'blur' }],
  taskId: [{ validator: validateNumericId('任务ID', true), trigger: 'blur' }],
  applicationId: [{ validator: validateNumericId('用车申请ID', true), trigger: 'blur' }],
  vehicleId: [{ validator: validateNumericId('车辆ID', false), trigger: 'blur' }],
  driverId: [{ validator: validateNumericId('司机ID', true), trigger: 'blur' }],
  tripType: [{ required: true, message: '请选择行程类型', trigger: 'change' }]
}

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    dispatchId: '',
    taskId: '',
    applicationId: '',
    vehicleId: '',
    driverId: '',
    tripType: 'OFFICIAL' as TripType,
    plannedDepartureAt: ''
  })
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增车辆行程的权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: TripVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑车辆行程的权限')
    return
  }
  if (row.tripStatus !== 'PREPARED') {
    ElMessage.warning('仅已准备状态的行程可编辑')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  Object.assign(form, {
    siteId: row.siteId ? String(row.siteId) : '',
    dispatchId: row.dispatchId ? String(row.dispatchId) : '',
    taskId: row.taskId ? String(row.taskId) : '',
    applicationId: row.applicationId ? String(row.applicationId) : '',
    vehicleId: row.vehicleId ? String(row.vehicleId) : '',
    driverId: row.driverId ? String(row.driverId) : '',
    tripType: (row.tripType || 'OFFICIAL') as TripType,
    plannedDepartureAt: formDateTime(row.plannedDepartureAt)
  })
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function submitForm(): Promise<void> {
  if (submitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存车辆行程')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      siteId: form.siteId.trim(),
      dispatchId: form.dispatchId.trim() || null,
      taskId: form.taskId.trim() || null,
      applicationId: form.applicationId.trim() || null,
      vehicleId: form.vehicleId.trim(),
      driverId: form.driverId.trim() || null,
      tripType: form.tripType,
      plannedDepartureAt: form.plannedDepartureAt || null
    }
    if (formMode.value === 'edit') {
      await updateTrip(currentId.value, payload)
      ElMessage.success('车辆行程已更新')
    } else {
      await createTrip(payload)
      ElMessage.success('车辆行程已创建')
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
const detail = ref<TripDetailVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getTrip(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: TripVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆行程详情的权限')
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
    detailId.value = ''
    detail.value = null
  }
}

// ---------------------------------------------------------------- 停靠点维护

interface StopFormRow {
  _key: string
  stopSequence: number | undefined
  stopType: TripStopType
  locationId: string
  addressSnapshot: string
  plannedArrivalAt: string
  actualArrivalAt: string
  plannedDepartureAt: string
  actualDepartureAt: string
  stopDescription: string
}

const stopsVisible = ref(false)
const stopsLoading = ref(false)
const stopsSubmitting = ref(false)
const stopsRow = ref<TripVO | null>(null)
const stopRows = ref<StopFormRow[]>([])
let stopsLoadSeq = 0
let stopRowKeySeq = 0

function nextStopRowKey(): string {
  stopRowKeySeq += 1
  return `stop-${stopRowKeySeq}`
}

function emptyStopRow(sequence: number): StopFormRow {
  return {
    _key: nextStopRowKey(),
    stopSequence: sequence,
    stopType: 'STOP',
    locationId: '',
    addressSnapshot: '',
    plannedArrivalAt: '',
    actualArrivalAt: '',
    plannedDepartureAt: '',
    actualDepartureAt: '',
    stopDescription: ''
  }
}

function stopRowFromVO(stop: TripStopVO): StopFormRow {
  return {
    _key: nextStopRowKey(),
    stopSequence: stop.stopSequence ?? undefined,
    stopType: (stop.stopType || 'STOP') as TripStopType,
    locationId: stop.locationId ? String(stop.locationId) : '',
    addressSnapshot: stop.addressSnapshot ?? '',
    plannedArrivalAt: formDateTime(stop.plannedArrivalAt),
    actualArrivalAt: formDateTime(stop.actualArrivalAt),
    plannedDepartureAt: formDateTime(stop.plannedDepartureAt),
    actualDepartureAt: formDateTime(stop.actualDepartureAt),
    stopDescription: stop.stopDescription ?? ''
  }
}

async function openStops(row: TripVO): Promise<void> {
  if (!hasPermission(PERM.stop)) {
    ElMessage.warning('当前用户没有维护停靠点的权限')
    return
  }
  if (row.tripStatus !== 'PREPARED' && row.tripStatus !== 'DEPARTED') {
    ElMessage.warning('仅已准备或已出发状态的行程可维护停靠点')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法维护停靠点')
    return
  }
  const seq = stopsLoadSeq + 1
  stopsLoadSeq = seq
  stopsRow.value = row
  stopRows.value = []
  stopsVisible.value = true
  stopsLoading.value = true
  try {
    const result = await getTrip(row.id, companyKey.value)
    if (seq !== stopsLoadSeq) return
    stopRows.value = (result.stops ?? []).map((stop: TripStopVO) => stopRowFromVO(stop))
  } catch (error) {
    if (seq !== stopsLoadSeq) return
    ElMessage.error(errorMessage(error))
    stopsVisible.value = false
  } finally {
    if (seq === stopsLoadSeq) stopsLoading.value = false
  }
}

function addStopRow(): void {
  const maxSequence = stopRows.value.reduce(
    (max: number, item: StopFormRow) => Math.max(max, item.stopSequence ?? 0),
    0
  )
  stopRows.value.push(emptyStopRow(maxSequence + 1))
}

function removeStopRow(index: number): void {
  stopRows.value.splice(index, 1)
}

async function submitStops(): Promise<void> {
  if (stopsSubmitting.value) return
  const row = stopsRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存停靠点')
    return
  }
  const seen = new Set<number>()
  const payload: TripStopInput[] = []
  for (let index = 0; index < stopRows.value.length; index += 1) {
    const item = stopRows.value[index]
    if (!item) continue
    const sequence = item.stopSequence
    if (sequence === undefined || sequence === null || !Number.isInteger(sequence) || sequence <= 0) {
      ElMessage.warning(`第 ${index + 1} 个停靠点的停靠顺序必须为大于 0 的整数`)
      return
    }
    if (seen.has(sequence)) {
      ElMessage.warning(`停靠顺序 ${sequence} 重复`)
      return
    }
    seen.add(sequence)
    if (!item.stopType) {
      ElMessage.warning(`第 ${index + 1} 个停靠点请选择停靠类型`)
      return
    }
    const locationId = item.locationId.trim()
    if (locationId !== '' && (!/^\d+$/.test(locationId) || Number(locationId) <= 0)) {
      ElMessage.warning(`第 ${index + 1} 个停靠点的地点ID必须为正整数`)
      return
    }
    if (item.addressSnapshot.trim().length > 500) {
      ElMessage.warning(`第 ${index + 1} 个停靠点的地址快照不能超过 500 个字符`)
      return
    }
    if (item.stopDescription.trim().length > 1000) {
      ElMessage.warning(`第 ${index + 1} 个停靠点的停靠说明不能超过 1000 个字符`)
      return
    }
    payload.push({
      stopSequence: sequence,
      stopType: item.stopType,
      locationId: locationId || null,
      addressSnapshot: item.addressSnapshot.trim() || null,
      plannedArrivalAt: item.plannedArrivalAt || null,
      actualArrivalAt: item.actualArrivalAt || null,
      plannedDepartureAt: item.plannedDepartureAt || null,
      actualDepartureAt: item.actualDepartureAt || null,
      stopDescription: item.stopDescription.trim() || null
    })
  }
  stopsSubmitting.value = true
  try {
    await replaceTripStops(row.id, companyKey.value, payload)
    ElMessage.success('停靠点已保存')
    stopsVisible.value = false
    void getList()
    if (detailVisible.value && detail.value?.id === row.id) {
      void loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    stopsSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 出车 / 收车

type TripActionType = 'depart' | 'return'

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<TripActionType>('depart')
const actionRow = ref<TripVO | null>(null)

const actionForm = reactive({
  actualDepartureAt: '',
  departureMileage: undefined as number | undefined,
  departureOperatingHours: undefined as number | undefined,
  departureLocationId: '',
  departureRemark: '',
  actualReturnAt: '',
  returnMileage: undefined as number | undefined,
  returnOperatingHours: undefined as number | undefined,
  returnLocationId: '',
  returnRemark: '',
  abnormalFlag: 0 as 0 | 1,
  abnormalDescription: ''
})

const actionTitle = computed<string>(() =>
  actionType.value === 'depart' ? '登记出车' : '登记收车'
)
const actionTip = computed<string>(() =>
  actionType.value === 'depart'
    ? '出车后行程状态变为已出发并生成联动计量记录；出车里程/运行小时不得低于车辆当前值。'
    : '收车后行程状态变为已收车；收车里程/运行小时不得低于出车值。'
)

function resetActionForm(): void {
  Object.assign(actionForm, {
    actualDepartureAt: '',
    departureMileage: undefined,
    departureOperatingHours: undefined,
    departureLocationId: '',
    departureRemark: '',
    actualReturnAt: '',
    returnMileage: undefined,
    returnOperatingHours: undefined,
    returnLocationId: '',
    returnRemark: '',
    abnormalFlag: 0 as 0 | 1,
    abnormalDescription: ''
  })
}

function openAction(row: TripVO, type: TripActionType): void {
  if (type === 'depart') {
    if (!hasPermission(PERM.depart)) {
      ElMessage.warning('当前用户没有登记出车的权限')
      return
    }
    if (row.tripStatus !== 'PREPARED') {
      ElMessage.warning('仅已准备状态的行程可登记出车')
      return
    }
  } else {
    if (!hasPermission(PERM.returnTrip)) {
      ElMessage.warning('当前用户没有登记收车的权限')
      return
    }
    if (row.tripStatus !== 'DEPARTED') {
      ElMessage.warning('仅已出发状态的行程可登记收车')
      return
    }
  }
  actionType.value = type
  actionRow.value = row
  resetActionForm()
  actionVisible.value = true
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法执行操作')
    return
  }
  if (actionType.value === 'depart') {
    if (
      actionForm.departureMileage !== undefined
      && actionForm.departureMileage !== null
      && actionForm.departureMileage < 0
    ) {
      ElMessage.warning('出车里程不能为负数')
      return
    }
    if (
      actionForm.departureOperatingHours !== undefined
      && actionForm.departureOperatingHours !== null
      && actionForm.departureOperatingHours < 0
    ) {
      ElMessage.warning('出车运行小时不能为负数')
      return
    }
    const locationId = actionForm.departureLocationId.trim()
    if (locationId !== '' && (!/^\d+$/.test(locationId) || Number(locationId) <= 0)) {
      ElMessage.warning('出车地点ID必须为正整数')
      return
    }
    if (actionForm.departureRemark.trim().length > 1000) {
      ElMessage.warning('出车备注不能超过 1000 个字符')
      return
    }
    actionSubmitting.value = true
    try {
      await departTrip(row.id, {
        companyId: companyKey.value,
        actualDepartureAt: actionForm.actualDepartureAt || null,
        departureMileage: actionForm.departureMileage ?? null,
        departureOperatingHours: actionForm.departureOperatingHours ?? null,
        departureLocationId: locationId || null,
        departureRemark: actionForm.departureRemark.trim() || null
      })
      ElMessage.success('已登记出车')
      actionVisible.value = false
      void getList()
      if (detailVisible.value && detail.value?.id === row.id) {
        void loadDetail()
      }
    } catch (error) {
      ElMessage.error(errorMessage(error))
    } finally {
      actionSubmitting.value = false
    }
    return
  }
  if (
    actionForm.returnMileage !== undefined
    && actionForm.returnMileage !== null
    && actionForm.returnMileage < 0
  ) {
    ElMessage.warning('收车里程不能为负数')
    return
  }
  if (
    actionForm.returnOperatingHours !== undefined
    && actionForm.returnOperatingHours !== null
    && actionForm.returnOperatingHours < 0
  ) {
    ElMessage.warning('收车运行小时不能为负数')
    return
  }
  const departureMileage = numericOrNull(row.departureMileage)
  if (
    actionForm.returnMileage !== undefined
    && actionForm.returnMileage !== null
    && departureMileage !== null
    && actionForm.returnMileage < departureMileage
  ) {
    ElMessage.warning('收车里程不能小于出车里程')
    return
  }
  const departureHours = numericOrNull(row.departureOperatingHours)
  if (
    actionForm.returnOperatingHours !== undefined
    && actionForm.returnOperatingHours !== null
    && departureHours !== null
    && actionForm.returnOperatingHours < departureHours
  ) {
    ElMessage.warning('收车运行小时不能小于出车运行小时')
    return
  }
  const returnLocationId = actionForm.returnLocationId.trim()
  if (returnLocationId !== '' && (!/^\d+$/.test(returnLocationId) || Number(returnLocationId) <= 0)) {
    ElMessage.warning('收车地点ID必须为正整数')
    return
  }
  if (actionForm.returnRemark.trim().length > 1000) {
    ElMessage.warning('收车备注不能超过 1000 个字符')
    return
  }
  if (actionForm.abnormalDescription.trim().length > 2000) {
    ElMessage.warning('异常说明不能超过 2000 个字符')
    return
  }
  actionSubmitting.value = true
  try {
    await returnTrip(row.id, {
      companyId: companyKey.value,
      actualReturnAt: actionForm.actualReturnAt || null,
      returnMileage: actionForm.returnMileage ?? null,
      returnOperatingHours: actionForm.returnOperatingHours ?? null,
      returnLocationId: returnLocationId || null,
      returnRemark: actionForm.returnRemark.trim() || null,
      abnormalFlag: actionForm.abnormalFlag,
      abnormalDescription: actionForm.abnormalDescription.trim() || null
    })
    ElMessage.success('已登记收车')
    actionVisible.value = false
    void getList()
    if (detailVisible.value && detail.value?.id === row.id) {
      void loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 完成 / 取消

type SimpleAction = 'complete' | 'cancel'

const actionBusyId = ref('')

async function runSimpleAction(row: TripVO, action: SimpleAction): Promise<void> {
  if (action === 'complete') {
    if (!hasPermission(PERM.complete)) {
      ElMessage.warning('当前用户没有完成行程的权限')
      return
    }
  } else if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消行程的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法执行操作')
    return
  }
  const title = action === 'complete' ? '完成行程' : '取消行程'
  const tip =
    action === 'complete'
      ? '确认完成该车辆行程？行程状态将变为已完成。'
      : '确认取消该车辆行程？取消后不可恢复。'
  try {
    await ElMessageBox.confirm(tip, title, {
      type: action === 'cancel' ? 'warning' : 'info',
      confirmButtonText: action === 'complete' ? '确认完成' : '确认取消',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  if (actionBusyId.value !== '') return
  actionBusyId.value = row.id
  try {
    if (action === 'complete') {
      await completeTrip(row.id, companyKey.value)
    } else {
      await cancelTrip(row.id, companyKey.value)
    }
    ElMessage.success(action === 'complete' ? '行程已完成' : '行程已取消')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusyId.value = ''
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  stopsVisible.value = false
  actionVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detailId.value = ''
  detail.value = null
  stopsLoadSeq += 1
  stopsLoading.value = false
  stopsRow.value = null
  stopRows.value = []
  actionRow.value = null
  actionBusyId.value = ''
  query.pageNum = 1
  query.siteId = ''
  query.vehicleId = ''
  query.driverId = ''
  query.dispatchId = ''
  query.taskId = ''
  query.applicationId = ''
  query.tripType = ''
  query.tripStatus = ''
  query.keyword = ''
  rows.value = []
  total.value = 0
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="veh-trip-page app-container">

    <el-card shadow="never" class="veh-trip-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="站点">
          <GadRefInput v-model="query.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" style="width: 110px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="司机">
          <GadRefInput v-model="query.driverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择司机" style="width: 110px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="调度ID">
          <el-input
            v-model="query.dispatchId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="任务ID">
          <el-input
            v-model="query.taskId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="申请ID">
          <el-input
            v-model="query.applicationId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="行程类型">
          <el-select v-model="query.tripType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in TRIP_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="行程状态">
          <el-select v-model="query.tripStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in TRIP_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="行程单号">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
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
        <div class="veh-trip-page__toolbar">
          <span class="veh-trip-page__title">车辆行程</span>
          <div class="veh-trip-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增行程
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
        empty-text="暂无车辆行程"
      >
        <el-table-column label="行程单号" prop="tripNo" width="160" show-overflow-tooltip />
        <el-table-column label="车辆ID" prop="vehicleId" width="100" show-overflow-tooltip />
        <el-table-column label="司机" prop="driverId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="driver" :value="row.driverId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="站点" prop="siteId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.siteId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="行程类型" width="105" align="center">
          <template #default="{ row }">
            {{ tripTypeLabel(row.tripType) }}
          </template>
        </el-table-column>
        <el-table-column label="行程状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="tripStatusTagType(row.tripStatus)" size="small">
              {{ tripStatusLabel(row.tripStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="计划出发" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.plannedDepartureAt) }}
          </template>
        </el-table-column>
        <el-table-column label="实际出发" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actualDepartureAt) }}
          </template>
        </el-table-column>
        <el-table-column label="实际收车" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actualReturnAt) }}
          </template>
        </el-table-column>
        <el-table-column label="里程距离" width="95" align="right">
          <template #default="{ row }">
            {{ row.mileageDistance ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="异常标记" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="tripAbnormalFlagTagType(row.abnormalFlag)" size="small">
              {{ tripAbnormalFlagLabel(row.abnormalFlag) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="320" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.tripStatus === 'PREPARED'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.stop)
                  && (row.tripStatus === 'PREPARED' || row.tripStatus === 'DEPARTED')
              "
              link
              type="primary"
              size="small"
              @click="openStops(row)"
            >
              停靠点
            </el-button>
            <el-button
              v-if="hasPermission(PERM.depart) && row.tripStatus === 'PREPARED'"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'depart')"
            >
              出车
            </el-button>
            <el-button
              v-if="hasPermission(PERM.returnTrip) && row.tripStatus === 'DEPARTED'"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'return')"
            >
              收车
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && row.tripStatus === 'RETURNED'"
              link
              type="success"
              size="small"
              :loading="actionBusyId === row.id"
              @click="runSimpleAction(row, 'complete')"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && row.tripStatus === 'PREPARED'"
              link
              type="danger"
              size="small"
              :loading="actionBusyId === row.id"
              @click="runSimpleAction(row, 'cancel')"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="veh-trip-page__pagination">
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
      :title="formMode === 'edit' ? '编辑车辆行程' : '新增车辆行程'"
      width="780px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-trip-page__form-alert"
        title="新建行程初始状态为已准备；仅已准备状态可编辑；车辆须为可用车辆（非已报废）；调度/任务/用车申请/司机若填写须归属有效档案。"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="站点" prop="siteId">
              <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车辆ID" prop="vehicleId">
              <el-input v-model="form.vehicleId" maxlength="19" placeholder="数字车辆ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="行程类型" prop="tripType">
              <el-select v-model="form.tripType" style="width: 100%">
                <el-option
                  v-for="item in TRIP_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划出发时间">
              <el-date-picker
                v-model="form.plannedDepartureAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="司机" prop="driverId">
              <GadRefInput v-model="form.driverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择司机" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="调度ID" prop="dispatchId">
              <el-input v-model="form.dispatchId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="任务ID" prop="taskId">
              <el-input v-model="form.taskId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="用车申请ID" prop="applicationId">
              <el-input v-model="form.applicationId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="veh-trip-page__dialog-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '保存' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="车辆行程详情"
      size="860px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-trip-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="行程ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="行程单号">{{ detail.tripNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="司机"><GadRefLabel kind="driver" :value="detail.driverId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="行程类型">
              {{ tripTypeLabel(detail.tripType) }}
            </el-descriptions-item>
            <el-descriptions-item label="行程状态">
              <el-tag :type="tripStatusTagType(detail.tripStatus)" size="small">
                {{ tripStatusLabel(detail.tripStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="调度ID">{{ detail.dispatchId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="任务ID">{{ detail.taskId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="用车申请ID">
              {{ detail.applicationId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="版本号">
              {{ detail.version ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="计划出发时间">
              {{ formatDateTime(detail.plannedDepartureAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="实际出发时间">
              {{ formatDateTime(detail.actualDepartureAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="实际收车时间">
              {{ formatDateTime(detail.actualReturnAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="出车地点">
              <GadRefLabel kind="location" :value="detail.departureLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="收车地点">
              <GadRefLabel kind="location" :value="detail.returnLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="出车里程">
              {{ detail.departureMileage ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="收车里程">
              {{ detail.returnMileage ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="行驶里程">
              {{ detail.mileageDistance ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="出车运行小时">
              {{ detail.departureOperatingHours ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="收车运行小时">
              {{ detail.returnOperatingHours ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="使用小时">
              {{ detail.operatingHoursUsed ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="出车操作人">
              {{ detail.departureOperator || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="收车操作人">
              {{ detail.returnOperator || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="出车备注" :span="2">
              {{ detail.departureRemark || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="收车备注" :span="2">
              {{ detail.returnRemark || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="异常标记">
              <el-tag :type="tripAbnormalFlagTagType(detail.abnormalFlag)" size="small">
                {{ tripAbnormalFlagLabel(detail.abnormalFlag) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="异常说明" :span="2">
              {{ detail.abnormalDescription || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="veh-trip-page__stops">
            <div class="veh-trip-page__stops-title">停靠点（{{ detail.stops?.length ?? 0 }}）</div>
            <el-table
              :data="detail.stops ?? []"
              border
              size="small"
              empty-text="暂无停靠点"
            >
              <el-table-column label="顺序" prop="stopSequence" width="70" align="center" />
              <el-table-column label="类型" width="90" align="center">
                <template #default="{ row }">
                  {{ tripStopTypeLabel(row.stopType) }}
                </template>
              </el-table-column>
              <el-table-column label="地点" prop="locationId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
              <el-table-column label="地址快照" prop="addressSnapshot" min-width="150" show-overflow-tooltip />
              <el-table-column label="计划到达" width="150">
                <template #default="{ row }">
                  {{ formatDateTime(row.plannedArrivalAt) }}
                </template>
              </el-table-column>
              <el-table-column label="实际到达" width="150">
                <template #default="{ row }">
                  {{ formatDateTime(row.actualArrivalAt) }}
                </template>
              </el-table-column>
              <el-table-column label="计划离开" width="150">
                <template #default="{ row }">
                  {{ formatDateTime(row.plannedDepartureAt) }}
                </template>
              </el-table-column>
              <el-table-column label="实际离开" width="150">
                <template #default="{ row }">
                  {{ formatDateTime(row.actualDepartureAt) }}
                </template>
              </el-table-column>
              <el-table-column label="说明" prop="stopDescription" min-width="140" show-overflow-tooltip />
            </el-table>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无行程详情" />
      </div>
      <template #footer>
        <div class="veh-trip-page__dialog-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="stopsVisible"
      title="维护停靠点（整体替换）"
      width="1080px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-trip-page__form-alert"
        title="保存时以当前列表整体替换行程停靠点，清空列表即删除全部停靠点；停靠顺序必须为大于 0 且不重复的整数；仅已准备/已出发行程可维护。"
      />
      <div v-loading="stopsLoading" class="veh-trip-page__stop-editor">
        <div class="veh-trip-page__stop-toolbar">
          <span class="veh-trip-page__stop-info">
            行程：{{ stopsRow?.tripNo || '—' }}（{{ tripStatusLabel(stopsRow?.tripStatus) }}）
          </span>
          <el-button type="primary" plain size="small" :disabled="stopsLoading" @click="addStopRow">
            添加停靠点
          </el-button>
        </div>
        <el-empty
          v-if="stopRows.length === 0 && !stopsLoading"
          :image-size="64"
          description="暂无停靠点，保存后将清空该行程全部停靠点"
        />
        <el-card
          v-for="(row, index) in stopRows"
          :key="row._key"
          shadow="never"
          class="veh-trip-page__stop-card"
        >
          <template #header>
            <div class="veh-trip-page__stop-card-head">
              <span>停靠点 {{ Number(index) + 1 }}</span>
              <el-button link type="danger" size="small" @click="removeStopRow(index)">
                删除
              </el-button>
            </div>
          </template>
          <el-form label-width="90px" size="small">
            <el-row :gutter="12">
              <el-col :span="8">
                <el-form-item label="停靠顺序" required>
                  <el-input-number
                    v-model="row.stopSequence"
                    :min="1"
                    :precision="0"
                    :step="1"
                    controls-position="right"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="停靠类型" required>
                  <el-select v-model="row.stopType" style="width: 100%">
                    <el-option
                      v-for="item in TRIP_STOP_TYPE_OPTIONS"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="地点">
                  <GadRefInput v-model="row.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点" />
                </el-form-item>
              </el-col>
              <el-col :span="16">
                <el-form-item label="地址快照">
                  <el-input v-model="row.addressSnapshot" maxlength="500" placeholder="选填" />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="计划到达">
                  <el-date-picker
                    v-model="row.plannedArrivalAt"
                    type="datetime"
                    value-format="YYYY-MM-DD HH:mm:ss"
                    format="YYYY-MM-DD HH:mm:ss"
                    placeholder="选填"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="计划离开">
                  <el-date-picker
                    v-model="row.plannedDepartureAt"
                    type="datetime"
                    value-format="YYYY-MM-DD HH:mm:ss"
                    format="YYYY-MM-DD HH:mm:ss"
                    placeholder="选填"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="实际到达">
                  <el-date-picker
                    v-model="row.actualArrivalAt"
                    type="datetime"
                    value-format="YYYY-MM-DD HH:mm:ss"
                    format="YYYY-MM-DD HH:mm:ss"
                    placeholder="选填"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="实际离开">
                  <el-date-picker
                    v-model="row.actualDepartureAt"
                    type="datetime"
                    value-format="YYYY-MM-DD HH:mm:ss"
                    format="YYYY-MM-DD HH:mm:ss"
                    placeholder="选填"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="24">
                <el-form-item label="停靠说明">
                  <el-input
                    v-model="row.stopDescription"
                    type="textarea"
                    :rows="2"
                    maxlength="1000"
                    show-word-limit
                    placeholder="选填"
                  />
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
        </el-card>
      </div>
      <template #footer>
        <div class="veh-trip-page__dialog-footer">
          <el-button @click="stopsVisible = false">取 消</el-button>
          <el-button type="primary" :loading="stopsSubmitting" @click="submitStops">
            保存停靠点
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="actionVisible"
      :title="actionTitle"
      width="640px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-trip-page__form-alert"
        :title="actionTip"
      />
      <el-form label-width="130px">
        <template v-if="actionType === 'depart'">
          <el-form-item label="实际出发时间">
            <el-date-picker
              v-model="actionForm.actualDepartureAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，默认当前时间"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="出车里程">
            <el-input-number
              v-model="actionForm.departureMileage"
              :min="0"
              :precision="2"
              :step="1"
              controls-position="right"
              placeholder="选填，不得低于当前里程"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="出车运行小时">
            <el-input-number
              v-model="actionForm.departureOperatingHours"
              :min="0"
              :precision="2"
              :step="0.5"
              controls-position="right"
              placeholder="选填，不得低于当前运行小时"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="出车地点">
            <GadRefInput v-model="actionForm.departureLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择出车地点" />
          </el-form-item>
          <el-form-item label="出车备注">
            <el-input
              v-model="actionForm.departureRemark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </template>

        <template v-else>
          <el-form-item label="实际收车时间">
            <el-date-picker
              v-model="actionForm.actualReturnAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，默认当前时间"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="收车里程">
            <el-input-number
              v-model="actionForm.returnMileage"
              :min="0"
              :precision="2"
              :step="1"
              controls-position="right"
              placeholder="选填，不得低于出车里程"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="收车运行小时">
            <el-input-number
              v-model="actionForm.returnOperatingHours"
              :min="0"
              :precision="2"
              :step="0.5"
              controls-position="right"
              placeholder="选填，不得低于出车运行小时"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="收车地点">
            <GadRefInput v-model="actionForm.returnLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择收车地点" />
          </el-form-item>
          <el-form-item label="收车备注">
            <el-input
              v-model="actionForm.returnRemark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
          <el-form-item label="是否异常">
            <el-select v-model="actionForm.abnormalFlag" style="width: 160px">
              <el-option
                v-for="item in TRIP_ABNORMAL_FLAG_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value === '1' ? 1 : 0"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="异常说明">
            <el-input
              v-model="actionForm.abnormalDescription"
              type="textarea"
              :rows="2"
              maxlength="2000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <div class="veh-trip-page__dialog-footer">
          <el-button @click="actionVisible = false">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">
            确认提交
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.veh-trip-page__alert {
  margin-bottom: 12px;
}

.veh-trip-page__filter {
  margin-bottom: 12px;
}

.veh-trip-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-trip-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-trip-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-trip-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.veh-trip-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-trip-page__form-alert {
  margin-bottom: 12px;
}

.veh-trip-page__detail {
  min-height: 180px;
}

.veh-trip-page__stops {
  margin-top: 14px;
}

.veh-trip-page__stops-title {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
}

.veh-trip-page__stop-editor {
  min-height: 120px;
  max-height: 56vh;
  overflow: auto;
}

.veh-trip-page__stop-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.veh-trip-page__stop-info {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.veh-trip-page__stop-card {
  margin-bottom: 10px;
}

.veh-trip-page__stop-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
}

.veh-trip-page__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
