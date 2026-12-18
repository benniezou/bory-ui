<script setup name="GadMeetingRoom" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeMeetingRoomStatus,
  createMeetingRoom,
  getMeetingRoom,
  listMeetingRoomStatusHistory,
  listMeetingRoomVersions,
  listMeetingRooms,
  updateMeetingRoom
} from '@/api/gad/meeting/room'
import {
  ROOM_LAYOUT_TYPE_OPTIONS,
  ROOM_OPEN_STATUS_OPTIONS,
  ROOM_STATUS_OPTIONS,
  ROOM_TYPE_OPTIONS,
  roomLayoutTypeLabel,
  roomOpenStatusLabel,
  roomOpenStatusTagType,
  roomStatusLabel,
  roomStatusTagType,
  roomTypeLabel,
  roomTypeTagType,
  type MeetingRoomStatusHistoryVO,
  type MeetingRoomUpsertPayload,
  type MeetingRoomVersionVO,
  type MeetingRoomVO
} from '@/types/gad/meeting/room'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议室档案列表页（菜单组件 gad/meeting/room/index）。
 *
 * - 列表按公司隔离，可按类型、开放状态、会议室状态、地点ID、关键字筛选；
 * - 新增/编辑维护基础档案与容量、布局、负责人；编码由系统发号；编辑携带 versionNo 乐观锁；
 * - 状态变更可同时调整会议室状态与开放状态（CLOSED 为终态），并必须填写变更原因；
 * - 版本记录与状态历史按会议室查看。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:room:list',
  query: 'gad:meeting:room:query',
  add: 'gad:meeting:room:add',
  edit: 'gad:meeting:room:edit',
  status: 'gad:meeting:room:status',
  version: 'gad:meeting:room:version'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<MeetingRoomVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  roomType: '',
  openStatus: '',
  roomStatus: '',
  locationId: '',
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
    const result = await listMeetingRooms({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      roomType: query.roomType || undefined,
      openStatus: query.openStatus || undefined,
      roomStatus: query.roomStatus || undefined,
      locationId: query.locationId.trim() || undefined,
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
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.roomType = ''
  query.openStatus = ''
  query.roomStatus = ''
  query.locationId = ''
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
const detailId = ref('')
const detail = ref<MeetingRoomVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  const companyId = companyKey.value
  if (detailId.value === '' || companyId === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingRoom(detailId.value, companyId)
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

async function openDetail(row: MeetingRoomVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看会议室详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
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

interface RoomFormModel {
  companyId: string
  roomName: string
  roomType: string
  locationId: string
  buildingName: string
  floorName: string
  roomArea: string
  capacity: number | undefined
  maxCapacity: number | undefined
  layoutType: string
  managerDeptId: string
  managerEmployeeId: string
  description: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')
const currentVersionNo = ref<number>(0)

const form = reactive<RoomFormModel>({
  companyId: '',
  roomName: '',
  roomType: 'STANDARD',
  locationId: '',
  buildingName: '',
  floorName: '',
  roomArea: '',
  capacity: 1,
  maxCapacity: 1,
  layoutType: '',
  managerDeptId: '',
  managerEmployeeId: '',
  description: '',
  changeReason: ''
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑会议室' : '新增会议室'))

const formRules: FormRules = {
  roomName: [
    { required: true, message: '请输入会议室名称', trigger: 'blur' },
    { max: 128, message: '会议室名称不能超过 128 个字符', trigger: 'blur' }
  ],
  roomType: [{ required: true, message: '请选择会议室类型', trigger: 'change' }],
  locationId: [
    { required: true, message: '请输入地点ID', trigger: 'blur' },
    { pattern: /^\d+$/, message: '地点ID必须为数字', trigger: 'blur' }
  ],
  buildingName: [{ max: 128, message: '建筑名称不能超过 128 个字符', trigger: 'blur' }],
  floorName: [{ max: 64, message: '楼层名称不能超过 64 个字符', trigger: 'blur' }],
  description: [{ max: 1000, message: '会议室说明不能超过 1000 个字符', trigger: 'blur' }],
  changeReason: [
    { required: true, message: '请输入变更原因', trigger: 'blur' },
    { max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }
  ]
}

function resetForm(): void {
  Object.assign(form, {
    companyId: companyKey.value,
    roomName: '',
    roomType: 'STANDARD',
    locationId: '',
    buildingName: '',
    floorName: '',
    roomArea: '',
    capacity: 1,
    maxCapacity: 1,
    layoutType: '',
    managerDeptId: '',
    managerEmployeeId: '',
    description: '',
    changeReason: ''
  })
  currentVersionNo.value = 0
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议室权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增会议室')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    void nextTick(() => formRef.value?.clearValidate())
  }
}

async function openEdit(row: MeetingRoomVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议室权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法编辑会议室')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  Object.assign(form, {
    companyId: companyKey.value,
    roomName: row.roomName ?? '',
    roomType: row.roomType ?? 'STANDARD',
    locationId: row.locationId ?? '',
    buildingName: row.buildingName ?? '',
    floorName: row.floorName ?? '',
    roomArea: row.roomArea ?? '',
    capacity: row.capacity ?? 1,
    maxCapacity: row.maxCapacity ?? row.capacity ?? 1,
    layoutType: row.layoutType ?? '',
    managerDeptId: row.managerDeptId ?? '',
    managerEmployeeId: row.managerEmployeeId ?? '',
    description: row.description ?? '',
    changeReason: ''
  })
  currentVersionNo.value = row.versionNo ?? 0
  formVisible.value = true
  await nextTick(() => formRef.value?.clearValidate())
}

function validateFormExtra(): boolean {
  const locationId = form.locationId.trim()
  if (!/^\d+$/.test(locationId)) {
    ElMessage.warning('地点ID必须为数字')
    return false
  }
  if (form.managerDeptId.trim() !== '' && !/^\d+$/.test(form.managerDeptId.trim())) {
    ElMessage.warning('管理部门ID必须为数字')
    return false
  }
  if (form.managerEmployeeId.trim() !== '' && !/^\d+$/.test(form.managerEmployeeId.trim())) {
    ElMessage.warning('管理责任人ID必须为数字')
    return false
  }
  if (form.roomArea.trim() !== '') {
    const area = Number(form.roomArea.trim())
    if (!Number.isFinite(area) || area < 0) {
      ElMessage.warning('会议室面积必须为不小于 0 的数字')
      return false
    }
  }
  if (form.capacity === undefined || !Number.isInteger(form.capacity) || form.capacity < 1) {
    ElMessage.warning('标准容纳人数必须为不小于 1 的整数')
    return false
  }
  if (form.maxCapacity !== undefined && form.maxCapacity !== null) {
    if (!Number.isInteger(form.maxCapacity) || form.maxCapacity < form.capacity) {
      ElMessage.warning('最大容纳人数必须为整数且不能小于标准容纳人数')
      return false
    }
  }
  return true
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
  if (!validateFormExtra()) return
  formSubmitting.value = true
  try {
    const payload: MeetingRoomUpsertPayload = {
      companyId: form.companyId,
      roomName: form.roomName.trim(),
      roomType: form.roomType,
      locationId: form.locationId.trim(),
      buildingName: form.buildingName.trim() || null,
      floorName: form.floorName.trim() || null,
      roomArea: form.roomArea.trim() === '' ? null : form.roomArea.trim(),
      capacity: form.capacity,
      maxCapacity: form.maxCapacity ?? null,
      layoutType: form.layoutType || null,
      managerDeptId: form.managerDeptId.trim() || null,
      managerEmployeeId: form.managerEmployeeId.trim() || null,
      description: form.description.trim() || null,
      changeReason: form.changeReason.trim() || null,
      versionNo: formMode.value === 'edit' ? currentVersionNo.value : null
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少会议室ID')
      await updateMeetingRoom(currentId.value, payload)
      ElMessage.success('会议室已更新')
    } else {
      await createMeetingRoom(payload)
      ElMessage.success('会议室已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态变更

interface StatusFormModel {
  roomStatus: string
  openStatus: string
  reason: string
}

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<MeetingRoomVO | null>(null)
const statusFormRef = ref<FormInstance>()
const statusForm = reactive<StatusFormModel>({
  roomStatus: '',
  openStatus: '',
  reason: ''
})

const statusRules: FormRules = {
  reason: [
    { required: true, message: '请输入变更原因', trigger: 'blur' },
    { max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }
  ]
}

const statusRoomOptions = computed(() =>
  ROOM_STATUS_OPTIONS.filter((item) => item.value !== (statusTarget.value?.roomStatus ?? ''))
)

const statusOpenOptions = computed(() =>
  ROOM_OPEN_STATUS_OPTIONS.filter((item) => item.value !== (statusTarget.value?.openStatus ?? ''))
)

function openStatusDialog(row: MeetingRoomVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更会议室状态的权限')
    return
  }
  statusTarget.value = row
  statusForm.roomStatus = ''
  statusForm.openStatus = ''
  statusForm.reason = ''
  statusVisible.value = true
  void nextTick(() => statusFormRef.value?.clearValidate())
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const target = statusTarget.value
  if (!target) return
  const instance = statusFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (statusForm.roomStatus === '' && statusForm.openStatus === '') {
    ElMessage.warning('至少需要指定一个目标状态（会议室状态或开放状态）')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息')
    return
  }
  statusSubmitting.value = true
  try {
    await changeMeetingRoomStatus(target.id, {
      companyId: companyKey.value,
      versionNo: target.versionNo ?? null,
      roomStatus: statusForm.roomStatus || null,
      openStatus: statusForm.openStatus || null,
      reason: statusForm.reason.trim(),
      changeReason: statusForm.reason.trim()
    })
    ElMessage.success('会议室状态已更新')
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 版本记录 / 状态历史

const versionVisible = ref(false)
const versionLoading = ref(false)
const versionRows = ref<MeetingRoomVersionVO[]>([])
const versionRoomId = ref('')
let versionRequestSeq = 0

async function openVersions(row: MeetingRoomVO): Promise<void> {
  if (!hasPermission(PERM.version)) {
    ElMessage.warning('当前用户没有查看会议室版本记录的权限')
    return
  }
  versionRoomId.value = row.id
  versionRows.value = []
  versionVisible.value = true
  const companyId = companyKey.value
  if (companyId === '') return
  const seq = versionRequestSeq + 1
  versionRequestSeq = seq
  versionLoading.value = true
  try {
    const result = await listMeetingRoomVersions(row.id, companyId)
    if (seq !== versionRequestSeq) return
    versionRows.value = result
  } catch (error) {
    if (seq !== versionRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === versionRequestSeq) versionLoading.value = false
  }
}

const historyVisible = ref(false)
const historyLoading = ref(false)
const historyRows = ref<MeetingRoomStatusHistoryVO[]>([])
const historyRoomId = ref('')
let historyRequestSeq = 0

async function openStatusHistory(row: MeetingRoomVO): Promise<void> {
  if (!hasPermission(PERM.version)) {
    ElMessage.warning('当前用户没有查看会议室状态历史的权限')
    return
  }
  historyRoomId.value = row.id
  historyRows.value = []
  historyVisible.value = true
  const companyId = companyKey.value
  if (companyId === '') return
  const seq = historyRequestSeq + 1
  historyRequestSeq = seq
  historyLoading.value = true
  try {
    const result = await listMeetingRoomStatusHistory(row.id, companyId)
    if (seq !== historyRequestSeq) return
    historyRows.value = result
  } catch (error) {
    if (seq !== historyRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === historyRequestSeq) historyLoading.value = false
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
  query.roomType = ''
  query.openStatus = ''
  query.roomStatus = ''
  query.locationId = ''
  query.keyword = ''
  formVisible.value = false
  statusVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  versionVisible.value = false
  versionRequestSeq += 1
  versionLoading.value = false
  versionRows.value = []
  historyVisible.value = false
  historyRequestSeq += 1
  historyLoading.value = false
  historyRows.value = []
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="meeting-room-page app-container">

    <el-card shadow="never" class="meeting-room-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议室类型">
          <el-select v-model="query.roomType" clearable placeholder="全部" style="width: 160px">
            <el-option
              v-for="item in ROOM_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="开放状态">
          <el-select v-model="query.openStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in ROOM_OPEN_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="会议室状态">
          <el-select v-model="query.roomStatus" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in ROOM_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="地点">
          <GadRefInput v-model="query.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点" style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="编码/名称"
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
        <div class="meeting-room-page__toolbar">
          <span class="meeting-room-page__title">会议室档案</span>
          <div class="meeting-room-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增会议室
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
        empty-text="暂无会议室档案"
      >
        <el-table-column label="会议室编码" prop="roomCode" min-width="130" show-overflow-tooltip />
        <el-table-column label="会议室名称" prop="roomName" min-width="170" show-overflow-tooltip />
        <el-table-column label="类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="roomTypeTagType(row.roomType)" size="small">
              {{ roomTypeLabel(row.roomType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="地点" prop="locationId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="建筑" prop="buildingName" min-width="110" show-overflow-tooltip />
        <el-table-column label="楼层" prop="floorName" width="90" show-overflow-tooltip />
        <el-table-column label="容量" width="110" align="center">
          <template #default="{ row }">
            {{ row.capacity ?? '—' }} / {{ row.maxCapacity ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="默认布局" width="120" align="center">
          <template #default="{ row }">
            {{ roomLayoutTypeLabel(row.layoutType) }}
          </template>
        </el-table-column>
        <el-table-column label="开放状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="roomOpenStatusTagType(row.openStatus)" size="small">
              {{ roomOpenStatusLabel(row.openStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="会议室状态" width="115" align="center">
          <template #default="{ row }">
            <el-tag :type="roomStatusTagType(row.roomStatus)" size="small">
              {{ roomStatusLabel(row.roomStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="版本" width="75" align="center">
          <template #default="{ row }">v{{ row.versionNo ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="270" fixed="right">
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
              v-if="hasPermission(PERM.status)"
              link
              type="warning"
              size="small"
              @click="openStatusDialog(row)"
            >
              状态变更
            </el-button>
            <el-button
              v-if="hasPermission(PERM.version)"
              link
              type="info"
              size="small"
              @click="openVersions(row)"
            >
              版本
            </el-button>
            <el-button
              v-if="hasPermission(PERM.version)"
              link
              type="info"
              size="small"
              @click="openStatusHistory(row)"
            >
              状态历史
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-room-page__pagination">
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
      title="会议室详情"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-room-page__detail">
        <template v-if="detail">
          <div class="meeting-room-page__detail-head">
            <h3 class="meeting-room-page__detail-name">{{ detail.roomName || '—' }}</h3>
            <el-tag :type="roomStatusTagType(detail.roomStatus)" size="small">
              {{ roomStatusLabel(detail.roomStatus) }}
            </el-tag>
            <el-tag :type="roomOpenStatusTagType(detail.openStatus)" size="small">
              {{ roomOpenStatusLabel(detail.openStatus) }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="会议室ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="会议室编码">{{ detail.roomCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="会议室类型">{{ roomTypeLabel(detail.roomType) }}</el-descriptions-item>
            <el-descriptions-item label="地点"><GadRefLabel kind="location" :value="detail.locationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="建筑名称">{{ detail.buildingName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="楼层名称">{{ detail.floorName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="会议室面积">{{ detail.roomArea ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="标准容纳人数">{{ detail.capacity ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="最大容纳人数">{{ detail.maxCapacity ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="默认布局类型">{{ roomLayoutTypeLabel(detail.layoutType) }}</el-descriptions-item>
            <el-descriptions-item label="版本号">v{{ detail.versionNo ?? 0 }}</el-descriptions-item>
            <el-descriptions-item label="管理部门"><GadRefLabel kind="department" :value="detail.managerDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="管理责任人"><GadRefLabel kind="employee" :value="detail.managerEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
            <el-descriptions-item label="会议室说明" :span="2">
              {{ detail.description || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="会议室不存在" />
      </div>
      <template #footer>
        <div class="meeting-room-page__drawer-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer
      v-model="formVisible"
      :title="formTitle"
      size="700px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div v-loading="formLoading" class="meeting-room-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-room-page__form-alert"
          title="会议室编码由系统自动生成；新增后初始为「开放 / 可用」；编辑必须填写变更原因并携带版本号做乐观锁校验。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="120px">
          <el-form-item label="会议室名称" prop="roomName">
            <el-input v-model="form.roomName" maxlength="128" placeholder="请输入会议室名称" />
          </el-form-item>
          <el-form-item label="会议室类型" prop="roomType">
            <el-select v-model="form.roomType" style="width: 240px">
              <el-option
                v-for="item in ROOM_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="地点" prop="locationId">
            <GadRefInput v-model="form.locationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点" style="width: 240px" />
          </el-form-item>
          <el-form-item label="建筑名称" prop="buildingName">
            <el-input v-model="form.buildingName" maxlength="128" placeholder="选填" />
          </el-form-item>
          <el-form-item label="楼层名称" prop="floorName">
            <el-input v-model="form.floorName" maxlength="64" placeholder="选填" style="width: 240px" />
          </el-form-item>
          <el-form-item label="会议室面积">
            <el-input v-model="form.roomArea" maxlength="16" placeholder="选填，平方米，≥0" style="width: 200px" />
          </el-form-item>
          <el-form-item label="标准容纳人数" required>
            <el-input-number
              v-model="form.capacity"
              :min="1"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="最大容纳人数">
            <el-input-number
              v-model="form.maxCapacity"
              :min="1"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 180px"
            />
            <p class="meeting-room-page__hint">最大容纳人数不能小于标准容纳人数。</p>
          </el-form-item>
          <el-form-item label="默认布局类型">
            <el-select v-model="form.layoutType" clearable placeholder="选填" style="width: 240px">
              <el-option
                v-for="item in ROOM_LAYOUT_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="管理部门">
            <GadRefInput v-model="form.managerDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择管理部门" style="width: 240px" />
          </el-form-item>
          <el-form-item label="管理责任人">
            <GadRefInput v-model="form.managerEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择管理责任人" style="width: 240px" />
          </el-form-item>
          <el-form-item label="会议室说明" prop="description">
            <el-input
              v-model="form.description"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
          <el-form-item v-if="formMode === 'edit'" label="变更原因" prop="changeReason">
            <el-input
              v-model="form.changeReason"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="必填，说明本次修改原因"
            />
          </el-form-item>
          <el-form-item v-if="formMode === 'edit'" label="当前版本">
            <el-input :model-value="`v${currentVersionNo}`" disabled style="width: 120px" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="meeting-room-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增会议室' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="statusVisible"
      title="会议室状态变更"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
    >
      <template v-if="statusTarget">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-room-page__form-alert"
          :title="`当前状态：会议室 ${roomStatusLabel(statusTarget.roomStatus)}，开放状态 ${roomOpenStatusLabel(statusTarget.openStatus)}；CLOSED 为终态，其余会议室状态可互相流转。`"
        />
        <el-form ref="statusFormRef" :model="statusForm" :rules="statusRules" label-width="110px">
          <el-form-item label="目标会议室状态">
            <el-select
              v-model="statusForm.roomStatus"
              clearable
              placeholder="不调整则留空"
              style="width: 240px"
              :disabled="statusTarget.roomStatus === 'CLOSED'"
            >
              <el-option
                v-for="item in statusRoomOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="目标开放状态">
            <el-select v-model="statusForm.openStatus" clearable placeholder="不调整则留空" style="width: 240px">
              <el-option
                v-for="item in statusOpenOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="变更原因" prop="reason">
            <el-input
              v-model="statusForm.reason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="必填"
            />
          </el-form-item>
        </el-form>
      </template>
      <template #footer>
        <div class="meeting-room-page__drawer-footer">
          <el-button @click="statusVisible = false">取 消</el-button>
          <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认变更</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="versionVisible" title="会议室版本记录" width="900px" append-to-body>
      <el-table v-loading="versionLoading" :data="versionRows" border stripe row-key="id" empty-text="暂无版本记录">
        <el-table-column label="版本号" width="80" align="center">
          <template #default="{ row }">v{{ row.versionNo ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="变更原因" prop="changeReason" min-width="160" show-overflow-tooltip />
        <el-table-column label="操作人" prop="operatorId" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.operatorId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="操作时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.operatedAt) }}</template>
        </el-table-column>
        <el-table-column label="变更前快照" min-width="220">
          <template #default="{ row }">
            <el-popover placement="left" :width="420" trigger="click">
              <template #reference>
                <el-button link type="primary" size="small">查看</el-button>
              </template>
              <pre class="meeting-room-page__snapshot">{{ row.beforeSnapshot || '（空）' }}</pre>
            </el-popover>
          </template>
        </el-table-column>
        <el-table-column label="变更后快照" min-width="220">
          <template #default="{ row }">
            <el-popover placement="left" :width="420" trigger="click">
              <template #reference>
                <el-button link type="primary" size="small">查看</el-button>
              </template>
              <pre class="meeting-room-page__snapshot">{{ row.afterSnapshot || '（空）' }}</pre>
            </el-popover>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <div class="meeting-room-page__drawer-footer">
          <el-button @click="versionVisible = false">关 闭</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="historyVisible" title="会议室状态历史" width="860px" append-to-body>
      <el-table v-loading="historyLoading" :data="historyRows" border stripe row-key="id" empty-text="暂无状态历史">
        <el-table-column label="变更前状态" prop="beforeStatus" width="130" show-overflow-tooltip />
        <el-table-column label="变更后状态" prop="afterStatus" width="130" show-overflow-tooltip />
        <el-table-column label="原因" prop="reason" min-width="180" show-overflow-tooltip />
        <el-table-column label="来源类型" prop="sourceType" width="120" show-overflow-tooltip />
        <el-table-column label="操作人" prop="operatorId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.operatorId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="操作时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.operatedAt) }}</template>
        </el-table-column>
      </el-table>
      <template #footer>
        <div class="meeting-room-page__drawer-footer">
          <el-button @click="historyVisible = false">关 闭</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-room-page__alert {
  margin-bottom: 12px;
}

.meeting-room-page__filter {
  margin-bottom: 12px;
}

.meeting-room-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.meeting-room-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-room-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-room-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.meeting-room-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-room-page__detail {
  min-height: 160px;
}

.meeting-room-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.meeting-room-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.meeting-room-page__form-alert {
  margin-bottom: 12px;
}

.meeting-room-page__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.meeting-room-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-room-page__snapshot {
  margin: 0;
  max-height: 280px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
