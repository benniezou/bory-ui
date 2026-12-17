<script setup name="GadMeetingRoomOpening" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  createRoomOpening,
  deleteRoomOpening,
  listRoomOpenings,
  updateRoomOpening
} from '@/api/gad/meeting/room-opening'
import { listMeetingRooms } from '@/api/gad/meeting/room'
import {
  ROOM_FLAG_OPTIONS,
  ROOM_WEEKDAY_OPTIONS,
  roomOpeningIsOpen,
  roomWeekdayLabel,
  type RoomOpeningVO
} from '@/types/gad/meeting/room-opening'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议室开放时间页（菜单组件 gad/meeting/room-opening/index）。
 *
 * - 列表（会议室/星期/是否开放筛选）、新增、编辑、删除；
 * - 同会议室同星期且生效区间重叠的时段不允许交集冲突，开始时间必须早于结束时间；
 * - 生效开始日期不得晚于生效结束日期。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:room-opening:list',
  add: 'gad:meeting:room-opening:add',
  edit: 'gad:meeting:room-opening:edit',
  delete: 'gad:meeting:room-opening:delete'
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
const rows = ref<RoomOpeningVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  roomId: '',
  weekday: '',
  isOpen: ''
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
    const result = await listRoomOpenings({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      roomId: query.roomId.trim() || undefined,
      weekday: query.weekday === '' ? undefined : Number(query.weekday),
      isOpen: query.isOpen === '' ? undefined : Number(query.isOpen)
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
  query.roomId = ''
  query.weekday = ''
  query.isOpen = ''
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

interface OpeningFormModel {
  roomId: string
  weekday: number
  startTime: string
  endTime: string
  effectiveFrom: string
  effectiveTo: string
  isOpen: number
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')

const form = reactive<OpeningFormModel>({
  roomId: '',
  weekday: 1,
  startTime: '',
  endTime: '',
  effectiveFrom: '',
  effectiveTo: '',
  isOpen: 1,
  remark: ''
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑开放时间' : '新增开放时间'))

const formRules: FormRules = {
  roomId: [{ required: true, message: '请选择会议室', trigger: 'change' }],
  weekday: [{ required: true, message: '请选择星期', trigger: 'change' }],
  remark: [{ max: 500, message: '备注不能超过 500 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    roomId: '',
    weekday: 1,
    startTime: '',
    endTime: '',
    effectiveFrom: '',
    effectiveTo: '',
    isOpen: 1,
    remark: ''
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议室开放时间权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增会议室开放时间')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function openEdit(row: RoomOpeningVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议室开放时间权限')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  Object.assign(form, {
    roomId: row.roomId ?? '',
    weekday: row.weekday ?? 1,
    startTime: row.startTime ?? '',
    endTime: row.endTime ?? '',
    effectiveFrom: row.effectiveFrom ?? '',
    effectiveTo: row.effectiveTo ?? '',
    isOpen: roomOpeningIsOpen(row.isOpen) ? 1 : 0,
    remark: row.remark ?? ''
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
  if (!Number.isInteger(form.weekday) || form.weekday < 1 || form.weekday > 7) {
    ElMessage.warning('星期必须在 1 到 7 之间')
    return
  }
  const startTime = form.startTime.trim()
  const endTime = form.endTime.trim()
  if (startTime === '' || endTime === '') {
    ElMessage.warning('请填写开始时间与结束时间')
    return
  }
  if (startTime >= endTime) {
    ElMessage.warning('开始时间必须早于结束时间')
    return
  }
  const effectiveFrom = form.effectiveFrom.trim()
  const effectiveTo = form.effectiveTo.trim()
  if (effectiveFrom !== '' && effectiveTo !== '' && effectiveFrom > effectiveTo) {
    ElMessage.warning('生效开始日期不能晚于生效结束日期')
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
      roomId: form.roomId.trim(),
      weekday: form.weekday,
      startTime,
      endTime,
      effectiveFrom: effectiveFrom === '' ? null : effectiveFrom,
      effectiveTo: effectiveTo === '' ? null : effectiveTo,
      isOpen: form.isOpen,
      remark: form.remark.trim() || null
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少开放时间ID')
      await updateRoomOpening(currentId.value, payload)
      ElMessage.success('会议室开放时间已更新')
    } else {
      await createRoomOpening(payload)
      ElMessage.success('会议室开放时间已创建')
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

async function handleDelete(row: RoomOpeningVO): Promise<void> {
  if (!hasPermission(PERM.delete)) {
    ElMessage.warning('当前用户没有删除会议室开放时间权限')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  try {
    await ElMessageBox.confirm(
      `确认删除 ${roomWeekdayLabel(row.weekday)} ${row.startTime || ''}~${row.endTime || ''} 的开放时间吗？`,
      '删除确认',
      { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await deleteRoomOpening(row.id, companyId)
    ElMessage.success('会议室开放时间已删除')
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
  query.weekday = ''
  query.isOpen = ''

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
  <div class="meeting-opening-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-opening-page__alert"
      title="当前未解析到公司上下文，无法加载或维护会议室开放时间。"
    />

    <el-card shadow="never" class="meeting-opening-page__filter">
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
        <el-form-item label="星期">
          <el-select v-model="query.weekday" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in ROOM_WEEKDAY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="String(item.value)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="是否开放">
          <el-select v-model="query.isOpen" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ROOM_FLAG_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="String(item.value)"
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
        <div class="meeting-opening-page__toolbar">
          <span class="meeting-opening-page__title">会议室开放时间</span>
          <div class="meeting-opening-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增开放时间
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
        empty-text="暂无开放时间"
      >
        <el-table-column label="会议室" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ roomLabel(row.roomId) }}</template>
        </el-table-column>
        <el-table-column label="星期" width="95" align="center">
          <template #default="{ row }">{{ roomWeekdayLabel(row.weekday) }}</template>
        </el-table-column>
        <el-table-column label="开始时间" width="105" align="center">
          <template #default="{ row }">{{ row.startTime || '—' }}</template>
        </el-table-column>
        <el-table-column label="结束时间" width="105" align="center">
          <template #default="{ row }">{{ row.endTime || '—' }}</template>
        </el-table-column>
        <el-table-column label="生效开始" width="115" align="center">
          <template #default="{ row }">{{ row.effectiveFrom || '—' }}</template>
        </el-table-column>
        <el-table-column label="生效结束" width="115" align="center">
          <template #default="{ row }">{{ row.effectiveTo || '—' }}</template>
        </el-table-column>
        <el-table-column label="是否开放" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="roomOpeningIsOpen(row.isOpen) ? 'success' : 'info'" size="small">
              {{ roomOpeningIsOpen(row.isOpen) ? '开放' : '不开放' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="备注" prop="remark" min-width="150" show-overflow-tooltip />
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

      <div class="meeting-opening-page__pagination">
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
      <div class="meeting-opening-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-opening-page__form-alert"
          title="同一会议室同一星期且生效区间重叠的时段不允许交集冲突；开始时间必须早于结束时间；生效开始日期不得晚于生效结束日期。"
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
          <el-form-item label="星期" prop="weekday">
            <el-select v-model="form.weekday" placeholder="请选择星期" style="width: 180px">
              <el-option
                v-for="item in ROOM_WEEKDAY_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="开始时间" required>
            <el-time-picker
              v-model="form.startTime"
              value-format="HH:mm:ss"
              placeholder="开始时间"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="结束时间" required>
            <el-time-picker
              v-model="form.endTime"
              value-format="HH:mm:ss"
              placeholder="结束时间"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="生效开始">
            <el-date-picker
              v-model="form.effectiveFrom"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选填"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="生效结束">
            <el-date-picker
              v-model="form.effectiveTo"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选填"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="是否开放">
            <el-select v-model="form.isOpen" style="width: 180px">
              <el-option
                v-for="item in ROOM_FLAG_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="form.remark"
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
        <div class="meeting-opening-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增开放时间' }}
          </el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.meeting-opening-page__alert {
  margin-bottom: 12px;
}

.meeting-opening-page__filter {
  margin-bottom: 12px;
}

.meeting-opening-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.meeting-opening-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-opening-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-opening-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.meeting-opening-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-opening-page__form-alert {
  margin-bottom: 12px;
}

.meeting-opening-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
