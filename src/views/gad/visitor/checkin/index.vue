<script setup name="GadVisitorCheckin" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  abnormalCheckin,
  createCheckin,
  enterCheckin,
  getCheckin,
  listCheckins,
  rejectCheckin,
  updateCheckin
} from '@/api/gad/visitor/checkin'
import { listVerifications } from '@/api/gad/visitor/verification'
import type {
  Id,
  VisitorCheckinCompanionInput,
  VisitorCheckinCreatePayload,
  VisitorCheckinMethod,
  VisitorCheckinStatus,
  VisitorCheckinUpdatePayload,
  VisitorCheckinVO
} from '@/types/gad/visitor/checkin'
import {
  CHECKIN_IDENTITY_TYPE_LABELS,
  CHECKIN_METHOD_LABELS,
  CHECKIN_STATUS_LABELS,
  checkinIdentityTypeLabel,
  checkinMethodLabel,
  checkinStatusLabel,
  checkinStatusTagType
} from '@/types/gad/visitor/checkin'
import type {
  VisitorVerificationGuest,
  VisitorVerificationVO
} from '@/types/gad/visitor/verification'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05.1.6 入访登记页（menuDir = checkin）。
 *
 * 口径（与后端 `/gad/visitor/checkin` 合同一致）：
 * - 状态：CHECKED_IN 已登记待入厂 / IN_SITE 在厂 / CHECKED_OUT 已离厂 / REJECTED 已拒绝 / ABNORMAL 异常；
 * - 动作按状态 + 权限码显隐：编辑（CHECKED_IN/IN_SITE）、确认入厂（CHECKED_IN）、
 *   拒绝（CHECKED_IN，原因必填）、标记异常（CHECKED_IN/IN_SITE，原因必填）；
 * - 登记入访可选择已确认来访单（需 verification:list 权限）自动带出 visitorId / 接待人 / 部门 / 预计离开时间；
 * - 随行人员 companions 随新建请求嵌套提交；编辑仅改主单字段并携带 version；
 * - 新建提交带 Idempotency-Key，数据库层不做客户端状态推断，失败原样透出后端提示。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:visitor:checkin:list',
  query: 'gad:visitor:checkin:query',
  add: 'gad:visitor:checkin:add',
  edit: 'gad:visitor:checkin:edit',
  enter: 'gad:visitor:checkin:enter',
  reject: 'gad:visitor:checkin:reject',
  abnormal: 'gad:visitor:checkin:abnormal',
  verificationList: 'gad:visitor:verification:list'
} as const

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

/** 后端时间串 → 日期时间选择器值（空值返回空串） */
function toDateTimeValue(value?: string | null): string {
  if (!value) return ''
  const text = formatDateTime(value)
  return text === '—' ? '' : text
}

/** 文本框 / 下拉清空（可能为 undefined/null）后的安全 trim */
function textOf(value?: string | null): string {
  return (value ?? '').trim()
}

function guestOptionLabel(guest: VisitorVerificationGuest): string {
  const seq = guest.guestSequence ?? '—'
  return `${guest.guestName || '—'}（序号 ${seq}）`
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<VisitorCheckinVO[]>([])
const total = ref(0)
const busy = ref(false)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: '' as VisitorCheckinStatus | '',
  hostEmployeeId: '',
  dateRange: null as [string, string] | null
})

/** 竞态守卫：翻页 / 切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询入访登记')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有入访登记查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCheckins({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      status: query.status || undefined,
      hostEmployeeId: query.hostEmployeeId.trim() || undefined,
      dateFrom: query.dateRange?.[0],
      dateTo: query.dateRange?.[1]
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
  query.keyword = ''
  query.status = ''
  query.hostEmployeeId = ''
  query.dateRange = null
  query.pageNum = 1
  void getList()
}

function canEdit(row: VisitorCheckinVO): boolean {
  return (row.status === 'CHECKED_IN' || row.status === 'IN_SITE') && checkPermi([PERM.edit])
}

// ---------------------------------------------------------------- 登记入访对话框

interface CompanionRow {
  visitorId: Id
  companionName: string
  mobile: string
  identityType: string
}

interface CheckinCreateFormState {
  appointmentId: Id
  appointmentGuestId: Id
  visitorId: Id
  hostEmployeeId: Id
  hostDeptId: Id
  visitLocationId: Id
  entryGateLocationId: Id
  checkinMethod: VisitorCheckinMethod
  identityVerified: boolean
  visitReason: string
  expectedLeaveAt: string
  remark: string
}

const createVisible = ref(false)
const createFormRef = ref<FormInstance>()
const saving = ref(false)

const createForm = reactive<CheckinCreateFormState>({
  appointmentId: '',
  appointmentGuestId: '',
  visitorId: '',
  hostEmployeeId: '',
  hostDeptId: '',
  visitLocationId: '',
  entryGateLocationId: '',
  checkinMethod: 'MANUAL',
  identityVerified: false,
  visitReason: '',
  expectedLeaveAt: '',
  remark: ''
})

const createRules = reactive<FormRules>({
  appointmentId: [{ required: true, message: '请选择或填写来访单 ID', trigger: ['blur', 'change'] }],
  visitorId: [{ required: true, message: '请输入访客档案 ID', trigger: 'blur' }],
  hostEmployeeId: [{ required: true, message: '请输入接待人 ID', trigger: 'blur' }]
})

const companions = ref<CompanionRow[]>([])

const appointments = ref<VisitorVerificationVO[]>([])
const appointmentLoading = ref(false)

const selectedAppointment = computed<VisitorVerificationVO | null>(() => {
  return appointments.value.find((item: VisitorVerificationVO) => item.id === createForm.appointmentId) ?? null
})

const appointmentGuests = computed<VisitorVerificationGuest[]>(() => {
  return selectedAppointment.value?.guests ?? []
})

function appointmentOptionLabel(item: VisitorVerificationVO): string {
  return `${item.appointmentNo || '—'}｜${item.visitorName || '—'}｜${formatDateTime(item.expectedArrivalAt)}`
}

async function loadAppointments(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.verificationList])) return
  appointmentLoading.value = true
  try {
    const page = await listVerifications({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    appointments.value = page.rows
  } catch (error) {
    appointments.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    appointmentLoading.value = false
  }
}

/** 选中来访单：带出 visitorId / 接待人 / 部门 / 预计离开时间（仍可手工修改） */
function onAppointmentChange(appointmentId: Id): void {
  createForm.appointmentGuestId = ''
  const picked = appointments.value.find((item: VisitorVerificationVO) => item.id === appointmentId)
  if (!picked) return
  if (picked.visitorId) {
    createForm.visitorId = picked.visitorId
  }
  if (picked.hostEmployeeId) {
    createForm.hostEmployeeId = picked.hostEmployeeId
  }
  if (picked.hostDeptId) {
    createForm.hostDeptId = picked.hostDeptId
  }
  if (picked.expectedLeaveAt) {
    createForm.expectedLeaveAt = toDateTimeValue(picked.expectedLeaveAt)
  }
}

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法登记入访')
    return
  }
  if (!checkPermi([PERM.add])) {
    ElMessage.warning('当前用户没有登记入访权限')
    return
  }
  Object.assign(createForm, {
    appointmentId: '',
    appointmentGuestId: '',
    visitorId: '',
    hostEmployeeId: '',
    hostDeptId: '',
    visitLocationId: '',
    entryGateLocationId: '',
    checkinMethod: 'MANUAL' as VisitorCheckinMethod,
    identityVerified: false,
    visitReason: '',
    expectedLeaveAt: '',
    remark: ''
  })
  companions.value = []
  createVisible.value = true
  if (checkPermi([PERM.verificationList])) {
    void loadAppointments()
  }
}

function addCompanion(): void {
  companions.value.push({ visitorId: '', companionName: '', mobile: '', identityType: '' })
}

function removeCompanion(index: number): void {
  companions.value.splice(index, 1)
}

function validateCompanions(): boolean {
  for (const [index, row] of companions.value.entries()) {
    if (textOf(row.companionName) === '') {
      ElMessage.warning(`第 ${index + 1} 位随行人员姓名必填`)
      return false
    }
  }
  return true
}

function buildCreatePayload(): VisitorCheckinCreatePayload {
  const companionInputs: VisitorCheckinCompanionInput[] = companions.value.map(
    (row: CompanionRow): VisitorCheckinCompanionInput => ({
      visitorId: textOf(row.visitorId) || undefined,
      companionName: textOf(row.companionName),
      mobile: textOf(row.mobile) || undefined,
      identityType: row.identityType || undefined
    })
  )
  return {
    companyId: companyKey.value,
    appointmentId: textOf(createForm.appointmentId),
    appointmentGuestId: textOf(createForm.appointmentGuestId) || undefined,
    visitorId: textOf(createForm.visitorId),
    hostEmployeeId: textOf(createForm.hostEmployeeId),
    hostDeptId: textOf(createForm.hostDeptId) || undefined,
    visitLocationId: textOf(createForm.visitLocationId) || undefined,
    entryGateLocationId: textOf(createForm.entryGateLocationId) || undefined,
    checkinMethod: createForm.checkinMethod,
    identityVerified: createForm.identityVerified,
    visitReason: textOf(createForm.visitReason) || undefined,
    expectedLeaveAt: createForm.expectedLeaveAt || undefined,
    remark: textOf(createForm.remark) || undefined,
    companions: companionInputs
  }
}

async function handleCreateSubmit(): Promise<void> {
  if (saving.value) return
  const formEl = createFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  if (textOf(createForm.appointmentId) === '') {
    ElMessage.warning('请选择或填写来访单 ID')
    return
  }
  if (textOf(createForm.visitorId) === '') {
    ElMessage.warning('请输入访客档案 ID')
    return
  }
  if (textOf(createForm.hostEmployeeId) === '') {
    ElMessage.warning('请输入接待人 ID')
    return
  }
  if (!validateCompanions()) return
  saving.value = true
  try {
    await createCheckin(buildCreatePayload())
    ElMessage.success('入访登记已创建')
    createVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 编辑对话框

interface CheckinEditFormState {
  hostEmployeeId: Id
  hostDeptId: Id
  visitLocationId: Id
  entryGateLocationId: Id
  visitReason: string
  expectedLeaveAt: string
  remark: string
}

const editVisible = ref(false)
const editFormRef = ref<FormInstance>()
const editTargetId = ref<Id>('')
const editVersion = ref<number | undefined>(undefined)
const editSaving = ref(false)

const editForm = reactive<CheckinEditFormState>({
  hostEmployeeId: '',
  hostDeptId: '',
  visitLocationId: '',
  entryGateLocationId: '',
  visitReason: '',
  expectedLeaveAt: '',
  remark: ''
})

const editRules = reactive<FormRules>({
  hostEmployeeId: [{ required: true, message: '请输入接待人 ID', trigger: 'blur' }]
})

async function openEdit(row: VisitorCheckinVO): Promise<void> {
  if (busy.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法编辑入访登记')
    return
  }
  busy.value = true
  try {
    const detail = await getCheckin(row.id, companyKey.value)
    editTargetId.value = detail.id
    editVersion.value = detail.version
    Object.assign(editForm, {
      hostEmployeeId: detail.hostEmployeeId ?? '',
      hostDeptId: detail.hostDeptId ?? '',
      visitLocationId: detail.visitLocationId ?? '',
      entryGateLocationId: detail.entryGateLocationId ?? '',
      visitReason: detail.visitReason ?? '',
      expectedLeaveAt: toDateTimeValue(detail.expectedLeaveAt),
      remark: detail.remark ?? ''
    })
    editVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function handleEditSubmit(): Promise<void> {
  if (editSaving.value) return
  const formEl = editFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  if (textOf(editForm.hostEmployeeId) === '') {
    ElMessage.warning('请输入接待人 ID')
    return
  }
  if (editVersion.value === undefined) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  editSaving.value = true
  try {
    const payload: VisitorCheckinUpdatePayload = {
      companyId: companyKey.value,
      version: editVersion.value,
      hostEmployeeId: textOf(editForm.hostEmployeeId),
      hostDeptId: textOf(editForm.hostDeptId) || undefined,
      visitLocationId: textOf(editForm.visitLocationId) || undefined,
      entryGateLocationId: textOf(editForm.entryGateLocationId) || undefined,
      visitReason: textOf(editForm.visitReason) || undefined,
      expectedLeaveAt: editForm.expectedLeaveAt || undefined,
      remark: textOf(editForm.remark) || undefined
    }
    await updateCheckin(editTargetId.value, payload)
    ElMessage.success('入访登记已保存')
    editVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    editSaving.value = false
  }
}

// ---------------------------------------------------------------- 状态动作

async function handleEnter(row: VisitorCheckinVO): Promise<void> {
  if (busy.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法确认入厂')
    return
  }
  if (!checkPermi([PERM.enter])) {
    ElMessage.warning('当前用户没有确认入厂权限')
    return
  }
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    await ElMessageBox.confirm(
      `确认访客「${row.visitorName || '—'}」入厂（${row.checkinNo || row.id}）？`,
      '确认入厂',
      { confirmButtonText: '确认入厂', cancelButtonText: '取消', type: 'warning' }
    )
    await enterCheckin(row.id, { companyId: companyKey.value, version: row.version })
    ElMessage.success('已确认入厂')
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    busy.value = false
  }
}

async function promptReason(title: string, placeholder: string): Promise<string | undefined> {
  const { value } = await ElMessageBox.prompt('', title, {
    inputType: 'textarea',
    inputPlaceholder: placeholder,
    inputValidator: (text: string) => ((text ?? '').trim() !== '' ? true : '原因必填'),
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
  const reason = String(value ?? '').trim()
  return reason === '' ? undefined : reason
}

async function handleReject(row: VisitorCheckinVO): Promise<void> {
  if (busy.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法拒绝入访')
    return
  }
  if (!checkPermi([PERM.reject])) {
    ElMessage.warning('当前用户没有拒绝入访权限')
    return
  }
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    const reason = await promptReason(
      `拒绝访客「${row.visitorName || '—'}」入访（${row.checkinNo || row.id}），原因必填`,
      '拒绝原因（必填）'
    )
    if (reason === undefined) return
    await rejectCheckin(row.id, { companyId: companyKey.value, version: row.version, reason })
    ElMessage.success('入访已拒绝')
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    busy.value = false
  }
}

async function handleAbnormal(row: VisitorCheckinVO): Promise<void> {
  if (busy.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法标记异常')
    return
  }
  if (!checkPermi([PERM.abnormal])) {
    ElMessage.warning('当前用户没有标记异常权限')
    return
  }
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    const reason = await promptReason(
      `将入访登记 ${row.checkinNo || row.id} 标记为异常，原因必填`,
      '异常原因（必填）'
    )
    if (reason === undefined) return
    await abnormalCheckin(row.id, { companyId: companyKey.value, version: row.version, reason })
    ElMessage.success('已标记异常')
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<VisitorCheckinVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: VisitorCheckinVO): Promise<void> {
  detail.value = null
  detailVisible.value = true
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const loaded = await getCheckin(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = loaded
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="app-container visitor-checkin">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="vc__alert"
      title="入访登记用于记录访客到访并流转入厂状态：已登记待入厂 → 在厂 → 已离厂，或拒绝 / 标记异常。"
      description="拒绝与标记异常必须填写原因；编辑仅对已登记待入厂 / 在厂记录开放，状态动作由服务端校验版本号。"
    />

    <el-card shadow="never" class="vc__search">
      <el-form :inline="true" :model="query" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            placeholder="入访单号 / 访客 / 单位"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="(label, value) in CHECKIN_STATUS_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="接待人">
          <GadRefInput v-model="query.hostEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择接待人" style="width: 150px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="入访日期">
          <el-date-picker
            v-model="query.dateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="vc__table">
      <div class="vc__toolbar">
        <el-button
          v-if="checkPermi([PERM.add])"
          type="primary"
          plain
          icon="Plus"
          @click="openCreate"
        >
          登记入访
        </el-button>
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </div>
      <el-table v-loading="loading" :data="rows" row-key="id" border>
        <el-table-column prop="checkinNo" label="入访单号" min-width="150" show-overflow-tooltip />
        <el-table-column prop="visitorName" label="访客姓名" width="100" show-overflow-tooltip />
        <el-table-column prop="organizationName" label="访客单位" min-width="140" show-overflow-tooltip />
        <el-table-column prop="visitorMobile" label="手机号" width="120" show-overflow-tooltip />
        <el-table-column prop="hostEmployeeId" label="接待人" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="employee" :value="row.hostEmployeeId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column prop="hostDeptId" label="接待部门" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="department" :value="row.hostDeptId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="入访时间" width="160">
          <template #default="scope">{{ formatDateTime(scope.row.checkinAt) }}</template>
        </el-table-column>
        <el-table-column label="预计离开" width="160">
          <template #default="scope">{{ formatDateTime(scope.row.expectedLeaveAt) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="120" align="center">
          <template #default="scope">
            <el-tag :type="checkinStatusTagType(scope.row.status)" size="small">
              {{ checkinStatusLabel(scope.row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="身份核验" width="90" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.identityVerified" type="success" size="small">是</el-tag>
            <el-tag v-else type="info" size="small">否</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="300" fixed="right">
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
              v-if="canEdit(scope.row)"
              link
              type="primary"
              :disabled="busy"
              @click="openEdit(scope.row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="scope.row.status === 'CHECKED_IN' && checkPermi([PERM.enter])"
              link
              type="success"
              :disabled="busy"
              @click="handleEnter(scope.row)"
            >
              确认入厂
            </el-button>
            <el-button
              v-if="scope.row.status === 'CHECKED_IN' && checkPermi([PERM.reject])"
              link
              type="danger"
              :disabled="busy"
              @click="handleReject(scope.row)"
            >
              拒绝
            </el-button>
            <el-button
              v-if="(scope.row.status === 'CHECKED_IN' || scope.row.status === 'IN_SITE') && checkPermi([PERM.abnormal])"
              link
              type="warning"
              :disabled="busy"
              @click="handleAbnormal(scope.row)"
            >
              标记异常
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="72" description="暂无入访登记" />
        </template>
      </el-table>
      <el-pagination
        :current-page="query.pageNum"
        :page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="vc__pagination"
        @size-change="(size: number) => { query.pageSize = size; query.pageNum = 1; getList() }"
        @current-change="(page: number) => { query.pageNum = page; getList() }"
      />
    </el-card>

    <!-- 登记入访对话框 -->
    <el-dialog v-model="createVisible" title="登记入访" width="920px" destroy-on-close>
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="来访单" prop="appointmentId">
              <el-select
                v-if="checkPermi([PERM.verificationList])"
                v-model="createForm.appointmentId"
                filterable
                clearable
                :loading="appointmentLoading"
                placeholder="选择已确认来访单"
                style="width: 100%"
                @change="onAppointmentChange"
              >
                <el-option
                  v-for="item in appointments"
                  :key="item.id"
                  :label="appointmentOptionLabel(item)"
                  :value="item.id"
                />
              </el-select>
              <el-input
                v-else
                v-model="createForm.appointmentId"
                clearable
                placeholder="请输入来访单 ID"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="预约人员">
              <el-select
                v-if="appointmentGuests.length > 0"
                v-model="createForm.appointmentGuestId"
                clearable
                filterable
                placeholder="选择本次入访的预约人员（可空）"
                style="width: 100%"
              >
                <el-option
                  v-for="guest in appointmentGuests"
                  :key="guest.id"
                  :label="guestOptionLabel(guest)"
                  :value="guest.id"
                />
              </el-select>
              <el-input
                v-else
                v-model="createForm.appointmentGuestId"
                clearable
                placeholder="关联来访人员 ID（可空）"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="访客档案" prop="visitorId">
              <GadRefInput v-model="createForm.visitorId" kind="visitor" :company-id="companyKey" clearable placeholder="请选择访客档案" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接待人" prop="hostEmployeeId">
              <GadRefInput v-model="createForm.hostEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择接待人" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接待部门">
              <GadRefInput v-model="createForm.hostDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择接待部门" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来访地点">
              <GadRefInput v-model="createForm.visitLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择来访地点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="入口门岗">
              <GadRefInput v-model="createForm.entryGateLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择入口门岗" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="入访方式" prop="checkinMethod">
              <el-select v-model="createForm.checkinMethod" style="width: 100%">
                <el-option
                  v-for="(label, value) in CHECKIN_METHOD_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="预计离开时间">
              <el-date-picker
                v-model="createForm.expectedLeaveAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空由后端默认 +8 小时"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="身份核验">
              <el-checkbox v-model="createForm.identityVerified">已完成身份核验</el-checkbox>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="来访事由">
          <el-input v-model="createForm.visitReason" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="createForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="随行人员">
          <el-table :data="companions" border size="small" style="width: 100%">
            <el-table-column label="访客（可空）" width="140">
              <template #default="scope">
                <GadRefInput v-model="scope.row.visitorId" kind="visitor" :company-id="companyKey" clearable placeholder="请选择访客（可空）" />
              </template>
            </el-table-column>
            <el-table-column label="姓名（必填）" min-width="120">
              <template #default="scope">
                <el-input v-model="scope.row.companionName" placeholder="companionName" />
              </template>
            </el-table-column>
            <el-table-column label="手机号" width="130">
              <template #default="scope">
                <el-input v-model="scope.row.mobile" placeholder="mobile" />
              </template>
            </el-table-column>
            <el-table-column label="证件类型" width="130">
              <template #default="scope">
                <el-select v-model="scope.row.identityType" clearable placeholder="选填" style="width: 100%">
                  <el-option
                    v-for="(label, value) in CHECKIN_IDENTITY_TYPE_LABELS"
                    :key="value"
                    :label="label"
                    :value="value"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="70" align="center">
              <template #default="scope">
                <el-button link type="danger" @click="removeCompanion(scope.$index)">删除</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <span class="vc__muted">无随行人员，可点击下方按钮添加</span>
            </template>
          </el-table>
          <el-button link type="primary" icon="Plus" class="vc__addline" @click="addCompanion">
            添加随行人员
          </el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleCreateSubmit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 编辑对话框 -->
    <el-dialog v-model="editVisible" title="编辑入访登记" width="680px" destroy-on-close>
      <el-form ref="editFormRef" :model="editForm" :rules="editRules" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="接待人" prop="hostEmployeeId">
              <GadRefInput v-model="editForm.hostEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择接待人" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接待部门">
              <GadRefInput v-model="editForm.hostDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择接待部门" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来访地点">
              <GadRefInput v-model="editForm.visitLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择来访地点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="入口门岗">
              <GadRefInput v-model="editForm.entryGateLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择入口门岗" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="预计离开时间">
              <el-date-picker
                v-model="editForm.expectedLeaveAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="预计离开时间（可空）"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="来访事由">
          <el-input v-model="editForm.visitReason" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="editSaving" @click="handleEditSubmit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="入访登记详情" size="760px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="入访单号">{{ detail.checkinNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="checkinStatusTagType(detail.status)" size="small">
                {{ checkinStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="访客姓名">{{ detail.visitorName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="手机号">{{ detail.visitorMobile || '—' }}</el-descriptions-item>
            <el-descriptions-item label="访客单位">{{ detail.organizationName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="证件类型">{{ checkinIdentityTypeLabel(detail.identityType) }}</el-descriptions-item>
            <el-descriptions-item label="访客档案"><GadRefLabel kind="visitor" :value="detail.visitorId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="来访单ID">{{ detail.appointmentId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="预约人员">{{ detail.appointmentGuestId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="入访方式">{{ checkinMethodLabel(detail.checkinMethod) }}</el-descriptions-item>
            <el-descriptions-item label="入访时间">{{ formatDateTime(detail.checkinAt) }}</el-descriptions-item>
            <el-descriptions-item label="预计离开">{{ formatDateTime(detail.expectedLeaveAt) }}</el-descriptions-item>
            <el-descriptions-item label="身份核验">
              <el-tag v-if="detail.identityVerified" type="success" size="small">是</el-tag>
              <el-tag v-else type="info" size="small">否</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="核验人"><GadRefLabel kind="person" :value="detail.verifiedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="核验时间">{{ formatDateTime(detail.verifiedAt) }}</el-descriptions-item>
            <el-descriptions-item label="接待人"><GadRefLabel kind="employee" :value="detail.hostEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="接待部门"><GadRefLabel kind="department" :value="detail.hostDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="来访地点"><GadRefLabel kind="location" :value="detail.visitLocationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="入口门岗"><GadRefLabel kind="location" :value="detail.entryGateLocationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="实际到访人数">{{ detail.actualGuestCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="接待员"><GadRefLabel kind="person" :value="detail.receptionistId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="来访事由" :span="2">{{ detail.visitReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
            <el-descriptions-item label="登记人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="登记时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          </el-descriptions>

          <div class="vc__section-title">随行人员</div>
          <el-table :data="detail.companions || []" border size="small">
            <el-table-column prop="companionName" label="姓名" min-width="100" show-overflow-tooltip />
            <el-table-column prop="mobile" label="手机号" width="130" show-overflow-tooltip />
            <el-table-column label="证件类型" width="110">
              <template #default="scope">{{ checkinIdentityTypeLabel(scope.row.identityType) }}</template>
            </el-table-column>
            <el-table-column prop="checkinStatus" label="入访状态" width="100" />
            <el-table-column label="入访时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.checkinAt) }}</template>
            </el-table-column>
            <el-table-column label="离访时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.checkoutAt) }}</template>
            </el-table-column>
            <template #empty>
              <span class="vc__muted">无随行人员</span>
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.visitor-checkin {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vc__search :deep(.el-form-item) {
  margin-bottom: 0;
}

.vc__toolbar {
  display: flex;
  justify-content: flex-start;
  gap: 8px;
  margin-bottom: 10px;
}

.vc__pagination {
  margin-top: 10px;
  justify-content: flex-end;
}

.vc__addline {
  margin-top: 6px;
}

.vc__section-title {
  margin: 14px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.vc__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
