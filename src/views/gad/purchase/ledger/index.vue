<script setup name="PurchaseLedger" lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  getLatestFinanceSync,
  getLedgerDetail,
  getLedgerSummary,
  isLedgerVersionConflict,
  listFinanceSyncHistory,
  listLedgerRows,
  runFinanceSync,
  syncInvoiceToFinance
} from '@/api/gad/purchase/ledger'
import {
  duplicateHint,
  getInvoice,
  isInvoiceDuplicateError,
  isInvoiceVersionConflict,
  listInvoices,
  registerInvoice,
  removeInvoice,
  updateInvoice
} from '@/api/gad/purchase/invoice'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import { listUser } from '@/api/system/access/user'
import type { User } from '@/types/api/system/access/user'
import type {
  FinanceSyncLog,
  FinanceSyncType,
  LedgerActionCode,
  LedgerCurrencyAmount,
  LedgerSummary,
  LedgerQueryParams,
  PurchaseLedgerRow
} from '@/types/gad/purchase/ledger'
import {
  AMOUNT_BASIS_LABELS,
  EXECUTION_TYPE_LABELS,
  EXECUTION_TYPE_OPTIONS,
  INVOICE_STATUS_LABELS,
  LEDGER_PAGE_SIZES,
  MISSING_FLAG_LABELS,
  SYNC_STATUS_LABELS,
  SYNC_TYPE_LABELS,
  SYNC_TYPE_OPTIONS
} from '@/types/gad/purchase/ledger'
import type {
  InvoiceActionCode,
  InvoiceQueryParams,
  InvoiceType,
  InvoiceUpsertPayload,
  SupplyInvoice
} from '@/types/gad/purchase/invoice'
import {
  INVOICE_TYPE_OPTIONS,
  INVOICE_TYPE_LABELS,
  INVOICE_PAGE_SIZES,
  REGISTER_CHANNEL_LABELS,
  REGISTER_CHANNEL_OPTIONS
} from '@/types/gad/purchase/invoice'
import type { Id } from '@/types/gad/purchase/ledger'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import usePermissionStore from '@/store/modules/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.1.8 采购账务台账（菜单 `gad/purchase/ledger/index`）。
 *
 * 硬性口径（后端 VO 注释 + 设计文档裁决 1/2/7 + 用户约束）：
 * - 台账是视图 `v_gad_purchase_ledger` 的只读投影：**页面上没有任何编辑台账金额的入口**，
 *   金额行由「已确认 / 已冲销」执行单产生，冲销以负数行体现，采购净额不重复减退库；
 * - 四类金额（采购/验收/发票/付款）分列展示，字符串小数，**不做 Number() 求和**；
 * - 跨币种永不相加（后端刻意不下发 grandTotal），汇总按币种分块；
 * - `null` / 空一律渲染「—」，不得渲染成 0 或 0%（缺失 ≠ 零，混用会误导对账）；
 * - 发票登记与财务同步是独立单据，按钮只认后端 `availableActions` + 后端权限码；
 * - 写操作带 `Idempotency-Key`，更正/作废必传列表返回的 `version`，冲突后刷新重查；
 * - 请求竞态用自增序号守卫，分页上限与服务端 `PAGE_MAX_SIZE = 200` 对齐。
 */

const props = defineProps<{ companyId?: string | number }>()
const router = useRouter()
const permissionStore = usePermissionStore()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:ledger:list',
  query: 'gad:supply:ledger:query',
  invoice: 'gad:supply:ledger:invoice',
  sync: 'gad:supply:ledger:sync'
} as const

const activeTab = ref<'ledger' | 'invoice' | 'sync'>('ledger')

// ---------------------------------------------------------------- 展示工具

const DASH = '—'

/** 空值一律「—」；已存在的字符串小数原样展示，不做数值化改写 */
function dash(value?: string | number | null): string {
  if (value === null || value === undefined) return DASH
  const text = String(value).trim()
  return text === '' ? DASH : text
}

function amountText(value?: string | null): string {
  return dash(value)
}

/** 冲销负数行：仅按首字符判定正负，不做数值解析 */
function isNegative(value?: string | null): boolean {
  return typeof value === 'string' && value.trim().startsWith('-')
}

function missingLabel(code?: string | null): string {
  if (!code) return DASH
  const text = code.trim()
  return MISSING_FLAG_LABELS[text] ? `${MISSING_FLAG_LABELS[text]}（${text}）` : text
}

function ledgerInvoiceLabel(value?: string | null): string {
  if (!value) return DASH
  return INVOICE_STATUS_LABELS[value] ?? value
}

/** 仅在需要范围校验时解析单值，绝不用于求和或展示 */
function parseDecimal(value: string): number | null {
  const text = (value ?? '').trim()
  if (!/^[+-]?\d+(\.\d+)?$/.test(text)) return null
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : null
}

/** 正数校验：格式合法、非负、非零（发票登记不接受负数/零额，冲销走执行单负数行） */
function isPositiveDecimal(value: string): boolean {
  const parsed = parseDecimal(value)
  return parsed !== null && parsed > 0
}

/** 税额/税率允许 0（0 是「财务确认为零」，与 null「未同步」不同，故 0 原样提交） */
function isPositiveOrZeroDecimal(value: string): boolean {
  const parsed = parseDecimal(value)
  return parsed !== null && parsed >= 0
}

function currentPeriod(): string {
  const now = new Date()
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
}

// ---------------------------------------------------------------- 路由跳转（运行时反查，不硬编）

function joinRoutePath(prefix: string, path: string): string {
  if (path.startsWith('/')) return path
  if (prefix === '') return `/${path}`
  return `${prefix.replace(/\/+$/, '')}/${path}`
}

/** 在已挂载的动态路由树里按 sys_menu path 段反查完整路由；查不到返回 undefined */
function findMenuRoute(
  target: string,
  nodes: any[] | undefined,
  prefix = ''
): string | undefined {
  for (const node of nodes ?? []) {
    const nodePath = String(node.path ?? '')
    const full = joinRoutePath(prefix, nodePath)
    if (nodePath.replace(/^\//, '') === target) return full
    const hit = findMenuRoute(target, node.children, full)
    if (hit) return hit
  }
  return undefined
}

type SourceKind = 'execution' | 'task' | 'requisition'

const SOURCE_ROUTES: Record<SourceKind, { menu: string; queryKey: string; label: string }> = {
  execution: { menu: 'purchase-execution', queryKey: 'executionId', label: '执行单' },
  task: { menu: 'purchase-task', queryKey: 'taskId', label: '采购任务' },
  requisition: { menu: 'purchase-requisition', queryKey: 'requestId', label: '请购单' }
}

function goSource(kind: SourceKind, id?: Id): void {
  if (!id) {
    ElMessage.info('该行未回溯到来源单据 ID，无法跳转')
    return
  }
  const config = SOURCE_ROUTES[kind]
  const target = findMenuRoute(config.menu, permissionStore.sidebarRouters as any[])
  if (target === undefined) {
    ElMessage.warning(`${config.label}列表路由尚未挂载，请从菜单进入后按号筛选`)
    return
  }
  void router.push({ path: target, query: { [config.queryKey]: id, companyId: companyKey.value } })
}

// ---------------------------------------------------------------- 主数据下拉（供应商 / 执行人）

const supplierOptions = ref<Array<{ id: Id; name: string }>>([])
const userOptions = ref<Array<{ id: Id; name: string }>>([])

function loadSuppliers(): void {
  if (supplierOptions.value.length > 0) return
  listSupplierOptions()
    .then((res) => {
      supplierOptions.value = (res.data ?? []).map((row) => ({
        id: String(row.id ?? ''),
        name: String(row.supplierName ?? row.id ?? '')
      }))
    })
    .catch(() => {
      // 供应商选项加载失败不阻断只读台账查询，筛选退化为关键词模糊
      supplierOptions.value = []
    })
}

function loadUsers(): void {
  if (userOptions.value.length > 0) return
  listUser({ pageNum: 1, pageSize: 200, status: '0' })
    .then((res) => {
      // listUser 声明 rows: T[] 且 T=User[]，推断出 User[][]，本地收窄回 User 元素
      const rows = (res.rows ?? []) as unknown as User[]
      userOptions.value = rows.map((row) => ({
        id: String(row.userId ?? ''),
        name: row.cnName ? `${row.cnName}（${row.userName ?? ''}）` : String(row.userName ?? row.userId ?? '')
      }))
    })
    .catch(() => {
      userOptions.value = []
    })
}

// ---------------------------------------------------------------- 台账明细（只读）

const ledgerLoading = ref(false)
const summaryLoading = ref(false)
const ledgerRows = ref<PurchaseLedgerRow[]>([])
const ledgerTotal = ref(0)
const summary = ref<LedgerSummary | null>(null)

/** 竞态守卫：只有最后一次请求的结果允许落盘 */
let ledgerSeq = 0
let summarySeq = 0

const ledgerFilter = reactive({
  keyword: '',
  periodKey: '',
  startPeriod: '',
  endPeriod: '',
  supplierId: '' as Id,
  executorId: '' as Id,
  executionType: '',
  currencyCode: '',
  uninvoicedOnly: false,
  pageNum: 1,
  pageSize: 10
})

/** 单期间与区间同时存在时后端以单期间为准，页面同步提示 */
const periodConflict = computed(
  () => ledgerFilter.periodKey !== '' && (ledgerFilter.startPeriod !== '' || ledgerFilter.endPeriod !== '')
)

const currencyOptions = computed<string[]>(() => {
  const set = new Set<string>()
  ledgerRows.value.forEach((row: PurchaseLedgerRow) => row.currencyCode && set.add(row.currencyCode))
  summary.value?.byCurrency?.forEach((row: LedgerCurrencyAmount) => row.currencyCode && set.add(row.currencyCode))
  return Array.from(set).sort()
})

/** 服务端分页上限 200，档位由 LEDGER_PAGE_SIZES 白名单约束 */
function buildLedgerQuery(): LedgerQueryParams {
  return {
    companyId: companyKey.value,
    keyword: ledgerFilter.keyword.trim() || undefined,
    periodKey: ledgerFilter.periodKey || undefined,
    startPeriod: ledgerFilter.startPeriod || undefined,
    endPeriod: ledgerFilter.endPeriod || undefined,
    supplierId: ledgerFilter.supplierId || undefined,
    executorId: ledgerFilter.executorId || undefined,
    executionType: ledgerFilter.executionType || undefined,
    currencyCode: ledgerFilter.currencyCode.trim() || undefined,
    uninvoicedOnly: ledgerFilter.uninvoicedOnly ? 1 : undefined,
    pageNum: ledgerFilter.pageNum,
    pageSize: ledgerFilter.pageSize
  }
}

async function loadLedger(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.list])) return
  const seq = ++ledgerSeq
  ledgerLoading.value = true
  try {
    const page = await listLedgerRows(buildLedgerQuery())
    if (seq !== ledgerSeq) return
    ledgerRows.value = page.rows
    ledgerTotal.value = page.total
  } catch (error) {
    if (seq !== ledgerSeq) return
    ledgerRows.value = []
    ledgerTotal.value = 0
    ElMessage.error(normalizeError(error).message || '台账查询失败')
  } finally {
    if (seq === ledgerSeq) ledgerLoading.value = false
  }
}

async function loadSummary(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.list])) return
  const seq = ++summarySeq
  summaryLoading.value = true
  try {
    const result = await getLedgerSummary(buildLedgerQuery())
    if (seq !== summarySeq) return
    summary.value = result
  } catch (error) {
    if (seq !== summarySeq) return
    summary.value = null
    ElMessage.error(normalizeError(error).message || '台账汇总查询失败')
  } finally {
    if (seq === summarySeq) summaryLoading.value = false
  }
}

function searchLedger(): void {
  ledgerFilter.pageNum = 1
  void loadLedger()
  void loadSummary()
}

function refreshLedger(): void {
  void loadLedger()
  void loadSummary()
}

function resetLedgerFilter(): void {
  Object.assign(ledgerFilter, {
    keyword: '',
    periodKey: '',
    startPeriod: '',
    endPeriod: '',
    supplierId: '',
    executorId: '',
    executionType: '',
    currencyCode: '',
    uninvoicedOnly: false,
    pageNum: 1
  })
  void loadLedger()
  void loadSummary()
}

/** 汇总卡：币种分块，永不合并；空数组时展示「暂无数据」而不是 0 */
const summaryBlocks = computed(() => summary.value?.byCurrency ?? [])
const closedPeriodText = computed(() => {
  const periods = summary.value?.closedPeriods ?? []
  return periods.length === 0 ? DASH : periods.join('、')
})
const missingFlagTexts = computed(() => (summary.value?.missingFlags ?? []).map((code: string) => missingLabel(code)))

// ------------------------------------------------------------ 台账行动作

const LEDGER_ACTION_LABELS: Record<string, string> = {
  VIEW: '行详情',
  REGISTER: '登记发票',
  SYNC: '推送财务'
}

function ledgerActions(row: PurchaseLedgerRow): string[] {
  return (row.availableActions ?? []).filter((code) => LEDGER_ACTION_LABELS[code] !== undefined)
}

function canLedgerAction(row: PurchaseLedgerRow, code: LedgerActionCode): boolean {
  if (!(row.availableActions ?? []).includes(code)) return false
  if (code === 'VIEW') return checkPermi([PERM.query])
  if (code === 'REGISTER') return checkPermi([PERM.invoice])
  if (code === 'SYNC') return checkPermi([PERM.sync])
  return false
}

/** RECONCILE 由对账差异切片承接，本页只标记不代跳（无对应路由合同） */
function hasReconcile(row: PurchaseLedgerRow): boolean {
  return (row.availableActions ?? []).includes('RECONCILE')
}

const ledgerBusy = ref('')

async function runLedgerAction(row: PurchaseLedgerRow, code: string): Promise<void> {
  if (ledgerBusy.value !== '') return
  ledgerBusy.value = `${row.id}:${code}`
  try {
    if (code === 'VIEW') {
      await openLedgerDetail(row)
      return
    }
    if (code === 'REGISTER') {
      openInvoiceDialog('create', row)
      return
    }
    if (code === 'SYNC') {
      await runLedgerSync(row)
    }
  } finally {
    ledgerBusy.value = ''
  }
}

const ledgerDetailVisible = ref(false)
const ledgerDetail = ref<PurchaseLedgerRow | null>(null)

async function openLedgerDetail(row: PurchaseLedgerRow): Promise<void> {
  try {
    ledgerDetail.value = await getLedgerDetail(companyKey.value, row.executionId || row.id)
    ledgerDetailVisible.value = true
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '行详情加载失败（需台账查询权限）')
  }
}

/** 行级「推送财务」：后端只有期间口径的同步入口，落 syncType = LEDGER */
async function runLedgerSync(row: PurchaseLedgerRow): Promise<void> {
  const period = row.periodKey || currentPeriod()
  try {
    const log = await runFinanceSync({
      companyId: companyKey.value,
      syncType: 'LEDGER',
      periodKey: period,
      remark: `台账行 ${row.executionNo ?? row.executionId} 手动推送`
    })
    applySyncResult(log)
    await loadLedger()
  } catch (error) {
    if (isLedgerVersionConflict(error)) {
      ElMessage.warning('已被他人修改，已刷新，请确认后重试')
      await loadLedger()
      return
    }
    ElMessage.error(normalizeError(error).message || '财务同步触发失败')
  }
}

// ---------------------------------------------------------------- 发票登记

const invoiceLoading = ref(false)
const invoiceRows = ref<SupplyInvoice[]>([])
const invoiceTotal = ref(0)
let invoiceSeq = 0

const invoiceFilter = reactive({
  keyword: '',
  supplierId: '' as Id,
  periodKey: '',
  dateRange: null as [string, string] | null,
  registerChannel: '',
  duplicateOnly: false,
  pageNum: 1,
  pageSize: 10
})

function buildInvoiceQuery(): InvoiceQueryParams {
  return {
    companyId: companyKey.value,
    keyword: invoiceFilter.keyword.trim() || undefined,
    supplierId: invoiceFilter.supplierId || undefined,
    periodKey: invoiceFilter.periodKey || undefined,
    startDate: invoiceFilter.dateRange?.[0] || undefined,
    endDate: invoiceFilter.dateRange?.[1] || undefined,
    registerChannel: (invoiceFilter.registerChannel || undefined) as InvoiceQueryParams['registerChannel'],
    duplicateOnly: invoiceFilter.duplicateOnly ? 1 : undefined,
    pageNum: invoiceFilter.pageNum,
    pageSize: invoiceFilter.pageSize
  }
}

async function loadInvoices(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.list])) return
  const seq = ++invoiceSeq
  invoiceLoading.value = true
  try {
    const page = await listInvoices(buildInvoiceQuery())
    if (seq !== invoiceSeq) return
    invoiceRows.value = page.rows
    invoiceTotal.value = page.total
  } catch (error) {
    if (seq !== invoiceSeq) return
    invoiceRows.value = []
    invoiceTotal.value = 0
    ElMessage.error(normalizeError(error).message || '发票列表查询失败')
  } finally {
    if (seq === invoiceSeq) invoiceLoading.value = false
  }
}

function searchInvoices(): void {
  invoiceFilter.pageNum = 1
  void loadInvoices()
}

const invoiceBusy = ref('')

function invoiceActions(row: SupplyInvoice): InvoiceActionCode[] {
  return (row.availableActions ?? []).filter((code) => INVOICE_ACTION_LABELS[code] !== undefined)
}

const INVOICE_ACTION_LABELS: Record<string, string> = {
  VIEW: '详情',
  EDIT: '更正',
  REMOVE: '作废',
  SYNC: '推送财务'
}

function canInvoiceAction(row: SupplyInvoice, code: InvoiceActionCode): boolean {
  if (!(row.availableActions ?? []).includes(code)) return false
  if (code === 'VIEW') return checkPermi([PERM.query])
  if (code === 'EDIT' || code === 'REMOVE') return checkPermi([PERM.invoice])
  return checkPermi([PERM.sync])
}

async function runInvoiceAction(row: SupplyInvoice, code: InvoiceActionCode): Promise<void> {
  if (invoiceBusy.value !== '') return
  invoiceBusy.value = `${row.id}:${code}`
  try {
    if (code === 'VIEW') {
      await openInvoiceDetail(row.id)
      return
    }
    if (code === 'EDIT') {
      await openInvoiceDialog('edit', undefined, row.id)
      return
    }
    if (code === 'SYNC') {
      const log = await syncInvoiceToFinance(row.id, companyKey.value)
      applySyncResult(log)
      await loadInvoices()
      return
    }
    if (code === 'REMOVE') {
      await voidInvoice(row)
    }
  } finally {
    invoiceBusy.value = ''
  }
}

async function voidInvoice(row: SupplyInvoice): Promise<void> {
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('列表未返回版本号，请刷新后重试（作废需乐观锁版本）')
    await loadInvoices()
    return
  }
  try {
    // 后端 DELETE 仅收 companyId + version，没有作废原因字段，故不采集无处落库的文本
    await ElMessageBox.confirm(
      `作废发票 ${row.invoiceNo ?? row.id}（${amountText(row.amount)} ${dash(row.currencyCode)}）？` +
        '作废是逻辑删除，台账发票额会在刷新后回落。',
      '作废确认',
      { type: 'warning', confirmButtonText: '确认作废' }
    )
    await removeInvoice(row.id, companyKey.value, row.version)
    ElMessage.success('发票已作废')
    await refreshAfterWrite()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isInvoiceVersionConflict(error)) {
      ElMessage.warning('已被他人修改，已刷新，请确认后重试')
      await refreshAfterWrite()
      return
    }
    ElMessage.error(normalizeError(error).message || '作废失败，请刷新后重试')
    await loadInvoices()
  }
}

const invoiceDetailVisible = ref(false)
const invoiceDetail = ref<SupplyInvoice | null>(null)

async function openInvoiceDetail(id: Id): Promise<void> {
  try {
    invoiceDetail.value = await getInvoice(id, companyKey.value)
    invoiceDetailVisible.value = true
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '发票详情加载失败（需台账查询权限）')
  }
}

/** 写成功后台账与发票两处金额口径都要重取 */
async function refreshAfterWrite(): Promise<void> {
  await Promise.all([loadInvoices(), loadLedger(), loadSummary()])
}

// ------------------------------------------------------------ 登记 / 更正对话框

let executionRefKeySeq = 0

function nextExecutionRefKey(): string {
  executionRefKeySeq += 1
  return `exec-${executionRefKeySeq}`
}

const invoiceDialogVisible = ref(false)
const invoiceSaving = ref(false)
const invoiceMode = ref<'create' | 'edit'>('create')
const invoiceForm = reactive({
  id: '' as Id,
  version: null as number | null,
  supplierId: '' as Id,
  invoiceNo: '',
  invoiceCode: '',
  invoiceDate: '',
  invoiceType: 'VAT_COMMON' as InvoiceType,
  amount: '',
  taxAmount: '',
  taxRate: '',
  currencyCode: 'CNY',
  executionIds: [] as Id[],
  executionRefKeys: [] as string[],
  remark: '',
  /** 原票身份字段，用于本地预判「改票号/开票日必须填更正说明」 */
  originalInvoiceNo: '',
  originalInvoiceDate: ''
})

const invoiceIdentityChanged = computed(
  () =>
    invoiceMode.value === 'edit' &&
    (invoiceForm.invoiceNo.trim() !== invoiceForm.originalInvoiceNo ||
      invoiceForm.invoiceDate !== invoiceForm.originalInvoiceDate)
)

function openInvoiceDialog(mode: 'create' | 'edit', presetRow?: PurchaseLedgerRow, id?: Id): void {
  invoiceMode.value = mode
  Object.assign(invoiceForm, {
    id: '' as Id,
    version: null,
    supplierId: presetRow?.supplierId ?? '',
    invoiceNo: '',
    invoiceCode: '',
    invoiceDate: presetRow?.purchaseDate ?? '',
    invoiceType: 'VAT_COMMON' as InvoiceType,
    amount: '',
    taxAmount: '',
    taxRate: '',
    currencyCode: presetRow?.currencyCode ?? 'CNY',
    executionIds: presetRow ? [presetRow.executionId || presetRow.id] : [],
    executionRefKeys: presetRow ? [nextExecutionRefKey()] : [],
    remark: '',
    originalInvoiceNo: '',
    originalInvoiceDate: ''
  })
  invoiceDialogVisible.value = true
  loadSuppliers()
  if (mode === 'edit' && id) {
    void fillInvoiceForm(id)
  }
}

/** 更正前先取详情：金额/税率以服务端字符串为准，同时拿到最新 version */
async function fillInvoiceForm(id: Id): Promise<void> {
  try {
    const detail = await getInvoice(id, companyKey.value)
    Object.assign(invoiceForm, {
      id: detail.id,
      version: detail.version ?? null,
      supplierId: detail.supplierId ?? '',
      invoiceNo: detail.invoiceNo ?? '',
      invoiceCode: detail.invoiceCode ?? '',
      invoiceDate: detail.invoiceDate ?? '',
      invoiceType: (detail.invoiceType ?? 'VAT_COMMON') as InvoiceType,
      amount: dash(detail.amount) === DASH ? '' : String(detail.amount),
      taxAmount: dash(detail.taxAmount) === DASH ? '' : String(detail.taxAmount),
      taxRate: dash(detail.taxRate) === DASH ? '' : String(detail.taxRate),
      currencyCode: detail.currencyCode ?? 'CNY',
      executionIds: detail.executionIds ?? [],
      executionRefKeys: (detail.executionIds ?? []).map(() => nextExecutionRefKey()),
      remark: detail.remark ?? '',
      originalInvoiceNo: detail.invoiceNo ?? '',
      originalInvoiceDate: detail.invoiceDate ?? ''
    })
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '发票加载失败')
    invoiceDialogVisible.value = false
  }
}

function addExecutionRef(): void {
  invoiceForm.executionIds.push('')
  invoiceForm.executionRefKeys.push(nextExecutionRefKey())
}

function removeExecutionRef(index: number): void {
  invoiceForm.executionIds.splice(index, 1)
  invoiceForm.executionRefKeys.splice(index, 1)
}

function validateInvoiceForm(): string | null {
  if (!invoiceForm.supplierId) return '请选择开票供应商'
  if (!invoiceForm.invoiceNo.trim()) return '请填写发票号码'
  if (!invoiceForm.invoiceDate) return '请选择开票日期'
  if (!invoiceForm.currencyCode.trim() || invoiceForm.currencyCode.trim().length !== 3) {
    return '币种需为 3 位 ISO 代码（如 CNY）'
  }
  if (!isPositiveDecimal(invoiceForm.amount)) return '价税合计须为大于 0 的十进制金额'
  if (invoiceForm.taxAmount && !isPositiveOrZeroDecimal(invoiceForm.taxAmount)) {
    return '税额须为不小于 0 的十进制金额'
  }
  const rate = invoiceForm.taxRate === '' ? null : parseDecimal(invoiceForm.taxRate)
  if (invoiceForm.taxRate && (rate === null || rate < 0 || rate > 100)) {
    return '税率按百分比填写，取值范围 0~100'
  }
  if (invoiceForm.executionIds.some((value: Id) => !String(value).trim())) {
    return '关联执行单 ID 不能为空行，请移除后再保存'
  }
  if (invoiceIdentityChanged.value && !invoiceForm.remark.trim()) {
    return '修改发票号或开票日期必须填写更正说明'
  }
  if (invoiceMode.value === 'edit' && invoiceForm.version === null) {
    return '缺少乐观锁版本号，请关闭对话框后从列表重新进入更正'
  }
  return null
}

async function saveInvoice(): Promise<void> {
  const message = validateInvoiceForm()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const payload: InvoiceUpsertPayload = {
    companyId: companyKey.value,
    supplierId: invoiceForm.supplierId,
    invoiceNo: invoiceForm.invoiceNo.trim(),
    invoiceCode: invoiceForm.invoiceCode.trim() || undefined,
    invoiceDate: invoiceForm.invoiceDate,
    invoiceType: invoiceForm.invoiceType,
    amount: invoiceForm.amount.trim(),
    taxAmount: invoiceForm.taxAmount.trim() || undefined,
    taxRate: invoiceForm.taxRate.trim() || undefined,
    currencyCode: invoiceForm.currencyCode.trim().toUpperCase(),
    executionIds: invoiceForm.executionIds.map((value: Id) => String(value).trim()).filter((value: string) => value !== ''),
    remark: invoiceForm.remark.trim() || undefined,
    version: invoiceMode.value === 'edit' ? invoiceForm.version ?? undefined : undefined
  }
  invoiceSaving.value = true
  try {
    if (invoiceMode.value === 'create') {
      await registerInvoice(payload)
      ElMessage.success('发票已登记')
    } else {
      await updateInvoice(invoiceForm.id, payload)
      ElMessage.success('发票已更正（变更前后值服务端留痕）')
    }
    invoiceDialogVisible.value = false
    await refreshAfterWrite()
  } catch (error) {
    if (isInvoiceVersionConflict(error)) {
      ElMessage.warning('已被他人修改，已刷新，请确认后重试')
      invoiceDialogVisible.value = false
      await refreshAfterWrite()
      return
    }
    if (isInvoiceDuplicateError(error)) {
      ElMessage.warning(normalizeError(error).message || '该发票已登记')
      await loadInvoices()
      return
    }
    ElMessage.error(normalizeError(error).message || '发票保存失败，请刷新后重试')
    await loadInvoices()
  } finally {
    invoiceSaving.value = false
  }
}

// ---------------------------------------------------------------- 财务同步

const syncLoading = ref(false)
const syncHistory = ref<FinanceSyncLog[]>([])
let syncSeq = 0

const syncFilter = reactive({
  limit: 20,
  /** 新鲜度探针期间：默认取台账筛选期间，留空则按当前月 */
  periodKey: ''
})

const latestLoading = ref(false)
let latestSeq = 0
const latestMap = reactive<Record<FinanceSyncType, FinanceSyncLog | null>>({
  INVOICE: null,
  PAYMENT: null,
  PAYABLE: null,
  LEDGER: null
})

const syncProbePeriod = computed(() => syncFilter.periodKey || ledgerFilter.periodKey || currentPeriod())

const SYNC_TYPES: FinanceSyncType[] = ['INVOICE', 'PAYMENT', 'PAYABLE', 'LEDGER']

async function loadSyncHistory(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.query])) return
  const seq = ++syncSeq
  syncLoading.value = true
  try {
    const rows = await listFinanceSyncHistory(companyKey.value, syncFilter.limit)
    if (seq !== syncSeq) return
    syncHistory.value = rows
  } catch (error) {
    if (seq !== syncSeq) return
    syncHistory.value = []
    ElMessage.error(normalizeError(error).message || '同步历史加载失败')
  } finally {
    if (seq === syncSeq) syncLoading.value = false
  }
}

/** 四类口径分别探最后一次结果；无记录保持 null，展示「暂无同步记录」而非失败 */
async function loadLatestSync(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.query])) return
  const seq = ++latestSeq
  latestLoading.value = true
  const period = syncProbePeriod.value
  try {
    const rows = await Promise.all(
      SYNC_TYPES.map((type) => getLatestFinanceSync(companyKey.value, type, period))
    )
    if (seq !== latestSeq) return
    SYNC_TYPES.forEach((type, index) => {
      latestMap[type] = rows[index] ?? null
    })
  } catch (error) {
    if (seq !== latestSeq) return
    ElMessage.error(normalizeError(error).message || '最近同步状态加载失败')
  } finally {
    if (seq === latestSeq) latestLoading.value = false
  }
}

function syncStatusTag(status?: string | null): 'success' | 'warning' | 'danger' | 'info' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'PARTIAL') return 'warning'
  if (status === 'FAILED') return 'danger'
  if (status === 'MISSING') return 'warning'
  return 'info'
}

function syncStatusLabel(status?: string | null): string {
  if (!status) return DASH
  return SYNC_STATUS_LABELS[status as keyof typeof SYNC_STATUS_LABELS] ?? status
}

function refreshSync(): void {
  void loadSyncHistory()
  void loadLatestSync()
}

function latestText(type: FinanceSyncType): string {  const log = latestMap[type]
  if (!log) return '该期间暂无同步记录（缺失 ≠ 0）'
  const parts = [syncStatusLabel(log.status), `${formatDateTime(log.syncedAt)}`, dash(log.syncedByName)]
  if ((log.missingFields ?? []).length > 0) {
    parts.push(`缺失字段 ${log.missingFields.map((field: string) => missingLabel(field)).join('、')}`)
  }
  return parts.filter((part) => part !== DASH).join(' · ')
}

const syncForm = reactive({
  syncType: 'INVOICE' as FinanceSyncType,
  periodKey: '',
  remark: ''
})
const syncRunning = ref(false)
const syncResult = ref<FinanceSyncLog | null>(null)

function applySyncResult(log: FinanceSyncLog | null): void {
  syncResult.value = log
  if (log) {
    syncFilter.periodKey = log.periodKey || syncFilter.periodKey
    void loadLatestSync()
    void loadSyncHistory()
  }
}

async function submitManualSync(): Promise<void> {
  if (!checkPermi([PERM.sync])) {
    ElMessage.warning('缺少财务同步权限（gad:supply:ledger:sync）')
    return
  }
  syncRunning.value = true
  try {
    const log = await runFinanceSync({
      companyId: companyKey.value,
      syncType: syncForm.syncType,
      periodKey: syncForm.periodKey || undefined,
      remark: syncForm.remark.trim() || undefined
    })
    applySyncResult(log)
    ElMessage.success(
      log?.replayed
        ? '重复提交命中幂等记录，返回首次同步结果'
        : `同步完成：${syncStatusLabel(log?.status)}`
    )
    await Promise.all([loadLedger(), loadSummary()])
  } catch (error) {
    if (isLedgerVersionConflict(error)) {
      ElMessage.warning('已被他人修改，已刷新，请确认后重试')
      await loadSyncHistory()
      return
    }
    ElMessage.error(normalizeError(error).message || '手动同步失败，同步不改业务状态，请稍后重试')
    await loadSyncHistory()
  } finally {
    syncRunning.value = false
  }
}

// ---------------------------------------------------------------- 筛选变化即重查（分页变化不触发）

const ledgerFilterSnapshot = computed(() =>
  JSON.stringify([
    ledgerFilter.keyword,
    ledgerFilter.periodKey,
    ledgerFilter.startPeriod,
    ledgerFilter.endPeriod,
    ledgerFilter.supplierId,
    ledgerFilter.executorId,
    ledgerFilter.executionType,
    ledgerFilter.currencyCode,
    ledgerFilter.uninvoicedOnly
  ])
)

const invoiceFilterSnapshot = computed(() =>
  JSON.stringify([
    invoiceFilter.keyword,
    invoiceFilter.supplierId,
    invoiceFilter.periodKey,
    invoiceFilter.dateRange?.[0] ?? '',
    invoiceFilter.dateRange?.[1] ?? '',
    invoiceFilter.registerChannel,
    invoiceFilter.duplicateOnly
  ])
)

watch(ledgerFilterSnapshot, () => {
  ledgerFilter.pageNum = 1
  void loadLedger()
  void loadSummary()
})

watch(invoiceFilterSnapshot, () => {
  invoiceFilter.pageNum = 1
  void loadInvoices()
})

watch(syncProbePeriod, () => {
  void loadLatestSync()
})

// ---------------------------------------------------------------- 生命周期

watch(
  companyKey,
  (value: string) => {
    if (value === '') return
    ledgerFilter.pageNum = 1
    invoiceFilter.pageNum = 1
    syncResult.value = null
    loadSuppliers()
    loadUsers()
    void loadLedger()
    void loadSummary()
    void loadInvoices()
    void loadSyncHistory()
    void loadLatestSync()
  },
  { immediate: true }
)
</script>

<template>
  <div class="app-container">
    <el-alert type="info" :closable="false" show-icon class="ledger-note">
      <template #title>台账口径（只读视图）</template>
      <div class="ledger-note__body">
        <p>
          台账行由<strong>已确认 / 已冲销</strong>的执行单投影而来（视图
          <code>v_gad_purchase_ledger</code>），本页不提供任何金额编辑入口；金额修正请回到执行单、
          验收单、发票登记与财务同步各自处理。
        </p>
        <p>
          采购净额 = Σ已确认执行金额（<strong>冲销以负数行体现</strong>），<strong>不再重复减退库</strong>；
          四类金额（采购/验收/发票/付款）分列不混算，跨币种永不相加，汇总按币种分块。
          付款口径财务未回传时保持缺失，<strong>「—」表示未同步，不等于 0</strong>。
        </p>
      </div>
    </el-alert>

    <el-tabs v-model="activeTab" class="ledger-tabs">
      <!-- ------------------------------------------------------------ 台账明细 -->
      <el-tab-pane label="台账明细" name="ledger">
        <el-form :inline="true" class="filter-form" @submit.prevent>
          <el-form-item label="关键词">
            <el-input
              v-model="ledgerFilter.keyword"
              clearable
              placeholder="执行单号 / 供应商名"
              style="width: 190px"
              @keyup.enter="searchLedger"
            />
          </el-form-item>
          <el-form-item label="期间">
            <el-date-picker
              v-model="ledgerFilter.periodKey"
              type="month"
              value-format="YYYYMM"
              placeholder="单期间 yyyyMM"
              style="width: 140px"
            />
          </el-form-item>
          <el-form-item label="区间">
            <el-date-picker
              v-model="ledgerFilter.startPeriod"
              type="month"
              value-format="YYYYMM"
              placeholder="起始"
              style="width: 120px"
            />
            <el-date-picker
              v-model="ledgerFilter.endPeriod"
              type="month"
              value-format="YYYYMM"
              placeholder="结束"
              style="width: 120px; margin-left: 6px"
            />
          </el-form-item>
          <el-form-item label="供应商">
            <el-select
              v-model="ledgerFilter.supplierId"
              clearable
              filterable
              placeholder="全部"
              style="width: 180px"
            >
              <el-option v-for="item in supplierOptions" :key="item.id" :label="item.name" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="执行人">
            <el-select
              v-model="ledgerFilter.executorId"
              clearable
              filterable
              placeholder="全部"
              style="width: 170px"
            >
              <el-option v-for="item in userOptions" :key="item.id" :label="item.name" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="执行方式">
            <el-select v-model="ledgerFilter.executionType" clearable placeholder="全部" style="width: 130px">
              <el-option
                v-for="option in EXECUTION_TYPE_OPTIONS"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="币种">
            <el-select
              v-model="ledgerFilter.currencyCode"
              clearable
              filterable
              allow-create
              default-first-option
              placeholder="全部"
              style="width: 110px"
            >
              <el-option v-for="code in currencyOptions" :key="code" :label="code" :value="code" />
            </el-select>
          </el-form-item>
          <el-form-item label="只看已确认未开票">
            <el-switch v-model="ledgerFilter.uninvoicedOnly" />
          </el-form-item>
          <el-form-item>
            <el-button v-if="checkPermi([PERM.list])" type="primary" @click="searchLedger">查询</el-button>
            <el-button @click="resetLedgerFilter">重置</el-button>
            <el-button :loading="ledgerLoading" @click="refreshLedger">刷新</el-button>
          </el-form-item>
        </el-form>

        <el-alert
          v-if="periodConflict"
          type="warning"
          :closable="false"
          show-icon
          title="同时填了单期间与区间：后端以单期间为准，区间条件被忽略"
          class="inline-alert"
        />

        <!-- 汇总按币种分块，无数据时不显示 0 -->
        <div v-loading="summaryLoading" class="summary-wrap">
          <div v-if="summaryBlocks.length === 0" class="summary-empty">
            当前筛选条件下暂无台账汇总（无数据 ≠ 金额为 0）
          </div>
          <el-card v-for="block in summaryBlocks" :key="block.currencyCode" shadow="never" class="summary-card">
            <div class="summary-card__title">
              <span>{{ block.currencyCode }}</span>
              <span class="summary-card__count">
                行数 {{ dash(block.rowCount) }} · 未开票笔数 {{ dash(block.uninvoicedCount) }}
              </span>
            </div>
            <dl class="summary-card__grid">
              <div><dt>采购额</dt><dd :class="{ 'is-negative': isNegative(block.procurementAmount) }">{{ amountText(block.procurementAmount) }}</dd></div>
              <div><dt>验收额</dt><dd :class="{ 'is-negative': isNegative(block.acceptanceAmount) }">{{ amountText(block.acceptanceAmount) }}</dd></div>
              <div><dt>发票额</dt><dd :class="{ 'is-negative': isNegative(block.invoiceAmount) }">{{ amountText(block.invoiceAmount) }}</dd></div>
              <div><dt>付款额</dt><dd :class="{ 'is-negative': isNegative(block.paymentAmount) }">{{ amountText(block.paymentAmount) }}</dd></div>
              <div><dt>冲销（分析列）</dt><dd>{{ amountText(block.returnAmount) }}</dd></div>
            </dl>
          </el-card>
        </div>
        <div v-if="summary" class="summary-meta">
          <span>期间区间：{{ dash(summary.startPeriod) }} ~ {{ dash(summary.endPeriod) }}</span>
          <span>取数时点：{{ dash(summary.dataAsOf) }}</span>
          <span>已结账期间：{{ closedPeriodText }}</span>
          <span v-if="missingFlagTexts.length > 0" class="summary-meta__missing">
            缺失口径：{{ missingFlagTexts.join('、') }}
          </span>
        </div>

        <el-table
          v-loading="ledgerLoading"
          :data="ledgerRows"
          border
          size="small"
          empty-text="当前条件下没有已确认/已冲销的执行单投影（无数据 ≠ 0）"
        >
          <el-table-column prop="executionNo" label="执行单号" width="170" fixed>
            <template #default="{ row }">
              <el-link type="primary" :underline="false" @click="goSource('execution', row.executionId)">
                {{ dash(row.executionNo) }}
              </el-link>
            </template>
          </el-table-column>
          <el-table-column prop="periodKey" label="期间" width="90" />
          <el-table-column prop="supplierName" label="供应商" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ dash(row.supplierName) }}</template>
          </el-table-column>
          <el-table-column label="物品/分类" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">
              {{ dash(row.itemName || row.itemCategoryName) }}
            </template>
          </el-table-column>
          <el-table-column label="数量" width="90" align="right">
            <template #default="{ row }">{{ dash(row.quantity) }}</template>
          </el-table-column>
          <el-table-column label="采购额" width="120" align="right">
            <template #default="{ row }">
              <span :class="{ 'is-negative': isNegative(row.procurementAmount) }">
                {{ amountText(row.procurementAmount) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="验收额" width="120" align="right">
            <template #default="{ row }">
              <span :class="{ 'is-negative': isNegative(row.acceptanceAmount) }">
                {{ amountText(row.acceptanceAmount) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="发票额" width="120" align="right">
            <template #default="{ row }">
              <span :class="{ 'is-negative': isNegative(row.invoiceAmount) }">
                {{ amountText(row.invoiceAmount) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="付款额" width="120" align="right">
            <template #default="{ row }">
              <span :class="{ 'is-negative': isNegative(row.paymentAmount) }">
                {{ amountText(row.paymentAmount) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column prop="currencyCode" label="币种" width="80">
            <template #default="{ row }">{{ dash(row.currencyCode) }}</template>
          </el-table-column>
          <el-table-column label="开票状态" width="100">
            <template #default="{ row }">{{ ledgerInvoiceLabel(row.invoiceStatus) }}</template>
          </el-table-column>
          <el-table-column label="执行方式" width="100">
            <template #default="{ row }">
              {{ EXECUTION_TYPE_LABELS[row.executionType] ?? dash(row.executionType) }}
            </template>
          </el-table-column>
          <el-table-column label="口径" width="120">
            <template #default="{ row }">
              <span>{{ AMOUNT_BASIS_LABELS[row.amountBasis] ?? dash(row.amountBasis) }}</span>
              <el-tag v-if="row.periodClosed" type="warning" size="small" class="ml4">已结账</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="采购日期" width="110">
            <template #default="{ row }">{{ dash(row.purchaseDate) }}</template>
          </el-table-column>
          <el-table-column label="来源单据" width="130">
            <template #default="{ row }">
              <el-button link type="primary" :disabled="!row.taskId" @click="goSource('task', row.taskId)">
                任务
              </el-button>
              <el-button link type="primary" :disabled="!row.requestId" @click="goSource('requisition', row.requestId)">
                请购
              </el-button>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="180" fixed="right">
            <template #default="{ row }">
              <el-button
                v-for="code in ledgerActions(row)"
                :key="code"
                link
                type="primary"
                :disabled="ledgerBusy !== '' || !canLedgerAction(row, code as LedgerActionCode)"
                @click="runLedgerAction(row, code)"
              >
                {{ LEDGER_ACTION_LABELS[code] }}
              </el-button>
              <el-tooltip
                v-if="hasReconcile(row)"
                content="对账差异处理入口由对账切片承载，本页仅提示存在未处理差异"
              >
                <el-tag type="danger" size="small">差异</el-tag>
              </el-tooltip>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          v-model:current-page="ledgerFilter.pageNum"
          v-model:page-size="ledgerFilter.pageSize"
          :page-sizes="LEDGER_PAGE_SIZES"
          :total="ledgerTotal"
          layout="total, sizes, prev, pager, next, jumper"
          class="pager"
          @current-change="loadLedger"
          @size-change="searchLedger"
        />
      </el-tab-pane>

      <!-- ------------------------------------------------------------ 发票登记 -->
      <el-tab-pane label="发票登记" name="invoice">
        <el-form :inline="true" class="filter-form" @submit.prevent>
          <el-form-item label="关键词">
            <el-input
              v-model="invoiceFilter.keyword"
              clearable
              placeholder="票号 / 供应商名"
              style="width: 180px"
              @keyup.enter="searchInvoices"
            />
          </el-form-item>
          <el-form-item label="期间">
            <el-date-picker
              v-model="invoiceFilter.periodKey"
              type="month"
              value-format="YYYYMM"
              placeholder="按开票日归属"
              style="width: 150px"
            />
          </el-form-item>
          <el-form-item label="开票日期">
            <el-date-picker
              v-model="invoiceFilter.dateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              start-placeholder="开始"
              end-placeholder="结束"
              style="width: 250px"
            />
          </el-form-item>
          <el-form-item label="供应商">
            <el-select
              v-model="invoiceFilter.supplierId"
              clearable
              filterable
              placeholder="全部"
              style="width: 180px"
            >
              <el-option v-for="item in supplierOptions" :key="item.id" :label="item.name" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="登记渠道">
            <el-select
              v-model="invoiceFilter.registerChannel"
              clearable
              placeholder="全部"
              style="width: 130px"
            >
              <el-option
                v-for="option in REGISTER_CHANNEL_OPTIONS"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="只看疑似重复">
            <el-switch v-model="invoiceFilter.duplicateOnly" />
          </el-form-item>
          <el-form-item>
            <el-button v-if="checkPermi([PERM.list])" type="primary" @click="searchInvoices">查询</el-button>
            <el-button v-if="checkPermi([PERM.invoice])" type="success" @click="openInvoiceDialog('create')">
              登记发票
            </el-button>
          </el-form-item>
        </el-form>

        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="去重键为（供应商 + 票号 + 开票日期）：精确命中由服务端拒绝，同票号不同开票日期仅标记疑似重复交人工确认；已结账期间禁止登记/更正/作废。"
          class="inline-alert"
        />

        <el-table
          v-loading="invoiceLoading"
          :data="invoiceRows"
          border
          size="small"
          empty-text="暂无发票登记记录（台账发票额为「—」即未开票，不是 0）"
        >
          <el-table-column prop="invoiceNo" label="发票号码" width="150" fixed />
          <el-table-column prop="invoiceCode" label="发票代码" width="130">
            <template #default="{ row }">{{ dash(row.invoiceCode) }}</template>
          </el-table-column>
          <el-table-column prop="supplierName" label="供应商" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ dash(row.supplierName) }}</template>
          </el-table-column>
          <el-table-column prop="invoiceDate" label="开票日期" width="110">
            <template #default="{ row }">{{ dash(row.invoiceDate) }}</template>
          </el-table-column>
          <el-table-column label="发票类型" width="140">
            <template #default="{ row }">
              {{ row.invoiceType ? INVOICE_TYPE_LABELS[row.invoiceType as InvoiceType] : DASH }}
            </template>
          </el-table-column>
          <el-table-column label="价税合计" width="120" align="right">
            <template #default="{ row }">
              <span :class="{ 'is-negative': isNegative(row.amount) }">{{ amountText(row.amount) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="税额" width="110" align="right">
            <template #default="{ row }">{{ amountText(row.taxAmount) }}</template>
          </el-table-column>
          <el-table-column label="税率%" width="90" align="right">
            <template #default="{ row }">{{ dash(row.taxRate) }}</template>
          </el-table-column>
          <el-table-column prop="currencyCode" label="币种" width="80">
            <template #default="{ row }">{{ dash(row.currencyCode) }}</template>
          </el-table-column>
          <el-table-column label="渠道" width="100">
            <template #default="{ row }">
              {{ row.registerChannel ? REGISTER_CHANNEL_LABELS[row.registerChannel as keyof typeof REGISTER_CHANNEL_LABELS] : DASH }}
            </template>
          </el-table-column>
          <el-table-column label="关联执行单" width="120">
            <template #default="{ row }">
              <span v-if="(row.executionIds ?? []).length === 0">{{ DASH }}</span>
              <el-button
                v-for="executionId in (row.executionIds ?? []).slice(0, 2)"
                :key="executionId"
                link
                type="primary"
                @click="goSource('execution', executionId)"
              >
                查看
              </el-button>
              <span v-if="(row.executionIds ?? []).length > 2">+{{ (row.executionIds ?? []).length - 2 }}</span>
            </template>
          </el-table-column>
          <el-table-column label="疑似重复" width="110">
            <template #default="{ row }">
              <el-tooltip v-if="row.isDuplicate === 1" :content="duplicateHint(row)">
                <el-tag type="warning" size="small">疑似重复</el-tag>
              </el-tooltip>
              <span v-else>—</span>
            </template>
          </el-table-column>
          <el-table-column label="登记时间" width="160">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="版本" width="70" align="center">
            <template #default="{ row }">{{ dash(row.version) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="200" fixed="right">
            <template #default="{ row }">
              <el-button
                v-for="code in invoiceActions(row)"
                :key="code"
                link
                :type="code === 'REMOVE' ? 'danger' : 'primary'"
                :disabled="invoiceBusy !== '' || !canInvoiceAction(row, code)"
                @click="runInvoiceAction(row, code)"
              >
                {{ INVOICE_ACTION_LABELS[code] }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          v-model:current-page="invoiceFilter.pageNum"
          v-model:page-size="invoiceFilter.pageSize"
          :page-sizes="INVOICE_PAGE_SIZES"
          :total="invoiceTotal"
          layout="total, sizes, prev, pager, next, jumper"
          class="pager"
          @current-change="loadInvoices"
          @size-change="searchInvoices"
        />
      </el-tab-pane>

      <!-- ------------------------------------------------------------ 财务同步 -->
      <el-tab-pane label="财务同步" name="sync">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="同步仅在 GAD 内部追加 gad_finance_sync_log 留痕并按期间汇总，不真正调用 FMS、不生成凭证、不改任何业务状态；付款/应付缺失时台账保持「—」。"
          class="inline-alert"
        />

        <div v-loading="latestLoading" class="latest-grid">
          <el-card
            v-for="type in SYNC_TYPES"
            :key="type"
            shadow="never"
            class="latest-card"
            :class="`latest-card--${(latestMap[type]?.status ?? 'NONE').toLowerCase()}`"
          >
            <div class="latest-card__head">
              <span class="latest-card__title">{{ SYNC_TYPE_LABELS[type] }}</span>
              <el-tag :type="syncStatusTag(latestMap[type]?.status)" size="small">
                {{ latestMap[type] ? syncStatusLabel(latestMap[type]?.status) : '无记录' }}
              </el-tag>
            </div>
            <p class="latest-card__text">{{ latestText(type) }}</p>
            <p class="latest-card__meta">
              批次 {{ dash(latestMap[type]?.syncBatchNo) }} · 行数 {{ dash(latestMap[type]?.rowCount) }} ·
              数据时点 {{ formatDateTime(latestMap[type]?.dataAsOf) }}
            </p>
            <div v-if="(latestMap[type]?.missingFields ?? []).length > 0" class="latest-card__missing">
              <el-tag v-for="field in latestMap[type]?.missingFields" :key="field" type="danger" size="small">
                {{ missingLabel(field) }}
              </el-tag>
            </div>
          </el-card>
        </div>

        <el-form :inline="true" class="filter-form" @submit.prevent>
          <el-form-item label="同步类型">
            <el-select v-model="syncForm.syncType" style="width: 170px">
              <el-option
                v-for="option in SYNC_TYPE_OPTIONS"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="期间">
            <el-date-picker
              v-model="syncForm.periodKey"
              type="month"
              value-format="YYYYMM"
              placeholder="留空按当前期间"
              style="width: 150px"
            />
          </el-form-item>
          <el-form-item label="备注">
            <el-input v-model="syncForm.remark" clearable placeholder="可空，落同步日志备注" style="width: 220px" />
          </el-form-item>
          <el-form-item>
            <el-button
              v-if="checkPermi([PERM.sync])"
              type="primary"
              :loading="syncRunning"
              @click="submitManualSync"
            >
              手动同步
            </el-button>
            <span v-else class="perm-hint">无财务同步权限（gad:supply:ledger:sync），仅可查看历史</span>
          </el-form-item>
          <el-form-item label="探针期间">
            <el-date-picker
              v-model="syncFilter.periodKey"
              type="month"
              value-format="YYYYMM"
              placeholder="默认取台账期间"
              style="width: 150px"
            />
          </el-form-item>
          <el-form-item label="历史条数">
            <el-select v-model="syncFilter.limit" style="width: 110px" @change="loadSyncHistory">
              <el-option :value="20" label="20 条" />
              <el-option :value="50" label="50 条" />
              <el-option :value="100" label="100 条（上限）" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button :loading="syncLoading" @click="refreshSync">刷新历史</el-button>
          </el-form-item>
        </el-form>

        <el-alert
          v-if="syncResult"
          :type="syncResult.status === 'SUCCESS' ? 'success' : syncResult.status === 'FAILED' ? 'error' : 'warning'"
          :closable="true"
          show-icon
          class="inline-alert"
        >
          <template #title>
            本次同步 {{ dash(syncResult.syncBatchNo) }} · {{ syncStatusLabel(syncResult.status) }}
            <span v-if="syncResult.replayed">（幂等重放命中首次结果）</span>
          </template>
          <div class="ledger-note__body">
            <p>期间 {{ dash(syncResult.periodKey) }} · 行数 {{ dash(syncResult.rowCount) }} · 数据时点 {{ formatDateTime(syncResult.dataAsOf) }}</p>
            <p v-if="syncResult.errorMessage">失败原因：{{ syncResult.errorMessage }}</p>
            <p v-if="(syncResult.missingFields ?? []).length > 0">
              missing_fields：{{ syncResult.missingFields?.map((field: string) => missingLabel(field)).join('、') }}
            </p>
            <p v-else>missing_fields：{{ DASH }}（无缺失口径）</p>
          </div>
        </el-alert>

        <el-table
          v-loading="syncLoading"
          :data="syncHistory"
          border
          size="small"
          empty-text="暂无财务同步留痕记录（从未同步 ≠ 同步失败）"
        >
          <el-table-column prop="syncBatchNo" label="批次号" width="170" />
          <el-table-column label="类型" width="110">
            <template #default="{ row }">
              {{ SYNC_TYPE_LABELS[row.syncType as FinanceSyncType] ?? dash(row.syncType) }}
            </template>
          </el-table-column>
          <el-table-column prop="periodKey" label="期间" width="90" />
          <el-table-column prop="targetSystem" label="目标" width="80">
            <template #default="{ row }">{{ dash(row.targetSystem) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="syncStatusTag(row.status)" size="small">{{ syncStatusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="行数" width="80" align="right">
            <template #default="{ row }">{{ dash(row.rowCount) }}</template>
          </el-table-column>
          <el-table-column label="缺失字段 missing_fields" min-width="200">
            <template #default="{ row }">
              <template v-if="(row.missingFields ?? []).length > 0">
                <el-tag
                  v-for="field in row.missingFields"
                  :key="field"
                  type="danger"
                  size="small"
                  class="missing-tag"
                >
                  {{ missingLabel(field) }}
                </el-tag>
              </template>
              <span v-else>{{ DASH }}</span>
            </template>
          </el-table-column>
          <el-table-column label="错误信息" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ dash(row.errorMessage) }}</template>
          </el-table-column>
          <el-table-column label="数据时点" width="160">
            <template #default="{ row }">{{ formatDateTime(row.dataAsOf) }}</template>
          </el-table-column>
          <el-table-column label="同步人 / 时间" width="200">
            <template #default="{ row }">
              {{ dash(row.syncedByName) }} · {{ formatDateTime(row.syncedAt) }}
            </template>
          </el-table-column>
          <el-table-column label="备注" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ dash(row.remark) }}</template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <!-- ------------------------------------------------ 发票登记 / 更正对话框 -->
    <el-dialog
      v-model="invoiceDialogVisible"
      :title="invoiceMode === 'create' ? '登记发票' : `更正发票 ${dash(invoiceForm.invoiceNo)}`"
      width="760px"
      :close-on-click-outside="false"
    >
      <el-alert
        v-if="invoiceMode === 'edit'"
        type="warning"
        :closable="false"
        show-icon
        :title="`乐观锁版本 v${dash(invoiceForm.version)}：提交时回传列表返回值，冲突会刷新重填`"
        class="inline-alert"
      />
      <el-form label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="供应商" required>
              <el-select v-model="invoiceForm.supplierId" filterable placeholder="供应商主档" style="width: 100%">
                <el-option v-for="item in supplierOptions" :key="item.id" :label="item.name" :value="item.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开票日期" required>
              <el-date-picker
                v-model="invoiceForm.invoiceDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="已结账期间会被服务端拒绝"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="发票号码" required>
              <el-input v-model="invoiceForm.invoiceNo" maxlength="64" placeholder="去重键组成部分" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发票代码">
              <el-input v-model="invoiceForm.invoiceCode" maxlength="64" placeholder="可空" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="发票类型" required>
              <el-select v-model="invoiceForm.invoiceType" style="width: 100%">
                <el-option
                  v-for="option in INVOICE_TYPE_OPTIONS"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种" required>
              <el-input v-model="invoiceForm.currencyCode" maxlength="3" placeholder="3 位 ISO，如 CNY" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="价税合计" required>
              <el-input v-model="invoiceForm.amount" placeholder="字符串小数，勿填表达式" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="税额">
              <el-input v-model="invoiceForm.taxAmount" placeholder="可空（缺失 ≠ 0）" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="税率 %">
              <el-input v-model="invoiceForm.taxRate" placeholder="0~100 按百分比" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="关联执行单">
          <div class="ref-list">
            <div v-for="(executionId, index) in invoiceForm.executionIds" :key="invoiceForm.executionRefKeys[index]" class="ref-list__row">
              <el-input v-model="invoiceForm.executionIds[index]" placeholder="执行单 ID（字符串）" />
              <el-button link type="danger" @click="removeExecutionRef(index)">移除</el-button>
            </div>
            <div class="ref-list__actions">
              <el-button size="small" @click="addExecutionRef">添加执行单</el-button>
              <span class="ref-list__hint">累计票额不得超过执行净额，超开由服务端拒绝</span>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="更正说明" :required="invoiceIdentityChanged">
          <el-input
            v-model="invoiceForm.remark"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            :placeholder="
              invoiceIdentityChanged
                ? '已修改票号或开票日期，必须填写更正说明'
                : '修改发票号或开票日期时必须填写更正说明'
            "
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="invoiceDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="invoiceSaving" @click="saveInvoice">
          {{ invoiceMode === 'create' ? '登记' : '保存更正' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- ------------------------------------------------ 台账行详情（只读回溯） -->
    <el-drawer v-model="ledgerDetailVisible" title="台账行详情（只读）" size="620px">
      <template v-if="ledgerDetail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="执行单号">{{ dash(ledgerDetail.executionNo) }}</el-descriptions-item>
          <el-descriptions-item label="期间">{{ dash(ledgerDetail.periodKey) }}</el-descriptions-item>
          <el-descriptions-item label="供应商">{{ dash(ledgerDetail.supplierName) }}</el-descriptions-item>
          <el-descriptions-item label="执行人">{{ dash(ledgerDetail.executorName) }}</el-descriptions-item>
          <el-descriptions-item label="采购日期">{{ dash(ledgerDetail.purchaseDate) }}</el-descriptions-item>
          <el-descriptions-item label="执行方式">
            {{ EXECUTION_TYPE_LABELS[ledgerDetail.executionType ?? ''] ?? dash(ledgerDetail.executionType) }}
          </el-descriptions-item>
          <el-descriptions-item label="采购额">
            {{ amountText(ledgerDetail.procurementAmount) }} {{ dash(ledgerDetail.currencyCode) }}
          </el-descriptions-item>
          <el-descriptions-item label="验收额">{{ amountText(ledgerDetail.acceptanceAmount) }}</el-descriptions-item>
          <el-descriptions-item label="发票额">{{ amountText(ledgerDetail.invoiceAmount) }}</el-descriptions-item>
          <el-descriptions-item label="付款额">
            {{ amountText(ledgerDetail.paymentAmount) }}（缺失表示财务未同步）
          </el-descriptions-item>
          <el-descriptions-item label="口径">
            {{ AMOUNT_BASIS_LABELS[ledgerDetail.amountBasis ?? ''] ?? dash(ledgerDetail.amountBasis) }}
          </el-descriptions-item>
          <el-descriptions-item label="开票状态">{{ ledgerInvoiceLabel(ledgerDetail.invoiceStatus) }}</el-descriptions-item>
          <el-descriptions-item label="PO / 合同号">{{ dash(ledgerDetail.poRefNo) }}</el-descriptions-item>
          <el-descriptions-item label="期间已结账">
            {{ ledgerDetail.periodClosed ? '是（金额不可再改）' : '否' }}
          </el-descriptions-item>
        </el-descriptions>
        <div class="drawer-actions">
          <el-button link type="primary" @click="goSource('execution', ledgerDetail.executionId)">
            跳执行单
          </el-button>
          <el-button v-if="ledgerDetail.taskId" link type="primary" @click="goSource('task', ledgerDetail.taskId)">
            跳采购任务
          </el-button>
          <el-button
            v-if="ledgerDetail.requestId"
            link
            type="primary"
            @click="goSource('requisition', ledgerDetail.requestId)"
          >
            跳请购单
          </el-button>
        </div>
      </template>
    </el-drawer>

    <!-- ------------------------------------------------ 发票详情 -->
    <el-drawer v-model="invoiceDetailVisible" title="发票登记详情" size="620px">
      <template v-if="invoiceDetail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="发票号码">{{ dash(invoiceDetail.invoiceNo) }}</el-descriptions-item>
          <el-descriptions-item label="发票代码">{{ dash(invoiceDetail.invoiceCode) }}</el-descriptions-item>
          <el-descriptions-item label="供应商">{{ dash(invoiceDetail.supplierName) }}</el-descriptions-item>
          <el-descriptions-item label="开票日期">{{ dash(invoiceDetail.invoiceDate) }}</el-descriptions-item>
          <el-descriptions-item label="价税合计">
            {{ amountText(invoiceDetail.amount) }} {{ dash(invoiceDetail.currencyCode) }}
          </el-descriptions-item>
          <el-descriptions-item label="税额 / 税率">
            {{ amountText(invoiceDetail.taxAmount) }} / {{ dash(invoiceDetail.taxRate) }}
          </el-descriptions-item>
          <el-descriptions-item label="登记渠道">
            {{ invoiceDetail.registerChannel ? REGISTER_CHANNEL_LABELS[invoiceDetail.registerChannel] : DASH }}
          </el-descriptions-item>
          <el-descriptions-item label="同步批次">{{ dash(invoiceDetail.syncBatchNo) }}</el-descriptions-item>
          <el-descriptions-item label="登记人">{{ dash(invoiceDetail.createdByName) }}</el-descriptions-item>
          <el-descriptions-item label="登记时间">{{ formatDateTime(invoiceDetail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更正人">{{ dash(invoiceDetail.updatedByName) }}</el-descriptions-item>
          <el-descriptions-item label="版本">v{{ dash(invoiceDetail.version) }}</el-descriptions-item>
          <el-descriptions-item label="更正说明" :span="2">{{ dash(invoiceDetail.remark) }}</el-descriptions-item>
        </el-descriptions>
        <el-alert
          v-if="invoiceDetail.isDuplicate === 1"
          type="warning"
          :closable="false"
          show-icon
          :title="duplicateHint(invoiceDetail)"
          class="inline-alert"
        />
        <div class="drawer-actions">
          <el-button
            v-for="executionId in (invoiceDetail.executionIds ?? [])"
            :key="executionId"
            link
            type="primary"
            @click="goSource('execution', executionId)"
          >
            执行单 {{ executionId }}
          </el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.ledger-note {
  margin-bottom: 12px;
}

.ledger-note__body p {
  margin: 2px 0;
  line-height: 1.6;
}

.ledger-tabs {
  margin-top: 4px;
}

.filter-form {
  margin-bottom: 4px;
}

.inline-alert {
  margin-bottom: 12px;
}

.pager {
  margin-top: 12px;
}

.ml4 {
  margin-left: 4px;
}

/* 缺失值统一走「—」，负数（冲销）用红色，绝不把 null 渲染成 0 */
.is-negative {
  color: var(--el-color-danger);
}

.summary-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 8px;
}

.summary-card {
  min-width: 260px;
  flex: 1 1 260px;
}

.summary-card__title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
  margin-bottom: 6px;
}

.summary-card__count {
  font-weight: 400;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.summary-card__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 6px 10px;
  margin: 0;
}

.summary-card__grid div {
  display: flex;
  flex-direction: column;
}

.summary-card__grid dt {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.summary-card__grid dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.summary-empty {
  color: var(--el-text-color-secondary);
  font-size: 13px;
  padding: 8px 0;
}

.summary-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 10px;
}

.summary-meta__missing {
  color: var(--el-color-warning);
}

.latest-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.latest-card__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.latest-card__title {
  font-weight: 600;
}

.latest-card__text {
  margin: 2px 0;
  font-size: 13px;
}

.latest-card__meta {
  margin: 2px 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.latest-card__missing {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
}

.missing-tag {
  margin-right: 4px;
}

.perm-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ref-list {
  width: 100%;
}

.ref-list__row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.ref-list__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ref-list__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.drawer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
</style>
