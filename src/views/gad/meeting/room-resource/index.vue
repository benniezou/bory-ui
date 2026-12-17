<script setup name="GadMeetingRoomResource" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeRoomResourceStatus,
  createRoomResource,
  getRoomResource,
  listRoomResources,
  updateRoomResource
} from '@/api/gad/meeting/room-resource'
import { listMeetingRooms } from '@/api/gad/meeting/room'
import {
  ROOM_CONFIG_STATUS_OPTIONS,
  ROOM_FLAG_OPTIONS,
  ROOM_RESOURCE_ROLE_OPTIONS,
  roomConfigStatusLabel,
  roomConfigStatusTagType,
  roomFlagLabel,
  roomResourceFlagYes,
  roomResourceRoleLabel,
  roomResourceRoleTagType,
  type RoomConfigStatus,
  type RoomResourceRole,
  type RoomResourceVO
} from '@/types/gad/meeting/room-resource'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议室资源页（菜单组件 gad/meeting/room-resource/index）。
 *
 * - 列表（会议室/办公资源/资源角色/状态/关键字筛选）、详情、新增、编辑、启停；
 * - 同会议室同办公资源唯一（resourceId 为 GAD-03 办公资源ID），数量必须大于 0；
 * - 有效期起止均可选，同时填写时开始不得晚于结束；状态仅 ACTIVE/DISABLED 互转。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:room-resource:list',
  query: 'gad:meeting:room-resource:query',
  add: 'gad:meeting:room-resource:add',
  edit: 'gad:meeting:room-resource:edit',
  status: 'gad:meeting:room-resource:status'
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
const rows = ref<RoomResourceVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  roomId: '',
  resourceId: '',
  resourceRole: '',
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
    const result = await listRoomResources({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      roomId: query.roomId.trim() || undefined,
      resourceId: query.resourceId.trim() || undefined,
      resourceRole: query.resourceRole || undefined,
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
  query.resourceId = ''
  query.resourceRole = ''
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
const detail = ref<RoomResourceVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: RoomResourceVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看会议室资源详情的权限')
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
    const result = await getRoomResource(row.id, companyId)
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

interface ResourceFormModel {
  roomId: string
  resourceId: string
  resourceRole: RoomResourceRole
  quantity: number
  isRequired: number
  isPermanent: number
  validFrom: string
  validTo: string
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')

const form = reactive<ResourceFormModel>({
  roomId: '',
  resourceId: '',
  resourceRole: 'PROJECTOR',
  quantity: 1,
  isRequired: 0,
  isPermanent: 1,
  validFrom: '',
  validTo: '',
  remark: ''
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑会议室资源' : '新增会议室资源'))

const formRules: FormRules = {
  roomId: [{ required: true, message: '请选择会议室', trigger: 'change' }],
  resourceId: [{ required: true, message: '请输入办公资源ID', trigger: 'blur' }],
  resourceRole: [{ required: true, message: '请选择资源角色', trigger: 'change' }],
  remark: [{ max: 500, message: '备注不能超过 500 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    roomId: '',
    resourceId: '',
    resourceRole: 'PROJECTOR' as RoomResourceRole,
    quantity: 1,
    isRequired: 0,
    isPermanent: 1,
    validFrom: '',
    validTo: '',
    remark: ''
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议室资源权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增会议室资源')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function openEdit(row: RoomResourceVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议室资源权限')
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
    const data = await getRoomResource(row.id, companyId)
    const quantity = data.quantity === null || data.quantity === undefined
      ? 1
      : Number(data.quantity)
    Object.assign(form, {
      roomId: data.roomId ?? '',
      resourceId: data.resourceId ?? '',
      resourceRole: (data.resourceRole ?? 'PROJECTOR') as RoomResourceRole,
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
      isRequired: roomResourceFlagYes(data.isRequired) ? 1 : 0,
      isPermanent: roomResourceFlagYes(data.isPermanent) ? 1 : 0,
      validFrom: data.validFrom ?? '',
      validTo: data.validTo ?? '',
      remark: data.remark ?? ''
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
  if (!/^\d+$/.test(form.resourceId.trim())) {
    ElMessage.warning('办公资源ID必须为数字')
    return
  }
  if (!Number.isFinite(form.quantity) || form.quantity <= 0) {
    ElMessage.warning('资源数量必须大于 0')
    return
  }
  const validFrom = form.validFrom.trim()
  const validTo = form.validTo.trim()
  if (validFrom !== '' && validTo !== '' && validFrom > validTo) {
    ElMessage.warning('有效期开始时间不能晚于结束时间')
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
      resourceId: form.resourceId.trim(),
      resourceRole: form.resourceRole,
      quantity: form.quantity,
      isRequired: form.isRequired,
      isPermanent: form.isPermanent,
      validFrom: validFrom === '' ? null : validFrom,
      validTo: validTo === '' ? null : validTo,
      remark: form.remark.trim() || null
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少会议室资源ID')
      await updateRoomResource(currentId.value, payload)
      ElMessage.success('会议室资源已更新')
    } else {
      await createRoomResource(payload)
      ElMessage.success('会议室资源已创建')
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

interface ResourceStatusFormModel {
  targetStatus: RoomConfigStatus | ''
  reason: string
}

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<RoomResourceVO | null>(null)
const statusFormRef = ref<FormInstance>()
const statusForm = reactive<ResourceStatusFormModel>({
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

function openStatusDialog(row: RoomResourceVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更会议室资源状态的权限')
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
    await changeRoomResourceStatus(target.id, {
      companyId,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('会议室资源状态已更新')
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
  query.resourceId = ''
  query.resourceRole = ''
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
  <div class="meeting-res-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-res-page__alert"
      title="当前未解析到公司上下文，无法加载或维护会议室资源。"
    />

    <el-card shadow="never" class="meeting-res-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议室">
          <el-select
            v-model="query.roomId"
            clearable
            filterable
            allow-create
            default-first-option
            placeholder="全部"
            style="width: 190px"
          >
            <el-option
              v-for="item in roomOptions"
              :key="item.id"
              :label="item.label"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="资源ID">
          <el-input
            v-model="query.resourceId"
            clearable
            maxlength="19"
            placeholder="办公资源ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="资源角色">
          <el-select v-model="query.resourceRole" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in ROOM_RESOURCE_ROLE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 110px">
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
            placeholder="关键字"
            style="width: 150px"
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
        <div class="meeting-res-page__toolbar">
          <span class="meeting-res-page__title">会议室资源</span>
          <div class="meeting-res-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增资源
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
        empty-text="暂无会议室资源"
      >
        <el-table-column label="会议室" min-width="170" show-overflow-tooltip>
          <template #default="{ row }">{{ roomLabel(row.roomId) }}</template>
        </el-table-column>
        <el-table-column label="办公资源ID" prop="resourceId" width="110" show-overflow-tooltip />
        <el-table-column label="资源角色" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="roomResourceRoleTagType(row.resourceRole)" size="small">
              {{ roomResourceRoleLabel(row.resourceRole) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="数量" width="80" align="center">
          <template #default="{ row }">{{ row.quantity ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="必需" width="70" align="center">
          <template #default="{ row }">{{ roomFlagLabel(roomResourceFlagYes(row.isRequired) ? 1 : 0) }}</template>
        </el-table-column>
        <el-table-column label="常设" width="70" align="center">
          <template #default="{ row }">{{ roomFlagLabel(roomResourceFlagYes(row.isPermanent) ? 1 : 0) }}</template>
        </el-table-column>
        <el-table-column label="生效开始" width="160">
          <template #default="{ row }">{{ formatDateTime(row.validFrom) }}</template>
        </el-table-column>
        <el-table-column label="生效结束" width="160">
          <template #default="{ row }">{{ formatDateTime(row.validTo) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="85" align="center">
          <template #default="{ row }">
            <el-tag :type="roomConfigStatusTagType(row.status)" size="small">
              {{ roomConfigStatusLabel(row.status) }}
            </el-tag>
          </template>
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

      <div class="meeting-res-page__pagination">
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
      title="会议室资源详情"
      size="640px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-res-page__detail">
        <template v-if="detail">
          <div class="meeting-res-page__detail-head">
            <h3 class="meeting-res-page__detail-name">
              {{ roomLabel(detail.roomId) }} · {{ roomResourceRoleLabel(detail.resourceRole) }}
            </h3>
            <el-tag :type="roomConfigStatusTagType(detail.status)" size="small">
              {{ roomConfigStatusLabel(detail.status) }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="资源记录ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="会议室">{{ roomLabel(detail.roomId) }}</el-descriptions-item>
            <el-descriptions-item label="办公资源ID">{{ detail.resourceId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="资源角色">{{ roomResourceRoleLabel(detail.resourceRole) }}</el-descriptions-item>
            <el-descriptions-item label="数量">{{ detail.quantity ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="状态">{{ roomConfigStatusLabel(detail.status) }}</el-descriptions-item>
            <el-descriptions-item label="是否必需">
              {{ roomResourceFlagYes(detail.isRequired) ? '是' : '否' }}
            </el-descriptions-item>
            <el-descriptions-item label="是否常设">
              {{ roomResourceFlagYes(detail.isPermanent) ? '是' : '否' }}
            </el-descriptions-item>
            <el-descriptions-item label="生效开始">{{ formatDateTime(detail.validFrom) }}</el-descriptions-item>
            <el-descriptions-item label="生效结束">{{ formatDateTime(detail.validTo) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间" :span="2">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="会议室资源不存在" />
      </div>
      <template #footer>
        <div class="meeting-res-page__drawer-footer">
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
      <div v-loading="formLoading" class="meeting-res-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-res-page__form-alert"
          title="同一会议室同一办公资源仅允许配置一次；数量必须大于 0；有效期起止均可选，同时填写时开始不得晚于结束；新增后初始状态为启用。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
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
          <el-form-item label="办公资源ID" prop="resourceId">
            <el-input
              v-model="form.resourceId"
              :disabled="formMode === 'edit'"
              maxlength="19"
              placeholder="GAD-03 办公资源ID（数字）"
            />
          </el-form-item>
          <el-form-item label="资源角色" prop="resourceRole">
            <el-select v-model="form.resourceRole" placeholder="请选择" style="width: 200px">
              <el-option
                v-for="item in ROOM_RESOURCE_ROLE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="数量" required>
            <el-input-number
              v-model="form.quantity"
              :min="0.01"
              :step="1"
              :precision="2"
              controls-position="right"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="是否必需">
            <el-select v-model="form.isRequired" style="width: 140px">
              <el-option
                v-for="item in ROOM_FLAG_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="是否常设">
            <el-select v-model="form.isPermanent" style="width: 140px">
              <el-option
                v-for="item in ROOM_FLAG_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="生效开始">
            <el-date-picker
              v-model="form.validFrom"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="生效结束">
            <el-date-picker
              v-model="form.validTo"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 220px"
            />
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
        <div class="meeting-res-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增资源' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="statusVisible"
      title="会议室资源启停"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
    >
      <template v-if="statusTarget">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-res-page__form-alert"
          :title="`当前资源角色：${roomResourceRoleLabel(statusTarget.resourceRole)}，当前状态：${roomConfigStatusLabel(statusTarget.status)}`"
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
        <div class="meeting-res-page__drawer-footer">
          <el-button @click="statusVisible = false">取 消</el-button>
          <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认变更</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-res-page__alert {
  margin-bottom: 12px;
}

.meeting-res-page__filter {
  margin-bottom: 12px;
}

.meeting-res-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.meeting-res-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-res-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-res-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.meeting-res-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-res-page__detail {
  min-height: 160px;
}

.meeting-res-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.meeting-res-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.meeting-res-page__form-alert {
  margin-bottom: 12px;
}

.meeting-res-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
