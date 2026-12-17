<script setup name="GadMeetingInfo" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelMeetingInfo,
  createMeetingInfo,
  getMeetingInfo,
  listMeetingInfos,
  markMeetingInfoReady,
  postponeMeetingInfo,
  rescheduleMeetingInfo,
  updateMeetingInfo
} from '@/api/gad/meeting/info'
import {
  MEETING_CANCELLABLE_STATUSES,
  MEETING_EDITABLE_STATUSES,
  MEETING_MODE_OPTIONS,
  MEETING_POSTPONABLE_STATUSES,
  MEETING_READY_FROM_STATUSES,
  MEETING_RESCHEDULABLE_STATUSES,
  MEETING_STATUS_OPTIONS,
  MEETING_TYPE_OPTIONS,
  meetingModeLabel,
  meetingModeTagType,
  meetingStatusLabel,
  meetingStatusTagType,
  meetingTypeLabel,
  meetingTypeTagType,
  type MeetingInfoVO,
  type MeetingMode,
  type MeetingType
} from '@/types/gad/meeting/info'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 正式会议信息页（菜单组件 gad/meeting/info/index）。
 *
 * - 列表（类型/模式/状态/组织人/来源单据/计划开始范围/关键字筛选）、详情、新增、编辑（须带 dataVersion）；
 * - 状态动作：就绪（PLANNED）、延期（PLANNED/READY，必填原因）、改期（POSTPONED，新起止时间）、
 *   取消（PLANNED/READY/POSTPONED，必填原因），均以 dataVersion 做 CAS 乐观锁；
 * - 仅 PLANNED/READY/POSTPONED 可编辑，会议编号由后端发号不可指定。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:info:list',
  query: 'gad:meeting:info:query',
  add: 'gad:meeting:info:add',
  edit: 'gad:meeting:info:edit',
  ready: 'gad:meeting:info:ready',
  postpone: 'gad:meeting:info:postpone',
  reschedule: 'gad:meeting:info:reschedule',
  cancel: 'gad:meeting:info:cancel'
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

function inStatusList(status: string | null | undefined, list: string[]): boolean {
  return status !== null && status !== undefined && list.includes(status)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<MeetingInfoVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  meetingType: '',
  meetingMode: '',
  status: '',
  organizerId: '',
  applicationId: '',
  bookingId: '',
  arrangementId: '',
  plannedStartFrom: '',
  plannedStartTo: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingInfos({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      meetingType: query.meetingType || undefined,
      meetingMode: query.meetingMode || undefined,
      status: query.status || undefined,
      organizerId: query.organizerId.trim() || undefined,
      applicationId: query.applicationId.trim() || undefined,
      bookingId: query.bookingId.trim() || undefined,
      arrangementId: query.arrangementId.trim() || undefined,
      plannedStartFrom: query.plannedStartFrom || undefined,
      plannedStartTo: query.plannedStartTo || undefined,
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
  if (
    query.plannedStartFrom !== ''
    && query.plannedStartTo !== ''
    && query.plannedStartFrom > query.plannedStartTo
  ) {
    ElMessage.warning('计划开始范围起始时间不能晚于结束时间')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.meetingType = ''
  query.meetingMode = ''
  query.status = ''
  query.organizerId = ''
  query.applicationId = ''
  query.bookingId = ''
  query.arrangementId = ''
  query.plannedStartFrom = ''
  query.plannedStartTo = ''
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<MeetingInfoVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingInfoVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看正式会议详情的权限')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  detail.value = null
  detailVisible.value = true
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingInfo(row.id, companyId)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 表单

interface InfoFormModel {
  applicationId: string
  bookingId: string
  arrangementId: string
  meetingSubject: string
  meetingType: MeetingType
  meetingMode: MeetingMode
  organizerId: string
  organizerDeptId: string
  hostEmployeeId: string
  secretaryEmployeeId: string
  plannedStartAt: string
  plannedEndAt: string
  onlinePlatform: string
  onlineMeetingUrl: string
  meetingPassword: string
  agenda: string
  attendeeCount: number | undefined
  remark: string
  dataVersion: number | null
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')

const form = reactive<InfoFormModel>({
  applicationId: '',
  bookingId: '',
  arrangementId: '',
  meetingSubject: '',
  meetingType: 'DAILY',
  meetingMode: 'OFFLINE',
  organizerId: '',
  organizerDeptId: '',
  hostEmployeeId: '',
  secretaryEmployeeId: '',
  plannedStartAt: '',
  plannedEndAt: '',
  onlinePlatform: '',
  onlineMeetingUrl: '',
  meetingPassword: '',
  agenda: '',
  attendeeCount: undefined,
  remark: '',
  dataVersion: null
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑正式会议' : '新增正式会议'))

const formRules: FormRules = {
  meetingSubject: [
    { required: true, message: '请输入会议主题', trigger: 'blur' },
    { max: 255, message: '会议主题不能超过 255 个字符', trigger: 'blur' }
  ],
  meetingType: [{ required: true, message: '请选择会议类型', trigger: 'change' }],
  meetingMode: [{ required: true, message: '请选择会议模式', trigger: 'change' }],
  onlinePlatform: [{ max: 128, message: '线上平台不能超过 128 个字符', trigger: 'blur' }],
  onlineMeetingUrl: [{ max: 1000, message: '线上会议链接不能超过 1000 个字符', trigger: 'blur' }],
  meetingPassword: [{ max: 255, message: '入会密码不能超过 255 个字符', trigger: 'blur' }],
  agenda: [{ max: 20000, message: '会议议程不能超过 20000 个字符', trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    applicationId: '',
    bookingId: '',
    arrangementId: '',
    meetingSubject: '',
    meetingType: 'DAILY' as MeetingType,
    meetingMode: 'OFFLINE' as MeetingMode,
    organizerId: '',
    organizerDeptId: '',
    hostEmployeeId: '',
    secretaryEmployeeId: '',
    plannedStartAt: '',
    plannedEndAt: '',
    onlinePlatform: '',
    onlineMeetingUrl: '',
    meetingPassword: '',
    agenda: '',
    attendeeCount: undefined,
    remark: '',
    dataVersion: null
  })
}

function fillForm(data: MeetingInfoVO): void {
  Object.assign(form, {
    applicationId: data.applicationId ?? '',
    bookingId: data.bookingId ?? '',
    arrangementId: data.arrangementId ?? '',
    meetingSubject: data.meetingSubject ?? '',
    meetingType: (data.meetingType ?? 'DAILY') as MeetingType,
    meetingMode: (data.meetingMode ?? 'OFFLINE') as MeetingMode,
    organizerId: data.organizerId ?? '',
    organizerDeptId: data.organizerDeptId ?? '',
    hostEmployeeId: data.hostEmployeeId ?? '',
    secretaryEmployeeId: data.secretaryEmployeeId ?? '',
    plannedStartAt: data.plannedStartAt ?? '',
    plannedEndAt: data.plannedEndAt ?? '',
    onlinePlatform: data.onlinePlatform ?? '',
    onlineMeetingUrl: data.onlineMeetingUrl ?? '',
    meetingPassword: data.meetingPassword ?? '',
    agenda: data.agenda ?? '',
    attendeeCount: data.attendeeCount ?? undefined,
    remark: data.remark ?? '',
    dataVersion: data.dataVersion ?? null
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增正式会议权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增正式会议')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function openEdit(row: MeetingInfoVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑正式会议权限')
    return
  }
  if (!inStatusList(row.status, MEETING_EDITABLE_STATUSES)) {
    ElMessage.warning('仅已计划、已就绪或已延期的会议允许编辑')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  formLoading.value = true
  try {
    const data = await getMeetingInfo(row.id, companyId)
    fillForm(data)
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    formLoading.value = false
  }
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    void nextTick(() => formRef.value?.clearValidate())
  }
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (!/^\d+$/.test(form.organizerId.trim())) {
    ElMessage.warning('会议组织人ID必须为数字')
    return
  }
  for (const field of [
    { value: form.applicationId, label: '来源会议申请ID' },
    { value: form.bookingId, label: '来源会议预约ID' },
    { value: form.arrangementId, label: '来源会议安排ID' },
    { value: form.organizerDeptId, label: '组织人部门ID' },
    { value: form.hostEmployeeId, label: '主持人员工ID' },
    { value: form.secretaryEmployeeId, label: '记录人员工ID' }
  ]) {
    if (field.value.trim() !== '' && !/^\d+$/.test(field.value.trim())) {
      ElMessage.warning(`${field.label}必须为数字`)
      return
    }
  }
  const startAt = form.plannedStartAt.trim()
  const endAt = form.plannedEndAt.trim()
  if (startAt === '' || endAt === '') {
    ElMessage.warning('请填写计划开始时间与计划结束时间')
    return
  }
  if (startAt >= endAt) {
    ElMessage.warning('计划开始时间必须早于计划结束时间')
    return
  }
  if (form.attendeeCount !== undefined && form.attendeeCount !== null) {
    if (!Number.isInteger(form.attendeeCount) || form.attendeeCount <= 0) {
      ElMessage.warning('参会人数必须为正整数')
      return
    }
  }
  const agenda = form.agenda.trim()
  if (agenda !== '') {
    if (agenda.length > 20000) {
      ElMessage.warning('会议议程不能超过 20000 个字符')
      return
    }
    try {
      const parsed: unknown = JSON.parse(agenda)
      if (parsed === null || typeof parsed !== 'object') {
        throw new Error('not object')
      }
    } catch {
      ElMessage.warning('会议议程必须为合法的 JSON 对象或数组文本')
      return
    }
  }
  const companyId = companyKey.value
  if (companyId === '') {
    ElMessage.warning('缺少公司信息')
    return
  }
  if (formMode.value === 'edit' && form.dataVersion === null) {
    ElMessage.warning('缺少数据版本 dataVersion，请重新打开编辑')
    return
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId,
      applicationId: form.applicationId.trim() || null,
      bookingId: form.bookingId.trim() || null,
      arrangementId: form.arrangementId.trim() || null,
      meetingSubject: form.meetingSubject.trim(),
      meetingType: form.meetingType,
      meetingMode: form.meetingMode,
      organizerId: form.organizerId.trim(),
      organizerDeptId: form.organizerDeptId.trim() || null,
      hostEmployeeId: form.hostEmployeeId.trim() || null,
      secretaryEmployeeId: form.secretaryEmployeeId.trim() || null,
      plannedStartAt: startAt,
      plannedEndAt: endAt,
      onlinePlatform: form.onlinePlatform.trim() || null,
      onlineMeetingUrl: form.onlineMeetingUrl.trim() || null,
      meetingPassword: form.meetingPassword.trim() || null,
      agenda: agenda === '' ? null : agenda,
      attendeeCount: form.attendeeCount ?? null,
      remark: form.remark.trim() || null,
      dataVersion: form.dataVersion
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少正式会议ID')
      await updateMeetingInfo(currentId.value, payload)
      ElMessage.success('正式会议已更新')
    } else {
      await createMeetingInfo(payload)
      ElMessage.success('正式会议已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态动作

type ActionMode = 'ready' | 'postpone' | 'reschedule' | 'cancel'

const actionVisible = ref(false)
const actionMode = ref<ActionMode>('ready')
const actionSubmitting = ref(false)
const actionTarget = ref<MeetingInfoVO | null>(null)

const actionForm = reactive({
  reason: '',
  remark: '',
  plannedStartAt: '',
  plannedEndAt: ''
})

const actionTitle = computed(() => {
  switch (actionMode.value) {
    case 'postpone':
      return '会议延期'
    case 'reschedule':
      return '会议改期'
    case 'cancel':
      return '取消会议'
    default:
      return '标记会议就绪'
  }
})

const actionReasonLabel = computed(() => {
  if (actionMode.value === 'postpone') return '延期原因'
  if (actionMode.value === 'cancel') return '取消原因'
  if (actionMode.value === 'reschedule') return '改期说明'
  return '就绪说明'
})

const actionReasonRequired = computed(
  () => actionMode.value === 'postpone' || actionMode.value === 'cancel'
)

function openAction(row: MeetingInfoVO, mode: ActionMode): void {
  const permMap: Record<ActionMode, string> = {
    ready: PERM.ready,
    postpone: PERM.postpone,
    reschedule: PERM.reschedule,
    cancel: PERM.cancel
  }
  if (!hasPermission(permMap[mode])) {
    ElMessage.warning('当前用户没有该会议状态动作的权限')
    return
  }
  const allowedMap: Record<ActionMode, string[]> = {
    ready: MEETING_READY_FROM_STATUSES,
    postpone: MEETING_POSTPONABLE_STATUSES,
    reschedule: MEETING_RESCHEDULABLE_STATUSES,
    cancel: MEETING_CANCELLABLE_STATUSES
  }
  if (!inStatusList(row.status, allowedMap[mode])) {
    ElMessage.warning(`当前会议状态（${meetingStatusLabel(row.status)}）不允许执行该操作`)
    return
  }
  if (row.dataVersion === null || row.dataVersion === undefined) {
    ElMessage.warning('当前记录缺少数据版本 dataVersion，请刷新后重试')
    return
  }
  actionMode.value = mode
  actionTarget.value = row
  Object.assign(actionForm, {
    reason: '',
    remark: '',
    plannedStartAt: mode === 'reschedule' ? (row.plannedStartAt ?? '') : '',
    plannedEndAt: mode === 'reschedule' ? (row.plannedEndAt ?? '') : ''
  })
  actionVisible.value = true
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionSubmitting.value = false
  }
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const target = actionTarget.value
  if (!target) return
  const dataVersion = target.dataVersion
  if (dataVersion === null || dataVersion === undefined) {
    ElMessage.warning('当前记录缺少数据版本 dataVersion，请刷新后重试')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') {
    ElMessage.warning('缺少公司信息')
    return
  }
  const reason = actionForm.reason.trim()
  if (reason.length > 1000) {
    ElMessage.warning('原因说明不能超过 1000 个字符')
    return
  }
  const remark = actionForm.remark.trim()
  if (remark.length > 1000) {
    ElMessage.warning('备注不能超过 1000 个字符')
    return
  }
  if (actionReasonRequired.value && reason === '') {
    ElMessage.warning(`请填写${actionReasonLabel.value}`)
    return
  }
  const startAt = actionForm.plannedStartAt.trim()
  const endAt = actionForm.plannedEndAt.trim()
  if (actionMode.value === 'reschedule') {
    if (startAt === '' || endAt === '') {
      ElMessage.warning('改期必须填写新的计划开始时间与结束时间')
      return
    }
    if (startAt >= endAt) {
      ElMessage.warning('计划开始时间必须早于计划结束时间')
      return
    }
  }
  actionSubmitting.value = true
  try {
    const basePayload = {
      companyId,
      reason: reason || null,
      changeReason: reason || null,
      remark: remark || null,
      dataVersion
    }
    if (actionMode.value === 'ready') {
      await markMeetingInfoReady(target.id, basePayload)
      ElMessage.success('会议已标记为就绪')
    } else if (actionMode.value === 'postpone') {
      await postponeMeetingInfo(target.id, basePayload)
      ElMessage.success('会议已延期')
    } else if (actionMode.value === 'reschedule') {
      await rescheduleMeetingInfo(target.id, {
        ...basePayload,
        plannedStartAt: startAt,
        plannedEndAt: endAt
      })
      ElMessage.success('会议已改期')
    } else {
      await cancelMeetingInfo(target.id, basePayload)
      ElMessage.success('会议已取消')
    }
    actionVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  query.meetingType = ''
  query.meetingMode = ''
  query.status = ''
  query.organizerId = ''
  query.applicationId = ''
  query.bookingId = ''
  query.arrangementId = ''
  query.plannedStartFrom = ''
  query.plannedStartTo = ''
  query.keyword = ''

  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null

  formVisible.value = false
  actionVisible.value = false

  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="meeting-info-page app-container">

    <el-card shadow="never" class="meeting-info-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议类型">
          <el-select v-model="query.meetingType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in MEETING_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="会议模式">
          <el-select v-model="query.meetingMode" clearable placeholder="全部" style="width: 100px">
            <el-option
              v-for="item in MEETING_MODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in MEETING_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="组织人">
          <GadRefInput v-model="query.organizerId" kind="user" :company-id="companyKey" clearable placeholder="请选择组织人" style="width: 110px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="申请ID">
          <el-input
            v-model="query.applicationId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 100px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="预约ID">
          <el-input
            v-model="query.bookingId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 100px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="安排ID">
          <el-input
            v-model="query.arrangementId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 100px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="计划开始">
          <el-date-picker
            v-model="query.plannedStartFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="起始时间"
            style="width: 185px"
          />
          <span class="meeting-info-page__range-sep">~</span>
          <el-date-picker
            v-model="query.plannedStartTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="结束时间"
            style="width: 185px"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="255"
            placeholder="会议编号/主题"
            style="width: 170px"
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
        <div class="meeting-info-page__toolbar">
          <span class="meeting-info-page__title">正式会议</span>
          <div class="meeting-info-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增会议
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
        empty-text="暂无正式会议"
      >
        <el-table-column label="会议编号" prop="meetingNo" width="140" show-overflow-tooltip />
        <el-table-column label="会议主题" prop="meetingSubject" min-width="180" show-overflow-tooltip />
        <el-table-column label="类型" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="meetingTypeTagType(row.meetingType)" size="small">
              {{ meetingTypeLabel(row.meetingType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="模式" width="75" align="center">
          <template #default="{ row }">
            <el-tag :type="meetingModeTagType(row.meetingMode)" size="small">
              {{ meetingModeLabel(row.meetingMode) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="meetingStatusTagType(row.status)" size="small">
              {{ meetingStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="计划开始" width="160">
          <template #default="{ row }">{{ formatDateTime(row.plannedStartAt) }}</template>
        </el-table-column>
        <el-table-column label="计划结束" width="160">
          <template #default="{ row }">{{ formatDateTime(row.plannedEndAt) }}</template>
        </el-table-column>
        <el-table-column label="组织人" prop="organizerId" width="95" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.organizerId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="参会人数" width="85" align="center">
          <template #default="{ row }">{{ row.attendeeCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="版本" width="65" align="center">
          <template #default="{ row }">{{ row.dataVersion ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="330" fixed="right">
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
              v-if="hasPermission(PERM.edit) && inStatusList(row.status, MEETING_EDITABLE_STATUSES)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.ready) && inStatusList(row.status, MEETING_READY_FROM_STATUSES)"
              link
              type="success"
              size="small"
              @click="openAction(row, 'ready')"
            >
              就绪
            </el-button>
            <el-button
              v-if="hasPermission(PERM.postpone) && inStatusList(row.status, MEETING_POSTPONABLE_STATUSES)"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'postpone')"
            >
              延期
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reschedule) && inStatusList(row.status, MEETING_RESCHEDULABLE_STATUSES)"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'reschedule')"
            >
              改期
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && inStatusList(row.status, MEETING_CANCELLABLE_STATUSES)"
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

      <div class="meeting-info-page__pagination">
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

    <el-drawer
      :model-value="detailVisible"
      title="正式会议详情"
      size="720px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-info-page__detail">
        <template v-if="detail">
          <div class="meeting-info-page__detail-head">
            <h3 class="meeting-info-page__detail-name">{{ detail.meetingSubject || '—' }}</h3>
            <el-tag :type="meetingStatusTagType(detail.status)" size="small">
              {{ meetingStatusLabel(detail.status) }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="会议ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="会议编号">{{ detail.meetingNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="会议类型">{{ meetingTypeLabel(detail.meetingType) }}</el-descriptions-item>
            <el-descriptions-item label="会议模式">{{ meetingModeLabel(detail.meetingMode) }}</el-descriptions-item>
            <el-descriptions-item label="来源申请ID">{{ detail.applicationId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="来源预约ID">{{ detail.bookingId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="来源安排ID">{{ detail.arrangementId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="组织人"><GadRefLabel kind="person" :value="detail.organizerId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="组织人部门"><GadRefLabel kind="department" :value="detail.organizerDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="主持人员工"><GadRefLabel kind="employee" :value="detail.hostEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="记录人员工"><GadRefLabel kind="employee" :value="detail.secretaryEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="数据版本">{{ detail.dataVersion ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="计划开始">{{ formatDateTime(detail.plannedStartAt) }}</el-descriptions-item>
            <el-descriptions-item label="计划结束">{{ formatDateTime(detail.plannedEndAt) }}</el-descriptions-item>
            <el-descriptions-item label="实际开始">{{ formatDateTime(detail.actualStartAt) }}</el-descriptions-item>
            <el-descriptions-item label="实际结束">{{ formatDateTime(detail.actualEndAt) }}</el-descriptions-item>
            <el-descriptions-item label="线上平台">{{ detail.onlinePlatform || '—' }}</el-descriptions-item>
            <el-descriptions-item label="线上链接">
              <span class="meeting-info-page__url">{{ detail.onlineMeetingUrl || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="入会密码">{{ detail.meetingPassword || '—' }}</el-descriptions-item>
            <el-descriptions-item label="参会人数">{{ detail.attendeeCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="实际参会人数">{{ detail.actualAttendeeCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
            <el-descriptions-item label="延期原因" :span="2">{{ detail.postponeReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="取消原因" :span="2">{{ detail.cancelReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
            <el-descriptions-item label="会议议程" :span="2">
              <pre class="meeting-info-page__json">{{ detail.agenda || '—' }}</pre>
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="正式会议不存在" />
      </div>
      <template #footer>
        <div class="meeting-info-page__drawer-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer
      v-model="formVisible"
      :title="formTitle"
      size="760px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div v-loading="formLoading" class="meeting-info-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-info-page__form-alert"
          title="会议编号由系统自动发放不可指定；编辑仅允许 PLANNED/READY/POSTPONED 且必须携带 dataVersion 乐观锁；来源安排非空时必须为已确认（CONFIRMED）的安排，来源申请/预约须与来源安排一致。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="120px">
          <el-form-item label="会议主题" prop="meetingSubject">
            <el-input v-model="form.meetingSubject" maxlength="255" placeholder="请输入会议主题" />
          </el-form-item>
          <el-form-item label="会议类型" prop="meetingType">
            <el-select v-model="form.meetingType" placeholder="请选择" style="width: 200px">
              <el-option
                v-for="item in MEETING_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="会议模式" prop="meetingMode">
            <el-select v-model="form.meetingMode" placeholder="请选择" style="width: 200px">
              <el-option
                v-for="item in MEETING_MODE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="组织人" required>
            <GadRefInput v-model="form.organizerId" kind="user" :company-id="companyKey" clearable placeholder="请选择组织人" />
          </el-form-item>
          <el-form-item label="组织人部门">
            <GadRefInput v-model="form.organizerDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择组织人部门" />
          </el-form-item>
          <el-form-item label="主持人员工">
            <GadRefInput v-model="form.hostEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择主持人员工" />
          </el-form-item>
          <el-form-item label="记录人员工">
            <GadRefInput v-model="form.secretaryEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择记录人员工" />
          </el-form-item>
          <el-form-item label="计划开始" required>
            <el-date-picker
              v-model="form.plannedStartAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="请选择计划开始时间"
              style="width: 230px"
            />
          </el-form-item>
          <el-form-item label="计划结束" required>
            <el-date-picker
              v-model="form.plannedEndAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="请选择计划结束时间"
              style="width: 230px"
            />
          </el-form-item>
          <el-form-item label="参会人数">
            <el-input-number
              v-model="form.attendeeCount"
              :min="1"
              :step="1"
              :precision="0"
              controls-position="right"
              placeholder="选填"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="来源会议申请ID">
            <el-input
              v-model="form.applicationId"
              :disabled="formMode === 'edit'"
              maxlength="19"
              placeholder="选填，数字ID"
            />
          </el-form-item>
          <el-form-item label="来源会议预约ID">
            <el-input
              v-model="form.bookingId"
              :disabled="formMode === 'edit'"
              maxlength="19"
              placeholder="选填，数字ID"
            />
          </el-form-item>
          <el-form-item label="来源会议安排ID">
            <el-input
              v-model="form.arrangementId"
              :disabled="formMode === 'edit'"
              maxlength="19"
              placeholder="选填，数字ID（须为已确认安排）"
            />
          </el-form-item>
          <el-form-item label="线上平台" prop="onlinePlatform">
            <el-input v-model="form.onlinePlatform" maxlength="128" placeholder="选填" />
          </el-form-item>
          <el-form-item label="线上会议链接" prop="onlineMeetingUrl">
            <el-input v-model="form.onlineMeetingUrl" maxlength="1000" placeholder="选填" />
          </el-form-item>
          <el-form-item label="入会密码" prop="meetingPassword">
            <el-input v-model="form.meetingPassword" maxlength="255" placeholder="选填" />
          </el-form-item>
          <el-form-item label="会议议程" prop="agenda">
            <el-input
              v-model="form.agenda"
              type="textarea"
              :rows="4"
              maxlength="20000"
              show-word-limit
              placeholder='选填，合法 JSON 对象或数组文本，例如 [{"item":"开场","minutes":10}]'
            />
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="form.remark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="meeting-info-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增会议' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      :title="actionTitle"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <template v-if="actionTarget">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-info-page__form-alert"
          :title="`会议：${actionTarget.meetingNo || ''} ${actionTarget.meetingSubject || ''}；当前状态：${meetingStatusLabel(actionTarget.status)}；数据版本：${actionTarget.dataVersion ?? '—'}`"
        />
        <el-form label-width="110px">
          <template v-if="actionMode === 'reschedule'">
            <el-form-item label="新计划开始" required>
              <el-date-picker
                v-model="actionForm.plannedStartAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="请选择新的计划开始时间"
                style="width: 240px"
              />
            </el-form-item>
            <el-form-item label="新计划结束" required>
              <el-date-picker
                v-model="actionForm.plannedEndAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="请选择新的计划结束时间"
                style="width: 240px"
              />
            </el-form-item>
          </template>
          <el-form-item :label="actionReasonLabel" :required="actionReasonRequired">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              :placeholder="actionReasonRequired ? '必填' : '选填，不填使用系统默认说明'"
            />
          </el-form-item>
          <el-form-item label="备注">
            <el-input
              v-model="actionForm.remark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </template>
      <template #footer>
        <div class="meeting-info-page__drawer-footer">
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
.meeting-info-page__alert {
  margin-bottom: 12px;
}

.meeting-info-page__filter {
  margin-bottom: 12px;
}

.meeting-info-page__filter :deep(.el-form-item) {
  margin-bottom: 6px;
}

.meeting-info-page__range-sep {
  margin: 0 6px;
  color: var(--el-text-color-secondary);
}

.meeting-info-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-info-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-info-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.meeting-info-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-info-page__detail {
  min-height: 160px;
}

.meeting-info-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.meeting-info-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.meeting-info-page__url {
  word-break: break-all;
}

.meeting-info-page__json {
  margin: 0;
  max-height: 220px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
  line-height: 1.6;
}

.meeting-info-page__form-alert {
  margin-bottom: 12px;
}

.meeting-info-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
