<script setup name="PurchaseAcceptance" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelArrival,
  createArrival,
  getArrival,
  getArrivalActions,
  isArrivalVersionConflict,
  listAcceptanceCandidates,
  listArrivals,
  updateArrival
} from '@/api/gad/purchase/arrival'
import {
  ARRIVAL_ACTION_LABELS,
  ARRIVAL_STATUS_LABELS
} from '@/types/gad/purchase/arrival'
import type {
  ArrivalActionCode,
  ArrivalQueryParams,
  ArrivalUpsertPayload,
  Id,
  SupplyArrival
} from '@/types/gad/purchase/arrival'
import {
  cancelAcceptance,
  createAcceptance,
  getAcceptance,
  getAcceptanceActions,
  isAcceptanceVersionConflict,
  listAcceptances,
  listInboundableAcceptances,
  rejectAcceptance,
  reviewAcceptance,
  submitAcceptance,
  updateAcceptance
} from '@/api/gad/purchase/acceptance'
import {
  ACCEPTANCE_DISPOSITION_OPTIONS,
  ACCEPTANCE_INBOUND_STATUS_LABELS,
  ACCEPTANCE_QUALITY_OPTIONS,
  ACCEPTANCE_STATUS_LABELS,
  RECEIPT_TYPE_OPTIONS
} from '@/types/gad/purchase/acceptance'
import type {
  AcceptanceActionCode,
  AcceptanceLineInput,
  AcceptanceQueryParams,
  AcceptanceUpsertPayload,
  SupplyAcceptance
} from '@/types/gad/purchase/acceptance'
import {
  cancelStockInbound,
  confirmStockInbound,
  createStockInbound,
  getStockInbound,
  getStockInboundActions,
  isInboundVersionConflict,
  listStockInbounds,
  rejectStockInbound,
  submitStockInbound
} from '@/api/gad/purchase/stock-inbound'
import type {
  StockInbound,
  StockInboundActionCode,
  StockInboundQueryParams,
  StockInboundReviewStatus,
  StockInboundStatus
} from '@/types/gad/purchase/stock-inbound'
import { getExecution, listExecutions } from '@/api/gad/purchase/execution'
import type { SupplyPurchaseExecution } from '@/types/gad/purchase/execution'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * 到货登记 / 验收 / 入库确认（GAD-02.1.6 §6-§7、02.1.7；menu: gad/purchase/acceptance/index）。
 *
 * 边界（与后端一致，页面不复制状态机）：
 * - 到货与验收是两条独立事实：到货只写实到量与凭证，验收各自单号各自状态机；
 * - 三个列表接口的 VO 都不落 `availableActions`（只有 `GET /{id}/actions` 与详情落值），
 *   所以行内按钮在列表加载后按行回读动作再渲染，页面绝不按 status 自行推断；
 * - 数量恒等式 `实收 = 合格 + 不合格`、未验量上限、自审禁止均由服务端裁决，前端只做输入联动与错误复述；
 * - 金额/数量全程字符串十进位（BigInt 定标运算），不用 `Number()` 累加。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  arrivalList: 'gad:supply:arrival:list',
  arrivalQuery: 'gad:supply:arrival:query',
  arrivalEdit: 'gad:supply:arrival:edit',
  arrivalCancel: 'gad:supply:arrival:cancel',
  acceptanceList: 'gad:supply:acceptance:list',
  acceptanceQuery: 'gad:supply:acceptance:query',
  acceptanceAdd: 'gad:supply:acceptance:add',
  acceptanceSubmit: 'gad:supply:acceptance:submit',
  acceptanceReview: 'gad:supply:acceptance:review',
  acceptanceInbound: 'gad:supply:acceptance:inbound',
  stockList: 'gad:supply:stock:list',
  stockQuery: 'gad:supply:stock:query',
  stockInbound: 'gad:supply:stock:inbound',
  stockConfirm: 'gad:supply:stock:confirm',
  executionList: 'gad:supply:execution:list'
} as const

const ARRIVAL_ACTION_PERMISSIONS: Record<ArrivalActionCode, string> = {
  EDIT: PERM.arrivalEdit,
  ACCEPT: PERM.acceptanceAdd,
  INBOUND: PERM.stockInbound,
  CANCEL: PERM.arrivalCancel
}

const ACCEPTANCE_ACTION_PERMISSIONS: Record<AcceptanceActionCode, string> = {
  EDIT: PERM.acceptanceAdd,
  SUBMIT: PERM.acceptanceSubmit,
  REVIEW: PERM.acceptanceReview,
  REJECT: PERM.acceptanceReview,
  INBOUND: PERM.acceptanceInbound,
  CANCEL: PERM.acceptanceAdd
}

const ACCEPTANCE_ACTION_LABELS: Record<AcceptanceActionCode, string> = {
  EDIT: '修改',
  SUBMIT: '提交复核',
  REVIEW: '复核通过',
  REJECT: '驳回',
  INBOUND: '生成入库单',
  CANCEL: '作废'
}

const INBOUND_STATUS_LABELS: Record<StockInboundStatus, string> = {
  DRAFT: '草稿',
  CONFIRMED: '已过账',
  CANCELLED: '已取消',
  REVERSED: '已冲销'
}

const INBOUND_REVIEW_LABELS: Record<StockInboundReviewStatus, string> = {
  NOT_REQUIRED: '未提交',
  PENDING: '待确认',
  APPROVED: '已确认',
  REJECTED: '已退回'
}

const INBOUND_ACTION_LABELS: Record<StockInboundActionCode, string> = {
  SUBMIT: '提交确认',
  CONFIRM: '确认过账',
  REJECT: '退回修改',
  CANCEL: '取消'
}

const INBOUND_ACTION_PERMISSIONS: Record<StockInboundActionCode, string> = {
  SUBMIT: PERM.stockInbound,
  CONFIRM: PERM.stockConfirm,
  REJECT: PERM.stockConfirm,
  CANCEL: PERM.stockInbound
}

const CONFLICT_HINT = '已被他人修改，已刷新，请确认后重试'

const activeTab = ref<'arrival' | 'acceptance' | 'inbound'>('arrival')

function failText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.blockers?.[0]?.message || normalized.message || fallback
  return normalized.traceId ? `${message}（追踪号 ${normalized.traceId}）` : message
}

// ---------------------------------------------------------------- 数量口径（定标十进位）

/** 数量最多 6 位小数（与后端「到货数量小数位不能超过 6 位」一致） */
const QTY_SCALE = 6

function toScaled(value?: string | null): bigint | null {
  const text = (value ?? '').trim()
  if (text === '' || !/^-?\d+(\.\d+)?$/.test(text)) {
    return null
  }
  const negative = text.startsWith('-')
  const [intPart, fracPart = ''] = text.replace(/^-/, '').split('.')
  if (fracPart.length > QTY_SCALE) {
    return null
  }
  const scaled = BigInt(`${intPart || '0'}${fracPart.padEnd(QTY_SCALE, '0')}`)
  return negative ? -scaled : scaled
}

function fromScaled(scaled: bigint): string {
  const negative = scaled < 0n
  const digits = (negative ? -scaled : scaled).toString().padStart(QTY_SCALE + 1, '0')
  const head = digits.slice(0, digits.length - QTY_SCALE)
  const tail = digits.slice(digits.length - QTY_SCALE).replace(/0+$/, '')
  const text = tail === '' ? head : `${head}.${tail}`
  return negative ? `-${text}` : text
}

/** 合格 + 不合格 → 实收（字符串十进位，任一侧非法返回 null 交由服务端裁决） */
function addQty(left?: string | null, right?: string | null): string | null {
  const a = toScaled(left ?? '0')
  const b = toScaled(right ?? '0')
  if (a === null || b === null) {
    return null
  }
  return fromScaled(a + b)
}

/** 待验量 - 已填量，仅用于「不得超过」的前置提示，不做兜底改写 */
function subQty(minuend?: string | null, subtrahend?: string | null): string | null {
  const a = toScaled(minuend ?? '0')
  const b = toScaled(subtrahend ?? '0')
  if (a === null || b === null) {
    return null
  }
  return fromScaled(a - b)
}

function isPositiveQty(value?: string | null): boolean {
  const scaled = toScaled(value)
  return scaled !== null && scaled > 0n
}

/** 后端 `attachment_refs` 只接受 JSON 数组/对象字符串，前端先拦一次避免整单被拒 */
function isJsonArrayOrObject(text: string): boolean {
  if (text.length > 2000) {
    return false
  }
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === 'object' && parsed !== null
  } catch {
    return false
  }
}

function isNonNegativeQty(value?: string | null): boolean {
  const scaled = toScaled(value)
  return scaled !== null && scaled >= 0n
}

function statusTagType(status?: string | null): 'info' | 'warning' | 'success' | 'danger' | 'primary' {
  if (status === 'ACCEPTED' || status === 'CONFIRMED') return 'success'
  if (status === 'PARTIAL_ACCEPTED' || status === 'PARTIAL' || status === 'SUBMITTED' || status === 'PENDING') {
    return 'warning'
  }
  if (status === 'REJECTED' || status === 'CANCELLED' || status === 'REVERSED') return 'danger'
  return 'info'
}

// ---------------------------------------------------------------- 到货登记列表

/** 公司上下文由 `useGadCompany` 注入，表单态本身不持有 companyId */
type ArrivalQueryForm = Omit<ArrivalQueryParams, 'companyId'>
type AcceptanceQueryForm = Omit<AcceptanceQueryParams, 'companyId'>
type InboundQueryForm = Omit<StockInboundQueryParams, 'companyId'>

const arrivalLoading = ref(false)
const arrivalRows = ref<SupplyArrival[]>([])
const arrivalTotal = ref(0)
const arrivalQuery = reactive<ArrivalQueryForm>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: undefined,
  taskId: undefined
})
const arrivalDateRange = ref<[string, string] | null>(null)
const arrivalActions = ref<Record<Id, ArrivalActionCode[]>>({})
let arrivalActionsSeq = 0

async function loadArrivalActions(rows: SupplyArrival[]) {
  const seq = ++arrivalActionsSeq
  const companyId = companyKey.value
  const next: Record<Id, ArrivalActionCode[]> = {}
  for (const row of rows) {
    try {
      next[row.id] = await getArrivalActions(row.id, companyId)
    } catch {
      next[row.id] = []
    }
  }
  if (seq !== arrivalActionsSeq) return
  arrivalActions.value = next
}

async function loadArrivals() {
  if (companyKey.value === '' || !checkPermi([PERM.arrivalList])) return
  arrivalLoading.value = true
  try {
    const page = await listArrivals({
      ...arrivalQuery,
      companyId: companyKey.value,
      arrivalDateFrom: arrivalDateRange.value?.[0],
      arrivalDateTo: arrivalDateRange.value?.[1]
    })
    arrivalRows.value = page.rows
    arrivalTotal.value = page.total
    await loadArrivalActions(page.rows)
  } catch (error) {
    ElMessage.error(failText(error, '到货登记查询失败'))
  } finally {
    arrivalLoading.value = false
  }
}

function canArrival(row: SupplyArrival, code: ArrivalActionCode): boolean {
  return (arrivalActions.value[row.id] ?? []).includes(code) && checkPermi([ARRIVAL_ACTION_PERMISSIONS[code]])
}

const actionBusy = ref('')

async function runArrivalAction(row: SupplyArrival, code: ArrivalActionCode) {
  if (actionBusy.value !== '') return
  actionBusy.value = `arrival:${row.id}:${code}`
  const companyId = companyKey.value
  try {
    if (code === 'EDIT') {
      await openArrivalEdit(row.id)
      return
    }
    if (code === 'ACCEPT') {
      activeTab.value = 'acceptance'
      await openAcceptanceCreate(row.id)
      return
    }
    if (code === 'INBOUND') {
      activeTab.value = 'inbound'
      inboundFilterArrivalId.value = row.id
      loadedTabs.add('inbound')
      await Promise.all([loadInboundable(), loadInbounds()])
      return
    }
    const { value } = await ElMessageBox.prompt(
      `作废到货登记 ${row.arrivalNo}，作废原因必填（仅未进入验收的登记可作废）`,
      '作废确认',
      { inputValidator: (text: string) => (text && text.trim() ? true : '请填写作废原因') }
    )
    await cancelArrival(row.id, { companyId, version: row.version ?? 0, reason: value.trim() })
    ElMessage.success('到货登记已作废')
    await loadArrivals()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isArrivalVersionConflict(error)) {
      ElMessage.warning(CONFLICT_HINT)
      await loadArrivals()
      return
    }
    ElMessage.error(failText(error, '操作失败，已刷新列表'))
    await loadArrivals()
  } finally {
    actionBusy.value = ''
  }
}

// ---------------------------------------------------------------- 到货登记新建/编辑

const arrivalEditVisible = ref(false)
const arrivalEditMode = ref<'create' | 'edit'>('create')
const arrivalEditId = ref<Id>('')
const arrivalEditVersion = ref(0)
const arrivalSaving = ref(false)
interface ArrivalItemRow {
  requestLineId: Id
  executionItemId?: Id
  itemId: Id
  itemCode: string
  itemName: string
  unitCode: string
  /** 请购量，仅做录入参考上限展示，服务端另校验 */
  requestedQty: string
  arrivedQty: string
  lotNo: string
}
const arrivalForm = reactive<{
  executionId: Id
  arrivalDate: string
  deliveryAddressSnapshot: string
  receiverDeptId: Id
  deliveryLocationId: Id
  attachmentRefs: string
  remark: string
  items: ArrivalItemRow[]
}>({
  executionId: '',
  arrivalDate: '',
  deliveryAddressSnapshot: '',
  receiverDeptId: '',
  deliveryLocationId: '',
  attachmentRefs: '',
  remark: '',
  items: []
})

const executionOptions = ref<SupplyPurchaseExecution[]>([])
const executionLoading = ref(false)
const arrivalItemsLoading = ref(false)
let executionSearchSeq = 0
let executionItemsSeq = 0

async function searchExecutions(keyword: string) {
  if (companyKey.value === '' || !checkPermi([PERM.executionList])) return
  const seq = ++executionSearchSeq
  executionLoading.value = true
  try {
    const page = await listExecutions({
      pageNum: 1,
      pageSize: 20,
      companyId: companyKey.value,
      status: 'CONFIRMED',
      keyword: keyword || undefined
    })
    if (seq !== executionSearchSeq) return
    executionOptions.value = page.rows
  } catch (error) {
    if (seq !== executionSearchSeq) return
    executionOptions.value = []
    ElMessage.error(failText(error, '采购执行单查询失败'))
  } finally {
    if (seq === executionSearchSeq) executionLoading.value = false
  }
}

/** 明细整组覆盖：物品/单位快照由服务端按请购明细回填，前端只带出 requestLineId 与实到量 */
async function onExecutionChange(executionId: Id) {
  if (executionId === '') {
    arrivalForm.items = []
    return
  }
  const seq = ++executionItemsSeq
  arrivalItemsLoading.value = true
  try {
    const detail = await getExecution(executionId, companyKey.value)
    if (seq !== executionItemsSeq) return
    arrivalForm.items = (detail.items ?? []).map((item) => ({
      requestLineId: item.requestLineId ?? '',
      executionItemId: item.id,
      itemId: item.itemId ?? '',
      itemCode: item.itemCodeSnapshot ?? '',
      itemName: item.itemNameSnapshot ?? '',
      unitCode: item.unitCode ?? '',
      requestedQty: item.purchasedQty ?? '',
      arrivedQty: item.purchasedQty ?? '',
      lotNo: ''
    }))
    if (arrivalForm.items.length === 0) {
      ElMessage.warning('该执行单没有可登记的明细行')
    }
  } catch (error) {
    if (seq !== executionItemsSeq) return
    ElMessage.error(failText(error, '执行单明细加载失败'))
  } finally {
    if (seq === executionItemsSeq) arrivalItemsLoading.value = false
  }
}

function openArrivalCreate() {
  arrivalEditMode.value = 'create'
  arrivalEditId.value = ''
  arrivalEditVersion.value = 0
  Object.assign(arrivalForm, {
    executionId: '',
    arrivalDate: '',
    deliveryAddressSnapshot: '',
    receiverDeptId: '',
    deliveryLocationId: '',
    attachmentRefs: '',
    remark: '',
    items: []
  })
  arrivalEditVisible.value = true
  void searchExecutions('')
}

async function openArrivalEdit(id: Id) {
  try {
    const detail = await getArrival(id, companyKey.value)
    arrivalEditMode.value = 'edit'
    arrivalEditId.value = detail.id
    arrivalEditVersion.value = detail.version ?? 0
    Object.assign(arrivalForm, {
      executionId: detail.executionId ?? '',
      arrivalDate: (detail.arrivalDate ?? '').slice(0, 10),
      deliveryAddressSnapshot: detail.deliveryAddress ?? '',
      receiverDeptId: detail.receiverDeptId ?? '',
      deliveryLocationId: detail.deliveryLocationId ?? '',
      attachmentRefs: detail.attachmentRefs ?? '',
      remark: detail.remark ?? '',
      items: (detail.items ?? []).map((item) => ({
        requestLineId: item.requestLineId ?? '',
        executionItemId: item.executionItemId,
        itemId: item.itemId ?? '',
        itemCode: item.itemCode ?? '',
        itemName: item.itemName ?? '',
        unitCode: item.unitCode ?? '',
        requestedQty: '',
        arrivedQty: item.arrivedQty ?? '',
        lotNo: item.lotNo ?? ''
      }))
    })
    arrivalEditVisible.value = true
    void searchExecutions('')
  } catch (error) {
    ElMessage.error(failText(error, '到货登记加载失败'))
  }
}

function removeArrivalItem(index: number) {
  arrivalForm.items.splice(index, 1)
}

async function saveArrival() {
  if (arrivalForm.executionId === '') {
    ElMessage.warning('请选择已确认的采购执行单')
    return
  }
  if (arrivalForm.items.length === 0) {
    ElMessage.warning('请至少录入一条到货明细')
    return
  }
  if (arrivalForm.items.some((item: ArrivalItemRow) => item.requestLineId === '' || item.itemId === '')) {
    ElMessage.warning('每行明细须带出请购明细与物品，请重新选择执行单或移除空行')
    return
  }
  if (arrivalForm.items.some((item: ArrivalItemRow) => !isPositiveQty(item.arrivedQty))) {
    ElMessage.warning('每行实到数量须为大于 0 的数字，最多 6 位小数')
    return
  }
  const attachmentRefs = arrivalForm.attachmentRefs.trim()
  if (attachmentRefs !== '' && !isJsonArrayOrObject(attachmentRefs)) {
    ElMessage.warning('附件引用需为 JSON 数组或对象（后端按 JSON 校验）')
    return
  }
  const payload: ArrivalUpsertPayload = {
    companyId: companyKey.value,
    executionId: arrivalForm.executionId,
    arrivalDate: arrivalForm.arrivalDate || undefined,
    receiverDeptId: arrivalForm.receiverDeptId || undefined,
    deliveryLocationId: arrivalForm.deliveryLocationId || undefined,
    deliveryAddressSnapshot: arrivalForm.deliveryAddressSnapshot.trim() || undefined,
    attachmentRefs: arrivalForm.attachmentRefs.trim() || undefined,
    remark: arrivalForm.remark.trim() || undefined,
    items: arrivalForm.items.map((item: ArrivalItemRow) => ({
      requestLineId: item.requestLineId,
      executionItemId: item.executionItemId || undefined,
      itemId: item.itemId,
      unitCode: item.unitCode || undefined,
      arrivedQty: item.arrivedQty.trim(),
      lotNo: item.lotNo.trim() || undefined
    }))
  }
  arrivalSaving.value = true
  try {
    if (arrivalEditMode.value === 'create') {
      await createArrival(payload)
      ElMessage.success('到货登记已保存')
    } else {
      await updateArrival(arrivalEditId.value, { ...payload, id: arrivalEditId.value, version: arrivalEditVersion.value })
      ElMessage.success('到货登记已更新')
    }
    arrivalEditVisible.value = false
    await loadArrivals()
  } catch (error) {
    if (isArrivalVersionConflict(error)) {
      ElMessage.warning(CONFLICT_HINT)
      arrivalEditVisible.value = false
      await loadArrivals()
      return
    }
    ElMessage.error(failText(error, '保存失败，请刷新后重试'))
  } finally {
    arrivalSaving.value = false
  }
}

const arrivalDetailVisible = ref(false)
const arrivalDetail = ref<SupplyArrival | null>(null)

async function openArrivalDetail(id: Id) {
  try {
    arrivalDetail.value = await getArrival(id, companyKey.value)
    arrivalDetailVisible.value = true
  } catch (error) {
    ElMessage.error(failText(error, '到货登记详情加载失败'))
  }
}

// ---------------------------------------------------------------- 验收列表

const acceptanceLoading = ref(false)
const acceptanceRows = ref<SupplyAcceptance[]>([])
const acceptanceTotal = ref(0)
const acceptanceQuery = reactive<AcceptanceQueryForm>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: undefined,
  inboundStatus: undefined,
  arrivalId: undefined
})
const acceptanceDateRange = ref<[string, string] | null>(null)
const acceptanceActions = ref<Record<Id, AcceptanceActionCode[]>>({})
let acceptanceActionsSeq = 0

async function loadAcceptanceActions(rows: SupplyAcceptance[]) {
  const seq = ++acceptanceActionsSeq
  const companyId = companyKey.value
  const next: Record<Id, AcceptanceActionCode[]> = {}
  for (const row of rows) {
    try {
      next[row.id] = await getAcceptanceActions(row.id, companyId)
    } catch {
      next[row.id] = []
    }
  }
  if (seq !== acceptanceActionsSeq) return
  acceptanceActions.value = next
}

async function loadAcceptances() {
  if (companyKey.value === '' || !checkPermi([PERM.acceptanceList])) return
  acceptanceLoading.value = true
  try {
    const page = await listAcceptances({
      ...acceptanceQuery,
      companyId: companyKey.value,
      receiptDateFrom: acceptanceDateRange.value?.[0],
      receiptDateTo: acceptanceDateRange.value?.[1]
    })
    acceptanceRows.value = page.rows
    acceptanceTotal.value = page.total
    await loadAcceptanceActions(page.rows)
  } catch (error) {
    ElMessage.error(failText(error, '验收单查询失败'))
  } finally {
    acceptanceLoading.value = false
  }
}

function canAcceptance(row: SupplyAcceptance, code: AcceptanceActionCode): boolean {
  return (acceptanceActions.value[row.id] ?? []).includes(code)
    && checkPermi([ACCEPTANCE_ACTION_PERMISSIONS[code]])
}

async function runAcceptanceAction(row: SupplyAcceptance, code: AcceptanceActionCode) {
  if (actionBusy.value !== '') return
  actionBusy.value = `acceptance:${row.id}:${code}`
  const companyId = companyKey.value
  try {
    if (code === 'EDIT') {
      await openAcceptanceEdit(row.id)
      return
    }
    if (code === 'INBOUND') {
      activeTab.value = 'inbound'
      inboundFilterArrivalId.value = row.arrivalId ?? ''
      loadedTabs.add('inbound')
      await Promise.all([loadInboundable(), loadInbounds()])
      ElMessage.info('已切到入库确认：请在「可入库验收单」中生成入库单')
      return
    }
    if (code === 'SUBMIT') {
      await ElMessageBox.confirm(
        `提交验收单 ${row.receiptNo}？提交后由其他复核人给出结论（验收人不能自审）。`,
        '提交确认'
      )
      await submitAcceptance(row.id, { companyId, version: row.version ?? 0 })
    } else if (code === 'REVIEW') {
      const { value } = await ElMessageBox.prompt(
        `复核通过 ${row.receiptNo}，验收意见必填（通过后回写到货与请购数量链）`,
        '复核通过',
        {
          inputType: 'textarea',
          inputPlaceholder: '验收意见',
          inputValidator: (text: string) => (text && text.trim() ? true : '请填写验收意见')
        }
      )
      await reviewAcceptance(row.id, { companyId, version: row.version ?? 0, comment: value.trim() })
    } else if (code === 'REJECT') {
      const { value } = await ElMessageBox.prompt(
        `驳回 ${row.receiptNo}，驳回原因必填；驳回后到货可重新验收`,
        '驳回',
        {
          inputType: 'textarea',
          inputValidator: (text: string) => (text && text.trim() ? true : '请填写驳回原因')
        }
      )
      await rejectAcceptance(row.id, { companyId, version: row.version ?? 0, reason: value.trim() })
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(
        `作废草稿验收单 ${row.receiptNo}，作废原因必填（已提交的单据请走复核驳回）`,
        '作废确认',
        { inputValidator: (text: string) => (text && text.trim() ? true : '请填写作废原因') }
      )
      await cancelAcceptance(row.id, { companyId, version: row.version ?? 0, reason: value.trim() })
    }
    ElMessage.success('操作成功')
    // 复核通过会回写到货累计量：让到货页签下次切入时重新拉取
    loadedTabs.delete('arrival')
    await loadAcceptances()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isAcceptanceVersionConflict(error)) {
      ElMessage.warning(CONFLICT_HINT)
      await loadAcceptances()
      return
    }
    ElMessage.error(failText(error, '操作失败，已刷新列表'))
    await loadAcceptances()
  } finally {
    actionBusy.value = ''
  }
}

// ---------------------------------------------------------------- 验收新建/编辑

const acceptanceEditVisible = ref(false)
const acceptanceEditMode = ref<'create' | 'edit'>('create')
const acceptanceEditId = ref<Id>('')
const acceptanceEditVersion = ref(0)
const acceptanceSaving = ref(false)
const candidateLoading = ref(false)
const candidateRows = ref<SupplyArrival[]>([])
let candidateSeq = 0

interface AcceptanceLineRow {
  arrivalItemId: Id
  itemCode: string
  itemName: string
  unitCode: string
  /** 该到货明细的待验量（只读展示 + 未验量上限提示） */
  uninspectedQty: string
  receivedQty: string
  qualifiedQty: string
  unqualifiedQty: string
  lotNo: string
  qualityResult: string
  disposition: string
  unitPrice: string
  remark: string
}

const acceptanceForm = reactive<{
  arrivalId: Id
  arrivalNo: string
  receiptDate: string
  receiptType: string
  receiverDeptId: Id
  remark: string
  lines: AcceptanceLineRow[]
}>({
  arrivalId: '',
  arrivalNo: '',
  receiptDate: '',
  receiptType: 'WAREHOUSE',
  receiverDeptId: '',
  remark: '',
  lines: []
})

/** 仍有未验量的到货登记（后端 EXISTS 过滤，页面不再筛状态） */
async function loadCandidates(arrivalId?: Id) {
  if (companyKey.value === '' || !checkPermi([PERM.arrivalList])) return
  const seq = ++candidateSeq
  candidateLoading.value = true
  try {
    const rows = await listAcceptanceCandidates({ companyId: companyKey.value, limit: 50 })
    if (seq !== candidateSeq) return
    candidateRows.value = rows
    if (arrivalId) {
      const hit = rows.find((row) => row.id === arrivalId)
      if (!hit) {
        candidateRows.value = [await getArrival(arrivalId, companyKey.value), ...rows]
      }
    }
  } catch (error) {
    if (seq !== candidateSeq) return
    candidateRows.value = []
    ElMessage.error(failText(error, '可验收到货单查询失败'))
  } finally {
    if (seq === candidateSeq) candidateLoading.value = false
  }
}

function applyCandidate(arrival?: SupplyArrival) {
  if (!arrival) {
    acceptanceForm.lines = []
    acceptanceForm.arrivalNo = ''
    return
  }
  acceptanceForm.arrivalNo = arrival.arrivalNo
  acceptanceForm.receiptType = arrival.status === 'PARTIAL_ACCEPTED' ? 'MIXED' : 'WAREHOUSE'
  acceptanceForm.receiverDeptId = arrival.receiverDeptId ?? ''
  acceptanceForm.lines = (arrival.items ?? [])
    .map((item) => ({ ...item, pending: item.uninspectedQty || item.arrivedQty || '' }))
    .filter((item) => isPositiveQty(item.pending))
    .map((item) => ({
      arrivalItemId: item.id,
      itemCode: item.itemCode ?? '',
      itemName: item.itemName ?? '',
      unitCode: item.unitCode ?? '',
      uninspectedQty: item.pending,
      receivedQty: item.pending,
      qualifiedQty: item.pending,
      unqualifiedQty: '0',
      lotNo: item.lotNo ?? '',
      qualityResult: 'QUALIFIED',
      disposition: 'WAREHOUSE',
      unitPrice: '',
      remark: ''
    }))
}

async function onCandidateChange(arrivalId: Id) {
  acceptanceForm.arrivalId = arrivalId
  const cached = candidateRows.value.find((row: SupplyArrival) => row.id === arrivalId)
  if (cached) {
    applyCandidate(cached)
    return
  }
  if (arrivalId === '') {
    applyCandidate(undefined)
    return
  }
  try {
    applyCandidate(await getArrival(arrivalId, companyKey.value))
  } catch (error) {
    ElMessage.error(failText(error, '到货明细加载失败'))
  }
}

/** 合格 + 不合格 联动实收；不等式由服务端裁决，页面只拦明显不等 */
function syncReceived(line: AcceptanceLineRow) {
  const sum = addQty(line.qualifiedQty, line.unqualifiedQty)
  if (sum !== null) {
    line.receivedQty = sum
  }
}

/** 实收超过待验量（ACC-X04 前置提示，最终以服务端裁决为准） */
function isOverUninspected(line: AcceptanceLineRow): boolean {
  const remain = subQty(line.uninspectedQty, line.receivedQty)
  const scaled = toScaled(remain)
  return scaled !== null && scaled < 0n
}

async function openAcceptanceCreate(prefillArrivalId?: Id) {
  acceptanceEditMode.value = 'create'
  acceptanceEditId.value = ''
  acceptanceEditVersion.value = 0
  Object.assign(acceptanceForm, {
    arrivalId: prefillArrivalId ?? '',
    arrivalNo: '',
    receiptDate: '',
    receiptType: 'WAREHOUSE',
    receiverDeptId: '',
    remark: '',
    lines: []
  })
  acceptanceEditVisible.value = true
  await loadCandidates(prefillArrivalId)
  if (prefillArrivalId) {
    await onCandidateChange(prefillArrivalId)
  }
}

async function openAcceptanceEdit(id: Id) {
  try {
    const detail = await getAcceptance(id, companyKey.value)
    acceptanceEditMode.value = 'edit'
    acceptanceEditId.value = detail.id
    acceptanceEditVersion.value = detail.version ?? 0
    acceptanceEditVisible.value = true
    void loadCandidates(detail.arrivalId)
    Object.assign(acceptanceForm, {
      arrivalId: detail.arrivalId ?? '',
      arrivalNo: detail.arrivalNo ?? '',
      receiptDate: (detail.receiptDate ?? '').slice(0, 10),
      receiptType: detail.receiptType ?? 'WAREHOUSE',
      receiverDeptId: '',
      remark: detail.remark ?? '',
      lines: (detail.lines ?? []).map((line) => ({
        arrivalItemId: line.arrivalItemId ?? '',
        itemCode: line.itemCode ?? '',
        itemName: line.itemName ?? '',
        unitCode: line.unitCode ?? '',
        uninspectedQty: line.receivedQty ?? '',
        receivedQty: line.receivedQty ?? '',
        qualifiedQty: line.qualifiedQty ?? '',
        unqualifiedQty: line.unqualifiedQty ?? '',
        lotNo: line.lotNo ?? '',
        qualityResult: line.qualityResult ?? 'QUALIFIED',
        disposition: line.disposition === 'REJECTED' ? 'WAREHOUSE' : (line.disposition ?? 'WAREHOUSE'),
        unitPrice: line.unitPrice ?? '',
        remark: line.remark ?? ''
      }))
    })
  } catch (error) {
    ElMessage.error(failText(error, '验收单加载失败'))
  }
}

function removeAcceptanceLine(index: number) {
  acceptanceForm.lines.splice(index, 1)
}

async function saveAcceptance() {
  if (acceptanceForm.arrivalId === '') {
    ElMessage.warning('请选择来源到货登记')
    return
  }
  if (acceptanceForm.lines.length === 0) {
    ElMessage.warning('该到货单没有待验明细，或请重新选择来源到货登记')
    return
  }
  for (const line of acceptanceForm.lines) {
    if (!isNonNegativeQty(line.qualifiedQty) || !isNonNegativeQty(line.unqualifiedQty)) {
      ElMessage.warning(`${line.itemName || '明细行'}：合格量与不合格量须为非负数字`)
      return
    }
    const sum = addQty(line.qualifiedQty, line.unqualifiedQty)
    const received = toScaled(line.receivedQty)
    const expected = toScaled(sum ?? '')
    if (received === null || expected === null || received !== expected) {
      ElMessage.warning(`${line.itemName || '明细行'}：实收数量须等于合格数量加不合格数量`)
      return
    }
    const limit = toScaled(line.uninspectedQty)
    if (limit !== null && received > limit) {
      ElMessage.warning(`${line.itemName || '明细行'}：实收 ${line.receivedQty} 超过待验量 ${line.uninspectedQty}`)
      return
    }
  }
  const lines: AcceptanceLineInput[] = acceptanceForm.lines.map((line: AcceptanceLineRow) => ({
    arrivalItemId: line.arrivalItemId,
    receivedQty: line.receivedQty.trim(),
    qualifiedQty: line.qualifiedQty.trim() || '0',
    unqualifiedQty: line.unqualifiedQty.trim() || '0',
    lotNo: line.lotNo.trim() || undefined,
    qualityResult: (line.qualityResult || undefined) as AcceptanceLineInput['qualityResult'],
    disposition: (line.disposition || undefined) as AcceptanceLineInput['disposition'],
    unitPrice: line.unitPrice.trim() || undefined,
    remark: line.remark.trim() || undefined
  }))
  const payload: AcceptanceUpsertPayload = {
    companyId: companyKey.value,
    arrivalId: acceptanceForm.arrivalId,
    receiptDate: acceptanceForm.receiptDate || undefined,
    receiptType: acceptanceForm.receiptType as AcceptanceUpsertPayload['receiptType'],
    receiverDeptId: acceptanceForm.receiverDeptId || undefined,
    remark: acceptanceForm.remark.trim() || undefined,
    lines
  }
  acceptanceSaving.value = true
  try {
    if (acceptanceEditMode.value === 'create') {
      await createAcceptance(payload)
      ElMessage.success('验收单已保存（草稿）')
    } else {
      await updateAcceptance(acceptanceEditId.value, {
        ...payload,
        id: acceptanceEditId.value,
        version: acceptanceEditVersion.value
      })
      ElMessage.success('验收单已更新')
    }
    acceptanceEditVisible.value = false
    await Promise.all([loadAcceptances(), loadArrivals()])
  } catch (error) {
    if (isAcceptanceVersionConflict(error)) {
      ElMessage.warning(CONFLICT_HINT)
      acceptanceEditVisible.value = false
      await loadAcceptances()
      return
    }
    ElMessage.error(failText(error, '保存失败，请刷新后重试'))
  } finally {
    acceptanceSaving.value = false
  }
}

const acceptanceDetailVisible = ref(false)
const acceptanceDetail = ref<SupplyAcceptance | null>(null)

async function openAcceptanceDetail(id: Id) {
  try {
    acceptanceDetail.value = await getAcceptance(id, companyKey.value)
    acceptanceDetailVisible.value = true
  } catch (error) {
    ElMessage.error(failText(error, '验收单详情加载失败'))
  }
}

// ---------------------------------------------------------------- 待入库（可入库验收单）

const inboundableLoading = ref(false)
const inboundableRows = ref<SupplyAcceptance[]>([])
const inboundFilterArrivalId = ref<Id>('')
const inboundFilterReceiptId = ref<Id>('')
let inboundableSeq = 0

async function loadInboundable() {
  if (companyKey.value === '' || !checkPermi([PERM.acceptanceInbound])) {
    inboundableRows.value = []
    return
  }
  const seq = ++inboundableSeq
  inboundableLoading.value = true
  try {
    const rows = await listInboundableAcceptances({
      companyId: companyKey.value,
      arrivalId: inboundFilterArrivalId.value || undefined,
      limit: 50
    })
    if (seq !== inboundableSeq) return
    inboundableRows.value = rows
  } catch (error) {
    if (seq !== inboundableSeq) return
    inboundableRows.value = []
    ElMessage.error(failText(error, '可入库验收单查询失败'))
  } finally {
    if (seq === inboundableSeq) inboundableLoading.value = false
  }
}

/** 建单不传 lines：整单可入库量一次入完，服务端按验收明细派生 */
async function createInboundFrom(receiptId: Id, receiptNo?: string) {
  if (actionBusy.value !== '') return
  actionBusy.value = `inbound:create:${receiptId}`
  try {
    await ElMessageBox.confirm(
      `按验收单 ${receiptNo ?? receiptId} 的可入库量生成入库草稿？草稿需提交后由他人确认过账（提交人 ≠ 确认人）。`,
      '生成入库单'
    )
    const id = await createStockInbound({ companyId: companyKey.value, receiptId })
    ElMessage.success(`入库单已生成（草稿 ${id}）`)
    inboundFilterReceiptId.value = ''
    inboundFilterArrivalId.value = ''
    await Promise.all([loadInbounds(), loadInboundable()])
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(failText(error, '生成入库单失败，请刷新后重试'))
    await Promise.all([loadInbounds(), loadInboundable()])
  } finally {
    actionBusy.value = ''
  }
}

// ---------------------------------------------------------------- 入库单

const inboundLoading = ref(false)
const inboundRows = ref<StockInbound[]>([])
const inboundTotal = ref(0)
const inboundQuery = reactive<InboundQueryForm>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: undefined,
  reviewStatus: undefined
})
const inboundDateRange = ref<[string, string] | null>(null)
const inboundActions = ref<Record<Id, StockInboundActionCode[]>>({})
let inboundActionsSeq = 0

async function loadInboundActions(rows: StockInbound[]) {
  const seq = ++inboundActionsSeq
  const companyId = companyKey.value
  const next: Record<Id, StockInboundActionCode[]> = {}
  for (const row of rows) {
    try {
      next[row.id] = await getStockInboundActions(row.id, companyId)
    } catch {
      next[row.id] = []
    }
  }
  if (seq !== inboundActionsSeq) return
  inboundActions.value = next
}

async function loadInbounds() {
  if (companyKey.value === '' || !checkPermi([PERM.stockList])) return
  inboundLoading.value = true
  try {
    const page = await listStockInbounds({
      ...inboundQuery,
      companyId: companyKey.value,
      receiptId: inboundFilterReceiptId.value || undefined,
      inboundDateFrom: inboundDateRange.value?.[0],
      inboundDateTo: inboundDateRange.value?.[1]
    })
    inboundRows.value = page.rows
    inboundTotal.value = page.total
    await loadInboundActions(page.rows)
  } catch (error) {
    ElMessage.error(failText(error, '入库单查询失败'))
  } finally {
    inboundLoading.value = false
  }
}

function canInbound(row: StockInbound, code: StockInboundActionCode): boolean {
  return (inboundActions.value[row.id] ?? []).includes(code) && checkPermi([INBOUND_ACTION_PERMISSIONS[code]])
}

async function runInboundAction(row: StockInbound, code: StockInboundActionCode) {
  if (actionBusy.value !== '') return
  actionBusy.value = `inbound:${row.id}:${code}`
  const companyId = companyKey.value
  try {
    if (code === 'SUBMIT') {
      await ElMessageBox.confirm(
        `提交入库单 ${row.inboundNo}？提交后库存尚未生效，需他人确认过账。`,
        '提交确认'
      )
      await submitStockInbound(row.id, { companyId, version: row.version ?? 0 })
    } else if (code === 'CONFIRM') {
      const { value } = await ElMessageBox.prompt(
        `确认 ${row.inboundNo} 将同事务写库存余额与流水（不可在此页冲销），备注可空`,
        '确认过账',
        { inputType: 'textarea', inputPlaceholder: '确认备注（可空）' }
      )
      await confirmStockInbound(row.id, { companyId, version: row.version ?? 0, remark: value?.trim() || undefined })
    } else if (code === 'REJECT') {
      const { value } = await ElMessageBox.prompt(
        `退回 ${row.inboundNo}，退回原因必填；单据回到草稿可修改后重新提交`,
        '退回修改',
        { inputValidator: (text: string) => (text && text.trim() ? true : '请填写退回原因') }
      )
      await rejectStockInbound(row.id, { companyId, version: row.version ?? 0, reason: value.trim() })
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(
        `取消未过账入库单 ${row.inboundNo}，取消原因必填`,
        '取消单据',
        { inputValidator: (text: string) => (text && text.trim() ? true : '请填写取消原因') }
      )
      await cancelStockInbound(row.id, { companyId, version: row.version ?? 0, reason: value.trim() })
    }
    ElMessage.success('操作成功')
    loadedTabs.delete('arrival')
    await Promise.all([loadInbounds(), loadInboundable(), loadAcceptances()])
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isInboundVersionConflict(error)) {
      ElMessage.warning(CONFLICT_HINT)
      await Promise.all([loadInbounds(), loadInboundable()])
      return
    }
    ElMessage.error(failText(error, '操作失败，已刷新列表'))
    await Promise.all([loadInbounds(), loadInboundable()])
  } finally {
    actionBusy.value = ''
  }
}

const inboundDetailVisible = ref(false)
const inboundDetail = ref<StockInbound | null>(null)

async function openInboundDetail(id: Id) {
  try {
    inboundDetail.value = await getStockInbound(id, companyKey.value)
    inboundDetailVisible.value = true
  } catch (error) {
    ElMessage.error(failText(error, '入库单详情加载失败'))
  }
}

// ---------------------------------------------------------------- 页签/公司切换

const loadedTabs = new Set<string>()

function reloadActiveTab(force = false) {
  if (companyKey.value === '') return
  if (!force && loadedTabs.has(activeTab.value)) return
  loadedTabs.add(activeTab.value)
  if (activeTab.value === 'arrival') {
    void loadArrivals()
  } else if (activeTab.value === 'acceptance') {
    void loadAcceptances()
  } else {
    void loadInbounds()
    void loadInboundable()
  }
}

watch(activeTab, () => reloadActiveTab())

watch(companyKey, (value: string) => {
  if (value === '') return
  loadedTabs.clear()
  arrivalQuery.pageNum = 1
  acceptanceQuery.pageNum = 1
  inboundQuery.pageNum = 1
  inboundFilterArrivalId.value = ''
  inboundFilterReceiptId.value = ''
  reloadActiveTab(true)
})
</script>

<template>
  <div class="app-container purchase-acceptance">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="到货登记与验收是两条独立事实：到货只记录实到量与凭证，验收给出合格/不合格结论，复核通过后才能生成入库单，入库确认（过账）须由提交人以外的人执行。"
      style="margin-bottom: 12px"
    />
    <el-tabs v-model="activeTab">
      <!-- ------------------------------------------------ 到货登记 -->
      <el-tab-pane label="到货登记" name="arrival">
        <el-form :inline="true" @submit.prevent>
          <el-form-item label="状态">
            <el-select v-model="arrivalQuery.status" clearable placeholder="全部" style="width: 140px">
              <el-option
                v-for="(label, value) in ARRIVAL_STATUS_LABELS"
                :key="value"
                :label="label"
                :value="value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="关键词">
            <el-input v-model="arrivalQuery.keyword" clearable placeholder="到货单号" style="width: 180px" />
          </el-form-item>
          <el-form-item label="采购任务">
            <el-input v-model="arrivalQuery.taskId" clearable placeholder="任务ID（选填）" style="width: 160px" />
          </el-form-item>
          <el-form-item label="到货日期">
            <el-date-picker
              v-model="arrivalDateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              start-placeholder="开始"
              end-placeholder="结束"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="arrivalQuery.pageNum = 1; loadArrivals()">查询</el-button>
            <el-button v-if="checkPermi([PERM.arrivalEdit])" type="success" @click="openArrivalCreate">
              新增到货登记
            </el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="arrivalLoading" :data="arrivalRows" border>
          <el-table-column prop="arrivalNo" label="到货单号" width="170" />
          <el-table-column label="到货时间" width="170">
            <template #default="{ row }">{{ formatDateTime(row.arrivalDate) }}</template>
          </el-table-column>
          <el-table-column prop="supplierName" label="供应商" min-width="140" show-overflow-tooltip />
          <el-table-column prop="deliveryAddress" label="收货地址" min-width="150" show-overflow-tooltip />
          <el-table-column prop="arrivedQtyTotal" label="实到合计" width="110" />
          <el-table-column prop="acceptedQtyTotal" label="已验合格" width="110" />
          <el-table-column prop="status" label="状态" width="110">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.status)">
                {{ ARRIVAL_STATUS_LABELS[row.status as keyof typeof ARRIVAL_STATUS_LABELS] || row.status }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="登记时间" width="170">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" min-width="280" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="checkPermi([PERM.arrivalQuery])"
                link
                type="primary"
                :disabled="actionBusy !== ''"
                @click="openArrivalDetail(row.id)"
              >
                详情
              </el-button>
              <el-button
                v-for="code in (arrivalActions[row.id] || [])"
                :key="code"
                link
                type="primary"
                :disabled="actionBusy !== ''"
                v-show="canArrival(row, code)"
                @click="runArrivalAction(row, code)"
              >
                {{ ARRIVAL_ACTION_LABELS[code as ArrivalActionCode] || code }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          v-model:current-page="arrivalQuery.pageNum"
          v-model:page-size="arrivalQuery.pageSize"
          :total="arrivalTotal"
          layout="total, sizes, prev, pager, next"
          style="margin-top: 12px"
          @current-change="loadArrivals"
          @size-change="arrivalQuery.pageNum = 1; loadArrivals()"
        />
      </el-tab-pane>

      <!-- ------------------------------------------------ 验收 -->
      <el-tab-pane label="验收" name="acceptance">
        <el-form :inline="true" @submit.prevent>
          <el-form-item label="状态">
            <el-select v-model="acceptanceQuery.status" clearable placeholder="全部" style="width: 130px">
              <el-option
                v-for="(label, value) in ACCEPTANCE_STATUS_LABELS"
                :key="value"
                :label="label"
                :value="value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="入库维度">
            <el-select v-model="acceptanceQuery.inboundStatus" clearable placeholder="全部" style="width: 130px">
              <el-option
                v-for="(label, value) in ACCEPTANCE_INBOUND_STATUS_LABELS"
                :key="value"
                :label="label"
                :value="value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="关键词">
            <el-input v-model="acceptanceQuery.keyword" clearable placeholder="验收单号" style="width: 170px" />
          </el-form-item>
          <el-form-item label="验收日期">
            <el-date-picker
              v-model="acceptanceDateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              start-placeholder="开始"
              end-placeholder="结束"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="acceptanceQuery.pageNum = 1; loadAcceptances()">查询</el-button>
            <el-button v-if="checkPermi([PERM.acceptanceAdd])" type="success" @click="openAcceptanceCreate()">
              新增验收单
            </el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="acceptanceLoading" :data="acceptanceRows" border>
          <el-table-column prop="receiptNo" label="验收单号" width="170" />
          <el-table-column prop="arrivalNo" label="来源到货" width="160" />
          <el-table-column label="验收日期" width="120">
            <template #default="{ row }">{{ formatDateTime(row.receiptDate).slice(0, 10) }}</template>
          </el-table-column>
          <el-table-column prop="totalQty" label="实收" width="90" />
          <el-table-column prop="acceptedQty" label="合格" width="90" />
          <el-table-column prop="rejectedQty" label="不合格" width="90" />
          <el-table-column prop="status" label="审核状态" width="110">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.status)">
                {{ ACCEPTANCE_STATUS_LABELS[row.status as keyof typeof ACCEPTANCE_STATUS_LABELS] || row.status }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="inboundStatus" label="入库状态" width="110">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.inboundStatus)" effect="plain">
                {{
                  ACCEPTANCE_INBOUND_STATUS_LABELS[
                    (row.inboundStatus || 'NOT_INBOUND') as keyof typeof ACCEPTANCE_INBOUND_STATUS_LABELS
                  ] || row.inboundStatus
                }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="reviewResult" label="复核结论" width="100" />
          <el-table-column label="操作" min-width="280" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="checkPermi([PERM.acceptanceQuery])"
                link
                type="primary"
                :disabled="actionBusy !== ''"
                @click="openAcceptanceDetail(row.id)"
              >
                详情
              </el-button>
              <el-button
                v-for="code in (acceptanceActions[row.id] || [])"
                :key="code"
                link
                type="primary"
                :disabled="actionBusy !== ''"
                v-show="canAcceptance(row, code)"
                @click="runAcceptanceAction(row, code)"
              >
                {{ ACCEPTANCE_ACTION_LABELS[code as AcceptanceActionCode] || code }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          v-model:current-page="acceptanceQuery.pageNum"
          v-model:page-size="acceptanceQuery.pageSize"
          :total="acceptanceTotal"
          layout="total, sizes, prev, pager, next"
          style="margin-top: 12px"
          @current-change="loadAcceptances"
          @size-change="acceptanceQuery.pageNum = 1; loadAcceptances()"
        />
      </el-tab-pane>

      <!-- ------------------------------------------------ 入库确认 -->
      <el-tab-pane label="入库确认" name="inbound">
        <div class="pa__section-title">可入库验收单（复核通过且入库未完成）</div>
        <el-form :inline="true" @submit.prevent>
          <el-form-item label="来源到货">
            <el-input v-model="inboundFilterArrivalId" clearable placeholder="到货登记ID（选填）" style="width: 190px" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="loadInboundable()">查询</el-button>
          </el-form-item>
        </el-form>
        <el-table v-loading="inboundableLoading" :data="inboundableRows" border size="small">
          <el-table-column prop="receiptNo" label="验收单号" width="170" />
          <el-table-column prop="arrivalNo" label="来源到货" width="160" />
          <el-table-column prop="acceptedQty" label="合格量" width="100" />
          <el-table-column prop="inboundStatus" label="入库状态" width="110">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.inboundStatus)" effect="plain">
                {{
                  ACCEPTANCE_INBOUND_STATUS_LABELS[
                    (row.inboundStatus || 'NOT_INBOUND') as keyof typeof ACCEPTANCE_INBOUND_STATUS_LABELS
                  ] || row.inboundStatus
                }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="可入库明细" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">
              <span v-if="!(row.lines || []).length">—</span>
              <span v-for="line in row.lines || []" :key="line.id" class="pa__line-chip">
                {{ line.itemName || line.itemCode }} 可入 {{ line.inboundableQty ?? line.qualifiedQty ?? '0' }}{{ line.unitCode || '' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="160" fixed="right">
            <template #default="{ row }">
              <el-button
                link
                type="primary"
                :disabled="actionBusy !== '' || !checkPermi([PERM.stockInbound])"
                @click="createInboundFrom(row.id, row.receiptNo)"
              >
                生成入库单
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="pa__section-title" style="margin-top: 18px">入库单</div>
        <el-form :inline="true" @submit.prevent>
          <el-form-item label="业务状态">
            <el-select v-model="inboundQuery.status" clearable placeholder="全部" style="width: 130px">
              <el-option
                v-for="(label, value) in INBOUND_STATUS_LABELS"
                :key="value"
                :label="label"
                :value="value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="确认维度">
            <el-select v-model="inboundQuery.reviewStatus" clearable placeholder="全部" style="width: 130px">
              <el-option
                v-for="(label, value) in INBOUND_REVIEW_LABELS"
                :key="value"
                :label="label"
                :value="value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="关键词">
            <el-input v-model="inboundQuery.keyword" clearable placeholder="入库单号" style="width: 170px" />
          </el-form-item>
          <el-form-item label="来源验收单">
            <el-input v-model="inboundFilterReceiptId" clearable placeholder="验收单ID（选填）" style="width: 180px" />
          </el-form-item>
          <el-form-item label="入库日期">
            <el-date-picker
              v-model="inboundDateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              start-placeholder="开始"
              end-placeholder="结束"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="inboundQuery.pageNum = 1; loadInbounds()">查询</el-button>
            <el-button v-if="inboundFilterReceiptId" @click="inboundFilterReceiptId = ''; loadInbounds()">
              清除来源过滤
            </el-button>
          </el-form-item>
        </el-form>
        <el-table v-loading="inboundLoading" :data="inboundRows" border>
          <el-table-column prop="inboundNo" label="入库单号" width="170" />
          <el-table-column prop="receiptNo" label="来源验收单" width="160" />
          <el-table-column label="入库日期" width="120">
            <template #default="{ row }">{{ formatDateTime(row.inboundDate).slice(0, 10) }}</template>
          </el-table-column>
          <el-table-column prop="totalQty" label="入库数量" width="110" />
          <el-table-column prop="status" label="业务状态" width="110">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.status)">
                {{ INBOUND_STATUS_LABELS[row.status as keyof typeof INBOUND_STATUS_LABELS] || row.status }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="reviewStatus" label="确认状态" width="110">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.reviewStatus)" effect="plain">
                {{ INBOUND_REVIEW_LABELS[row.reviewStatus as keyof typeof INBOUND_REVIEW_LABELS] || row.reviewStatus }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="operatorId" label="提交人" width="120"><template #default="{ row }"><GadRefLabel kind="person" :value="row.operatorId" :company-id="companyKey" /></template></el-table-column>
          <el-table-column prop="confirmedBy" label="确认人" width="120"><template #default="{ row }"><GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" /></template></el-table-column>
          <el-table-column label="操作" min-width="260" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="checkPermi([PERM.stockQuery])"
                link
                type="primary"
                :disabled="actionBusy !== ''"
                @click="openInboundDetail(row.id)"
              >
                详情
              </el-button>
              <el-button
                v-for="code in (inboundActions[row.id] || [])"
                :key="code"
                link
                type="primary"
                :disabled="actionBusy !== ''"
                v-show="canInbound(row, code)"
                @click="runInboundAction(row, code)"
              >
                {{ INBOUND_ACTION_LABELS[code as StockInboundActionCode] || code }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination
          v-model:current-page="inboundQuery.pageNum"
          v-model:page-size="inboundQuery.pageSize"
          :total="inboundTotal"
          layout="total, sizes, prev, pager, next"
          style="margin-top: 12px"
          @current-change="loadInbounds"
          @size-change="inboundQuery.pageNum = 1; loadInbounds()"
        />
      </el-tab-pane>
    </el-tabs>

    <!-- ------------------------------------------------ 到货登记 新建/编辑 -->
    <el-dialog
      v-model="arrivalEditVisible"
      :title="arrivalEditMode === 'create' ? '新增到货登记' : '编辑到货登记'"
      width="960px"
    >
      <el-form label-width="100px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="采购执行单" required>
              <el-select
                v-model="arrivalForm.executionId"
                filterable
                remote
                clearable
                :remote-method="searchExecutions"
                :loading="executionLoading"
                placeholder="搜索并选择已确认的执行单"
                style="width: 100%"
                @change="onExecutionChange"
              >
                <el-option
                  v-for="row in executionOptions"
                  :key="row.id"
                  :label="`${row.executionNo} ${row.supplierNameSnapshot || ''}`"
                  :value="row.id"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="到货时间">
              <el-date-picker
                v-model="arrivalForm.arrivalDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="缺省取当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="收货地址">
              <el-input v-model="arrivalForm.deliveryAddressSnapshot" maxlength="500" placeholder="收货地址快照" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="收货部门">
              <GadRefInput v-model="arrivalForm.receiverDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择收货部门" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="送货点位">
              <GadRefInput v-model="arrivalForm.deliveryLocationId" kind="location" domain-code="WAREHOUSE" :company-id="companyKey" clearable placeholder="请选择送货点位" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="附件引用">
          <el-input
            v-model="arrivalForm.attachmentRefs"
            type="textarea"
            :rows="2"
            maxlength="2000"
            placeholder='送货单/照片附件引用，JSON 数组字符串，例如 ["gad/file/xxx"]'
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="arrivalForm.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
        <el-form-item label="到货明细" required>
          <el-table v-loading="arrivalItemsLoading" :data="arrivalForm.items" border size="small" empty-text="请先选择执行单">
            <el-table-column label="物品" min-width="200">
              <template #default="{ row }">{{ row.itemCode }} {{ row.itemName }}</template>
            </el-table-column>
            <el-table-column prop="unitCode" label="单位" width="80" />
            <el-table-column label="请购/采购量" width="120">
              <template #default="{ row }">{{ row.requestedQty || '—' }}</template>
            </el-table-column>
            <el-table-column label="实到数量" width="130">
              <template #default="{ row }"><el-input v-model="row.arrivedQty" placeholder=">0" /></template>
            </el-table-column>
            <el-table-column label="批次号" width="140">
              <template #default="{ row }"><el-input v-model="row.lotNo" maxlength="100" placeholder="无批次留空" /></template>
            </el-table-column>
            <el-table-column label="请购明细ID" width="150" show-overflow-tooltip>
              <template #default="{ row }">{{ row.requestLineId || '—' }}</template>
            </el-table-column>
            <el-table-column width="70">
              <template #default="{ $index }">
                <el-button link type="danger" @click="removeArrivalItem($index)">移除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <div class="pa__form-tip">单号、状态、收货人、供应商与数量合计由服务端生成；未到货的行可直接移除（分批到货请另建登记）。</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="arrivalEditVisible = false">取消</el-button>
        <el-button type="primary" :loading="arrivalSaving" @click="saveArrival">保存</el-button>
      </template>
    </el-dialog>

    <!-- ------------------------------------------------ 验收 新建/编辑 -->
    <el-dialog
      v-model="acceptanceEditVisible"
      :title="acceptanceEditMode === 'create' ? '新增验收单' : '编辑验收单（草稿）'"
      width="1080px"
    >
      <el-form label-width="100px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="来源到货" required>
              <el-select
                v-model="acceptanceForm.arrivalId"
                filterable
                clearable
                :loading="candidateLoading"
                placeholder="仅列出仍有未验量的到货登记"
                style="width: 100%"
                @change="onCandidateChange"
              >
                <el-option
                  v-for="row in candidateRows"
                  :key="row.id"
                  :label="`${row.arrivalNo} ${row.supplierName || ''}`"
                  :value="row.id"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="验收日期">
              <el-date-picker
                v-model="acceptanceForm.receiptDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="缺省当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="验收类型">
              <el-select v-model="acceptanceForm.receiptType" style="width: 100%">
                <el-option
                  v-for="option in RECEIPT_TYPE_OPTIONS"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="收货部门">
              <GadRefInput v-model="acceptanceForm.receiverDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择收货部门" />
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="备注">
              <el-input v-model="acceptanceForm.remark" maxlength="500" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="验收明细" required>
          <el-table :data="acceptanceForm.lines" border size="small" empty-text="请选择来源到货登记">
            <el-table-column label="物品" min-width="170">
              <template #default="{ row }">{{ row.itemCode }} {{ row.itemName }}</template>
            </el-table-column>
            <el-table-column prop="unitCode" label="单位" width="70" />
            <el-table-column label="待验量" width="90">
              <template #default="{ row }">{{ row.uninspectedQty || '—' }}</template>
            </el-table-column>
            <el-table-column label="余量" width="90">
              <template #default="{ row }">
                <span :class="{ 'pa__over': isOverUninspected(row) }">
                  {{ subQty(row.uninspectedQty, row.receivedQty) ?? '—' }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="合格数量" width="120">
              <template #default="{ row }">
                <el-input v-model="row.qualifiedQty" @input="syncReceived(row)" />
              </template>
            </el-table-column>
            <el-table-column label="不合格数量" width="120">
              <template #default="{ row }">
                <el-input v-model="row.unqualifiedQty" @input="syncReceived(row)" />
              </template>
            </el-table-column>
            <el-table-column label="实收数量" width="120">
              <template #default="{ row }">
                <el-input v-model="row.receivedQty" disabled />
              </template>
            </el-table-column>
            <el-table-column label="批次号" width="130">
              <template #default="{ row }"><el-input v-model="row.lotNo" maxlength="100" /></template>
            </el-table-column>
            <el-table-column label="质量结论" width="130">
              <template #default="{ row }">
                <el-select v-model="row.qualityResult" style="width: 100%">
                  <el-option
                    v-for="option in ACCEPTANCE_QUALITY_OPTIONS"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="处置方式" width="130">
              <template #default="{ row }">
                <el-select v-model="row.disposition" style="width: 100%">
                  <el-option
                    v-for="option in ACCEPTANCE_DISPOSITION_OPTIONS"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="单价" width="110">
              <template #default="{ row }"><el-input v-model="row.unitPrice" placeholder="选填" /></template>
            </el-table-column>
            <el-table-column width="70" fixed="right">
              <template #default="{ $index }">
                <el-button link type="danger" @click="removeAcceptanceLine($index)">移除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <div class="pa__form-tip">
            实收 = 合格 + 不合格 由服务端强校验（超出待验量会被拒绝）；不合格量按 ACCEPTANCE_RETURN 记录，
            库存退库请走退库单，不在本页处理。
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="acceptanceEditVisible = false">取消</el-button>
        <el-button type="primary" :loading="acceptanceSaving" @click="saveAcceptance">保存草稿</el-button>
      </template>
    </el-dialog>

    <!-- ------------------------------------------------ 到货详情 -->
    <el-drawer v-model="arrivalDetailVisible" title="到货登记详情" size="760px">
      <template v-if="arrivalDetail">
        <div class="pa__drawer-actions">
          <el-button
            v-for="code in arrivalDetail.availableActions || []"
            :key="code"
            size="small"
            type="primary"
            :disabled="actionBusy !== ''"
            v-show="checkPermi([ARRIVAL_ACTION_PERMISSIONS[code as ArrivalActionCode]])"
            @click="runArrivalAction(arrivalDetail!, code as ArrivalActionCode)"
          >
            {{ ARRIVAL_ACTION_LABELS[code as ArrivalActionCode] || code }}
          </el-button>
        </div>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="到货单号">{{ arrivalDetail.arrivalNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(arrivalDetail.status)">
              {{ ARRIVAL_STATUS_LABELS[arrivalDetail.status] || arrivalDetail.status }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="到货时间">{{ formatDateTime(arrivalDetail.arrivalDate) }}</el-descriptions-item>
          <el-descriptions-item label="供应商">{{ arrivalDetail.supplierName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="实到合计">{{ arrivalDetail.arrivedQtyTotal ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="已验合格">{{ arrivalDetail.acceptedQtyTotal ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="收货地址" :span="2">{{ arrivalDetail.deliveryAddress || '—' }}</el-descriptions-item>
          <el-descriptions-item label="请购单ID">{{ arrivalDetail.requestId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="执行单ID">{{ arrivalDetail.executionId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="登记人"><GadRefLabel kind="person" :value="arrivalDetail.createdBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="登记时间">{{ formatDateTime(arrivalDetail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ arrivalDetail.remark || '—' }}</el-descriptions-item>
          <el-descriptions-item label="附件引用" :span="2">{{ arrivalDetail.attachmentRefs || '—' }}</el-descriptions-item>
          <el-descriptions-item label="版本">{{ arrivalDetail.version ?? '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-table :data="arrivalDetail.items || []" border size="small" style="margin-top: 16px">
          <el-table-column prop="itemCode" label="编码" width="120" />
          <el-table-column prop="itemName" label="名称" min-width="140" show-overflow-tooltip />
          <el-table-column prop="unitCode" label="单位" width="70" />
          <el-table-column prop="arrivedQty" label="实到" width="90" />
          <el-table-column prop="acceptedQty" label="合格" width="90" />
          <el-table-column prop="unacceptedQty" label="不合格" width="90" />
          <el-table-column prop="uninspectedQty" label="待验" width="90" />
          <el-table-column prop="lotNo" label="批次" width="110" />
        </el-table>
      </template>
    </el-drawer>

    <!-- ------------------------------------------------ 验收详情 -->
    <el-drawer v-model="acceptanceDetailVisible" title="验收单详情" size="820px">
      <template v-if="acceptanceDetail">
        <div class="pa__drawer-actions">
          <el-button
            v-for="code in acceptanceDetail.availableActions || []"
            :key="code"
            size="small"
            type="primary"
            :disabled="actionBusy !== ''"
            v-show="checkPermi([ACCEPTANCE_ACTION_PERMISSIONS[code as AcceptanceActionCode]])"
            @click="runAcceptanceAction(acceptanceDetail!, code as AcceptanceActionCode)"
          >
            {{ ACCEPTANCE_ACTION_LABELS[code as AcceptanceActionCode] || code }}
          </el-button>
        </div>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="验收单号">{{ acceptanceDetail.receiptNo }}</el-descriptions-item>
          <el-descriptions-item label="来源到货">{{ acceptanceDetail.arrivalNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="审核状态">
            <el-tag :type="statusTagType(acceptanceDetail.status)">
              {{ ACCEPTANCE_STATUS_LABELS[acceptanceDetail.status] || acceptanceDetail.status }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="入库状态">
            <el-tag :type="statusTagType(acceptanceDetail.inboundStatus)" effect="plain">
              {{
                ACCEPTANCE_INBOUND_STATUS_LABELS[
                  (acceptanceDetail.inboundStatus || 'NOT_INBOUND') as keyof typeof ACCEPTANCE_INBOUND_STATUS_LABELS
                ]
              }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="验收类型">{{ acceptanceDetail.receiptType || '—' }}</el-descriptions-item>
          <el-descriptions-item label="需他人复核">{{ acceptanceDetail.needReview === '1' ? '是' : '否' }}</el-descriptions-item>
          <el-descriptions-item label="实收合计">{{ acceptanceDetail.totalQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="合格合计">{{ acceptanceDetail.acceptedQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="不合格合计">{{ acceptanceDetail.rejectedQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="复核结论">{{ acceptanceDetail.reviewResult || '—' }}</el-descriptions-item>
          <el-descriptions-item label="验收人"><GadRefLabel kind="person" :value="acceptanceDetail.inspectorId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="验收时间">{{ formatDateTime(acceptanceDetail.inspectedAt) }}</el-descriptions-item>
          <el-descriptions-item label="复核人"><GadRefLabel kind="person" :value="acceptanceDetail.reviewerConfirmId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="复核时间">{{ formatDateTime(acceptanceDetail.reviewerConfirmAt) }}</el-descriptions-item>
          <el-descriptions-item label="验收意见" :span="2">{{ acceptanceDetail.reviewComment || '—' }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ acceptanceDetail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-table :data="acceptanceDetail.lines || []" border size="small" style="margin-top: 16px">
          <el-table-column prop="itemCode" label="编码" width="120" />
          <el-table-column prop="itemName" label="名称" min-width="140" show-overflow-tooltip />
          <el-table-column prop="receivedQty" label="实收" width="85" />
          <el-table-column prop="qualifiedQty" label="合格" width="85" />
          <el-table-column prop="unqualifiedQty" label="不合格" width="90" />
          <el-table-column prop="excessQty" label="超收" width="85" />
          <el-table-column prop="returnType" label="退回类型" width="150" />
          <el-table-column prop="inventoryQty" label="已入库" width="90" />
          <el-table-column prop="inboundableQty" label="可入库" width="90" />
          <el-table-column prop="lineStatus" label="行状态" width="100" />
        </el-table>
      </template>
    </el-drawer>

    <!-- ------------------------------------------------ 入库详情 -->
    <el-drawer v-model="inboundDetailVisible" title="入库单详情" size="720px">
      <template v-if="inboundDetail">
        <div class="pa__drawer-actions">
          <el-button
            v-for="code in inboundDetail.availableActions || []"
            :key="code"
            size="small"
            type="primary"
            :disabled="actionBusy !== ''"
            v-show="checkPermi([INBOUND_ACTION_PERMISSIONS[code as StockInboundActionCode]])"
            @click="runInboundAction(inboundDetail!, code as StockInboundActionCode)"
          >
            {{ INBOUND_ACTION_LABELS[code as StockInboundActionCode] || code }}
          </el-button>
        </div>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="入库单号">{{ inboundDetail.inboundNo }}</el-descriptions-item>
          <el-descriptions-item label="来源验收单">{{ inboundDetail.receiptNo || inboundDetail.receiptId }}</el-descriptions-item>
          <el-descriptions-item label="业务状态">
            <el-tag :type="statusTagType(inboundDetail.status)">
              {{ INBOUND_STATUS_LABELS[inboundDetail.status] || inboundDetail.status }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="确认状态">
            <el-tag :type="statusTagType(inboundDetail.reviewStatus)" effect="plain">
              {{ INBOUND_REVIEW_LABELS[inboundDetail.reviewStatus] || inboundDetail.reviewStatus }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="入库日期">{{ formatDateTime(inboundDetail.inboundDate) }}</el-descriptions-item>
          <el-descriptions-item label="入库数量">{{ inboundDetail.totalQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="提交人"><GadRefLabel kind="person" :value="inboundDetail.operatorId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="提交时间">{{ formatDateTime(inboundDetail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="inboundDetail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(inboundDetail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ inboundDetail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-table :data="inboundDetail.lines || []" border size="small" style="margin-top: 16px">
          <el-table-column prop="itemCode" label="编码" width="120" />
          <el-table-column prop="itemName" label="名称" min-width="140" show-overflow-tooltip />
          <el-table-column prop="inboundQty" label="入库数量" width="110" />
          <el-table-column prop="unitCode" label="验收单位" width="100" />
          <el-table-column prop="stockUnitCode" label="库存单位" width="100" />
          <el-table-column prop="conversionFactor" label="换算系数" width="110" />
          <el-table-column prop="lotNo" label="批次" width="110" />
          <el-table-column prop="unitCost" label="单价" width="100" />
          <el-table-column prop="amount" label="金额" width="110" />
        </el-table>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-acceptance .pa__section-title {
  margin: 4px 0 10px;
  font-weight: 600;
}

.purchase-acceptance .pa__line-chip {
  display: inline-block;
  margin-right: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.purchase-acceptance .pa__form-tip {
  margin-top: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.purchase-acceptance .pa__over {
  color: var(--el-color-danger);
  font-weight: 600;
}

.pa__drawer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
</style>
