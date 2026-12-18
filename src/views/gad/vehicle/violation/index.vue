<script setup name="GadVehicleViolation" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelViolation,
  completeViolation,
  createViolation,
  disputeViolation,
  getViolation,
  handleViolation,
  listViolations,
  updateViolation
} from '@/api/gad/vehicle/violation'
import {
  RESPONSIBILITY_TYPE_OPTIONS,
  VIOLATION_STATUS_OPTIONS,
  responsibilityTypeLabel,
  violationStatusLabel,
  violationStatusTagType,
  type ViolationHandlingStatus,
  type ViolationResponsibilityType,
  type ViolationVO
} from '@/types/gad/vehicle/violation'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 车辆违章页（菜单组件 gad/vehicle/violation/index）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（新增）、PUT /{id}（编辑）、
 *   POST /{id}/handle（处理）、POST /{id}/dispute（申诉）、POST /{id}/complete（办结）、
 *   POST /{id}/cancel（取消）；
 * - 状态机：UNPROCESSED/DISPUTED→PROCESSING→COMPLETED；UNPROCESSED/PROCESSING→DISPUTED；
 *   UNPROCESSED/PROCESSING/DISPUTED→CANCELLED；
 * - 仅未处理/申诉中可编辑；新建初始状态为未处理；动作原因取第一个非空字段并截断 500。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:violation:list',
  query: 'gad:vehicle:violation:query',
  add: 'gad:vehicle:violation:add',
  edit: 'gad:vehicle:violation:edit',
  handle: 'gad:vehicle:violation:handle',
  dispute: 'gad:vehicle:violation:dispute',
  complete: 'gad:vehicle:violation:complete',
  cancel: 'gad:vehicle:violation:cancel'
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
const rows = ref<ViolationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  siteId: '',
  vehicleId: '',
  driverId: '',
  handlingStatus: '',
  responsibilityType: '',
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
    { label: '驾驶员ID', value: query.driverId }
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
    const result = await listViolations({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      driverId: query.driverId.trim() || undefined,
      handlingStatus: query.handlingStatus || undefined,
      responsibilityType: query.responsibilityType || undefined,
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
  query.handlingStatus = ''
  query.responsibilityType = ''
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

interface ViolationFormModel {
  siteId: string
  vehicleId: string
  driverId: string
  tripId: string
  violationAt: string
  violationLocation: string
  violationType: string
  violationDescription: string
  penaltyAmount: number | undefined
  currencyCode: string
  penaltyPoints: number | undefined
  responsibilityType: ViolationResponsibilityType | ''
  expenseId: string
  fileRelationId: string
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<ViolationFormModel>({
  siteId: '',
  vehicleId: '',
  driverId: '',
  tripId: '',
  violationAt: '',
  violationLocation: '',
  violationType: '',
  violationDescription: '',
  penaltyAmount: undefined,
  currencyCode: '',
  penaltyPoints: undefined,
  responsibilityType: '',
  expenseId: '',
  fileRelationId: '',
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

const rules: FormRules = {
  siteId: [{ validator: validateNumericId('站点ID', false), trigger: 'blur' }],
  vehicleId: [{ validator: validateNumericId('车辆ID', false), trigger: 'blur' }],
  driverId: [{ validator: validateNumericId('驾驶员ID', true), trigger: 'blur' }],
  tripId: [{ validator: validateNumericId('行程ID', true), trigger: 'blur' }],
  violationAt: [{ required: true, message: '请选择违章时间', trigger: 'change' }],
  violationLocation: [{ max: 500, message: '违章地点不能超过 500 个字符', trigger: 'blur' }],
  violationType: [
    { required: true, message: '请输入违章类型', trigger: 'blur' },
    { max: 64, message: '违章类型不能超过 64 个字符', trigger: 'blur' }
  ],
  violationDescription: [{ max: 2000, message: '违章描述不能超过 2000 个字符', trigger: 'blur' }],
  currencyCode: [{ max: 8, message: '币种代码不能超过 8 个字符', trigger: 'blur' }],
  expenseId: [{ validator: validateNumericId('费用ID', true), trigger: 'blur' }],
  fileRelationId: [{ validator: validateNumericId('附件关联ID', true), trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    driverId: '',
    tripId: '',
    violationAt: '',
    violationLocation: '',
    violationType: '',
    violationDescription: '',
    penaltyAmount: undefined,
    currencyCode: '',
    penaltyPoints: undefined,
    responsibilityType: '' as ViolationResponsibilityType | '',
    expenseId: '',
    fileRelationId: '',
    remark: ''
  })
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增车辆违章的权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: ViolationVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑车辆违章的权限')
    return
  }
  if (row.handlingStatus !== 'UNPROCESSED' && row.handlingStatus !== 'DISPUTED') {
    ElMessage.warning('仅未处理或申诉中的违章可编辑')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  Object.assign(form, {
    siteId: row.siteId ? String(row.siteId) : '',
    vehicleId: row.vehicleId ? String(row.vehicleId) : '',
    driverId: row.driverId ? String(row.driverId) : '',
    tripId: row.tripId ? String(row.tripId) : '',
    violationAt:
      formatDateTime(row.violationAt) === '—' ? '' : formatDateTime(row.violationAt),
    violationLocation: row.violationLocation ?? '',
    violationType: row.violationType ?? '',
    violationDescription: row.violationDescription ?? '',
    penaltyAmount:
      row.penaltyAmount === null || row.penaltyAmount === undefined
        ? undefined
        : Number(row.penaltyAmount),
    currencyCode: row.currencyCode ?? '',
    penaltyPoints: row.penaltyPoints ?? undefined,
    responsibilityType: (row.responsibilityType || '') as ViolationResponsibilityType | '',
    expenseId: row.expenseId ? String(row.expenseId) : '',
    fileRelationId: row.fileRelationId ? String(row.fileRelationId) : '',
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
    ElMessage.warning('缺少公司信息，无法保存车辆违章')
    return
  }
  if (form.penaltyAmount !== undefined && form.penaltyAmount !== null && form.penaltyAmount < 0) {
    ElMessage.warning('罚款金额不能为负数')
    return
  }
  if (form.penaltyPoints !== undefined && form.penaltyPoints !== null && form.penaltyPoints < 0) {
    ElMessage.warning('扣分不能为负数')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      driverId: form.driverId.trim() || null,
      tripId: form.tripId.trim() || null,
      violationAt: form.violationAt,
      violationLocation: form.violationLocation.trim() || null,
      violationType: form.violationType.trim(),
      violationDescription: form.violationDescription.trim() || null,
      penaltyAmount: form.penaltyAmount ?? null,
      currencyCode: form.currencyCode.trim() || null,
      penaltyPoints: form.penaltyPoints ?? null,
      responsibilityType: form.responsibilityType || null,
      expenseId: form.expenseId.trim() || null,
      fileRelationId: form.fileRelationId.trim() || null,
      remark: form.remark.trim() || null
    }
    if (formMode.value === 'edit') {
      await updateViolation(currentId.value, payload)
      ElMessage.success('车辆违章已更新')
    } else {
      await createViolation(payload)
      ElMessage.success('车辆违章已创建')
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
const detail = ref<ViolationVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getViolation(detailId.value, companyKey.value)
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

async function openDetail(row: ViolationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆违章详情的权限')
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

// ---------------------------------------------------------------- 动作

type ViolationActionType = 'handle' | 'dispute' | 'complete' | 'cancel'

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<ViolationActionType>('handle')
const actionRow = ref<ViolationVO | null>(null)
const actionForm = reactive({
  reason: '',
  comment: '',
  remark: ''
})

interface ActionConfig {
  perm: string
  title: string
  tip: string
}

const ACTION_CONFIG: Record<ViolationActionType, ActionConfig> = {
  handle: {
    perm: PERM.handle,
    title: '开始处理',
    tip: '确认开始处理该违章？处理状态将变为处理中。'
  },
  dispute: {
    perm: PERM.dispute,
    title: '提交申诉',
    tip: '确认对该违章发起申诉？处理状态将变为申诉中。'
  },
  complete: {
    perm: PERM.complete,
    title: '办结违章',
    tip: '确认办结该违章？处理状态将变为已完成，且记录处理人与处理时间。'
  },
  cancel: {
    perm: PERM.cancel,
    title: '取消违章',
    tip: '确认取消该违章？取消后不可恢复。'
  }
}

function resolveActionConfig(type: ViolationActionType): ActionConfig {
  return ACTION_CONFIG[type]
}

const actionTitle = computed<string>(() => resolveActionConfig(actionType.value).title)
const actionTip = computed<string>(() => resolveActionConfig(actionType.value).tip)

function openAction(row: ViolationVO, type: ViolationActionType): void {
  const config = ACTION_CONFIG[type]
  if (!hasPermission(config.perm)) {
    ElMessage.warning(`当前用户没有${config.title}的权限`)
    return
  }
  actionType.value = type
  actionRow.value = row
  actionForm.reason = ''
  actionForm.comment = ''
  actionForm.remark = ''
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
  if (
    actionForm.reason.trim().length > 500
    || actionForm.comment.trim().length > 500
    || actionForm.remark.trim().length > 500
  ) {
    ElMessage.warning('原因/备注不能超过 500 个字符')
    return
  }
  const payload = {
    companyId: companyKey.value,
    reason: actionForm.reason.trim() || null,
    comment: actionForm.comment.trim() || null,
    remark: actionForm.remark.trim() || null
  }
  actionSubmitting.value = true
  try {
    if (actionType.value === 'handle') {
      await handleViolation(row.id, payload)
    } else if (actionType.value === 'dispute') {
      await disputeViolation(row.id, payload)
    } else if (actionType.value === 'complete') {
      await completeViolation(row.id, payload)
    } else {
      await cancelViolation(row.id, payload)
    }
    ElMessage.success('违章状态已更新')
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
  query.driverId = ''
  query.handlingStatus = ''
  query.responsibilityType = ''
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
  <div class="veh-violation-page app-container">

    <el-card shadow="never" class="veh-violation-page__filter">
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
        <el-form-item label="驾驶员">
          <GadRefInput v-model="query.driverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择驾驶员" style="width: 115px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="处理状态">
          <el-select v-model="query.handlingStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in VIOLATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="责任类型">
          <el-select v-model="query.responsibilityType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in RESPONSIBILITY_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="违章单号/类型/地点">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
            style="width: 190px"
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
        <div class="veh-violation-page__toolbar">
          <span class="veh-violation-page__title">车辆违章</span>
          <div class="veh-violation-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增违章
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
        empty-text="暂无车辆违章"
      >
        <el-table-column label="违章单号" prop="violationNo" width="160" show-overflow-tooltip />
        <el-table-column label="车辆ID" prop="vehicleId" width="105" show-overflow-tooltip />
        <el-table-column label="驾驶员" prop="driverId" width="105" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="driver" :value="row.driverId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="违章时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.violationAt) }}
          </template>
        </el-table-column>
        <el-table-column label="违章类型" prop="violationType" min-width="130" show-overflow-tooltip />
        <el-table-column label="违章地点" prop="violationLocation" min-width="140" show-overflow-tooltip />
        <el-table-column label="罚款金额" width="105" align="right">
          <template #default="{ row }">
            {{ row.penaltyAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="扣分" width="75" align="center">
          <template #default="{ row }">
            {{ row.penaltyPoints ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="责任类型" width="110" align="center">
          <template #default="{ row }">
            {{ responsibilityTypeLabel(row.responsibilityType) }}
          </template>
        </el-table-column>
        <el-table-column label="处理状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="violationStatusTagType(row.handlingStatus)" size="small">
              {{ violationStatusLabel(row.handlingStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="处理人" prop="handledBy" width="105" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.handledBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="处理时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.handledAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="290" fixed="right">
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
              v-if="
                hasPermission(PERM.edit)
                  && (row.handlingStatus === 'UNPROCESSED' || row.handlingStatus === 'DISPUTED')
              "
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.handle)
                  && (row.handlingStatus === 'UNPROCESSED' || row.handlingStatus === 'DISPUTED')
              "
              link
              type="warning"
              size="small"
              @click="openAction(row, 'handle')"
            >
              处理
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.dispute)
                  && (row.handlingStatus === 'UNPROCESSED' || row.handlingStatus === 'PROCESSING')
              "
              link
              type="warning"
              size="small"
              @click="openAction(row, 'dispute')"
            >
              申诉
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && row.handlingStatus === 'PROCESSING'"
              link
              type="success"
              size="small"
              @click="openAction(row, 'complete')"
            >
              办结
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.cancel)
                  && (row.handlingStatus === 'UNPROCESSED'
                    || row.handlingStatus === 'PROCESSING'
                    || row.handlingStatus === 'DISPUTED')
              "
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

      <div class="veh-violation-page__pagination">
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
      :title="formMode === 'edit' ? '编辑车辆违章' : '新增车辆违章'"
      width="800px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-violation-page__form-alert"
        title="新建违章初始状态为未处理；仅未处理或申诉中的违章可编辑；车辆须为可用车辆，驾驶员、行程、费用与附件选填但须归属有效档案。"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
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
            <el-form-item label="驾驶员" prop="driverId">
              <GadRefInput v-model="form.driverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择驾驶员" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="行程ID" prop="tripId">
              <el-input v-model="form.tripId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="违章时间" prop="violationAt">
              <el-date-picker
                v-model="form.violationAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选择违章时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="违章类型" prop="violationType">
              <el-input v-model="form.violationType" maxlength="64" placeholder="如超速/违停" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="违章地点" prop="violationLocation">
              <el-input v-model="form.violationLocation" maxlength="500" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="罚款金额">
              <el-input-number
                v-model="form.penaltyAmount"
                :min="0"
                :precision="2"
                :step="100"
                controls-position="right"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种代码" prop="currencyCode">
              <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="扣分">
              <el-input-number
                v-model="form.penaltyPoints"
                :min="0"
                :precision="0"
                :step="1"
                controls-position="right"
                placeholder="选填，非负整数"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="责任类型">
              <el-select v-model="form.responsibilityType" clearable placeholder="选填" style="width: 100%">
                <el-option
                  v-for="item in RESPONSIBILITY_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="费用ID" prop="expenseId">
              <el-input v-model="form.expenseId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="附件关联ID" prop="fileRelationId">
              <el-input v-model="form.fileRelationId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="违章描述" prop="violationDescription">
              <el-input
                v-model="form.violationDescription"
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
        <div class="veh-violation-page__dialog-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '保存' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="车辆违章详情"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-violation-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="违章ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="违章单号">
              {{ detail.violationNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="驾驶员"><GadRefLabel kind="driver" :value="detail.driverId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="行程ID">{{ detail.tripId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="违章时间">
              {{ formatDateTime(detail.violationAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="违章类型">
              {{ detail.violationType || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="处理状态">
              <el-tag :type="violationStatusTagType(detail.handlingStatus)" size="small">
                {{ violationStatusLabel(detail.handlingStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="违章地点" :span="2">
              {{ detail.violationLocation || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="罚款金额">
              {{ detail.penaltyAmount ?? '—' }} {{ detail.currencyCode || '' }}
            </el-descriptions-item>
            <el-descriptions-item label="扣分">
              {{ detail.penaltyPoints ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="责任类型">
              {{ responsibilityTypeLabel(detail.responsibilityType) }}
            </el-descriptions-item>
            <el-descriptions-item label="处理人">
              <GadRefLabel kind="person" :value="detail.handledBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="处理时间">
              {{ formatDateTime(detail.handledAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="费用ID">
              {{ detail.expenseId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="附件关联ID">
              {{ detail.fileRelationId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建人">
              <GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="违章描述" :span="2">
              {{ detail.violationDescription || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ detail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无违章详情" />
      </div>
      <template #footer>
        <div class="veh-violation-page__dialog-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      :title="actionTitle"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-violation-page__form-alert"
        :title="actionTip"
      />
      <el-form label-width="100px">
        <el-form-item label="违章单号">
          <el-input :model-value="actionRow?.violationNo || '—'" disabled />
        </el-form-item>
        <el-form-item label="原因">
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
      </el-form>
      <template #footer>
        <div class="veh-violation-page__dialog-footer">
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
.veh-violation-page__alert {
  margin-bottom: 12px;
}

.veh-violation-page__filter {
  margin-bottom: 12px;
}

.veh-violation-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-violation-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-violation-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-violation-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.veh-violation-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-violation-page__form-alert {
  margin-bottom: 12px;
}

.veh-violation-page__detail {
  min-height: 180px;
}

.veh-violation-page__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
