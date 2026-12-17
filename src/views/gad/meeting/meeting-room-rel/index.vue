<script setup name="GadMeetingMeetingRoomRel" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  createMeetingRoomRel,
  getMeetingRoomRel,
  listMeetingRoomRels,
  removeMeetingRoomRel,
  updateMeetingRoomRel
} from '@/api/gad/meeting/meeting-room-rel'
import { listMeetingInfos } from '@/api/gad/meeting/info'
import { listMeetingRooms } from '@/api/gad/meeting/room'
import {
  ROOM_USAGE_TYPE_OPTIONS,
  roomUsageTypeLabel,
  roomUsageTypeTagType,
  type MeetingRoomRelVO
} from '@/types/gad/meeting/meeting-room-rel'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议会议室关联页（菜单组件 gad/meeting/meeting-room-rel/index）。
 *
 * - `GET /list` 返回非分页数组且必须指定会议ID，未选择会议时不发请求；
 * - 覆盖列表、详情、新增、编辑、移除；
 * - 会议处于已取消/已完成状态时后端拒绝维护关联，新增/编辑/移除会展示后端校验错误。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:meeting-room-rel:list',
  query: 'gad:meeting:meeting-room-rel:query',
  add: 'gad:meeting:meeting-room-rel:add',
  edit: 'gad:meeting:meeting-room-rel:edit',
  remove: 'gad:meeting:meeting-room-rel:remove'
} as const

const LOCKED_MEETING_STATUSES: string[] = ['CANCELLED', 'COMPLETED']

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

// ---------------------------------------------------------------- 会议/会议室选项

interface MeetingOption {
  id: string
  label: string
  status: string
}

const meetingOptions = ref<MeetingOption[]>([])
const roomOptions = ref<Array<{ id: string; label: string }>>([])
let optionsRequestSeq = 0

async function loadMeetingOptions(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    meetingOptions.value = []
    return
  }
  const seq = optionsRequestSeq + 1
  optionsRequestSeq = seq
  try {
    const result = await listMeetingInfos({ companyId, pageNum: 1, pageSize: 200 })
    if (seq !== optionsRequestSeq) return
    meetingOptions.value = result.rows.map((item) => ({
      id: item.id,
      label: `${item.meetingNo ?? ''} ${item.meetingSubject ?? ''}`.trim() || item.id,
      status: item.status ?? ''
    }))
  } catch {
    if (seq !== optionsRequestSeq) return
    meetingOptions.value = []
  }
}

async function loadRoomOptions(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    roomOptions.value = []
    return
  }
  try {
    const result = await listMeetingRooms({ companyId, pageNum: 1, pageSize: 200 })
    roomOptions.value = result.rows.map((item) => ({
      id: item.id,
      label: `${item.roomCode ?? ''} ${item.roomName ?? ''}`.trim() || item.id
    }))
  } catch {
    roomOptions.value = []
  }
}

function meetingLabel(meetingId?: string | null): string {
  if (!meetingId) return '—'
  const found = meetingOptions.value.find((item: MeetingOption) => item.id === meetingId)
  return found ? found.label : meetingId
}

function roomLabel(roomId?: string | null): string {
  if (!roomId) return '—'
  const found = roomOptions.value.find((item: { id: string; label: string }) => item.id === roomId)
  return found ? found.label : roomId
}

const selectedMeetingStatus = computed(() => {
  const meetingId = query.meetingId.trim()
  if (meetingId === '') return ''
  return meetingOptions.value.find((item: MeetingOption) => item.id === meetingId)?.status ?? ''
})

const selectedMeetingLocked = computed(
  () => selectedMeetingStatus.value !== '' && LOCKED_MEETING_STATUSES.includes(selectedMeetingStatus.value)
)

// ---------------------------------------------------------------- 列表（非分页）

const loading = ref(false)
const rows = ref<MeetingRoomRelVO[]>([])

const query = reactive({
  meetingId: '',
  roomId: '',
  usageType: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    rows.value = []
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    return
  }
  const meetingId = query.meetingId.trim()
  if (meetingId === '') {
    rows.value = []
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingRoomRels({
      companyId,
      meetingId,
      roomId: query.roomId.trim() || undefined,
      usageType: query.usageType || undefined
    })
    if (seq !== listRequestSeq) return
    rows.value = result
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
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
  void getList()
}

function resetQuery(): void {
  query.meetingId = ''
  query.roomId = ''
  query.usageType = ''
  rows.value = []
  listRequestSeq += 1
  loading.value = false
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<MeetingRoomRelVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingRoomRelVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看会议会议室关联详情的权限')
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
    const result = await getMeetingRoomRel(row.id, companyId)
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

interface RoomRelFormModel {
  meetingId: string
  roomId: string
  layoutId: string
  usageType: string
  startAt: string
  endAt: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')

const form = reactive<RoomRelFormModel>({
  meetingId: '',
  roomId: '',
  layoutId: '',
  usageType: 'MAIN',
  startAt: '',
  endAt: ''
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑会议室关联' : '新增会议室关联'))

const formRules: FormRules = {
  meetingId: [{ required: true, message: '请选择会议', trigger: 'change' }],
  roomId: [{ required: true, message: '请选择会议室', trigger: 'change' }],
  usageType: [{ required: true, message: '请选择使用类型', trigger: 'change' }]
}

function resetForm(): void {
  Object.assign(form, {
    meetingId: '',
    roomId: '',
    layoutId: '',
    usageType: 'MAIN',
    startAt: '',
    endAt: ''
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议室关联权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增会议室关联')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.meetingId = query.meetingId.trim()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function openEdit(row: MeetingRoomRelVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议室关联权限')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  Object.assign(form, {
    meetingId: row.meetingId ?? '',
    roomId: row.roomId ?? '',
    layoutId: row.layoutId ?? '',
    usageType: row.usageType ?? 'MAIN',
    startAt: row.startAt ?? '',
    endAt: row.endAt ?? ''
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
  if (!/^\d+$/.test(form.roomId.trim())) {
    ElMessage.warning('请选择有效的会议室')
    return
  }
  const layoutId = form.layoutId.trim()
  if (layoutId !== '' && !/^\d+$/.test(layoutId)) {
    ElMessage.warning('布局ID必须为数字')
    return
  }
  const startAt = form.startAt.trim()
  const endAt = form.endAt.trim()
  if (startAt === '' || endAt === '') {
    ElMessage.warning('请填写开始时间与结束时间')
    return
  }
  if (startAt >= endAt) {
    ElMessage.warning('开始时间必须早于结束时间')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') {
    ElMessage.warning('缺少公司上下文')
    return
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId,
      meetingId: form.meetingId.trim(),
      roomId: form.roomId.trim(),
      layoutId: layoutId === '' ? null : layoutId,
      usageType: form.usageType,
      startAt,
      endAt
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少会议室关联ID')
      await updateMeetingRoomRel(currentId.value, payload)
      ElMessage.success('会议室关联已更新')
    } else {
      await createMeetingRoomRel(payload)
      ElMessage.success('会议室关联已创建')
    }
    formVisible.value = false
    if (query.meetingId.trim() !== '') {
      void getList()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 移除

async function handleRemove(row: MeetingRoomRelVO): Promise<void> {
  if (!hasPermission(PERM.remove)) {
    ElMessage.warning('当前用户没有移除会议室关联权限')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  try {
    await ElMessageBox.confirm(
      `确认移除会议室 ${row.roomNameSnapshot || roomLabel(row.roomId)} 的关联吗？`,
      '移除确认',
      { type: 'warning', confirmButtonText: '确认移除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await removeMeetingRoomRel(row.id, companyId)
    ElMessage.success('会议室关联已移除')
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
  query.meetingId = ''
  query.roomId = ''
  query.usageType = ''

  optionsRequestSeq += 1
  meetingOptions.value = []
  roomOptions.value = []

  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null

  formVisible.value = false

  void loadMeetingOptions()
  void loadRoomOptions()
})

onMounted(() => {
  void loadMeetingOptions()
  void loadRoomOptions()
})
</script>

<template>
  <div class="meeting-rel-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-rel-page__alert"
      title="当前未解析到公司上下文，无法加载或维护会议会议室关联。"
    />

    <el-card shadow="never" class="meeting-rel-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议" required>
          <el-select
            v-model="query.meetingId"
            clearable
            filterable
            allow-create
            default-first-option
            placeholder="请选择会议（必选）"
            style="width: 260px"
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
        <el-form-item label="会议室">
          <el-select
            v-model="query.roomId"
            clearable
            filterable
            allow-create
            default-first-option
            placeholder="全部"
            style="width: 200px"
          >
            <el-option
              v-for="item in roomOptions"
              :key="item.id"
              :label="item.label"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="使用类型">
          <el-select v-model="query.usageType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in ROOM_USAGE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="meeting-rel-page__toolbar">
          <span class="meeting-rel-page__title">会议会议室关联</span>
          <div class="meeting-rel-page__toolbar-actions">
            <el-button
              v-if="hasPermission(PERM.list)"
              :disabled="query.meetingId.trim() === ''"
              :loading="loading"
              @click="getList"
            >
              刷新
            </el-button>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增关联
            </el-button>
          </div>
        </div>
      </template>

      <el-alert
        v-if="selectedMeetingLocked"
        type="warning"
        :closable="false"
        show-icon
        class="meeting-rel-page__lock-alert"
        title="所选会议处于已取消或已完成状态，后端不允许新增、编辑或移除会议室关联。"
      />

      <el-empty
        v-if="query.meetingId.trim() === ''"
        :image-size="80"
        description="会议会议室关联按会议查询，请先在上方选择会议"
      />

      <template v-else>
        <el-table
          v-loading="loading"
          :data="rows"
          border
          stripe
          row-key="id"
          empty-text="该会议暂无关联会议室"
        >
          <el-table-column label="会议" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">{{ meetingLabel(row.meetingId) }}</template>
          </el-table-column>
          <el-table-column label="会议室" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ row.roomNameSnapshot || roomLabel(row.roomId) }}</template>
          </el-table-column>
          <el-table-column label="布局ID" width="100" show-overflow-tooltip>
            <template #default="{ row }">{{ row.layoutId || '—' }}</template>
          </el-table-column>
          <el-table-column label="使用类型" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="roomUsageTypeTagType(row.usageType)" size="small">
                {{ roomUsageTypeLabel(row.usageType) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="开始时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.startAt) }}</template>
          </el-table-column>
          <el-table-column label="结束时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.endAt) }}</template>
          </el-table-column>
          <el-table-column label="位置快照" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ row.locationSnapshot || '—' }}</template>
          </el-table-column>
          <el-table-column label="容量快照" width="90" align="center">
            <template #default="{ row }">{{ row.capacitySnapshot ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="180" fixed="right">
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
      </template>
    </el-card>

    <el-drawer
      :model-value="detailVisible"
      title="会议室关联详情"
      size="640px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-rel-page__detail">
        <template v-if="detail">
          <div class="meeting-rel-page__detail-head">
            <h3 class="meeting-rel-page__detail-name">
              {{ detail.roomNameSnapshot || roomLabel(detail.roomId) }}
            </h3>
            <el-tag :type="roomUsageTypeTagType(detail.usageType)" size="small">
              {{ roomUsageTypeLabel(detail.usageType) }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="关联ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="会议">{{ meetingLabel(detail.meetingId) }}</el-descriptions-item>
            <el-descriptions-item label="会议室">{{ roomLabel(detail.roomId) }}</el-descriptions-item>
            <el-descriptions-item label="会议室快照">{{ detail.roomNameSnapshot || '—' }}</el-descriptions-item>
            <el-descriptions-item label="布局ID">{{ detail.layoutId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="使用类型">{{ roomUsageTypeLabel(detail.usageType) }}</el-descriptions-item>
            <el-descriptions-item label="开始时间">{{ formatDateTime(detail.startAt) }}</el-descriptions-item>
            <el-descriptions-item label="结束时间">{{ formatDateTime(detail.endAt) }}</el-descriptions-item>
            <el-descriptions-item label="位置快照" :span="2">
              {{ detail.locationSnapshot || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="容量快照">{{ detail.capacitySnapshot ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="会议室关联不存在" />
      </div>
      <template #footer>
        <div class="meeting-rel-page__drawer-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer
      v-model="formVisible"
      :title="formTitle"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div class="meeting-rel-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-rel-page__form-alert"
          title="会议处于已取消/已完成状态时不允许维护关联；同会议同会议室同开始时间唯一；后端会校验会议室同公司、开放可用、布局归属及跨关联/预约/安排占用冲突。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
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
          <el-form-item label="会议室" prop="roomId">
            <el-select
              v-model="form.roomId"
              filterable
              allow-create
              default-first-option
              placeholder="请选择会议室"
              style="width: 100%"
            >
              <el-option
                v-for="item in roomOptions"
                :key="item.id"
                :label="item.label"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="布局ID">
            <el-input v-model="form.layoutId" maxlength="19" placeholder="选填，数字ID" />
          </el-form-item>
          <el-form-item label="使用类型" prop="usageType">
            <el-select v-model="form.usageType" placeholder="请选择" style="width: 200px">
              <el-option
                v-for="item in ROOM_USAGE_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="开始时间" required>
            <el-date-picker
              v-model="form.startAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="请选择开始时间"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="结束时间" required>
            <el-date-picker
              v-model="form.endAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="请选择结束时间"
              style="width: 220px"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="meeting-rel-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增关联' }}
          </el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.meeting-rel-page__alert {
  margin-bottom: 12px;
}

.meeting-rel-page__filter {
  margin-bottom: 12px;
}

.meeting-rel-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.meeting-rel-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-rel-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-rel-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.meeting-rel-page__lock-alert {
  margin-bottom: 12px;
}

.meeting-rel-page__detail {
  min-height: 160px;
}

.meeting-rel-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.meeting-rel-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.meeting-rel-page__form-alert {
  margin-bottom: 12px;
}

.meeting-rel-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
