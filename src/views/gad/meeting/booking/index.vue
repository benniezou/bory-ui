<script setup name="GadMeetingBooking" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelMeetingBooking,
  completeMeetingBooking,
  createMeetingBooking,
  getMeetingBooking,
  listMeetingBookings,
  reviewMeetingBooking,
  submitMeetingBooking,
  updateMeetingBooking
} from '@/api/gad/meeting/booking'
import {
  BOOKING_CANCELLABLE_STATUSES,
  BOOKING_COMPLETABLE_STATUSES,
  BOOKING_EDITABLE_STATUSES,
  BOOKING_REVIEWABLE_STATUSES,
  BOOKING_REVIEW_RESULT_OPTIONS,
  BOOKING_STATUS_OPTIONS,
  BOOKING_SUBMITTABLE_STATUSES,
  BOOKING_TYPE_OPTIONS,
  MEETING_MODE_OPTIONS,
  MEETING_TYPE_OPTIONS,
  RECURRENCE_TYPE_OPTIONS,
  bookingReviewResultLabel,
  bookingReviewResultTagType,
  bookingRoomStatusLabel,
  bookingRoomStatusTagType,
  bookingStatusLabel,
  bookingStatusTagType,
  bookingTypeLabel,
  bookingTypeTagType,
  meetingModeLabel,
  meetingModeTagType,
  meetingTypeLabel,
  meetingTypeTagType,
  recurrenceTypeLabel,
  type BookingReviewResult,
  type BookingType,
  type MeetingBookingReviewPayload,
  type MeetingBookingRoomVO,
  type MeetingBookingVO,
  type MeetingMode,
  type MeetingType,
  type RecurrenceType
} from '@/types/gad/meeting/booking'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议预约页（菜单组件 gad/meeting/booking/index）。
 *
 * - 列表（预约类型/状态/会议方式/申请人/关键字筛选）、详情（含预约会议室明细）、新增、编辑（仅 DRAFT，rooms 非空整单替换）；
 * - 动作：提交（DRAFT/REJECTED）、审核（SUBMITTED，通过/拒绝/退回）、取消（DRAFT/SUBMITTED/CONFIRMED，原因必填）、
 *   完成（CONFIRMED）；预约单号由后端发号不可指定，申请人取当前登录人。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:booking:list',
  query: 'gad:meeting:booking:query',
  add: 'gad:meeting:booking:add',
  edit: 'gad:meeting:booking:edit',
  submit: 'gad:meeting:booking:submit',
  review: 'gad:meeting:booking:review',
  cancel: 'gad:meeting:booking:cancel',
  complete: 'gad:meeting:booking:complete'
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
const rows = ref<MeetingBookingVO[]>([])
const total = ref(0)
const actionBusyId = ref('')

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  bookingType: '',
  status: '',
  meetingMode: '',
  applicantId: '',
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
    const result = await listMeetingBookings({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      bookingType: query.bookingType || undefined,
      status: query.status || undefined,
      meetingMode: query.meetingMode || undefined,
      applicantId: query.applicantId.trim() || undefined,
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
  if (query.applicantId.trim() !== '' && !/^\d+$/.test(query.applicantId.trim())) {
    ElMessage.warning('申请人ID必须为数字')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.bookingType = ''
  query.status = ''
  query.meetingMode = ''
  query.applicantId = ''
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
const detail = ref<MeetingBookingVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingBookingVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看会议预约详情的权限')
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
    const result = await getMeetingBooking(row.id, companyId)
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

interface BookingRoomFormRow {
  key: number
  roomId: string
  layoutId: string
  expectedCapacity: number | undefined
  startAt: string
  endAt: string
}

interface BookingFormModel {
  bookingType: BookingType
  applicantDeptId: string
  meetingSubject: string
  meetingType: MeetingType | ''
  meetingMode: MeetingMode
  expectedAttendeeCount: number | undefined
  startAt: string
  endAt: string
  recurrenceType: RecurrenceType
  recurrenceConfig: string
  rooms: BookingRoomFormRow[]
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')
let roomRowSeed = 0

const form = reactive<BookingFormModel>({
  bookingType: 'FIXED',
  applicantDeptId: '',
  meetingSubject: '',
  meetingType: '',
  meetingMode: 'OFFLINE',
  expectedAttendeeCount: undefined,
  startAt: '',
  endAt: '',
  recurrenceType: 'NONE',
  recurrenceConfig: '',
  rooms: []
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑会议预约' : '新增会议预约'))

const formRules: FormRules = {
  bookingType: [{ required: true, message: '请选择预约类型', trigger: 'change' }],
  meetingSubject: [
    { required: true, message: '请输入会议主题', trigger: 'blur' },
    { max: 255, message: '会议主题不能超过 255 个字符', trigger: 'blur' }
  ],
  meetingMode: [{ required: true, message: '请选择会议方式', trigger: 'change' }],
  recurrenceType: [{ required: true, message: '请选择重复类型', trigger: 'change' }]
}

function createRoomRow(source?: MeetingBookingRoomVO): BookingRoomFormRow {
  roomRowSeed += 1
  return {
    key: roomRowSeed,
    roomId: source?.roomId ?? '',
    layoutId: source?.layoutId ?? '',
    expectedCapacity: source?.expectedCapacity ?? undefined,
    startAt: source?.startAt ?? '',
    endAt: source?.endAt ?? ''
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
    bookingType: 'FIXED' as BookingType,
    applicantDeptId: '',
    meetingSubject: '',
    meetingType: '' as MeetingType | '',
    meetingMode: 'OFFLINE' as MeetingMode,
    expectedAttendeeCount: undefined,
    startAt: '',
    endAt: '',
    recurrenceType: 'NONE' as RecurrenceType,
    recurrenceConfig: '',
    rooms: []
  })
}

function fillForm(data: MeetingBookingVO): void {
  const rooms = Array.isArray(data.rooms) ? data.rooms : []
  Object.assign(form, {
    bookingType: (data.bookingType ?? 'FIXED') as BookingType,
    applicantDeptId: data.applicantDeptId ?? '',
    meetingSubject: data.meetingSubject ?? '',
    meetingType: (data.meetingType ?? '') as MeetingType | '',
    meetingMode: (data.meetingMode ?? 'OFFLINE') as MeetingMode,
    expectedAttendeeCount: data.expectedAttendeeCount ?? undefined,
    startAt: data.startAt ?? '',
    endAt: data.endAt ?? '',
    recurrenceType: (data.recurrenceType ?? 'NONE') as RecurrenceType,
    recurrenceConfig: data.recurrenceConfig ?? '',
    rooms: rooms.map((item: MeetingBookingRoomVO) => createRoomRow(item))
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议预约权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增会议预约')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.rooms.push(createRoomRow())
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function openEdit(row: MeetingBookingVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议预约权限')
    return
  }
  if (!inStatusList(row.status, BOOKING_EDITABLE_STATUSES)) {
    ElMessage.warning('仅草稿状态的会议预约允许编辑')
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
    const data = await getMeetingBooking(row.id, companyId)
    fillForm(data)
    if (form.rooms.length === 0) {
      form.rooms.push(createRoomRow())
    }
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

function validateRoomRows(startAt: string, endAt: string): string {
  if (form.rooms.length === 0) {
    return '预约会议室明细不能为空，请至少添加一条会议室明细'
  }
  const seen = new Set<string>()
  for (let index = 0; index < form.rooms.length; index += 1) {
    const row = form.rooms[index]
    if (!row) continue
    const prefix = `第 ${index + 1} 条预约会议室明细`
    const roomId = row.roomId.trim()
    if (roomId === '') {
      return `${prefix}：会议室ID必填`
    }
    if (!/^\d+$/.test(roomId)) {
      return `${prefix}：会议室ID必须为数字`
    }
    const layoutId = row.layoutId.trim()
    if (layoutId !== '' && !/^\d+$/.test(layoutId)) {
      return `${prefix}：布局ID必须为数字`
    }
    if (row.expectedCapacity !== undefined && row.expectedCapacity !== null) {
      if (!Number.isInteger(row.expectedCapacity) || row.expectedCapacity <= 0) {
        return `${prefix}：会议室预计容量必须为正整数`
      }
    }
    const rowStart = row.startAt.trim()
    const rowEnd = row.endAt.trim()
    const effectiveStart = rowStart === '' ? startAt : rowStart
    const effectiveEnd = rowEnd === '' ? endAt : rowEnd
    if (effectiveStart >= effectiveEnd) {
      return `${prefix}：使用开始时间必须早于使用结束时间`
    }
    if (effectiveStart < startAt || effectiveEnd > endAt) {
      return `${prefix}：使用时间必须在会议预约时间范围内`
    }
    const duplicateKey = `${roomId}|${effectiveStart}`
    if (seen.has(duplicateKey)) {
      return `${prefix}：同一会议室内存在重复时段的预约明细`
    }
    seen.add(duplicateKey)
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
  const applicantDeptId = form.applicantDeptId.trim()
  if (applicantDeptId !== '' && !/^\d+$/.test(applicantDeptId)) {
    ElMessage.warning('申请部门ID必须为数字')
    return
  }
  const startAt = form.startAt.trim()
  const endAt = form.endAt.trim()
  if (startAt === '' || endAt === '') {
    ElMessage.warning('请填写预约开始时间与预约结束时间')
    return
  }
  if (startAt >= endAt) {
    ElMessage.warning('预约开始时间必须早于预约结束时间')
    return
  }
  if (form.expectedAttendeeCount !== undefined && form.expectedAttendeeCount !== null) {
    if (!Number.isInteger(form.expectedAttendeeCount) || form.expectedAttendeeCount <= 0) {
      ElMessage.warning('预计参会人数必须为正整数')
      return
    }
  }
  const recurrenceConfig = form.recurrenceConfig.trim()
  if (form.recurrenceType !== 'NONE' && recurrenceConfig === '') {
    ElMessage.warning('周期预约时重复规则配置必填')
    return
  }
  if (recurrenceConfig !== '') {
    if (recurrenceConfig.length > 4000) {
      ElMessage.warning('重复规则配置不能超过 4000 个字符')
      return
    }
    if (!isJsonObjectOrArray(recurrenceConfig)) {
      ElMessage.warning('重复规则配置必须为合法的 JSON 对象或数组文本')
      return
    }
  }
  const roomError = validateRoomRows(startAt, endAt)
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
      bookingType: form.bookingType,
      applicantDeptId: applicantDeptId || null,
      meetingSubject: form.meetingSubject.trim(),
      meetingType: form.meetingType || null,
      meetingMode: form.meetingMode,
      expectedAttendeeCount: form.expectedAttendeeCount ?? null,
      startAt,
      endAt,
      recurrenceType: form.recurrenceType,
      recurrenceConfig: recurrenceConfig === '' ? null : recurrenceConfig,
      rooms: form.rooms.map((row: BookingRoomFormRow) => ({
        roomId: row.roomId.trim(),
        layoutId: row.layoutId.trim() || null,
        expectedCapacity: row.expectedCapacity ?? null,
        startAt: row.startAt.trim() || null,
        endAt: row.endAt.trim() || null
      }))
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少会议预约ID')
      await updateMeetingBooking(currentId.value, payload)
      ElMessage.success('会议预约已更新')
    } else {
      await createMeetingBooking(payload)
      ElMessage.success('会议预约已创建')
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

async function handleSubmit(row: MeetingBookingVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交会议预约权限')
    return
  }
  if (!inStatusList(row.status, BOOKING_SUBMITTABLE_STATUSES)) {
    ElMessage.warning('仅草稿或已拒绝的会议预约允许提交')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  try {
    await ElMessageBox.confirm(
      `确认提交会议预约「${row.bookingNo || ''} ${row.meetingSubject || ''}」？提交后将重新校验会议室时间冲突。`,
      '提交会议预约',
      { type: 'warning', confirmButtonText: '确认提交', cancelButtonText: '取 消' }
    )
  } catch {
    return
  }
  actionBusyId.value = row.id
  try {
    await submitMeetingBooking(row.id, companyId)
    ElMessage.success('会议预约已提交')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusyId.value = ''
  }
}

type ActionMode = 'review' | 'cancel' | 'complete'

const actionVisible = ref(false)
const actionMode = ref<ActionMode>('review')
const actionSubmitting = ref(false)
const actionTarget = ref<MeetingBookingVO | null>(null)

const actionForm = reactive({
  reviewResult: 'APPROVED' as BookingReviewResult,
  reviewComment: '',
  attachmentRelationId: '',
  reason: ''
})

const actionTitle = computed(() => {
  if (actionMode.value === 'review') return '审核会议预约'
  if (actionMode.value === 'cancel') return '取消会议预约'
  return '完成会议预约'
})

const actionReasonLabel = computed(() => {
  if (actionMode.value === 'cancel') return '取消原因'
  return '完成说明'
})

const actionReasonRequired = computed(() => actionMode.value === 'cancel')

function openAction(row: MeetingBookingVO, mode: ActionMode): void {
  if (mode === 'review') {
    if (!hasPermission(PERM.review)) {
      ElMessage.warning('当前用户没有审核会议预约权限')
      return
    }
    if (!inStatusList(row.status, BOOKING_REVIEWABLE_STATUSES)) {
      ElMessage.warning('仅已提交的会议预约允许审核')
      return
    }
  } else if (mode === 'cancel') {
    if (!hasPermission(PERM.cancel)) {
      ElMessage.warning('当前用户没有取消会议预约权限')
      return
    }
    if (!inStatusList(row.status, BOOKING_CANCELLABLE_STATUSES)) {
      ElMessage.warning('仅草稿、已提交或已确认的会议预约允许取消')
      return
    }
  } else {
    if (!hasPermission(PERM.complete)) {
      ElMessage.warning('当前用户没有完成会议预约权限')
      return
    }
    if (!inStatusList(row.status, BOOKING_COMPLETABLE_STATUSES)) {
      ElMessage.warning('仅已确认的会议预约允许完成')
      return
    }
  }
  actionMode.value = mode
  actionTarget.value = row
  Object.assign(actionForm, {
    reviewResult: 'APPROVED' as BookingReviewResult,
    reviewComment: '',
    attachmentRelationId: '',
    reason: ''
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
    ElMessage.warning(`${actionReasonLabel.value}不能超过 1000 个字符`)
    return
  }
  if (actionReasonRequired.value && reason === '') {
    ElMessage.warning('请填写取消原因')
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
      const payload: MeetingBookingReviewPayload = {
        companyId,
        reviewResult: actionForm.reviewResult,
        reviewComment: reviewComment || null,
        attachmentRelationId: actionForm.attachmentRelationId.trim() || null
      }
      await reviewMeetingBooking(target.id, payload)
      ElMessage.success(`会议预约已${bookingReviewResultLabel(actionForm.reviewResult)}`)
    } else if (actionMode.value === 'cancel') {
      await cancelMeetingBooking(target.id, {
        companyId,
        reason,
        changeReason: reason
      })
      ElMessage.success('会议预约已取消')
    } else {
      await completeMeetingBooking(target.id, {
        companyId,
        reason: reason || null,
        changeReason: reason || null
      })
      ElMessage.success('会议预约已完成')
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
  query.bookingType = ''
  query.status = ''
  query.meetingMode = ''
  query.applicantId = ''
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
  <div class="booking-page app-container">

    <el-card shadow="never" class="booking-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="预约类型">
          <el-select v-model="query.bookingType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in BOOKING_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in BOOKING_STATUS_OPTIONS"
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
        <el-form-item label="申请人">
          <GadRefInput v-model="query.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" style="width: 110px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="255"
            placeholder="预约单号/会议主题"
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
        <div class="booking-page__toolbar">
          <span class="booking-page__title">会议预约</span>
          <div class="booking-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增预约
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
        empty-text="暂无会议预约"
      >
        <el-table-column label="预约单号" prop="bookingNo" width="150" show-overflow-tooltip />
        <el-table-column label="会议主题" prop="meetingSubject" min-width="180" show-overflow-tooltip />
        <el-table-column label="预约类型" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="bookingTypeTagType(row.bookingType)" size="small">
              {{ bookingTypeLabel(row.bookingType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="bookingStatusTagType(row.status)" size="small">
              {{ bookingStatusLabel(row.status) }}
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
        <el-table-column label="开始时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.startAt) }}</template>
        </el-table-column>
        <el-table-column label="结束时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.endAt) }}</template>
        </el-table-column>
        <el-table-column label="重复" width="80" align="center">
          <template #default="{ row }">{{ recurrenceTypeLabel(row.recurrenceType) }}</template>
        </el-table-column>
        <el-table-column label="申请人" prop="applicantId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.applicantId" :company-id="companyKey" /></template></el-table-column>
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
              v-if="hasPermission(PERM.edit) && inStatusList(row.status, BOOKING_EDITABLE_STATUSES)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.submit) && inStatusList(row.status, BOOKING_SUBMITTABLE_STATUSES)"
              link
              type="success"
              size="small"
              :loading="actionBusyId === row.id"
              @click="handleSubmit(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.review) && inStatusList(row.status, BOOKING_REVIEWABLE_STATUSES)"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'review')"
            >
              审核
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && inStatusList(row.status, BOOKING_CANCELLABLE_STATUSES)"
              link
              type="danger"
              size="small"
              @click="openAction(row, 'cancel')"
            >
              取消
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && inStatusList(row.status, BOOKING_COMPLETABLE_STATUSES)"
              link
              type="success"
              size="small"
              @click="openAction(row, 'complete')"
            >
              完成
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="booking-page__pagination">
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
      title="会议预约详情"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="booking-page__detail">
        <template v-if="detail">
          <div class="booking-page__detail-head">
            <h3 class="booking-page__detail-name">{{ detail.meetingSubject || '—' }}</h3>
            <el-tag :type="bookingStatusTagType(detail.status)" size="small">
              {{ bookingStatusLabel(detail.status) }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="预约ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="预约单号">{{ detail.bookingNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="预约类型">{{ bookingTypeLabel(detail.bookingType) }}</el-descriptions-item>
            <el-descriptions-item label="会议类型">{{ meetingTypeLabel(detail.meetingType) }}</el-descriptions-item>
            <el-descriptions-item label="会议方式">{{ meetingModeLabel(detail.meetingMode) }}</el-descriptions-item>
            <el-descriptions-item label="申请人"><GadRefLabel kind="person" :value="detail.applicantId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="申请部门"><GadRefLabel kind="department" :value="detail.applicantDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="预计参会人数">{{ detail.expectedAttendeeCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="开始时间">{{ formatDateTime(detail.startAt) }}</el-descriptions-item>
            <el-descriptions-item label="结束时间">{{ formatDateTime(detail.endAt) }}</el-descriptions-item>
            <el-descriptions-item label="重复类型">{{ recurrenceTypeLabel(detail.recurrenceType) }}</el-descriptions-item>
            <el-descriptions-item label="提交时间">{{ formatDateTime(detail.submittedAt) }}</el-descriptions-item>
            <el-descriptions-item label="审核人"><GadRefLabel kind="person" :value="detail.reviewerId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="审核时间">{{ formatDateTime(detail.reviewedAt) }}</el-descriptions-item>
            <el-descriptions-item label="审核结果">
              <el-tag
                v-if="detail.reviewResult"
                :type="bookingReviewResultTagType(detail.reviewResult)"
                size="small"
              >
                {{ bookingReviewResultLabel(detail.reviewResult) }}
              </el-tag>
              <span v-else>—</span>
            </el-descriptions-item>
            <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
            <el-descriptions-item label="审核意见" :span="2">{{ detail.reviewComment || '—' }}</el-descriptions-item>
            <el-descriptions-item label="取消原因" :span="2">{{ detail.cancelReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="重复规则配置" :span="2">
              <pre class="booking-page__json">{{ detail.recurrenceConfig || '—' }}</pre>
            </el-descriptions-item>
          </el-descriptions>

          <h4 class="booking-page__section-title">预约会议室明细</h4>
          <el-table :data="detail.rooms ?? []" border size="small" empty-text="暂无预约会议室明细">
            <el-table-column label="会议室ID" prop="roomId" width="100" show-overflow-tooltip />
            <el-table-column label="布局ID" width="90" show-overflow-tooltip>
              <template #default="{ row }">{{ row.layoutId || '—' }}</template>
            </el-table-column>
            <el-table-column label="预计容量" width="85" align="center">
              <template #default="{ row }">{{ row.expectedCapacity ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="开始时间" width="155">
              <template #default="{ row }">{{ formatDateTime(row.startAt) }}</template>
            </el-table-column>
            <el-table-column label="结束时间" width="155">
              <template #default="{ row }">{{ formatDateTime(row.endAt) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="85" align="center">
              <template #default="{ row }">
                <el-tag :type="bookingRoomStatusTagType(row.status)" size="small">
                  {{ bookingRoomStatusLabel(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="冲突快照" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">{{ row.conflictSnapshot || '—' }}</template>
            </el-table-column>
          </el-table>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="会议预约不存在" />
      </div>
      <template #footer>
        <div class="booking-page__drawer-footer">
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
      <div v-loading="formLoading" class="booking-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="booking-page__form-alert"
          title="预约单号由系统自动发放不可指定，申请人取当前登录人；仅草稿可编辑；会议室明细至少一条，保存时整单替换；周期预约（非 NONE）必须填写合法 JSON 重复规则；提交与审核通过时会重跑会议室时间冲突检查。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="120px">
          <el-form-item label="预约类型" prop="bookingType">
            <el-select v-model="form.bookingType" placeholder="请选择" style="width: 200px">
              <el-option
                v-for="item in BOOKING_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="申请部门">
            <GadRefInput v-model="form.applicantDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择申请部门" />
          </el-form-item>
          <el-form-item label="会议主题" prop="meetingSubject">
            <el-input v-model="form.meetingSubject" maxlength="255" placeholder="请输入会议主题" />
          </el-form-item>
          <el-form-item label="会议类型">
            <el-select v-model="form.meetingType" clearable placeholder="选填" style="width: 200px">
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
          <el-form-item label="开始时间" required>
            <el-date-picker
              v-model="form.startAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="请选择预约开始时间"
              style="width: 230px"
            />
          </el-form-item>
          <el-form-item label="结束时间" required>
            <el-date-picker
              v-model="form.endAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="请选择预约结束时间"
              style="width: 230px"
            />
          </el-form-item>
          <el-form-item label="重复类型" prop="recurrenceType">
            <el-select v-model="form.recurrenceType" placeholder="请选择" style="width: 200px">
              <el-option
                v-for="item in RECURRENCE_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="重复规则配置" :required="form.recurrenceType !== 'NONE'">
            <el-input
              v-model="form.recurrenceConfig"
              type="textarea"
              :rows="3"
              maxlength="4000"
              show-word-limit
              :placeholder="form.recurrenceType === 'NONE' ? '选填，合法 JSON 对象或数组文本' : '必填，合法 JSON 对象或数组文本，例如 {&quot;interval&quot;:1}'"
            />
          </el-form-item>
        </el-form>

        <div class="booking-page__rooms">
          <div class="booking-page__rooms-head">
            <span class="booking-page__section-title">预约会议室明细</span>
            <el-button type="primary" plain size="small" @click="addRoomRow">添加会议室</el-button>
          </div>
          <el-empty
            v-if="form.rooms.length === 0"
            :image-size="56"
            description="至少添加一条会议室明细"
          />
          <div
            v-for="(room, index) in form.rooms"
            :key="room.key"
            class="booking-page__room-row"
          >
            <div class="booking-page__room-row-head">
              <span>会议室 {{ Number(index) + 1 }}</span>
              <el-button link type="danger" size="small" @click="removeRoomRow(index)">
                移除
              </el-button>
            </div>
            <el-form :model="room" label-width="100px" size="small">
              <el-row :gutter="12">
                <el-col :span="12">
                  <el-form-item label="会议室ID" required>
                    <el-input v-model="room.roomId" maxlength="19" placeholder="必填，数字ID" />
                  </el-form-item>
                </el-col>
                <el-col :span="12">
                  <el-form-item label="布局ID">
                    <el-input v-model="room.layoutId" maxlength="19" placeholder="选填，数字ID" />
                  </el-form-item>
                </el-col>
              </el-row>
              <el-row :gutter="12">
                <el-col :span="12">
                  <el-form-item label="预计容量">
                    <el-input-number
                      v-model="room.expectedCapacity"
                      :min="1"
                      :step="1"
                      :precision="0"
                      controls-position="right"
                      placeholder="选填"
                      style="width: 100%"
                    />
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
                      placeholder="留空继承预约开始"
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
                      placeholder="留空继承预约结束"
                      style="width: 100%"
                    />
                  </el-form-item>
                </el-col>
              </el-row>
            </el-form>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="booking-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增预约' }}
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
          class="booking-page__form-alert"
          :title="`预约：${actionTarget.bookingNo || ''} ${actionTarget.meetingSubject || ''}；当前状态：${bookingStatusLabel(actionTarget.status)}`"
        />
        <el-form label-width="110px">
          <template v-if="actionMode === 'review'">
            <el-form-item label="审核结果" required>
              <el-select v-model="actionForm.reviewResult" style="width: 180px">
                <el-option
                  v-for="item in BOOKING_REVIEW_RESULT_OPTIONS"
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
            <el-form-item :label="actionReasonLabel" :required="actionReasonRequired">
              <el-input
                v-model="actionForm.reason"
                type="textarea"
                :rows="3"
                maxlength="1000"
                show-word-limit
                :placeholder="actionReasonRequired ? '必填' : '选填，不填使用默认说明“完成会议预约”'"
              />
            </el-form-item>
          </template>
        </el-form>
      </template>
      <template #footer>
        <div class="booking-page__drawer-footer">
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
.booking-page {
  padding: 12px;
}

.booking-page__alert {
  margin-bottom: 12px;
}

.booking-page__filter {
  margin-bottom: 12px;
}

.booking-page__filter :deep(.el-form-item) {
  margin-bottom: 6px;
}

.booking-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.booking-page__title {
  font-size: 15px;
  font-weight: 600;
}

.booking-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.booking-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.booking-page__detail {
  min-height: 160px;
}

.booking-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.booking-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.booking-page__section-title {
  margin: 14px 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.booking-page__json {
  margin: 0;
  max-height: 180px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
  line-height: 1.6;
}

.booking-page__form-alert {
  margin-bottom: 12px;
}

.booking-page__rooms {
  margin-top: 6px;
}

.booking-page__rooms-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 0 8px;
}

.booking-page__room-row {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  padding: 8px 12px 2px;
  margin-bottom: 10px;
}

.booking-page__room-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
}

.booking-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
