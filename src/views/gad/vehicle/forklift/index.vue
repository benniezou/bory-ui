<script setup name="GadVehicleForklift" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  abnormalForkliftOperation,
  cancelForkliftOperation,
  completeForkliftOperation,
  createForkliftOperation,
  getForkliftOperation,
  listForkliftOperations
} from '@/api/gad/vehicle/forklift'
import {
  ABNORMAL_FLAG_OPTIONS,
  FORKLIFT_STATUS_OPTIONS,
  abnormalFlagLabel,
  abnormalFlagTagType,
  forkliftStatusLabel,
  forkliftStatusTagType,
  type ForkliftOperationVO
} from '@/types/gad/vehicle/forklift'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 叉车运行记录页（菜单组件 gad/vehicle/forklift/index）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（新增）、POST /{id}/complete（完成）、
 *   POST /{id}/abnormal（登记异常）、POST /{id}/cancel（取消）；
 * - 仅进行中（IN_PROGRESS）记录可完成、登记异常、取消；
 * - 操作司机需为同公司有效叉车司机且持有有效叉车证（由后端校验）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:forklift:list',
  query: 'gad:vehicle:forklift:query',
  add: 'gad:vehicle:forklift:add',
  complete: 'gad:vehicle:forklift:complete',
  abnormal: 'gad:vehicle:forklift:abnormal',
  cancel: 'gad:vehicle:forklift:cancel'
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
const rows = ref<ForkliftOperationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  siteId: '',
  vehicleId: '',
  operatorDriverId: '',
  operationStatus: '',
  abnormalFlag: '',
  dateFrom: '',
  dateTo: '',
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
    { label: '操作司机ID', value: query.operatorDriverId }
  ]) {
    if (item.value.trim() !== '' && !/^\d+$/.test(item.value.trim())) {
      ElMessage.warning(`${item.label}必须为数字`)
      return
    }
  }
  if (query.dateFrom !== '' && query.dateTo !== '' && query.dateFrom > query.dateTo) {
    ElMessage.warning('开始日期不能晚于结束日期')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listForkliftOperations({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      operatorDriverId: query.operatorDriverId.trim() || undefined,
      operationStatus: query.operationStatus || undefined,
      abnormalFlag: query.abnormalFlag || undefined,
      dateFrom: query.dateFrom || undefined,
      dateTo: query.dateTo || undefined,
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
  query.operatorDriverId = ''
  query.operationStatus = ''
  query.abnormalFlag = ''
  query.dateFrom = ''
  query.dateTo = ''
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

// ---------------------------------------------------------------- 新增

interface ForkliftFormModel {
  siteId: string
  vehicleId: string
  operatorDriverId: string
  taskId: string
  operationDate: string
  startAt: string
  startOperatingHours: number | undefined
  workLocationId: string
  workDescription: string
}

const formVisible = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<ForkliftFormModel>({
  siteId: '',
  vehicleId: '',
  operatorDriverId: '',
  taskId: '',
  operationDate: '',
  startAt: '',
  startOperatingHours: undefined,
  workLocationId: '',
  workDescription: ''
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

function validateStartHours(
  _rule: unknown,
  _value: unknown,
  callback: (error?: string | Error) => void
): void {
  if (form.startOperatingHours === undefined || form.startOperatingHours === null) {
    callback(new Error('请输入开始累计运行小时'))
    return
  }
  if (form.startOperatingHours < 0) {
    callback(new Error('开始累计运行小时不能为负数'))
    return
  }
  callback()
}

const rules: FormRules = {
  siteId: [{ validator: validateNumericId('站点ID', false), trigger: 'blur' }],
  vehicleId: [{ validator: validateNumericId('车辆ID', false), trigger: 'blur' }],
  operatorDriverId: [{ validator: validateNumericId('操作司机ID', false), trigger: 'blur' }],
  taskId: [{ validator: validateNumericId('任务ID', true), trigger: 'blur' }],
  operationDate: [{ required: true, message: '请选择作业日期', trigger: 'change' }],
  startAt: [{ required: true, message: '请选择开始时间', trigger: 'change' }],
  startOperatingHours: [{ validator: validateStartHours, trigger: 'change' }],
  workLocationId: [{ validator: validateNumericId('作业地点ID', true), trigger: 'blur' }],
  workDescription: [{ max: 1000, message: '作业内容不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    operatorDriverId: '',
    taskId: '',
    operationDate: '',
    startAt: '',
    startOperatingHours: undefined,
    workLocationId: '',
    workDescription: ''
  })
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增叉车运行记录的权限')
    return
  }
  resetForm()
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
    ElMessage.warning('缺少公司信息，无法新增叉车运行记录')
    return
  }
  if (form.startOperatingHours === undefined || form.startOperatingHours === null) {
    ElMessage.warning('请输入开始累计运行小时')
    return
  }
  submitting.value = true
  try {
    await createForkliftOperation({
      companyId: companyKey.value,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      operatorDriverId: form.operatorDriverId.trim(),
      taskId: form.taskId.trim() || null,
      operationDate: form.operationDate,
      startAt: form.startAt,
      startOperatingHours: form.startOperatingHours,
      workLocationId: form.workLocationId.trim() || null,
      workDescription: form.workDescription.trim() || null
    })
    ElMessage.success('叉车运行记录已创建')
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
const detail = ref<ForkliftOperationVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getForkliftOperation(detailId.value, companyKey.value)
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

async function openDetail(row: ForkliftOperationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看叉车运行详情的权限')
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

// ---------------------------------------------------------------- 动作（完成 / 异常 / 取消）

type ActionType = 'complete' | 'abnormal' | 'cancel'

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<ActionType>('complete')
const actionRow = ref<ForkliftOperationVO | null>(null)

const actionForm = reactive({
  endAt: '',
  endOperatingHours: undefined as number | undefined,
  workLocationId: '',
  workDescription: '',
  abnormalFlag: 0 as 0 | 1,
  abnormalDescription: '',
  reason: '',
  comment: '',
  remark: ''
})

const actionTitle = computed<string>(() => {
  if (actionType.value === 'complete') return '完成叉车运行'
  if (actionType.value === 'abnormal') return '登记叉车异常'
  return '取消叉车运行'
})

function resetActionForm(): void {
  Object.assign(actionForm, {
    endAt: '',
    endOperatingHours: undefined,
    workLocationId: '',
    workDescription: '',
    abnormalFlag: 0 as 0 | 1,
    abnormalDescription: '',
    reason: '',
    comment: '',
    remark: ''
  })
}

function openAction(row: ForkliftOperationVO, type: ActionType): void {
  const permMap: Record<ActionType, string> = {
    complete: PERM.complete,
    abnormal: PERM.abnormal,
    cancel: PERM.cancel
  }
  const labelMap: Record<ActionType, string> = {
    complete: '完成叉车运行',
    abnormal: '登记叉车异常',
    cancel: '取消叉车运行'
  }
  if (!hasPermission(permMap[type])) {
    ElMessage.warning(`当前用户没有${labelMap[type]}的权限`)
    return
  }
  if (row.operationStatus !== 'IN_PROGRESS') {
    ElMessage.warning('仅进行中的叉车运行记录可执行该操作')
    return
  }
  actionType.value = type
  actionRow.value = row
  resetActionForm()
  actionVisible.value = true
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法执行操作')
    return
  }
  if (actionType.value === 'complete') {
    if (actionForm.endOperatingHours === undefined || actionForm.endOperatingHours === null) {
      ElMessage.warning('请输入结束累计运行小时')
      return
    }
    const startHours = Number(row.startOperatingHours ?? 0)
    if (actionForm.endOperatingHours < startHours) {
      ElMessage.warning('结束累计运行小时不能小于开始累计运行小时')
      return
    }
    if (actionForm.endAt !== '') {
      const startAtText = formatDateTime(row.startAt)
      if (startAtText !== '—' && actionForm.endAt < startAtText) {
        ElMessage.warning('结束时间不能早于开始时间')
        return
      }
    }
    if (actionForm.workDescription.trim().length > 1000) {
      ElMessage.warning('作业内容不能超过 1000 个字符')
      return
    }
    if (actionForm.abnormalDescription.trim().length > 1000) {
      ElMessage.warning('异常说明不能超过 1000 个字符')
      return
    }
    actionSubmitting.value = true
    try {
      await completeForkliftOperation(row.id, {
        companyId: companyKey.value,
        endAt: actionForm.endAt || null,
        endOperatingHours: actionForm.endOperatingHours,
        workLocationId: actionForm.workLocationId.trim() || null,
        workDescription: actionForm.workDescription.trim() || null,
        abnormalFlag: actionForm.abnormalFlag,
        abnormalDescription: actionForm.abnormalDescription.trim() || null
      })
      ElMessage.success('叉车运行已完成')
      actionVisible.value = false
      void getList()
    } catch (error) {
      ElMessage.error(errorMessage(error))
    } finally {
      actionSubmitting.value = false
    }
    return
  }
  if (actionType.value === 'abnormal') {
    const description = actionForm.abnormalDescription.trim()
    if (description === '') {
      ElMessage.warning('请输入异常说明')
      return
    }
    if (description.length > 1000) {
      ElMessage.warning('异常说明不能超过 1000 个字符')
      return
    }
    actionSubmitting.value = true
    try {
      await abnormalForkliftOperation(row.id, {
        companyId: companyKey.value,
        abnormalDescription: description
      })
      ElMessage.success('叉车异常已登记')
      actionVisible.value = false
      void getList()
    } catch (error) {
      ElMessage.error(errorMessage(error))
    } finally {
      actionSubmitting.value = false
    }
    return
  }
  if (
    actionForm.reason.trim().length > 500
    || actionForm.comment.trim().length > 500
    || actionForm.remark.trim().length > 500
  ) {
    ElMessage.warning('取消原因/备注不能超过 500 个字符')
    return
  }
  actionSubmitting.value = true
  try {
    await cancelForkliftOperation(row.id, {
      companyId: companyKey.value,
      reason: actionForm.reason.trim() || null,
      comment: actionForm.comment.trim() || null,
      remark: actionForm.remark.trim() || null
    })
    ElMessage.success('叉车运行已取消')
    actionVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  actionVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detailId.value = ''
  detail.value = null
  actionRow.value = null
  query.pageNum = 1
  query.siteId = ''
  query.vehicleId = ''
  query.operatorDriverId = ''
  query.operationStatus = ''
  query.abnormalFlag = ''
  query.dateFrom = ''
  query.dateTo = ''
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
  <div class="veh-forklift-page app-container">

    <el-card shadow="never" class="veh-forklift-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="站点">
          <GadRefInput v-model="query.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" style="width: 120px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="操作司机">
          <GadRefInput v-model="query.operatorDriverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择操作司机" style="width: 120px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="运行状态">
          <el-select v-model="query.operationStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in FORKLIFT_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="异常标记">
          <el-select v-model="query.abnormalFlag" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ABNORMAL_FLAG_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="作业日期从">
          <el-date-picker
            v-model="query.dateFrom"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="开始日期"
            style="width: 150px"
          />
        </el-form-item>
        <el-form-item label="至">
          <el-date-picker
            v-model="query.dateTo"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="结束日期"
            style="width: 150px"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
            style="width: 160px"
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
        <div class="veh-forklift-page__toolbar">
          <span class="veh-forklift-page__title">叉车运行记录</span>
          <div class="veh-forklift-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增运行记录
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
        empty-text="暂无叉车运行记录"
      >
        <el-table-column label="运行单号" prop="operationNo" width="160" show-overflow-tooltip />
        <el-table-column label="车辆ID" prop="vehicleId" width="110" show-overflow-tooltip />
        <el-table-column label="站点" prop="siteId" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.siteId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="操作司机" prop="operatorDriverId" width="120" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="driver" :value="row.operatorDriverId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="作业日期" width="110">
          <template #default="{ row }">
            {{ row.operationDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="开始时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.startAt) }}
          </template>
        </el-table-column>
        <el-table-column label="结束时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.endAt) }}
          </template>
        </el-table-column>
        <el-table-column label="开始工时" width="100" align="right">
          <template #default="{ row }">
            {{ row.startOperatingHours ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="结束工时" width="100" align="right">
          <template #default="{ row }">
            {{ row.endOperatingHours ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="用时" width="90" align="right">
          <template #default="{ row }">
            {{ row.operatingHoursUsed ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="运行状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="forkliftStatusTagType(row.operationStatus)" size="small">
              {{ forkliftStatusLabel(row.operationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常标记" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="abnormalFlagTagType(row.abnormalFlag)" size="small">
              {{ abnormalFlagLabel(row.abnormalFlag) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="230" fixed="right">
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
              v-if="hasPermission(PERM.complete) && row.operationStatus === 'IN_PROGRESS'"
              link
              type="success"
              size="small"
              @click="openAction(row, 'complete')"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.abnormal) && row.operationStatus === 'IN_PROGRESS'"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'abnormal')"
            >
              登记异常
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && row.operationStatus === 'IN_PROGRESS'"
              link
              type="danger"
              size="small"
              @click="openAction(row, 'cancel')"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="veh-forklift-page__pagination">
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
      title="新增叉车运行记录"
      width="760px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-forklift-page__form-alert"
        title="操作司机须为有效叉车司机（FORKLIFT_OPERATOR/BOTH、ACTIVE、QUALIFIED），且持有作业日期内有效的叉车证；车辆不可为已报废状态。"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="站点" prop="siteId">
              <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车辆ID" prop="vehicleId">
              <el-input v-model="form.vehicleId" maxlength="19" placeholder="数字车辆ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="操作司机" prop="operatorDriverId">
              <GadRefInput v-model="form.operatorDriverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择操作司机" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="任务ID" prop="taskId">
              <el-input v-model="form.taskId" maxlength="19" placeholder="选填，数字任务ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="作业日期" prop="operationDate">
              <el-date-picker
                v-model="form.operationDate"
                type="date"
                value-format="YYYY-MM-DD"
                format="YYYY-MM-DD"
                placeholder="选择日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开始时间" prop="startAt">
              <el-date-picker
                v-model="form.startAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选择开始时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开始累计运行小时" prop="startOperatingHours">
              <el-input-number
                v-model="form.startOperatingHours"
                :min="0"
                :precision="2"
                :step="0.5"
                controls-position="right"
                placeholder="不小于 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="作业地点" prop="workLocationId">
              <GadRefInput v-model="form.workLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择作业地点" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="作业内容" prop="workDescription">
              <el-input
                v-model="form.workDescription"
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
        <div class="veh-forklift-page__dialog-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="叉车运行记录详情"
      size="740px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-forklift-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="记录ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="运行单号">
              {{ detail.operationNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="操作司机">
              <GadRefLabel kind="driver" :value="detail.operatorDriverId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="任务ID">{{ detail.taskId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="作业日期">
              {{ detail.operationDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="开始时间">
              {{ formatDateTime(detail.startAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="结束时间">
              {{ formatDateTime(detail.endAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="开始累计运行小时">
              {{ detail.startOperatingHours ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="结束累计运行小时">
              {{ detail.endOperatingHours ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="本次运行小时">
              {{ detail.operatingHoursUsed ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="作业地点">
              <GadRefLabel kind="location" :value="detail.workLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="运行状态">
              <el-tag :type="forkliftStatusTagType(detail.operationStatus)" size="small">
                {{ forkliftStatusLabel(detail.operationStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="异常标记">
              <el-tag :type="abnormalFlagTagType(detail.abnormalFlag)" size="small">
                {{ abnormalFlagLabel(detail.abnormalFlag) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="记录人">
              <GadRefLabel kind="person" :value="detail.recordedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="作业内容" :span="2">
              {{ detail.workDescription || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="异常说明" :span="2">
              {{ detail.abnormalDescription || '—' }}
            </el-descriptions-item>
          </el-descriptions>
          <div v-if="detail.operationStatus === 'IN_PROGRESS'" class="veh-forklift-page__detail-actions">
            <el-button
              v-if="hasPermission(PERM.complete)"
              type="success"
              size="small"
              @click="openAction(detail, 'complete')"
            >
              完成运行
            </el-button>
            <el-button
              v-if="hasPermission(PERM.abnormal)"
              type="warning"
              size="small"
              @click="openAction(detail, 'abnormal')"
            >
              登记异常
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel)"
              type="danger"
              size="small"
              @click="openAction(detail, 'cancel')"
            >
              取消运行
            </el-button>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无运行记录详情" />
      </div>
      <template #footer>
        <div class="veh-forklift-page__dialog-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      :title="actionTitle"
      width="620px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        v-if="actionType === 'complete'"
        type="info"
        :closable="false"
        show-icon
        class="veh-forklift-page__form-alert"
        title="结束累计运行小时不能小于开始累计运行小时；结束时间不填默认当前时间，且不能早于开始时间。"
      />
      <el-alert
        v-else-if="actionType === 'abnormal'"
        type="warning"
        :closable="false"
        show-icon
        class="veh-forklift-page__form-alert"
        title="登记异常后运行状态变为异常（ABNORMAL），异常标记置为异常，异常说明必填。"
      />
      <el-alert
        v-else
        type="warning"
        :closable="false"
        show-icon
        class="veh-forklift-page__form-alert"
        title="取消后运行状态变为已取消（CANCELLED）。"
      />

      <el-form label-width="130px">
        <template v-if="actionType === 'complete'">
          <el-form-item label="结束时间">
            <el-date-picker
              v-model="actionForm.endAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，默认当前时间"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="结束累计运行小时" required>
            <el-input-number
              v-model="actionForm.endOperatingHours"
              :min="0"
              :precision="2"
              :step="0.5"
              controls-position="right"
              placeholder="不小于开始累计运行小时"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="作业地点">
            <GadRefInput v-model="actionForm.workLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择作业地点" />
          </el-form-item>
          <el-form-item label="作业内容">
            <el-input
              v-model="actionForm.workDescription"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
          <el-form-item label="是否异常">
            <el-select v-model="actionForm.abnormalFlag" style="width: 160px">
              <el-option label="正常" :value="0" />
              <el-option label="异常" :value="1" />
            </el-select>
          </el-form-item>
          <el-form-item label="异常说明">
            <el-input
              v-model="actionForm.abnormalDescription"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </template>

        <template v-else-if="actionType === 'abnormal'">
          <el-form-item label="异常说明" required>
            <el-input
              v-model="actionForm.abnormalDescription"
              type="textarea"
              :rows="4"
              maxlength="1000"
              show-word-limit
              placeholder="请填写异常说明"
            />
          </el-form-item>
        </template>

        <template v-else>
          <el-form-item label="取消原因">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
          <el-form-item label="补充说明">
            <el-input
              v-model="actionForm.comment"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
          <el-form-item label="备注">
            <el-input
              v-model="actionForm.remark"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <div class="veh-forklift-page__dialog-footer">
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
.veh-forklift-page__alert {
  margin-bottom: 12px;
}

.veh-forklift-page__filter {
  margin-bottom: 12px;
}

.veh-forklift-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-forklift-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-forklift-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-forklift-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.veh-forklift-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-forklift-page__form-alert {
  margin-bottom: 12px;
}

.veh-forklift-page__detail {
  min-height: 180px;
}

.veh-forklift-page__detail-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.veh-forklift-page__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
