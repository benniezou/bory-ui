<script setup name="PurchaseRequisition" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  approveRequisition,
  cancelRequisition,
  changeRequisition,
  closeRequisition,
  createRequisition,
  getRequisition,
  getRequisitionActions,
  isRequisitionConflictError,
  listRequisitions,
  rejectRequisition,
  submitRequisition,
  updateRequisition,
  withdrawRequisition
} from '@/api/gad/purchase/requisition'
import { listItemOptions, quickAddItem } from '@/api/gad/purchase/item'
import { listLinkageOptions } from '@/api/gad/purchase/supplier'
import type {
  Id,
  RequisitionActionCode,
  RequisitionChangeType,
  RequisitionDemandType,
  RequisitionLine,
  RequisitionLinePayload,
  RequisitionPriority,
  RequisitionStatus,
  RequisitionReviewStatus,
  SupplyRequisition
} from '@/types/gad/purchase/requisition'
import {
  REQUISITION_ACTION_LABELS,
  REQUISITION_DEMAND_TYPE_OPTIONS,
  REQUISITION_PRIORITY_OPTIONS,
  REQUISITION_REVIEW_STATUS_LABELS,
  REQUISITION_STATUS_LABELS
} from '@/types/gad/purchase/requisition'
import type { SupplyItem } from '@/types/gad/purchase/item'
import type { ItemSupplierLinkage } from '@/types/gad/purchase/supplier'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import { listGadDictItems } from '@/api/gad/purchase/dict'
import type { GadDictOption } from '@/api/gad/purchase/dict'

/**
 * GAD-02.1.3 行政请购列表页（后端 `SupplyRequisitionController`）。
 *
 * 边界：
 * - 按钮显隐只认 `GET /{id}/actions` 下发的 availableActions（双状态矩阵由服务端裁决：
 *   APPROVED ≠ 业务生效，页面不复制 §10 状态机）；
 * - 草稿保存/提交/撤回/审核/变更/取消/关闭各走独立端点，version 一律回传最新值；
 * - 提交闸门（行内物品非 ACTIVE 整单拒绝并列出行号+物品名）报错原文展示；
 * - 快捷新增物品只挂当前草稿（sourceBillId 必填 → 仅编辑已保存单据时可用），
 *   新增后物品处于待确认态，会阻塞提交，页面同步提示；
 * - 变更模式：已被下游引用（分配/下单/采购/收货/入库/交付/取消数量>0）的行，
 *   数量/单价锁定且不可删除（REQ-X06 服务端强制，前端只做提示与置灰）。
 */
const props = defineProps<{ companyId?: string | number }>()

const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:requisition:list',
  query: 'gad:supply:requisition:query',
  add: 'gad:supply:requisition:add',
  edit: 'gad:supply:requisition:edit',
  submit: 'gad:supply:requisition:submit',
  withdraw: 'gad:supply:requisition:withdraw',
  review: 'gad:supply:requisition:review',
  change: 'gad:supply:requisition:change',
  cancel: 'gad:supply:requisition:cancel',
  close: 'gad:supply:requisition:close'
} as const

const ACTION_PERMISSIONS: Record<RequisitionActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.edit,
  SUBMIT: PERM.submit,
  WITHDRAW: PERM.withdraw,
  REVIEW: PERM.review,
  REJECT: PERM.review,
  CHANGE: PERM.change,
  CANCEL: PERM.cancel,
  CLOSE: PERM.close
}

// ---------------------------------------------------------------- 基础工具

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function offers(row: SupplyRequisition, code: RequisitionActionCode): boolean {
  return (row.availableActions ?? []).includes(code)
}

function hasAction(row: SupplyRequisition, code: RequisitionActionCode): boolean {
  return offers(row, code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function statusTagType(
  status?: RequisitionStatus
): 'info' | 'warning' | 'success' | 'danger' | 'primary' {
  if (status === 'APPROVED') return 'success'
  if (status === 'SUBMITTED' || status === 'RETURNED') return 'warning'
  if (status === 'ORDERING' || status === 'PARTIAL_RECEIVED') return 'primary'
  if (status === 'REJECTED' || status === 'CANCELLED') return 'danger'
  return 'info'
}

function reviewTagType(
  reviewStatus?: RequisitionReviewStatus
): 'info' | 'warning' | 'success' | 'danger' | 'primary' {
  if (reviewStatus === 'APPROVED') return 'success'
  if (reviewStatus === 'SUBMITTED') return 'warning'
  if (reviewStatus === 'REJECTED') return 'danger'
  if (reviewStatus === 'RETURNED') return 'primary'
  return 'info'
}

function priorityTagType(priority?: string): 'info' | 'warning' | 'danger' {
  if (priority === 'URGENT') return 'danger'
  if (priority === 'HIGH') return 'warning'
  return 'info'
}

/** 金额字符串（服务端 BigDecimal 直出），展示兜底 */
function money(value?: string): string {
  if (value === undefined || value === null || value === '') return '—'
  const num = Number(value)
  return Number.isFinite(num) ? num.toFixed(2) : value
}

function trimmed(value: string | number | undefined): string | undefined {
  const text = String(value ?? '').trim()
  return text === '' ? undefined : text
}

// 计量单位字典（行政域权威读取口 /gad/supply/dict，不走 sys_dict）
const unitDict = ref<GadDictOption[]>([])
watch(
  companyKey,
  (company: string) => {
    if (company === '') return
    void listGadDictItems('gad_supply_unit', company)
      .then((items) => {
        unitDict.value = items
      })
      .catch(() => {
        unitDict.value = []
      })
  },
  { immediate: true }
)

function unitLabel(code?: string): string {
  if (!code) return '—'
  const hit = unitDict.value.find((item: GadDictOption) => item.value === code)
  return hit ? hit.label : code
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const busy = ref(false)
const rows = ref<SupplyRequisition[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: '' as RequisitionStatus | '',
  reviewStatus: '' as RequisitionReviewStatus | '',
  demandType: '',
  priority: '',
  dateRange: [] as string[]
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询请购单')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有请购单查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listRequisitions({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      keyword: trimmed(query.keyword),
      status: (query.status || undefined) as RequisitionStatus | undefined,
      reviewStatus: (query.reviewStatus || undefined) as RequisitionReviewStatus | undefined,
      demandType: (trimmed(query.demandType) as RequisitionDemandType | undefined),
      priority: (trimmed(query.priority) as RequisitionPriority | undefined),
      startDate: query.dateRange[0],
      endDate: query.dateRange[1]
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    void attachRowActions(seq)
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

/** 逐行取服务端动作；行内失败只影响该行按钮。必须经 rows.value 代理回写才会触发渲染。 */
async function attachRowActions(seq: number): Promise<void> {
  const targets = [...rows.value]
  await Promise.all(
    targets.map(async (row, index) => {
      let actions: RequisitionActionCode[] = []
      try {
        actions = await getRequisitionActions(row.id, companyKey.value)
      } catch {
        actions = []
      }
      if (seq !== listRequestSeq) return
      const cell = rows.value[index]
      if (cell && cell.id === row.id) cell.availableActions = actions
    })
  )
}

function handleQuery(): void {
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

function resetQuery(): void {
  query.keyword = ''
  query.status = ''
  query.reviewStatus = ''
  query.demandType = ''
  query.priority = ''
  query.dateRange = []
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 明细编辑器共享

interface LineDraft {
  key: number
  id?: Id
  itemId?: Id
  itemCode?: string
  itemName?: string
  itemStatus?: string
  unitCode?: string
  requestedQty: string
  estimatedPrice: string
  preferredSupplierId?: Id
  remark?: string
  /** 只读回显（服务端数量链） */
  assignedQty?: string
  orderedQty?: string
  purchasedQty?: string
  receivedQty?: string
  stockedQty?: string
  deliveredQty?: string
  cancelledQty?: string
  lineStatus?: string
  /** 供应商下拉缓存 */
  supplierOptions: ItemSupplierLinkage[]
  supplierLoading: boolean
}

let lineKeySeed = 0

function emptyLine(): LineDraft {
  lineKeySeed += 1
  return {
    key: lineKeySeed,
    requestedQty: '',
    estimatedPrice: '',
    supplierOptions: [],
    supplierLoading: false
  }
}

function isTouchedLine(line: LineDraft): boolean {
  const chain = [
    line.assignedQty,
    line.orderedQty,
    line.purchasedQty,
    line.receivedQty,
    line.stockedQty,
    line.deliveredQty,
    line.cancelledQty
  ]
  return chain.some((value) => {
    const num = Number(value ?? 0)
    return Number.isFinite(num) && num > 0
  })
}

function lineAmount(line: LineDraft): string {
  const qty = Number(line.requestedQty ?? 0)
  const price = Number(line.estimatedPrice ?? 0)
  if (!Number.isFinite(qty) || !Number.isFinite(price)) return '—'
  return (qty * price).toFixed(2)
}

const formTotalAmount = computed(() => {
  return formLines.value
    .reduce((sum: number, line: LineDraft) => sum + Number(lineAmount(line) === '—' ? 0 : lineAmount(line)), 0)
    .toFixed(2)
})

// ---------------------------------------------------------------- 物品远程搜索 / 快捷新增

const itemOptions = ref<SupplyItem[]>([])
const itemSearching = ref(false)
/** 编辑中的行缓存：itemId -> SupplyItem（含跨关键字回显） */
const itemCache = new Map<string, SupplyItem>()

async function searchItems(keyword: string): Promise<void> {
  if (companyKey.value === '') return
  itemSearching.value = true
  try {
    // includePending=true：草稿允许挂待确认物品（提交时才被闸门拦截），并给出提示
    const found = await listItemOptions({
      companyId: companyKey.value,
      keyword: trimmed(keyword),
      includePending: true,
      limit: 30
    })
    itemOptions.value = found
    found.forEach((item) => itemCache.set(item.id, item))
  } catch (error) {
    itemOptions.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    itemSearching.value = false
  }
}

function applyItemToLine(line: LineDraft, item?: SupplyItem): void {
  if (!item) {
    line.itemId = undefined
    line.itemCode = undefined
    line.itemName = undefined
    line.itemStatus = undefined
    line.unitCode = undefined
    line.estimatedPrice = ''
    line.preferredSupplierId = undefined
    line.supplierOptions = []
    return
  }
  line.itemId = item.id
  line.itemCode = item.itemCode
  line.itemName = item.itemName
  line.itemStatus = item.status
  line.unitCode = item.unitCode
  line.estimatedPrice = item.defaultPrice ?? ''
  line.preferredSupplierId = undefined
  void loadLineSupplierOptions(line)
}

function onLineItemChange(line: LineDraft, itemId?: Id): void {
  const hit = itemId ? itemCache.get(itemId) : undefined
  applyItemToLine(line, hit)
}

/** 快捷新增物品：仅已保存单据（草稿/驳回）可用，新增后物品待确认、提交前需他人确认 */
const quickAddVisible = ref(false)
const quickAddSaving = ref(false)
const quickAddForm = reactive({ itemName: '', unitCode: '', defaultPrice: '', specification: '' })
const quickAddTarget = ref<LineDraft | null>(null)
const quickAddBillId = ref<Id>('')

function openQuickAdd(line: LineDraft): void {
  if (editingId.value === '') {
    ElMessage.warning('请先保存草稿，再快捷新增物品（快建物品只挂已有草稿）')
    return
  }
  quickAddTarget.value = line
  quickAddBillId.value = editingId.value
  quickAddForm.itemName = ''
  quickAddForm.unitCode = ''
  quickAddForm.defaultPrice = ''
  quickAddForm.specification = ''
  quickAddVisible.value = true
}

async function handleQuickAdd(): Promise<void> {
  if (quickAddSaving.value) return
  if (trimmed(quickAddForm.itemName) === undefined || trimmed(quickAddForm.unitCode) === undefined) {
    ElMessage.warning('请填写物品名称与计量单位')
    return
  }
  quickAddSaving.value = true
  try {
    const itemId = await quickAddItem({
      companyId: companyKey.value,
      itemName: quickAddForm.itemName.trim(),
      unitCode: quickAddForm.unitCode,
      specification: trimmed(quickAddForm.specification),
      defaultPrice: trimmed(quickAddForm.defaultPrice),
      sourceBillId: quickAddBillId.value
    })
    ElMessage.success('物品已快捷新增（待确认），提交前需由他人确认后方可过闸')
    await searchItems(quickAddForm.itemName.trim())
    const created = itemCache.get(String(itemId))
    if (quickAddTarget.value) {
      applyItemToLine(quickAddTarget.value, created ?? { id: String(itemId), status: 'PENDING_CONFIRM' } as SupplyItem)
    }
    quickAddVisible.value = false
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    quickAddSaving.value = false
  }
}

// ---------------------------------------------------------------- 行内供应商下拉（仅 ACTIVE，SV-E07）

async function loadLineSupplierOptions(line: LineDraft): Promise<void> {
  if (!line.itemId) {
    line.supplierOptions = []
    return
  }
  line.supplierLoading = true
  try {
    line.supplierOptions = await listLinkageOptions(companyKey.value, line.itemId)
  } catch {
    line.supplierOptions = []
  } finally {
    line.supplierLoading = false
  }
}

// ---------------------------------------------------------------- 新建 / 编辑草稿

type FormMode = 'create' | 'edit' | 'change'

const formVisible = ref(false)
const formMode = ref<FormMode>('create')
const saving = ref(false)
const editingId = ref<Id>('')
const formVersion = ref<number | undefined>(undefined)
const formRef = ref<FormInstance>()

const form = reactive({
  requestDate: '',
  requiredDate: '',
  requestReason: '',
  priority: 'NORMAL',
  demandType: '',
  deliveryAddressSnapshot: '',
  receiverName: '',
  receiverPhone: '',
  remark: '',
  changeType: 'DEMAND' as RequisitionChangeType,
  changeReason: ''
})

const formLines = ref<LineDraft[]>([])

const formRules = computed<FormRules>(() => ({
  requestReason: [{ required: true, message: '请填写申请事由', trigger: 'blur' }],
  demandType:
    formMode.value === 'change'
      ? []
      : [{ required: true, message: '请选择需求类型', trigger: 'change' }],
  changeReason:
    formMode.value === 'change'
      ? [{ required: true, message: '请填写变更原因', trigger: 'blur' }]
      : []
}))

function today(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function resetForm(): void {
  Object.assign(form, {
    requestDate: today(),
    requiredDate: '',
    requestReason: '',
    priority: 'NORMAL',
    demandType: '',
    deliveryAddressSnapshot: '',
    receiverName: '',
    receiverPhone: '',
    remark: '',
    changeType: 'DEMAND',
    changeReason: ''
  })
  formLines.value = [emptyLine()]
}

function lineToDraft(line: RequisitionLine): LineDraft {
  const draft: LineDraft = {
    key: ++lineKeySeed,
    id: line.id,
    itemId: line.itemId,
    itemCode: line.itemCode,
    itemName: line.itemName,
    unitCode: line.unitCode,
    requestedQty: line.requestedQty ?? '',
    estimatedPrice: line.estimatedPrice ?? '',
    preferredSupplierId: line.preferredSupplierId,
    remark: line.remark,
    assignedQty: line.assignedQty,
    orderedQty: line.orderedQty,
    purchasedQty: line.purchasedQty,
    receivedQty: line.receivedQty,
    stockedQty: line.stockedQty,
    deliveredQty: line.deliveredQty,
    cancelledQty: line.cancelledQty,
    lineStatus: line.lineStatus,
    supplierOptions: [],
    supplierLoading: false
  }
  if (line.itemId && line.itemName) {
    itemCache.set(line.itemId, {
      id: line.itemId,
      itemCode: line.itemCode,
      itemName: line.itemName,
      unitCode: line.unitCode,
      defaultPrice: line.estimatedPrice
    } as SupplyItem)
  }
  void loadLineSupplierOptions(draft)
  return draft
}

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增请购单')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  formVersion.value = undefined
  resetForm()
  void searchItems('')
  formVisible.value = true
}

async function openEdit(row: SupplyRequisition): Promise<void> {
  if (!hasAction(row, 'EDIT')) {
    ElMessage.warning('当前状态或服务端动作不允许编辑')
    return
  }
  try {
    const detail = await getRequisition(row.id, companyKey.value)
    formMode.value = 'edit'
    editingId.value = detail.id
    formVersion.value = detail.version
    fillForm(detail)
    void searchItems('')
    formVisible.value = true
  } catch (error) {
    if (isRequisitionConflictError(error)) {
      ElMessage.warning('请购单状态已变更，列表已刷新')
      void getList()
    } else {
      ElMessage.error(errorMessage(error))
    }
  }
}

/** 变更入口：APPROVED 单据，明细合并保留 id，头部改 changeType/changeReason */
async function openChange(row: SupplyRequisition): Promise<void> {
  if (!hasAction(row, 'CHANGE')) {
    ElMessage.warning('当前状态或服务端动作不允许变更')
    return
  }
  try {
    const detail = await getRequisition(row.id, companyKey.value)
    formMode.value = 'change'
    editingId.value = detail.id
    formVersion.value = detail.version
    fillForm(detail)
    void searchItems('')
    formVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

function fillForm(detail: SupplyRequisition): void {
  Object.assign(form, {
    requestDate: detail.requestDate ?? today(),
    requiredDate: detail.requiredDate ?? '',
    requestReason: detail.requestReason ?? '',
    priority: detail.priority ?? 'NORMAL',
    demandType: detail.demandType ?? '',
    deliveryAddressSnapshot: detail.deliveryAddressSnapshot ?? '',
    receiverName: detail.receiverName ?? '',
    receiverPhone: detail.receiverPhone ?? '',
    remark: detail.remark ?? '',
    changeType: 'DEMAND',
    changeReason: ''
  })
  formLines.value = (detail.lines ?? []).map(lineToDraft)
  if (formLines.value.length === 0) formLines.value = [emptyLine()]
}

function addLine(): void {
  formLines.value.push(emptyLine())
}

function removeLine(line: LineDraft): void {
  if (isTouchedLine(line)) {
    ElMessage.warning('该行已被下游流程引用，不能删除（REQ-X06）')
    return
  }
  const index = formLines.value.findIndex((item: LineDraft) => item.key === line.key)
  if (index >= 0) formLines.value.splice(index, 1)
}

function buildLinePayloads(): RequisitionLinePayload[] {
  return formLines.value
    .filter((line: LineDraft) => line.itemId)
    .map((line: LineDraft) => ({
      id: line.id,
      itemId: line.itemId as Id,
      requestedQty: String(line.requestedQty ?? '').trim(),
      unitCode: trimmed(line.unitCode),
      estimatedPrice: trimmed(line.estimatedPrice),
      preferredSupplierId: line.preferredSupplierId,
      remark: trimmed(line.remark)
    }))
}

function validateLines(): string | undefined {
  const unfilled = formLines.value.filter((line: LineDraft) => !line.itemId)
  if (unfilled.length > 0) return '存在未选择物品的明细行，请补全或删除'
  const badQty = formLines.value.some((line: LineDraft) => {
    const qty = Number(line.requestedQty)
    return !Number.isFinite(qty) || qty <= 0
  })
  if (badQty) return '请购数量必须为正数'
  return undefined
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  const formEl = formRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const lineError = validateLines()
  if (lineError) {
    ElMessage.warning(lineError)
    return
  }
  if (formMode.value !== 'change' && buildLinePayloads().length === 0) {
    ElMessage.warning('请购明细至少一行（RQ-E13）')
    return
  }
  saving.value = true
  try {
    const header = {
      companyId: companyKey.value,
      requestDate: trimmed(form.requestDate),
      requiredDate: trimmed(form.requiredDate),
      requestReason: trimmed(form.requestReason),
      priority: form.priority as RequisitionPriority,
      demandType: trimmed(form.demandType) as RequisitionDemandType | undefined,
      deliveryAddressSnapshot: trimmed(form.deliveryAddressSnapshot),
      receiverName: trimmed(form.receiverName),
      receiverPhone: trimmed(form.receiverPhone),
      remark: trimmed(form.remark)
    }
    if (formMode.value === 'create') {
      await createRequisition({ ...header, lines: buildLinePayloads() })
      ElMessage.success('草稿已创建；提交前明细物品须全部生效')
    } else if (formMode.value === 'edit') {
      if (formVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭表单刷新后重试')
        return
      }
      await updateRequisition(editingId.value, {
        ...header,
        version: formVersion.value,
        lines: buildLinePayloads()
      })
      ElMessage.success('草稿已保存')
    } else {
      if (formVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭表单刷新后重试')
        return
      }
      await changeRequisition(editingId.value, {
        ...header,
        version: formVersion.value,
        lines: buildLinePayloads(),
        changeType: form.changeType,
        changeReason: form.changeReason.trim()
      })
      ElMessage.success(
        form.changeType === 'BASIC' ? '基础信息变更已生效（不返审）' : '变更已提交，单据进入变更返审'
      )
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    if (isRequisitionConflictError(error)) {
      ElMessage.warning('单据已被他人修改或状态已变更，已关闭表单并刷新，请核对最新内容后重试')
      formVisible.value = false
      void getList()
    } else {
      ElMessage.error(errorMessage(error))
    }
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 状态动作

/**
 * 动作各走独立端点，version 取列表行（VO 直出）；409/状态冲突统一刷新兜底。
 * reject/cancel/close 原因必填走 prompt；withdraw 原因可选。
 */
async function runAction(
  row: SupplyRequisition,
  code: RequisitionActionCode,
  task: (params: { companyId: Id; version: number }) => Promise<void>
): Promise<void> {
  if (busy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    void getList()
    return
  }
  busy.value = true
  try {
    await task({ companyId: companyKey.value, version: row.version })
    ElMessage.success(`${REQUISITION_ACTION_LABELS[code]}成功`)
    void getList()
  } catch (error) {
    if (isRequisitionConflictError(error)) {
      ElMessage.warning('单据状态已被他人变更，列表已刷新，请核对后重试')
      void getList()
    } else {
      ElMessage.error(errorMessage(error))
      void getList()
    }
  } finally {
    busy.value = false
  }
}

/** 弹出原因输入；required=false 允许留空。返回 null 表示用户取消。 */
async function promptReason(
  title: string,
  placeholder: string,
  required: boolean
): Promise<string | null> {
  try {
    const result = await ElMessageBox.prompt(title, placeholder, {
      inputType: 'textarea',
      inputValidator: required
        ? (value: string) => (String(value ?? '').trim() === '' ? '该项为必填' : true)
        : () => true
    })
    return String(result.value ?? '').trim()
  } catch {
    return null
  }
}

async function handleAction(row: SupplyRequisition, code: RequisitionActionCode): Promise<void> {
  if (!hasAction(row, code)) {
    ElMessage.warning(checkPermi([ACTION_PERMISSIONS[code]])
      ? `当前状态不支持「${REQUISITION_ACTION_LABELS[code]}」，请刷新后查看`
      : `缺少权限：${ACTION_PERMISSIONS[code]}`)
    return
  }
  switch (code) {
    case 'SUBMIT': {
      const ok = await ElMessageBox.confirm(
        `确认提交请购单「${row.requestNo}」？提交将校验全部明细物品已生效，待确认物品会被整单拒绝。`,
        '提交确认',
        { type: 'warning' }
      ).catch(() => false)
      if (ok) {
        await runAction(row, code, (params) => submitRequisition(row.id, params))
      }
      return
    }
    case 'WITHDRAW': {
      const reason = await promptReason('撤回原因（可选）', '请输入撤回原因', false)
      if (reason === null) return
      await runAction(row, code, (params) => withdrawRequisition(row.id, { ...params, reason }))
      return
    }
    case 'REVIEW': {
      const comment = await promptReason('审核意见（可选）', '请输入审核意见', false)
      if (comment === null) return
      await runAction(row, code, (params) => approveRequisition(row.id, { ...params, comment }))
      return
    }
    case 'REJECT': {
      const comment = await promptReason('驳回意见（必填）', '请输入驳回意见', true)
      if (comment === null) return
      await runAction(row, code, (params) => rejectRequisition(row.id, { ...params, comment }))
      return
    }
    case 'CANCEL': {
      const reason = await promptReason('整单取消原因（必填）', '请输入取消原因', true)
      if (reason === null) return
      await runAction(row, code, (params) => cancelRequisition(row.id, { ...params, reason }))
      return
    }
    case 'CLOSE': {
      const reason = await promptReason('关闭原因（必填）', '仅已完结单据可关闭', true)
      if (reason === null) return
      await runAction(row, code, (params) => closeRequisition(row.id, { ...params, reason }))
      return
    }
    case 'CHANGE':
      await openChange(row)
      return
    case 'EDIT':
      await openEdit(row)
      return
    default:
      return
  }
}

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<SupplyRequisition | undefined>(undefined)

async function openDetail(row: SupplyRequisition): Promise<void> {
  detailVisible.value = true
  detailLoading.value = true
  try {
    detail.value = await getRequisition(row.id, companyKey.value)
  } catch (error) {
    detail.value = undefined
    ElMessage.error(errorMessage(error))
  } finally {
    detailLoading.value = false
  }
}

/** 详情内直接执行动作：以最新 version 重试，动作后同步列表与详情 */
async function runDetailAction(code: RequisitionActionCode): Promise<void> {
  const current = detail.value
  if (!current) return
  if (!offers(current, code)) {
    void openDetail(current)
    return
  }
  await handleAction(current, code)
  void openDetail(current)
}

// ---------------------------------------------------------------- 生命周期

function bootstrap(): void {
  void getList()
}

onMounted(bootstrap)

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    bootstrap()
  }
})
</script>

<template>
  <div class="app-container purchase-requisition">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="pr__alert"
      title="双状态并行：业务状态为权威流转，审核通过（APPROVED）不等于业务生效；按钮以服务端动作为准"
      description="草稿可反复保存；提交时全部明细物品必须已生效（快捷新增物品需他人确认后方可过闸）；审核通过后可变更（基础变更不返审、需求/成本变更返审）或整单取消。"
    />

    <el-form :inline="true" :model="query" class="pr__filters">
      <el-form-item label="关键字">
        <el-input
          v-model="query.keyword"
          clearable
          placeholder="单号 / 申请事由"
          style="width: 190px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="业务状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
          <el-option
            v-for="(label, value) in REQUISITION_STATUS_LABELS"
            :key="value"
            :label="label"
            :value="value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="审核状态">
        <el-select v-model="query.reviewStatus" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="(label, value) in REQUISITION_REVIEW_STATUS_LABELS"
            :key="value"
            :label="label"
            :value="value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="需求类型">
        <el-select v-model="query.demandType" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="item in REQUISITION_DEMAND_TYPE_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="优先级">
        <el-select v-model="query.priority" clearable placeholder="全部" style="width: 110px">
          <el-option
            v-for="item in REQUISITION_PRIORITY_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="申请日期">
        <el-date-picker
          v-model="query.dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始"
          end-placeholder="结束"
          style="width: 230px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="pr__toolbar">
      <el-col :span="1.5">
        <el-button v-hasPermi="[PERM.add]" type="primary" plain icon="Plus" @click="openCreate">
          新增请购
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="requestNo" label="请购单号" width="160" show-overflow-tooltip />
      <el-table-column label="申请日期" width="110">
        <template #default="{ row }">{{ row.requestDate || '—' }}</template>
      </el-table-column>
      <el-table-column prop="requestReason" label="申请事由" min-width="170" show-overflow-tooltip />
      <el-table-column label="需求类型" width="100">
        <template #default="{ row }">
          {{ REQUISITION_DEMAND_TYPE_OPTIONS.find((item: { value: RequisitionDemandType; label: string }) => item.value === row.demandType)?.label ?? '—' }}
        </template>
      </el-table-column>
      <el-table-column label="优先级" width="90" align="center">
        <template #default="{ row }">
          <el-tag v-if="row.priority" :type="priorityTagType(row.priority)" size="small">
            {{ REQUISITION_PRIORITY_OPTIONS.find((item: { value: RequisitionPriority; label: string }) => item.value === row.priority)?.label ?? row.priority }}
          </el-tag>
          <span v-else>—</span>
        </template>
      </el-table-column>
      <el-table-column label="预估总额" width="110" align="right">
        <template #default="{ row }">{{ money(row.estimatedAmount) }}</template>
      </el-table-column>
      <el-table-column label="业务状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)" size="small">
            {{ REQUISITION_STATUS_LABELS[row.status as RequisitionStatus] ?? row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="审核状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="reviewTagType(row.reviewStatus)" size="small" effect="plain">
            {{ REQUISITION_REVIEW_STATUS_LABELS[row.reviewStatus as RequisitionReviewStatus] ?? row.reviewStatus }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="变更" width="70" align="center">
        <template #default="{ row }">
          <el-tooltip v-if="row.changeCount" :content="`最近变更：${row.lastChangeType ?? '—'}`">
            <span>{{ row.changeCount }} 次</span>
          </el-tooltip>
          <span v-else>—</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="320" fixed="right">
        <template #default="{ row }">
          <el-button v-hasPermi="[PERM.query]" link type="primary" @click="openDetail(row)">
            详情
          </el-button>
          <el-button v-if="hasAction(row, 'EDIT')" v-hasPermi="[PERM.edit]" link type="primary" @click="handleAction(row, 'EDIT')">
            编辑
          </el-button>
          <el-button v-if="hasAction(row, 'SUBMIT')" v-hasPermi="[PERM.submit]" link type="primary" @click="handleAction(row, 'SUBMIT')">
            提交
          </el-button>
          <el-button v-if="hasAction(row, 'WITHDRAW')" v-hasPermi="[PERM.withdraw]" link type="warning" @click="handleAction(row, 'WITHDRAW')">
            撤回
          </el-button>
          <el-button v-if="hasAction(row, 'REVIEW')" v-hasPermi="[PERM.review]" link type="success" @click="handleAction(row, 'REVIEW')">
            通过
          </el-button>
          <el-button v-if="hasAction(row, 'REJECT')" v-hasPermi="[PERM.review]" link type="warning" @click="handleAction(row, 'REJECT')">
            驳回
          </el-button>
          <el-button v-if="hasAction(row, 'CHANGE')" v-hasPermi="[PERM.change]" link type="primary" @click="handleAction(row, 'CHANGE')">
            变更
          </el-button>
          <el-button v-if="hasAction(row, 'CANCEL')" v-hasPermi="[PERM.cancel]" link type="danger" @click="handleAction(row, 'CANCEL')">
            取消
          </el-button>
          <el-button v-if="hasAction(row, 'CLOSE')" v-hasPermi="[PERM.close]" link type="danger" @click="handleAction(row, 'CLOSE')">
            关闭
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-model:current-page="query.pageNum"
      v-model:page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50]"
      layout="total, sizes, prev, pager, next"
      class="pr__pager"
      @current-change="handlePageChange"
      @size-change="handleSizeChange"
    />

    <!-- 新建 / 编辑 / 变更 -->
    <el-drawer v-model="formVisible" size="78%" :title="formMode === 'create' ? '新增请购（草稿）' : formMode === 'edit' ? '编辑请购草稿' : '请购变更'">
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
        <el-row :gutter="12">
          <el-col :span="8">
            <el-form-item label="申请日期">
              <el-date-picker v-model="form.requestDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="期望到货">
              <el-date-picker v-model="form.requiredDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="优先级">
              <el-select v-model="form.priority" style="width: 100%">
                <el-option
                  v-for="item in REQUISITION_PRIORITY_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="需求类型" prop="demandType">
              <el-select v-model="form.demandType" placeholder="请选择" style="width: 100%">
                <el-option
                  v-for="item in REQUISITION_DEMAND_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="申请事由" prop="requestReason">
              <el-input v-model="form.requestReason" maxlength="200" show-word-limit placeholder="请填写申请事由" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="收货人">
              <el-input v-model="form.receiverName" maxlength="32" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="联系电话">
              <el-input v-model="form.receiverPhone" maxlength="32" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="收货地址">
              <el-input v-model="form.deliveryAddressSnapshot" maxlength="200" placeholder="选填（快照文本）" />
            </el-form-item>
          </el-col>
          <el-col v-if="formMode === 'change'" :span="8">
            <el-form-item label="变更类型">
              <el-select v-model="form.changeType" style="width: 100%">
                <el-option label="基础信息（不返审）" value="BASIC" />
                <el-option label="需求变更（返审）" value="DEMAND" />
                <el-option label="成本变更（返审）" value="COST" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col v-if="formMode === 'change'" :span="16">
            <el-form-item label="变更原因" prop="changeReason">
              <el-input v-model="form.changeReason" maxlength="200" show-word-limit placeholder="请填写变更原因（留痕必录）" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>

        <div class="pr__lines-header">
          <span>请购明细（预估合计 {{ formTotalAmount }}）</span>
          <el-button type="primary" plain size="small" icon="Plus" @click="addLine">添加行</el-button>
        </div>
        <el-table :data="formLines" border size="small">
          <el-table-column label="物品" min-width="230">
            <template #default="{ row }">
              <el-select
                :model-value="row.itemId"
                filterable
                remote
                clearable
                reserve-keyword
                placeholder="搜索物品名称/编码"
                :remote-method="searchItems"
                :loading="itemSearching"
                style="width: 100%"
                @update:model-value="(value: Id) => onLineItemChange(row, value)"
              >
                <el-option
                  v-for="item in itemOptions"
                  :key="item.id"
                  :label="`${item.itemName}（${item.itemCode ?? '—'}）`"
                  :value="item.id"
                >
                  <span>{{ item.itemName }}</span>
                  <span class="pr__muted">{{ item.itemCode }}</span>
                  <el-tag v-if="item.status !== 'ACTIVE'" type="warning" size="small">待确认</el-tag>
                </el-option>
              </el-select>
              <div class="pr__line-sub">
                <el-button link type="primary" size="small" @click="openQuickAdd(row)">
                  找不到？快捷新增物品
                </el-button>
                <el-tag v-if="row.itemId && itemCache.get(row.itemId)?.status && itemCache.get(row.itemId)?.status !== 'ACTIVE'" type="warning" size="small">
                  该物品待确认，提交前需他人确认
                </el-tag>
                <el-tag v-if="formMode === 'change' && isTouchedLine(row)" type="info" size="small">已引用，量价锁定</el-tag>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="单位" width="90">
            <template #default="{ row }">
              <el-select v-model="row.unitCode" clearable placeholder="单位" style="width: 100%">
                <el-option v-for="item in unitDict" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="请购数量" width="110">
            <template #default="{ row }">
              <el-input v-model="row.requestedQty" :disabled="formMode === 'change' && isTouchedLine(row)" placeholder="> 0" />
            </template>
          </el-table-column>
          <el-table-column label="预估单价" width="110">
            <template #default="{ row }">
              <el-input v-model="row.estimatedPrice" :disabled="formMode === 'change' && isTouchedLine(row)" placeholder="选填" />
            </template>
          </el-table-column>
          <el-table-column label="预估金额" width="100" align="right">
            <template #default="{ row }">{{ lineAmount(row) }}</template>
          </el-table-column>
          <el-table-column label="意向供应商" min-width="170">
            <template #default="{ row }">
              <el-select
                v-model="row.preferredSupplierId"
                clearable
                :disabled="!row.itemId"
                :loading="row.supplierLoading"
                placeholder="仅合作中供应商"
                style="width: 100%"
              >
                <el-option
                  v-for="option in row.supplierOptions"
                  :key="option.supplierId"
                  :label="option.supplierName || String(option.supplierId)"
                  :value="option.supplierId as Id"
                >
                  <span>{{ option.supplierName || option.supplierId }}</span>
                  <el-tag v-if="option.isPreferred === 1" size="small" type="success">优选</el-tag>
                  <el-tag v-if="option.isDefault === 1" size="small">默认</el-tag>
                </el-option>
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="备注" width="130">
            <template #default="{ row }">
              <el-input v-model="row.remark" maxlength="100" placeholder="选填" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="70" align="center">
            <template #default="{ row }">
              <el-button link type="danger" @click="removeLine(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">
          {{ formMode === 'change' ? '提交变更' : '保存草稿' }}
        </el-button>
      </template>
    </el-drawer>

    <!-- 快捷新增物品 -->
    <el-dialog v-model="quickAddVisible" title="快捷新增物品（随请购草稿）" width="440px">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        title="新增物品处于「待确认」状态，提交请购前需由他人确认，否则整单无法过提交闸门"
        class="pr__alert"
      />
      <el-form label-width="90px">
        <el-form-item label="物品名称" required>
          <el-input v-model="quickAddForm.itemName" maxlength="64" placeholder="必填" />
        </el-form-item>
        <el-form-item label="计量单位" required>
          <el-select v-model="quickAddForm.unitCode" placeholder="请选择" style="width: 100%">
            <el-option v-for="item in unitDict" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="参考单价">
          <el-input v-model="quickAddForm.defaultPrice" placeholder="选填" />
        </el-form-item>
        <el-form-item label="规格">
          <el-input v-model="quickAddForm.specification" maxlength="120" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="quickAddVisible = false">取消</el-button>
        <el-button type="primary" :loading="quickAddSaving" @click="handleQuickAdd">创建并回填</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" size="72%" title="请购单详情">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <div class="pr__detail-actions">
            <el-button
              v-for="code in (detail.availableActions ?? []).filter((item: RequisitionActionCode) => item !== 'VIEW')"
              :key="code"
              size="small"
              :type="code === 'CANCEL' || code === 'CLOSE' ? 'danger' : code === 'REJECT' || code === 'WITHDRAW' ? 'warning' : code === 'REVIEW' ? 'success' : 'primary'"
              @click="runDetailAction(code)"
            >
              {{ REQUISITION_ACTION_LABELS[code] }}
            </el-button>
          </div>
          <el-descriptions :column="3" border size="small">
            <el-descriptions-item label="单号">{{ detail.requestNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="业务状态">
              <el-tag :type="statusTagType(detail.status)" size="small">
                {{ REQUISITION_STATUS_LABELS[detail.status] ?? detail.status }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="审核状态">
              <el-tag :type="reviewTagType(detail.reviewStatus)" size="small" effect="plain">
                {{ REQUISITION_REVIEW_STATUS_LABELS[detail.reviewStatus] ?? detail.reviewStatus }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="申请日期">{{ detail.requestDate || '—' }}</el-descriptions-item>
            <el-descriptions-item label="期望到货">{{ detail.requiredDate || '—' }}</el-descriptions-item>
            <el-descriptions-item label="预估总额">{{ money(detail.estimatedAmount) }} {{ detail.currencyCode || '' }}</el-descriptions-item>
            <el-descriptions-item label="申请人"><GadRefLabel kind="person" :value="detail.applicantId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="申请部门"><GadRefLabel kind="department" :value="detail.applicantDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="优先级">
              {{ REQUISITION_PRIORITY_OPTIONS.find((item: { value: RequisitionPriority; label: string }) => item.value === detail.priority)?.label ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="需求类型">
              {{ REQUISITION_DEMAND_TYPE_OPTIONS.find((item: { value: RequisitionDemandType; label: string }) => item.value === detail.demandType)?.label ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="预算校验">{{ detail.budgetState || 'NOT_CHECKED' }}</el-descriptions-item>
            <el-descriptions-item label="变更次数">
              {{ detail.changeCount ?? 0 }}
              <span v-if="detail.lastChangeType" class="pr__muted">（最近 {{ detail.lastChangeType }}）</span>
            </el-descriptions-item>
            <el-descriptions-item label="申请事由" :span="3">{{ detail.requestReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="收货信息" :span="3">
              {{ [detail.receiverName, detail.receiverPhone, detail.deliveryAddressSnapshot].filter(Boolean).join(' / ') || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="提交人/时间" :span="1">
              <GadRefLabel kind="person" :value="detail.submittedBy" :company-id="companyKey" /> / {{ formatDateTime(detail.submittedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="审核人/时间" :span="2">
              <GadRefLabel kind="person" :value="detail.reviewerId" :company-id="companyKey" /> / {{ formatDateTime(detail.reviewedAt) }}
              <span v-if="detail.reviewComment" class="pr__muted">（{{ detail.reviewComment }}）</span>
            </el-descriptions-item>
            <el-descriptions-item v-if="detail.cancelReason" label="取消原因" :span="3">
              {{ detail.cancelReason }}（<GadRefLabel kind="person" :value="detail.cancelledBy" :company-id="companyKey" /> {{ formatDateTime(detail.cancelledAt) }}）
            </el-descriptions-item>
            <el-descriptions-item v-if="detail.closeReason" label="关闭原因" :span="3">
              {{ detail.closeReason }}（<GadRefLabel kind="person" :value="detail.closedBy" :company-id="companyKey" /> {{ formatDateTime(detail.closedAt) }}）
            </el-descriptions-item>
          </el-descriptions>

          <div class="pr__lines-header">明细（数量链只读，回写以库内为准）</div>
          <el-table :data="detail.lines ?? []" border size="small">
            <el-table-column prop="lineNo" label="行号" width="60" align="center" />
            <el-table-column label="物品（快照）" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">
                {{ row.itemName || '—' }}
                <span class="pr__muted">{{ row.itemCode }}</span>
              </template>
            </el-table-column>
            <el-table-column label="单位" width="80">
              <template #default="{ row }">{{ unitLabel(row.unitCode) }}</template>
            </el-table-column>
            <el-table-column label="请购" width="80" align="right">
              <template #default="{ row }">{{ row.requestedQty ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="批准" width="80" align="right">
              <template #default="{ row }">{{ row.approvedQty ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="分配" width="70" align="right">
              <template #default="{ row }">{{ row.assignedQty ?? '0' }}</template>
            </el-table-column>
            <el-table-column label="下单" width="70" align="right">
              <template #default="{ row }">{{ row.orderedQty ?? '0' }}</template>
            </el-table-column>
            <el-table-column label="收货" width="70" align="right">
              <template #default="{ row }">{{ row.receivedQty ?? '0' }}</template>
            </el-table-column>
            <el-table-column label="取消" width="70" align="right">
              <template #default="{ row }">{{ row.cancelledQty ?? '0' }}</template>
            </el-table-column>
            <el-table-column label="单价" width="90" align="right">
              <template #default="{ row }">{{ money(row.estimatedPrice) }}</template>
            </el-table-column>
            <el-table-column label="金额" width="95" align="right">
              <template #default="{ row }">{{ money(row.estimatedAmount) }}</template>
            </el-table-column>
            <el-table-column label="行状态" width="95" align="center">
              <template #default="{ row }">{{ row.lineStatus || '—' }}</template>
            </el-table-column>
            <el-table-column label="意向供应商" width="110" show-overflow-tooltip>
              <template #default="{ row }">{{ row.preferredSupplierId || '—' }}</template>
            </el-table-column>
          </el-table>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情（无权限或单据不存在）" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-requisition .pr__alert {
  margin-bottom: 10px;
}
.pr__filters {
  margin-bottom: 4px;
}
.pr__toolbar {
  margin-bottom: 10px;
}
.pr__pager {
  margin-top: 12px;
  justify-content: flex-end;
}
.pr__lines-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 0 8px;
  font-weight: 600;
}
.pr__line-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}
.pr__detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.pr__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin-left: 6px;
}
</style>
