<script setup name="GadVisitorReception" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelReception,
  completeReception,
  createReception,
  getReception,
  listAppointmentOptions,
  listReceptions,
  startReception,
  updateReception
} from '@/api/gad/visitor/reception'
import type {
  Id,
  VisitorAppointmentOption,
  VisitorReceptionStaffInput,
  VisitorReceptionStaffVO,
  VisitorReceptionStatus,
  VisitorReceptionUpdatePayload,
  VisitorReceptionUpsertPayload,
  VisitorReceptionVO
} from '@/types/gad/visitor/reception'
import {
  RECEPTION_STAFF_ROLE_OPTIONS,
  RECEPTION_STATUS_LABELS,
  RECEPTION_TYPE_OPTIONS,
  receptionStatusLabel,
  receptionStatusTagType,
  receptionTypeLabel
} from '@/types/gad/visitor/reception'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05.1.8 接待安排页（menuDir = reception）。
 *
 * 口径（与后端 `/gad/visitor/reception` 合同一致）：
 * - 状态：PLANNED 已计划 / READY 已就绪 / IN_PROGRESS 接待中 / COMPLETED 已完成 / CANCELLED 已取消；
 * - 动作按状态 + 权限码显隐：编辑与开始接待（PLANNED/READY）、完成接待（IN_PROGRESS，结果必填 ≤2000 字）、
 *   取消（PLANNED/READY，原因必填）；
 * - 新建/编辑表单：appointmentId 在有 appointment:list 权限时用下拉（否则手填），
 *   接待类型与人员角色支持自由输入；staff 随请求嵌套提交；
 * - 写接口均带 Idempotency-Key，编辑与状态动作携带 version。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:visitor:reception:list',
  query: 'gad:visitor:reception:query',
  add: 'gad:visitor:reception:add',
  edit: 'gad:visitor:reception:edit',
  start: 'gad:visitor:reception:start',
  complete: 'gad:visitor:reception:complete',
  cancel: 'gad:visitor:reception:cancel',
  appointmentList: 'gad:visitor:appointment:list'
} as const

const RESULT_MAX_LENGTH = 2000

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

/** 后端时间串 → 日期时间选择器值（空值返回空串） */
function toDateTimeValue(value?: string | null): string {
  if (!value) return ''
  const text = formatDateTime(value)
  return text === '—' ? '' : text
}

/** 文本框 / 下拉清空（可能为 undefined/null）后的安全 trim */
function textOf(value?: string | null): string {
  return (value ?? '').trim()
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<VisitorReceptionVO[]>([])
const total = ref(0)
const busy = ref(false)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: '' as VisitorReceptionStatus | '',
  receptionType: '',
  receptionEmployeeId: '',
  dateRange: null as [string, string] | null
})

/** 竞态守卫：翻页 / 切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询接待安排')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有接待安排查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReceptions({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      status: query.status || undefined,
      receptionType: query.receptionType.trim() || undefined,
      receptionEmployeeId: query.receptionEmployeeId.trim() || undefined,
      dateFrom: query.dateRange?.[0],
      dateTo: query.dateRange?.[1]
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
  query.keyword = ''
  query.status = ''
  query.receptionType = ''
  query.receptionEmployeeId = ''
  query.dateRange = null
  query.pageNum = 1
  void getList()
}

function canEdit(row: VisitorReceptionVO): boolean {
  return (row.status === 'PLANNED' || row.status === 'READY') && checkPermi([PERM.edit])
}

// ---------------------------------------------------------------- 新建 / 编辑对话框

interface StaffRow {
  employeeId: Id
  staffRole: string
  startAt: string
  endAt: string
  remark: string
}

interface ReceptionFormState {
  appointmentId: Id
  receptionType: string
  receptionDeptId: Id
  receptionEmployeeId: Id
  backupEmployeeId: Id
  plannedStartAt: string
  plannedEndAt: string
  receptionLocationId: Id
  receptionPlan: string
  remark: string
}

const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const editingId = ref<Id>('')
const formVersion = ref<number | undefined>(undefined)
const formRef = ref<FormInstance>()
const saving = ref(false)

const form = reactive<ReceptionFormState>({
  appointmentId: '',
  receptionType: 'NORMAL',
  receptionDeptId: '',
  receptionEmployeeId: '',
  backupEmployeeId: '',
  plannedStartAt: '',
  plannedEndAt: '',
  receptionLocationId: '',
  receptionPlan: '',
  remark: ''
})

const staffRows = ref<StaffRow[]>([])

const rules = reactive<FormRules>({
  appointmentId: [{ required: true, message: '请选择或填写预约 ID', trigger: ['blur', 'change'] }],
  receptionEmployeeId: [{ required: true, message: '请输入接待人员 ID', trigger: 'blur' }],
  plannedStartAt: [{ required: true, message: '请选择计划开始时间', trigger: 'change' }]
})

const appointmentOptions = ref<VisitorAppointmentOption[]>([])
const appointmentLoading = ref(false)

function appointmentOptionLabel(item: VisitorAppointmentOption): string {
  return `${item.appointmentNo || '—'}｜${item.visitSubject || '—'}｜${item.visitorName || '—'}`
}

async function loadAppointments(): Promise<void> {
  if (companyKey.value === '' || !checkPermi([PERM.appointmentList])) return
  appointmentLoading.value = true
  try {
    const options = await listAppointmentOptions({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    appointmentOptions.value = options
  } catch (error) {
    appointmentOptions.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    appointmentLoading.value = false
  }
}

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新建接待安排')
    return
  }
  if (!checkPermi([PERM.add])) {
    ElMessage.warning('当前用户没有新建接待安排权限')
    return
  }
  dialogMode.value = 'create'
  editingId.value = ''
  formVersion.value = undefined
  Object.assign(form, {
    appointmentId: '',
    receptionType: 'NORMAL',
    receptionDeptId: '',
    receptionEmployeeId: '',
    backupEmployeeId: '',
    plannedStartAt: '',
    plannedEndAt: '',
    receptionLocationId: '',
    receptionPlan: '',
    remark: ''
  })
  staffRows.value = []
  dialogVisible.value = true
  if (checkPermi([PERM.appointmentList])) {
    void loadAppointments()
  }
}

async function openEdit(row: VisitorReceptionVO): Promise<void> {
  if (busy.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法编辑接待安排')
    return
  }
  busy.value = true
  try {
    const detail = await getReception(row.id, companyKey.value)
    dialogMode.value = 'edit'
    editingId.value = detail.id
    formVersion.value = detail.version
    Object.assign(form, {
      appointmentId: detail.appointmentId ?? '',
      receptionType: detail.receptionType || 'NORMAL',
      receptionDeptId: detail.receptionDeptId ?? '',
      receptionEmployeeId: detail.receptionEmployeeId ?? '',
      backupEmployeeId: detail.backupEmployeeId ?? '',
      plannedStartAt: toDateTimeValue(detail.plannedStartAt),
      plannedEndAt: toDateTimeValue(detail.plannedEndAt),
      receptionLocationId: detail.receptionLocationId ?? '',
      receptionPlan: detail.receptionPlan ?? '',
      remark: detail.remark ?? ''
    })
    staffRows.value = (detail.staff ?? []).map(
      (item: VisitorReceptionStaffVO): StaffRow => ({
        employeeId: item.employeeId ?? '',
        staffRole: item.staffRole || 'ASSISTANT',
        startAt: toDateTimeValue(item.startAt),
        endAt: toDateTimeValue(item.endAt),
        remark: item.remark ?? ''
      })
    )
    dialogVisible.value = true
    if (checkPermi([PERM.appointmentList])) {
      void loadAppointments()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

function addStaff(): void {
  staffRows.value.push({ employeeId: '', staffRole: 'ASSISTANT', startAt: '', endAt: '', remark: '' })
}

function removeStaff(index: number): void {
  staffRows.value.splice(index, 1)
}

function validateStaff(): boolean {
  for (const [index, row] of staffRows.value.entries()) {
    if (textOf(row.employeeId) === '') {
      ElMessage.warning(`第 ${index + 1} 位接待人员缺少员工 ID`)
      return false
    }
  }
  return true
}

function buildPayload(): VisitorReceptionUpsertPayload {
  const staff: VisitorReceptionStaffInput[] = staffRows.value.map(
    (row: StaffRow): VisitorReceptionStaffInput => ({
      employeeId: textOf(row.employeeId),
      staffRole: textOf(row.staffRole) || 'ASSISTANT',
      startAt: row.startAt || undefined,
      endAt: row.endAt || undefined,
      remark: textOf(row.remark) || undefined
    })
  )
  return {
    companyId: companyKey.value,
    appointmentId: textOf(form.appointmentId),
    receptionType: textOf(form.receptionType) || 'NORMAL',
    receptionDeptId: textOf(form.receptionDeptId) || undefined,
    receptionEmployeeId: textOf(form.receptionEmployeeId),
    backupEmployeeId: textOf(form.backupEmployeeId) || undefined,
    plannedStartAt: form.plannedStartAt || '',
    plannedEndAt: form.plannedEndAt || undefined,
    receptionLocationId: textOf(form.receptionLocationId) || undefined,
    receptionPlan: textOf(form.receptionPlan) || undefined,
    remark: textOf(form.remark) || undefined,
    staff
  }
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  const formEl = formRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  if (textOf(form.appointmentId) === '') {
    ElMessage.warning('请选择或填写预约 ID')
    return
  }
  if (textOf(form.receptionEmployeeId) === '') {
    ElMessage.warning('请输入接待人员 ID')
    return
  }
  if (!form.plannedStartAt) {
    ElMessage.warning('请选择计划开始时间')
    return
  }
  if (!validateStaff()) return
  saving.value = true
  try {
    if (dialogMode.value === 'create') {
      await createReception(buildPayload())
      ElMessage.success('接待安排已创建')
    } else {
      if (formVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
        return
      }
      const payload: VisitorReceptionUpdatePayload = {
        ...buildPayload(),
        version: formVersion.value
      }
      await updateReception(editingId.value, payload)
      ElMessage.success('接待安排已保存')
    }
    dialogVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 状态动作

async function handleStart(row: VisitorReceptionVO): Promise<void> {
  if (busy.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法开始接待')
    return
  }
  if (!checkPermi([PERM.start])) {
    ElMessage.warning('当前用户没有开始接待权限')
    return
  }
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    await ElMessageBox.confirm(
      `确认开始接待 ${row.receptionNo || row.id}？`,
      '开始接待',
      { confirmButtonText: '开始接待', cancelButtonText: '取消', type: 'warning' }
    )
    await startReception(row.id, { companyId: companyKey.value, version: row.version })
    ElMessage.success('接待已开始')
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    busy.value = false
  }
}

const completeVisible = ref(false)
const completeTarget = ref<VisitorReceptionVO | null>(null)
const completeFormRef = ref<FormInstance>()
const completeSaving = ref(false)
const completeForm = reactive({
  result: ''
})
const completeRules = reactive<FormRules>({
  result: [
    { required: true, message: '请填写接待结果', trigger: 'blur' },
    { max: RESULT_MAX_LENGTH, message: `接待结果不能超过 ${RESULT_MAX_LENGTH} 字`, trigger: 'blur' }
  ]
})

function openComplete(row: VisitorReceptionVO): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法完成接待')
    return
  }
  if (!checkPermi([PERM.complete])) {
    ElMessage.warning('当前用户没有完成接待权限')
    return
  }
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  completeTarget.value = row
  completeForm.result = ''
  completeVisible.value = true
}

async function handleCompleteSubmit(): Promise<void> {
  if (completeSaving.value) return
  const target = completeTarget.value
  if (!target) return
  if (target.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const formEl = completeFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  const result = completeForm.result.trim()
  if (result === '') {
    ElMessage.warning('请填写接待结果')
    return
  }
  if (result.length > RESULT_MAX_LENGTH) {
    ElMessage.warning(`接待结果不能超过 ${RESULT_MAX_LENGTH} 字`)
    return
  }
  completeSaving.value = true
  try {
    await completeReception(target.id, {
      companyId: companyKey.value,
      version: target.version,
      result
    })
    ElMessage.success('接待已完成')
    completeVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    completeSaving.value = false
  }
}

async function handleCancel(row: VisitorReceptionVO): Promise<void> {
  if (busy.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法取消接待')
    return
  }
  if (!checkPermi([PERM.cancel])) {
    ElMessage.warning('当前用户没有取消接待权限')
    return
  }
  if (row.version === undefined) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  busy.value = true
  try {
    const { value } = await ElMessageBox.prompt(
      `取消接待 ${row.receptionNo || row.id}？取消原因必填。`,
      '取消接待',
      {
        inputType: 'textarea',
        inputPlaceholder: '取消原因（必填）',
        inputValidator: (text: string) => ((text ?? '').trim() !== '' ? true : '取消原因必填'),
        confirmButtonText: '确认取消',
        cancelButtonText: '返回',
        type: 'warning'
      }
    )
    const reason = String(value ?? '').trim()
    if (reason === '') {
      ElMessage.warning('取消原因必填')
      return
    }
    await cancelReception(row.id, {
      companyId: companyKey.value,
      version: row.version,
      reason
    })
    ElMessage.success('接待已取消')
    await getList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<VisitorReceptionVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: VisitorReceptionVO): Promise<void> {
  detail.value = null
  detailVisible.value = true
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const loaded = await getReception(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = loaded
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="app-container visitor-reception">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="vr__alert"
      title="接待安排覆盖计划、就绪、接待中、完成与取消全流程；接待人员可随单登记多名协作人员。"
      description="完成接待必须填写接待结果（不超过 2000 字）；取消仅对已计划 / 已就绪的接待开放且原因必填。"
    />

    <el-card shadow="never" class="vr__search">
      <el-form :inline="true" :model="query" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            placeholder="接待单号 / 预约 / 人员"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="(label, value) in RECEPTION_STATUS_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="接待类型">
          <el-input
            v-model="query.receptionType"
            clearable
            placeholder="NORMAL / VIP 等"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="接待人员">
          <GadRefInput v-model="query.receptionEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择接待人员" style="width: 150px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="日期">
          <el-date-picker
            v-model="query.dateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="vr__table">
      <div class="vr__toolbar">
        <el-button
          v-if="checkPermi([PERM.add])"
          type="primary"
          plain
          icon="Plus"
          @click="openCreate"
        >
          新建接待
        </el-button>
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </div>
      <el-table v-loading="loading" :data="rows" row-key="id" border>
        <el-table-column prop="receptionNo" label="接待单号" min-width="150" show-overflow-tooltip />
        <el-table-column prop="appointmentId" label="预约ID" width="110" show-overflow-tooltip />
        <el-table-column label="接待类型" width="100" align="center">
          <template #default="scope">{{ receptionTypeLabel(scope.row.receptionType) }}</template>
        </el-table-column>
        <el-table-column prop="receptionEmployeeId" label="接待人员" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="employee" :value="row.receptionEmployeeId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column prop="backupEmployeeId" label="备选人员" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="employee" :value="row.backupEmployeeId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="计划开始" width="160">
          <template #default="scope">{{ formatDateTime(scope.row.plannedStartAt) }}</template>
        </el-table-column>
        <el-table-column label="计划结束" width="160">
          <template #default="scope">{{ formatDateTime(scope.row.plannedEndAt) }}</template>
        </el-table-column>
        <el-table-column prop="receptionLocationId" label="接待地点" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.receptionLocationId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="scope">
            <el-tag :type="receptionStatusTagType(scope.row.status)" size="small">
              {{ receptionStatusLabel(scope.row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
          <template #default="scope">
            <el-button
              v-if="checkPermi([PERM.query])"
              link
              type="primary"
              @click="openDetail(scope.row)"
            >
              详情
            </el-button>
            <el-button
              v-if="canEdit(scope.row)"
              link
              type="primary"
              :disabled="busy"
              @click="openEdit(scope.row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="(scope.row.status === 'PLANNED' || scope.row.status === 'READY') && checkPermi([PERM.start])"
              link
              type="success"
              :disabled="busy"
              @click="handleStart(scope.row)"
            >
              开始接待
            </el-button>
            <el-button
              v-if="scope.row.status === 'IN_PROGRESS' && checkPermi([PERM.complete])"
              link
              type="primary"
              :disabled="busy"
              @click="openComplete(scope.row)"
            >
              完成接待
            </el-button>
            <el-button
              v-if="(scope.row.status === 'PLANNED' || scope.row.status === 'READY') && checkPermi([PERM.cancel])"
              link
              type="danger"
              :disabled="busy"
              @click="handleCancel(scope.row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="72" description="暂无接待安排" />
        </template>
      </el-table>
      <el-pagination
        :current-page="query.pageNum"
        :page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="vr__pagination"
        @size-change="(size: number) => { query.pageSize = size; query.pageNum = 1; getList() }"
        @current-change="(page: number) => { query.pageNum = page; getList() }"
      />
    </el-card>

    <!-- 新建 / 编辑对话框 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogMode === 'create' ? '新建接待' : '编辑接待'"
      width="900px"
      destroy-on-close
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="预约" prop="appointmentId">
              <el-select
                v-if="checkPermi([PERM.appointmentList])"
                v-model="form.appointmentId"
                filterable
                clearable
                :loading="appointmentLoading"
                placeholder="选择预约单"
                style="width: 100%"
              >
                <el-option
                  v-for="item in appointmentOptions"
                  :key="item.id"
                  :label="appointmentOptionLabel(item)"
                  :value="item.id"
                />
              </el-select>
              <el-input
                v-else
                v-model="form.appointmentId"
                clearable
                placeholder="请输入预约 ID"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接待类型" prop="receptionType">
              <el-select
                v-model="form.receptionType"
                filterable
                allow-create
                default-first-option
                placeholder="选择或输入接待类型"
                style="width: 100%"
              >
                <el-option
                  v-for="item in RECEPTION_TYPE_OPTIONS"
                  :key="item"
                  :label="receptionTypeLabel(item)"
                  :value="item"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接待部门">
              <GadRefInput v-model="form.receptionDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择接待部门" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接待人员" prop="receptionEmployeeId">
              <GadRefInput v-model="form.receptionEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择接待人员" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="备选人员">
              <GadRefInput v-model="form.backupEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择备选人员" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接待地点">
              <GadRefInput v-model="form.receptionLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择接待地点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划开始时间" prop="plannedStartAt">
              <el-date-picker
                v-model="form.plannedStartAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="计划开始时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划结束时间">
              <el-date-picker
                v-model="form.plannedEndAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="计划结束时间（可空）"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="接待计划">
          <el-input v-model="form.receptionPlan" type="textarea" :rows="2" maxlength="1000" show-word-limit />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="接待人员">
          <el-table :data="staffRows" border size="small" style="width: 100%">
            <el-table-column label="员工（必填）" min-width="130">
              <template #default="scope">
                <GadRefInput v-model="scope.row.employeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择员工（必填）" />
              </template>
            </el-table-column>
            <el-table-column label="角色" width="130">
              <template #default="scope">
                <el-select
                  v-model="scope.row.staffRole"
                  filterable
                  allow-create
                  default-first-option
                  placeholder="ASSISTANT"
                  style="width: 100%"
                >
                  <el-option
                    v-for="role in RECEPTION_STAFF_ROLE_OPTIONS"
                    :key="role"
                    :label="role"
                    :value="role"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="开始时间" width="190">
              <template #default="scope">
                <el-date-picker
                  v-model="scope.row.startAt"
                  type="datetime"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  placeholder="可空"
                  style="width: 100%"
                />
              </template>
            </el-table-column>
            <el-table-column label="结束时间" width="190">
              <template #default="scope">
                <el-date-picker
                  v-model="scope.row.endAt"
                  type="datetime"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  placeholder="可空"
                  style="width: 100%"
                />
              </template>
            </el-table-column>
            <el-table-column label="备注" min-width="120">
              <template #default="scope">
                <el-input v-model="scope.row.remark" placeholder="备注" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="70" align="center">
              <template #default="scope">
                <el-button link type="danger" @click="removeStaff(scope.$index)">删除</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <span class="vr__muted">暂无接待人员，可点击下方按钮添加</span>
            </template>
          </el-table>
          <el-button link type="primary" icon="Plus" class="vr__addline" @click="addStaff">
            添加接待人员
          </el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- 完成接待对话框 -->
    <el-dialog v-model="completeVisible" title="完成接待" width="560px" destroy-on-close>
      <el-form ref="completeFormRef" :model="completeForm" :rules="completeRules" label-width="90px">
        <el-form-item label="接待单号">
          <span>{{ completeTarget?.receptionNo || '—' }}</span>
        </el-form-item>
        <el-form-item label="接待结果" prop="result">
          <el-input
            v-model="completeForm.result"
            type="textarea"
            :rows="5"
            :maxlength="RESULT_MAX_LENGTH"
            show-word-limit
            placeholder="请填写接待结果（必填，不超过 2000 字）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="completeVisible = false">取消</el-button>
        <el-button type="primary" :loading="completeSaving" @click="handleCompleteSubmit">确认完成</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="接待安排详情" size="760px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="接待单号">{{ detail.receptionNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="receptionStatusTagType(detail.status)" size="small">
                {{ receptionStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="预约ID">{{ detail.appointmentId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="接待类型">{{ receptionTypeLabel(detail.receptionType) }}</el-descriptions-item>
            <el-descriptions-item label="接待部门"><GadRefLabel kind="department" :value="detail.receptionDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="接待人员"><GadRefLabel kind="employee" :value="detail.receptionEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="备选人员"><GadRefLabel kind="employee" :value="detail.backupEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="接待地点"><GadRefLabel kind="location" :value="detail.receptionLocationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="计划开始时间">{{ formatDateTime(detail.plannedStartAt) }}</el-descriptions-item>
            <el-descriptions-item label="计划结束时间">{{ formatDateTime(detail.plannedEndAt) }}</el-descriptions-item>
            <el-descriptions-item label="实际开始时间">{{ formatDateTime(detail.actualStartAt) }}</el-descriptions-item>
            <el-descriptions-item label="实际结束时间">{{ formatDateTime(detail.actualEndAt) }}</el-descriptions-item>
            <el-descriptions-item label="接待计划" :span="2">{{ detail.receptionPlan || '—' }}</el-descriptions-item>
            <el-descriptions-item label="接待结果" :span="2">{{ detail.receptionResult || '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          </el-descriptions>

          <div class="vr__section-title">接待人员</div>
          <el-table :data="detail.staff || []" border size="small">
            <el-table-column prop="employeeId" label="员工" min-width="120" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="employee" :value="row.employeeId" :company-id="companyKey" /></template></el-table-column>
            <el-table-column prop="staffRole" label="角色" width="110" />
            <el-table-column label="开始时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.startAt) }}</template>
            </el-table-column>
            <el-table-column label="结束时间" width="160">
              <template #default="scope">{{ formatDateTime(scope.row.endAt) }}</template>
            </el-table-column>
            <el-table-column prop="remark" label="备注" min-width="120" show-overflow-tooltip />
            <template #empty>
              <span class="vr__muted">无接待人员</span>
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.visitor-reception {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vr__search :deep(.el-form-item) {
  margin-bottom: 0;
}

.vr__toolbar {
  display: flex;
  justify-content: flex-start;
  gap: 8px;
  margin-bottom: 10px;
}

.vr__pagination {
  margin-top: 10px;
  justify-content: flex-end;
}

.vr__addline {
  margin-top: 6px;
}

.vr__section-title {
  margin: 14px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.vr__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
