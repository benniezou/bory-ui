<script setup name="GadMeetingRoomLayout" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeRoomLayoutStatus,
  createRoomLayout,
  getRoomLayout,
  listRoomLayouts,
  updateRoomLayout
} from '@/api/gad/meeting/room-layout'
import { listMeetingRooms } from '@/api/gad/meeting/room'
import {
  ROOM_CONFIG_STATUS_OPTIONS,
  ROOM_FLAG_OPTIONS,
  ROOM_LAYOUT_TYPE_OPTIONS,
  roomConfigStatusLabel,
  roomConfigStatusTagType,
  roomLayoutDefaultYes,
  roomLayoutTypeLabel,
  roomLayoutTypeTagType,
  type RoomConfigStatus,
  type RoomLayoutType,
  type RoomLayoutVO
} from '@/types/gad/meeting/room-layout'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议室布局页（菜单组件 gad/meeting/room-layout/index）。
 *
 * - 列表（会议室/布局类型/状态/关键字筛选）、详情、新增、编辑、启停；
 * - 同会议室布局编码唯一；每间会议室最多一个默认布局；布局配置须为合法 JSON；
 * - 状态变更仅允许 ACTIVE/DISABLED 互转且目标状态不得与当前一致。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:room-layout:list',
  query: 'gad:meeting:room-layout:query',
  add: 'gad:meeting:room-layout:add',
  edit: 'gad:meeting:room-layout:edit',
  status: 'gad:meeting:room-layout:status'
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
const rows = ref<RoomLayoutVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  roomId: '',
  layoutType: '',
  status: '',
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
    const result = await listRoomLayouts({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      roomId: query.roomId.trim() || undefined,
      layoutType: query.layoutType || undefined,
      status: query.status || undefined,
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
  query.roomId = ''
  query.layoutType = ''
  query.status = ''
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
const detail = ref<RoomLayoutVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: RoomLayoutVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看会议室布局详情的权限')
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
    const result = await getRoomLayout(row.id, companyId)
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

interface LayoutFormModel {
  roomId: string
  layoutCode: string
  layoutName: string
  layoutType: RoomLayoutType
  seatCount: number
  isDefault: number
  layoutConfig: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')

const form = reactive<LayoutFormModel>({
  roomId: '',
  layoutCode: '',
  layoutName: '',
  layoutType: 'THEATER',
  seatCount: 0,
  isDefault: 0,
  layoutConfig: ''
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑会议室布局' : '新增会议室布局'))

const formRules: FormRules = {
  roomId: [{ required: true, message: '请选择会议室', trigger: 'change' }],
  layoutCode: [
    { required: true, message: '请输入布局编码', trigger: 'blur' },
    { max: 64, message: '布局编码不能超过 64 个字符', trigger: 'blur' }
  ],
  layoutName: [
    { required: true, message: '请输入布局名称', trigger: 'blur' },
    { max: 128, message: '布局名称不能超过 128 个字符', trigger: 'blur' }
  ],
  layoutType: [{ required: true, message: '请选择布局类型', trigger: 'change' }],
  layoutConfig: [{ max: 4000, message: '布局配置不能超过 4000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    roomId: '',
    layoutCode: '',
    layoutName: '',
    layoutType: 'THEATER' as RoomLayoutType,
    seatCount: 0,
    isDefault: 0,
    layoutConfig: ''
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议室布局权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增会议室布局')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function openEdit(row: RoomLayoutVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议室布局权限')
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
    const data = await getRoomLayout(row.id, companyId)
    Object.assign(form, {
      roomId: data.roomId ?? '',
      layoutCode: data.layoutCode ?? '',
      layoutName: data.layoutName ?? '',
      layoutType: (data.layoutType ?? 'THEATER') as RoomLayoutType,
      seatCount: data.seatCount ?? 0,
      isDefault: roomLayoutDefaultYes(data.isDefault) ? 1 : 0,
      layoutConfig: data.layoutConfig ?? ''
    })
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
  if (!/^\d+$/.test(form.roomId.trim())) {
    ElMessage.warning('请选择有效的会议室')
    return
  }
  if (!Number.isInteger(form.seatCount) || form.seatCount < 0) {
    ElMessage.warning('座位数必须为非负整数')
    return
  }
  const configText = form.layoutConfig.trim()
  if (configText !== '') {
    if (configText.length > 4000) {
      ElMessage.warning('布局配置不能超过 4000 个字符')
      return
    }
    try {
      JSON.parse(configText)
    } catch {
      ElMessage.warning('布局配置必须为合法的 JSON 文本')
      return
    }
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
      layoutCode: form.layoutCode.trim(),
      layoutName: form.layoutName.trim(),
      layoutType: form.layoutType,
      seatCount: form.seatCount,
      layoutConfig: configText === '' ? null : configText,
      isDefault: form.isDefault
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少会议室布局ID')
      await updateRoomLayout(currentId.value, payload)
      ElMessage.success('会议室布局已更新')
    } else {
      await createRoomLayout(payload)
      ElMessage.success('会议室布局已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 启停

interface LayoutStatusFormModel {
  targetStatus: RoomConfigStatus | ''
  reason: string
}

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<RoomLayoutVO | null>(null)
const statusFormRef = ref<FormInstance>()
const statusForm = reactive<LayoutStatusFormModel>({
  targetStatus: '',
  reason: ''
})

const statusRules: FormRules = {
  targetStatus: [{ required: true, message: '请选择目标状态', trigger: 'change' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

const statusOptions = computed(() =>
  ROOM_CONFIG_STATUS_OPTIONS.filter((item) => item.value !== (statusTarget.value?.status ?? ''))
)

function openStatusDialog(row: RoomLayoutVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更会议室布局状态的权限')
    return
  }
  statusTarget.value = row
  statusForm.targetStatus = ''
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
  if (statusForm.targetStatus === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') {
    ElMessage.warning('缺少公司上下文')
    return
  }
  statusSubmitting.value = true
  try {
    await changeRoomLayoutStatus(target.id, {
      companyId,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('会议室布局状态已更新')
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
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
  query.layoutType = ''
  query.status = ''
  query.keyword = ''

  roomOptionsRequestSeq += 1
  roomOptions.value = []

  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null

  formVisible.value = false
  statusVisible.value = false

  void getList()
  void loadRoomOptions()
})

onMounted(() => {
  void getList()
  void loadRoomOptions()
})
</script>

<template>
  <div class="meeting-layout-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-layout-page__alert"
      title="当前未解析到公司上下文，无法加载或维护会议室布局。"
    />

    <el-card shadow="never" class="meeting-layout-page__filter">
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
        <el-form-item label="布局类型">
          <el-select v-model="query.layoutType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in ROOM_LAYOUT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in ROOM_CONFIG_STATUS_OPTIONS"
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
            placeholder="编码/名称"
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
        <div class="meeting-layout-page__toolbar">
          <span class="meeting-layout-page__title">会议室布局</span>
          <div class="meeting-layout-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增布局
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
        empty-text="暂无会议室布局"
      >
        <el-table-column label="会议室" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ roomLabel(row.roomId) }}</template>
        </el-table-column>
        <el-table-column label="布局编码" prop="layoutCode" min-width="130" show-overflow-tooltip />
        <el-table-column label="布局名称" prop="layoutName" min-width="160" show-overflow-tooltip />
        <el-table-column label="布局类型" width="130" align="center">
          <template #default="{ row }">
            <el-tag :type="roomLayoutTypeTagType(row.layoutType)" size="small">
              {{ roomLayoutTypeLabel(row.layoutType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="座位数" width="90" align="center">
          <template #default="{ row }">{{ row.seatCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="默认布局" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="roomLayoutDefaultYes(row.isDefault) ? 'success' : 'info'" size="small">
              {{ roomLayoutDefaultYes(row.isDefault) ? '是' : '否' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="85" align="center">
          <template #default="{ row }">
            <el-tag :type="roomConfigStatusTagType(row.status)" size="small">
              {{ roomConfigStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="190" fixed="right">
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
              启停
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-layout-page__pagination">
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
      title="会议室布局详情"
      size="640px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-layout-page__detail">
        <template v-if="detail">
          <div class="meeting-layout-page__detail-head">
            <h3 class="meeting-layout-page__detail-name">{{ detail.layoutName || '—' }}</h3>
            <el-tag :type="roomConfigStatusTagType(detail.status)" size="small">
              {{ roomConfigStatusLabel(detail.status) }}
            </el-tag>
            <el-tag v-if="roomLayoutDefaultYes(detail.isDefault)" type="success" size="small">
              默认布局
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="布局ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="会议室">{{ roomLabel(detail.roomId) }}</el-descriptions-item>
            <el-descriptions-item label="布局编码">{{ detail.layoutCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="布局名称">{{ detail.layoutName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="布局类型">{{ roomLayoutTypeLabel(detail.layoutType) }}</el-descriptions-item>
            <el-descriptions-item label="座位数">{{ detail.seatCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="默认布局">
              {{ roomLayoutDefaultYes(detail.isDefault) ? '是' : '否' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">{{ roomConfigStatusLabel(detail.status) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
            <el-descriptions-item label="布局配置" :span="2">
              <pre class="meeting-layout-page__json">{{ detail.layoutConfig || '—' }}</pre>
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="会议室布局不存在" />
      </div>
      <template #footer>
        <div class="meeting-layout-page__drawer-footer">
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
      <div v-loading="formLoading" class="meeting-layout-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-layout-page__form-alert"
          title="同一会议室下布局编码唯一；每间会议室最多一个默认布局（设为默认时后端会自动取消同会议室其他默认布局）；布局配置须为合法的 JSON 文本。"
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
          <el-form-item label="布局编码" prop="layoutCode">
            <el-input v-model="form.layoutCode" maxlength="64" placeholder="请输入布局编码" />
          </el-form-item>
          <el-form-item label="布局名称" prop="layoutName">
            <el-input v-model="form.layoutName" maxlength="128" placeholder="请输入布局名称" />
          </el-form-item>
          <el-form-item label="布局类型" prop="layoutType">
            <el-select v-model="form.layoutType" placeholder="请选择" style="width: 220px">
              <el-option
                v-for="item in ROOM_LAYOUT_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="座位数" required>
            <el-input-number
              v-model="form.seatCount"
              :min="0"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="默认布局">
            <el-select v-model="form.isDefault" style="width: 180px">
              <el-option
                v-for="item in ROOM_FLAG_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="布局配置" prop="layoutConfig">
            <el-input
              v-model="form.layoutConfig"
              type="textarea"
              :rows="5"
              maxlength="4000"
              show-word-limit
              placeholder='选填，合法 JSON，例如 {"rows": 4, "cols": 6}'
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="meeting-layout-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增布局' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="statusVisible"
      title="会议室布局启停"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
    >
      <template v-if="statusTarget">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-layout-page__form-alert"
          :title="`当前布局：${statusTarget.layoutCode || ''} ${statusTarget.layoutName || ''}，当前状态：${roomConfigStatusLabel(statusTarget.status)}`"
        />
        <el-form ref="statusFormRef" :model="statusForm" :rules="statusRules" label-width="100px">
          <el-form-item label="目标状态" prop="targetStatus">
            <el-select v-model="statusForm.targetStatus" placeholder="请选择" style="width: 220px">
              <el-option
                v-for="item in statusOptions"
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
              maxlength="500"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </template>
      <template #footer>
        <div class="meeting-layout-page__drawer-footer">
          <el-button @click="statusVisible = false">取 消</el-button>
          <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认变更</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-layout-page__alert {
  margin-bottom: 12px;
}

.meeting-layout-page__filter {
  margin-bottom: 12px;
}

.meeting-layout-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.meeting-layout-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-layout-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-layout-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.meeting-layout-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-layout-page__detail {
  min-height: 160px;
}

.meeting-layout-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.meeting-layout-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.meeting-layout-page__json {
  margin: 0;
  max-height: 240px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
  line-height: 1.6;
}

.meeting-layout-page__form-alert {
  margin-bottom: 12px;
}

.meeting-layout-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
