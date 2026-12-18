<script setup name="GadMeetingApplication" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  arrangeMeetingApplication,
  cancelMeetingApplication,
  createMeetingApplication,
  getMeetingApplication,
  listMeetingApplications,
  reviewMeetingApplication,
  submitMeetingApplication,
  updateMeetingApplication
} from '@/api/gad/meeting/application'
import {
  APPLICATION_ARRANGEABLE_STATUSES,
  APPLICATION_CANCELLABLE_STATUSES,
  APPLICATION_EDITABLE_STATUSES,
  APPLICATION_REVIEWABLE_STATUSES,
  APPLICATION_REVIEW_RESULT_OPTIONS,
  APPLICATION_STATUS_OPTIONS,
  APPLICATION_SUBMITTABLE_STATUSES,
  MEETING_MODE_OPTIONS,
  MEETING_TYPE_OPTIONS,
  ROOM_LAYOUT_TYPE_OPTIONS,
  applicationReviewResultLabel,
  applicationReviewResultTagType,
  applicationStatusLabel,
  applicationStatusTagType,
  meetingModeLabel,
  meetingModeTagType,
  meetingTypeLabel,
  meetingTypeTagType,
  roomLayoutTypeLabel,
  type ApplicationReviewResult,
  type MeetingApplicationReviewPayload,
  type MeetingApplicationRoomVO,
  type MeetingApplicationVO,
  type MeetingMode,
  type MeetingType,
  type RoomLayoutType
} from '@/types/gad/meeting/application'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议申请页（菜单组件 gad/meeting/application/index）。
 *
 * - 列表（会议类型/方式/状态/发起人/关键字筛选）、详情（含会议室需求）、新增、编辑（仅 DRAFT/RETURNED，rooms 整单替换）；
 * - 动作：提交（DRAFT/RETURNED）、审核（SUBMITTED，通过/拒绝/退回）、安排（APPROVED）、取消（DRAFT/SUBMITTED/APPROVED）；
 * - 申请单号由后端发号不可指定，发起人取当前登录人。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:application:list',
  query: 'gad:meeting:application:query',
  add: 'gad:meeting:application:add',
  edit: 'gad:meeting:application:edit',
  submit: 'gad:meeting:application:submit',
  review: 'gad:meeting:application:review',
  arrange: 'gad:meeting:application:arrange',
  cancel: 'gad:meeting:application:cancel'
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

function isJsonObjectOrArray(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text)
    return parsed !== null && typeof parsed === 'object'
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<MeetingApplicationVO[]>([])
const total = ref(0)
const actionBusyId = ref('')

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  meetingType: '',
  meetingMode: '',
  status: '',
  organizerId: '',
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
    const result = await listMeetingApplications({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      meetingType: query.meetingType || undefined,
      meetingMode: query.meetingMode || undefined,
      status: query.status || undefined,
      organizerId: query.organizerId.trim() || undefined,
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
  if (query.organizerId.trim() !== '' && !/^\d+$/.test(query.organizerId.trim())) {
    ElMessage.warning('发起人ID必须为数字')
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
const detail = ref<MeetingApplicationVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingApplicationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看会议申请详情的权限')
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
    const result = await getMeetingApplication(row.id, companyId)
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

interface RoomFormRow {
  key: number
  roomId: string
  locationId: string
  requiredCapacity: number | undefined
  requiredLayout: RoomLayoutType | ''
  requiredEquipment: string
  startAt: string
  endAt: string
  remark: string
}

interface ApplicationFormModel {
  meetingSubject: string
  meetingType: MeetingType
  meetingMode: MeetingMode
  organizerDeptId: string
  expectedStartAt: string
  expectedEndAt: string
  expectedAttendeeCount: number | undefined
  meetingPurpose: string
  agenda: string
  onlinePlatform: string
  onlineMeetingUrl: string
  rooms: RoomFormRow[]
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')
let roomRowSeed = 0

const form = reactive<ApplicationFormModel>({
  meetingSubject: '',
  meetingType: 'DAILY',
  meetingMode: 'OFFLINE',
  organizerDeptId: '',
  expectedStartAt: '',
  expectedEndAt: '',
  expectedAttendeeCount: undefined,
  meetingPurpose: '',
  agenda: '',
  onlinePlatform: '',
  onlineMeetingUrl: '',
  rooms: []
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑会议申请' : '新增会议申请'))

const formRules: FormRules = {
  meetingSubject: [
    { required: true, message: '请输入会议主题', trigger: 'blur' },
    { max: 255, message: '会议主题不能超过 255 个字符', trigger: 'blur' }
  ],
  meetingType: [{ required: true, message: '请选择会议类型', trigger: 'change' }],
  meetingMode: [{ required: true, message: '请选择会议方式', trigger: 'change' }],
  meetingPurpose: [{ max: 4000, message: '会议目的不能超过 4000 个字符', trigger: 'blur' }],
  agenda: [{ max: 4000, message: '会议议程不能超过 4000 个字符', trigger: 'blur' }],
  onlinePlatform: [{ max: 128, message: '线上平台不能超过 128 个字符', trigger: 'blur' }],
  onlineMeetingUrl: [{ max: 1000, message: '线上会议链接不能超过 1000 个字符', trigger: 'blur' }]
}

function createRoomRow(source?: MeetingApplicationRoomVO): RoomFormRow {
  roomRowSeed += 1
  return {
    key: roomRowSeed,
    roomId: source?.roomId ?? '',
    locationId: source?.locationId ?? '',
    requiredCapacity: source?.requiredCapacity ?? undefined,
    requiredLayout: (source?.requiredLayout ?? '') as RoomLayoutType | '',
    requiredEquipment: source?.requiredEquipment ?? '',
    startAt: source?.startAt ?? '',
    endAt: source?.endAt ?? '',
    remark: source?.remark ?? ''
  }
}

function addRoomRow(): void {
  form.rooms.push(createRoomRow())
}

function removeRoomRow(index: number): void {
  form.rooms.splice(index, 1)
}

function resetForm(): void {
  Object.assign(form, {
    meetingSubject: '',
    meetingType: 'DAILY' as MeetingType,
    meetingMode: 'OFFLINE' as MeetingMode,
    organizerDeptId: '',
    expectedStartAt: '',
    expectedEndAt: '',
    expectedAttendeeCount: undefined,
    meetingPurpose: '',
    agenda: '',
    onlinePlatform: '',
    onlineMeetingUrl: '',
    rooms: []
  })
}

function fillForm(data: MeetingApplicationVO): void {
  const rooms = Array.isArray(data.rooms) ? data.rooms : []
  Object.assign(form, {
    meetingSubject: data.meetingSubject ?? '',
    meetingType: (data.meetingType ?? 'DAILY') as MeetingType,
    meetingMode: (data.meetingMode ?? 'OFFLINE') as MeetingMode,
    organizerDeptId: data.organizerDeptId ?? '',
    expectedStartAt: data.expectedStartAt ?? '',
    expectedEndAt: data.expectedEndAt ?? '',
    expectedAttendeeCount: data.expectedAttendeeCount ?? undefined,
    meetingPurpose: data.meetingPurpose ?? '',
    agenda: data.agenda ?? '',
    onlinePlatform: data.onlinePlatform ?? '',
    onlineMeetingUrl: data.onlineMeetingUrl ?? '',
    rooms: rooms.map((item: MeetingApplicationRoomVO) => createRoomRow(item))
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议申请权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增会议申请')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function openEdit(row: MeetingApplicationVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议申请权限')
    return
  }
  if (!inStatusList(row.status, APPLICATION_EDITABLE_STATUSES)) {
    ElMessage.warning('仅草稿或已退回的会议申请允许编辑')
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
    const data = await getMeetingApplication(row.id, companyId)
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

function isRoomRowEmpty(row: RoomFormRow): boolean {
  return (
    row.roomId.trim() === ''
    && row.locationId.trim() === ''
    && (row.requiredCapacity === undefined || row.requiredCapacity === null)
    && row.requiredLayout === ''
    && row.requiredEquipment.trim() === ''
    && row.startAt.trim() === ''
    && row.endAt.trim() === ''
    && row.remark.trim() === ''
  )
}

function validateRoomRows(expectedStartAt: string, expectedEndAt: string): string {
  for (let index = 0; index < form.rooms.length; index += 1) {
    const row = form.rooms[index]
    if (!row || isRoomRowEmpty(row)) continue
    const prefix = `第 ${index + 1} 条会议室需求`
    const roomId = row.roomId.trim()
    if (roomId !== '' && !/^\d+$/.test(roomId)) {
      return `${prefix}：会议室ID必须为数字`
    }
    const locationId = row.locationId.trim()
    if (locationId !== '' && !/^\d+$/.test(locationId)) {
      return `${prefix}：地点ID必须为数字`
    }
    if (row.requiredCapacity !== undefined && row.requiredCapacity !== null) {
      if (!Number.isInteger(row.requiredCapacity) || row.requiredCapacity <= 0) {
        return `${prefix}：所需容量必须为正整数`
      }
    }
    const requiredEquipment = row.requiredEquipment.trim()
    if (requiredEquipment !== '') {
      if (requiredEquipment.length > 4000) {
        return `${prefix}：所需设备不能超过 4000 个字符`
      }
      if (!isJsonObjectOrArray(requiredEquipment)) {
        return `${prefix}：所需设备必须为合法的 JSON 对象或数组文本`
      }
    }
    const startAt = row.startAt.trim()
    const endAt = row.endAt.trim()
    const effectiveStart = startAt === '' ? expectedStartAt : startAt
    const effectiveEnd = endAt === '' ? expectedEndAt : endAt
    if (effectiveStart >= effectiveEnd) {
      return `${prefix}：开始时间必须早于结束时间`
    }
    if (effectiveStart < expectedStartAt || effectiveEnd > expectedEndAt) {
      return `${prefix}：时间必须在会议预计时间范围内`
    }
    if (row.remark.trim().length > 500) {
      return `${prefix}：备注不能超过 500 个字符`
    }
  }
  return ''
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
  const organizerDeptId = form.organizerDeptId.trim()
  if (organizerDeptId !== '' && !/^\d+$/.test(organizerDeptId)) {
    ElMessage.warning('发起部门ID必须为数字')
    return
  }
  const expectedStartAt = form.expectedStartAt.trim()
  const expectedEndAt = form.expectedEndAt.trim()
  if (expectedStartAt === '' || expectedEndAt === '') {
    ElMessage.warning('请填写预计开始时间与预计结束时间')
    return
  }
  if (expectedStartAt >= expectedEndAt) {
    ElMessage.warning('预计开始时间必须早于预计结束时间')
    return
  }
  if (form.expectedAttendeeCount !== undefined && form.expectedAttendeeCount !== null) {
    if (!Number.isInteger(form.expectedAttendeeCount) || form.expectedAttendeeCount <= 0) {
      ElMessage.warning('预计参会人数必须为正整数')
      return
    }
  }
  const agenda = form.agenda.trim()
  if (agenda !== '') {
    if (agenda.length > 4000) {
      ElMessage.warning('会议议程不能超过 4000 个字符')
      return
    }
    if (!isJsonObjectOrArray(agenda)) {
      ElMessage.warning('会议议程必须为合法的 JSON 对象或数组文本')
      return
    }
  }
  const roomError = validateRoomRows(expectedStartAt, expectedEndAt)
  if (roomError !== '') {
    ElMessage.warning(roomError)
    return
  }
  const companyId = companyKey.value
  if (companyId === '') {
    ElMessage.warning('缺少公司信息')
    return
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId,
      meetingSubject: form.meetingSubject.trim(),
      meetingType: form.meetingType,
      meetingMode: form.meetingMode,
      organizerDeptId: organizerDeptId || null,
      expectedStartAt,
      expectedEndAt,
      expectedAttendeeCount: form.expectedAttendeeCount ?? null,
      meetingPurpose: form.meetingPurpose.trim() || null,
      agenda: agenda === '' ? null : agenda,
      onlinePlatform: form.onlinePlatform.trim() || null,
      onlineMeetingUrl: form.onlineMeetingUrl.trim() || null,
      rooms: form.rooms
        .filter((row: RoomFormRow) => !isRoomRowEmpty(row))
        .map((row: RoomFormRow) => ({
          roomId: row.roomId.trim() || null,
          locationId: row.locationId.trim() || null,
          requiredCapacity: row.requiredCapacity ?? null,
          requiredLayout: row.requiredLayout || null,
          requiredEquipment: row.requiredEquipment.trim() || null,
          startAt: row.startAt.trim() || null,
          endAt: row.endAt.trim() || null,
          remark: row.remark.trim() || null
        }))
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少会议申请ID')
      await updateMeetingApplication(currentId.value, payload)
      ElMessage.success('会议申请已更新')
    } else {
      await createMeetingApplication(payload)
      ElMessage.success('会议申请已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 动作

async function handleSubmit(row: MeetingApplicationVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交会议申请权限')
    return
  }
  if (!inStatusList(row.status, APPLICATION_SUBMITTABLE_STATUSES)) {
    ElMessage.warning('仅草稿或已退回的会议申请允许提交')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  try {
    await ElMessageBox.confirm(
      `确认提交会议申请「${row.applicationNo || ''} ${row.meetingSubject || ''}」？提交后进入审核流程。`,
      '提交会议申请',
      { type: 'warning', confirmButtonText: '确认提交', cancelButtonText: '取 消' }
    )
  } catch {
    return
  }
  actionBusyId.value = row.id
  try {
    await submitMeetingApplication(row.id, companyId)
    ElMessage.success('会议申请已提交')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusyId.value = ''
  }
}

type ActionMode = 'review' | 'arrange' | 'cancel'

const actionVisible = ref(false)
const actionMode = ref<ActionMode>('review')
const actionSubmitting = ref(false)
const actionTarget = ref<MeetingApplicationVO | null>(null)

const actionForm = reactive({
  reviewResult: 'APPROVED' as ApplicationReviewResult,
  reviewComment: '',
  attachmentRelationId: '',
  reason: '',
  remark: ''
})

const actionTitle = computed(() => {
  if (actionMode.value === 'review') return '审核会议申请'
  if (actionMode.value === 'arrange') return '安排会议申请'
  return '取消会议申请'
})

const actionReasonLabel = computed(() => {
  if (actionMode.value === 'arrange') return '安排说明'
  return '取消原因'
})

function openAction(row: MeetingApplicationVO, mode: ActionMode): void {
  if (mode === 'review') {
    if (!hasPermission(PERM.review)) {
      ElMessage.warning('当前用户没有审核会议申请权限')
      return
    }
    if (!inStatusList(row.status, APPLICATION_REVIEWABLE_STATUSES)) {
      ElMessage.warning('仅已提交的会议申请允许审核')
      return
    }
  } else if (mode === 'arrange') {
    if (!hasPermission(PERM.arrange)) {
      ElMessage.warning('当前用户没有安排会议申请权限')
      return
    }
    if (!inStatusList(row.status, APPLICATION_ARRANGEABLE_STATUSES)) {
      ElMessage.warning('仅已通过的会议申请允许安排')
      return
    }
  } else {
    if (!hasPermission(PERM.cancel)) {
      ElMessage.warning('当前用户没有取消会议申请权限')
      return
    }
    if (!inStatusList(row.status, APPLICATION_CANCELLABLE_STATUSES)) {
      ElMessage.warning('仅草稿、已提交或已通过的会议申请允许取消')
      return
    }
  }
  actionMode.value = mode
  actionTarget.value = row
  Object.assign(actionForm, {
    reviewResult: 'APPROVED' as ApplicationReviewResult,
    reviewComment: '',
    attachmentRelationId: '',
    reason: '',
    remark: ''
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
  const reviewComment = actionForm.reviewComment.trim()
  if (actionMode.value === 'review') {
    if (reviewComment.length > 1000) {
      ElMessage.warning('审核意见不能超过 1000 个字符')
      return
    }
    const attachmentRelationId = actionForm.attachmentRelationId.trim()
    if (attachmentRelationId !== '' && !/^\d+$/.test(attachmentRelationId)) {
      ElMessage.warning('审核附件关系ID必须为数字')
      return
    }
  }
  actionSubmitting.value = true
  try {
    if (actionMode.value === 'review') {
      const payload: MeetingApplicationReviewPayload = {
        companyId,
        reviewResult: actionForm.reviewResult,
        reviewComment: reviewComment || null,
        attachmentRelationId: actionForm.attachmentRelationId.trim() || null
      }
      await reviewMeetingApplication(target.id, payload)
      ElMessage.success(`会议申请已${applicationReviewResultLabel(actionForm.reviewResult)}`)
    } else if (actionMode.value === 'arrange') {
      await arrangeMeetingApplication(target.id, {
        companyId,
        reason: reason || null,
        changeReason: reason || null,
        remark: remark || null
      })
      ElMessage.success('会议申请已安排')
    } else {
      await cancelMeetingApplication(target.id, {
        companyId,
        reason: reason || null,
        changeReason: reason || null,
        remark: remark || null
      })
      ElMessage.success('会议申请已取消')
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
  actionBusyId.value = ''
  query.pageNum = 1
  query.meetingType = ''
  query.meetingMode = ''
  query.status = ''
  query.organizerId = ''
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
  <div class="application-page app-container">

    <el-card shadow="never" class="application-page__filter">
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
        <el-form-item label="会议方式">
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
              v-for="item in APPLICATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="发起人">
          <GadRefInput v-model="query.organizerId" kind="user" :company-id="companyKey" clearable placeholder="请选择发起人" style="width: 110px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="255"
            placeholder="申请单号/会议主题"
            style="width: 180px"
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
        <div class="application-page__toolbar">
          <span class="application-page__title">会议申请</span>
          <div class="application-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增申请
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
        empty-text="暂无会议申请"
      >
        <el-table-column label="申请单号" prop="applicationNo" width="150" show-overflow-tooltip />
        <el-table-column label="会议主题" prop="meetingSubject" min-width="180" show-overflow-tooltip />
        <el-table-column label="类型" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="meetingTypeTagType(row.meetingType)" size="small">
              {{ meetingTypeLabel(row.meetingType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="方式" width="75" align="center">
          <template #default="{ row }">
            <el-tag :type="meetingModeTagType(row.meetingMode)" size="small">
              {{ meetingModeLabel(row.meetingMode) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="applicationStatusTagType(row.status)" size="small">
              {{ applicationStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="预计开始" width="160">
          <template #default="{ row }">{{ formatDateTime(row.expectedStartAt) }}</template>
        </el-table-column>
        <el-table-column label="预计结束" width="160">
          <template #default="{ row }">{{ formatDateTime(row.expectedEndAt) }}</template>
        </el-table-column>
        <el-table-column label="发起人" prop="organizerId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.organizerId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="预计人数" width="85" align="center">
          <template #default="{ row }">{{ row.expectedAttendeeCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="提交时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.submittedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="300" fixed="right">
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
              v-if="hasPermission(PERM.edit) && inStatusList(row.status, APPLICATION_EDITABLE_STATUSES)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.submit) && inStatusList(row.status, APPLICATION_SUBMITTABLE_STATUSES)"
              link
              type="success"
              size="small"
              :loading="actionBusyId === row.id"
              @click="handleSubmit(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.review) && inStatusList(row.status, APPLICATION_REVIEWABLE_STATUSES)"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'review')"
            >
              审核
            </el-button>
            <el-button
              v-if="hasPermission(PERM.arrange) && inStatusList(row.status, APPLICATION_ARRANGEABLE_STATUSES)"
              link
              type="success"
              size="small"
              @click="openAction(row, 'arrange')"
            >
              安排
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && inStatusList(row.status, APPLICATION_CANCELLABLE_STATUSES)"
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

      <div class="application-page__pagination">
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
      title="会议申请详情"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="application-page__detail">
        <template v-if="detail">
          <div class="application-page__detail-head">
            <h3 class="application-page__detail-name">{{ detail.meetingSubject || '—' }}</h3>
            <el-tag :type="applicationStatusTagType(detail.status)" size="small">
              {{ applicationStatusLabel(detail.status) }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="申请ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="申请单号">{{ detail.applicationNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="会议类型">{{ meetingTypeLabel(detail.meetingType) }}</el-descriptions-item>
            <el-descriptions-item label="会议方式">{{ meetingModeLabel(detail.meetingMode) }}</el-descriptions-item>
            <el-descriptions-item label="发起人"><GadRefLabel kind="person" :value="detail.organizerId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="发起部门"><GadRefLabel kind="department" :value="detail.organizerDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="预计开始">{{ formatDateTime(detail.expectedStartAt) }}</el-descriptions-item>
            <el-descriptions-item label="预计结束">{{ formatDateTime(detail.expectedEndAt) }}</el-descriptions-item>
            <el-descriptions-item label="预计参会人数">{{ detail.expectedAttendeeCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="提交时间">{{ formatDateTime(detail.submittedAt) }}</el-descriptions-item>
            <el-descriptions-item label="审核人"><GadRefLabel kind="person" :value="detail.reviewerId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="审核时间">{{ formatDateTime(detail.reviewedAt) }}</el-descriptions-item>
            <el-descriptions-item label="审核结果">
              <el-tag
                v-if="detail.reviewResult"
                :type="applicationReviewResultTagType(detail.reviewResult)"
                size="small"
              >
                {{ applicationReviewResultLabel(detail.reviewResult) }}
              </el-tag>
              <span v-else>—</span>
            </el-descriptions-item>
            <el-descriptions-item label="线上平台">{{ detail.onlinePlatform || '—' }}</el-descriptions-item>
            <el-descriptions-item label="线上链接" :span="2">
              <span class="application-page__url">{{ detail.onlineMeetingUrl || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
            <el-descriptions-item label="审核意见" :span="2">{{ detail.reviewComment || '—' }}</el-descriptions-item>
            <el-descriptions-item label="会议目的" :span="2">{{ detail.meetingPurpose || '—' }}</el-descriptions-item>
            <el-descriptions-item label="会议议程" :span="2">
              <pre class="application-page__json">{{ detail.agenda || '—' }}</pre>
            </el-descriptions-item>
          </el-descriptions>

          <h4 class="application-page__section-title">会议室需求</h4>
          <el-table
            :data="detail.rooms ?? []"
            border
            size="small"
            empty-text="暂无会议室需求"
          >
            <el-table-column label="会议室ID" prop="roomId" width="100" show-overflow-tooltip>
              <template #default="{ row }">{{ row.roomId || '待安排' }}</template>
            </el-table-column>
            <el-table-column label="地点" prop="locationId" width="95" show-overflow-tooltip>
              <template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="所需容量" width="85" align="center">
              <template #default="{ row }">{{ row.requiredCapacity ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="期望布局" width="90" align="center">
              <template #default="{ row }">{{ roomLayoutTypeLabel(row.requiredLayout) }}</template>
            </el-table-column>
            <el-table-column label="开始时间" width="155">
              <template #default="{ row }">{{ formatDateTime(row.startAt) }}</template>
            </el-table-column>
            <el-table-column label="结束时间" width="155">
              <template #default="{ row }">{{ formatDateTime(row.endAt) }}</template>
            </el-table-column>
            <el-table-column label="所需设备" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">{{ row.requiredEquipment || '—' }}</template>
            </el-table-column>
            <el-table-column label="备注" min-width="120" show-overflow-tooltip>
              <template #default="{ row }">{{ row.remark || '—' }}</template>
            </el-table-column>
          </el-table>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="会议申请不存在" />
      </div>
      <template #footer>
        <div class="application-page__drawer-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer
      v-model="formVisible"
      :title="formTitle"
      size="820px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div v-loading="formLoading" class="application-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="application-page__form-alert"
          title="申请单号由系统自动发放不可指定，发起人取当前登录人；仅草稿或已退回可编辑；保存时会议室需求按当前列表整单替换（为空表示清空）。"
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
          <el-form-item label="会议方式" prop="meetingMode">
            <el-select v-model="form.meetingMode" placeholder="请选择" style="width: 200px">
              <el-option
                v-for="item in MEETING_MODE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="发起部门">
            <GadRefInput v-model="form.organizerDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择发起部门" />
          </el-form-item>
          <el-form-item label="预计开始" required>
            <el-date-picker
              v-model="form.expectedStartAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="请选择预计开始时间"
              style="width: 230px"
            />
          </el-form-item>
          <el-form-item label="预计结束" required>
            <el-date-picker
              v-model="form.expectedEndAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="请选择预计结束时间"
              style="width: 230px"
            />
          </el-form-item>
          <el-form-item label="预计参会人数">
            <el-input-number
              v-model="form.expectedAttendeeCount"
              :min="1"
              :step="1"
              :precision="0"
              controls-position="right"
              placeholder="选填"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="会议目的" prop="meetingPurpose">
            <el-input
              v-model="form.meetingPurpose"
              type="textarea"
              :rows="3"
              maxlength="4000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
          <el-form-item label="会议议程" prop="agenda">
            <el-input
              v-model="form.agenda"
              type="textarea"
              :rows="3"
              maxlength="4000"
              show-word-limit
              placeholder='选填，合法 JSON 对象或数组文本，例如 [{"item":"开场","minutes":10}]'
            />
          </el-form-item>
          <el-form-item label="线上平台" prop="onlinePlatform">
            <el-input v-model="form.onlinePlatform" maxlength="128" placeholder="选填" />
          </el-form-item>
          <el-form-item label="线上会议链接" prop="onlineMeetingUrl">
            <el-input v-model="form.onlineMeetingUrl" maxlength="1000" placeholder="选填" />
          </el-form-item>
        </el-form>

        <div class="application-page__rooms">
          <div class="application-page__rooms-head">
            <span class="application-page__section-title">会议室需求</span>
            <el-button type="primary" plain size="small" @click="addRoomRow">添加需求</el-button>
          </div>
          <el-empty
            v-if="form.rooms.length === 0"
            :image-size="56"
            description="未填写会议室需求，保存后申请不含会议室需求"
          />
          <div
            v-for="(room, index) in form.rooms"
            :key="room.key"
            class="application-page__room-row"
          >
            <div class="application-page__room-row-head">
              <span>需求 {{ Number(index) + 1 }}</span>
              <el-button link type="danger" size="small" @click="removeRoomRow(index)">
                移除
              </el-button>
            </div>
            <el-form :model="room" label-width="100px" size="small">
              <el-row :gutter="12">
                <el-col :span="12">
                  <el-form-item label="会议室ID">
                    <el-input v-model="room.roomId" maxlength="19" placeholder="选填，留空表示待安排" />
                  </el-form-item>
                </el-col>
                <el-col :span="12">
                  <el-form-item label="地点">
                    <GadRefInput v-model="room.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点" />
                  </el-form-item>
                </el-col>
              </el-row>
              <el-row :gutter="12">
                <el-col :span="12">
                  <el-form-item label="所需容量">
                    <el-input-number
                      v-model="room.requiredCapacity"
                      :min="1"
                      :step="1"
                      :precision="0"
                      controls-position="right"
                      placeholder="选填"
                      style="width: 100%"
                    />
                  </el-form-item>
                </el-col>
                <el-col :span="12">
                  <el-form-item label="期望布局">
                    <el-select
                      v-model="room.requiredLayout"
                      clearable
                      placeholder="选填"
                      style="width: 100%"
                    >
                      <el-option
                        v-for="item in ROOM_LAYOUT_TYPE_OPTIONS"
                        :key="item.value"
                        :label="item.label"
                        :value="item.value"
                      />
                    </el-select>
                  </el-form-item>
                </el-col>
              </el-row>
              <el-row :gutter="12">
                <el-col :span="12">
                  <el-form-item label="开始时间">
                    <el-date-picker
                      v-model="room.startAt"
                      type="datetime"
                      value-format="YYYY-MM-DD HH:mm:ss"
                      placeholder="留空继承预计开始"
                      style="width: 100%"
                    />
                  </el-form-item>
                </el-col>
                <el-col :span="12">
                  <el-form-item label="结束时间">
                    <el-date-picker
                      v-model="room.endAt"
                      type="datetime"
                      value-format="YYYY-MM-DD HH:mm:ss"
                      placeholder="留空继承预计结束"
                      style="width: 100%"
                    />
                  </el-form-item>
                </el-col>
              </el-row>
              <el-form-item label="所需设备">
                <el-input
                  v-model="room.requiredEquipment"
                  type="textarea"
                  :rows="2"
                  maxlength="4000"
                  placeholder='选填，合法 JSON 对象或数组文本，例如 [{"equipment":"投影仪","quantity":1}]'
                />
              </el-form-item>
              <el-form-item label="备注">
                <el-input
                  v-model="room.remark"
                  type="textarea"
                  :rows="2"
                  maxlength="500"
                  show-word-limit
                  placeholder="选填"
                />
              </el-form-item>
            </el-form>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="application-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增申请' }}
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
          class="application-page__form-alert"
          :title="`申请：${actionTarget.applicationNo || ''} ${actionTarget.meetingSubject || ''}；当前状态：${applicationStatusLabel(actionTarget.status)}`"
        />
        <el-form label-width="110px">
          <template v-if="actionMode === 'review'">
            <el-form-item label="审核结果" required>
              <el-select v-model="actionForm.reviewResult" style="width: 180px">
                <el-option
                  v-for="item in APPLICATION_REVIEW_RESULT_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="审核意见">
              <el-input
                v-model="actionForm.reviewComment"
                type="textarea"
                :rows="3"
                maxlength="1000"
                show-word-limit
                placeholder="选填"
              />
            </el-form-item>
            <el-form-item label="附件关系ID">
              <el-input v-model="actionForm.attachmentRelationId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </template>
          <template v-else>
            <el-form-item :label="actionReasonLabel">
              <el-input
                v-model="actionForm.reason"
                type="textarea"
                :rows="3"
                maxlength="1000"
                show-word-limit
                :placeholder="actionMode === 'arrange' ? '选填，不填使用默认说明“会议申请已安排”' : '选填，不填使用默认说明“取消会议申请”'"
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
          </template>
        </el-form>
      </template>
      <template #footer>
        <div class="application-page__drawer-footer">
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
.application-page {
  padding: 12px;
}

.application-page__alert {
  margin-bottom: 12px;
}

.application-page__filter {
  margin-bottom: 12px;
}

.application-page__filter :deep(.el-form-item) {
  margin-bottom: 6px;
}

.application-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.application-page__title {
  font-size: 15px;
  font-weight: 600;
}

.application-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.application-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.application-page__detail {
  min-height: 160px;
}

.application-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.application-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.application-page__section-title {
  margin: 14px 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.application-page__url {
  word-break: break-all;
}

.application-page__json {
  margin: 0;
  max-height: 180px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
  line-height: 1.6;
}

.application-page__form-alert {
  margin-bottom: 12px;
}

.application-page__rooms {
  margin-top: 6px;
}

.application-page__rooms-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 0 8px;
}

.application-page__room-row {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  padding: 8px 12px 2px;
  margin-bottom: 10px;
}

.application-page__room-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
}

.application-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
