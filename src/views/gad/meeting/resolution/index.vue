<script setup name="GadMeetingResolution" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'

import {
  cancelMeetingResolution,
  completeMeetingResolution,
  createMeetingResolution,
  getMeetingResolution,
  listMeetingResolutionTracking,
  listMeetingResolutions,
  markOverdueMeetingResolution,
  trackMeetingResolution,
  updateMeetingResolution
} from '@/api/gad/meeting/resolution'
import {
  MEETING_RESOLUTION_PRIORITY_OPTIONS,
  MEETING_RESOLUTION_STATUS_OPTIONS,
  RESOLUTION_COMPLETION_NOTE_MAX_LEN,
  RESOLUTION_CONTENT_MAX_LEN,
  RESOLUTION_ISSUE_MAX_LEN,
  RESOLUTION_NEXT_ACTION_MAX_LEN,
  RESOLUTION_PROGRESS_NOTE_MAX_LEN,
  RESOLUTION_REASON_MAX_LEN,
  RESOLUTION_TITLE_MAX_LEN,
  canCancelResolution,
  canCompleteResolution,
  canMarkOverdueResolution,
  canTrackResolution,
  formatResolutionProgress,
  isResolutionEditable,
  resolutionPriorityLabel,
  resolutionPriorityTagType,
  resolutionStatusLabel,
  resolutionStatusTagType,
  type MeetingResolutionTrackingVO,
  type MeetingResolutionVO
} from '@/types/gad/meeting/resolution'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 会议决议事项页（菜单组件 gad/meeting/resolution/index）。
 *
 * - 分页查询、详情、跟踪历史、新增、编辑、进度跟踪、完成确认、标记逾期、取消全端点覆盖；
 * - 状态机：新建 OPEN（进度 0）→ track（0<进度<100 进入 IN_PROGRESS）→ complete（必填完成说明，进度置 100）；
 *   OPEN/IN_PROGRESS →(到期日已过) OVERDUE；OPEN/IN_PROGRESS/OVERDUE →(必填原因) CANCELLED；
 * - 完成确认人不得为决议建立人或责任人；进度 100% 必须走完成确认，跟踪进度最多 2 位小数且小于 100；
 * - 决议编号由后端自动发号，页面不提供手工输入。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:resolution:list',
  query: 'gad:meeting:resolution:query',
  add: 'gad:meeting:resolution:add',
  edit: 'gad:meeting:resolution:edit',
  track: 'gad:meeting:resolution:track',
  complete: 'gad:meeting:resolution:complete',
  overdue: 'gad:meeting:resolution:overdue',
  cancel: 'gad:meeting:resolution:cancel',
  tracking: 'gad:meeting:resolution:tracking'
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

function toDateValue(value?: string | null): string {
  if (!value) return ''
  const text = value.trim()
  if (text === '') return ''
  return text.replace('T', ' ').slice(0, 10)
}

function isPositiveId(value: string): boolean {
  return /^[1-9]\d*$/.test(value.trim())
}

function positiveIdRule(label: string, required: boolean): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        if (required) {
          callback(new Error(`请输入${label}`))
        } else {
          callback()
        }
        return
      }
      if (!/^[1-9]\d*$/.test(text)) {
        callback(new Error(`${label}必须为正整数`))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

function requiredTrimmedRule(message: string): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        callback(new Error(message))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

// ---------------------------------------------------------------- 列表查询

const loading = ref(false)
const rows = ref<MeetingResolutionVO[]>([])
const total = ref(0)

const query = reactive({
  meetingId: '',
  status: '',
  priority: '',
  responsibleEmployeeId: '',
  responsibleDeptId: '',
  keyword: '',
  pageNum: 1,
  pageSize: 10
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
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
  const responsibleEmployeeId = query.responsibleEmployeeId.trim()
  const responsibleDeptId = query.responsibleDeptId.trim()
  if (meetingId !== '' && !isPositiveId(meetingId)) {
    ElMessage.warning('会议ID必须为正整数')
    return
  }
  if (responsibleEmployeeId !== '' && !isPositiveId(responsibleEmployeeId)) {
    ElMessage.warning('责任员工ID必须为正整数')
    return
  }
  if (responsibleDeptId !== '' && !isPositiveId(responsibleDeptId)) {
    ElMessage.warning('责任部门ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingResolutions({
      companyId: companyKey.value,
      meetingId: meetingId || undefined,
      status: query.status || undefined,
      priority: query.priority || undefined,
      responsibleEmployeeId: responsibleEmployeeId || undefined,
      responsibleDeptId: responsibleDeptId || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    if (result.rows.length === 0 && result.total > 0 && query.pageNum > 1) {
      query.pageNum = Math.max(1, Math.ceil(result.total / query.pageSize))
      void getList()
    }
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
  query.meetingId = ''
  query.status = ''
  query.priority = ''
  query.responsibleEmployeeId = ''
  query.responsibleDeptId = ''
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

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<MeetingResolutionVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingResolutionVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少会议决议查看权限')
    return
  }
  detailVisible.value = true
  detail.value = row
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingResolution(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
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

async function refreshDetail(id: string): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingResolution(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 跟踪历史抽屉

const trackingVisible = ref(false)
const trackingLoading = ref(false)
const trackingResolution = ref<MeetingResolutionVO | null>(null)
const trackingRows = ref<MeetingResolutionTrackingVO[]>([])
let trackingRequestSeq = 0

async function loadTracking(): Promise<void> {
  if (companyKey.value === '') return
  if (!trackingResolution.value) return
  const seq = trackingRequestSeq + 1
  trackingRequestSeq = seq
  trackingLoading.value = true
  try {
    const result = await listMeetingResolutionTracking(trackingResolution.value.id, companyKey.value)
    if (seq !== trackingRequestSeq) return
    trackingRows.value = result
  } catch (error) {
    if (seq !== trackingRequestSeq) return
    trackingRows.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === trackingRequestSeq) trackingLoading.value = false
  }
}

function openTracking(row: MeetingResolutionVO): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.tracking)) {
    ElMessage.warning('缺少会议决议跟踪历史查看权限')
    return
  }
  trackingResolution.value = row
  trackingRows.value = []
  trackingVisible.value = true
  void loadTracking()
}

function handleTrackingVisibleChange(value: boolean): void {
  trackingVisible.value = value
  if (!value) {
    trackingRequestSeq += 1
    trackingLoading.value = false
    trackingResolution.value = null
    trackingRows.value = []
  }
}

// ---------------------------------------------------------------- 新增 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

interface ResolutionFormModel {
  meetingId: string
  minutesId: string
  resolutionTitle: string
  resolutionContent: string
  responsibleEmployeeId: string
  responsibleDeptId: string
  plannedStartDate: string
  dueDate: string
  priority: string
}

const form = reactive<ResolutionFormModel>({
  meetingId: '',
  minutesId: '',
  resolutionTitle: '',
  resolutionContent: '',
  responsibleEmployeeId: '',
  responsibleDeptId: '',
  plannedStartDate: '',
  dueDate: '',
  priority: 'NORMAL'
})

const isEdit = computed(() => formMode.value === 'edit')

function validateDueDate(
  _rule: unknown,
  value: unknown,
  callback: (error?: string | Error) => void
): void {
  const due = value === null || value === undefined ? '' : String(value).trim()
  const start = form.plannedStartDate.trim()
  if (due !== '' && start !== '' && start > due) {
    callback(new Error('计划开始日期不能晚于要求完成日期'))
    return
  }
  callback()
}

const formRules: FormRules = {
  meetingId: [positiveIdRule('会议ID', true)],
  minutesId: [positiveIdRule('来源纪要ID', false)],
  resolutionTitle: [
    requiredTrimmedRule('请输入决议标题'),
    { max: RESOLUTION_TITLE_MAX_LEN, message: `决议标题不能超过 ${RESOLUTION_TITLE_MAX_LEN} 个字符`, trigger: 'blur' }
  ],
  resolutionContent: [
    requiredTrimmedRule('请输入决议内容'),
    { max: RESOLUTION_CONTENT_MAX_LEN, message: `决议内容不能超过 ${RESOLUTION_CONTENT_MAX_LEN} 个字符`, trigger: 'blur' }
  ],
  responsibleEmployeeId: [positiveIdRule('责任员工ID', false)],
  responsibleDeptId: [positiveIdRule('责任部门ID', false)],
  dueDate: [{ validator: validateDueDate, trigger: 'change' }],
  priority: [{ required: true, message: '请选择优先级', trigger: 'change' }]
}

function resetForm(): void {
  Object.assign(form, {
    meetingId: '',
    minutesId: '',
    resolutionTitle: '',
    resolutionContent: '',
    responsibleEmployeeId: '',
    responsibleDeptId: '',
    plannedStartDate: '',
    dueDate: '',
    priority: 'NORMAL'
  })
}

function openCreateForm(): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('缺少会议决议新增权限')
    return
  }
  resetForm()
  formMode.value = 'create'
  editingId.value = ''
  formVisible.value = true
  formRef.value?.clearValidate()
}

function openEditForm(row: MeetingResolutionVO): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('缺少会议决议编辑权限')
    return
  }
  if (!isResolutionEditable(row.status)) {
    ElMessage.warning('仅待处理、进行中或已逾期的会议决议允许编辑')
    return
  }
  Object.assign(form, {
    meetingId: row.meetingId ?? '',
    minutesId: row.minutesId ?? '',
    resolutionTitle: row.resolutionTitle ?? '',
    resolutionContent: row.resolutionContent ?? '',
    responsibleEmployeeId: row.responsibleEmployeeId ?? '',
    responsibleDeptId: row.responsibleDeptId ?? '',
    plannedStartDate: toDateValue(row.plannedStartDate),
    dueDate: toDateValue(row.dueDate),
    priority: row.priority ?? 'NORMAL'
  })
  formMode.value = 'edit'
  editingId.value = row.id
  formVisible.value = true
  formRef.value?.clearValidate()
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    editingId.value = ''
    formRef.value?.clearValidate()
  }
}

async function submitForm(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  if (
    form.plannedStartDate.trim() !== '' &&
    form.dueDate.trim() !== '' &&
    form.plannedStartDate.trim() > form.dueDate.trim()
  ) {
    ElMessage.warning('计划开始日期不能晚于要求完成日期')
    return
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      meetingId: form.meetingId.trim(),
      minutesId: form.minutesId.trim() || undefined,
      resolutionTitle: form.resolutionTitle,
      resolutionContent: form.resolutionContent,
      responsibleEmployeeId: form.responsibleEmployeeId.trim() || undefined,
      responsibleDeptId: form.responsibleDeptId.trim() || undefined,
      plannedStartDate: form.plannedStartDate.trim() || undefined,
      dueDate: form.dueDate.trim() || undefined,
      priority: form.priority
    }
    if (isEdit.value) {
      if (editingId.value === '') {
        throw new Error('缺少待编辑的会议决议ID')
      }
      await updateMeetingResolution(editingId.value, payload)
      ElMessage.success('会议决议已更新')
    } else {
      await createMeetingResolution(payload)
      ElMessage.success('会议决议已新增')
    }
    formVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 动作（进度跟踪 / 完成确认 / 标记逾期 / 取消）

type ResolutionActionType = 'track' | 'complete' | 'overdue' | 'cancel'

const actionVisible = ref(false)
const actionType = ref<ResolutionActionType>('track')
const actionRow = ref<MeetingResolutionVO | null>(null)
const actionSubmitting = ref(false)
const actionRef = ref<FormInstance>()

interface ResolutionActionFormModel {
  progressPercent: number | undefined
  progressNote: string
  issueDescription: string
  nextAction: string
  completionNote: string
  reason: string
}

const actionForm = reactive<ResolutionActionFormModel>({
  progressPercent: undefined,
  progressNote: '',
  issueDescription: '',
  nextAction: '',
  completionNote: '',
  reason: ''
})

const actionTitle = computed(() => {
  if (actionType.value === 'track') return '进度跟踪'
  if (actionType.value === 'complete') return '完成确认'
  if (actionType.value === 'overdue') return '标记逾期'
  return '取消会议决议'
})

const actionAlert = computed(() => {
  if (actionType.value === 'track') {
    return '进度为 0 保持当前状态，0 < 进度 < 100 进入进行中；进度达到 100% 时请使用完成确认操作，最多保留 2 位小数。'
  }
  if (actionType.value === 'complete') {
    return '仅待处理/进行中/已逾期可完成确认；完成确认人不得为决议建立人或责任人，完成后进度置为 100%。'
  }
  if (actionType.value === 'overdue') {
    return '仅待处理/进行中可标记逾期，且必须已设置要求完成日期并已过期。'
  }
  return '仅待处理/进行中/已逾期可取消，取消原因必填。'
})

const progressPercentRule: FormItemRule = {
  validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
    if (value === null || value === undefined || value === '') {
      callback(new Error('请输入本次进度百分比'))
      return
    }
    const num = typeof value === 'number' ? value : Number(value)
    if (!Number.isFinite(num)) {
      callback(new Error('进度百分比必须为数字'))
      return
    }
    if (num < 0) {
      callback(new Error('进度百分比不能为负数'))
      return
    }
    if (num >= 100) {
      callback(new Error('进度须小于 100，达到 100% 时请使用完成确认操作'))
      return
    }
    if (!/^\d+(\.\d{1,2})?$/.test(String(num))) {
      callback(new Error('进度百分比最多保留 2 位小数'))
      return
    }
    callback()
  },
  trigger: 'change'
}

const actionRules = computed<FormRules>(() => {
  if (actionType.value === 'track') {
    return {
      progressPercent: [progressPercentRule],
      progressNote: [
        requiredTrimmedRule('请输入进度说明'),
        { max: RESOLUTION_PROGRESS_NOTE_MAX_LEN, message: `进度说明不能超过 ${RESOLUTION_PROGRESS_NOTE_MAX_LEN} 个字符`, trigger: 'blur' }
      ],
      issueDescription: [
        { max: RESOLUTION_ISSUE_MAX_LEN, message: `遇到的问题不能超过 ${RESOLUTION_ISSUE_MAX_LEN} 个字符`, trigger: 'blur' }
      ],
      nextAction: [
        { max: RESOLUTION_NEXT_ACTION_MAX_LEN, message: `下一步行动不能超过 ${RESOLUTION_NEXT_ACTION_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  if (actionType.value === 'complete') {
    return {
      completionNote: [
        requiredTrimmedRule('请输入完成说明'),
        { max: RESOLUTION_COMPLETION_NOTE_MAX_LEN, message: `完成说明不能超过 ${RESOLUTION_COMPLETION_NOTE_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  if (actionType.value === 'overdue') {
    return {
      reason: [
        { max: RESOLUTION_REASON_MAX_LEN, message: `逾期说明不能超过 ${RESOLUTION_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  return {
    reason: [
      requiredTrimmedRule('请输入取消原因'),
      { max: RESOLUTION_REASON_MAX_LEN, message: `取消原因不能超过 ${RESOLUTION_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
    ]
  }
})

function openAction(row: MeetingResolutionVO, type: ResolutionActionType): void {
  if (companyKey.value === '') return
  if (type === 'track' && !hasPermission(PERM.track)) {
    ElMessage.warning('缺少会议决议进度跟踪权限')
    return
  }
  if (type === 'complete' && !hasPermission(PERM.complete)) {
    ElMessage.warning('缺少会议决议完成确认权限')
    return
  }
  if (type === 'overdue' && !hasPermission(PERM.overdue)) {
    ElMessage.warning('缺少会议决议标记逾期权限')
    return
  }
  if (type === 'cancel' && !hasPermission(PERM.cancel)) {
    ElMessage.warning('缺少会议决议取消权限')
    return
  }
  actionRow.value = row
  actionType.value = type
  Object.assign(actionForm, {
    progressPercent: undefined,
    progressNote: '',
    issueDescription: '',
    nextAction: '',
    completionNote: '',
    reason: ''
  })
  actionVisible.value = true
  actionRef.value?.clearValidate()
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionRow.value = null
    actionRef.value?.clearValidate()
  }
}

async function submitAction(): Promise<void> {
  if (companyKey.value === '') return
  if (!actionRow.value) return
  const valid = await actionRef.value?.validate().catch(() => false)
  if (!valid) return
  actionSubmitting.value = true
  try {
    const id = actionRow.value.id
    if (actionType.value === 'track') {
      await trackMeetingResolution(id, {
        companyId: companyKey.value,
        progressPercent: actionForm.progressPercent ?? 0,
        progressNote: actionForm.progressNote,
        issueDescription: actionForm.issueDescription.trim() || undefined,
        nextAction: actionForm.nextAction.trim() || undefined
      })
      ElMessage.success('进度跟踪已记录')
    } else if (actionType.value === 'complete') {
      await completeMeetingResolution(id, {
        companyId: companyKey.value,
        completionNote: actionForm.completionNote
      })
      ElMessage.success('会议决议已完成确认')
    } else if (actionType.value === 'overdue') {
      await markOverdueMeetingResolution(id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim() || undefined
      })
      ElMessage.success('会议决议已标记逾期')
    } else {
      await cancelMeetingResolution(id, {
        companyId: companyKey.value,
        reason: actionForm.reason
      })
      ElMessage.success('会议决议已取消')
    }
    actionVisible.value = false
    await getList()
    if (detailVisible.value && detail.value && detail.value.id === id) {
      await refreshDetail(id)
    }
    if (trackingVisible.value && trackingResolution.value && trackingResolution.value.id === id) {
      await loadTracking()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

const canShowActionColumn = computed(() => {
  return (
    hasPermission(PERM.query) ||
    hasPermission(PERM.edit) ||
    hasPermission(PERM.track) ||
    hasPermission(PERM.complete) ||
    hasPermission(PERM.overdue) ||
    hasPermission(PERM.cancel) ||
    hasPermission(PERM.tracking)
  )
})

function handleRowEdit(row: MeetingResolutionVO): void {
  openEditForm(row)
}

function handleRowTrack(row: MeetingResolutionVO): void {
  openAction(row, 'track')
}

function handleRowComplete(row: MeetingResolutionVO): void {
  openAction(row, 'complete')
}

function handleRowOverdue(row: MeetingResolutionVO): void {
  openAction(row, 'overdue')
}

function handleRowCancel(row: MeetingResolutionVO): void {
  openAction(row, 'cancel')
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detail.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  trackingVisible.value = false
  trackingResolution.value = null
  trackingRows.value = []
  trackingRequestSeq += 1
  trackingLoading.value = false
  formVisible.value = false
  editingId.value = ''
  actionVisible.value = false
  actionRow.value = null
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value === '') return
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="meeting-resolution-page app-container">

    <el-card shadow="never" class="meeting-resolution-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议ID">
          <el-input
            v-model="query.meetingId"
            clearable
            maxlength="19"
            placeholder="会议ID"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 180px">
            <el-option
              v-for="item in MEETING_RESOLUTION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="优先级">
          <el-select v-model="query.priority" clearable placeholder="全部" style="width: 160px">
            <el-option
              v-for="item in MEETING_RESOLUTION_PRIORITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="责任员工">
          <GadRefInput v-model="query.responsibleEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择责任员工" style="width: 160px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="责任部门">
          <GadRefInput v-model="query.responsibleDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择责任部门" style="width: 160px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="100"
            placeholder="决议编号/标题/内容"
            style="width: 200px"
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
        <div class="meeting-resolution-page__toolbar">
          <span class="meeting-resolution-page__title">会议决议事项</span>
          <div>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              :disabled="companyKey === ''"
              @click="openCreateForm"
            >
              新增决议
            </el-button>
            <el-button :loading="loading" @click="getList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无会议决议事项">
        <el-table-column label="决议编号" prop="resolutionNo" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.resolutionNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="会议ID" prop="meetingId" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.meetingId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="来源纪要ID" prop="minutesId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.minutesId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="决议标题" prop="resolutionTitle" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.resolutionTitle || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="resolutionPriorityTagType(row.priority)" size="small">
              {{ resolutionPriorityLabel(row.priority) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="resolutionStatusTagType(row.status)" size="small">
              {{ resolutionStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="进度" width="90" align="center">
          <template #default="{ row }">
            {{ formatResolutionProgress(row.progressPercent) }}
          </template>
        </el-table-column>
        <el-table-column label="责任员工" prop="responsibleEmployeeId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="employee" :value="row.responsibleEmployeeId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="责任部门" prop="responsibleDeptId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="department" :value="row.responsibleDeptId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="计划开始" width="110">
          <template #default="{ row }">
            {{ row.plannedStartDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="要求完成" width="110">
          <template #default="{ row }">
            {{ row.dueDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column v-if="canShowActionColumn" label="操作" width="380" fixed="right">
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
              v-if="hasPermission(PERM.edit) && isResolutionEditable(row.status)"
              link
              type="primary"
              size="small"
              @click="handleRowEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.track) && canTrackResolution(row.status)"
              link
              type="warning"
              size="small"
              @click="handleRowTrack(row)"
            >
              进度跟踪
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && canCompleteResolution(row.status)"
              link
              type="success"
              size="small"
              @click="handleRowComplete(row)"
            >
              完成确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.overdue) && canMarkOverdueResolution(row.status)"
              link
              type="danger"
              size="small"
              @click="handleRowOverdue(row)"
            >
              标记逾期
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && canCancelResolution(row.status)"
              link
              type="danger"
              size="small"
              @click="handleRowCancel(row)"
            >
              取消
            </el-button>
            <el-button
              v-if="hasPermission(PERM.tracking)"
              link
              type="primary"
              size="small"
              @click="openTracking(row)"
            >
              跟踪历史
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-resolution-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          background
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <!-- 详情抽屉 -->
    <el-drawer
      :model-value="detailVisible"
      title="会议决议详情"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-resolution-detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="决议编号">
              {{ detail.resolutionNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="resolutionStatusTagType(detail.status)" size="small">
                {{ resolutionStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="会议ID">
              {{ detail.meetingId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="来源纪要ID">
              {{ detail.minutesId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="优先级">
              <el-tag :type="resolutionPriorityTagType(detail.priority)" size="small">
                {{ resolutionPriorityLabel(detail.priority) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="当前进度">
              {{ formatResolutionProgress(detail.progressPercent) }}
            </el-descriptions-item>
            <el-descriptions-item label="责任员工">
              <GadRefLabel kind="employee" :value="detail.responsibleEmployeeId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="责任部门">
              <GadRefLabel kind="department" :value="detail.responsibleDeptId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="计划开始日期">
              {{ detail.plannedStartDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="要求完成日期">
              {{ detail.dueDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="建立人">
              <GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="完成时间">
              {{ formatDateTime(detail.completedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="确认人">
              <GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="确认时间">
              {{ formatDateTime(detail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="决议标题" :span="2">
              {{ detail.resolutionTitle || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="决议内容" :span="2">
              <span class="meeting-resolution-detail__text">{{ detail.resolutionContent || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="完成说明" :span="2">
              <span class="meeting-resolution-detail__text">{{ detail.completionNote || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else :image-size="72" description="暂无详情数据" />
      </div>
      <template #footer>
        <div class="meeting-resolution-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 跟踪历史抽屉 -->
    <el-drawer
      :model-value="trackingVisible"
      title="决议跟踪历史"
      size="700px"
      append-to-body
      @update:model-value="handleTrackingVisibleChange"
    >
      <div class="meeting-resolution-tracking">
        <el-alert
          v-if="trackingResolution"
          type="info"
          :closable="false"
          show-icon
          class="meeting-resolution-tracking__tip"
          :title="`决议：${trackingResolution.resolutionNo || trackingResolution.id} / ${trackingResolution.resolutionTitle || '—'}（当前进度 ${formatResolutionProgress(trackingResolution.progressPercent)}，状态 ${resolutionStatusLabel(trackingResolution.status)}）`"
        />
        <div v-loading="trackingLoading" class="meeting-resolution-tracking__list">
          <el-empty
            v-if="!trackingLoading && trackingRows.length === 0"
            :image-size="72"
            description="暂无跟踪记录"
          />
          <el-card
            v-for="item in trackingRows"
            :key="item.id"
            shadow="never"
            class="meeting-resolution-tracking__card"
          >
            <template #header>
              <div class="meeting-resolution-tracking__card-header">
                <el-tag type="primary" size="small">
                  进度 {{ formatResolutionProgress(item.progressPercent) }}
                </el-tag>
                <span class="meeting-resolution-tracking__meta">
                  操作人：<GadRefLabel kind="person" :value="item.operatorId" :company-id="companyKey" /> · 操作时间：{{ formatDateTime(item.operatedAt) }}
                </span>
              </div>
            </template>
            <div class="meeting-resolution-tracking__row">
              <span class="meeting-resolution-tracking__label">进度说明：</span>
              <span class="meeting-resolution-tracking__value">{{ item.progressNote || '—' }}</span>
            </div>
            <div class="meeting-resolution-tracking__row">
              <span class="meeting-resolution-tracking__label">遇到的问题：</span>
              <span class="meeting-resolution-tracking__value">{{ item.issueDescription || '—' }}</span>
            </div>
            <div class="meeting-resolution-tracking__row">
              <span class="meeting-resolution-tracking__label">下一步行动：</span>
              <span class="meeting-resolution-tracking__value">{{ item.nextAction || '—' }}</span>
            </div>
          </el-card>
        </div>
      </div>
      <template #footer>
        <div class="meeting-resolution-detail__footer">
          <el-button @click="handleTrackingVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 新增 / 编辑抽屉 -->
    <el-drawer
      :model-value="formVisible"
      :title="isEdit ? '编辑会议决议' : '新增会议决议'"
      size="680px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="120px">
        <el-alert
          v-if="isEdit"
          type="info"
          :closable="false"
          show-icon
          class="meeting-resolution-form__tip"
          title="编辑时不允许变更所属会议；来源纪要如填写必须属于同一正式会议。"
        />
        <el-form-item label="会议ID" prop="meetingId">
          <el-input
            v-model="form.meetingId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="请输入正式会议ID"
          />
        </el-form-item>
        <el-form-item label="来源纪要ID" prop="minutesId">
          <el-input
            v-model="form.minutesId"
            maxlength="19"
            clearable
            placeholder="可选，须属于同一会议"
          />
        </el-form-item>
        <el-form-item label="决议标题" prop="resolutionTitle">
          <el-input
            v-model="form.resolutionTitle"
            maxlength="255"
            show-word-limit
            placeholder="请输入决议标题"
          />
        </el-form-item>
        <el-form-item label="决议内容" prop="resolutionContent">
          <el-input
            v-model="form.resolutionContent"
            type="textarea"
            :rows="6"
            :maxlength="RESOLUTION_CONTENT_MAX_LEN"
            show-word-limit
            placeholder="请输入决议内容"
          />
        </el-form-item>
        <el-form-item label="责任员工" prop="responsibleEmployeeId">
          <GadRefInput v-model="form.responsibleEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择责任员工" />
        </el-form-item>
        <el-form-item label="责任部门" prop="responsibleDeptId">
          <GadRefInput v-model="form.responsibleDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择责任部门" />
        </el-form-item>
        <el-form-item label="计划开始日期" prop="plannedStartDate">
          <el-date-picker
            v-model="form.plannedStartDate"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            clearable
            placeholder="可选，不得晚于要求完成日期"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="要求完成日期" prop="dueDate">
          <el-date-picker
            v-model="form.dueDate"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            clearable
            placeholder="可选，标记逾期须已过该日期"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="优先级" prop="priority">
          <el-select v-model="form.priority" placeholder="请选择优先级" style="width: 100%">
            <el-option
              v-for="item in MEETING_RESOLUTION_PRIORITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-resolution-form__footer">
          <el-button :disabled="formSubmitting" @click="handleFormVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">确 定</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 动作对话框（进度跟踪 / 完成确认 / 标记逾期 / 取消） -->
    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="620px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-resolution-action__tip"
        :title="actionAlert"
      />
      <el-form ref="actionRef" :model="actionForm" :rules="actionRules" label-width="120px">
        <el-form-item v-if="actionRow" label="决议编号">
          <span>{{ actionRow.resolutionNo || actionRow.id }}</span>
        </el-form-item>
        <template v-if="actionType === 'track'">
          <el-form-item label="本次进度(%)" prop="progressPercent">
            <el-input-number
              v-model="actionForm.progressPercent"
              :min="0"
              :max="99.99"
              :step="1"
              :precision="2"
              controls-position="right"
              placeholder="0 ≤ 进度 < 100，最多 2 位小数"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="进度说明" prop="progressNote">
            <el-input
              v-model="actionForm.progressNote"
              type="textarea"
              :rows="3"
              :maxlength="RESOLUTION_PROGRESS_NOTE_MAX_LEN"
              show-word-limit
              placeholder="请输入进度说明"
            />
          </el-form-item>
          <el-form-item label="遇到的问题" prop="issueDescription">
            <el-input
              v-model="actionForm.issueDescription"
              type="textarea"
              :rows="2"
              :maxlength="RESOLUTION_ISSUE_MAX_LEN"
              show-word-limit
              placeholder="可选"
            />
          </el-form-item>
          <el-form-item label="下一步行动" prop="nextAction">
            <el-input
              v-model="actionForm.nextAction"
              type="textarea"
              :rows="2"
              :maxlength="RESOLUTION_NEXT_ACTION_MAX_LEN"
              show-word-limit
              placeholder="可选"
            />
          </el-form-item>
        </template>
        <template v-else-if="actionType === 'complete'">
          <el-form-item label="完成说明" prop="completionNote">
            <el-input
              v-model="actionForm.completionNote"
              type="textarea"
              :rows="4"
              :maxlength="RESOLUTION_COMPLETION_NOTE_MAX_LEN"
              show-word-limit
              placeholder="请输入完成说明"
            />
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item :label="actionType === 'overdue' ? '逾期说明' : '取消原因'" prop="reason">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              :maxlength="RESOLUTION_REASON_MAX_LEN"
              show-word-limit
              :placeholder="actionType === 'overdue' ? '可选' : '请输入取消原因'"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <div class="meeting-resolution-action__footer">
          <el-button :disabled="actionSubmitting" @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确 定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-resolution-page__alert {
  margin-bottom: 12px;
}

.meeting-resolution-page__filter {
  margin-bottom: 12px;
}

.meeting-resolution-page__filter :deep(.el-form-item) {
  margin-bottom: 12px;
  margin-right: 12px;
}

.meeting-resolution-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-resolution-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-resolution-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-resolution-detail__text {
  white-space: pre-wrap;
  word-break: break-word;
}

.meeting-resolution-detail__footer,
.meeting-resolution-form__footer,
.meeting-resolution-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-resolution-form__tip,
.meeting-resolution-action__tip,
.meeting-resolution-tracking__tip {
  margin-bottom: 12px;
}

.meeting-resolution-tracking__list {
  min-height: 120px;
}

.meeting-resolution-tracking__card {
  margin-bottom: 12px;
}

.meeting-resolution-tracking__card-header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.meeting-resolution-tracking__meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.meeting-resolution-tracking__row {
  display: flex;
  gap: 6px;
  margin-bottom: 6px;
  font-size: 13px;
  line-height: 1.6;
}

.meeting-resolution-tracking__label {
  flex: 0 0 100px;
  color: var(--el-text-color-secondary);
}

.meeting-resolution-tracking__value {
  flex: 1;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
