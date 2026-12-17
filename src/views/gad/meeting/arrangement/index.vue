<script setup name="GadMeetingArrangement" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance } from 'element-plus'

import {
  confirmMeetingArrangement,
  createMeetingArrangement,
  getMeetingArrangement,
  listMeetingArrangements,
  rejectMeetingArrangement,
  updateMeetingArrangement
} from '@/api/gad/meeting/arrangement'
import {
  ARRANGEMENT_CONFIRMABLE_STATUSES,
  ARRANGEMENT_CONFIRM_STATUS_OPTIONS,
  ARRANGEMENT_EDITABLE_STATUSES,
  ARRANGEMENT_REJECTABLE_STATUSES,
  ARRANGEMENT_SOURCE_APPLICATION_STATUSES,
  ARRANGEMENT_SOURCE_BOOKING_STATUSES,
  ARRANGEMENT_TYPE_OPTIONS,
  arrangementConfirmStatusLabel,
  arrangementConfirmStatusTagType,
  arrangementRoomStatusLabel,
  arrangementRoomStatusTagType,
  arrangementTypeLabel,
  arrangementTypeTagType,
  type ArrangementType,
  type MeetingArrangementActionPayload,
  type MeetingArrangementRoomVO,
  type MeetingArrangementVO
} from '@/types/gad/meeting/arrangement'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议安排页（菜单组件 gad/meeting/arrangement/index）。
 *
 * - 列表（安排类型/确认状态/来源申请/来源预约/关键字筛选）、详情（含安排会议室明细）、新增、编辑（仅 PENDING）；
 * - 来源规则：APPLICATION 必填申请且不可填预约；BOOKING 必填预约且不可填申请；ADJUSTMENT 必须且仅能填一个；
 * - 动作：确认/驳回（仅 PENDING，确认人/驳回人不得为安排人或申请人）；
 * - 安排单号由后端发号不可指定，安排人取当前登录人。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:arrangement:list',
  query: 'gad:meeting:arrangement:query',
  add: 'gad:meeting:arrangement:add',
  edit: 'gad:meeting:arrangement:edit',
  confirm: 'gad:meeting:arrangement:confirm',
  reject: 'gad:meeting:arrangement:reject'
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
const rows = ref<MeetingArrangementVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  arrangementType: '',
  confirmStatus: '',
  applicationId: '',
  bookingId: '',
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
    const result = await listMeetingArrangements({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      arrangementType: query.arrangementType || undefined,
      confirmStatus: query.confirmStatus || undefined,
      applicationId: query.applicationId.trim() || undefined,
      bookingId: query.bookingId.trim() || undefined,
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
  if (query.applicationId.trim() !== '' && !/^\d+$/.test(query.applicationId.trim())) {
    ElMessage.warning('会议申请ID必须为数字')
    return
  }
  if (query.bookingId.trim() !== '' && !/^\d+$/.test(query.bookingId.trim())) {
    ElMessage.warning('会议预约ID必须为数字')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.arrangementType = ''
  query.confirmStatus = ''
  query.applicationId = ''
  query.bookingId = ''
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
const detail = ref<MeetingArrangementVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingArrangementVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看会议安排详情的权限')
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
    const result = await getMeetingArrangement(row.id, companyId)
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

interface ArrangementRoomFormRow {
  key: number
  roomId: string
  layoutId: string
  startAt: string
  endAt: string
}

interface ArrangementFormModel {
  arrangementType: ArrangementType
  applicationId: string
  bookingId: string
  remark: string
  rooms: ArrangementRoomFormRow[]
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')
let roomRowSeed = 0

const form = reactive<ArrangementFormModel>({
  arrangementType: 'APPLICATION',
  applicationId: '',
  bookingId: '',
  remark: '',
  rooms: []
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑会议安排' : '新增会议安排'))

function createRoomRow(source?: MeetingArrangementRoomVO): ArrangementRoomFormRow {
  roomRowSeed += 1
  return {
    key: roomRowSeed,
    roomId: source?.roomId ?? '',
    layoutId: source?.layoutId ?? '',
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
    arrangementType: 'APPLICATION' as ArrangementType,
    applicationId: '',
    bookingId: '',
    remark: '',
    rooms: []
  })
}

function fillForm(data: MeetingArrangementVO): void {
  const rooms = Array.isArray(data.rooms) ? data.rooms : []
  Object.assign(form, {
    arrangementType: (data.arrangementType ?? 'APPLICATION') as ArrangementType,
    applicationId: data.applicationId ?? '',
    bookingId: data.bookingId ?? '',
    remark: data.remark ?? '',
    rooms: rooms.map((item: MeetingArrangementRoomVO) => createRoomRow(item))
  })
}

function handleArrangementTypeChange(): void {
  if (form.arrangementType === 'APPLICATION') {
    form.bookingId = ''
  } else if (form.arrangementType === 'BOOKING') {
    form.applicationId = ''
  }
}

function handleApplicationIdInput(value: string): void {
  if (form.arrangementType === 'ADJUSTMENT' && value.trim() !== '') {
    form.bookingId = ''
  }
}

function handleBookingIdInput(value: string): void {
  if (form.arrangementType === 'ADJUSTMENT' && value.trim() !== '') {
    form.applicationId = ''
  }
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议安排权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增会议安排')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.rooms.push(createRoomRow())
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function openEdit(row: MeetingArrangementVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议安排权限')
    return
  }
  if (!inStatusList(row.confirmStatus, ARRANGEMENT_EDITABLE_STATUSES)) {
    ElMessage.warning('仅待确认的会议安排允许编辑')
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
    const data = await getMeetingArrangement(row.id, companyId)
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

function validateRoomRows(): string {
  if (form.rooms.length === 0) {
    return '安排会议室明细不能为空，请至少添加一条会议室明细'
  }
  const seen = new Set<string>()
  for (let index = 0; index < form.rooms.length; index += 1) {
    const row = form.rooms[index]
    if (!row) continue
    const prefix = `第 ${index + 1} 条安排会议室明细`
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
    const startAt = row.startAt.trim()
    const endAt = row.endAt.trim()
    if (startAt === '' || endAt === '') {
      return `${prefix}：请填写使用开始时间与使用结束时间`
    }
    if (startAt >= endAt) {
      return `${prefix}：使用开始时间必须早于使用结束时间`
    }
    const duplicateKey = `${roomId}|${startAt}`
    if (seen.has(duplicateKey)) {
      return `${prefix}：同一会议室内存在重复时段的安排明细`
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
  const applicationId = form.applicationId.trim()
  const bookingId = form.bookingId.trim()
  if (applicationId !== '' && !/^\d+$/.test(applicationId)) {
    ElMessage.warning('会议申请ID必须为数字')
    return
  }
  if (bookingId !== '' && !/^\d+$/.test(bookingId)) {
    ElMessage.warning('会议预约ID必须为数字')
    return
  }
  if (form.arrangementType === 'APPLICATION') {
    if (applicationId === '') {
      ElMessage.warning('安排类型为申请安排时必须填写会议申请ID')
      return
    }
    if (bookingId !== '') {
      ElMessage.warning('安排类型为申请安排时不允许关联会议预约')
      return
    }
  } else if (form.arrangementType === 'BOOKING') {
    if (bookingId === '') {
      ElMessage.warning('安排类型为预约安排时必须填写会议预约ID')
      return
    }
    if (applicationId !== '') {
      ElMessage.warning('安排类型为预约安排时不允许关联会议申请')
      return
    }
  } else if ((applicationId === '') === (bookingId === '')) {
    ElMessage.warning('安排类型为调整安排时必须且仅能填写一个来源单据（会议申请或会议预约）')
    return
  }
  if (form.remark.trim().length > 1000) {
    ElMessage.warning('安排说明不能超过 1000 个字符')
    return
  }
  const roomError = validateRoomRows()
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
      arrangementType: form.arrangementType,
      applicationId: applicationId || null,
      bookingId: bookingId || null,
      remark: form.remark.trim() || null,
      rooms: form.rooms.map((row: ArrangementRoomFormRow) => ({
        roomId: row.roomId.trim(),
        layoutId: row.layoutId.trim() || null,
        startAt: row.startAt.trim(),
        endAt: row.endAt.trim()
      }))
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少会议安排ID')
      await updateMeetingArrangement(currentId.value, payload)
      ElMessage.success('会议安排已更新')
    } else {
      await createMeetingArrangement(payload)
      ElMessage.success('会议安排已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 确认 / 驳回

type ActionMode = 'confirm' | 'reject'

const actionVisible = ref(false)
const actionMode = ref<ActionMode>('confirm')
const actionSubmitting = ref(false)
const actionTarget = ref<MeetingArrangementVO | null>(null)

const actionForm = reactive({
  reason: '',
  remark: '',
  attachmentRelationId: ''
})

const actionTitle = computed(() => (actionMode.value === 'confirm' ? '确认会议安排' : '驳回会议安排'))

const actionReasonLabel = computed(() => (actionMode.value === 'confirm' ? '确认说明' : '驳回说明'))

function openAction(row: MeetingArrangementVO, mode: ActionMode): void {
  if (mode === 'confirm') {
    if (!hasPermission(PERM.confirm)) {
      ElMessage.warning('当前用户没有确认会议安排权限')
      return
    }
    if (!inStatusList(row.confirmStatus, ARRANGEMENT_CONFIRMABLE_STATUSES)) {
      ElMessage.warning('仅待确认的会议安排允许确认')
      return
    }
  } else {
    if (!hasPermission(PERM.reject)) {
      ElMessage.warning('当前用户没有驳回会议安排权限')
      return
    }
    if (!inStatusList(row.confirmStatus, ARRANGEMENT_REJECTABLE_STATUSES)) {
      ElMessage.warning('仅待确认的会议安排允许驳回')
      return
    }
  }
  actionMode.value = mode
  actionTarget.value = row
  Object.assign(actionForm, {
    reason: '',
    remark: '',
    attachmentRelationId: ''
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
  const remark = actionForm.remark.trim()
  if (remark.length > 1000) {
    ElMessage.warning('备注不能超过 1000 个字符')
    return
  }
  const attachmentRelationId = actionForm.attachmentRelationId.trim()
  if (attachmentRelationId !== '' && !/^\d+$/.test(attachmentRelationId)) {
    ElMessage.warning('审核附件关系ID必须为数字')
    return
  }
  actionSubmitting.value = true
  try {
    const payload: MeetingArrangementActionPayload = {
      companyId,
      reason: reason || null,
      changeReason: reason || null,
      remark: remark || null,
      attachmentRelationId: attachmentRelationId || null
    }
    if (actionMode.value === 'confirm') {
      await confirmMeetingArrangement(target.id, payload)
      ElMessage.success('会议安排已确认')
    } else {
      await rejectMeetingArrangement(target.id, payload)
      ElMessage.success('会议安排已驳回')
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
  query.arrangementType = ''
  query.confirmStatus = ''
  query.applicationId = ''
  query.bookingId = ''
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
  <div class="arrangement-page app-container">

    <el-card shadow="never" class="arrangement-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="安排类型">
          <el-select v-model="query.arrangementType" clearable placeholder="全部" style="width: 115px">
            <el-option
              v-for="item in ARRANGEMENT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="确认状态">
          <el-select v-model="query.confirmStatus" clearable placeholder="全部" style="width: 105px">
            <el-option
              v-for="item in ARRANGEMENT_CONFIRM_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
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
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="255"
            placeholder="安排单号/备注"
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
        <div class="arrangement-page__toolbar">
          <span class="arrangement-page__title">会议安排</span>
          <div class="arrangement-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增安排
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
        empty-text="暂无会议安排"
      >
        <el-table-column label="安排单号" prop="arrangementNo" width="155" show-overflow-tooltip />
        <el-table-column label="安排类型" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="arrangementTypeTagType(row.arrangementType)" size="small">
              {{ arrangementTypeLabel(row.arrangementType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="确认状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="arrangementConfirmStatusTagType(row.confirmStatus)" size="small">
              {{ arrangementConfirmStatusLabel(row.confirmStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="来源申请ID" width="105" show-overflow-tooltip>
          <template #default="{ row }">{{ row.applicationId || '—' }}</template>
        </el-table-column>
        <el-table-column label="来源预约ID" width="105" show-overflow-tooltip>
          <template #default="{ row }">{{ row.bookingId || '—' }}</template>
        </el-table-column>
        <el-table-column label="安排人" prop="arrangedBy" width="95" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.arrangedBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="安排时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.arrangedAt) }}</template>
        </el-table-column>
        <el-table-column label="确认人" width="95" show-overflow-tooltip>
          <template #default="{ row }"><GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" /></template>
        </el-table-column>
        <el-table-column label="确认时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.confirmedAt) }}</template>
        </el-table-column>
        <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.remark || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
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
              v-if="hasPermission(PERM.edit) && inStatusList(row.confirmStatus, ARRANGEMENT_EDITABLE_STATUSES)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && inStatusList(row.confirmStatus, ARRANGEMENT_CONFIRMABLE_STATUSES)"
              link
              type="success"
              size="small"
              @click="openAction(row, 'confirm')"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reject) && inStatusList(row.confirmStatus, ARRANGEMENT_REJECTABLE_STATUSES)"
              link
              type="danger"
              size="small"
              @click="openAction(row, 'reject')"
            >
              驳回
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="arrangement-page__pagination">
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
      title="会议安排详情"
      size="740px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="arrangement-page__detail">
        <template v-if="detail">
          <div class="arrangement-page__detail-head">
            <h3 class="arrangement-page__detail-name">{{ detail.arrangementNo || '—' }}</h3>
            <el-tag :type="arrangementConfirmStatusTagType(detail.confirmStatus)" size="small">
              {{ arrangementConfirmStatusLabel(detail.confirmStatus) }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="安排ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="安排单号">{{ detail.arrangementNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="安排类型">{{ arrangementTypeLabel(detail.arrangementType) }}</el-descriptions-item>
            <el-descriptions-item label="确认状态">{{ arrangementConfirmStatusLabel(detail.confirmStatus) }}</el-descriptions-item>
            <el-descriptions-item label="来源申请ID">{{ detail.applicationId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="来源预约ID">{{ detail.bookingId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="安排人"><GadRefLabel kind="person" :value="detail.arrangedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="安排时间">{{ formatDateTime(detail.arrangedAt) }}</el-descriptions-item>
            <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="备注">{{ detail.remark || '—' }}</el-descriptions-item>
          </el-descriptions>

          <h4 class="arrangement-page__section-title">安排会议室明细</h4>
          <el-table :data="detail.rooms ?? []" border size="small" empty-text="暂无安排会议室明细">
            <el-table-column label="会议室ID" prop="roomId" width="100" show-overflow-tooltip />
            <el-table-column label="布局ID" width="85" show-overflow-tooltip>
              <template #default="{ row }">{{ row.layoutId || '—' }}</template>
            </el-table-column>
            <el-table-column label="开始时间" width="155">
              <template #default="{ row }">{{ formatDateTime(row.startAt) }}</template>
            </el-table-column>
            <el-table-column label="结束时间" width="155">
              <template #default="{ row }">{{ formatDateTime(row.endAt) }}</template>
            </el-table-column>
            <el-table-column label="容量快照" width="85" align="center">
              <template #default="{ row }">{{ row.capacitySnapshot ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="地点快照" min-width="120" show-overflow-tooltip>
              <template #default="{ row }">{{ row.locationSnapshot || '—' }}</template>
            </el-table-column>
            <el-table-column label="状态" width="85" align="center">
              <template #default="{ row }">
                <el-tag :type="arrangementRoomStatusTagType(row.status)" size="small">
                  {{ arrangementRoomStatusLabel(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="会议安排不存在" />
      </div>
      <template #footer>
        <div class="arrangement-page__drawer-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer
      v-model="formVisible"
      :title="formTitle"
      size="800px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div v-loading="formLoading" class="arrangement-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="arrangement-page__form-alert"
          title="安排单号由系统自动发放不可指定，安排人取当前登录人；仅待确认（PENDING）可编辑；来源申请须为已通过/已安排，来源预约须为已提交/已确认；会议室明细至少一条，保存时整单替换。"
        />
        <el-alert
          v-if="form.arrangementType === 'ADJUSTMENT'"
          type="warning"
          :closable="false"
          show-icon
          class="arrangement-page__form-alert"
          :title="`调整安排必须且仅能关联一个来源单据：来源申请须为 ${ARRANGEMENT_SOURCE_APPLICATION_STATUSES.join('/')}，来源预约须为 ${ARRANGEMENT_SOURCE_BOOKING_STATUSES.join('/')}`"
        />
        <el-form ref="formRef" :model="form" label-width="120px">
          <el-form-item label="安排类型" required>
            <el-select
              v-model="form.arrangementType"
              placeholder="请选择"
              style="width: 200px"
              @change="handleArrangementTypeChange"
            >
              <el-option
                v-for="item in ARRANGEMENT_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item
            v-if="form.arrangementType === 'APPLICATION' || form.arrangementType === 'ADJUSTMENT'"
            label="来源申请ID"
            :required="form.arrangementType === 'APPLICATION'"
          >
            <el-input
              v-model="form.applicationId"
              maxlength="19"
              :placeholder="form.arrangementType === 'APPLICATION' ? '必填，数字ID' : '选填，与来源预约ID二选一'"
              @input="handleApplicationIdInput"
            />
          </el-form-item>
          <el-form-item
            v-if="form.arrangementType === 'BOOKING' || form.arrangementType === 'ADJUSTMENT'"
            label="来源预约ID"
            :required="form.arrangementType === 'BOOKING'"
          >
            <el-input
              v-model="form.bookingId"
              maxlength="19"
              :placeholder="form.arrangementType === 'BOOKING' ? '必填，数字ID' : '选填，与来源申请ID二选一'"
              @input="handleBookingIdInput"
            />
          </el-form-item>
          <el-form-item label="安排说明">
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

        <div class="arrangement-page__rooms">
          <div class="arrangement-page__rooms-head">
            <span class="arrangement-page__section-title">安排会议室明细</span>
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
            class="arrangement-page__room-row"
          >
            <div class="arrangement-page__room-row-head">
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
                  <el-form-item label="开始时间" required>
                    <el-date-picker
                      v-model="room.startAt"
                      type="datetime"
                      value-format="YYYY-MM-DD HH:mm:ss"
                      placeholder="请选择使用开始时间"
                      style="width: 100%"
                    />
                  </el-form-item>
                </el-col>
                <el-col :span="12">
                  <el-form-item label="结束时间" required>
                    <el-date-picker
                      v-model="room.endAt"
                      type="datetime"
                      value-format="YYYY-MM-DD HH:mm:ss"
                      placeholder="请选择使用结束时间"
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
        <div class="arrangement-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增安排' }}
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
          class="arrangement-page__form-alert"
          :title="`安排：${actionTarget.arrangementNo || ''}（${arrangementTypeLabel(actionTarget.arrangementType)}）；当前确认状态：${arrangementConfirmStatusLabel(actionTarget.confirmStatus)}`"
        />
        <el-form label-width="110px">
          <el-form-item :label="actionReasonLabel">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              :placeholder="actionMode === 'confirm' ? '选填，不填使用默认说明“安排确认”' : '选填，不填使用默认说明“安排驳回”'"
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
          <el-form-item label="附件关系ID">
            <el-input v-model="actionForm.attachmentRelationId" maxlength="19" placeholder="选填，数字ID" />
          </el-form-item>
        </el-form>
      </template>
      <template #footer>
        <div class="arrangement-page__drawer-footer">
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
.arrangement-page {
  padding: 12px;
}

.arrangement-page__alert {
  margin-bottom: 12px;
}

.arrangement-page__filter {
  margin-bottom: 12px;
}

.arrangement-page__filter :deep(.el-form-item) {
  margin-bottom: 6px;
}

.arrangement-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.arrangement-page__title {
  font-size: 15px;
  font-weight: 600;
}

.arrangement-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.arrangement-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.arrangement-page__detail {
  min-height: 160px;
}

.arrangement-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.arrangement-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.arrangement-page__section-title {
  margin: 14px 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.arrangement-page__form-alert {
  margin-bottom: 12px;
}

.arrangement-page__rooms {
  margin-top: 6px;
}

.arrangement-page__rooms-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 0 8px;
}

.arrangement-page__room-row {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  padding: 8px 12px 2px;
  margin-bottom: 10px;
}

.arrangement-page__room-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
}

.arrangement-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
