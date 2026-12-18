<script setup name="GadVehicleMaintenance" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  acceptVehicleMaintenance,
  cancelVehicleMaintenance,
  confirmVehicleMaintenance,
  createVehicleMaintenance,
  finishVehicleMaintenance,
  getVehicleMaintenance,
  listVehicleMaintenances,
  replaceVehicleMaintenanceLines,
  startVehicleMaintenance,
  updateVehicleMaintenance
} from '@/api/gad/vehicle/maintenance'
import {
  MAINTENANCE_ITEM_TYPE_OPTIONS,
  MAINTENANCE_SOURCE_OPTIONS,
  MAINTENANCE_STATUS_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  VEHICLE_UNAVAILABLE_OPTIONS,
  maintenanceItemTypeLabel,
  maintenanceSourceLabel,
  maintenanceStatusLabel,
  maintenanceStatusTagType,
  maintenanceTypeLabel,
  vehicleUnavailableLabel,
  type MaintenanceItemType,
  type MaintenanceSource,
  type MaintenanceType,
  type VehicleMaintenanceDetailVO,
  type VehicleMaintenanceLineInput,
  type VehicleMaintenanceLineVO,
  type VehicleMaintenanceVO
} from '@/types/gad/vehicle/maintenance'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 车辆维修保养页（菜单组件 gad/vehicle/maintenance/index）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（新增）、PUT /{id}（编辑）、PUT /{id}/lines（明细全量替换）、
 *   POST /{id}/confirm（确认）、POST /{id}/start（开始维修）、POST /{id}/finish（完工）、
 *   POST /{id}/accept（验收）、POST /{id}/cancel（取消）；
 * - 状态机：REGISTERED→CONFIRMED→IN_PROGRESS→WAITING_ACCEPTANCE→COMPLETED；
 *   REGISTERED/CONFIRMED/IN_PROGRESS→CANCELLED；
 * - 仅 REGISTERED/CONFIRMED 可编辑信息与维护明细；验收人不得与制单人相同（由后端校验）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:maintenance:list',
  query: 'gad:vehicle:maintenance:query',
  add: 'gad:vehicle:maintenance:add',
  edit: 'gad:vehicle:maintenance:edit',
  line: 'gad:vehicle:maintenance:line',
  confirm: 'gad:vehicle:maintenance:confirm',
  start: 'gad:vehicle:maintenance:start',
  finish: 'gad:vehicle:maintenance:finish',
  accept: 'gad:vehicle:maintenance:accept',
  cancel: 'gad:vehicle:maintenance:cancel'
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

function numberFromText(value?: string | null): number | undefined {
  if (value === null || value === undefined || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

const EDITABLE_STATUSES: string[] = ['REGISTERED', 'CONFIRMED']
const LINE_EDITABLE_STATUSES: string[] = ['REGISTERED', 'CONFIRMED']
const CANCELLABLE_STATUSES: string[] = ['REGISTERED', 'CONFIRMED', 'IN_PROGRESS']

const loading = ref(false)
const rows = ref<VehicleMaintenanceVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  siteId: '',
  vehicleId: '',
  maintenanceType: '',
  maintenanceSource: '',
  maintenanceStatus: '',
  keyword: '',
  dateFrom: '',
  dateTo: ''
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
    { label: '车辆ID', value: query.vehicleId }
  ]) {
    if (item.value.trim() !== '' && !/^\d+$/.test(item.value.trim())) {
      ElMessage.warning(`${item.label}必须为数字`)
      return
    }
  }
  if (
    query.dateFrom !== ''
    && query.dateTo !== ''
    && query.dateFrom > query.dateTo
  ) {
    ElMessage.warning('开始时间不能晚于结束时间')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listVehicleMaintenances({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      maintenanceType: query.maintenanceType || undefined,
      maintenanceSource: query.maintenanceSource || undefined,
      maintenanceStatus: query.maintenanceStatus || undefined,
      keyword: query.keyword.trim() || undefined,
      dateFrom: query.dateFrom || undefined,
      dateTo: query.dateTo || undefined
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
  query.maintenanceType = ''
  query.maintenanceSource = ''
  query.maintenanceStatus = ''
  query.keyword = ''
  query.dateFrom = ''
  query.dateTo = ''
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

interface MaintenanceFormModel {
  siteId: string
  vehicleId: string
  maintenanceType: MaintenanceType
  maintenanceSource: MaintenanceSource
  sourceRecordId: string
  maintenanceTitle: string
  problemDescription: string
  maintenanceVendorId: string
  maintenanceVendorName: string
  plannedStartAt: string
  actualStartAt: string
  actualEndAt: string
  mileageReading: number | undefined
  operatingHours: number | undefined
  maintenanceAmount: number | undefined
  currencyCode: string
  vehicleUnavailable: 0 | 1
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<MaintenanceFormModel>({
  siteId: '',
  vehicleId: '',
  maintenanceType: 'REPAIR',
  maintenanceSource: 'MANUAL',
  sourceRecordId: '',
  maintenanceTitle: '',
  problemDescription: '',
  maintenanceVendorId: '',
  maintenanceVendorName: '',
  plannedStartAt: '',
  actualStartAt: '',
  actualEndAt: '',
  mileageReading: undefined,
  operatingHours: undefined,
  maintenanceAmount: undefined,
  currencyCode: '',
  vehicleUnavailable: 1,
  remark: ''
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
  vehicleId: [{ validator: validateNumericId('车辆ID', false), trigger: 'blur' }],
  maintenanceType: [{ required: true, message: '请选择维修类型', trigger: 'change' }],
  maintenanceTitle: [
    { required: true, message: '请输入维修保养主题', trigger: 'blur' },
    { max: 128, message: '维修保养主题不能超过 128 个字符', trigger: 'blur' }
  ],
  sourceRecordId: [{ validator: validateNumericId('来源记录ID', true), trigger: 'blur' }],
  maintenanceVendorId: [{ validator: validateNumericId('维修服务商ID', true), trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    maintenanceType: 'REPAIR' as MaintenanceType,
    maintenanceSource: 'MANUAL' as MaintenanceSource,
    sourceRecordId: '',
    maintenanceTitle: '',
    problemDescription: '',
    maintenanceVendorId: '',
    maintenanceVendorName: '',
    plannedStartAt: '',
    actualStartAt: '',
    actualEndAt: '',
    mileageReading: undefined,
    operatingHours: undefined,
    maintenanceAmount: undefined,
    currencyCode: '',
    vehicleUnavailable: 1 as 0 | 1,
    remark: ''
  })
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增车辆维修保养单的权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: VehicleMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑车辆维修保养单的权限')
    return
  }
  if (!EDITABLE_STATUSES.includes(row.maintenanceStatus ?? '')) {
    ElMessage.warning('仅已登记或已确认的维修保养单可修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  Object.assign(form, {
    siteId: row.siteId ? String(row.siteId) : '',
    vehicleId: row.vehicleId ? String(row.vehicleId) : '',
    maintenanceType: (row.maintenanceType || 'REPAIR') as MaintenanceType,
    maintenanceSource: (row.maintenanceSource || 'MANUAL') as MaintenanceSource,
    sourceRecordId: row.sourceRecordId ? String(row.sourceRecordId) : '',
    maintenanceTitle: row.maintenanceTitle ?? '',
    problemDescription: row.problemDescription ?? '',
    maintenanceVendorId: row.maintenanceVendorId ? String(row.maintenanceVendorId) : '',
    maintenanceVendorName: row.maintenanceVendorName ?? '',
    plannedStartAt: formDateTime(row.plannedStartAt),
    actualStartAt: formDateTime(row.actualStartAt),
    actualEndAt: formDateTime(row.actualEndAt),
    mileageReading: numberFromText(row.mileageReading),
    operatingHours: numberFromText(row.operatingHours),
    maintenanceAmount: numberFromText(row.maintenanceAmount),
    currencyCode: row.currencyCode ?? '',
    vehicleUnavailable: row.vehicleUnavailable === 0 ? 0 : 1,
    remark: row.remark ?? ''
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
    ElMessage.warning('缺少公司信息，无法保存车辆维修保养单')
    return
  }
  if (form.actualStartAt !== '' && form.actualEndAt !== '' && form.actualEndAt < form.actualStartAt) {
    ElMessage.warning('实际完成时间不能早于实际开始时间')
    return
  }
  if (form.problemDescription.trim().length > 2000) {
    ElMessage.warning('故障/维护说明不能超过 2000 个字符')
    return
  }
  if (form.maintenanceVendorName.trim().length > 128) {
    ElMessage.warning('维修服务商名称不能超过 128 个字符')
    return
  }
  if (form.currencyCode.trim().length > 8) {
    ElMessage.warning('币种不能超过 8 个字符')
    return
  }
  if (form.remark.trim().length > 2000) {
    ElMessage.warning('备注不能超过 2000 个字符')
    return
  }
  if (form.mileageReading !== undefined && form.mileageReading < 0) {
    ElMessage.warning('维修时里程不能为负数')
    return
  }
  if (form.operatingHours !== undefined && form.operatingHours < 0) {
    ElMessage.warning('维修时运行小时不能为负数')
    return
  }
  if (form.maintenanceAmount !== undefined && form.maintenanceAmount < 0) {
    ElMessage.warning('维修保养金额不能为负数')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      maintenanceType: form.maintenanceType,
      maintenanceSource: form.maintenanceSource,
      sourceRecordId: form.sourceRecordId.trim() || null,
      maintenanceTitle: form.maintenanceTitle.trim(),
      problemDescription: form.problemDescription.trim() || null,
      maintenanceVendorId: form.maintenanceVendorId.trim() || null,
      maintenanceVendorName: form.maintenanceVendorName.trim() || null,
      plannedStartAt: form.plannedStartAt || null,
      actualStartAt: form.actualStartAt || null,
      actualEndAt: form.actualEndAt || null,
      mileageReading: form.mileageReading ?? null,
      operatingHours: form.operatingHours ?? null,
      maintenanceAmount: form.maintenanceAmount ?? null,
      currencyCode: form.currencyCode.trim() || null,
      vehicleUnavailable: form.vehicleUnavailable,
      remark: form.remark.trim() || null
    }
    if (formMode.value === 'edit') {
      await updateVehicleMaintenance(currentId.value, payload)
      ElMessage.success('车辆维修保养单已更新')
    } else {
      await createVehicleMaintenance(payload)
      ElMessage.success('车辆维修保养单已创建')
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
const detail = ref<VehicleMaintenanceDetailVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getVehicleMaintenance(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆维修保养单详情的权限')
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

// ---------------------------------------------------------------- 明细维护

interface LineFormRow {
  _key: string
  lineNo: number | undefined
  itemType: MaintenanceItemType
  itemName: string
  itemDescription: string
  quantity: number | undefined
  unitCode: string
  unitPrice: number | undefined
  lineAmount: number | undefined
  resultDescription: string
}

const linesVisible = ref(false)
const linesLoading = ref(false)
const linesSubmitting = ref(false)
const linesRow = ref<VehicleMaintenanceVO | null>(null)
const lineRows = ref<LineFormRow[]>([])
let linesLoadSeq = 0
let lineRowKeySeq = 0

function nextLineRowKey(): string {
  lineRowKeySeq += 1
  return `line-${lineRowKeySeq}`
}

function emptyLineRow(lineNo: number): LineFormRow {
  return {
    _key: nextLineRowKey(),
    lineNo,
    itemType: 'PART',
    itemName: '',
    itemDescription: '',
    quantity: undefined,
    unitCode: '',
    unitPrice: undefined,
    lineAmount: undefined,
    resultDescription: ''
  }
}

function lineRowFromVO(line: VehicleMaintenanceLineVO): LineFormRow {
  return {
    _key: nextLineRowKey(),
    lineNo: line.lineNo ?? undefined,
    itemType: (line.itemType || 'PART') as MaintenanceItemType,
    itemName: line.itemName ?? '',
    itemDescription: line.itemDescription ?? '',
    quantity: numberFromText(line.quantity),
    unitCode: line.unitCode ?? '',
    unitPrice: numberFromText(line.unitPrice),
    lineAmount: numberFromText(line.lineAmount),
    resultDescription: line.resultDescription ?? ''
  }
}

async function openLines(row: VehicleMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.line)) {
    ElMessage.warning('当前用户没有维护维修明细的权限')
    return
  }
  if (!LINE_EDITABLE_STATUSES.includes(row.maintenanceStatus ?? '')) {
    ElMessage.warning('仅已登记或已确认的维修保养单可维护明细')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法维护维修明细')
    return
  }
  const seq = linesLoadSeq + 1
  linesLoadSeq = seq
  linesRow.value = row
  lineRows.value = []
  linesVisible.value = true
  linesLoading.value = true
  try {
    const result = await getVehicleMaintenance(row.id, companyKey.value)
    if (seq !== linesLoadSeq) return
    lineRows.value = (result.lines ?? []).map((line: VehicleMaintenanceLineVO) => lineRowFromVO(line))
  } catch (error) {
    if (seq !== linesLoadSeq) return
    ElMessage.error(errorMessage(error))
    linesVisible.value = false
  } finally {
    if (seq === linesLoadSeq) linesLoading.value = false
  }
}

function addLineRow(): void {
  const maxNo = lineRows.value.reduce(
    (max: number, item: LineFormRow) => Math.max(max, item.lineNo ?? 0),
    0
  )
  lineRows.value.push(emptyLineRow(maxNo + 1))
}

function removeLineRow(index: number): void {
  lineRows.value.splice(index, 1)
}

async function submitLines(): Promise<void> {
  if (linesSubmitting.value) return
  const row = linesRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法维护维修明细')
    return
  }
  const seen = new Set<number>()
  const payload: VehicleMaintenanceLineInput[] = []
  for (let index = 0; index < lineRows.value.length; index += 1) {
    const item = lineRows.value[index]
    if (!item) continue
    const lineNo = item.lineNo
    if (lineNo === undefined || lineNo === null || !Number.isInteger(lineNo) || lineNo <= 0) {
      ElMessage.warning(`第 ${index + 1} 行明细的行号必须为大于 0 的整数`)
      return
    }
    if (seen.has(lineNo)) {
      ElMessage.warning(`明细行号 ${lineNo} 重复`)
      return
    }
    seen.add(lineNo)
    if (!item.itemType) {
      ElMessage.warning(`第 ${index + 1} 行明细请选择项目类型`)
      return
    }
    if (item.itemName.trim() === '') {
      ElMessage.warning(`第 ${index + 1} 行明细请输入项目名称`)
      return
    }
    if (item.itemName.trim().length > 128) {
      ElMessage.warning(`第 ${index + 1} 行明细项目名称不能超过 128 个字符`)
      return
    }
    if (item.itemDescription.trim().length > 1000) {
      ElMessage.warning(`第 ${index + 1} 行明细项目说明不能超过 1000 个字符`)
      return
    }
    if (item.quantity === undefined || item.quantity === null || item.quantity <= 0) {
      ElMessage.warning(`第 ${index + 1} 行明细数量必须大于 0`)
      return
    }
    if (item.unitCode.trim().length > 16) {
      ElMessage.warning(`第 ${index + 1} 行明细单位不能超过 16 个字符`)
      return
    }
    if (item.unitPrice !== undefined && item.unitPrice !== null && item.unitPrice < 0) {
      ElMessage.warning(`第 ${index + 1} 行明细单价不能为负数`)
      return
    }
    if (item.lineAmount !== undefined && item.lineAmount !== null && item.lineAmount < 0) {
      ElMessage.warning(`第 ${index + 1} 行明细金额不能为负数`)
      return
    }
    if (item.resultDescription.trim().length > 1000) {
      ElMessage.warning(`第 ${index + 1} 行明细处理结果不能超过 1000 个字符`)
      return
    }
    payload.push({
      lineNo,
      itemType: item.itemType,
      itemName: item.itemName.trim(),
      itemDescription: item.itemDescription.trim() || null,
      quantity: item.quantity,
      unitCode: item.unitCode.trim() || null,
      unitPrice: item.unitPrice ?? null,
      lineAmount: item.unitPrice === undefined || item.unitPrice === null
        ? (item.lineAmount ?? null)
        : null,
      resultDescription: item.resultDescription.trim() || null
    })
  }
  linesSubmitting.value = true
  try {
    await replaceVehicleMaintenanceLines(row.id, companyKey.value, payload)
    ElMessage.success('维修明细已保存')
    linesVisible.value = false
    void getList()
    if (detailVisible.value && detail.value?.id === row.id) {
      void loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    linesSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态动作

const actionBusyId = ref('')

async function runConfirm(row: VehicleMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认维修保养单的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法执行操作')
    return
  }
  try {
    await ElMessageBox.confirm('确认该维修保养单？确认后状态变为已确认。', '确认维修保养单', {
      type: 'info',
      confirmButtonText: '确认',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  if (actionBusyId.value !== '') return
  actionBusyId.value = row.id
  try {
    await confirmVehicleMaintenance(row.id, companyKey.value)
    ElMessage.success('维修保养单已确认')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusyId.value = ''
  }
}

async function runAccept(row: VehicleMaintenanceVO): Promise<void> {
  if (!hasPermission(PERM.accept)) {
    ElMessage.warning('当前用户没有验收维修保养单的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法执行操作')
    return
  }
  try {
    await ElMessageBox.confirm(
      '确认验收该维修保养单？验收人不能与制单人相同，验收后状态变为已完成且不可撤销。',
      '验收维修保养单',
      {
        type: 'warning',
        confirmButtonText: '确认验收',
        cancelButtonText: '取消'
      }
    )
  } catch {
    return
  }
  if (actionBusyId.value !== '') return
  actionBusyId.value = row.id
  try {
    await acceptVehicleMaintenance(row.id, companyKey.value)
    ElMessage.success('维修保养单已验收完成')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusyId.value = ''
  }
}

type MaintenanceActionType = 'start' | 'finish' | 'cancel'

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<MaintenanceActionType>('start')
const actionRow = ref<VehicleMaintenanceVO | null>(null)

const actionForm = reactive({
  actualStartAt: '',
  actualEndAt: '',
  reason: '',
  comment: '',
  remark: ''
})

const actionTitle = computed<string>(() => {
  if (actionType.value === 'start') return '开始维修'
  if (actionType.value === 'finish') return '维修完工'
  return '取消维修保养单'
})

const actionTip = computed<string>(() => {
  if (actionType.value === 'start') {
    return '开始维修后状态变为维修中；实际开始时间默认当前时间，且不能晚于已登记的实际完成时间。'
  }
  if (actionType.value === 'finish') {
    return '完工后状态变为待验收；实际完成时间默认当前时间，且不能早于实际开始时间。'
  }
  return '仅已登记、已确认或维修中的维修保养单可取消；取消后状态变为已取消且不可恢复。'
})

function resetActionForm(): void {
  Object.assign(actionForm, {
    actualStartAt: '',
    actualEndAt: '',
    reason: '',
    comment: '',
    remark: ''
  })
}

function openAction(row: VehicleMaintenanceVO, type: MaintenanceActionType): void {
  if (type === 'start') {
    if (!hasPermission(PERM.start)) {
      ElMessage.warning('当前用户没有开始维修的权限')
      return
    }
    if (row.maintenanceStatus !== 'CONFIRMED') {
      ElMessage.warning('仅已确认的维修保养单可开始维修')
      return
    }
  } else if (type === 'finish') {
    if (!hasPermission(PERM.finish)) {
      ElMessage.warning('当前用户没有维修完工的权限')
      return
    }
    if (row.maintenanceStatus !== 'IN_PROGRESS') {
      ElMessage.warning('仅维修中的维修保养单可完工')
      return
    }
  } else {
    if (!hasPermission(PERM.cancel)) {
      ElMessage.warning('当前用户没有取消维修保养单的权限')
      return
    }
    if (!CANCELLABLE_STATUSES.includes(row.maintenanceStatus ?? '')) {
      ElMessage.warning('当前状态不可取消')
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
  if (actionType.value === 'start') {
    if (actionForm.reason.trim().length > 500) {
      ElMessage.warning('说明不能超过 500 个字符')
      return
    }
    const endAt = formDateTime(row.actualEndAt)
    if (actionForm.actualStartAt !== '' && endAt !== '' && actionForm.actualStartAt > endAt) {
      ElMessage.warning('实际开始时间不能晚于实际完成时间')
      return
    }
    actionSubmitting.value = true
    try {
      await startVehicleMaintenance(row.id, {
        companyId: companyKey.value,
        actualStartAt: actionForm.actualStartAt || null,
        reason: actionForm.reason.trim() || null
      })
      ElMessage.success('已开始维修')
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
  if (actionType.value === 'finish') {
    if (actionForm.reason.trim().length > 500) {
      ElMessage.warning('说明不能超过 500 个字符')
      return
    }
    const startAt = formDateTime(row.actualStartAt)
    if (actionForm.actualEndAt !== '' && startAt !== '' && actionForm.actualEndAt < startAt) {
      ElMessage.warning('实际完成时间不能早于实际开始时间')
      return
    }
    actionSubmitting.value = true
    try {
      await finishVehicleMaintenance(row.id, {
        companyId: companyKey.value,
        actualEndAt: actionForm.actualEndAt || null,
        reason: actionForm.reason.trim() || null
      })
      ElMessage.success('维修保养单已完工')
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
  if (actionForm.reason.trim().length > 500) {
    ElMessage.warning('取消原因不能超过 500 个字符')
    return
  }
  if (actionForm.comment.trim().length > 500) {
    ElMessage.warning('备注说明不能超过 500 个字符')
    return
  }
  if (actionForm.remark.trim().length > 500) {
    ElMessage.warning('补充说明不能超过 500 个字符')
    return
  }
  actionSubmitting.value = true
  try {
    await cancelVehicleMaintenance(row.id, {
      companyId: companyKey.value,
      reason: actionForm.reason.trim() || null,
      comment: actionForm.comment.trim() || null,
      remark: actionForm.remark.trim() || null
    })
    ElMessage.success('维修保养单已取消')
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

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  linesVisible.value = false
  actionVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detailId.value = ''
  detail.value = null
  linesLoadSeq += 1
  linesLoading.value = false
  linesRow.value = null
  lineRows.value = []
  actionRow.value = null
  actionBusyId.value = ''
  query.pageNum = 1
  query.siteId = ''
  query.vehicleId = ''
  query.maintenanceType = ''
  query.maintenanceSource = ''
  query.maintenanceStatus = ''
  query.keyword = ''
  query.dateFrom = ''
  query.dateTo = ''
  rows.value = []
  total.value = 0
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="veh-maint-page app-container">

    <el-card shadow="never" class="veh-maint-page__filter">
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
        <el-form-item label="维修类型">
          <el-select v-model="query.maintenanceType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in MAINTENANCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="维修来源">
          <el-select v-model="query.maintenanceSource" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in MAINTENANCE_SOURCE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="维修状态">
          <el-select v-model="query.maintenanceStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in MAINTENANCE_STATUS_OPTIONS"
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
            maxlength="128"
            placeholder="维修单号/主题"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="创建开始">
          <el-date-picker
            v-model="query.dateFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填"
            style="width: 190px"
          />
        </el-form-item>
        <el-form-item label="创建结束">
          <el-date-picker
            v-model="query.dateTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填"
            style="width: 190px"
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
        <div class="veh-maint-page__toolbar">
          <span class="veh-maint-page__title">车辆维修保养</span>
          <div class="veh-maint-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增维修保养单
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
        empty-text="暂无车辆维修保养单"
      >
        <el-table-column label="维修单号" prop="maintenanceNo" width="165" show-overflow-tooltip />
        <el-table-column label="维修主题" prop="maintenanceTitle" min-width="170" show-overflow-tooltip />
        <el-table-column label="车辆ID" prop="vehicleId" width="95" show-overflow-tooltip />
        <el-table-column label="站点" prop="siteId" width="95" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.siteId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="维修类型" width="90" align="center">
          <template #default="{ row }">
            {{ maintenanceTypeLabel(row.maintenanceType) }}
          </template>
        </el-table-column>
        <el-table-column label="维修来源" width="100" align="center">
          <template #default="{ row }">
            {{ maintenanceSourceLabel(row.maintenanceSource) }}
          </template>
        </el-table-column>
        <el-table-column label="维修状态" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="maintenanceStatusTagType(row.maintenanceStatus)" size="small">
              {{ maintenanceStatusLabel(row.maintenanceStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="计划开始" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.plannedStartAt) }}
          </template>
        </el-table-column>
        <el-table-column label="实际开始" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actualStartAt) }}
          </template>
        </el-table-column>
        <el-table-column label="实际完成" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actualEndAt) }}
          </template>
        </el-table-column>
        <el-table-column label="维修金额" width="110" align="right">
          <template #default="{ row }">
            {{ row.maintenanceAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="停用车辆" width="95" align="center">
          <template #default="{ row }">
            {{ vehicleUnavailableLabel(row.vehicleUnavailable) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="360" fixed="right">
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
              v-if="hasPermission(PERM.edit) && EDITABLE_STATUSES.includes(row.maintenanceStatus ?? '')"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.line)
                  && LINE_EDITABLE_STATUSES.includes(row.maintenanceStatus ?? '')
              "
              link
              type="primary"
              size="small"
              @click="openLines(row)"
            >
              明细
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.maintenanceStatus === 'REGISTERED'"
              link
              type="warning"
              size="small"
              :loading="actionBusyId === row.id"
              @click="runConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.start) && row.maintenanceStatus === 'CONFIRMED'"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'start')"
            >
              开始维修
            </el-button>
            <el-button
              v-if="hasPermission(PERM.finish) && row.maintenanceStatus === 'IN_PROGRESS'"
              link
              type="success"
              size="small"
              @click="openAction(row, 'finish')"
            >
              完工
            </el-button>
            <el-button
              v-if="hasPermission(PERM.accept) && row.maintenanceStatus === 'WAITING_ACCEPTANCE'"
              link
              type="success"
              size="small"
              :loading="actionBusyId === row.id"
              @click="runAccept(row)"
            >
              验收
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.cancel)
                  && CANCELLABLE_STATUSES.includes(row.maintenanceStatus ?? '')
              "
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

      <div class="veh-maint-page__pagination">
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
      :title="formMode === 'edit' ? '编辑维修保养单' : '新增维修保养单'"
      width="860px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-maint-page__form-alert"
        title="新建维修保养单初始状态为已登记；车辆须为可用车辆（非已报废）；实际完成时间不得早于实际开始时间；维修金额不得为负数。"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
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
            <el-form-item label="维修类型" prop="maintenanceType">
              <el-select v-model="form.maintenanceType" style="width: 100%">
                <el-option
                  v-for="item in MAINTENANCE_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="维修来源">
              <el-select v-model="form.maintenanceSource" style="width: 100%">
                <el-option
                  v-for="item in MAINTENANCE_SOURCE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源记录ID" prop="sourceRecordId">
              <el-input v-model="form.sourceRecordId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="停用车辆">
              <el-select v-model="form.vehicleUnavailable" style="width: 100%">
                <el-option
                  v-for="item in VEHICLE_UNAVAILABLE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value === '1' ? 1 : 0"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="维修保养主题" prop="maintenanceTitle">
              <el-input
                v-model="form.maintenanceTitle"
                maxlength="128"
                show-word-limit
                placeholder="必填，最多 128 个字符"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="故障/维护说明">
              <el-input
                v-model="form.problemDescription"
                type="textarea"
                :rows="2"
                maxlength="2000"
                show-word-limit
                placeholder="选填，最多 2000 个字符"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="维修服务商ID" prop="maintenanceVendorId">
              <el-input v-model="form.maintenanceVendorId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="维修服务商名称">
              <el-input
                v-model="form.maintenanceVendorName"
                maxlength="128"
                placeholder="选填，最多 128 个字符"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划开始时间">
              <el-date-picker
                v-model="form.plannedStartAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="实际开始时间">
              <el-date-picker
                v-model="form.actualStartAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="实际完成时间">
              <el-date-picker
                v-model="form.actualEndAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="维修时里程">
              <el-input-number
                v-model="form.mileageReading"
                :min="0"
                :precision="2"
                :step="1"
                controls-position="right"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="维修时运行小时">
              <el-input-number
                v-model="form.operatingHours"
                :min="0"
                :precision="2"
                :step="0.5"
                controls-position="right"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="维修保养金额">
              <el-input-number
                v-model="form.maintenanceAmount"
                :min="0"
                :precision="2"
                :step="10"
                controls-position="right"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种">
              <el-input v-model="form.currencyCode" maxlength="8" placeholder="选填，如 CNY" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input
                v-model="form.remark"
                type="textarea"
                :rows="2"
                maxlength="2000"
                show-word-limit
                placeholder="选填，最多 2000 个字符"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="veh-maint-page__dialog-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '保存' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="维修保养单详情"
      size="900px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-maint-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="维修单ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="维修单号">{{ detail.maintenanceNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="维修状态">
              <el-tag :type="maintenanceStatusTagType(detail.maintenanceStatus)" size="small">
                {{ maintenanceStatusLabel(detail.maintenanceStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="维修类型">
              {{ maintenanceTypeLabel(detail.maintenanceType) }}
            </el-descriptions-item>
            <el-descriptions-item label="维修来源">
              {{ maintenanceSourceLabel(detail.maintenanceSource) }}
            </el-descriptions-item>
            <el-descriptions-item label="维修主题" :span="2">
              {{ detail.maintenanceTitle || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="来源记录ID">
              {{ detail.sourceRecordId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="停用车辆">
              {{ vehicleUnavailableLabel(detail.vehicleUnavailable) }}
            </el-descriptions-item>
            <el-descriptions-item label="维修服务商ID">
              {{ detail.maintenanceVendorId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="维修服务商名称">
              {{ detail.maintenanceVendorName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="故障/维护说明" :span="2">
              {{ detail.problemDescription || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="计划开始时间">
              {{ formatDateTime(detail.plannedStartAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="实际开始时间">
              {{ formatDateTime(detail.actualStartAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="实际完成时间">
              {{ formatDateTime(detail.actualEndAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="维修时里程">
              {{ detail.mileageReading ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="维修时运行小时">
              {{ detail.operatingHours ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="维修保养金额">
              {{ detail.maintenanceAmount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="验收人"><GadRefLabel kind="person" :value="detail.acceptedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="验收时间">
              {{ formatDateTime(detail.acceptedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="制单人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ detail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="veh-maint-page__lines">
            <div class="veh-maint-page__lines-title">维修明细（{{ detail.lines?.length ?? 0 }}）</div>
            <el-table :data="detail.lines ?? []" border size="small" empty-text="暂无维修明细">
              <el-table-column label="行号" prop="lineNo" width="70" align="center" />
              <el-table-column label="项目类型" width="90" align="center">
                <template #default="{ row }">
                  {{ maintenanceItemTypeLabel(row.itemType) }}
                </template>
              </el-table-column>
              <el-table-column label="项目名称" prop="itemName" min-width="140" show-overflow-tooltip />
              <el-table-column label="项目说明" prop="itemDescription" min-width="130" show-overflow-tooltip />
              <el-table-column label="数量" prop="quantity" width="90" align="right" />
              <el-table-column label="单位" prop="unitCode" width="80" />
              <el-table-column label="单价" prop="unitPrice" width="100" align="right" />
              <el-table-column label="金额" prop="lineAmount" width="100" align="right" />
              <el-table-column label="处理结果" prop="resultDescription" min-width="130" show-overflow-tooltip />
            </el-table>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无维修保养单详情" />
      </div>
      <template #footer>
        <div class="veh-maint-page__dialog-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="linesVisible"
      title="维护维修明细（全量替换）"
      width="1120px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-maint-page__form-alert"
        title="保存时以当前列表整体替换维修明细，清空列表即删除全部明细（保留原维修金额）；行号必须为大于 0 且不重复的整数；数量必须大于 0；单价非空时按数量×单价计算明细金额，否则取明细金额；非空明细金额之和回写主单维修金额。"
      />
      <div v-loading="linesLoading" class="veh-maint-page__line-editor">
        <div class="veh-maint-page__line-toolbar">
          <span class="veh-maint-page__line-info">
            维修单：{{ linesRow?.maintenanceNo || '—' }}（{{ maintenanceStatusLabel(linesRow?.maintenanceStatus) }}）
          </span>
          <el-button type="primary" plain size="small" :disabled="linesLoading" @click="addLineRow">
            添加明细行
          </el-button>
        </div>
        <el-empty
          v-if="lineRows.length === 0 && !linesLoading"
          :image-size="64"
          description="暂无维修明细，保存后将清空该维修单全部明细"
        />
        <el-card
          v-for="(row, index) in lineRows"
          :key="row._key"
          shadow="never"
          class="veh-maint-page__line-card"
        >
          <template #header>
            <div class="veh-maint-page__line-card-head">
              <span>明细行 {{ Number(index) + 1 }}</span>
              <el-button link type="danger" size="small" @click="removeLineRow(index)">
                删除
              </el-button>
            </div>
          </template>
          <el-form label-width="90px" size="small">
            <el-row :gutter="12">
              <el-col :span="8">
                <el-form-item label="行号" required>
                  <el-input-number
                    v-model="row.lineNo"
                    :min="1"
                    :precision="0"
                    :step="1"
                    controls-position="right"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="项目类型" required>
                  <el-select v-model="row.itemType" style="width: 100%">
                    <el-option
                      v-for="item in MAINTENANCE_ITEM_TYPE_OPTIONS"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="项目名称" required>
                  <el-input v-model="row.itemName" maxlength="128" placeholder="必填" />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="数量" required>
                  <el-input-number
                    v-model="row.quantity"
                    :min="0.0001"
                    :precision="4"
                    :step="1"
                    controls-position="right"
                    placeholder="大于 0"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="单位">
                  <el-input v-model="row.unitCode" maxlength="16" placeholder="选填" />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="单价">
                  <el-input-number
                    v-model="row.unitPrice"
                    :min="0"
                    :precision="2"
                    :step="1"
                    controls-position="right"
                    placeholder="选填，填后自动计算金额"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="明细金额">
                  <el-input-number
                    v-model="row.lineAmount"
                    :min="0"
                    :precision="2"
                    :step="1"
                    :disabled="row.unitPrice !== undefined && row.unitPrice !== null"
                    controls-position="right"
                    placeholder="选填，未填单价时使用"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="16">
                <el-form-item label="项目说明">
                  <el-input v-model="row.itemDescription" maxlength="1000" placeholder="选填" />
                </el-form-item>
              </el-col>
              <el-col :span="24">
                <el-form-item label="处理结果">
                  <el-input
                    v-model="row.resultDescription"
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
        <div class="veh-maint-page__dialog-footer">
          <el-button @click="linesVisible = false">取 消</el-button>
          <el-button type="primary" :loading="linesSubmitting" @click="submitLines">
            保存明细
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="actionVisible"
      :title="actionTitle"
      width="620px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-maint-page__form-alert"
        :title="actionTip"
      />
      <el-form label-width="130px">
        <template v-if="actionType === 'start'">
          <el-form-item label="实际开始时间">
            <el-date-picker
              v-model="actionForm.actualStartAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，默认当前时间"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="说明">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，最多 500 个字符"
            />
          </el-form-item>
        </template>
        <template v-else-if="actionType === 'finish'">
          <el-form-item label="实际完成时间">
            <el-date-picker
              v-model="actionForm.actualEndAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，默认当前时间"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="说明">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，最多 500 个字符"
            />
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item label="取消原因">
            <el-input
              v-model="actionForm.reason"
              maxlength="500"
              placeholder="选填，最多 500 个字符"
            />
          </el-form-item>
          <el-form-item label="备注说明">
            <el-input
              v-model="actionForm.comment"
              maxlength="500"
              placeholder="选填，最多 500 个字符"
            />
          </el-form-item>
          <el-form-item label="补充说明">
            <el-input
              v-model="actionForm.remark"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，最多 500 个字符"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <div class="veh-maint-page__dialog-footer">
          <el-button @click="actionVisible = false">取 消</el-button>
          <el-button
            :type="actionType === 'cancel' ? 'danger' : 'primary'"
            :loading="actionSubmitting"
            @click="submitAction"
          >
            确认提交
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.veh-maint-page__alert {
  margin-bottom: 12px;
}

.veh-maint-page__filter {
  margin-bottom: 12px;
}

.veh-maint-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-maint-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-maint-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-maint-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.veh-maint-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-maint-page__form-alert {
  margin-bottom: 12px;
}

.veh-maint-page__detail {
  min-height: 180px;
}

.veh-maint-page__lines {
  margin-top: 14px;
}

.veh-maint-page__lines-title {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
}

.veh-maint-page__line-editor {
  min-height: 120px;
  max-height: 56vh;
  overflow: auto;
}

.veh-maint-page__line-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.veh-maint-page__line-info {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.veh-maint-page__line-card {
  margin-bottom: 10px;
}

.veh-maint-page__line-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
}

.veh-maint-page__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
