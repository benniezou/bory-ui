<script setup name="GadVehicleTask" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  assignVehicleTask,
  cancelVehicleTask,
  completeVehicleTask,
  createVehicleTask,
  getVehicleTask,
  listVehicleTasks,
  startVehicleTask,
  updateVehicleTask
} from '@/api/gad/vehicle/task'
import {
  TASK_STATUS_OPTIONS,
  TASK_TYPE_OPTIONS,
  taskStatusLabel,
  taskStatusTagType,
  taskTypeLabel,
  type VehicleTaskStatus,
  type VehicleTaskType,
  type VehicleTaskVO
} from '@/types/gad/vehicle/task'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 车辆任务页（菜单组件 gad/vehicle/task/index）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（新增）、PUT /{id}（编辑）、
 *   POST /{id}/assign（派车）、POST /{id}/start（开始）、POST /{id}/complete（完成）、
 *   POST /{id}/cancel（取消）；
 * - 状态机：REGISTERED→ASSIGNED→IN_PROGRESS→COMPLETED；REGISTERED/ASSIGNED→CANCELLED；
 * - 仅 REGISTERED 可编辑；派车必须指定可用车辆，司机选填但须为同公司有效司机。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:task:list',
  query: 'gad:vehicle:task:query',
  add: 'gad:vehicle:task:add',
  edit: 'gad:vehicle:task:edit',
  assign: 'gad:vehicle:task:assign',
  start: 'gad:vehicle:task:start',
  complete: 'gad:vehicle:task:complete',
  cancel: 'gad:vehicle:task:cancel'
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

const loading = ref(false)
const rows = ref<VehicleTaskVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  siteId: '',
  vehicleId: '',
  driverId: '',
  taskType: '',
  taskStatus: '',
  keyword: ''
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
  for (const item of [
    { label: '站点ID', value: query.siteId },
    { label: '车辆ID', value: query.vehicleId },
    { label: '司机ID', value: query.driverId }
  ]) {
    if (item.value.trim() !== '' && !/^\d+$/.test(item.value.trim())) {
      ElMessage.warning(`${item.label}必须为数字`)
      return
    }
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listVehicleTasks({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      driverId: query.driverId.trim() || undefined,
      taskType: query.taskType || undefined,
      taskStatus: query.taskStatus || undefined,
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
  query.siteId = ''
  query.vehicleId = ''
  query.driverId = ''
  query.taskType = ''
  query.taskStatus = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

interface TaskFormModel {
  siteId: string
  taskType: VehicleTaskType
  taskName: string
  taskDescription: string
  vehicleId: string
  driverId: string
  plannedStartAt: string
  plannedEndAt: string
  startLocationId: string
  endLocationId: string
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<TaskFormModel>({
  siteId: '',
  taskType: 'LOGISTICS',
  taskName: '',
  taskDescription: '',
  vehicleId: '',
  driverId: '',
  plannedStartAt: '',
  plannedEndAt: '',
  startLocationId: '',
  endLocationId: '',
  remark: ''
})

function validateNumericId(
  label: string,
  optional: boolean
): (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule, value, callback) => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (optional) {
        callback()
      } else {
        callback(new Error(`请输入${label}`))
      }
      return
    }
    if (!/^\d+$/.test(text) || Number(text) <= 0) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

function validatePlannedEndAt(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '' || form.plannedStartAt === '') {
    callback()
    return
  }
  if (text <= form.plannedStartAt) {
    callback(new Error('计划结束时间必须晚于计划开始时间'))
    return
  }
  callback()
}

const rules: FormRules = {
  siteId: [{ validator: validateNumericId('站点ID', false), trigger: 'blur' }],
  taskType: [{ required: true, message: '请选择任务类型', trigger: 'change' }],
  taskName: [
    { required: true, message: '请输入任务名称', trigger: 'blur' },
    { max: 128, message: '任务名称不能超过 128 个字符', trigger: 'blur' }
  ],
  taskDescription: [{ max: 2000, message: '任务描述不能超过 2000 个字符', trigger: 'blur' }],
  vehicleId: [{ validator: validateNumericId('车辆ID', true), trigger: 'blur' }],
  driverId: [{ validator: validateNumericId('司机ID', true), trigger: 'blur' }],
  plannedEndAt: [{ validator: validatePlannedEndAt, trigger: 'change' }],
  startLocationId: [{ validator: validateNumericId('起始地点ID', true), trigger: 'blur' }],
  endLocationId: [{ validator: validateNumericId('目的地点ID', true), trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    taskType: 'LOGISTICS' as VehicleTaskType,
    taskName: '',
    taskDescription: '',
    vehicleId: '',
    driverId: '',
    plannedStartAt: '',
    plannedEndAt: '',
    startLocationId: '',
    endLocationId: '',
    remark: ''
  })
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增车辆任务的权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: VehicleTaskVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑车辆任务的权限')
    return
  }
  if (row.taskStatus !== 'REGISTERED') {
    ElMessage.warning('仅已登记的任务可编辑')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  Object.assign(form, {
    siteId: row.siteId ? String(row.siteId) : '',
    taskType: (row.taskType || 'LOGISTICS') as VehicleTaskType,
    taskName: row.taskName ?? '',
    taskDescription: row.taskDescription ?? '',
    vehicleId: row.vehicleId ? String(row.vehicleId) : '',
    driverId: row.driverId ? String(row.driverId) : '',
    plannedStartAt: formatDateTime(row.plannedStartAt) === '—' ? '' : formatDateTime(row.plannedStartAt),
    plannedEndAt: formatDateTime(row.plannedEndAt) === '—' ? '' : formatDateTime(row.plannedEndAt),
    startLocationId: row.startLocationId ? String(row.startLocationId) : '',
    endLocationId: row.endLocationId ? String(row.endLocationId) : '',
    remark: row.remark ?? ''
  })
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function submitForm(): Promise<void> {
  if (submitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存车辆任务')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      siteId: form.siteId.trim(),
      taskType: form.taskType,
      taskName: form.taskName.trim(),
      taskDescription: form.taskDescription.trim() || null,
      vehicleId: form.vehicleId.trim() || null,
      driverId: form.driverId.trim() || null,
      plannedStartAt: form.plannedStartAt || null,
      plannedEndAt: form.plannedEndAt || null,
      startLocationId: form.startLocationId.trim() || null,
      endLocationId: form.endLocationId.trim() || null,
      remark: form.remark.trim() || null
    }
    if (formMode.value === 'edit') {
      await updateVehicleTask(currentId.value, payload)
      ElMessage.success('车辆任务已更新')
    } else {
      await createVehicleTask(payload)
      ElMessage.success('车辆任务已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<VehicleTaskVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getVehicleTask(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: VehicleTaskVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆任务详情的权限')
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
    detailId.value = ''
    detail.value = null
  }
}

// ---------------------------------------------------------------- 派车

const assignVisible = ref(false)
const assignSubmitting = ref(false)
const assignRow = ref<VehicleTaskVO | null>(null)
const assignForm = reactive({
  vehicleId: '',
  driverId: ''
})

function openAssign(row: VehicleTaskVO): void {
  if (!hasPermission(PERM.assign)) {
    ElMessage.warning('当前用户没有派车的权限')
    return
  }
  if (row.taskStatus !== 'REGISTERED') {
    ElMessage.warning('仅已登记的任务可派车')
    return
  }
  assignRow.value = row
  assignForm.vehicleId = row.vehicleId ? String(row.vehicleId) : ''
  assignForm.driverId = row.driverId ? String(row.driverId) : ''
  assignVisible.value = true
}

async function submitAssign(): Promise<void> {
  if (assignSubmitting.value) return
  const row = assignRow.value
  if (!row) return
  const vehicleId = assignForm.vehicleId.trim()
  const driverId = assignForm.driverId.trim()
  if (vehicleId === '') {
    ElMessage.warning('请输入车辆ID')
    return
  }
  if (!/^\d+$/.test(vehicleId) || Number(vehicleId) <= 0) {
    ElMessage.warning('车辆ID必须为正整数')
    return
  }
  if (driverId !== '' && (!/^\d+$/.test(driverId) || Number(driverId) <= 0)) {
    ElMessage.warning('司机ID必须为正整数')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法派车')
    return
  }
  assignSubmitting.value = true
  try {
    await assignVehicleTask(row.id, {
      companyId: companyKey.value,
      vehicleId,
      driverId: driverId || null
    })
    ElMessage.success('任务已派车')
    assignVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    assignSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 开始 / 完成 / 取消

type SimpleAction = 'start' | 'complete' | 'cancel'

const actionBusyId = ref('')

const SIMPLE_ACTION_CONFIG: Record<
  SimpleAction,
  { perm: string; title: string; tip: string; confirmText: string; successText: string }
> = {
  start: {
    perm: PERM.start,
    title: '开始任务',
    tip: '确认开始该车辆任务？任务状态将变为执行中。',
    confirmText: '确认开始',
    successText: '任务已开始'
  },
  complete: {
    perm: PERM.complete,
    title: '完成任务',
    tip: '确认完成该车辆任务？任务状态将变为已完成。',
    confirmText: '确认完成',
    successText: '任务已完成'
  },
  cancel: {
    perm: PERM.cancel,
    title: '取消任务',
    tip: '确认取消该车辆任务？取消后不可恢复。',
    confirmText: '确认取消',
    successText: '任务已取消'
  }
}

async function runSimpleAction(row: VehicleTaskVO, action: SimpleAction): Promise<void> {
  const config = SIMPLE_ACTION_CONFIG[action]
  if (!hasPermission(config.perm)) {
    ElMessage.warning(`当前用户没有${config.title}的权限`)
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法执行操作')
    return
  }
  try {
    await ElMessageBox.confirm(config.tip, config.title, {
      type: action === 'cancel' ? 'warning' : 'info',
      confirmButtonText: config.confirmText,
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  if (actionBusyId.value !== '') return
  actionBusyId.value = row.id
  try {
    if (action === 'start') {
      await startVehicleTask(row.id, companyKey.value)
    } else if (action === 'complete') {
      await completeVehicleTask(row.id, companyKey.value)
    } else {
      await cancelVehicleTask(row.id, companyKey.value)
    }
    ElMessage.success(config.successText)
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusyId.value = ''
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  assignVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detailId.value = ''
  detail.value = null
  assignRow.value = null
  actionBusyId.value = ''
  query.pageNum = 1
  query.siteId = ''
  query.vehicleId = ''
  query.driverId = ''
  query.taskType = ''
  query.taskStatus = ''
  query.keyword = ''
  rows.value = []
  total.value = 0
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="veh-task-page app-container">

    <el-card shadow="never" class="veh-task-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="站点">
          <GadRefInput v-model="query.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" style="width: 115px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 115px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="司机">
          <GadRefInput v-model="query.driverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择司机" style="width: 115px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="任务类型">
          <el-select v-model="query.taskType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in TASK_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="任务状态">
          <el-select v-model="query.taskStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in TASK_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="任务单号/名称">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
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
        <div class="veh-task-page__toolbar">
          <span class="veh-task-page__title">车辆任务</span>
          <div class="veh-task-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增任务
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
        empty-text="暂无车辆任务"
      >
        <el-table-column label="任务单号" prop="taskNo" width="160" show-overflow-tooltip />
        <el-table-column label="任务名称" prop="taskName" min-width="160" show-overflow-tooltip />
        <el-table-column label="站点" prop="siteId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.siteId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="任务类型" width="110" align="center">
          <template #default="{ row }">
            {{ taskTypeLabel(row.taskType) }}
          </template>
        </el-table-column>
        <el-table-column label="车辆ID" prop="vehicleId" width="100" show-overflow-tooltip />
        <el-table-column label="司机" prop="driverId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="driver" :value="row.driverId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="计划开始" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.plannedStartAt) }}
          </template>
        </el-table-column>
        <el-table-column label="计划结束" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.plannedEndAt) }}
          </template>
        </el-table-column>
        <el-table-column label="任务状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="taskStatusTagType(row.taskStatus)" size="small">
              {{ taskStatusLabel(row.taskStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="确认人" prop="confirmedBy" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="确认时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.confirmedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.taskStatus === 'REGISTERED'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.assign) && row.taskStatus === 'REGISTERED'"
              link
              type="warning"
              size="small"
              @click="openAssign(row)"
            >
              派车
            </el-button>
            <el-button
              v-if="hasPermission(PERM.start) && row.taskStatus === 'ASSIGNED'"
              link
              type="success"
              size="small"
              :loading="actionBusyId === row.id"
              @click="runSimpleAction(row, 'start')"
            >
              开始
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && row.taskStatus === 'IN_PROGRESS'"
              link
              type="success"
              size="small"
              :loading="actionBusyId === row.id"
              @click="runSimpleAction(row, 'complete')"
            >
              完成
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.cancel)
                  && (row.taskStatus === 'REGISTERED' || row.taskStatus === 'ASSIGNED')
              "
              link
              type="danger"
              size="small"
              :loading="actionBusyId === row.id"
              @click="runSimpleAction(row, 'cancel')"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="veh-task-page__pagination">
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

    <el-dialog
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑车辆任务' : '新增车辆任务'"
      width="780px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-task-page__form-alert"
        title="新建任务初始状态为已登记；车辆/司机可在登记阶段选填，派车时须指定可用车辆；计划结束时间若填写须晚于计划开始时间。"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="站点" prop="siteId">
              <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="任务类型" prop="taskType">
              <el-select v-model="form.taskType" style="width: 100%">
                <el-option
                  v-for="item in TASK_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="任务名称" prop="taskName">
              <el-input v-model="form.taskName" maxlength="128" placeholder="任务名称" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车辆ID" prop="vehicleId">
              <el-input v-model="form.vehicleId" maxlength="19" placeholder="选填，数字车辆ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="司机" prop="driverId">
              <GadRefInput v-model="form.driverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择司机" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划开始时间">
              <el-date-picker
                v-model="form.plannedStartAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划结束时间" prop="plannedEndAt">
              <el-date-picker
                v-model="form.plannedEndAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选填，晚于开始时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="起始地点" prop="startLocationId">
              <GadRefInput v-model="form.startLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择起始地点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="目的地点" prop="endLocationId">
              <GadRefInput v-model="form.endLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择目的地点" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="任务描述" prop="taskDescription">
              <el-input
                v-model="form.taskDescription"
                type="textarea"
                :rows="2"
                maxlength="2000"
                show-word-limit
                placeholder="选填"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input
                v-model="form.remark"
                type="textarea"
                :rows="2"
                maxlength="1000"
                show-word-limit
                placeholder="选填"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="veh-task-page__dialog-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '保存' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="车辆任务详情"
      size="740px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-task-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="任务ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="任务单号">{{ detail.taskNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="任务类型">
              {{ taskTypeLabel(detail.taskType) }}
            </el-descriptions-item>
            <el-descriptions-item label="任务状态">
              <el-tag :type="taskStatusTagType(detail.taskStatus)" size="small">
                {{ taskStatusLabel(detail.taskStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="任务名称" :span="2">
              {{ detail.taskName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="司机"><GadRefLabel kind="driver" :value="detail.driverId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="请求人">
              <GadRefLabel kind="person" :value="detail.requestedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="请求时间">
              {{ formatDateTime(detail.requestedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="计划开始时间">
              {{ formatDateTime(detail.plannedStartAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="计划结束时间">
              {{ formatDateTime(detail.plannedEndAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="起始地点">
              <GadRefLabel kind="location" :value="detail.startLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="目的地点">
              <GadRefLabel kind="location" :value="detail.endLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="确认人">
              <GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="确认时间">
              {{ formatDateTime(detail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="任务描述" :span="2">
              {{ detail.taskDescription || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ detail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无任务详情" />
      </div>
      <template #footer>
        <div class="veh-task-page__dialog-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="assignVisible"
      title="任务派车"
      width="540px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-task-page__form-alert"
        title="派车必须指定可用车辆（未删除且非已报废）；司机选填，若填写须为有效司机。派车后任务状态变为已派车。"
      />
      <el-form label-width="100px">
        <el-form-item label="任务单号">
          <el-input :model-value="assignRow?.taskNo || '—'" disabled />
        </el-form-item>
        <el-form-item label="车辆ID" required>
          <el-input v-model="assignForm.vehicleId" maxlength="19" placeholder="数字车辆ID" />
        </el-form-item>
        <el-form-item label="司机">
          <GadRefInput v-model="assignForm.driverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择司机" />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="veh-task-page__dialog-footer">
          <el-button @click="assignVisible = false">取 消</el-button>
          <el-button type="primary" :loading="assignSubmitting" @click="submitAssign">
            确认派车
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.veh-task-page__alert {
  margin-bottom: 12px;
}

.veh-task-page__filter {
  margin-bottom: 12px;
}

.veh-task-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-task-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-task-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-task-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.veh-task-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-task-page__form-alert {
  margin-bottom: 12px;
}

.veh-task-page__detail {
  min-height: 180px;
}

.veh-task-page__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
