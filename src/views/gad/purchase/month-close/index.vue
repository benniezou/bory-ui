<script setup name="PurchaseMonthClose" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelMonthClose,
  filterCloseActions,
  filterReconActions,
  getReconciliationDiff,
  isMonthCloseVersionConflict,
  isReconciliationVersionConflict,
  listClosedPeriods,
  listMonthCloseSnapshots,
  listMonthCloses,
  listReconciliationDiffs,
  registerReconciliationDiff,
  reopenMonthClose,
  reviewMonthClose,
  runMonthClose,
  submitMonthClose,
  closeReconciliationDiff,
  processReconciliationDiff,
  updateReconciliationDiff
} from '@/api/gad/purchase/month-close'
import type {
  Id,
  MonthCloseActionCode,
  MonthCloseBatchType,
  MonthCloseSnapshot,
  MonthCloseSnapshotType,
  MonthCloseState,
  ReconciliationActionCode,
  ReconciliationDiff,
  ReconciliationDiffType,
  ReconciliationDiffUpsertPayload,
  SupplyMonthClose
} from '@/types/gad/purchase/month-close'
import {
  DIFF_ESCALATE_PERIODS,
  DIFF_STATUS_LABELS,
  DIFF_TYPE_LABELS,
  MONTH_CLOSE_ACTION_LABELS,
  MONTH_CLOSE_BATCH_TYPE_LABELS,
  MONTH_CLOSE_STATE_LABELS,
  MONTH_CLOSE_STATUS_LABELS,
  RECONCILIATION_ACTION_LABELS,
  SNAPSHOT_TYPE_LABELS,
  SNAPSHOT_TYPE_ORDER
} from '@/types/gad/purchase/month-close'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.1.8 月度结账 + 对账差异页（menu 4712，component gad/purchase/month-close/index）。
 *
 * 硬约束：
 * - 金额/数量字符串小数，禁止 Number() 相加；跨币种不相加；null → 「—」不显示 0；
 * - companyId 一律 useGadCompany；写操作 Idempotency-Key + 必传 version；409 冲突刷新重拉；
 * - 动作按钮只按后端 availableActions 渲染；双状态轨（status 审批态 × closeState 生命周期）分列；
 * - 请求竞态自增序号守卫；分页 ≤ 服务端上限 200。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  closeList: 'gad:supply:close:list',
  closeSubmit: 'gad:supply:close:submit',
  closeReview: 'gad:supply:close:review',
  closeReopen: 'gad:supply:close:reopen',
  reconcile: 'gad:supply:ledger:reconcile',
  diffClose: 'gad:supply:ledger:diff:close'
} as const

const CLOSE_ACTION_PERMISSIONS: Record<MonthCloseActionCode, string> = {
  VIEW: PERM.closeList,
  SUBMIT: PERM.closeSubmit,
  RUN: PERM.closeSubmit,
  CANCEL: PERM.closeSubmit,
  REVIEW: PERM.closeReview,
  REOPEN: PERM.closeReopen
}

const RECON_ACTION_PERMISSIONS: Record<ReconciliationActionCode, string> = {
  VIEW: PERM.reconcile,
  EDIT: PERM.reconcile,
  PROCESS: PERM.reconcile,
  CLOSE: PERM.diffClose
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

// ---------------------------------------------------------------- 金额 / 维度展示

/** 金额/数量：null 或空串 → 「—」（不显示 0）。 */
function amountText(value?: string | null): string {
  const text = (value ?? '').toString().trim()
  return text === '' ? '—' : text
}

/** 维度 Map 拼成一行 key：value（跳过 null/空），跨币种不相加只做展示。 */
function dimensionText(dimension?: Record<string, unknown>): string {
  if (!dimension) return '—'
  const parts = Object.entries(dimension)
    .filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '')
    .map(([key, value]) => `${key}：${String(value)}`)
  return parts.length === 0 ? '—' : parts.join('　')
}

const DECIMAL_PATTERN = /^-?\d+(\.\d{1,6})?$/
const PERIOD_PATTERN = /^\d{6}$/

function closeStateTagType(state?: string): 'success' | 'warning' | 'info' | 'danger' {
  if (state === 'FINAL') return 'success'
  if (state === 'PROVISIONAL') return 'warning'
  if (state === 'SUPERSEDED') return 'info'
  if (state === 'CANCELLED') return 'danger'
  return 'info'
}

function closeStatusTagType(status?: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'REVIEWED') return 'success'
  if (status === 'SUBMITTED') return 'warning'
  if (status === 'REJECTED') return 'danger'
  return 'info'
}

function diffStatusTagType(status?: string): 'success' | 'warning' | 'info' | 'danger' | 'primary' {
  if (status === 'CLOSED') return 'success'
  if (status === 'PROCESSING') return 'warning'
  if (status === 'ESCALATED') return 'danger'
  if (status === 'CARRY_FORWARD') return 'primary'
  return 'info'
}

// ---------------------------------------------------------------- 顶部 Tab 与已关闭期间

const activeTab = ref<'close' | 'recon'>('close')

const closedPeriods = ref<Set<string>>(new Set())
let periodRequestSeq = 0

async function loadClosedPeriods(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.closeList])) {
    closedPeriods.value = new Set()
    return
  }
  const seq = periodRequestSeq + 1
  periodRequestSeq = seq
  try {
    const periods = await listClosedPeriods(companyKey.value)
    if (seq !== periodRequestSeq) return
    closedPeriods.value = new Set(periods)
  } catch {
    if (seq !== periodRequestSeq) return
    closedPeriods.value = new Set()
  }
}

function isPeriodClosed(periodKey?: string): boolean {
  const value = (periodKey ?? '').trim()
  return value !== '' && closedPeriods.value.has(value)
}

// ---------------------------------------------------------------- 月度结账批次列表

const closeLoading = ref(false)
const closeRows = ref<SupplyMonthClose[]>([])
const closeTotal = ref(0)
const closeBusy = ref(false)
const closeQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  periodKey: '',
  status: '',
  closeState: '',
  batchType: '',
  includeHistory: 0
})

let closeRequestSeq = 0

async function loadCloseList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询月度结账')
    return
  }
  if (!checkPermi([PERM.closeList])) {
    ElMessage.warning('当前用户没有月度结账查询权限')
    return
  }
  const seq = closeRequestSeq + 1
  closeRequestSeq = seq
  closeLoading.value = true
  try {
    const result = await listMonthCloses({
      companyId: companyKey.value,
      pageNum: closeQuery.pageNum,
      pageSize: closeQuery.pageSize,
      periodKey: closeQuery.periodKey.trim() || undefined,
      status: closeQuery.status || undefined,
      closeState: closeQuery.closeState || undefined,
      batchType: closeQuery.batchType || undefined,
      includeHistory: closeQuery.includeHistory === 1 ? 1 : undefined
    })
    if (seq !== closeRequestSeq) return
    closeRows.value = result.rows
    closeTotal.value = result.total
  } catch (error) {
    if (seq !== closeRequestSeq) return
    closeRows.value = []
    closeTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === closeRequestSeq) closeLoading.value = false
  }
}

function handleCloseQuery(): void {
  closeQuery.pageNum = 1
  void loadCloseList()
}

function resetCloseQuery(): void {
  closeQuery.periodKey = ''
  closeQuery.status = ''
  closeQuery.closeState = ''
  closeQuery.batchType = ''
  closeQuery.includeHistory = 0
  closeQuery.pageNum = 1
  void loadCloseList()
}

function getListRefresh(): void {
  void loadCloseList()
  void loadClosedPeriods()
}

function canCloseAction(row: SupplyMonthClose, code: MonthCloseActionCode): boolean {
  return filterCloseActions(row.availableActions).includes(code) && checkPermi([CLOSE_ACTION_PERMISSIONS[code]])
}

// ---------------------------------------------------------------- 生成 / 重跑结账批次

const runVisible = ref(false)
const runSaving = ref(false)
const runForm = reactive<{ periodKey: string; batchType: MonthCloseBatchType }>({
  periodKey: '',
  batchType: 'PROVISIONAL'
})
const runFormRef = ref<FormInstance>()
const runRules = reactive<FormRules>({
  periodKey: [
    { required: true, message: '请输入结账期间（yyyyMM）', trigger: 'blur' },
    { pattern: PERIOD_PATTERN, message: '期间格式为 yyyyMM（6 位）', trigger: 'blur' }
  ]
})

function openRun(periodKey = '', batchType: MonthCloseBatchType = 'PROVISIONAL'): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法生成结账批次')
    return
  }
  runForm.periodKey = periodKey
  runForm.batchType = batchType
  runVisible.value = true
}

async function submitRun(): Promise<void> {
  if (runSaving.value) return
  const formEl = runFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const period = runForm.periodKey.trim()
  try {
    await ElMessageBox.confirm(
      // runForm 经 reactive 后类型退化为 any，索引 Record<MonthCloseBatchType, string> 需断言回枚举
      `生成期间 ${period}（${MONTH_CLOSE_BATCH_TYPE_LABELS[runForm.batchType as MonthCloseBatchType]}）的结账快照？` +
        '重算会覆盖当前有效批次并将旧批次置为「已被取代」；已复核（生效）批次重跑须先反结账并填写原因。',
      '生成快照确认',
      { confirmButtonText: '生成', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  runSaving.value = true
  try {
    await runMonthClose({ companyId: companyKey.value, periodKey: period, batchType: runForm.batchType })
    ElMessage.success('结账批次快照已生成')
    runVisible.value = false
    await Promise.all([loadCloseList(), loadClosedPeriods()])
  } catch (error) {
    ElMessage.error(errorMessage(error))
    void loadCloseList()
  } finally {
    runSaving.value = false
  }
}

// ---------------------------------------------------------------- 结账动作（submit/review/reopen/cancel）

async function runCloseAction(row: SupplyMonthClose, code: MonthCloseActionCode): Promise<void> {
  if (closeBusy.value) return
  if (code === 'VIEW') {
    await openSnapshots(row)
    return
  }
  if (code === 'RUN') {
    openRun(row.periodKey, (row.batchType ?? 'PROVISIONAL') as MonthCloseBatchType)
    return
  }
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const companyId = companyKey.value
  closeBusy.value = true
  try {
    if (code === 'SUBMIT') {
      await ElMessageBox.confirm(
        `提交结账批次 ${row.closeNo}？提交后进入复核，期间 ${row.periodKey} 数据冻结为快照。`,
        '提交确认',
        { confirmButtonText: '提交', cancelButtonText: '取消', type: 'warning' }
      )
      await submitMonthClose(row.id, { companyId, version: row.version })
    } else if (code === 'REVIEW') {
      await openReview(row)
      return
    } else if (code === 'REOPEN') {
      const { value } = await ElMessageBox.prompt(
        `反结账 ${row.closeNo}：期间 ${row.periodKey} 将恢复可写、批次置为已取消，原因必填。`,
        '反结账',
        {
          inputType: 'textarea',
          inputPlaceholder: '反结账原因（必填）',
          inputValidator: (text: string) => ((text ?? '').trim() !== '' ? true : '反结账原因必填')
        }
      )
      await reopenMonthClose(row.id, { companyId, reason: String(value ?? '').trim(), version: row.version })
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(
        `取消未生效批次 ${row.closeNo}，原因必填。`,
        '取消批次',
        {
          inputType: 'textarea',
          inputPlaceholder: '取消原因（必填）',
          inputValidator: (text: string) => ((text ?? '').trim() !== '' ? true : '取消原因必填')
        }
      )
      await cancelMonthClose(row.id, { companyId, reason: String(value ?? '').trim(), version: row.version })
    }
    ElMessage.success('操作成功')
    await Promise.all([loadCloseList(), loadClosedPeriods()])
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isMonthCloseVersionConflict(error)) {
      ElMessage.warning('结账批次已被他人修改，已刷新，请确认后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await Promise.all([loadCloseList(), loadClosedPeriods()])
  } finally {
    closeBusy.value = false
  }
}

const reviewVisible = ref(false)
const reviewBusy = ref(false)
const reviewId = ref<Id>('')
const reviewNo = ref('')
const reviewForm = reactive<{ approved: boolean; opinion: string; version: number }>({
  approved: true,
  opinion: '',
  version: 0
})

function openReview(row: SupplyMonthClose): void {
  reviewId.value = row.id
  reviewNo.value = row.closeNo
  reviewForm.approved = true
  reviewForm.opinion = ''
  reviewForm.version = row.version ?? 0
  reviewVisible.value = true
}

async function submitReview(): Promise<void> {
  if (reviewBusy.value) return
  if (!reviewForm.approved && reviewForm.opinion.trim() === '') {
    ElMessage.warning('驳回必须填写复核意见')
    return
  }
  reviewBusy.value = true
  try {
    await reviewMonthClose(reviewId.value, {
      companyId: companyKey.value,
      approved: reviewForm.approved,
      opinion: reviewForm.opinion.trim() || undefined,
      version: reviewForm.version
    })
    ElMessage.success(reviewForm.approved ? '复核通过，期间已固化生效' : '已驳回')
    reviewVisible.value = false
    await Promise.all([loadCloseList(), loadClosedPeriods()])
  } catch (error) {
    if (isMonthCloseVersionConflict(error)) {
      ElMessage.warning('结账批次已被他人修改，已刷新，请确认后重试')
      reviewVisible.value = false
    } else {
      ElMessage.error(errorMessage(error))
    }
    await Promise.all([loadCloseList(), loadClosedPeriods()])
  } finally {
    reviewBusy.value = false
  }
}

// ---------------------------------------------------------------- 快照抽屉（按 snapshotType 分签）

const snapshotVisible = ref(false)
const snapshotLoading = ref(false)
const snapshotBatch = ref<SupplyMonthClose | null>(null)
const snapshots = ref<MonthCloseSnapshot[]>([])
const activeSnapshotType = ref<MonthCloseSnapshotType>('LEDGER_SUMMARY')
let snapshotRequestSeq = 0

const snapshotTabs = computed<MonthCloseSnapshotType[]>(() => {
  const present = new Set<MonthCloseSnapshotType>(
    snapshots.value.map((item: MonthCloseSnapshot) => item.snapshotType)
  )
  const ordered = SNAPSHOT_TYPE_ORDER.filter((type) => present.has(type))
  const extras = [...present].filter((type) => !SNAPSHOT_TYPE_ORDER.includes(type))
  return [...ordered, ...extras]
})

const snapshotByType = computed(() => {
  const map = new Map<MonthCloseSnapshotType, MonthCloseSnapshot[]>()
  for (const row of snapshots.value) {
    const bucket = map.get(row.snapshotType)
    if (bucket) bucket.push(row)
    else map.set(row.snapshotType, [row])
  }
  return map
})

async function openSnapshots(row: SupplyMonthClose): Promise<void> {
  snapshotBatch.value = row
  snapshots.value = []
  activeSnapshotType.value = 'LEDGER_SUMMARY'
  snapshotVisible.value = true
  const seq = snapshotRequestSeq + 1
  snapshotRequestSeq = seq
  snapshotLoading.value = true
  try {
    const result = await listMonthCloseSnapshots(row.id, companyKey.value)
    if (seq !== snapshotRequestSeq) return
    snapshots.value = result
    const first = result[0]?.snapshotType
    if (first) activeSnapshotType.value = first
  } catch (error) {
    if (seq !== snapshotRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === snapshotRequestSeq) snapshotLoading.value = false
  }
}

// ---------------------------------------------------------------- 对账差异列表

const reconLoading = ref(false)
const reconRows = ref<ReconciliationDiff[]>([])
const reconTotal = ref(0)
const reconBusy = ref(false)
const reconQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  periodKey: '',
  status: '',
  diffType: '',
  overdueOnly: 0
})

let reconRequestSeq = 0

async function loadReconList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询对账差异')
    return
  }
  if (!checkPermi([PERM.reconcile])) {
    ElMessage.warning('当前用户没有对账差异查询权限')
    return
  }
  const seq = reconRequestSeq + 1
  reconRequestSeq = seq
  reconLoading.value = true
  try {
    const result = await listReconciliationDiffs({
      companyId: companyKey.value,
      pageNum: reconQuery.pageNum,
      pageSize: reconQuery.pageSize,
      periodKey: reconQuery.periodKey.trim() || undefined,
      status: reconQuery.status || undefined,
      diffType: reconQuery.diffType || undefined,
      overdueOnly: reconQuery.overdueOnly === 1 ? 1 : undefined
    })
    if (seq !== reconRequestSeq) return
    reconRows.value = result.rows
    reconTotal.value = result.total
  } catch (error) {
    if (seq !== reconRequestSeq) return
    reconRows.value = []
    reconTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === reconRequestSeq) reconLoading.value = false
  }
}

function handleReconQuery(): void {
  reconQuery.pageNum = 1
  void loadReconList()
}

function resetReconQuery(): void {
  reconQuery.periodKey = ''
  reconQuery.status = ''
  reconQuery.diffType = ''
  reconQuery.overdueOnly = 0
  reconQuery.pageNum = 1
  void loadReconList()
}

function canReconAction(row: ReconciliationDiff, code: ReconciliationActionCode): boolean {
  return filterReconActions(row.availableActions).includes(code) && checkPermi([RECON_ACTION_PERMISSIONS[code]])
}

/** 滚动期次超 3 期标「升级」。 */
function isEscalated(row: ReconciliationDiff): boolean {
  const carry = row.carryPeriods ?? 0
  return row.status === 'ESCALATED' || carry > DIFF_ESCALATE_PERIODS || row.escalateWarning === true
}

// ---------------------------------------------------------------- 差异登记 / 修改对话框

const diffVisible = ref(false)
const diffMode = ref<'create' | 'edit'>('create')
const diffSaving = ref(false)
const diffEditingId = ref<Id>('')
const diffFormRef = ref<FormInstance>()
const diffForm = reactive({
  periodKey: '',
  diffType: '' as ReconciliationDiffType | '',
  leftAmount: '',
  rightAmount: '',
  currencyCode: 'CNY',
  handlerId: '',
  sourceBusinessType: '',
  sourceBusinessId: '',
  remark: ''
})
const diffVersion = ref<number | undefined>(undefined)
const diffRules = reactive<FormRules>({
  periodKey: [
    { required: true, message: '请输入差异归属期间（yyyyMM）', trigger: 'blur' },
    { pattern: PERIOD_PATTERN, message: '期间格式为 yyyyMM（6 位）', trigger: 'blur' }
  ],
  diffType: [{ required: true, message: '请选择差异类型', trigger: 'change' }],
  leftAmount: [{ required: true, validator: validateLeftAmount, trigger: 'blur' }],
  rightAmount: [{ validator: validateRightAmount, trigger: 'blur' }],
  currencyCode: [{ required: true, message: '请输入币种（如 CNY）', trigger: 'blur' }]
})

function validateLeftAmount(_rule: unknown, value: string, callback: (error?: Error) => void): void {
  const text = (value ?? '').trim()
  if (text === '') callback(new Error('请输入 GAD 侧金额（差异必须有左侧口径）'))
  else if (!DECIMAL_PATTERN.test(text)) callback(new Error('请输入小数（最多 6 位）'))
  else callback(undefined)
}

function validateRightAmount(_rule: unknown, value: string, callback: (error?: Error) => void): void {
  const text = (value ?? '').trim()
  // 财务侧缺失保持空 → 后端落 null，不填 0
  if (text === '') callback(undefined)
  else if (!DECIMAL_PATTERN.test(text)) callback(new Error('请输入小数（最多 6 位）；缺失请留空'))
  else callback(undefined)
}

function openDiffCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法登记差异')
    return
  }
  diffMode.value = 'create'
  diffEditingId.value = ''
  diffVersion.value = undefined
  Object.assign(diffForm, {
    periodKey: '',
    diffType: '',
    leftAmount: '',
    rightAmount: '',
    currencyCode: 'CNY',
    handlerId: '',
    sourceBusinessType: '',
    sourceBusinessId: '',
    remark: ''
  })
  diffVisible.value = true
}

function openDiffEdit(row: ReconciliationDiff): void {
  diffMode.value = 'edit'
  diffEditingId.value = row.id
  diffVersion.value = row.version
  Object.assign(diffForm, {
    periodKey: row.periodKey ?? '',
    diffType: row.diffType ?? '',
    leftAmount: row.leftAmount ?? '',
    rightAmount: row.rightAmount ?? '',
    currencyCode: row.currencyCode ?? 'CNY',
    handlerId: row.handlerId ?? '',
    sourceBusinessType: row.sourceBusinessType ?? '',
    sourceBusinessId: row.sourceBusinessId ?? '',
    remark: ''
  })
  diffVisible.value = true
}

function buildDiffPayload(): ReconciliationDiffUpsertPayload {
  return {
    companyId: companyKey.value,
    periodKey: diffForm.periodKey.trim(),
    diffType: diffForm.diffType as ReconciliationDiffType,
    leftAmount: diffForm.leftAmount.trim(),
    rightAmount: diffForm.rightAmount.trim() || undefined,
    currencyCode: diffForm.currencyCode.trim(),
    handlerId: diffForm.handlerId.trim() || undefined,
    sourceBusinessType: diffForm.sourceBusinessType.trim() || undefined,
    sourceBusinessId: diffForm.sourceBusinessId.trim() || undefined,
    remark: diffForm.remark.trim() || undefined,
    version: diffVersion.value
  }
}

async function saveDiff(): Promise<void> {
  if (diffSaving.value) return
  const formEl = diffFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  diffSaving.value = true
  try {
    if (diffMode.value === 'create') {
      await registerReconciliationDiff(buildDiffPayload())
      ElMessage.success('对账差异已登记')
    } else {
      if (diffVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
        return
      }
      await updateReconciliationDiff(diffEditingId.value, buildDiffPayload())
      ElMessage.success('对账差异已更正')
    }
    diffVisible.value = false
    void loadReconList()
  } catch (error) {
    if (isReconciliationVersionConflict(error)) {
      ElMessage.warning('差异已被他人修改，已刷新，请确认后重试')
      diffVisible.value = false
      void loadReconList()
    } else {
      ElMessage.error(errorMessage(error))
    }
  } finally {
    diffSaving.value = false
  }
}

async function runReconAction(row: ReconciliationDiff, code: ReconciliationActionCode): Promise<void> {
  if (reconBusy.value) return
  if (code === 'VIEW') {
    await openDiffDetail(row.id)
    return
  }
  if (code === 'EDIT') {
    openDiffEdit(row)
    return
  }
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const companyId = companyKey.value
  const base: ReconciliationDiffUpsertPayload = {
    companyId,
    periodKey: row.periodKey,
    diffType: (row.diffType ?? 'PROCUREMENT_VS_ACCEPTANCE') as ReconciliationDiffType,
    leftAmount: row.leftAmount ?? '',
    rightAmount: row.rightAmount ?? undefined,
    currencyCode: row.currencyCode ?? 'CNY',
    version: row.version
  }
  reconBusy.value = true
  try {
    if (code === 'PROCESS') {
      const { value } = await ElMessageBox.prompt(
        `开始处理差异 ${row.diffNo}：置为「处理中」，可填责任人处理说明。`,
        '开始处理',
        { inputType: 'textarea', inputPlaceholder: '处理说明（选填）' }
      )
      await processReconciliationDiff(row.id, { ...base, remark: String(value ?? '').trim() || undefined })
    } else if (code === 'CLOSE') {
      const { value } = await ElMessageBox.prompt(
        `关闭差异 ${row.diffNo}：处理结论必填，关闭后从清单消失。`,
        '关闭差异',
        {
          inputType: 'textarea',
          inputPlaceholder: '处理结论（必填）',
          inputValidator: (text: string) => ((text ?? '').trim() !== '' ? true : '关闭必须填写处理结论')
        }
      )
      await closeReconciliationDiff(row.id, { ...base, closeReason: String(value ?? '').trim() })
    }
    ElMessage.success('操作成功')
    await loadReconList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isReconciliationVersionConflict(error)) {
      ElMessage.warning('差异已被他人修改，已刷新，请确认后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await loadReconList()
  } finally {
    reconBusy.value = false
  }
}

// ---------------------------------------------------------------- 差异详情抽屉

const diffDetailVisible = ref(false)
const diffDetailLoading = ref(false)
const diffDetail = ref<ReconciliationDiff | null>(null)
let diffDetailSeq = 0

async function openDiffDetail(id: Id): Promise<void> {
  diffDetail.value = null
  diffDetailVisible.value = true
  const seq = diffDetailSeq + 1
  diffDetailSeq = seq
  diffDetailLoading.value = true
  try {
    const detail = await getReconciliationDiff(id, companyKey.value)
    if (seq !== diffDetailSeq) return
    diffDetail.value = detail
  } catch (error) {
    if (seq !== diffDetailSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === diffDetailSeq) diffDetailLoading.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

watch(activeTab, (tab: 'close' | 'recon') => {
  if (tab === 'recon' && reconRows.value.length === 0 && reconTotal.value === 0) {
    void loadReconList()
  }
})

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    closeQuery.pageNum = 1
    reconQuery.pageNum = 1
    void loadCloseList()
    void loadClosedPeriods()
    if (activeTab.value === 'recon') void loadReconList()
  }
})

onMounted(() => {
  void loadCloseList()
  void loadClosedPeriods()
})
</script>

<template>
  <div class="app-container purchase-month-close">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="mc__alert"
      title="月度结账是人工触发：生成快照固化四类金额（采购/验收/发票/付款分别存不混算），复核通过后期间锁写；对账差异滚动，连续超 3 期由服务端升级并生成异常工单。"
      description="已复核（生效）批次重跑须先反结账并填写原因；财务付款缺失显示为「—」，不按 0 计。"
    />
    <el-alert
      v-if="closedPeriods.size > 0"
      type="warning"
      :closable="false"
      show-icon
      class="mc__alert"
      :title="`已关闭期间：${[...closedPeriods].sort().join('、')}（这些期间数据已锁定，重跑需先反结账）`"
    />

    <el-tabs v-model="activeTab" class="mc__tabs">
      <!-- ============================================================ 月度结账 -->
      <el-tab-pane label="月度结账" name="close">
        <el-form :inline="true" :model="closeQuery" class="mc__filters" @submit.prevent>
          <el-form-item label="期间">
            <el-input
              v-model="closeQuery.periodKey"
              clearable
              placeholder="yyyyMM"
              maxlength="6"
              style="width: 120px"
              @keyup.enter="handleCloseQuery"
            />
          </el-form-item>
          <el-form-item label="审批态">
            <el-select v-model="closeQuery.status" clearable placeholder="全部" style="width: 120px">
              <el-option v-for="(label, value) in MONTH_CLOSE_STATUS_LABELS" :key="value" :label="label" :value="value" />
            </el-select>
          </el-form-item>
          <el-form-item label="批次状态">
            <el-select v-model="closeQuery.closeState" clearable placeholder="全部" style="width: 130px">
              <el-option v-for="(label, value) in MONTH_CLOSE_STATE_LABELS" :key="value" :label="label" :value="value" />
            </el-select>
          </el-form-item>
          <el-form-item label="批次类型">
            <el-select v-model="closeQuery.batchType" clearable placeholder="全部" style="width: 110px">
              <el-option v-for="(label, value) in MONTH_CLOSE_BATCH_TYPE_LABELS" :key="value" :label="label" :value="value" />
            </el-select>
          </el-form-item>
          <el-form-item label="含历史">
            <el-switch v-model="closeQuery.includeHistory" :active-value="1" :inactive-value="0" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleCloseQuery">查询</el-button>
            <el-button icon="Refresh" @click="resetCloseQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mc__toolbar">
          <el-col :span="1.5">
            <el-button v-hasPermi="[PERM.closeSubmit]" type="primary" plain icon="Plus" @click="openRun()">
              生成结账批次
            </el-button>
          </el-col>
          <el-col :span="1.5">
            <el-button icon="Refresh" @click="getListRefresh">刷新</el-button>
          </el-col>
        </el-row>

        <el-table v-loading="closeLoading" :data="closeRows" row-key="id" border>
          <el-table-column prop="periodKey" label="期间" width="90">
            <template #default="{ row }">
              <span>{{ row.periodKey }}</span>
              <el-tag v-if="isPeriodClosed(row.periodKey)" type="warning" size="small" class="mc__lock">已锁</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="closeNo" label="批次号" min-width="150" show-overflow-tooltip />
          <el-table-column label="类型" width="90">
            <template #default="{ row }">{{ MONTH_CLOSE_BATCH_TYPE_LABELS[row.batchType as MonthCloseBatchType] ?? row.batchType ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="主币种" width="90">
            <template #default="{ row }">{{ amountText(row.currencyCode) }}</template>
          </el-table-column>
          <el-table-column label="采购额" width="120" align="right">
            <template #default="{ row }">{{ amountText(row.procurementAmount) }}</template>
          </el-table-column>
          <el-table-column label="验收额" width="120" align="right">
            <template #default="{ row }">{{ amountText(row.acceptanceAmount) }}</template>
          </el-table-column>
          <el-table-column label="发票额" width="120" align="right">
            <template #default="{ row }">{{ amountText(row.invoiceAmount) }}</template>
          </el-table-column>
          <el-table-column label="付款额" width="120" align="right">
            <template #default="{ row }">{{ amountText(row.paymentAmount) }}</template>
          </el-table-column>
          <el-table-column label="差额" width="120" align="right">
            <template #default="{ row }">{{ amountText(row.diffAmount) }}</template>
          </el-table-column>
          <el-table-column label="复核人" width="120">
            <template #default="{ row }"><template v-if="row.reviewedByName">{{ row.reviewedByName }}</template><GadRefLabel v-else kind="person" :value="row.reviewedBy" :company-id="companyKey" /></template>
          </el-table-column>
          <el-table-column label="审批态" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="closeStatusTagType(row.status)" size="small">
                {{ MONTH_CLOSE_STATUS_LABELS[row.status as keyof typeof MONTH_CLOSE_STATUS_LABELS] ?? row.status ?? '—' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="批次状态" width="110" align="center">
            <template #default="{ row }">
              <el-tag :type="closeStateTagType(row.closeState)" size="small">
                {{ MONTH_CLOSE_STATE_LABELS[row.closeState as keyof typeof MONTH_CLOSE_STATE_LABELS] ?? row.closeState ?? '—' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="数据缺失" width="90" align="center">
            <template #default="{ row }">
              <el-tooltip v-if="row.dataMissingFlags && row.dataMissingFlags.length" :content="row.dataMissingFlags.join('，')">
                <el-tag type="danger" size="small">{{ row.dataMissingFlags.length }} 项</el-tag>
              </el-tooltip>
              <span v-else>—</span>
            </template>
          </el-table-column>
          <el-table-column label="生成时间" width="160">
            <template #default="{ row }">{{ formatDateTime(row.dataAsOf || row.submittedAt || row.reviewedAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <el-button
                v-for="code in filterCloseActions(row.availableActions)"
                :key="code"
                v-show="canCloseAction(row, code)"
                link
                :type="code === 'REOPEN' || code === 'CANCEL' ? 'danger' : 'primary'"
                :disabled="closeBusy"
                @click="runCloseAction(row, code)"
              >
                {{ MONTH_CLOSE_ACTION_LABELS[code] ?? code }}
              </el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty :image-size="72" description="暂无月度结账批次" />
          </template>
        </el-table>

        <el-pagination
          :current-page="closeQuery.pageNum"
          :page-size="closeQuery.pageSize"
          :total="closeTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          class="mc__pagination"
          @size-change="(size: number) => { closeQuery.pageSize = size; closeQuery.pageNum = 1; loadCloseList() }"
          @current-change="(page: number) => { closeQuery.pageNum = page; loadCloseList() }"
        />
      </el-tab-pane>

      <!-- ============================================================ 对账差异 -->
      <el-tab-pane label="对账差异" name="recon">
        <el-form :inline="true" :model="reconQuery" class="mc__filters" @submit.prevent>
          <el-form-item label="归属期">
            <el-input
              v-model="reconQuery.periodKey"
              clearable
              placeholder="yyyyMM"
              maxlength="6"
              style="width: 120px"
              @keyup.enter="handleReconQuery"
            />
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="reconQuery.status" clearable placeholder="全部" style="width: 130px">
              <el-option v-for="(label, value) in DIFF_STATUS_LABELS" :key="value" :label="label" :value="value" />
            </el-select>
          </el-form-item>
          <el-form-item label="差异类型">
            <el-select v-model="reconQuery.diffType" clearable placeholder="全部" style="width: 170px">
              <el-option v-for="(label, value) in DIFF_TYPE_LABELS" :key="value" :label="label" :value="value" />
            </el-select>
          </el-form-item>
          <el-form-item label="仅超期">
            <el-switch v-model="reconQuery.overdueOnly" :active-value="1" :inactive-value="0" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleReconQuery">查询</el-button>
            <el-button icon="Refresh" @click="resetReconQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mc__toolbar">
          <el-col :span="1.5">
            <el-button v-hasPermi="[PERM.reconcile]" type="primary" plain icon="Plus" @click="openDiffCreate">
              登记差异
            </el-button>
          </el-col>
          <el-col :span="1.5">
            <el-button icon="Refresh" @click="loadReconList">刷新</el-button>
          </el-col>
        </el-row>

        <el-table v-loading="reconLoading" :data="reconRows" row-key="id" border>
          <el-table-column prop="diffNo" label="差异单号" min-width="150" show-overflow-tooltip />
          <el-table-column label="归属期 / 当前期" width="140">
            <template #default="{ row }">
              {{ row.periodKey || '—' }}
              <span v-if="row.currentPeriodKey && row.currentPeriodKey !== row.periodKey"> → {{ row.currentPeriodKey }}</span>
            </template>
          </el-table-column>
          <el-table-column label="差异类型" width="150">
            <template #default="{ row }">{{ row.diffTypeName || DIFF_TYPE_LABELS[row.diffType as ReconciliationDiffType] || row.diffType || '—' }}</template>
          </el-table-column>
          <el-table-column label="GAD 侧金额" width="130" align="right">
            <template #default="{ row }">{{ amountText(row.leftAmount) }}</template>
          </el-table-column>
          <el-table-column label="对手侧金额" width="130" align="right">
            <template #default="{ row }">{{ amountText(row.rightAmount) }}</template>
          </el-table-column>
          <el-table-column label="差额" width="120" align="right">
            <template #default="{ row }">{{ amountText(row.diffAmount) }}</template>
          </el-table-column>
          <el-table-column label="币种" width="80">
            <template #default="{ row }">{{ amountText(row.currencyCode) }}</template>
          </el-table-column>
          <el-table-column label="滚动期次" width="110" align="center">
            <template #default="{ row }">
              <span>{{ row.carryPeriods ?? 0 }}</span>
              <el-tag v-if="isEscalated(row)" type="danger" size="small" class="mc__lock">升级</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="责任人" width="110">
            <template #default="{ row }"><template v-if="row.handlerName">{{ row.handlerName }}</template><GadRefLabel v-else kind="person" :value="row.handlerId" :company-id="companyKey" /></template>
          </el-table-column>
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="diffStatusTagType(row.status)" size="small">
                {{ DIFF_STATUS_LABELS[row.status as keyof typeof DIFF_STATUS_LABELS] ?? row.status ?? '—' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="关联异常" width="120">
            <template #default="{ row }">{{ row.exceptionNo || '—' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="170" fixed="right">
            <template #default="{ row }">
              <el-button
                v-for="code in filterReconActions(row.availableActions)"
                :key="code"
                v-show="canReconAction(row, code)"
                link
                :type="code === 'CLOSE' ? 'success' : 'primary'"
                :disabled="reconBusy"
                @click="runReconAction(row, code)"
              >
                {{ RECONCILIATION_ACTION_LABELS[code] ?? code }}
              </el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty :image-size="72" description="暂无对账差异" />
          </template>
        </el-table>

        <el-pagination
          :current-page="reconQuery.pageNum"
          :page-size="reconQuery.pageSize"
          :total="reconTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          class="mc__pagination"
          @size-change="(size: number) => { reconQuery.pageSize = size; reconQuery.pageNum = 1; loadReconList() }"
          @current-change="(page: number) => { reconQuery.pageNum = page; loadReconList() }"
        />
      </el-tab-pane>
    </el-tabs>

    <!-- 生成 / 重跑结账批次 -->
    <el-dialog v-model="runVisible" title="生成结账批次" width="520px">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="mc__alert"
        title="已复核（生效）批次重跑须先反结账：重跑会重算期间净额并把旧批次置为「已被取代」。"
      />
      <el-form ref="runFormRef" :model="runForm" :rules="runRules" label-width="90px">
        <el-form-item label="结账期间" prop="periodKey">
          <el-input v-model="runForm.periodKey" maxlength="6" placeholder="yyyyMM，如 202512" />
        </el-form-item>
        <el-form-item label="批次类型" prop="batchType">
          <el-radio-group v-model="runForm.batchType">
            <el-radio value="PROVISIONAL">预结</el-radio>
            <el-radio value="FINAL">终结</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="runVisible = false">取消</el-button>
        <el-button type="primary" :loading="runSaving" @click="submitRun">生成快照</el-button>
      </template>
    </el-dialog>

    <!-- 复核对话框 -->
    <el-dialog v-model="reviewVisible" :title="`复核结账批次 - ${reviewNo}`" width="520px">
      <el-form label-width="90px">
        <el-form-item label="复核结论">
          <el-radio-group v-model="reviewForm.approved">
            <el-radio :value="true">通过（固化生效）</el-radio>
            <el-radio :value="false">驳回</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="复核意见" :required="!reviewForm.approved">
          <el-input
            v-model="reviewForm.opinion"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            :placeholder="reviewForm.approved ? '通过时意见选填' : '驳回原因必填'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="reviewBusy" @click="submitReview">提交复核</el-button>
      </template>
    </el-dialog>

    <!-- 差异登记 / 修改对话框 -->
    <el-dialog
      v-model="diffVisible"
      :title="diffMode === 'create' ? '登记对账差异' : '更正对账差异'"
      width="620px"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="mc__alert"
        title="差异必带左右口径与币种；跨币种不相减，财务侧缺失请留空（落 null，不填 0）。"
      />
      <el-form ref="diffFormRef" :model="diffForm" :rules="diffRules" label-width="110px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="归属期" prop="periodKey">
              <el-input v-model="diffForm.periodKey" maxlength="6" placeholder="yyyyMM" :disabled="diffMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="差异类型" prop="diffType">
              <el-select v-model="diffForm.diffType" placeholder="选择差异类型" style="width: 100%" :disabled="diffMode === 'edit'">
                <el-option v-for="(label, value) in DIFF_TYPE_LABELS" :key="value" :label="label" :value="value" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="8">
            <el-form-item label="GAD 侧金额" prop="leftAmount">
              <el-input v-model="diffForm.leftAmount" placeholder="必填小数" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="对手侧金额" prop="rightAmount">
              <el-input v-model="diffForm.rightAmount" placeholder="缺失留空" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="币种" prop="currencyCode">
              <el-input v-model="diffForm.currencyCode" maxlength="8" placeholder="如 CNY" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="责任人">
              <GadRefInput v-model="diffForm.handlerId" kind="user" :company-id="companyKey" clearable placeholder="请选择责任人" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源业务">
              <el-input v-model="diffForm.sourceBusinessType" placeholder="类型，选填" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="来源业务 ID">
          <el-input v-model="diffForm.sourceBusinessId" placeholder="选填" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="diffForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="diffVisible = false">取消</el-button>
        <el-button type="primary" :loading="diffSaving" @click="saveDiff">保存</el-button>
      </template>
    </el-dialog>

    <!-- 结账快照抽屉（按 snapshotType 分签，金额按币种分块不相加） -->
    <el-drawer v-model="snapshotVisible" :title="`结账快照 - ${snapshotBatch?.closeNo ?? ''}`" size="70%">
      <template v-if="snapshotBatch">
        <el-descriptions :column="3" border class="mc__desc">
          <el-descriptions-item label="期间">{{ snapshotBatch.periodKey }}</el-descriptions-item>
          <el-descriptions-item label="主币种">{{ amountText(snapshotBatch.currencyCode) }}</el-descriptions-item>
          <el-descriptions-item label="批次状态">
            {{ MONTH_CLOSE_STATE_LABELS[snapshotBatch.closeState as MonthCloseState] ?? snapshotBatch.closeState ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="采购额">{{ amountText(snapshotBatch.procurementAmount) }}</el-descriptions-item>
          <el-descriptions-item label="验收额">{{ amountText(snapshotBatch.acceptanceAmount) }}</el-descriptions-item>
          <el-descriptions-item label="发票额">{{ amountText(snapshotBatch.invoiceAmount) }}</el-descriptions-item>
          <el-descriptions-item label="付款额">{{ amountText(snapshotBatch.paymentAmount) }}</el-descriptions-item>
          <el-descriptions-item label="差额">{{ amountText(snapshotBatch.diffAmount) }}</el-descriptions-item>
          <el-descriptions-item label="数据缺失">
            {{ snapshotBatch.dataMissingFlags && snapshotBatch.dataMissingFlags.length ? snapshotBatch.dataMissingFlags.join('，') : '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="mc__alert"
          title="金额按币种分块展示，跨币种不相加；快照行为结账当时的冻结值。"
        />
        <div v-loading="snapshotLoading">
          <el-tabs v-if="snapshotTabs.length" v-model="activeSnapshotType">
            <el-tab-pane
              v-for="type in snapshotTabs"
              :key="type"
              :label="SNAPSHOT_TYPE_LABELS[type] ?? type"
              :name="type"
            >
              <el-table :data="snapshotByType.get(type) || []" border size="small">
                <el-table-column label="维度" min-width="220" show-overflow-tooltip>
                  <template #default="{ row }">{{ dimensionText(row.dimension) }}</template>
                </el-table-column>
                <el-table-column label="采购额" width="130" align="right">
                  <template #default="{ row }">{{ amountText(row.procurementAmount) }}</template>
                </el-table-column>
                <el-table-column label="验收额" width="130" align="right">
                  <template #default="{ row }">{{ amountText(row.acceptanceAmount) }}</template>
                </el-table-column>
                <el-table-column label="发票额" width="130" align="right">
                  <template #default="{ row }">{{ amountText(row.invoiceAmount) }}</template>
                </el-table-column>
                <el-table-column label="付款额" width="130" align="right">
                  <template #default="{ row }">{{ amountText(row.paymentAmount) }}</template>
                </el-table-column>
                <el-table-column label="行数" width="80" align="center">
                  <template #default="{ row }">{{ row.rowCount ?? '—' }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
          </el-tabs>
          <el-empty v-else-if="!snapshotLoading" :image-size="72" description="该批次暂无冻结快照" />
        </div>
      </template>
    </el-drawer>

    <!-- 对账差异详情抽屉 -->
    <el-drawer v-model="diffDetailVisible" title="对账差异详情" size="640px">
      <div v-loading="diffDetailLoading">
        <template v-if="diffDetail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="差异单号">{{ diffDetail.diffNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="diffStatusTagType(diffDetail.status)" size="small">
                {{ DIFF_STATUS_LABELS[diffDetail.status as keyof typeof DIFF_STATUS_LABELS] ?? diffDetail.status ?? '—' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="归属期">{{ diffDetail.periodKey || '—' }}</el-descriptions-item>
            <el-descriptions-item label="当前期">{{ diffDetail.currentPeriodKey || '—' }}</el-descriptions-item>
            <el-descriptions-item label="差异类型">
              {{ diffDetail.diffTypeName || DIFF_TYPE_LABELS[diffDetail.diffType as ReconciliationDiffType] || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="滚动期次">
              {{ diffDetail.carryPeriods ?? 0 }}
              <el-tag v-if="isEscalated(diffDetail)" type="danger" size="small">升级</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="GAD 侧金额">{{ amountText(diffDetail.leftAmount) }}</el-descriptions-item>
            <el-descriptions-item label="对手侧金额">{{ amountText(diffDetail.rightAmount) }}</el-descriptions-item>
            <el-descriptions-item label="差额">{{ amountText(diffDetail.diffAmount) }}</el-descriptions-item>
            <el-descriptions-item label="币种">{{ amountText(diffDetail.currencyCode) }}</el-descriptions-item>
            <el-descriptions-item label="责任人"><template v-if="diffDetail.handlerName">{{ diffDetail.handlerName }}</template><GadRefLabel v-else kind="person" :value="diffDetail.handlerId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="关联异常">{{ diffDetail.exceptionNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="维度" :span="2">{{ dimensionText(diffDetail.dimension) }}</el-descriptions-item>
            <el-descriptions-item label="处理结论" :span="2">{{ diffDetail.closeReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="关闭人"><template v-if="diffDetail.closedByName">{{ diffDetail.closedByName }}</template><GadRefLabel v-else kind="person" :value="diffDetail.closedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="关闭时间">{{ formatDateTime(diffDetail.closedAt) }}</el-descriptions-item>
          </el-descriptions>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-month-close {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mc__alert {
  margin-bottom: 8px;
}

.mc__filters {
  margin-top: 0;
}

.mc__toolbar {
  margin-bottom: 8px;
}

.mc__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.mc__lock {
  margin-left: 4px;
}

.mc__desc {
  margin-bottom: 8px;
}
</style>

