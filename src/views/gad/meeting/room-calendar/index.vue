<script setup name="GadMeetingRoomCalendar" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  createRoomCalendar,
  deleteRoomCalendar,
  listRoomCalendars,
  updateRoomCalendar
} from '@/api/gad/meeting/room-calendar'
import { listMeetingRooms } from '@/api/gad/meeting/room'
import {
  ROOM_CALENDAR_TYPE_OPTIONS,
  roomCalendarTypeLabel,
  roomCalendarTypeTagType,
  type RoomCalendarType,
  type RoomCalendarVO
} from '@/types/gad/meeting/room-calendar'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议室日历页（菜单组件 gad/meeting/room-calendar/index）。
 *
 * - 列表（会议室/类型/日期范围筛选）、新增、编辑、删除；
 * - OPEN 需成对填写起止时间且开始早于结束，CLOSED 不允许携带起止时间；
 * - 同会议室同日期同开始时间（CLOSED 开始时间为空）唯一，冲突由后端校验。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:room-calendar:list',
  add: 'gad:meeting:room-calendar:add',
  edit: 'gad:meeting:room-calendar:edit',
  delete: 'gad:meeting:room-calendar:delete'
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

// ---------------------------------------------------------------- 会议室选项

const roomOptions = ref<Array<{ id: string; label: string }>>([])
let roomOptionsRequestSeq = 0

async function loadRoomOptions(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    roomOptions.value = []
    return
  }
  const seq = roomOptionsRequestSeq + 1
  roomOptionsRequestSeq = seq
  try {
    const result = await listMeetingRooms({ companyId, pageNum: 1, pageSize: 200 })
    if (seq !== roomOptionsRequestSeq) return
    roomOptions.value = result.rows.map((item) => ({
      id: item.id,
      label: `${item.roomCode ?? ''} ${item.roomName ?? ''}`.trim() || item.id
    }))
  } catch {
    if (seq !== roomOptionsRequestSeq) return
    roomOptions.value = []
  }
}

function roomLabel(roomId?: string | null): string {
  if (!roomId) return '—'
  const found = roomOptions.value.find((item: { id: string; label: string }) => item.id === roomId)
  return found ? found.label : roomId
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<RoomCalendarVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  roomId: '',
  calendarType: '',
  dateFrom: '',
  dateTo: ''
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
    const result = await listRoomCalendars({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      roomId: query.roomId.trim() || undefined,
      calendarType: query.calendarType || undefined,
      dateFrom: query.dateFrom || undefined,
      dateTo: query.dateTo || undefined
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
  if (query.dateFrom !== '' && query.dateTo !== '' && query.dateFrom > query.dateTo) {
    ElMessage.warning('开始日期不能晚于结束日期')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.roomId = ''
  query.calendarType = ''
  query.dateFrom = ''
  query.dateTo = ''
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

// ---------------------------------------------------------------- 表单

interface CalendarFormModel {
  roomId: string
  calendarDate: string
  calendarType: RoomCalendarType
  startTime: string
  endTime: string
  reason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')

const form = reactive<CalendarFormModel>({
  roomId: '',
  calendarDate: '',
  calendarType: 'OPEN',
  startTime: '',
  endTime: '',
  reason: ''
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑会议室日历' : '新增会议室日历'))

const formRules: FormRules = {
  roomId: [{ required: true, message: '请选择会议室', trigger: 'change' }],
  calendarDate: [{ required: true, message: '请选择日历日期', trigger: 'change' }],
  calendarType: [{ required: true, message: '请选择日历类型', trigger: 'change' }],
  reason: [{ max: 500, message: '原因说明不能超过 500 个字符', trigger: 'blur' }]
}

function handleCalendarTypeChange(value: RoomCalendarType): void {
  if (value === 'CLOSED') {
    form.startTime = ''
    form.endTime = ''
  }
}

function resetForm(): void {
  Object.assign(form, {
    roomId: '',
    calendarDate: '',
    calendarType: 'OPEN' as RoomCalendarType,
    startTime: '',
    endTime: '',
    reason: ''
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议室日历权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增会议室日历')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function openEdit(row: RoomCalendarVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议室日历权限')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  const type: RoomCalendarType = row.calendarType === 'CLOSED' ? 'CLOSED' : 'OPEN'
  Object.assign(form, {
    roomId: row.roomId ?? '',
    calendarDate: row.calendarDate ?? '',
    calendarType: type,
    startTime: type === 'OPEN' ? (row.startTime ?? '') : '',
    endTime: type === 'OPEN' ? (row.endTime ?? '') : '',
    reason: row.reason ?? ''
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
  if (!/^\d+$/.test(form.roomId.trim())) {
    ElMessage.warning('请选择有效的会议室')
    return
  }
  if (form.calendarDate.trim() === '') {
    ElMessage.warning('请选择日历日期')
    return
  }
  const startTime = form.startTime.trim()
  const endTime = form.endTime.trim()
  if (form.calendarType === 'OPEN') {
    if (startTime === '' || endTime === '') {
      ElMessage.warning('特殊开放必须同时填写开始时间与结束时间')
      return
    }
    if (startTime >= endTime) {
      ElMessage.warning('开始时间必须早于结束时间')
      return
    }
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
      roomId: form.roomId.trim(),
      calendarDate: form.calendarDate.trim(),
      calendarType: form.calendarType,
      startTime: form.calendarType === 'OPEN' ? startTime : null,
      endTime: form.calendarType === 'OPEN' ? endTime : null,
      reason: form.reason.trim() || null
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少会议室日历ID')
      await updateRoomCalendar(currentId.value, payload)
      ElMessage.success('会议室日历已更新')
    } else {
      await createRoomCalendar(payload)
      ElMessage.success('会议室日历已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 删除

async function handleDelete(row: RoomCalendarVO): Promise<void> {
  if (!hasPermission(PERM.delete)) {
    ElMessage.warning('当前用户没有删除会议室日历权限')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  try {
    await ElMessageBox.confirm(
      `确认删除 ${row.calendarDate || ''} 的${roomCalendarTypeLabel(row.calendarType)}记录吗？`,
      '删除确认',
      { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await deleteRoomCalendar(row.id, companyId)
    ElMessage.success('会议室日历已删除')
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
  query.roomId = ''
  query.calendarType = ''
  query.dateFrom = ''
  query.dateTo = ''

  roomOptionsRequestSeq += 1
  roomOptions.value = []

  formVisible.value = false

  void getList()
  void loadRoomOptions()
})

onMounted(() => {
  void getList()
  void loadRoomOptions()
})
</script>

<template>
  <div class="meeting-cal-page app-container">

    <el-card shadow="never" class="meeting-cal-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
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
        <el-form-item label="日历类型">
          <el-select v-model="query.calendarType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in ROOM_CALENDAR_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="日期范围">
          <el-date-picker
            v-model="query.dateFrom"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="开始日期"
            style="width: 140px"
          />
          <span class="meeting-cal-page__range-sep">~</span>
          <el-date-picker
            v-model="query.dateTo"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="结束日期"
            style="width: 140px"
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
        <div class="meeting-cal-page__toolbar">
          <span class="meeting-cal-page__title">会议室日历</span>
          <div class="meeting-cal-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增日历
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
        empty-text="暂无会议室日历"
      >
        <el-table-column label="会议室" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ roomLabel(row.roomId) }}</template>
        </el-table-column>
        <el-table-column label="日历日期" prop="calendarDate" width="120" align="center" />
        <el-table-column label="日历类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="roomCalendarTypeTagType(row.calendarType)" size="small">
              {{ roomCalendarTypeLabel(row.calendarType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="开始时间" width="110" align="center">
          <template #default="{ row }">{{ row.startTime || '—' }}</template>
        </el-table-column>
        <el-table-column label="结束时间" width="110" align="center">
          <template #default="{ row }">{{ row.endTime || '—' }}</template>
        </el-table-column>
        <el-table-column label="原因说明" prop="reason" min-width="180" show-overflow-tooltip />
        <el-table-column label="创建人" prop="createdBy" width="120" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.createdBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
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
              v-if="hasPermission(PERM.delete)"
              link
              type="danger"
              size="small"
              @click="handleDelete(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-cal-page__pagination">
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
      v-model="formVisible"
      :title="formTitle"
      size="620px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div class="meeting-cal-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-cal-page__form-alert"
          title="特殊开放需填写起止时间且开始早于结束；特殊关闭不允许填写起止时间；同会议室同日期同开始时间（特殊关闭为空）的记录不可重复。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
          <el-form-item label="会议室" prop="roomId">
            <el-select
              v-model="form.roomId"
              :disabled="formMode === 'edit'"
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
          <el-form-item label="日历日期" prop="calendarDate">
            <el-date-picker
              v-model="form.calendarDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="请选择日期"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="日历类型" prop="calendarType">
            <el-select
              v-model="form.calendarType"
              placeholder="请选择类型"
              style="width: 220px"
              @change="handleCalendarTypeChange"
            >
              <el-option
                v-for="item in ROOM_CALENDAR_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <template v-if="form.calendarType === 'OPEN'">
            <el-form-item label="开始时间">
              <el-time-picker
                v-model="form.startTime"
                value-format="HH:mm:ss"
                placeholder="开始时间"
                style="width: 180px"
              />
            </el-form-item>
            <el-form-item label="结束时间">
              <el-time-picker
                v-model="form.endTime"
                value-format="HH:mm:ss"
                placeholder="结束时间"
                style="width: 180px"
              />
            </el-form-item>
          </template>
          <el-form-item label="原因说明" prop="reason">
            <el-input
              v-model="form.reason"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="meeting-cal-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增日历' }}
          </el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.meeting-cal-page__alert {
  margin-bottom: 12px;
}

.meeting-cal-page__filter {
  margin-bottom: 12px;
}

.meeting-cal-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.meeting-cal-page__range-sep {
  margin: 0 6px;
  color: var(--el-text-color-secondary);
}

.meeting-cal-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-cal-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-cal-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.meeting-cal-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-cal-page__form-alert {
  margin-bottom: 12px;
}

.meeting-cal-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
