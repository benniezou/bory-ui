<script setup name="GadVisitorCheckout" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  createCheckout,
  getCheckout,
  listCheckouts,
  listPendingOverdue,
  listVisitorCheckinOptions,
  verifyOverdueCheckout
} from '@/api/gad/visitor/checkout'
import {
  approveExtension,
  createExtension,
  listExtensions
} from '@/api/gad/visitor/extension'
import type {
  CheckItemResult,
  CheckItemType,
  CheckoutCheckPayload,
  CheckoutCheckVO,
  CheckoutMethod,
  CheckoutResult,
  CheckoutVO,
  Id,
  PendingOverdueVO,
  VisitorCheckinOption
} from '@/types/gad/visitor/checkout'
import {
  CHECKIN_STATUS_LABELS,
  CHECKOUT_METHOD_LABELS,
  CHECKOUT_RESULT_LABELS,
  CHECK_ITEM_RESULT_LABELS,
  CHECK_ITEM_TYPE_LABELS
} from '@/types/gad/visitor/checkout'
import type { ExtensionDecision, ExtensionStatus, ExtensionVO } from '@/types/gad/visitor/extension'
import {
  EXTENSION_CONFIRM_RESULT_LABELS,
  EXTENSION_STATUS_LABELS
} from '@/types/gad/visitor/extension'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime, type TagType } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05 访客管理 - 离访管理页（菜单目录 checkout）。
 *
 * 三个页签（与后端 `/gad/visitor/checkout`、`/gad/visitor/extension` 合同一致）：
 * - 离访登记：登记离厂（含核验明细 checks 动态行）与详情（含 checks）；
 * - 超时未离厂：进入页签加载 `GET /checkout/pending-overdue`，核实离厂走后端 overdue-verify；
 * - 访问延期：申请延期 + 审批（PENDING 且 extension:approve）。
 *
 * 按钮显隐 = 记录状态 + 权限码 v-if，后端状态机强校验，动作失败原样透出后端中文提示。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  checkoutList: 'gad:visitor:checkout:list',
  checkoutAdd: 'gad:visitor:checkout:add',
  checkoutVerify: 'gad:visitor:checkout:verify',
  extensionQuery: 'gad:visitor:extension:query',
  extensionAdd: 'gad:visitor:extension:add',
  extensionApprove: 'gad:visitor:extension:approve',
  checkinList: 'gad:visitor:checkin:list'
} as const

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value)
}

/** 当前本地时间 yyyy-MM-dd HH:mm:ss（datetime 选择器 value-format 口径） */
function nowDateTime(): string {
  const now = new Date()
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`
}

function textOrDash(value?: string | number | null): string {
  const text = (value ?? '').toString().trim()
  return text === '' ? '—' : text
}

function booleanText(value?: boolean | null): string {
  if (value === true) return '是'
  if (value === false) return '否'
  return '—'
}

// ---------------------------------------------------------------- 枚举文案 / 标签色

function checkoutResultLabel(result?: string): string {
  if (!result) return '—'
  return CHECKOUT_RESULT_LABELS[result as CheckoutResult] ?? result
}

function checkoutResultTagType(result?: string): TagType {
  if (result === 'NORMAL') return 'success'
  if (result === 'EXCEPTION') return 'danger'
  if (result === 'REQUIRES_REVIEW') return 'warning'
  return 'info'
}

function checkoutMethodLabel(method?: string): string {
  if (!method) return '—'
  return CHECKOUT_METHOD_LABELS[method as CheckoutMethod] ?? method
}

function checkItemTypeLabel(type?: string): string {
  if (!type) return '—'
  return CHECK_ITEM_TYPE_LABELS[type as CheckItemType] ?? type
}

function checkItemResultLabel(result?: string): string {
  if (!result) return '—'
  return CHECK_ITEM_RESULT_LABELS[result as CheckItemResult] ?? result
}

function checkItemResultTagType(result?: string): TagType {
  if (result === 'MATCHED') return 'success'
  if (result === 'MISSING') return 'danger'
  if (result === 'DIFFERENT') return 'warning'
  return 'info'
}

function extensionStatusLabel(status?: string): string {
  if (!status) return '—'
  return EXTENSION_STATUS_LABELS[status as ExtensionStatus] ?? status
}

function extensionStatusTagType(status?: string): TagType {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'danger'
  if (status === 'PENDING') return 'warning'
  return 'info'
}

function extensionConfirmResultLabel(result?: string): string {
  if (!result) return '—'
  return EXTENSION_CONFIRM_RESULT_LABELS[result as ExtensionDecision] ?? result
}

// ---------------------------------------------------------------- 页签与入访登记下拉

type TabKey = 'checkout' | 'overdue' | 'extension'

function initialTab(): TabKey {
  if (checkPermi([PERM.checkoutList])) return 'checkout'
  if (checkPermi([PERM.checkoutVerify])) return 'overdue'
  if (checkPermi([PERM.extensionQuery])) return 'extension'
  return 'checkout'
}

const activeTab = ref<TabKey>(initialTab())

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

// ---------------------------------------------------------------- Tab1 离访登记列表

const checkoutLoading = ref(false)
const checkoutRows = ref<CheckoutVO[]>([])
const checkoutTotal = ref(0)
let checkoutRequestSeq = 0

const checkoutQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  checkoutResult: '' as CheckoutResult | '',
  dateRange: null as [string, string] | null
})

async function getCheckoutList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询离访登记')
    return
  }
  if (!checkPermi([PERM.checkoutList])) {
    ElMessage.warning('当前用户没有离访登记查询权限')
    return
  }
  const seq = checkoutRequestSeq + 1
  checkoutRequestSeq = seq
  checkoutLoading.value = true
  try {
    const result = await listCheckouts({
      companyId: companyKey.value,
      pageNum: checkoutQuery.pageNum,
      pageSize: checkoutQuery.pageSize,
      keyword: checkoutQuery.keyword.trim() || undefined,
      checkoutResult: checkoutQuery.checkoutResult || undefined,
      dateFrom: checkoutQuery.dateRange?.[0],
      dateTo: checkoutQuery.dateRange?.[1]
    })
    if (seq !== checkoutRequestSeq) return
    checkoutRows.value = result.rows
    checkoutTotal.value = result.total
  } catch (error) {
    if (seq !== checkoutRequestSeq) return
    checkoutRows.value = []
    checkoutTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === checkoutRequestSeq) checkoutLoading.value = false
  }
}

function handleCheckoutQuery(): void {
  checkoutQuery.pageNum = 1
  void getCheckoutList()
}

function resetCheckoutQuery(): void {
  checkoutQuery.keyword = ''
  checkoutQuery.checkoutResult = ''
  checkoutQuery.dateRange = null
  checkoutQuery.pageNum = 1
  void getCheckoutList()
}

function handleCheckoutSizeChange(size: number): void {
  checkoutQuery.pageSize = size
  checkoutQuery.pageNum = 1
  void getCheckoutList()
}

function handleCheckoutCurrentChange(page: number): void {
  checkoutQuery.pageNum = page
  void getCheckoutList()
}

// ---------------------------------------------------------------- 登记离厂对话框

interface CheckLine {
  checkItemType: CheckItemType
  sourceRecordId: string
  checkResult: CheckItemResult
  checkDescription: string
}

const checkoutDialogVisible = ref(false)
const checkoutSaving = ref(false)
const checkoutFormRef = ref<FormInstance>()
const checkoutChecks = ref<CheckLine[]>([])

const checkoutForm = reactive({
  checkinId: '' as Id,
  checkoutAt: '',
  checkoutGateLocationId: '',
  checkoutMethod: 'MANUAL' as CheckoutMethod,
  passReturned: false,
  belongingsChecked: false,
  vehicleChecked: false,
  hostConfirmed: false,
  exceptionNote: '',
  remark: ''
})

const checkoutRules = reactive<FormRules>({
  checkinId: [{ required: true, message: '请选择或填写入访登记 ID', trigger: ['blur', 'change'] }],
  checkoutMethod: [{ required: true, message: '请选择离厂方式', trigger: 'change' }]
})

function openCheckoutCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法登记离厂')
    return
  }
  Object.assign(checkoutForm, {
    checkinId: '',
    checkoutAt: '',
    checkoutGateLocationId: '',
    checkoutMethod: 'MANUAL' as CheckoutMethod,
    passReturned: false,
    belongingsChecked: false,
    vehicleChecked: false,
    hostConfirmed: false,
    exceptionNote: '',
    remark: ''
  })
  checkoutChecks.value = []
  checkoutDialogVisible.value = true
  void ensureCheckinOptions()
  void nextTick(() => {
    checkoutFormRef.value?.clearValidate()
  })
}

function addCheckLine(): void {
  checkoutChecks.value.push({
    checkItemType: 'PASS',
    sourceRecordId: '',
    checkResult: 'MATCHED',
    checkDescription: ''
  })
}

function removeCheckLine(index: number): void {
  checkoutChecks.value.splice(index, 1)
}

async function handleCheckoutSave(): Promise<void> {
  if (checkoutSaving.value) return
  const formEl = checkoutFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const checks: CheckoutCheckPayload[] = checkoutChecks.value.map((line: CheckLine) => ({
    checkItemType: line.checkItemType,
    sourceRecordId: line.sourceRecordId.trim() || undefined,
    checkResult: line.checkResult,
    checkDescription: line.checkDescription.trim() || undefined
  }))
  checkoutSaving.value = true
  try {
    await createCheckout({
      companyId: companyKey.value,
      checkinId: checkoutForm.checkinId.trim(),
      checkoutAt: checkoutForm.checkoutAt || undefined,
      checkoutGateLocationId: checkoutForm.checkoutGateLocationId.trim() || undefined,
      checkoutMethod: checkoutForm.checkoutMethod,
      passReturned: checkoutForm.passReturned,
      belongingsChecked: checkoutForm.belongingsChecked,
      vehicleChecked: checkoutForm.vehicleChecked,
      hostConfirmed: checkoutForm.hostConfirmed,
      exceptionNote: checkoutForm.exceptionNote.trim() || undefined,
      remark: checkoutForm.remark.trim() || undefined,
      checks
    })
    ElMessage.success('离厂登记已创建')
    checkoutDialogVisible.value = false
    await getCheckoutList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    checkoutSaving.value = false
  }
}

// ---------------------------------------------------------------- 离访详情抽屉

const checkoutDetailVisible = ref(false)
const checkoutDetailLoading = ref(false)
const checkoutDetail = ref<CheckoutVO | null>(null)
let checkoutDetailSeq = 0

async function openCheckoutDetail(id: Id): Promise<void> {
  checkoutDetail.value = null
  checkoutDetailVisible.value = true
  const seq = checkoutDetailSeq + 1
  checkoutDetailSeq = seq
  checkoutDetailLoading.value = true
  try {
    const loaded = await getCheckout(id, companyKey.value)
    if (seq !== checkoutDetailSeq) return
    checkoutDetail.value = loaded
  } catch (error) {
    if (seq !== checkoutDetailSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === checkoutDetailSeq) checkoutDetailLoading.value = false
  }
}

// ---------------------------------------------------------------- Tab2 超时未离厂

const overdueLoading = ref(false)
const overdueRows = ref<PendingOverdueVO[]>([])
let overdueRequestSeq = 0

async function loadOverdue(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询超时未离厂')
    return
  }
  if (!checkPermi([PERM.checkoutList]) && !checkPermi([PERM.checkoutVerify])) {
    ElMessage.warning('当前用户没有超时未离厂查询权限')
    return
  }
  const seq = overdueRequestSeq + 1
  overdueRequestSeq = seq
  overdueLoading.value = true
  try {
    const rows = await listPendingOverdue(companyKey.value)
    if (seq !== overdueRequestSeq) return
    overdueRows.value = rows
  } catch (error) {
    if (seq !== overdueRequestSeq) return
    overdueRows.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === overdueRequestSeq) overdueLoading.value = false
  }
}

const verifyVisible = ref(false)
const verifySaving = ref(false)
const verifyTarget = ref<PendingOverdueVO | null>(null)
const verifyFormRef = ref<FormInstance>()

const verifyForm = reactive({
  verifiedLeaveAt: '',
  checkoutGateLocationId: '',
  remark: ''
})

const verifyRules = reactive<FormRules>({
  verifiedLeaveAt: [{ required: true, message: '请选择核实离厂时间', trigger: 'change' }],
  remark: [
    { required: true, message: '请填写核实说明', trigger: 'blur' },
    { max: 500, message: '核实说明不能超过 500 字', trigger: 'blur' }
  ]
})

function openVerify(row: PendingOverdueVO): void {
  verifyTarget.value = row
  Object.assign(verifyForm, {
    verifiedLeaveAt: nowDateTime(),
    checkoutGateLocationId: '',
    remark: ''
  })
  verifyVisible.value = true
  void nextTick(() => {
    verifyFormRef.value?.clearValidate()
  })
}

async function handleVerifySave(): Promise<void> {
  if (verifySaving.value) return
  const target = verifyTarget.value
  if (!target) return
  const formEl = verifyFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const remark = verifyForm.remark.trim()
  if (remark === '') {
    ElMessage.warning('请填写核实说明')
    return
  }
  verifySaving.value = true
  try {
    await verifyOverdueCheckout({
      companyId: companyKey.value,
      checkinId: target.checkinId,
      verifiedLeaveAt: verifyForm.verifiedLeaveAt,
      checkoutGateLocationId: verifyForm.checkoutGateLocationId.trim() || undefined,
      remark
    })
    ElMessage.success('超时离厂已核实')
    verifyVisible.value = false
    await loadOverdue()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    verifySaving.value = false
  }
}

// ---------------------------------------------------------------- Tab3 访问延期列表

const extensionLoading = ref(false)
const extensionRows = ref<ExtensionVO[]>([])
const extensionTotal = ref(0)
const extensionBusy = ref(false)
let extensionRequestSeq = 0

const extensionQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  checkinId: '',
  status: '' as ExtensionStatus | ''
})

async function getExtensionList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询访问延期')
    return
  }
  if (!checkPermi([PERM.extensionQuery])) {
    ElMessage.warning('当前用户没有访问延期查询权限')
    return
  }
  const seq = extensionRequestSeq + 1
  extensionRequestSeq = seq
  extensionLoading.value = true
  try {
    const result = await listExtensions({
      companyId: companyKey.value,
      pageNum: extensionQuery.pageNum,
      pageSize: extensionQuery.pageSize,
      checkinId: extensionQuery.checkinId.trim() || undefined,
      status: extensionQuery.status || undefined
    })
    if (seq !== extensionRequestSeq) return
    extensionRows.value = result.rows
    extensionTotal.value = result.total
  } catch (error) {
    if (seq !== extensionRequestSeq) return
    extensionRows.value = []
    extensionTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === extensionRequestSeq) extensionLoading.value = false
  }
}

function handleExtensionQuery(): void {
  extensionQuery.pageNum = 1
  void getExtensionList()
}

function resetExtensionQuery(): void {
  extensionQuery.checkinId = ''
  extensionQuery.status = ''
  extensionQuery.pageNum = 1
  void getExtensionList()
}

function handleExtensionSizeChange(size: number): void {
  extensionQuery.pageSize = size
  extensionQuery.pageNum = 1
  void getExtensionList()
}

function handleExtensionCurrentChange(page: number): void {
  extensionQuery.pageNum = page
  void getExtensionList()
}

// ---------------------------------------------------------------- 申请延期对话框

const extDialogVisible = ref(false)
const extSaving = ref(false)
const extFormRef = ref<FormInstance>()

const extForm = reactive({
  checkinId: '' as Id,
  requestedLeaveAt: '',
  extensionReason: ''
})

const extRules = reactive<FormRules>({
  checkinId: [{ required: true, message: '请选择或填写入访登记 ID', trigger: ['blur', 'change'] }],
  requestedLeaveAt: [{ required: true, message: '请选择申请延期至', trigger: 'change' }],
  extensionReason: [{ required: true, message: '请填写延期原因', trigger: 'blur' }]
})

function openExtensionCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法申请延期')
    return
  }
  Object.assign(extForm, {
    checkinId: '',
    requestedLeaveAt: '',
    extensionReason: ''
  })
  extDialogVisible.value = true
  void ensureCheckinOptions()
  void nextTick(() => {
    extFormRef.value?.clearValidate()
  })
}

async function handleExtensionSave(): Promise<void> {
  if (extSaving.value) return
  const formEl = extFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  extSaving.value = true
  try {
    await createExtension({
      companyId: companyKey.value,
      checkinId: extForm.checkinId.trim(),
      requestedLeaveAt: extForm.requestedLeaveAt,
      extensionReason: extForm.extensionReason.trim()
    })
    ElMessage.success('延期申请已提交')
    extDialogVisible.value = false
    await getExtensionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    extSaving.value = false
  }
}

// ---------------------------------------------------------------- 审批延期对话框

const extApproveVisible = ref(false)
const extApproveSaving = ref(false)
const extApproveTarget = ref<ExtensionVO | null>(null)
const extApproveFormRef = ref<FormInstance>()

const extApproveForm = reactive({
  decision: 'APPROVED' as ExtensionDecision,
  comment: ''
})

const extApproveRules = computed<FormRules>(() => ({
  decision: [{ required: true, message: '请选择审批结论', trigger: 'change' }],
  comment:
    extApproveForm.decision === 'REJECTED'
      ? [{ required: true, message: '拒绝时请填写审批意见', trigger: 'blur' }]
      : []
}))

function openExtensionApprove(row: ExtensionVO): void {
  if (extensionBusy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  extApproveTarget.value = row
  Object.assign(extApproveForm, {
    decision: 'APPROVED' as ExtensionDecision,
    comment: ''
  })
  extApproveVisible.value = true
  void nextTick(() => {
    extApproveFormRef.value?.clearValidate()
  })
}

async function handleExtensionApprove(): Promise<void> {
  if (extApproveSaving.value) return
  const target = extApproveTarget.value
  if (!target) return
  const version = target.version
  if (version === undefined || version === null) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  const formEl = extApproveFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  const comment = extApproveForm.comment.trim()
  if (extApproveForm.decision === 'REJECTED' && comment === '') {
    ElMessage.warning('拒绝时请填写审批意见')
    return
  }
  extApproveSaving.value = true
  extensionBusy.value = true
  try {
    const decision = extApproveForm.decision
    await approveExtension(target.id, {
      companyId: companyKey.value,
      version,
      decision,
      comment: comment || undefined
    })
    ElMessage.success(decision === 'APPROVED' ? '延期申请已同意' : '延期申请已拒绝')
    extApproveVisible.value = false
    await getExtensionList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    extApproveSaving.value = false
    extensionBusy.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

function reloadActiveTab(): void {
  if (activeTab.value === 'checkout') {
    void getCheckoutList()
  } else if (activeTab.value === 'overdue') {
    void loadOverdue()
  } else {
    void getExtensionList()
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
  <div class="app-container gad-visitor-checkout">

    <el-tabs v-model="activeTab" class="vc__tabs">
      <!-- ============================ 离访登记 ============================ -->
      <el-tab-pane label="离访登记" name="checkout">
        <el-card shadow="never" class="vc__card">
          <el-form :inline="true" :model="checkoutQuery" class="vc__filters" @submit.prevent>
            <el-form-item label="关键字">
              <el-input
                v-model="checkoutQuery.keyword"
                clearable
                placeholder="离厂单号 / 访客姓名 / 入访登记号"
                style="width: 220px"
                @keyup.enter="handleCheckoutQuery"
              />
            </el-form-item>
            <el-form-item label="离访结果">
              <el-select v-model="checkoutQuery.checkoutResult" clearable placeholder="全部" style="width: 130px">
                <el-option
                  v-for="(label, value) in CHECKOUT_RESULT_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="离厂日期">
              <el-date-picker
                v-model="checkoutQuery.dateRange"
                type="daterange"
                value-format="YYYY-MM-DD"
                range-separator="至"
                start-placeholder="开始日期"
                end-placeholder="结束日期"
                style="width: 240px"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Search" @click="handleCheckoutQuery">查询</el-button>
              <el-button icon="Refresh" @click="resetCheckoutQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never" class="vc__card">
          <el-row :gutter="10" class="vc__toolbar">
            <el-col :span="1.5">
              <el-button
                v-if="checkPermi([PERM.checkoutAdd])"
                type="primary"
                plain
                icon="Plus"
                @click="openCheckoutCreate"
              >
                登记离厂
              </el-button>
            </el-col>
            <el-col :span="1.5">
              <el-button icon="Refresh" @click="getCheckoutList">刷新</el-button>
            </el-col>
          </el-row>

          <el-table v-loading="checkoutLoading" :data="checkoutRows" row-key="id" border>
            <el-table-column prop="checkoutNo" label="离厂单号" width="150" show-overflow-tooltip />
            <el-table-column label="入访登记号" width="150" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as CheckoutVO).checkinNo) }}</template>
            </el-table-column>
            <el-table-column label="访客姓名" width="100">
              <template #default="scope">{{ textOrDash((scope.row as CheckoutVO).visitorName) }}</template>
            </el-table-column>
            <el-table-column label="来访单位" min-width="150" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as CheckoutVO).organizationName) }}</template>
            </el-table-column>
            <el-table-column label="离厂时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as CheckoutVO).checkoutAt) }}</template>
            </el-table-column>
            <el-table-column label="离厂方式" width="90" align="center">
              <template #default="scope">{{ checkoutMethodLabel((scope.row as CheckoutVO).checkoutMethod) }}</template>
            </el-table-column>
            <el-table-column label="离访结果" width="100" align="center">
              <template #default="scope">
                <el-tag :type="checkoutResultTagType((scope.row as CheckoutVO).checkoutResult)" size="small">
                  {{ checkoutResultLabel((scope.row as CheckoutVO).checkoutResult) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="通行证已归还" width="110" align="center">
              <template #default="scope">{{ booleanText((scope.row as CheckoutVO).passReturned) }}</template>
            </el-table-column>
            <el-table-column label="异常说明" min-width="140" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as CheckoutVO).exceptionNote) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right">
              <template #default="scope">
                <el-button link type="primary" @click="openCheckoutDetail((scope.row as CheckoutVO).id)">详情</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无离访登记" />
            </template>
          </el-table>

          <el-pagination
            :current-page="checkoutQuery.pageNum"
            :page-size="checkoutQuery.pageSize"
            :total="checkoutTotal"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            class="vc__pagination"
            @size-change="handleCheckoutSizeChange"
            @current-change="handleCheckoutCurrentChange"
          />
        </el-card>
      </el-tab-pane>

      <!-- ============================ 超时未离厂 ============================ -->
      <el-tab-pane label="超时未离厂" name="overdue">
        <el-card shadow="never" class="vc__card">
          <el-row :gutter="10" class="vc__toolbar">
            <el-col :span="1.5">
              <el-button icon="Refresh" :loading="overdueLoading" @click="loadOverdue">刷新</el-button>
            </el-col>
            <el-col :span="1.5">
              <span class="vc__hint">超过预计离厂时间仍未登记离厂的入访记录</span>
            </el-col>
          </el-row>

          <el-table v-loading="overdueLoading" :data="overdueRows" row-key="checkinId" border>
            <el-table-column label="入访登记号" width="160" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as PendingOverdueVO).checkinNo) }}</template>
            </el-table-column>
            <el-table-column label="访客姓名" width="110">
              <template #default="scope">{{ textOrDash((scope.row as PendingOverdueVO).visitorName) }}</template>
            </el-table-column>
            <el-table-column label="来访单位" min-width="160" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as PendingOverdueVO).organizationName) }}</template>
            </el-table-column>
            <el-table-column label="入访登记时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as PendingOverdueVO).checkinAt) }}</template>
            </el-table-column>
            <el-table-column label="预计离厂时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as PendingOverdueVO).expectedLeaveAt) }}</template>
            </el-table-column>
            <el-table-column label="超时小时数" width="110" align="right">
              <template #default="scope">{{ textOrDash((scope.row as PendingOverdueVO).overdueHours) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="110" fixed="right">
              <template #default="scope">
                <el-button
                  v-if="checkPermi([PERM.checkoutVerify])"
                  link
                  type="primary"
                  @click="openVerify(scope.row as PendingOverdueVO)"
                >
                  核实离厂
                </el-button>
                <span v-else>—</span>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无超时未离厂记录" />
            </template>
          </el-table>
        </el-card>
      </el-tab-pane>

      <!-- ============================ 访问延期 ============================ -->
      <el-tab-pane label="访问延期" name="extension">
        <el-card shadow="never" class="vc__card">
          <el-form :inline="true" :model="extensionQuery" class="vc__filters" @submit.prevent>
            <el-form-item label="入访登记ID">
              <el-input
                v-model="extensionQuery.checkinId"
                clearable
                placeholder="入访登记 ID"
                style="width: 150px"
                @keyup.enter="handleExtensionQuery"
              />
            </el-form-item>
            <el-form-item label="状态">
              <el-select v-model="extensionQuery.status" clearable placeholder="全部" style="width: 130px">
                <el-option
                  v-for="(label, value) in EXTENSION_STATUS_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Search" @click="handleExtensionQuery">查询</el-button>
              <el-button icon="Refresh" @click="resetExtensionQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never" class="vc__card">
          <el-row :gutter="10" class="vc__toolbar">
            <el-col :span="1.5">
              <el-button
                v-if="checkPermi([PERM.extensionAdd])"
                type="primary"
                plain
                icon="Plus"
                @click="openExtensionCreate"
              >
                申请延期
              </el-button>
            </el-col>
            <el-col :span="1.5">
              <el-button icon="Refresh" @click="getExtensionList">刷新</el-button>
            </el-col>
          </el-row>

          <el-table v-loading="extensionLoading" :data="extensionRows" row-key="id" border>
            <el-table-column prop="checkinId" label="入访登记ID" width="150" show-overflow-tooltip />
            <el-table-column label="原预计离厂时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as ExtensionVO).originalLeaveAt) }}</template>
            </el-table-column>
            <el-table-column label="申请延期至" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as ExtensionVO).requestedLeaveAt) }}</template>
            </el-table-column>
            <el-table-column label="延期原因" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as ExtensionVO).extensionReason) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="100" align="center">
              <template #default="scope">
                <el-tag :type="extensionStatusTagType((scope.row as ExtensionVO).status)" size="small">
                  {{ extensionStatusLabel((scope.row as ExtensionVO).status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="审批结果" width="100" align="center">
              <template #default="scope">{{ extensionConfirmResultLabel((scope.row as ExtensionVO).confirmResult) }}</template>
            </el-table-column>
            <el-table-column label="确认时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as ExtensionVO).confirmedAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right">
              <template #default="scope">
                <el-button
                  v-if="(scope.row as ExtensionVO).status === 'PENDING' && checkPermi([PERM.extensionApprove])"
                  link
                  type="primary"
                  :disabled="extensionBusy"
                  @click="openExtensionApprove(scope.row as ExtensionVO)"
                >
                  审批
                </el-button>
                <span v-else>—</span>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无访问延期申请" />
            </template>
          </el-table>

          <el-pagination
            :current-page="extensionQuery.pageNum"
            :page-size="extensionQuery.pageSize"
            :total="extensionTotal"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            class="vc__pagination"
            @size-change="handleExtensionSizeChange"
            @current-change="handleExtensionCurrentChange"
          />
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- ============================ 登记离厂对话框 ============================ -->
    <el-dialog v-model="checkoutDialogVisible" title="登记离厂" width="900px">
      <el-form ref="checkoutFormRef" :model="checkoutForm" :rules="checkoutRules" label-width="110px">
        <el-form-item label="入访登记" prop="checkinId">
          <el-select
            v-if="checkinSelectEnabled"
            v-model="checkoutForm.checkinId"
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
          <el-input v-else v-model="checkoutForm.checkinId" clearable placeholder="请输入入访登记 ID" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="离厂时间">
              <el-date-picker
                v-model="checkoutForm.checkoutAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空取当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="离厂门岗">
              <GadRefInput v-model="checkoutForm.checkoutGateLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择离厂门岗" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="离厂方式" prop="checkoutMethod">
              <el-select v-model="checkoutForm.checkoutMethod" style="width: 100%">
                <el-option
                  v-for="(label, value) in CHECKOUT_METHOD_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="离厂核验">
              <el-checkbox v-model="checkoutForm.passReturned">通行证已归还</el-checkbox>
              <el-checkbox v-model="checkoutForm.belongingsChecked">物品已核</el-checkbox>
              <el-checkbox v-model="checkoutForm.vehicleChecked">车辆已核</el-checkbox>
              <el-checkbox v-model="checkoutForm.hostConfirmed">接待人已确认</el-checkbox>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="异常说明">
          <el-input v-model="checkoutForm.exceptionNote" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="checkoutForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
        </el-form-item>
        <el-form-item label="核验明细">
          <el-table :data="checkoutChecks" border size="small">
            <el-table-column label="核验项目" width="130">
              <template #default="scope">
                <el-select v-model="scope.row.checkItemType" placeholder="请选择" style="width: 100%">
                  <el-option
                    v-for="(label, value) in CHECK_ITEM_TYPE_LABELS"
                    :key="value"
                    :label="label"
                    :value="value"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="来源记录ID" width="150">
              <template #default="scope">
                <el-input v-model="scope.row.sourceRecordId" placeholder="选填" />
              </template>
            </el-table-column>
            <el-table-column label="核验结果" width="120">
              <template #default="scope">
                <el-select v-model="scope.row.checkResult" placeholder="请选择" style="width: 100%">
                  <el-option
                    v-for="(label, value) in CHECK_ITEM_RESULT_LABELS"
                    :key="value"
                    :label="label"
                    :value="value"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="核验说明" min-width="160">
              <template #default="scope">
                <el-input v-model="scope.row.checkDescription" placeholder="选填" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="70" align="center">
              <template #default="scope">
                <el-button link type="danger" @click="removeCheckLine(scope.$index)">删除</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <span class="vc__hint">暂无核验明细，可按需添加（通行证归还 / 物品核验 / 车辆核验等）</span>
            </template>
          </el-table>
          <el-button link type="primary" icon="Plus" class="vc__addline" @click="addCheckLine">添加核验行</el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="checkoutDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="checkoutSaving" @click="handleCheckoutSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 离访详情抽屉 ============================ -->
    <el-drawer v-model="checkoutDetailVisible" title="离访登记详情" size="760px">
      <div v-loading="checkoutDetailLoading">
        <template v-if="checkoutDetail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="离厂单号">{{ checkoutDetail.checkoutNo }}</el-descriptions-item>
            <el-descriptions-item label="离访结果">
              <el-tag :type="checkoutResultTagType(checkoutDetail.checkoutResult)" size="small">
                {{ checkoutResultLabel(checkoutDetail.checkoutResult) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="入访登记ID">{{ checkoutDetail.checkinId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="入访登记号">{{ textOrDash(checkoutDetail.checkinNo) }}</el-descriptions-item>
            <el-descriptions-item label="访客"><GadRefLabel kind="visitor" :value="checkoutDetail.visitorId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="访客姓名">{{ textOrDash(checkoutDetail.visitorName) }}</el-descriptions-item>
            <el-descriptions-item label="来访单位" :span="2">{{ textOrDash(checkoutDetail.organizationName) }}</el-descriptions-item>
            <el-descriptions-item label="离厂时间">{{ formatDateTime(checkoutDetail.checkoutAt) }}</el-descriptions-item>
            <el-descriptions-item label="离厂门岗"><GadRefLabel kind="location" :value="checkoutDetail.checkoutGateLocationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="离厂方式">{{ checkoutMethodLabel(checkoutDetail.checkoutMethod) }}</el-descriptions-item>
            <el-descriptions-item label="离厂操作人"><GadRefLabel kind="person" :value="checkoutDetail.checkoutOperatorId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="通行证已归还">{{ booleanText(checkoutDetail.passReturned) }}</el-descriptions-item>
            <el-descriptions-item label="物品已核">{{ booleanText(checkoutDetail.belongingsChecked) }}</el-descriptions-item>
            <el-descriptions-item label="车辆已核">{{ booleanText(checkoutDetail.vehicleChecked) }}</el-descriptions-item>
            <el-descriptions-item label="接待人已确认">{{ booleanText(checkoutDetail.hostConfirmed) }}</el-descriptions-item>
            <el-descriptions-item label="异常说明" :span="2">{{ textOrDash(checkoutDetail.exceptionNote) }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ textOrDash(checkoutDetail.remark) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(checkoutDetail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="checkoutDetail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(checkoutDetail.updatedAt) }}</el-descriptions-item>
            <el-descriptions-item label="版本">{{ checkoutDetail.version ?? '—' }}</el-descriptions-item>
          </el-descriptions>

          <div class="vc__section-title">离厂核验明细</div>
          <el-table :data="checkoutDetail.checks || []" border size="small">
            <el-table-column label="核验项目" width="100" align="center">
              <template #default="scope">{{ checkItemTypeLabel((scope.row as CheckoutCheckVO).checkItemType) }}</template>
            </el-table-column>
            <el-table-column label="来源记录ID" width="150" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as CheckoutCheckVO).sourceRecordId) }}</template>
            </el-table-column>
            <el-table-column label="核验结果" width="90" align="center">
              <template #default="scope">
                <el-tag :type="checkItemResultTagType((scope.row as CheckoutCheckVO).checkResult)" size="small">
                  {{ checkItemResultLabel((scope.row as CheckoutCheckVO).checkResult) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="核验说明" min-width="160" show-overflow-tooltip>
              <template #default="scope">{{ textOrDash((scope.row as CheckoutCheckVO).checkDescription) }}</template>
            </el-table-column>
            <el-table-column label="核验时间" width="160">
              <template #default="scope">{{ formatDateTime((scope.row as CheckoutCheckVO).checkedAt) }}</template>
            </el-table-column>
            <template #empty>
              <span class="vc__hint">暂无核验明细</span>
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>

    <!-- ============================ 核实离厂对话框 ============================ -->
    <el-dialog v-model="verifyVisible" title="核实离厂" width="560px">
      <el-form ref="verifyFormRef" :model="verifyForm" :rules="verifyRules" label-width="110px">
        <el-form-item v-if="verifyTarget" label="入访登记">
          <span>{{ verifyTarget.checkinNo || verifyTarget.checkinId }}｜{{ verifyTarget.visitorName || '—' }}</span>
        </el-form-item>
        <el-form-item label="核实离厂时间" prop="verifiedLeaveAt">
          <el-date-picker
            v-model="verifyForm.verifiedLeaveAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择核实离厂时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="离厂门岗">
          <GadRefInput v-model="verifyForm.checkoutGateLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择离厂门岗" />
        </el-form-item>
        <el-form-item label="核实说明" prop="remark">
          <el-input
            v-model="verifyForm.remark"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="必填，不超过 500 字"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="verifyVisible = false">取消</el-button>
        <el-button type="primary" :loading="verifySaving" @click="handleVerifySave">确定</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 申请延期对话框 ============================ -->
    <el-dialog v-model="extDialogVisible" title="申请延期" width="560px">
      <el-form ref="extFormRef" :model="extForm" :rules="extRules" label-width="110px">
        <el-form-item label="入访登记" prop="checkinId">
          <el-select
            v-if="checkinSelectEnabled"
            v-model="extForm.checkinId"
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
          <el-input v-else v-model="extForm.checkinId" clearable placeholder="请输入入访登记 ID" />
        </el-form-item>
        <el-form-item label="延期至" prop="requestedLeaveAt">
          <el-date-picker
            v-model="extForm.requestedLeaveAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择申请延期后的离厂时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="延期原因" prop="extensionReason">
          <el-input
            v-model="extForm.extensionReason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="请填写延期原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="extDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="extSaving" @click="handleExtensionSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- ============================ 审批延期对话框 ============================ -->
    <el-dialog v-model="extApproveVisible" title="延期审批" width="520px">
      <el-form ref="extApproveFormRef" :model="extApproveForm" :rules="extApproveRules" label-width="90px">
        <template v-if="extApproveTarget">
          <el-form-item label="入访登记">
            <span>{{ extApproveTarget.checkinId }}</span>
          </el-form-item>
          <el-form-item label="延期至">
            <span>{{ formatDateTime(extApproveTarget.requestedLeaveAt) }}</span>
          </el-form-item>
          <el-form-item label="延期原因">
            <span>{{ textOrDash(extApproveTarget.extensionReason) }}</span>
          </el-form-item>
        </template>
        <el-form-item label="审批结论" prop="decision">
          <el-radio-group v-model="extApproveForm.decision">
            <el-radio value="APPROVED">同意</el-radio>
            <el-radio value="REJECTED">拒绝</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="审批意见" prop="comment">
          <el-input
            v-model="extApproveForm.comment"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="拒绝时必填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="extApproveVisible = false">取消</el-button>
        <el-button type="primary" :loading="extApproveSaving" @click="handleExtensionApprove">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.gad-visitor-checkout {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vc__alert {
  margin-bottom: 4px;
}

.vc__card {
  margin-bottom: 10px;
}

.vc__filters {
  margin-bottom: 0;
}

.vc__toolbar {
  margin-bottom: 8px;
  align-items: center;
}

.vc__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.vc__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.vc__addline {
  margin-top: 8px;
}

.vc__section-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
</style>
