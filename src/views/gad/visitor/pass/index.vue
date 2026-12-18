<script setup name="GadVisitorPass" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  extendPass,
  getPass,
  getPassCredential,
  issuePass,
  listPasses,
  lostPass,
  returnPass,
  revokePass
} from '@/api/gad/visitor/pass'
import { listAccessEvents, reportAccessEvent } from '@/api/gad/visitor/access-event'
import { listCheckins } from '@/api/gad/visitor/checkin'
import type {
  Id,
  VisitorAccessDirection,
  VisitorAccessEventReportPayload,
  VisitorAccessEventVO,
  VisitorAccessResult,
  VisitorPassAccessType,
  VisitorPassCredentialVO,
  VisitorPassIssuePayload,
  VisitorPassLocationInput,
  VisitorPassStatus,
  VisitorPassType,
  VisitorPassVO
} from '@/types/gad/visitor/pass'
import {
  ACCESS_DIRECTION_LABELS,
  ACCESS_EVENT_SOURCE_OPTIONS,
  ACCESS_RESULT_LABELS,
  PASS_ACCESS_TYPE_LABELS,
  PASS_STATUS_LABELS,
  PASS_TYPE_LABELS,
  accessDirectionLabel,
  accessEventSourceLabel,
  accessResultLabel,
  accessResultTagType,
  passAccessTypeLabel,
  passChangeTypeLabel,
  passStatusLabel,
  passStatusTagType,
  passTypeLabel
} from '@/types/gad/visitor/pass'
import type { VisitorCheckinVO } from '@/types/gad/visitor/checkin'
import { checkinStatusLabel } from '@/types/gad/visitor/checkin'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05.1.7 访客通行证与门禁事件页（menuDir = pass）。
 *
 * 口径（与后端 `/gad/visitor/pass`、`/gad/visitor/access-event` 合同一致）：
 * - Tab1 通行证：发放（带 locations 嵌套）、凭证（ACTIVE 可查）、延期、归还、撤销（原因必填）、挂失（原因可选）；
 *   动作仅对 ACTIVE 状态开放并校验权限码，失败原样透出后端提示（如有效期超过 12 小时）；
 * - Tab2 门禁事件：按入访单/通行证/地点/方向/结果/日期查询，人工上报事件（passId/passCardNo/checkinId 选填）；
 * - 凭证 payload/signature 与历史快照只读展示；写接口均带 Idempotency-Key。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:visitor:pass:list',
  query: 'gad:visitor:pass:query',
  issue: 'gad:visitor:pass:issue',
  returnPass: 'gad:visitor:pass:return',
  revoke: 'gad:visitor:pass:revoke',
  extend: 'gad:visitor:pass:extend',
  lost: 'gad:visitor:pass:lost',
  accessQuery: 'gad:visitor:access:query',
  accessReport: 'gad:visitor:access:report',
  checkinList: 'gad:visitor:checkin:list'
} as const

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

/** 文本框 / 下拉清空（可能为 undefined/null）后的安全 trim */
function textOf(value?: string | null): string {
  return (value ?? '').trim()
}

/** 快照文本：合法 JSON 自动缩进，否则原样展示 */
function snapshotText(value?: string | null): string {
  const text = (value ?? '').trim()
  if (text === '') return '—'
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

function checkinOptionLabel(item: VisitorCheckinVO): string {
  return `${item.checkinNo || '—'}｜${item.visitorName || '—'}｜${checkinStatusLabel(item.status)}`
}

const activeTab = ref<string>('pass')
const busy = ref(false)

// ---------------------------------------------------------------- 通行证列表

const passLoading = ref(false)
const passRows = ref<VisitorPassVO[]>([])
const passTotal = ref(0)

const passQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  passStatus: '' as VisitorPassStatus | '',
  passType: '' as VisitorPassType | '',
  checkinId: '',
  visitorId: ''
})

/** 竞态守卫：翻页 / 切条件时旧请求回包一律丢弃 */
let passRequestSeq = 0

async function getPassList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询通行证')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有通行证查询权限')
    return
  }
  const seq = passRequestSeq + 1
  passRequestSeq = seq
  passLoading.value = true
  try {
    const result = await listPasses({
      companyId: companyKey.value,
      pageNum: passQuery.pageNum,
      pageSize: passQuery.pageSize,
      keyword: passQuery.keyword.trim() || undefined,
      passStatus: passQuery.passStatus || undefined,
      passType: passQuery.passType || undefined,
      checkinId: passQuery.checkinId.trim() || undefined,
      visitorId: passQuery.visitorId.trim() || undefined
    })
    if (seq !== passRequestSeq) return
    passRows.value = result.rows
    passTotal.value = result.total
  } catch (error) {
    if (seq !== passRequestSeq) return
    passRows.value = []
    passTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === passRequestSeq) passLoading.value = false
  }
}

function handlePassQuery(): void {
  passQuery.pageNum = 1
  void getPassList()
}

function resetPassQuery(): void {
  passQuery.keyword = ''
  passQuery.passStatus = ''
  passQuery.passType = ''
  passQuery.checkinId = ''
  passQuery.visitorId = ''
  passQuery.pageNum = 1
  void getPassList()
}

// ---------------------------------------------------------------- 发放通行证对话框

interface IssueLocationRow {
  locationId: Id
  accessType: VisitorPassAccessType
  validFrom: string
  validTo: string
}

interface IssueFormState {
  checkinId: Id
  passType: VisitorPassType
  passCardNo: string
  validFrom: string
  validTo: string
  remark: string
}

const issueVisible = ref(false)
const issueFormRef = ref<FormInstance>()
const issueSaving = ref(false)

const issueForm = reactive<IssueFormState>({
  checkinId: '',
  passType: 'TEMPORARY',
  passCardNo: '',
  validFrom: '',
  validTo: '',
  remark: ''
})

const issueLocations = ref<IssueLocationRow[]>([])

const issueRules = reactive<FormRules>({
  checkinId: [{ required: true, message: '请选择或填写入访单 ID', trigger: ['blur', 'change'] }],
  passCardNo: [{ required: true, message: '请输入通行卡号', trigger: 'blur' }],
  validFrom: [{ required: true, message: '请选择生效时间', trigger: 'change' }],
  validTo: [{ required: true, message: '请选择失效时间', trigger: 'change' }]
})

const checkinOptions = ref<VisitorCheckinVO[]>([])
const checkinLoading = ref(false)

async function loadCheckinOptions(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.checkinList])) return
  checkinLoading.value = true
  try {
    const page = await listCheckins({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    checkinOptions.value = page.rows
  } catch (error) {
    checkinOptions.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    checkinLoading.value = false
  }
}

function openIssue(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法发放通行证')
    return
  }
  if (!checkPermi([PERM.issue])) {
    ElMessage.warning('当前用户没有发放通行证权限')
    return
  }
  Object.assign(issueForm, {
    checkinId: '',
    passType: 'TEMPORARY' as VisitorPassType,
    passCardNo: '',
    validFrom: '',
    validTo: '',
    remark: ''
  })
  issueLocations.value = []
  issueVisible.value = true
  if (checkPermi([PERM.checkinList])) {
    void loadCheckinOptions()
  }
}

function addIssueLocation(): void {
  issueLocations.value.push({ locationId: '', accessType: 'ALLOW', validFrom: '', validTo: '' })
}

function removeIssueLocation(index: number): void {
  issueLocations.value.splice(index, 1)
}

function validateIssueLocations(): boolean {
  for (const [index, row] of issueLocations.value.entries()) {
    if (row.locationId.trim() === '') {
      ElMessage.warning(`第 ${index + 1} 个通行地点缺少 locationId`)
      return false
    }
  }
  return true
}

function buildIssuePayload(): VisitorPassIssuePayload {
  const locations: VisitorPassLocationInput[] = issueLocations.value.map(
    (row: IssueLocationRow): VisitorPassLocationInput => ({
      locationId: textOf(row.locationId),
      accessType: row.accessType,
      validFrom: row.validFrom || undefined,
      validTo: row.validTo || undefined
    })
  )
  return {
    companyId: companyKey.value,
    checkinId: textOf(issueForm.checkinId),
    passType: issueForm.passType,
    passCardNo: textOf(issueForm.passCardNo),
    validFrom: issueForm.validFrom || '',
    validTo: issueForm.validTo || '',
    locations,
    remark: textOf(issueForm.remark) || undefined
  }
}

async function handleIssueSubmit(): Promise<void> {
  if (issueSaving.value) return
  const formEl = issueFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  if (textOf(issueForm.checkinId) === '') {
    ElMessage.warning('请选择或填写入访单 ID')
    return
  }
  if (textOf(issueForm.passCardNo) === '') {
    ElMessage.warning('请输入通行卡号')
    return
  }
  const validFrom = issueForm.validFrom || ''
  const validTo = issueForm.validTo || ''
  if (validFrom === '' || validTo === '') {
    ElMessage.warning('请选择有效期起止时间')
    return
  }
  if (validTo <= validFrom) {
    ElMessage.warning('失效时间必须晚于生效时间')
    return
  }
  if (!validateIssueLocations()) return
  issueSaving.value = true
  try {
    await issuePass(buildIssuePayload())
    ElMessage.success('通行证已发放')
    issueVisible.value = false
    await getPassList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    issueSaving.value = false
  }
}

// ---------------------------------------------------------------- 延期对话框

const extendVisible = ref(false)
const extendTarget = ref<VisitorPassVO | null>(null)
const extendFormRef = ref<FormInstance>()
const extendSaving = ref(false)

const extendForm = reactive({
  newValidTo: '',
  reason: ''
})

const extendRules = reactive<FormRules>({
  newValidTo: [{ required: true, message: '请选择新的失效时间', trigger: 'change' }],
  reason: [{ required: true, message: '请输入延期原因', trigger: 'blur' }]
})

function openExtend(row: VisitorPassVO): void {
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法延期通行证')
    return
  }
  extendTarget.value = row
  extendForm.newValidTo = ''
  extendForm.reason = ''
  extendVisible.value = true
}

async function handleExtendSubmit(): Promise<void> {
  if (extendSaving.value) return
  const target = extendTarget.value
  if (!target) return
  if (target.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const formEl = extendFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  if (!extendForm.newValidTo) {
    ElMessage.warning('请选择新的失效时间')
    return
  }
  if (extendForm.reason.trim() === '') {
    ElMessage.warning('请输入延期原因')
    return
  }
  extendSaving.value = true
  try {
    await extendPass(target.id, {
      companyId: companyKey.value,
      version: target.version,
      newValidTo: extendForm.newValidTo,
      reason: extendForm.reason.trim()
    })
    ElMessage.success('通行证已延期')
    extendVisible.value = false
    await getPassList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    extendSaving.value = false
  }
}

// ---------------------------------------------------------------- 撤销对话框

const revokeVisible = ref(false)
const revokeTarget = ref<VisitorPassVO | null>(null)
const revokeFormRef = ref<FormInstance>()
const revokeSaving = ref(false)

const revokeForm = reactive({
  reason: ''
})

const revokeRules = reactive<FormRules>({
  reason: [{ required: true, message: '请输入撤销原因', trigger: 'blur' }]
})

function openRevoke(row: VisitorPassVO): void {
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法撤销通行证')
    return
  }
  revokeTarget.value = row
  revokeForm.reason = ''
  revokeVisible.value = true
}

async function handleRevokeSubmit(): Promise<void> {
  if (revokeSaving.value) return
  const target = revokeTarget.value
  if (!target) return
  if (target.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const formEl = revokeFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  if (revokeForm.reason.trim() === '') {
    ElMessage.warning('请输入撤销原因')
    return
  }
  revokeSaving.value = true
  try {
    await revokePass(target.id, {
      companyId: companyKey.value,
      version: target.version,
      reason: revokeForm.reason.trim()
    })
    ElMessage.success('通行证已撤销')
    revokeVisible.value = false
    await getPassList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    revokeSaving.value = false
  }
}

// ---------------------------------------------------------------- 挂失对话框

const lostVisible = ref(false)
const lostTarget = ref<VisitorPassVO | null>(null)
const lostSaving = ref(false)

const lostForm = reactive({
  reason: ''
})

function openLost(row: VisitorPassVO): void {
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法挂失通行证')
    return
  }
  lostTarget.value = row
  lostForm.reason = ''
  lostVisible.value = true
}

async function handleLostSubmit(): Promise<void> {
  if (lostSaving.value) return
  const target = lostTarget.value
  if (!target) return
  if (target.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  lostSaving.value = true
  try {
    await lostPass(target.id, {
      companyId: companyKey.value,
      version: target.version,
      reason: lostForm.reason.trim() || undefined
    })
    ElMessage.success('通行证已挂失')
    lostVisible.value = false
    await getPassList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    lostSaving.value = false
  }
}

// ---------------------------------------------------------------- 归还

async function handleReturn(row: VisitorPassVO): Promise<void> {
  if (busy.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法归还通行证')
    return
  }
  if (!checkPermi([PERM.returnPass])) {
    ElMessage.warning('当前用户没有归还通行证权限')
    return
  }
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    await ElMessageBox.confirm(
      `确认归还通行证 ${row.passNo || row.id}（卡号 ${row.passCardNo || '—'}）？`,
      '归还确认',
      { confirmButtonText: '确认归还', cancelButtonText: '取消', type: 'warning' }
    )
    await returnPass(row.id, { companyId: companyKey.value, version: row.version })
    ElMessage.success('通行证已归还')
    await getPassList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await getPassList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 凭证对话框

const credentialVisible = ref(false)
const credentialLoading = ref(false)
const credentialTarget = ref<VisitorPassVO | null>(null)
const credential = ref<VisitorPassCredentialVO | null>(null)
let credentialRequestSeq = 0

async function loadCredential(id: Id): Promise<void> {
  const seq = credentialRequestSeq + 1
  credentialRequestSeq = seq
  credentialLoading.value = true
  try {
    const result = await getPassCredential(id, companyKey.value)
    if (seq !== credentialRequestSeq) return
    credential.value = result
  } catch (error) {
    if (seq !== credentialRequestSeq) return
    credential.value = null
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === credentialRequestSeq) credentialLoading.value = false
  }
}

function openCredential(row: VisitorPassVO): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询通行凭证')
    return
  }
  if (!checkPermi([PERM.query])) {
    ElMessage.warning('当前用户没有通行证查询权限')
    return
  }
  credentialTarget.value = row
  credential.value = null
  credentialVisible.value = true
  void loadCredential(row.id)
}

function refreshCredential(): void {
  if (!credentialTarget.value) return
  void loadCredential(credentialTarget.value.id)
}

// ---------------------------------------------------------------- 通行证详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<VisitorPassVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: VisitorPassVO): Promise<void> {
  detail.value = null
  detailVisible.value = true
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const loaded = await getPass(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = loaded
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 门禁事件列表

const eventLoading = ref(false)
const eventRows = ref<VisitorAccessEventVO[]>([])
const eventTotal = ref(0)

const eventQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  checkinId: '',
  passId: '',
  locationId: '',
  direction: '',
  accessResult: '' as VisitorAccessResult | '',
  dateRange: null as [string, string] | null
})

let eventRequestSeq = 0

async function getEventList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询门禁事件')
    return
  }
  if (!checkPermi([PERM.accessQuery])) {
    ElMessage.warning('当前用户没有门禁事件查询权限')
    return
  }
  const seq = eventRequestSeq + 1
  eventRequestSeq = seq
  eventLoading.value = true
  try {
    const result = await listAccessEvents({
      companyId: companyKey.value,
      pageNum: eventQuery.pageNum,
      pageSize: eventQuery.pageSize,
      checkinId: eventQuery.checkinId.trim() || undefined,
      passId: eventQuery.passId.trim() || undefined,
      locationId: eventQuery.locationId.trim() || undefined,
      direction: eventQuery.direction || undefined,
      accessResult: eventQuery.accessResult || undefined,
      dateFrom: eventQuery.dateRange?.[0],
      dateTo: eventQuery.dateRange?.[1]
    })
    if (seq !== eventRequestSeq) return
    eventRows.value = result.rows
    eventTotal.value = result.total
  } catch (error) {
    if (seq !== eventRequestSeq) return
    eventRows.value = []
    eventTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === eventRequestSeq) eventLoading.value = false
  }
}

function handleEventQuery(): void {
  eventQuery.pageNum = 1
  void getEventList()
}

function resetEventQuery(): void {
  eventQuery.checkinId = ''
  eventQuery.passId = ''
  eventQuery.locationId = ''
  eventQuery.direction = ''
  eventQuery.accessResult = ''
  eventQuery.dateRange = null
  eventQuery.pageNum = 1
  void getEventList()
}

// ---------------------------------------------------------------- 上报通行事件对话框

interface EventReportFormState {
  passId: Id
  passCardNo: string
  checkinId: Id
  locationId: Id
  gateName: string
  direction: VisitorAccessDirection | ''
  eventAt: string
  eventSource: string
  deviceEventId: string
  rawEventSnapshot: string
}

const reportVisible = ref(false)
const reportFormRef = ref<FormInstance>()
const reportSaving = ref(false)

const reportForm = reactive<EventReportFormState>({
  passId: '',
  passCardNo: '',
  checkinId: '',
  locationId: '',
  gateName: '',
  direction: '',
  eventAt: '',
  eventSource: 'MANUAL',
  deviceEventId: '',
  rawEventSnapshot: ''
})

const reportRules = reactive<FormRules>({
  locationId: [{ required: true, message: '请输入通行地点 ID', trigger: 'blur' }],
  direction: [{ required: true, message: '请选择通行方向', trigger: 'change' }]
})

function openReport(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法上报通行事件')
    return
  }
  if (!checkPermi([PERM.accessReport])) {
    ElMessage.warning('当前用户没有上报通行事件权限')
    return
  }
  Object.assign(reportForm, {
    passId: '',
    passCardNo: '',
    checkinId: '',
    locationId: '',
    gateName: '',
    direction: '' as VisitorAccessDirection | '',
    eventAt: '',
    eventSource: 'MANUAL',
    deviceEventId: '',
    rawEventSnapshot: ''
  })
  reportVisible.value = true
}

async function handleReportSubmit(): Promise<void> {
  if (reportSaving.value) return
  const formEl = reportFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  const locationId = textOf(reportForm.locationId)
  if (locationId === '') {
    ElMessage.warning('请输入通行地点 ID')
    return
  }
  const direction = reportForm.direction
  if (direction === '') {
    ElMessage.warning('请选择通行方向')
    return
  }
  const payload: VisitorAccessEventReportPayload = {
    companyId: companyKey.value,
    passId: textOf(reportForm.passId) || undefined,
    passCardNo: textOf(reportForm.passCardNo) || undefined,
    checkinId: textOf(reportForm.checkinId) || undefined,
    locationId,
    gateName: textOf(reportForm.gateName) || undefined,
    direction,
    eventAt: reportForm.eventAt || undefined,
    eventSource: textOf(reportForm.eventSource) || 'MANUAL',
    deviceEventId: textOf(reportForm.deviceEventId) || undefined,
    rawEventSnapshot: textOf(reportForm.rawEventSnapshot) || undefined
  }
  reportSaving.value = true
  try {
    await reportAccessEvent(payload)
    ElMessage.success('通行事件已上报')
    reportVisible.value = false
    await getEventList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reportSaving.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

watch(activeTab, (tab: string) => {
  if (tab === 'event') {
    void getEventList()
  } else {
    void getPassList()
  }
})

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    passQuery.pageNum = 1
    eventQuery.pageNum = 1
    if (activeTab.value === 'event') {
      void getEventList()
    } else {
      void getPassList()
    }
  }
})

onMounted(() => {
  void getPassList()
})
</script>

<template>
  <div class="app-container visitor-pass">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="vp__alert"
      title="通行证仅对有效（ACTIVE）状态开放凭证查询、延期、归还、撤销与挂失；门禁事件支持按条件检索与人工上报。"
      description="有效期不超过 12 小时且不超过申报离开时间由服务端裁决；撤销原因必填，挂失原因可选。"
    />

    <el-tabs v-model="activeTab" class="vp__tabs">
      <!-- Tab1 通行证 -->
      <el-tab-pane label="通行证" name="pass">
        <el-card shadow="never" class="vp__search">
          <el-form :inline="true" :model="passQuery" @submit.prevent>
            <el-form-item label="关键字">
              <el-input
                v-model="passQuery.keyword"
                clearable
                placeholder="通行证号 / 卡号 / 访客"
                style="width: 190px"
                @keyup.enter="handlePassQuery"
              />
            </el-form-item>
            <el-form-item label="状态">
              <el-select v-model="passQuery.passStatus" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="(label, value) in PASS_STATUS_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="类型">
              <el-select v-model="passQuery.passType" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="(label, value) in PASS_TYPE_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="入访单ID">
              <el-input
                v-model="passQuery.checkinId"
                clearable
                placeholder="checkinId"
                style="width: 140px"
                @keyup.enter="handlePassQuery"
              />
            </el-form-item>
            <el-form-item label="访客">
              <GadRefInput v-model="passQuery.visitorId" kind="visitor" :company-id="companyKey" clearable placeholder="请选择访客" style="width: 140px" @keyup.enter="handlePassQuery" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Search" @click="handlePassQuery">查询</el-button>
              <el-button icon="Refresh" @click="resetPassQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never" class="vp__table">
          <div class="vp__toolbar">
            <el-button
              v-if="checkPermi([PERM.issue])"
              type="primary"
              plain
              icon="Plus"
              @click="openIssue"
            >
              发放通行证
            </el-button>
            <el-button icon="Refresh" @click="getPassList">刷新</el-button>
          </div>
          <el-table v-loading="passLoading" :data="passRows" row-key="id" border>
            <el-table-column prop="passNo" label="通行证号" min-width="150" show-overflow-tooltip />
            <el-table-column prop="passCardNo" label="通行卡号" width="130" show-overflow-tooltip />
            <el-table-column label="类型" width="80" align="center">
              <template #default="scope">{{ passTypeLabel(scope.row.passType) }}</template>
            </el-table-column>
            <el-table-column prop="checkinId" label="入访单ID" width="110" show-overflow-tooltip />
            <el-table-column prop="visitorId" label="访客" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="visitor" :value="row.visitorId" :company-id="companyKey" /></template></el-table-column>
            <el-table-column label="生效时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.validFrom) }}</template>
            </el-table-column>
            <el-table-column label="失效时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.validTo) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="scope">
                <el-tag :type="passStatusTagType(scope.row.passStatus)" size="small">
                  {{ passStatusLabel(scope.row.passStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="发放时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.issueAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="320" fixed="right">
              <template #default="scope">
                <el-button
                  v-if="checkPermi([PERM.query])"
                  link
                  type="primary"
                  @click="openDetail(scope.row)"
                >
                  详情
                </el-button>
                <el-button
                  v-if="scope.row.passStatus === 'ACTIVE' && checkPermi([PERM.query])"
                  link
                  type="primary"
                  @click="openCredential(scope.row)"
                >
                  凭证
                </el-button>
                <el-button
                  v-if="scope.row.passStatus === 'ACTIVE' && checkPermi([PERM.extend])"
                  link
                  type="warning"
                  :disabled="busy"
                  @click="openExtend(scope.row)"
                >
                  延期
                </el-button>
                <el-button
                  v-if="scope.row.passStatus === 'ACTIVE' && checkPermi([PERM.returnPass])"
                  link
                  type="success"
                  :disabled="busy"
                  @click="handleReturn(scope.row)"
                >
                  归还
                </el-button>
                <el-button
                  v-if="scope.row.passStatus === 'ACTIVE' && checkPermi([PERM.revoke])"
                  link
                  type="danger"
                  :disabled="busy"
                  @click="openRevoke(scope.row)"
                >
                  撤销
                </el-button>
                <el-button
                  v-if="scope.row.passStatus === 'ACTIVE' && checkPermi([PERM.lost])"
                  link
                  type="info"
                  :disabled="busy"
                  @click="openLost(scope.row)"
                >
                  挂失
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="72" description="暂无通行证" />
            </template>
          </el-table>
          <el-pagination
            :current-page="passQuery.pageNum"
            :page-size="passQuery.pageSize"
            :total="passTotal"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            class="vp__pagination"
            @size-change="(size: number) => { passQuery.pageSize = size; passQuery.pageNum = 1; getPassList() }"
            @current-change="(page: number) => { passQuery.pageNum = page; getPassList() }"
          />
        </el-card>
      </el-tab-pane>

      <!-- Tab2 门禁事件 -->
      <el-tab-pane label="门禁事件" name="event">
        <el-card shadow="never" class="vp__search">
          <el-form :inline="true" :model="eventQuery" @submit.prevent>
            <el-form-item label="入访单ID">
              <el-input
                v-model="eventQuery.checkinId"
                clearable
                placeholder="checkinId"
                style="width: 130px"
                @keyup.enter="handleEventQuery"
              />
            </el-form-item>
            <el-form-item label="通行证ID">
              <el-input
                v-model="eventQuery.passId"
                clearable
                placeholder="passId"
                style="width: 130px"
                @keyup.enter="handleEventQuery"
              />
            </el-form-item>
            <el-form-item label="地点">
              <GadRefInput v-model="eventQuery.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点" style="width: 130px" @keyup.enter="handleEventQuery" />
            </el-form-item>
            <el-form-item label="方向">
              <el-select v-model="eventQuery.direction" clearable placeholder="全部" style="width: 100px">
                <el-option
                  v-for="(label, value) in ACCESS_DIRECTION_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="结果">
              <el-select v-model="eventQuery.accessResult" clearable placeholder="全部" style="width: 110px">
                <el-option
                  v-for="(label, value) in ACCESS_RESULT_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="事件日期">
              <el-date-picker
                v-model="eventQuery.dateRange"
                type="daterange"
                value-format="YYYY-MM-DD"
                range-separator="至"
                start-placeholder="开始日期"
                end-placeholder="结束日期"
                style="width: 240px"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Search" @click="handleEventQuery">查询</el-button>
              <el-button icon="Refresh" @click="resetEventQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never" class="vp__table">
          <div class="vp__toolbar">
            <el-button
              v-if="checkPermi([PERM.accessReport])"
              type="primary"
              plain
              icon="Plus"
              @click="openReport"
            >
              上报通行事件
            </el-button>
            <el-button icon="Refresh" @click="getEventList">刷新</el-button>
          </div>
          <el-table v-loading="eventLoading" :data="eventRows" row-key="id" border>
            <el-table-column prop="eventNo" label="事件号" min-width="150" show-overflow-tooltip />
            <el-table-column prop="passCardNo" label="通行卡号" width="130" show-overflow-tooltip />
            <el-table-column prop="checkinId" label="入访单ID" width="110" show-overflow-tooltip />
            <el-table-column prop="locationId" label="地点" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
            <el-table-column prop="gateName" label="门岗名称" min-width="120" show-overflow-tooltip />
            <el-table-column label="方向" width="70" align="center">
              <template #default="scope">{{ accessDirectionLabel(scope.row.direction) }}</template>
            </el-table-column>
            <el-table-column label="事件时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.eventAt) }}</template>
            </el-table-column>
            <el-table-column label="事件来源" width="110">
              <template #default="scope">{{ accessEventSourceLabel(scope.row.eventSource) }}</template>
            </el-table-column>
            <el-table-column label="通行结果" width="90" align="center">
              <template #default="scope">
                <el-tag :type="accessResultTagType(scope.row.accessResult)" size="small">
                  {{ accessResultLabel(scope.row.accessResult) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="denyReason" label="拒绝原因" min-width="140" show-overflow-tooltip />
            <template #empty>
              <el-empty :image-size="72" description="暂无门禁事件" />
            </template>
          </el-table>
          <el-pagination
            :current-page="eventQuery.pageNum"
            :page-size="eventQuery.pageSize"
            :total="eventTotal"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next, jumper"
            class="vp__pagination"
            @size-change="(size: number) => { eventQuery.pageSize = size; eventQuery.pageNum = 1; getEventList() }"
            @current-change="(page: number) => { eventQuery.pageNum = page; getEventList() }"
          />
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- 发放通行证对话框 -->
    <el-dialog v-model="issueVisible" title="发放通行证" width="860px" destroy-on-close>
      <el-form ref="issueFormRef" :model="issueForm" :rules="issueRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="入访单" prop="checkinId">
              <el-select
                v-if="checkPermi([PERM.checkinList])"
                v-model="issueForm.checkinId"
                filterable
                clearable
                :loading="checkinLoading"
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
              <el-input
                v-else
                v-model="issueForm.checkinId"
                clearable
                placeholder="请输入入访单 ID"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="通行证类型" prop="passType">
              <el-select v-model="issueForm.passType" style="width: 100%">
                <el-option
                  v-for="(label, value) in PASS_TYPE_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="通行卡号" prop="passCardNo">
              <el-input v-model="issueForm.passCardNo" clearable maxlength="64" placeholder="请输入通行卡号" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生效时间" prop="validFrom">
              <el-date-picker
                v-model="issueForm.validFrom"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="生效时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="失效时间" prop="validTo">
              <el-date-picker
                v-model="issueForm.validTo"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="失效时间"
                style="width: 100%"
              />
              <div class="vp__hint">有效期不超过 12 小时且不超过申报离开时间（服务端校验）</div>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="issueForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="通行地点">
          <el-table :data="issueLocations" border size="small" style="width: 100%">
            <el-table-column label="地点（必填）" min-width="150">
              <template #default="scope">
                <GadRefInput v-model="scope.row.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点（必填）" />
              </template>
            </el-table-column>
            <el-table-column label="授权" width="110">
              <template #default="scope">
                <el-select v-model="scope.row.accessType" style="width: 100%">
                  <el-option
                    v-for="(label, value) in PASS_ACCESS_TYPE_LABELS"
                    :key="value"
                    :label="label"
                    :value="value"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="生效时间（可空）" width="200">
              <template #default="scope">
                <el-date-picker
                  v-model="scope.row.validFrom"
                  type="datetime"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  placeholder="可空"
                  style="width: 100%"
                />
              </template>
            </el-table-column>
            <el-table-column label="失效时间（可空）" width="200">
              <template #default="scope">
                <el-date-picker
                  v-model="scope.row.validTo"
                  type="datetime"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  placeholder="可空"
                  style="width: 100%"
                />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="70" align="center">
              <template #default="scope">
                <el-button link type="danger" @click="removeIssueLocation(scope.$index)">删除</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <span class="vp__muted">未配置通行地点，可点击下方按钮添加</span>
            </template>
          </el-table>
          <el-button link type="primary" icon="Plus" class="vp__addline" @click="addIssueLocation">
            添加通行地点
          </el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="issueVisible = false">取消</el-button>
        <el-button type="primary" :loading="issueSaving" @click="handleIssueSubmit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 延期对话框 -->
    <el-dialog v-model="extendVisible" title="通行证延期" width="520px" destroy-on-close>
      <el-form ref="extendFormRef" :model="extendForm" :rules="extendRules" label-width="100px">
        <el-form-item label="通行证号">
          <span>{{ extendTarget?.passNo || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前失效">
          <span>{{ formatDateTime(extendTarget?.validTo) }}</span>
        </el-form-item>
        <el-form-item label="新失效时间" prop="newValidTo">
          <el-date-picker
            v-model="extendForm.newValidTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择新的失效时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="延期原因" prop="reason">
          <el-input v-model="extendForm.reason" type="textarea" :rows="3" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="extendVisible = false">取消</el-button>
        <el-button type="primary" :loading="extendSaving" @click="handleExtendSubmit">确认延期</el-button>
      </template>
    </el-dialog>

    <!-- 撤销对话框 -->
    <el-dialog v-model="revokeVisible" title="撤销通行证" width="520px" destroy-on-close>
      <el-form ref="revokeFormRef" :model="revokeForm" :rules="revokeRules" label-width="100px">
        <el-form-item label="通行证号">
          <span>{{ revokeTarget?.passNo || '—' }}</span>
        </el-form-item>
        <el-form-item label="撤销原因" prop="reason">
          <el-input v-model="revokeForm.reason" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="撤销原因（必填）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="revokeVisible = false">取消</el-button>
        <el-button type="danger" :loading="revokeSaving" @click="handleRevokeSubmit">确认撤销</el-button>
      </template>
    </el-dialog>

    <!-- 挂失对话框 -->
    <el-dialog v-model="lostVisible" title="通行证挂失" width="520px" destroy-on-close>
      <el-form label-width="100px">
        <el-form-item label="通行证号">
          <span>{{ lostTarget?.passNo || '—' }}</span>
        </el-form-item>
        <el-form-item label="挂失原因">
          <el-input v-model="lostForm.reason" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="挂失原因（可选）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="lostVisible = false">取消</el-button>
        <el-button type="warning" :loading="lostSaving" @click="handleLostSubmit">确认挂失</el-button>
      </template>
    </el-dialog>

    <!-- 凭证对话框 -->
    <el-dialog v-model="credentialVisible" title="通行凭证" width="720px" destroy-on-close>
      <div v-loading="credentialLoading" class="vp__credential">
        <template v-if="credential">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="通行证号">{{ credential.passNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="入访单ID">{{ credential.checkinId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="生效时间">{{ formatDateTime(credential.validFrom) }}</el-descriptions-item>
            <el-descriptions-item label="失效时间">{{ formatDateTime(credential.validTo) }}</el-descriptions-item>
            <el-descriptions-item label="通行地点" :span="2">
              <template v-if="(credential.locationIds || []).length > 0">
                <el-tag
                  v-for="loc in credential.locationIds || []"
                  :key="loc"
                  size="small"
                  class="vp__loc-tag"
                >
                  {{ loc }}
                </el-tag>
              </template>
              <span v-else>—</span>
            </el-descriptions-item>
            <el-descriptions-item label="签名" :span="2">
              <span class="vp__mono">{{ credential.signature || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>
          <div class="vp__section-title">凭证载荷（payload）</div>
          <el-input
            :model-value="credential.payload || ''"
            type="textarea"
            :rows="8"
            readonly
            resize="none"
            class="vp__payload"
          />
        </template>
        <el-empty v-else-if="!credentialLoading" :image-size="64" description="暂无凭证信息" />
      </div>
      <template #footer>
        <el-button :loading="credentialLoading" @click="refreshCredential">刷新</el-button>
        <el-button type="primary" @click="credentialVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 通行证详情抽屉 -->
    <el-drawer v-model="detailVisible" title="通行证详情" size="780px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="通行证号">{{ detail.passNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="passStatusTagType(detail.passStatus)" size="small">
                {{ passStatusLabel(detail.passStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="类型">{{ passTypeLabel(detail.passType) }}</el-descriptions-item>
            <el-descriptions-item label="通行卡号">{{ detail.passCardNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="入访单ID">{{ detail.checkinId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="访客"><GadRefLabel kind="visitor" :value="detail.visitorId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="生效时间">{{ formatDateTime(detail.validFrom) }}</el-descriptions-item>
            <el-descriptions-item label="失效时间">{{ formatDateTime(detail.validTo) }}</el-descriptions-item>
            <el-descriptions-item label="发放时间">{{ formatDateTime(detail.issueAt) }}</el-descriptions-item>
            <el-descriptions-item label="发放人"><GadRefLabel kind="person" :value="detail.issuedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="通行范围">{{ detail.accessScope || '—' }}</el-descriptions-item>
            <el-descriptions-item label="时间规则">{{ detail.accessTimeRule || '—' }}</el-descriptions-item>
            <el-descriptions-item label="归还时间">{{ formatDateTime(detail.returnedAt) }}</el-descriptions-item>
            <el-descriptions-item label="归还操作人"><GadRefLabel kind="person" :value="detail.returnedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="撤销时间">{{ formatDateTime(detail.revokedAt) }}</el-descriptions-item>
            <el-descriptions-item label="撤销操作人"><GadRefLabel kind="person" :value="detail.revokedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="撤销原因" :span="2">{{ detail.revokeReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          </el-descriptions>

          <div class="vp__section-title">通行地点</div>
          <el-table :data="detail.locations || []" border size="small">
            <el-table-column prop="locationId" label="地点" min-width="120" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
            <el-table-column label="授权" width="90" align="center">
              <template #default="scope">
                <el-tag
                  :type="scope.row.accessType === 'DENY' ? 'danger' : 'success'"
                  size="small"
                >
                  {{ passAccessTypeLabel(scope.row.accessType) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="生效时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.validFrom) }}</template>
            </el-table-column>
            <el-table-column label="失效时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.validTo) }}</template>
            </el-table-column>
            <el-table-column prop="remark" label="备注" min-width="110" show-overflow-tooltip />
            <template #empty>
              <span class="vp__muted">无通行地点</span>
            </template>
          </el-table>

          <div class="vp__section-title">变更历史</div>
          <el-table :data="detail.history || []" border size="small">
            <el-table-column type="expand">
              <template #default="scope">
                <div class="vp__snapshot">
                  <div class="vp__snapshot-title">变更前快照</div>
                  <pre class="vp__pre">{{ snapshotText(scope.row.beforeSnapshot) }}</pre>
                  <div class="vp__snapshot-title">变更后快照</div>
                  <pre class="vp__pre">{{ snapshotText(scope.row.afterSnapshot) }}</pre>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="变更类型" width="110">
              <template #default="scope">{{ passChangeTypeLabel(scope.row.changeType) }}</template>
            </el-table-column>
            <el-table-column prop="changeReason" label="变更原因" min-width="160" show-overflow-tooltip />
            <el-table-column label="操作时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.operatedAt) }}</template>
            </el-table-column>
            <template #empty>
              <span class="vp__muted">无变更历史</span>
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>

    <!-- 上报通行事件对话框 -->
    <el-dialog v-model="reportVisible" title="上报通行事件" width="760px" destroy-on-close>
      <el-form ref="reportFormRef" :model="reportForm" :rules="reportRules" label-width="105px">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="vp__notice"
          title="passId / passCardNo / checkinId 均选填，可不填或由设备事件携带；通行地点与方向必填。"
        />
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="通行证ID">
              <el-input v-model="reportForm.passId" clearable placeholder="passId（选填）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="通行卡号">
              <el-input v-model="reportForm.passCardNo" clearable placeholder="passCardNo（选填）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="入访单ID">
              <el-input v-model="reportForm.checkinId" clearable placeholder="checkinId（选填）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="通行地点" prop="locationId">
              <GadRefInput v-model="reportForm.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择通行地点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="门岗名称">
              <el-input v-model="reportForm.gateName" clearable placeholder="gateName（选填）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="通行方向" prop="direction">
              <el-select v-model="reportForm.direction" placeholder="选择方向" style="width: 100%">
                <el-option
                  v-for="(label, value) in ACCESS_DIRECTION_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="事件时间">
              <el-date-picker
                v-model="reportForm.eventAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空取当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="事件来源">
              <el-select
                v-model="reportForm.eventSource"
                filterable
                allow-create
                default-first-option
                placeholder="事件来源"
                style="width: 100%"
              >
                <el-option
                  v-for="item in ACCESS_EVENT_SOURCE_OPTIONS"
                  :key="item"
                  :label="accessEventSourceLabel(item)"
                  :value="item"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="设备事件ID">
              <el-input v-model="reportForm.deviceEventId" clearable placeholder="deviceEventId（选填）" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="原始快照">
          <el-input
            v-model="reportForm.rawEventSnapshot"
            type="textarea"
            :rows="4"
            placeholder="设备原始事件报文（选填）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reportVisible = false">取消</el-button>
        <el-button type="primary" :loading="reportSaving" @click="handleReportSubmit">上报</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.visitor-pass {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vp__tabs :deep(.el-tabs__content) {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vp__tabs :deep(.el-tab-pane) {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vp__search :deep(.el-form-item) {
  margin-bottom: 0;
}

.vp__toolbar {
  display: flex;
  justify-content: flex-start;
  gap: 8px;
  margin-bottom: 10px;
}

.vp__pagination {
  margin-top: 10px;
  justify-content: flex-end;
}

.vp__hint {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
}

.vp__addline {
  margin-top: 6px;
}

.vp__notice {
  margin-bottom: 10px;
}

.vp__section-title {
  margin: 14px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.vp__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.vp__loc-tag {
  margin-right: 6px;
}

.vp__mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  word-break: break-all;
}

.vp__credential {
  min-height: 120px;
}

.vp__payload :deep(.el-textarea__inner) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
}

.vp__snapshot {
  padding: 8px 12px;
}

.vp__snapshot-title {
  margin: 6px 0 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.vp__pre {
  margin: 0;
  padding: 8px;
  max-height: 220px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}
</style>
