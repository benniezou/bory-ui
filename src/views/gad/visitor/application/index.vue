<script setup name="GadVisitorApplication" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelVisitorApplication,
  changeVisitorApplication,
  confirmVisitorApplication,
  createVisitorApplication,
  getVisitorApplication,
  listVisitorApplications,
  submitVisitorApplication,
  updateVisitorApplication
} from '@/api/gad/visitor/application'
import type {
  VisitorApplicationDecision,
  VisitorApplicationSourceType,
  VisitorApplicationUpdatePayload,
  VisitorApplicationUpsertPayload,
  VisitorApplicationVO,
  VisitorAppointmentGuestVO,
  VisitorAppointmentRequirementVO,
  VisitorAppointmentStatus,
  VisitorAppointmentType,
  VisitorConfirmResult,
  VisitorGuestInput,
  VisitorRequirementInput,
  VisitorRequirementType,
  VisitorSourceType
} from '@/types/gad/visitor/application'
import {
  VISITOR_APPLICATION_SOURCE_TYPE_OPTIONS,
  VISITOR_APPOINTMENT_STATUS_LABELS,
  VISITOR_APPOINTMENT_TYPE_LABELS,
  VISITOR_CONFIRM_RESULT_LABELS,
  VISITOR_REQUIREMENT_TYPE_LABELS,
  VISITOR_REQUIREMENT_TYPE_OPTIONS,
  VISITOR_SOURCE_TYPE_LABELS,
  visitorAppointmentStatusTagType,
  visitorConfirmResultTagType
} from '@/types/gad/visitor/application'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05.3 来访申请页（menuDir = application）。
 *
 * 口径：
 * - 与预约共用来访单表与表单字段集，额外支持 sourceType（APPLICATION 来访申请 / WALK_IN 临时来访，
 *   仅新建时可编辑，缺省 APPLICATION）与「确认」动作（仅 SUBMITTED）；
 * - 确认结果 APPROVED 通过 / REJECTED 驳回 / RETURNED 退回修改，非通过必须填写意见；
 * - 其余动作（编辑 DRAFT / 提交 DRAFT / 变更 SUBMITTED|CONFIRMED / 取消 DRAFT|SUBMITTED|CONFIRMED）
 *   与预约一致，按钮按 application:* 权限码 + 状态 v-if 显隐。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:visitor:application:list',
  query: 'gad:visitor:application:query',
  add: 'gad:visitor:application:add',
  edit: 'gad:visitor:application:edit',
  submit: 'gad:visitor:application:submit',
  cancel: 'gad:visitor:application:cancel',
  confirm: 'gad:visitor:application:confirm'
} as const

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function isCancel(error: unknown): boolean {
  return error === 'cancel' || error === 'close'
}

function statusLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_APPOINTMENT_STATUS_LABELS[value as VisitorAppointmentStatus] ?? value
}

function typeLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_APPOINTMENT_TYPE_LABELS[value as VisitorAppointmentType] ?? value
}

function sourceTypeLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_SOURCE_TYPE_LABELS[value as VisitorSourceType] ?? value
}

function confirmResultLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_CONFIRM_RESULT_LABELS[value as VisitorConfirmResult] ?? value
}

function requirementTypeLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_REQUIREMENT_TYPE_LABELS[value as VisitorRequirementType] ?? value
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<VisitorApplicationVO[]>([])
const total = ref(0)
const busy = ref(false)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  sourceType: '' as VisitorApplicationSourceType | '',
  status: '' as VisitorAppointmentStatus | '',
  appointmentType: '' as VisitorAppointmentType | '',
  hostEmployeeId: '',
  dateRange: null as [string, string] | null
})

/** 竞态守卫：翻页 / 切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询来访申请')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有来访申请查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listVisitorApplications({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      sourceType: query.sourceType || undefined,
      status: query.status || undefined,
      appointmentType: query.appointmentType || undefined,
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
  query.sourceType = ''
  query.status = ''
  query.appointmentType = ''
  query.hostEmployeeId = ''
  query.dateRange = null
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 新建 / 编辑 / 变更表单

interface GuestFormRow {
  guestName: string
  mobile: string
  organizationName: string
  isPrimaryContact: boolean
}

interface RequirementFormRow {
  requirementType: VisitorRequirementType | ''
  requirementDesc: string
  requiredAt: string
  locationId: string
}

interface ApplicationFormState {
  sourceType: VisitorApplicationSourceType
  appointmentType: VisitorAppointmentType
  visitSubject: string
  visitPurpose: string
  visitorName: string
  visitorMobile: string
  visitorOrgName: string
  visitorCount: number
  hostEmployeeId: string
  hostDeptId: string
  receptionDeptId: string
  expectedArrivalAt: string
  expectedLeaveAt: string
  visitLocationId: string
  entryGateLocationId: string
  meetingId: string
  remark: string
  guests: GuestFormRow[]
  requirements: RequirementFormRow[]
}

function createDefaultForm(): ApplicationFormState {
  return {
    sourceType: 'APPLICATION',
    appointmentType: 'NORMAL',
    visitSubject: '',
    visitPurpose: '',
    visitorName: '',
    visitorMobile: '',
    visitorOrgName: '',
    visitorCount: 1,
    hostEmployeeId: '',
    hostDeptId: '',
    receptionDeptId: '',
    expectedArrivalAt: '',
    expectedLeaveAt: '',
    visitLocationId: '',
    entryGateLocationId: '',
    meetingId: '',
    remark: '',
    guests: [],
    requirements: []
  }
}

const formVisible = ref(false)
const formLoading = ref(false)
const formSaving = ref(false)
const formMode = ref<'create' | 'edit' | 'change'>('create')
const editingRow = ref<VisitorApplicationVO | null>(null)
const form = reactive<ApplicationFormState>(createDefaultForm())

const formTitle = computed<string>(() => {
  if (formMode.value === 'edit') return '编辑来访申请'
  if (formMode.value === 'change') return '变更来访申请'
  return '新建来访申请'
})

function fillFormFromRow(row: VisitorApplicationVO): void {
  Object.assign(form, {
    sourceType: (row.sourceType === 'WALK_IN' ? 'WALK_IN' : 'APPLICATION') as VisitorApplicationSourceType,
    appointmentType: (row.appointmentType as VisitorAppointmentType | undefined) ?? 'NORMAL',
    visitSubject: row.visitSubject ?? '',
    visitPurpose: row.visitPurpose ?? '',
    visitorName: row.visitorName ?? '',
    visitorMobile: row.visitorMobile ?? '',
    visitorOrgName: row.visitorOrgName ?? '',
    visitorCount: typeof row.visitorCount === 'number' && row.visitorCount > 0 ? row.visitorCount : 1,
    hostEmployeeId: row.hostEmployeeId ?? '',
    hostDeptId: row.hostDeptId ?? '',
    receptionDeptId: row.receptionDeptId ?? '',
    expectedArrivalAt: row.expectedArrivalAt ?? '',
    expectedLeaveAt: row.expectedLeaveAt ?? '',
    visitLocationId: row.visitLocationId ?? '',
    entryGateLocationId: row.entryGateLocationId ?? '',
    meetingId: row.meetingId ?? '',
    remark: row.remark ?? '',
    guests: (row.guests ?? []).map((guest: VisitorAppointmentGuestVO): GuestFormRow => ({
      guestName: guest.guestName ?? '',
      mobile: guest.mobile ?? '',
      organizationName: guest.organizationName ?? '',
      isPrimaryContact: guest.isPrimaryContact === true
    })),
    requirements: (row.requirements ?? []).map(
      (req: VisitorAppointmentRequirementVO): RequirementFormRow => ({
        requirementType: (req.requirementType as VisitorRequirementType | undefined) ?? '',
        requirementDesc: req.requirementDesc ?? '',
        requiredAt: req.requiredAt ?? '',
        locationId: req.locationId ?? ''
      })
    )
  })
}

function openCreate(): void {
  formMode.value = 'create'
  editingRow.value = null
  Object.assign(form, createDefaultForm())
  formVisible.value = true
}

/** 编辑 / 变更先拉详情，确保 guests / requirements 明细完整 */
async function openWithDetail(mode: 'edit' | 'change', row: VisitorApplicationVO): Promise<void> {
  if (formLoading.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法加载详情')
    return
  }
  formLoading.value = true
  try {
    const detail = await getVisitorApplication(row.id, companyKey.value)
    formMode.value = mode
    editingRow.value = detail
    fillFormFromRow(detail)
    formVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formLoading.value = false
  }
}

function addGuestRow(): void {
  form.guests.push({ guestName: '', mobile: '', organizationName: '', isPrimaryContact: false })
}

function removeGuestRow(index: number): void {
  form.guests.splice(index, 1)
}

function addRequirementRow(): void {
  form.requirements.push({ requirementType: '', requirementDesc: '', requiredAt: '', locationId: '' })
}

function removeRequirementRow(index: number): void {
  form.requirements.splice(index, 1)
}

async function handleFormSubmit(): Promise<void> {
  if (formSaving.value) return
  const visitSubject = form.visitSubject.trim()
  const visitorName = form.visitorName.trim()
  const hostEmployeeId = form.hostEmployeeId.trim()
  if (visitSubject === '' || visitorName === '' || hostEmployeeId === '') {
    ElMessage.warning('来访主题、访客姓名、被访人必填')
    return
  }
  if (visitSubject.length > 255) {
    ElMessage.warning('来访主题不能超过 255 字')
    return
  }
  if (form.expectedArrivalAt === '') {
    ElMessage.warning('预计到达时间必填')
    return
  }
  if (form.expectedLeaveAt !== '' && form.expectedLeaveAt <= form.expectedArrivalAt) {
    ElMessage.warning('预计离开时间必须晚于预计到达时间')
    return
  }
  if (!Number.isFinite(form.visitorCount) || form.visitorCount < 1) {
    ElMessage.warning('来访人数必须大于 0')
    return
  }

  const guests: VisitorGuestInput[] = []
  for (const [index, guest] of form.guests.entries()) {
    const guestName = guest.guestName.trim()
    if (guestName === '') {
      ElMessage.warning(`第 ${index + 1} 位来访人员姓名必填`)
      return
    }
    guests.push({
      guestSequence: index + 1,
      guestName,
      mobile: guest.mobile.trim() || undefined,
      organizationName: guest.organizationName.trim() || undefined,
      isPrimaryContact: guest.isPrimaryContact
    })
  }

  const requirements: VisitorRequirementInput[] = []
  for (const [index, req] of form.requirements.entries()) {
    const requirementDesc = req.requirementDesc.trim()
    if (req.requirementType === '' || requirementDesc === '') {
      ElMessage.warning(`第 ${index + 1} 条接待要求的类型与说明必填`)
      return
    }
    requirements.push({
      requirementType: req.requirementType,
      requirementDesc,
      requiredAt: req.requiredAt || undefined,
      locationId: req.locationId.trim() || undefined
    })
  }

  const base: VisitorApplicationUpsertPayload = {
    companyId: companyKey.value,
    // sourceType 仅在新建时提交，编辑 / 变更沿用服务端已有值
    ...(formMode.value === 'create' ? { sourceType: form.sourceType } : {}),
    appointmentType: form.appointmentType,
    visitSubject,
    visitPurpose: form.visitPurpose.trim() || undefined,
    visitorName,
    visitorMobile: form.visitorMobile.trim() || undefined,
    visitorOrgName: form.visitorOrgName.trim() || undefined,
    visitorCount: form.visitorCount,
    hostEmployeeId,
    hostDeptId: form.hostDeptId.trim() || undefined,
    receptionDeptId: form.receptionDeptId.trim() || undefined,
    expectedArrivalAt: form.expectedArrivalAt,
    expectedLeaveAt: form.expectedLeaveAt || undefined,
    visitLocationId: form.visitLocationId.trim() || undefined,
    entryGateLocationId: form.entryGateLocationId.trim() || undefined,
    meetingId: form.meetingId.trim() || undefined,
    remark: form.remark.trim() || undefined,
    guests,
    requirements
  }

  const target = editingRow.value
  let version = 0
  if (formMode.value !== 'create') {
    if (!target) {
      ElMessage.warning('缺少编辑目标，请刷新后重试')
      return
    }
    if (target.version === undefined || target.version === null) {
      ElMessage.warning('缺少版本号，请刷新后重试')
      return
    }
    version = target.version
  }

  formSaving.value = true
  try {
    if (formMode.value === 'create') {
      await createVisitorApplication(base)
      ElMessage.success('来访申请已创建')
    } else if (target) {
      const payload: VisitorApplicationUpdatePayload = { ...base, version }
      if (formMode.value === 'edit') {
        await updateVisitorApplication(target.id, payload)
        ElMessage.success('来访申请已保存')
      } else {
        await changeVisitorApplication(target.id, payload)
        ElMessage.success('已退回待审核')
      }
    }
    formVisible.value = false
    await getList()
    if (detailVisible.value && target && detail.value?.id === target.id) {
      await loadDetail(target.id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    formSaving.value = false
  }
}

// ---------------------------------------------------------------- 确认（被访人确认）

const confirmVisible = ref(false)
const confirmTarget = ref<VisitorApplicationVO | null>(null)
const confirmSaving = ref(false)
const confirmForm = reactive({
  decision: 'APPROVED' as VisitorApplicationDecision,
  comment: ''
})

function openConfirm(row: VisitorApplicationVO): void {
  confirmTarget.value = row
  confirmForm.decision = 'APPROVED'
  confirmForm.comment = ''
  confirmVisible.value = true
}

async function handleConfirmSubmit(): Promise<void> {
  if (confirmSaving.value) return
  const target = confirmTarget.value
  if (!target) return
  if (target.version === undefined || target.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = target.version
  const comment = confirmForm.comment.trim()
  if (confirmForm.decision !== 'APPROVED' && comment === '') {
    ElMessage.warning('驳回或退回修改时必须填写意见')
    return
  }
  confirmSaving.value = true
  try {
    await confirmVisitorApplication(target.id, {
      companyId: companyKey.value,
      version,
      decision: confirmForm.decision,
      comment: comment || undefined
    })
    ElMessage.success('来访申请已确认')
    confirmVisible.value = false
    await getList()
    if (detailVisible.value && detail.value?.id === target.id) {
      await loadDetail(target.id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    confirmSaving.value = false
  }
}

// ---------------------------------------------------------------- 提交 / 取消

async function handleSubmit(row: VisitorApplicationVO): Promise<void> {
  if (busy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = row.version
  busy.value = true
  try {
    await ElMessageBox.confirm(
      `提交来访申请「${row.appointmentNo}」进入确认？提交后不可直接编辑，如需修改请走变更。`,
      '提交确认',
      { confirmButtonText: '提交', cancelButtonText: '取消', type: 'warning' }
    )
    await submitVisitorApplication(row.id, {
      companyId: companyKey.value,
      version
    })
    ElMessage.success('已提交审核')
    await getList()
    if (detailVisible.value && detail.value?.id === row.id) {
      await loadDetail(row.id)
    }
  } catch (error) {
    if (isCancel(error)) return
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    busy.value = false
  }
}

async function handleCancel(row: VisitorApplicationVO): Promise<void> {
  if (busy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = row.version
  let reason = ''
  try {
    const { value } = await ElMessageBox.prompt(
      '请输入取消原因（必填）',
      `取消来访申请 ${row.appointmentNo}`,
      {
        inputType: 'textarea',
        inputPlaceholder: '取消原因（必填）',
        inputValidator: (text: string) => ((text ?? '').trim() !== '' ? true : '取消原因必填'),
        confirmButtonText: '确认取消',
        cancelButtonText: '返回',
        type: 'warning'
      }
    )
    reason = String(value ?? '').trim()
  } catch (error) {
    if (isCancel(error)) return
    ElMessage.error(errorMessage(error))
    return
  }
  if (reason === '') {
    ElMessage.warning('取消原因必填')
    return
  }
  busy.value = true
  try {
    await cancelVisitorApplication(row.id, {
      companyId: companyKey.value,
      version,
      reason
    })
    ElMessage.success('来访申请已取消')
    await getList()
    if (detailVisible.value && detail.value?.id === row.id) {
      await loadDetail(row.id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<VisitorApplicationVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法加载详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const loaded = await getVisitorApplication(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = loaded
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function openDetail(id: string): void {
  detail.value = null
  detailVisible.value = true
  void loadDetail(id)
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
  <div class="app-container gadget-visitor-application">

    <!-- 搜索卡 -->
    <el-card shadow="never" class="vap__card">
      <el-form :inline="true" :model="query" class="vap__filters" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            placeholder="单号 / 主题 / 访客"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="申请来源">
          <el-select v-model="query.sourceType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in VISITOR_APPLICATION_SOURCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="(label, value) in VISITOR_APPOINTMENT_STATUS_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="预约类型">
          <el-select v-model="query.appointmentType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="(label, value) in VISITOR_APPOINTMENT_TYPE_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="被访人">
          <GadRefInput v-model="query.hostEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择被访人" style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="到访日期">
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
          <el-button v-if="checkPermi([PERM.list])" type="primary" icon="Search" @click="handleQuery">
            查询
          </el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 表格卡 -->
    <el-card shadow="never" class="vap__card">
      <div class="vap__toolbar">
        <div class="vap__toolbar-left">
          <el-button v-if="checkPermi([PERM.add])" type="primary" icon="Plus" @click="openCreate">
            新建来访申请
          </el-button>
        </div>
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </div>

      <el-table v-loading="loading" :data="rows" row-key="id" border>
        <el-table-column prop="appointmentNo" label="申请单号" width="150" show-overflow-tooltip />
        <el-table-column label="来源" width="95" align="center">
          <template #default="scope">
            <el-tag type="info" size="small">{{ sourceTypeLabel(scope.row.sourceType) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="visitSubject" label="来访主题" min-width="160" show-overflow-tooltip />
        <el-table-column label="访客姓名" width="100" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.visitorName || '—' }}</template>
        </el-table-column>
        <el-table-column label="访客单位" min-width="140" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.visitorOrgName || '—' }}</template>
        </el-table-column>
        <el-table-column label="来访人数" width="85" align="center">
          <template #default="scope">{{ scope.row.visitorCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="被访人" width="120" show-overflow-tooltip>
          <template #default="scope"><GadRefLabel kind="employee" :value="scope.row.hostEmployeeId" :company-id="companyKey" /></template>
        </el-table-column>
        <el-table-column label="预计到达" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.expectedArrivalAt) }}</template>
        </el-table-column>
        <el-table-column label="预计离开" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.expectedLeaveAt) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="scope">
            <el-tag :type="visitorAppointmentStatusTagType(scope.row.status)" size="small">
              {{ statusLabel(scope.row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="290" fixed="right">
          <template #default="scope">
            <el-button link type="primary" @click="openDetail(scope.row.id)">详情</el-button>
            <el-button
              v-if="checkPermi([PERM.confirm]) && scope.row.status === 'SUBMITTED'"
              link
              type="success"
              :disabled="busy"
              @click="openConfirm(scope.row as VisitorApplicationVO)"
            >
              确认
            </el-button>
            <el-button
              v-if="checkPermi([PERM.edit]) && scope.row.status === 'DRAFT'"
              link
              type="primary"
              :disabled="formLoading"
              @click="openWithDetail('edit', scope.row as VisitorApplicationVO)"
            >
              编辑
            </el-button>
            <el-button
              v-if="checkPermi([PERM.submit]) && scope.row.status === 'DRAFT'"
              link
              type="success"
              :disabled="busy"
              @click="handleSubmit(scope.row as VisitorApplicationVO)"
            >
              提交
            </el-button>
            <el-button
              v-if="checkPermi([PERM.edit]) && (scope.row.status === 'SUBMITTED' || scope.row.status === 'CONFIRMED')"
              link
              type="warning"
              :disabled="formLoading"
              @click="openWithDetail('change', scope.row as VisitorApplicationVO)"
            >
              变更
            </el-button>
            <el-button
              v-if="checkPermi([PERM.cancel]) && (scope.row.status === 'DRAFT' || scope.row.status === 'SUBMITTED' || scope.row.status === 'CONFIRMED')"
              link
              type="danger"
              :disabled="busy"
              @click="handleCancel(scope.row as VisitorApplicationVO)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="72" description="暂无来访申请" />
        </template>
      </el-table>

      <el-pagination
        :current-page="query.pageNum"
        :page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="vap__pagination"
        @size-change="(size: number) => { query.pageSize = size; query.pageNum = 1; getList() }"
        @current-change="(page: number) => { query.pageNum = page; getList() }"
      />
    </el-card>

    <!-- 新建 / 编辑 / 变更 对话框 -->
    <el-dialog
      v-model="formVisible"
      :title="formTitle"
      width="920px"
      :close-on-click-modal="false"
      top="6vh"
    >
      <el-alert
        v-if="formMode === 'change'"
        type="warning"
        :closable="false"
        show-icon
        class="vap__alert"
        title="变更提交后单据将退回待审核，需重新审核确认。"
      />
      <el-form :model="form" label-width="100px" @submit.prevent>
        <el-row :gutter="16">
          <el-col :span="24">
            <el-form-item label="申请来源" required>
              <el-radio-group v-model="form.sourceType" :disabled="formMode !== 'create'">
                <el-radio
                  v-for="item in VISITOR_APPLICATION_SOURCE_TYPE_OPTIONS"
                  :key="item.value"
                  :value="item.value"
                >
                  {{ item.label }}
                </el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="预约类型" required>
              <el-select v-model="form.appointmentType" style="width: 100%">
                <el-option
                  v-for="(label, value) in VISITOR_APPOINTMENT_TYPE_LABELS"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来访主题" required>
              <el-input v-model="form.visitSubject" maxlength="255" placeholder="必填" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="来访目的">
              <el-input v-model="form.visitPurpose" maxlength="500" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="访客姓名" required>
              <el-input v-model="form.visitorName" maxlength="128" placeholder="必填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="访客手机">
              <el-input v-model="form.visitorMobile" maxlength="32" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="访客单位">
              <el-input v-model="form.visitorOrgName" maxlength="255" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来访人数">
              <el-input-number v-model="form.visitorCount" :min="1" :max="9999" controls-position="right" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="被访人" required>
              <GadRefInput v-model="form.hostEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择被访人" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="被访部门">
              <GadRefInput v-model="form.hostDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择被访部门" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接待部门">
              <GadRefInput v-model="form.receptionDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择接待部门" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="预计到达" required>
              <el-date-picker
                v-model="form.expectedArrivalAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="必填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="预计离开">
              <el-date-picker
                v-model="form.expectedLeaveAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填，需晚于预计到达"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来访地点">
              <GadRefInput v-model="form.visitLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择来访地点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="入厂门岗">
              <GadRefInput v-model="form.entryGateLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择入厂门岗" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="关联会议">
              <el-input v-model="form.meetingId" maxlength="64" placeholder="会议 ID（选填）" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="1000" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <!-- 来访人员明细 -->
      <div class="vap__section-title">
        <span>来访人员</span>
        <el-button link type="primary" icon="Plus" @click="addGuestRow">添加来访人员</el-button>
      </div>
      <el-table :data="form.guests" border size="small">
        <el-table-column label="序号" width="60" align="center">
          <template #default="scope">{{ scope.$index + 1 }}</template>
        </el-table-column>
        <el-table-column label="姓名" min-width="120">
          <template #default="scope">
            <el-input v-model="scope.row.guestName" maxlength="128" placeholder="必填" />
          </template>
        </el-table-column>
        <el-table-column label="手机号" width="140">
          <template #default="scope">
            <el-input v-model="scope.row.mobile" maxlength="32" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="所属单位" min-width="150">
          <template #default="scope">
            <el-input v-model="scope.row.organizationName" maxlength="255" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="主要联系人" width="90" align="center">
          <template #default="scope">
            <el-checkbox v-model="scope.row.isPrimaryContact" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template #default="scope">
            <el-button link type="danger" @click="removeGuestRow(scope.$index)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="50" description="暂无来访人员（选填）" />
        </template>
      </el-table>

      <!-- 接待要求明细 -->
      <div class="vap__section-title">
        <span>接待要求</span>
        <el-button link type="primary" icon="Plus" @click="addRequirementRow">添加接待要求</el-button>
      </div>
      <el-table :data="form.requirements" border size="small">
        <el-table-column label="序号" width="60" align="center">
          <template #default="scope">{{ scope.$index + 1 }}</template>
        </el-table-column>
        <el-table-column label="要求类型" width="130">
          <template #default="scope">
            <el-select v-model="scope.row.requirementType" placeholder="必填" style="width: 100%">
              <el-option
                v-for="item in VISITOR_REQUIREMENT_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="要求说明" min-width="180">
          <template #default="scope">
            <el-input v-model="scope.row.requirementDesc" maxlength="500" placeholder="必填" />
          </template>
        </el-table-column>
        <el-table-column label="要求时间" width="185">
          <template #default="scope">
            <el-date-picker
              v-model="scope.row.requiredAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="地点" width="130">
          <template #default="scope">
            <GadRefInput v-model="scope.row.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template #default="scope">
            <el-button link type="danger" @click="removeRequirementRow(scope.$index)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="50" description="暂无接待要求（选填）" />
        </template>
      </el-table>

      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSaving" @click="handleFormSubmit">
          {{ formMode === 'change' ? '提交变更' : '保存' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 确认对话框（被访人确认） -->
    <el-dialog v-model="confirmVisible" title="确认来访申请" width="520px" append-to-body>
      <el-descriptions v-if="confirmTarget" :column="2" border size="small" class="vap__confirm-desc">
        <el-descriptions-item label="申请单号">{{ confirmTarget.appointmentNo }}</el-descriptions-item>
        <el-descriptions-item label="访客姓名">
          {{ confirmTarget.visitorName || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="来访主题" :span="2">
          {{ confirmTarget.visitSubject || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="预计到达">
          {{ formatDateTime(confirmTarget.expectedArrivalAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="来访人数">
          {{ confirmTarget.visitorCount ?? '—' }}
        </el-descriptions-item>
      </el-descriptions>
      <el-form label-width="90px">
        <el-form-item label="确认结果" required>
          <el-radio-group v-model="confirmForm.decision">
            <el-radio value="APPROVED">通过</el-radio>
            <el-radio value="REJECTED">驳回</el-radio>
            <el-radio value="RETURNED">退回修改</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="确认意见" :required="confirmForm.decision !== 'APPROVED'">
          <el-input
            v-model="confirmForm.comment"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            :placeholder="confirmForm.decision === 'APPROVED' ? '选填' : '驳回或退回修改时必填'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="confirmVisible = false">取消</el-button>
        <el-button type="primary" :loading="confirmSaving" @click="handleConfirmSubmit">提交确认</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="来访申请详情" size="880px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="申请单号">{{ detail.appointmentNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="visitorAppointmentStatusTagType(detail.status)" size="small">
                {{ statusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="来源">{{ sourceTypeLabel(detail.sourceType) }}</el-descriptions-item>
            <el-descriptions-item label="预约类型">{{ typeLabel(detail.appointmentType) }}</el-descriptions-item>
            <el-descriptions-item label="来访主题" :span="2">
              {{ detail.visitSubject || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="来访目的" :span="2">
              {{ detail.visitPurpose || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="访客姓名">{{ detail.visitorName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="访客手机">{{ detail.visitorMobile || '—' }}</el-descriptions-item>
            <el-descriptions-item label="访客单位">{{ detail.visitorOrgName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="来访人数">{{ detail.visitorCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="被访人"><GadRefLabel kind="employee" :value="detail.hostEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="被访部门"><GadRefLabel kind="department" :value="detail.hostDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="接待部门"><GadRefLabel kind="department" :value="detail.receptionDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="访客档案"><GadRefLabel kind="visitor" :value="detail.visitorId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="预计到达">
              {{ formatDateTime(detail.expectedArrivalAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="预计离开">
              {{ formatDateTime(detail.expectedLeaveAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="来访地点"><GadRefLabel kind="location" :value="detail.visitLocationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="入厂门岗">
              <GadRefLabel kind="location" :value="detail.entryGateLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="关联会议">{{ detail.meetingId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="提交时间">
              {{ formatDateTime(detail.submittedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="确认时间">
              {{ formatDateTime(detail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="确认结果">
              <el-tag
                v-if="detail.confirmResult"
                :type="visitorConfirmResultTagType(detail.confirmResult)"
                size="small"
              >
                {{ confirmResultLabel(detail.confirmResult) }}
              </el-tag>
              <span v-else>—</span>
            </el-descriptions-item>
            <el-descriptions-item label="确认意见" :span="2">
              {{ detail.confirmComment || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="取消原因" :span="2">
              {{ detail.cancelReason || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="版本号">{{ detail.version ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          </el-descriptions>

          <div class="vap__section-title">来访人员</div>
          <el-table :data="detail.guests || []" border size="small">
            <el-table-column label="序号" width="60" align="center">
              <template #default="scope">{{ scope.row.guestSequence ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="姓名" width="100" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.guestName || '—' }}</template>
            </el-table-column>
            <el-table-column label="手机号" width="120">
              <template #default="scope">{{ scope.row.mobile || '—' }}</template>
            </el-table-column>
            <el-table-column label="所属单位" min-width="140" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.organizationName || '—' }}</template>
            </el-table-column>
            <el-table-column label="证件类型" width="100">
              <template #default="scope">{{ scope.row.identityType || '—' }}</template>
            </el-table-column>
            <el-table-column label="主要联系人" width="90" align="center">
              <template #default="scope">
                <el-tag v-if="scope.row.isPrimaryContact" type="success" size="small">是</el-tag>
                <span v-else>—</span>
              </template>
            </el-table-column>
            <el-table-column label="核验状态" width="90">
              <template #default="scope">{{ scope.row.checkStatus || '—' }}</template>
            </el-table-column>
            <el-table-column label="备注" min-width="100" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.remark || '—' }}</template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="60" description="暂无来访人员" />
            </template>
          </el-table>

          <div class="vap__section-title">接待要求</div>
          <el-table :data="detail.requirements || []" border size="small">
            <el-table-column label="要求类型" width="90">
              <template #default="scope">{{ requirementTypeLabel(scope.row.requirementType) }}</template>
            </el-table-column>
            <el-table-column label="要求说明" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.requirementDesc || '—' }}</template>
            </el-table-column>
            <el-table-column label="要求时间" width="150">
              <template #default="scope">{{ formatDateTime(scope.row.requiredAt) }}</template>
            </el-table-column>
            <el-table-column label="地点" width="100">
              <template #default="scope"><GadRefLabel kind="location" :value="scope.row.locationId" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="scope">{{ scope.row.status || '—' }}</template>
            </el-table-column>
            <el-table-column label="执行人" width="100">
              <template #default="scope"><GadRefLabel kind="person" :value="scope.row.assignedTo" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="结果说明" min-width="120" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.resultNote || '—' }}</template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="60" description="暂无接待要求" />
            </template>
          </el-table>

          <div class="vap__section-title">审核记录</div>
          <el-table :data="detail.reviews || []" border size="small">
            <el-table-column label="审核结果" width="100">
              <template #default="scope">
                <el-tag :type="visitorConfirmResultTagType(scope.row.reviewResult)" size="small">
                  {{ confirmResultLabel(scope.row.reviewResult) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="审核意见" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.reviewComment || '—' }}</template>
            </el-table-column>
            <el-table-column label="审核人" width="110">
              <template #default="scope"><GadRefLabel kind="person" :value="scope.row.reviewerId" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="审核时间" width="150">
              <template #default="scope">{{ formatDateTime(scope.row.reviewedAt) }}</template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="60" description="暂无审核记录" />
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.gadget-visitor-application {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vap__card {
  margin-bottom: 0;
}

.vap__alert {
  margin-bottom: 8px;
}

.vap__filters {
  margin-top: 0;
}

.vap__toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.vap__toolbar-left {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.vap__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.vap__section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
  margin: 14px 0 8px;
}

.vap__confirm-desc {
  margin-bottom: 12px;
}
</style>
