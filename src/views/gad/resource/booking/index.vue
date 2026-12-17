<script setup name="GadResourceBooking" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelResourceBooking,
  checkinResourceBooking,
  checkoutResourceBooking,
  confirmResourceBooking,
  createResourceBooking,
  getResourceBooking,
  listResourceBookings,
  noshowResourceBooking,
  rejectResourceBooking,
  submitResourceBooking,
  updateResourceBooking
} from '@/api/gad/resource/booking'
import {
  RESOURCE_BOOKING_CANCELLABLE_STATUSES,
  RESOURCE_BOOKING_STATUS_OPTIONS,
  resourceBookingStatusLabel,
  resourceBookingStatusTagType,
  type ResourceBookingUpsertPayload,
  type ResourceBookingVO
} from '@/types/gad/resource/booking'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 办公资源共享预约页（菜单组件 gad/resource/booking/index）。
 *
 * - 列表按公司上下文展示预约单，支持资源、状态、申请人、关键字筛选；
 * - 仅草稿可编辑与提交，待确认可确认/拒绝，已确认可签到/未到场，使用中可签退，草稿/待确认/已确认可取消；
 * - 拒绝与取消必须填写原因（最多 500 字符）；提交、确认、签到、签退、未到场为无请求体动作。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:booking:list',
  query: 'gad:resource:booking:query',
  add: 'gad:resource:booking:add',
  edit: 'gad:resource:booking:edit',
  submit: 'gad:resource:booking:submit',
  confirm: 'gad:resource:booking:confirm',
  reject: 'gad:resource:booking:reject',
  checkin: 'gad:resource:booking:checkin',
  checkout: 'gad:resource:booking:checkout',
  cancel: 'gad:resource:booking:cancel',
  noshow: 'gad:resource:booking:noshow'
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

function isPositiveId(text: string): boolean {
  return /^[1-9]\d*$/.test(text)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ResourceBookingVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  resourceId: '',
  status: '',
  applicantId: '',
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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listResourceBookings({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      resourceId: query.resourceId.trim() || undefined,
      status: query.status.trim() || undefined,
      applicantId: query.applicantId.trim() || undefined,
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

function validateQueryIds(): string | null {
  const checks: Array<{ value: string; label: string }> = [
    { value: query.resourceId.trim(), label: '资源ID' },
    { value: query.applicantId.trim(), label: '申请人ID' }
  ]
  for (const item of checks) {
    if (item.value !== '' && !isPositiveId(item.value)) {
      return `${item.label}必须为正整数`
    }
  }
  return null
}

function handleQuery(): void {
  const message = validateQueryIds()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.resourceId = ''
  query.status = ''
  query.applicantId = ''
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

function canCancel(row: ResourceBookingVO): boolean {
  return row.status !== null && row.status !== undefined && RESOURCE_BOOKING_CANCELLABLE_STATUSES.includes(row.status)
}

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const saving = ref(false)
const currentId = ref('')

interface BookingFormState {
  resourceId: string
  applicantDeptId: string
  bookingPurpose: string
  startAt: string
  endAt: string
  bookingQty: number
  attendeeCount: number | null
  ruleVersion: number | null
}

const form = reactive<BookingFormState>({
  resourceId: '',
  applicantDeptId: '',
  bookingPurpose: '',
  startAt: '',
  endAt: '',
  bookingQty: 1,
  attendeeCount: null,
  ruleVersion: null
})

let formRequestSeq = 0

function resetForm(): void {
  form.resourceId = ''
  form.applicantDeptId = ''
  form.bookingPurpose = ''
  form.startAt = ''
  form.endAt = ''
  form.bookingQty = 1
  form.attendeeCount = null
  form.ruleVersion = null
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增资源预约权限')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  resetForm()
  form.resourceId = query.resourceId.trim()
  formMode.value = 'create'
  currentId.value = ''
  formVisible.value = true
}

async function openEdit(row: ResourceBookingVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资源预约权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的预约单可编辑')
    return
  }
  resetForm()
  formMode.value = 'edit'
  currentId.value = row.id
  form.resourceId = row.resourceId ?? ''
  form.applicantDeptId = row.applicantDeptId ?? ''
  form.bookingPurpose = row.bookingPurpose ?? ''
  form.startAt = row.startAt ?? ''
  form.endAt = row.endAt ?? ''
  form.bookingQty = row.bookingQty ?? 1
  form.attendeeCount = row.attendeeCount ?? null
  form.ruleVersion = row.ruleVersion ?? null
  formVisible.value = true
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getResourceBooking(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    form.resourceId = detail.resourceId ?? ''
    form.applicantDeptId = detail.applicantDeptId ?? ''
    form.bookingPurpose = detail.bookingPurpose ?? ''
    form.startAt = detail.startAt ?? ''
    form.endAt = detail.endAt ?? ''
    form.bookingQty = detail.bookingQty ?? 1
    form.attendeeCount = detail.attendeeCount ?? null
    form.ruleVersion = detail.ruleVersion ?? null
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    formRequestSeq += 1
    formLoading.value = false
  }
}

function validateForm(): string | null {
  const resourceId = form.resourceId.trim()
  if (resourceId === '') return '请输入资源ID'
  if (!isPositiveId(resourceId)) return '资源ID必须为正整数'
  const applicantDeptId = form.applicantDeptId.trim()
  if (applicantDeptId !== '' && !isPositiveId(applicantDeptId)) return '申请部门ID必须为正整数'
  const bookingPurpose = form.bookingPurpose.trim()
  if (bookingPurpose === '') return '请输入预约用途'
  if (bookingPurpose.length > 1000) return '预约用途长度不能超过 1000 个字符'
  const startAt = form.startAt.trim()
  if (startAt === '') return '请选择预约开始时间'
  const endAt = form.endAt.trim()
  if (endAt === '') return '请选择预约结束时间'
  if (startAt >= endAt) return '预约开始时间必须早于结束时间'
  if (!Number.isInteger(form.bookingQty) || form.bookingQty < 1) return '预约数量必须为正整数'
  if (form.attendeeCount !== null) {
    if (!Number.isInteger(form.attendeeCount) || form.attendeeCount < 0) return '参与人数必须为非负整数'
  }
  if (form.ruleVersion !== null) {
    if (!Number.isInteger(form.ruleVersion) || form.ruleVersion < 0) return '规则版本必须为非负整数'
  }
  return null
}

async function handleSubmit(): Promise<void> {
  if (saving.value) return
  const message = validateForm()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const payload: ResourceBookingUpsertPayload = {
    companyId: companyKey.value,
    resourceId: form.resourceId.trim(),
    applicantDeptId: form.applicantDeptId.trim() === '' ? null : form.applicantDeptId.trim(),
    bookingPurpose: form.bookingPurpose.trim(),
    startAt: form.startAt.trim(),
    endAt: form.endAt.trim(),
    bookingQty: form.bookingQty,
    attendeeCount: form.attendeeCount,
    ruleVersion: form.ruleVersion
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createResourceBooking(payload)
      ElMessage.success('资源预约创建成功')
    } else {
      await updateResourceBooking(currentId.value, payload)
      ElMessage.success('资源预约更新成功')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ResourceBookingVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getResourceBooking(id, companyKey.value)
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

function openDetail(row: ResourceBookingVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源预约详情的权限')
    return
  }
  detail.value = null
  detailVisible.value = true
  void loadDetail(row.id)
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 直接流转动作

type DirectBookingAction = 'submit' | 'confirm' | 'checkin' | 'checkout' | 'noshow'

const actingKey = ref('')

function directActionLabel(action: DirectBookingAction): string {
  if (action === 'submit') return '提交'
  if (action === 'confirm') return '确认'
  if (action === 'checkin') return '签到'
  if (action === 'checkout') return '签退'
  return '标记未到场'
}

function directActionPermission(action: DirectBookingAction): string {
  if (action === 'submit') return PERM.submit
  if (action === 'confirm') return PERM.confirm
  if (action === 'checkin') return PERM.checkin
  if (action === 'checkout') return PERM.checkout
  return PERM.noshow
}

async function runDirectAction(row: ResourceBookingVO, action: DirectBookingAction): Promise<void> {
  if (!hasPermission(directActionPermission(action))) {
    ElMessage.warning(`当前用户没有${directActionLabel(action)}资源预约的权限`)
    return
  }
  const key = `${row.id}:${action}`
  if (actingKey.value !== '') return
  try {
    await ElMessageBox.confirm(
      `确认对预约单「${row.bookingNo || row.id}」执行${directActionLabel(action)}操作吗？`,
      `${directActionLabel(action)}资源预约`,
      { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  actingKey.value = key
  try {
    if (action === 'submit') {
      await submitResourceBooking(row.id, companyKey.value)
    } else if (action === 'confirm') {
      await confirmResourceBooking(row.id, companyKey.value)
    } else if (action === 'checkin') {
      await checkinResourceBooking(row.id, companyKey.value)
    } else if (action === 'checkout') {
      await checkoutResourceBooking(row.id, companyKey.value)
    } else {
      await noshowResourceBooking(row.id, companyKey.value)
    }
    ElMessage.success(`预约${directActionLabel(action)}成功`)
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actingKey.value = ''
  }
}

// ---------------------------------------------------------------- 拒绝 / 取消（需填写原因）

const reasonVisible = ref(false)
const reasonSaving = ref(false)
const reasonMode = ref<'reject' | 'cancel'>('reject')
const reasonRow = ref<ResourceBookingVO | null>(null)
const reasonForm = reactive({
  reason: ''
})

function reasonActionLabel(mode: 'reject' | 'cancel'): string {
  return mode === 'reject' ? '拒绝' : '取消'
}

function openReason(row: ResourceBookingVO, mode: 'reject' | 'cancel'): void {
  if (mode === 'reject') {
    if (!hasPermission(PERM.reject)) {
      ElMessage.warning('当前用户没有拒绝资源预约的权限')
      return
    }
    if (row.status !== 'SUBMITTED') {
      ElMessage.warning('仅待确认的预约单可拒绝')
      return
    }
  } else {
    if (!hasPermission(PERM.cancel)) {
      ElMessage.warning('当前用户没有取消资源预约的权限')
      return
    }
    if (!canCancel(row)) {
      ElMessage.warning('当前状态不支持取消预约')
      return
    }
  }
  reasonRow.value = row
  reasonMode.value = mode
  reasonForm.reason = ''
  reasonVisible.value = true
}

function handleReasonVisibleChange(value: boolean): void {
  reasonVisible.value = value
  if (!value) {
    reasonSaving.value = false
    reasonRow.value = null
  }
}

async function handleReasonSubmit(): Promise<void> {
  if (reasonSaving.value) return
  const row = reasonRow.value
  if (row === null) return
  const reason = reasonForm.reason.trim()
  if (reason === '') {
    ElMessage.warning(`请填写${reasonActionLabel(reasonMode.value)}原因`)
    return
  }
  if (reason.length > 500) {
    ElMessage.warning('原因长度不能超过 500 个字符')
    return
  }
  reasonSaving.value = true
  try {
    if (reasonMode.value === 'reject') {
      await rejectResourceBooking(row.id, { reason }, companyKey.value)
    } else {
      await cancelResourceBooking(row.id, { cancelReason: reason }, companyKey.value)
    }
    ElMessage.success(`预约${reasonActionLabel(reasonMode.value)}成功`)
    reasonVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reasonSaving.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formRequestSeq += 1
  formVisible.value = false
  formLoading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  reasonVisible.value = false
  actingKey.value = ''
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="booking-page app-container">

    <el-card shadow="never" class="booking-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="资源ID">
          <el-input
            v-model="query.resourceId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in RESOURCE_BOOKING_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="申请人">
          <GadRefInput v-model="query.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="预约单号/用途"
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
        <div class="booking-page__toolbar">
          <span class="booking-page__title">资源预约</span>
          <div class="booking-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增预约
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
        empty-text="暂无资源预约"
      >
        <el-table-column label="预约单号" prop="bookingNo" min-width="150" show-overflow-tooltip />
        <el-table-column label="资源ID" prop="resourceId" min-width="100" show-overflow-tooltip />
        <el-table-column label="申请人" prop="applicantId" min-width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.applicantId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="申请部门" min-width="100" show-overflow-tooltip>
          <template #default="{ row }"><GadRefLabel kind="department" :value="row.applicantDeptId" :company-id="companyKey" /></template>
        </el-table-column>
        <el-table-column label="预约用途" prop="bookingPurpose" min-width="160" show-overflow-tooltip />
        <el-table-column label="开始时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.startAt) }}</template>
        </el-table-column>
        <el-table-column label="结束时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.endAt) }}</template>
        </el-table-column>
        <el-table-column label="数量" width="70" align="right">
          <template #default="{ row }">{{ row.bookingQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="人数" width="70" align="right">
          <template #default="{ row }">{{ row.attendeeCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="resourceBookingStatusTagType(row.status)" size="small">
              {{ resourceBookingStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="330" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.status === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.submit) && row.status === 'DRAFT'"
              link
              type="success"
              size="small"
              :loading="actingKey === `${row.id}:submit`"
              @click="runDirectAction(row, 'submit')"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.status === 'SUBMITTED'"
              link
              type="success"
              size="small"
              :loading="actingKey === `${row.id}:confirm`"
              @click="runDirectAction(row, 'confirm')"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reject) && row.status === 'SUBMITTED'"
              link
              type="danger"
              size="small"
              @click="openReason(row, 'reject')"
            >
              拒绝
            </el-button>
            <el-button
              v-if="hasPermission(PERM.checkin) && row.status === 'CONFIRMED'"
              link
              type="success"
              size="small"
              :loading="actingKey === `${row.id}:checkin`"
              @click="runDirectAction(row, 'checkin')"
            >
              签到
            </el-button>
            <el-button
              v-if="hasPermission(PERM.noshow) && row.status === 'CONFIRMED'"
              link
              type="warning"
              size="small"
              :loading="actingKey === `${row.id}:noshow`"
              @click="runDirectAction(row, 'noshow')"
            >
              未到场
            </el-button>
            <el-button
              v-if="hasPermission(PERM.checkout) && row.status === 'IN_USE'"
              link
              type="success"
              size="small"
              :loading="actingKey === `${row.id}:checkout`"
              @click="runDirectAction(row, 'checkout')"
            >
              签退
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && canCancel(row)"
              link
              type="danger"
              size="small"
              @click="openReason(row, 'cancel')"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="booking-page__pagination">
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
      :model-value="formVisible"
      :title="formMode === 'create' ? '新增资源预约' : '编辑资源预约'"
      width="640px"
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form v-loading="formLoading" label-width="110px">
        <el-form-item label="资源ID" required>
          <el-input v-model="form.resourceId" clearable maxlength="19" placeholder="正整数ID（仅共享类资源）" />
        </el-form-item>
        <el-form-item label="申请部门">
          <GadRefInput v-model="form.applicantDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择申请部门" />
        </el-form-item>
        <el-form-item label="预约用途" required>
          <el-input
            v-model="form.bookingPurpose"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="必填，最多 1000 个字符"
          />
        </el-form-item>
        <el-form-item label="开始时间" required>
          <el-date-picker
            v-model="form.startAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="请选择开始时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="结束时间" required>
          <el-date-picker
            v-model="form.endAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="请选择结束时间，需晚于开始时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="预约数量">
          <el-input-number v-model="form.bookingQty" :min="1" :precision="0" controls-position="right" />
        </el-form-item>
        <el-form-item label="参与人数">
          <el-input-number v-model="form.attendeeCount" :min="0" :precision="0" controls-position="right" />
        </el-form-item>
        <el-form-item label="规则版本">
          <el-input-number v-model="form.ruleVersion" :min="0" :precision="0" controls-position="right" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleFormVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">
          {{ formMode === 'create' ? '创建' : '保存' }}
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="资源预约详情"
      size="680px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="预约单号">{{ detail.bookingNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="资源ID">{{ detail.resourceId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="申请人"><GadRefLabel kind="person" :value="detail.applicantId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="申请部门"><GadRefLabel kind="department" :value="detail.applicantDeptId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="预约用途" :span="2">{{ detail.bookingPurpose || '—' }}</el-descriptions-item>
          <el-descriptions-item label="开始时间">{{ formatDateTime(detail.startAt) }}</el-descriptions-item>
          <el-descriptions-item label="结束时间">{{ formatDateTime(detail.endAt) }}</el-descriptions-item>
          <el-descriptions-item label="预约数量">{{ detail.bookingQty ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="参与人数">{{ detail.attendeeCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="resourceBookingStatusTagType(detail.status)" size="small">
              {{ resourceBookingStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="规则版本">{{ detail.ruleVersion ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="提交时间">{{ formatDateTime(detail.submittedAt) }}</el-descriptions-item>
          <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="签到时间">{{ formatDateTime(detail.checkedInAt) }}</el-descriptions-item>
          <el-descriptions-item label="签退时间">{{ formatDateTime(detail.checkedOutAt) }}</el-descriptions-item>
          <el-descriptions-item label="取消原因" :span="2">{{ detail.cancelReason || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      :model-value="reasonVisible"
      :title="`${reasonActionLabel(reasonMode)}资源预约`"
      width="520px"
      :close-on-click-modal="false"
      @update:model-value="handleReasonVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="预约单号">{{ reasonRow?.bookingNo || '—' }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="resourceBookingStatusTagType(reasonRow?.status)" size="small">
            {{ resourceBookingStatusLabel(reasonRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item :label="`${reasonActionLabel(reasonMode)}原因`" required>
          <el-input
            v-model="reasonForm.reason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            :placeholder="`必填，最多 500 个字符`"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleReasonVisibleChange(false)">取消</el-button>
        <el-button type="danger" :loading="reasonSaving" @click="handleReasonSubmit">
          确认{{ reasonActionLabel(reasonMode) }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.booking-page__alert {
  margin-bottom: 12px;
}

.booking-page__filter {
  margin-bottom: 12px;
}

.booking-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.booking-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.booking-page__title {
  font-weight: 600;
}

.booking-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
