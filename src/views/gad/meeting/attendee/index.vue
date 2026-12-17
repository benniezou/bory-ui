<script setup name="GadMeetingAttendee" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  createMeetingAttendee,
  getMeetingAttendee,
  inviteMeetingAttendee,
  listMeetingAttendees,
  markMeetingAttendeeAttendance,
  removeMeetingAttendee,
  respondMeetingAttendee,
  updateMeetingAttendee
} from '@/api/gad/meeting/attendee'
import { listMeetingInfos } from '@/api/gad/meeting/info'
import {
  ATTENDANCE_STATUS_OPTIONS,
  ATTENDEE_ROLE_OPTIONS,
  ATTENDEE_TYPE_OPTIONS,
  INVITATION_STATUS_OPTIONS,
  attendeeAttendanceActionLabel,
  attendeeAttendanceActionOptions,
  attendeeInvitable,
  attendeeRequiredYes,
  attendeeRespondLabel,
  attendeeRespondOptions,
  attendeeRoleLabel,
  attendeeRoleTagType,
  attendeeTypeLabel,
  attendeeTypeTagType,
  attendanceStatusLabel,
  attendanceStatusTagType,
  invitationStatusLabel,
  invitationStatusTagType,
  type AttendeeAttendanceAction,
  type AttendeeRespondAction,
  type AttendeeRole,
  type AttendeeType,
  type MeetingAttendeeVO
} from '@/types/gad/meeting/attendee'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议参会人员页（菜单组件 gad/meeting/attendee/index）。
 *
 * - 列表按会议查询（meetingId 必填，未选择会议时不发请求）、详情、新增、编辑、移除；
 * - 邀请（PENDING/INVITED/ACCEPTED/DECLINED 可邀请）、响应（INVITED 可接受/拒绝，PENDING/INVITED 可取消）、
 *   出勤登记（未签到可签到/迟到/请假/缺席，已签到/迟到可签退）；
 * - 类型与人员关联创建后不可变更，内部员工必填 employeeId、外部访客可选 visitorId 且互斥。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:attendee:list',
  query: 'gad:meeting:attendee:query',
  add: 'gad:meeting:attendee:add',
  edit: 'gad:meeting:attendee:edit',
  remove: 'gad:meeting:attendee:remove',
  invite: 'gad:meeting:attendee:invite',
  respond: 'gad:meeting:attendee:respond',
  attendance: 'gad:meeting:attendee:attendance'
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

// ---------------------------------------------------------------- 会议选项

interface MeetingOption {
  id: string
  label: string
}

const meetingOptions = ref<MeetingOption[]>([])
let meetingOptionsRequestSeq = 0

async function loadMeetingOptions(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    meetingOptions.value = []
    return
  }
  const seq = meetingOptionsRequestSeq + 1
  meetingOptionsRequestSeq = seq
  try {
    const result = await listMeetingInfos({ companyId, pageNum: 1, pageSize: 200 })
    if (seq !== meetingOptionsRequestSeq) return
    meetingOptions.value = result.rows.map((item) => ({
      id: item.id,
      label: `${item.meetingNo ?? ''} ${item.meetingSubject ?? ''}`.trim() || item.id
    }))
  } catch {
    if (seq !== meetingOptionsRequestSeq) return
    meetingOptions.value = []
  }
}

function meetingLabel(meetingId?: string | null): string {
  if (!meetingId) return '—'
  const found = meetingOptions.value.find((item: MeetingOption) => item.id === meetingId)
  return found ? found.label : meetingId
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<MeetingAttendeeVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  meetingId: '',
  attendeeType: '',
  attendeeRole: '',
  invitationStatus: '',
  attendanceStatus: '',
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
  const meetingId = query.meetingId.trim()
  if (meetingId === '') {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingAttendees({
      companyId,
      meetingId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      attendeeType: query.attendeeType || undefined,
      attendeeRole: query.attendeeRole || undefined,
      invitationStatus: query.invitationStatus || undefined,
      attendanceStatus: query.attendanceStatus || undefined,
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
  if (query.meetingId.trim() === '') {
    ElMessage.warning('请先选择会议后再查询')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.meetingId = ''
  query.attendeeType = ''
  query.attendeeRole = ''
  query.invitationStatus = ''
  query.attendanceStatus = ''
  query.keyword = ''
  query.pageNum = 1
  rows.value = []
  total.value = 0
  listRequestSeq += 1
  loading.value = false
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
const detail = ref<MeetingAttendeeVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingAttendeeVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看参会人员详情的权限')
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
    const result = await getMeetingAttendee(row.id, companyId)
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

interface AttendeeFormModel {
  meetingId: string
  attendeeType: AttendeeType
  employeeId: string
  visitorId: string
  attendeeName: string
  deptId: string
  mobile: string
  email: string
  attendeeRole: AttendeeRole
  isRequired: number
  remark: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')

const form = reactive<AttendeeFormModel>({
  meetingId: '',
  attendeeType: 'INTERNAL',
  employeeId: '',
  visitorId: '',
  attendeeName: '',
  deptId: '',
  mobile: '',
  email: '',
  attendeeRole: 'ATTENDEE',
  isRequired: 1,
  remark: '',
  changeReason: ''
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑参会人员' : '新增参会人员'))

const formRules: FormRules = {
  meetingId: [{ required: true, message: '请选择会议', trigger: 'change' }],
  attendeeType: [{ required: true, message: '请选择人员类型', trigger: 'change' }],
  attendeeName: [
    { required: true, message: '请输入参会人姓名', trigger: 'blur' },
    { max: 128, message: '参会人姓名不能超过 128 个字符', trigger: 'blur' }
  ],
  mobile: [{ max: 32, message: '联系方式不能超过 32 个字符', trigger: 'blur' }],
  email: [{ max: 128, message: '邮箱不能超过 128 个字符', trigger: 'blur' }],
  remark: [{ max: 500, message: '备注不能超过 500 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    meetingId: query.meetingId.trim(),
    attendeeType: 'INTERNAL' as AttendeeType,
    employeeId: '',
    visitorId: '',
    attendeeName: '',
    deptId: '',
    mobile: '',
    email: '',
    attendeeRole: 'ATTENDEE' as AttendeeRole,
    isRequired: 1,
    remark: '',
    changeReason: ''
  })
}

function handleAttendeeTypeChange(value: AttendeeType): void {
  if (value === 'INTERNAL') {
    form.visitorId = ''
  } else {
    form.employeeId = ''
  }
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增参会人员权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增参会人员')
    return
  }
  if (query.meetingId.trim() === '') {
    ElMessage.warning('请先在筛选条件中选择会议')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function openEdit(row: MeetingAttendeeVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑参会人员权限')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  Object.assign(form, {
    meetingId: row.meetingId ?? '',
    attendeeType: (row.attendeeType === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL') as AttendeeType,
    employeeId: row.employeeId ?? '',
    visitorId: row.visitorId ?? '',
    attendeeName: row.attendeeName ?? '',
    deptId: row.deptId ?? '',
    mobile: row.mobile ?? '',
    email: row.email ?? '',
    attendeeRole: (row.attendeeRole ?? 'ATTENDEE') as AttendeeRole,
    isRequired: attendeeRequiredYes(row.isRequired) ? 1 : 0,
    remark: row.remark ?? '',
    changeReason: ''
  })
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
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
  if (!/^\d+$/.test(form.meetingId.trim())) {
    ElMessage.warning('请选择有效的会议')
    return
  }
  const isInternal = form.attendeeType === 'INTERNAL'
  if (isInternal && !/^\d+$/.test(form.employeeId.trim())) {
    ElMessage.warning('内部参会人员必须填写有效的内部员工ID（数字）')
    return
  }
  if (!isInternal && form.visitorId.trim() !== '' && !/^\d+$/.test(form.visitorId.trim())) {
    ElMessage.warning('外部访客ID必须为数字')
    return
  }
  if (form.deptId.trim() !== '' && !/^\d+$/.test(form.deptId.trim())) {
    ElMessage.warning('部门ID必须为数字')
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
      meetingId: form.meetingId.trim(),
      attendeeType: form.attendeeType,
      employeeId: isInternal ? form.employeeId.trim() : null,
      visitorId: isInternal ? null : (form.visitorId.trim() || null),
      attendeeName: form.attendeeName.trim(),
      deptId: form.deptId.trim() || null,
      mobile: form.mobile.trim() || null,
      email: form.email.trim() || null,
      attendeeRole: form.attendeeRole,
      isRequired: form.isRequired,
      remark: form.remark.trim() || null,
      changeReason: form.changeReason.trim() || null
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少参会人员ID')
      await updateMeetingAttendee(currentId.value, payload)
      ElMessage.success('参会人员已更新')
    } else {
      await createMeetingAttendee(payload)
      ElMessage.success('参会人员已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 动作（邀请/响应/出勤）

type ActionMode = 'invite' | 'respond' | 'attendance'

const actionVisible = ref(false)
const actionMode = ref<ActionMode>('invite')
const actionSubmitting = ref(false)
const actionTarget = ref<MeetingAttendeeVO | null>(null)

const actionForm = reactive({
  response: '' as AttendeeRespondAction | '',
  attendanceAction: '' as AttendeeAttendanceAction | '',
  checkInAt: '',
  checkOutAt: '',
  reason: ''
})

const actionTitle = computed(() => {
  if (actionMode.value === 'respond') return '邀请响应'
  if (actionMode.value === 'attendance') return '出勤登记'
  return '发送参会邀请'
})

const respondOptions = computed(() => attendeeRespondOptions(actionTarget.value?.invitationStatus))

const attendanceOptions = computed(() =>
  attendeeAttendanceActionOptions(actionTarget.value?.attendanceStatus)
)

function openInviteDialog(row: MeetingAttendeeVO): void {
  if (!hasPermission(PERM.invite)) {
    ElMessage.warning('当前用户没有邀请参会人员的权限')
    return
  }
  actionMode.value = 'invite'
  actionTarget.value = row
  Object.assign(actionForm, {
    response: '',
    attendanceAction: '',
    checkInAt: '',
    checkOutAt: '',
    reason: ''
  })
  actionVisible.value = true
}

function openRespondDialog(row: MeetingAttendeeVO): void {
  if (!hasPermission(PERM.respond)) {
    ElMessage.warning('当前用户没有响应邀请的权限')
    return
  }
  const options = attendeeRespondOptions(row.invitationStatus)
  if (options.length === 0) {
    ElMessage.warning('当前邀请状态不允许响应操作')
    return
  }
  actionMode.value = 'respond'
  actionTarget.value = row
  Object.assign(actionForm, {
    response: options[0].value,
    attendanceAction: '',
    checkInAt: '',
    checkOutAt: '',
    reason: ''
  })
  actionVisible.value = true
}

function openAttendanceDialog(row: MeetingAttendeeVO): void {
  if (!hasPermission(PERM.attendance)) {
    ElMessage.warning('当前用户没有登记出勤的权限')
    return
  }
  const options = attendeeAttendanceActionOptions(row.attendanceStatus)
  if (options.length === 0) {
    ElMessage.warning('当前出勤状态不允许登记出勤')
    return
  }
  actionMode.value = 'attendance'
  actionTarget.value = row
  Object.assign(actionForm, {
    response: '',
    attendanceAction: options[0].value,
    checkInAt: '',
    checkOutAt: '',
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
    ElMessage.warning('说明不能超过 1000 个字符')
    return
  }
  actionSubmitting.value = true
  try {
    if (actionMode.value === 'invite') {
      await inviteMeetingAttendee(target.id, {
        companyId,
        reason: reason || null,
        changeReason: reason || null,
        remark: null
      })
      ElMessage.success('参会邀请已发送')
    } else if (actionMode.value === 'respond') {
      if (actionForm.response === '') {
        ElMessage.warning('请选择响应结果')
        actionSubmitting.value = false
        return
      }
      await respondMeetingAttendee(target.id, {
        companyId,
        response: actionForm.response,
        reason: reason || null,
        changeReason: reason || null,
        remark: null
      })
      ElMessage.success(`邀请响应已提交：${attendeeRespondLabel(actionForm.response)}`)
    } else {
      if (actionForm.attendanceAction === '') {
        ElMessage.warning('请选择出勤动作')
        actionSubmitting.value = false
        return
      }
      const checkOutAt = actionForm.checkOutAt.trim()
      if (
        actionForm.attendanceAction === 'CHECK_OUT'
        && checkOutAt !== ''
        && target.checkInAt
        && checkOutAt < target.checkInAt
      ) {
        ElMessage.warning('签退时间不能早于签到时间')
        actionSubmitting.value = false
        return
      }
      await markMeetingAttendeeAttendance(target.id, {
        companyId,
        action: actionForm.attendanceAction,
        checkInAt: actionForm.checkInAt.trim() || null,
        checkOutAt: checkOutAt || null,
        reason: reason || null,
        changeReason: reason || null,
        remark: null
      })
      ElMessage.success(`出勤登记已完成：${attendeeAttendanceActionLabel(actionForm.attendanceAction)}`)
    }
    actionVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 移除

async function handleRemove(row: MeetingAttendeeVO): Promise<void> {
  if (!hasPermission(PERM.remove)) {
    ElMessage.warning('当前用户没有移除参会人员权限')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  try {
    await ElMessageBox.confirm(
      `确认移除参会人员「${row.attendeeName || ''}」吗？`,
      '移除确认',
      { type: 'warning', confirmButtonText: '确认移除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await removeMeetingAttendee(row.id, companyId)
    ElMessage.success('参会人员已移除')
    if (rows.value.length === 1 && query.pageNum > 1) {
      query.pageNum -= 1
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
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
  query.meetingId = ''
  query.attendeeType = ''
  query.attendeeRole = ''
  query.invitationStatus = ''
  query.attendanceStatus = ''
  query.keyword = ''

  meetingOptionsRequestSeq += 1
  meetingOptions.value = []

  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null

  formVisible.value = false
  actionVisible.value = false

  void loadMeetingOptions()
})

onMounted(() => {
  void loadMeetingOptions()
})
</script>

<template>
  <div class="meeting-attendee-page app-container">

    <el-card shadow="never" class="meeting-attendee-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议" required>
          <el-select
            v-model="query.meetingId"
            clearable
            filterable
            allow-create
            default-first-option
            placeholder="请选择会议（必选）"
            style="width: 250px"
            @change="handleQuery"
          >
            <el-option
              v-for="item in meetingOptions"
              :key="item.id"
              :label="item.label"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="人员类型">
          <el-select v-model="query.attendeeType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in ATTENDEE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="参会角色">
          <el-select v-model="query.attendeeRole" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ATTENDEE_ROLE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="邀请状态">
          <el-select v-model="query.invitationStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in INVITATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="出勤状态">
          <el-select v-model="query.attendanceStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ATTENDANCE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="姓名/手机号/邮箱"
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
        <div class="meeting-attendee-page__toolbar">
          <span class="meeting-attendee-page__title">参会人员</span>
          <div class="meeting-attendee-page__toolbar-actions">
            <el-button
              v-if="hasPermission(PERM.list)"
              :disabled="query.meetingId.trim() === ''"
              :loading="loading"
              @click="getList"
            >
              刷新
            </el-button>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增参会人
            </el-button>
          </div>
        </div>
      </template>

      <el-empty
        v-if="query.meetingId.trim() === ''"
        :image-size="80"
        description="参会人员按会议查询，请先在上方选择会议"
      />

      <template v-else>
        <el-table
          v-loading="loading"
          :data="rows"
          border
          stripe
          row-key="id"
          empty-text="该会议暂无参会人员"
        >
          <el-table-column label="姓名" prop="attendeeName" min-width="110" show-overflow-tooltip />
          <el-table-column label="人员类型" width="95" align="center">
            <template #default="{ row }">
              <el-tag :type="attendeeTypeTagType(row.attendeeType)" size="small">
                {{ attendeeTypeLabel(row.attendeeType) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="关联ID" width="110" show-overflow-tooltip>
            <template #default="{ row }">
              <template v-if="row.attendeeType === 'INTERNAL'"><GadRefLabel kind="employee" :value="row.employeeId" :company-id="companyKey" /></template><GadRefLabel v-else kind="visitor" :value="row.visitorId" :company-id="companyKey" />
            </template>
          </el-table-column>
          <el-table-column label="部门" width="95" show-overflow-tooltip>
            <template #default="{ row }"><GadRefLabel kind="department" :value="row.deptId" :company-id="companyKey" /></template>
          </el-table-column>
          <el-table-column label="联系方式" prop="mobile" width="125" show-overflow-tooltip />
          <el-table-column label="邮箱" prop="email" min-width="160" show-overflow-tooltip />
          <el-table-column label="参会角色" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="attendeeRoleTagType(row.attendeeRole)" size="small">
                {{ attendeeRoleLabel(row.attendeeRole) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="必须参会" width="85" align="center">
            <template #default="{ row }">
              {{ attendeeRequiredYes(row.isRequired) ? '是' : '否' }}
            </template>
          </el-table-column>
          <el-table-column label="邀请状态" width="95" align="center">
            <template #default="{ row }">
              <el-tag :type="invitationStatusTagType(row.invitationStatus)" size="small">
                {{ invitationStatusLabel(row.invitationStatus) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="出勤状态" width="95" align="center">
            <template #default="{ row }">
              <el-tag :type="attendanceStatusTagType(row.attendanceStatus)" size="small">
                {{ attendanceStatusLabel(row.attendanceStatus) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="签到时间" width="160">
            <template #default="{ row }">{{ formatDateTime(row.checkInAt) }}</template>
          </el-table-column>
          <el-table-column label="签退时间" width="160">
            <template #default="{ row }">{{ formatDateTime(row.checkOutAt) }}</template>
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
                v-if="hasPermission(PERM.edit)"
                link
                type="primary"
                size="small"
                @click="openEdit(row)"
              >
                编辑
              </el-button>
              <el-button
                v-if="hasPermission(PERM.invite) && attendeeInvitable(row.invitationStatus)"
                link
                type="success"
                size="small"
                @click="openInviteDialog(row)"
              >
                邀请
              </el-button>
              <el-button
                v-if="hasPermission(PERM.respond) && attendeeRespondOptions(row.invitationStatus).length > 0"
                link
                type="warning"
                size="small"
                @click="openRespondDialog(row)"
              >
                响应
              </el-button>
              <el-button
                v-if="hasPermission(PERM.attendance) && attendeeAttendanceActionOptions(row.attendanceStatus).length > 0"
                link
                type="warning"
                size="small"
                @click="openAttendanceDialog(row)"
              >
                出勤
              </el-button>
              <el-button
                v-if="hasPermission(PERM.remove)"
                link
                type="danger"
                size="small"
                @click="handleRemove(row)"
              >
                移除
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="meeting-attendee-page__pagination">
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
      </template>
    </el-card>

    <el-drawer
      :model-value="detailVisible"
      title="参会人员详情"
      size="640px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-attendee-page__detail">
        <template v-if="detail">
          <div class="meeting-attendee-page__detail-head">
            <h3 class="meeting-attendee-page__detail-name">{{ detail.attendeeName || '—' }}</h3>
            <el-tag :type="attendeeTypeTagType(detail.attendeeType)" size="small">
              {{ attendeeTypeLabel(detail.attendeeType) }}
            </el-tag>
            <el-tag :type="invitationStatusTagType(detail.invitationStatus)" size="small">
              {{ invitationStatusLabel(detail.invitationStatus) }}
            </el-tag>
            <el-tag :type="attendanceStatusTagType(detail.attendanceStatus)" size="small">
              {{ attendanceStatusLabel(detail.attendanceStatus) }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="参会人">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="会议">{{ meetingLabel(detail.meetingId) }}</el-descriptions-item>
            <el-descriptions-item label="人员类型">{{ attendeeTypeLabel(detail.attendeeType) }}</el-descriptions-item>
            <el-descriptions-item label="参会角色">{{ attendeeRoleLabel(detail.attendeeRole) }}</el-descriptions-item>
            <el-descriptions-item label="内部员工"><GadRefLabel kind="employee" :value="detail.employeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="外部访客"><GadRefLabel kind="visitor" :value="detail.visitorId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="部门"><GadRefLabel kind="department" :value="detail.deptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="必须参会">
              {{ attendeeRequiredYes(detail.isRequired) ? '是' : '否' }}
            </el-descriptions-item>
            <el-descriptions-item label="联系方式">{{ detail.mobile || '—' }}</el-descriptions-item>
            <el-descriptions-item label="邮箱">{{ detail.email || '—' }}</el-descriptions-item>
            <el-descriptions-item label="邀请状态">{{ invitationStatusLabel(detail.invitationStatus) }}</el-descriptions-item>
            <el-descriptions-item label="出勤状态">{{ attendanceStatusLabel(detail.attendanceStatus) }}</el-descriptions-item>
            <el-descriptions-item label="签到时间">{{ formatDateTime(detail.checkInAt) }}</el-descriptions-item>
            <el-descriptions-item label="签退时间">{{ formatDateTime(detail.checkOutAt) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="参会人员不存在" />
      </div>
      <template #footer>
        <div class="meeting-attendee-page__drawer-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer
      v-model="formVisible"
      :title="formTitle"
      size="660px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div class="meeting-attendee-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-attendee-page__form-alert"
          title="人员类型、所属会议及员工/访客关联创建后不可变更；内部员工必须填写员工ID且不允许关联访客，外部访客可选填访客ID且不允许关联员工；同会议同员工/同访客不可重复；会议已取消/已完成时不允许新增。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
          <el-form-item label="会议" prop="meetingId">
            <el-select
              v-model="form.meetingId"
              :disabled="formMode === 'edit'"
              filterable
              allow-create
              default-first-option
              placeholder="请选择会议"
              style="width: 100%"
            >
              <el-option
                v-for="item in meetingOptions"
                :key="item.id"
                :label="item.label"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="人员类型" prop="attendeeType">
            <el-radio-group
              v-model="form.attendeeType"
              :disabled="formMode === 'edit'"
              @change="handleAttendeeTypeChange"
            >
              <el-radio
                v-for="item in ATTENDEE_TYPE_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="form.attendeeType === 'INTERNAL'" label="内部员工" required>
            <GadRefInput v-model="form.employeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择内部员工" :disabled="formMode === 'edit'" />
          </el-form-item>
          <el-form-item v-else label="外部访客">
            <GadRefInput v-model="form.visitorId" kind="visitor" :company-id="companyKey" clearable placeholder="请选择外部访客" :disabled="formMode === 'edit'" />
          </el-form-item>
          <el-form-item label="参会人姓名" prop="attendeeName">
            <el-input v-model="form.attendeeName" maxlength="128" placeholder="请输入参会人姓名" />
          </el-form-item>
          <el-form-item label="部门">
            <GadRefInput v-model="form.deptId" kind="department" :company-id="companyKey" clearable placeholder="请选择部门" />
          </el-form-item>
          <el-form-item label="联系方式" prop="mobile">
            <el-input v-model="form.mobile" maxlength="32" placeholder="选填，手机号/电话" />
          </el-form-item>
          <el-form-item label="邮箱" prop="email">
            <el-input v-model="form.email" maxlength="128" placeholder="选填" />
          </el-form-item>
          <el-form-item label="参会角色">
            <el-select v-model="form.attendeeRole" style="width: 200px">
              <el-option
                v-for="item in ATTENDEE_ROLE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="是否必须参会">
            <el-select v-model="form.isRequired" style="width: 140px">
              <el-option label="是" :value="1" />
              <el-option label="否" :value="0" />
            </el-select>
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="form.remark"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
          <el-form-item label="变更原因" prop="changeReason">
            <el-input
              v-model="form.changeReason"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填，写入变更历史"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="meeting-attendee-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增参会人' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      :title="actionTitle"
      width="540px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <template v-if="actionTarget">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-attendee-page__form-alert"
          :title="`参会人：${actionTarget.attendeeName || ''}；邀请状态：${invitationStatusLabel(actionTarget.invitationStatus)}；出勤状态：${attendanceStatusLabel(actionTarget.attendanceStatus)}`"
        />
        <el-form label-width="100px">
          <template v-if="actionMode === 'respond'">
            <el-form-item label="响应结果" required>
              <el-select v-model="actionForm.response" placeholder="请选择" style="width: 220px">
                <el-option
                  v-for="item in respondOptions"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </template>
          <template v-if="actionMode === 'attendance'">
            <el-form-item label="出勤动作" required>
              <el-select
                v-model="actionForm.attendanceAction"
                placeholder="请选择"
                style="width: 220px"
              >
                <el-option
                  v-for="item in attendanceOptions"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item
              v-if="actionForm.attendanceAction === 'CHECK_IN' || actionForm.attendanceAction === 'LATE'"
              label="签到时间"
            >
              <el-date-picker
                v-model="actionForm.checkInAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="不填则默认当前时间"
                style="width: 230px"
              />
            </el-form-item>
            <el-form-item v-if="actionForm.attendanceAction === 'CHECK_OUT'" label="签退时间">
              <el-date-picker
                v-model="actionForm.checkOutAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="不填则默认当前时间"
                style="width: 230px"
              />
            </el-form-item>
          </template>
          <el-form-item label="说明">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填，写入变更历史"
            />
          </el-form-item>
        </el-form>
      </template>
      <template #footer>
        <div class="meeting-attendee-page__drawer-footer">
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
.meeting-attendee-page__alert {
  margin-bottom: 12px;
}

.meeting-attendee-page__filter {
  margin-bottom: 12px;
}

.meeting-attendee-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.meeting-attendee-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-attendee-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-attendee-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.meeting-attendee-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-attendee-page__detail {
  min-height: 160px;
}

.meeting-attendee-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.meeting-attendee-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.meeting-attendee-page__form-alert {
  margin-bottom: 12px;
}

.meeting-attendee-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
