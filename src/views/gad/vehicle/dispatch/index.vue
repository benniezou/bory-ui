<script setup name="GadVehicleDispatch" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelDispatch,
  completeDispatch,
  confirmDispatch,
  getDispatch,
  listDispatches,
  returnDispatch,
  startDispatch
} from '@/api/gad/vehicle/dispatch'
import {
  DISPATCH_SOURCE_OPTIONS,
  DISPATCH_STATUS_OPTIONS,
  DISPATCH_TYPE_OPTIONS,
  dispatchSourceLabel,
  dispatchStatusLabel,
  dispatchStatusTagType,
  dispatchTypeLabel,
  isDispatchCancellable,
  type VehicleDispatchSource,
  type VehicleDispatchStatus,
  type VehicleDispatchType,
  type VehicleDispatchVO
} from '@/types/gad/vehicle/dispatch'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import DispatchForm from './components/DispatchForm.vue'
import DispatchDetail from './components/DispatchDetail.vue'

/**
 * GAD-08 车辆派车单列表页（菜单组件 gad/vehicle/dispatch/index）。
 *
 * - 列表按公司隔离，支持关键字/站点/申请/车辆/驾驶员/类型/来源/状态筛选；
 * - 新增为 DRAFT；仅 DRAFT 可编辑、确认（确认要求已填计划出发/返回时间）；
 * - 状态流转：DRAFT→CONFIRMED→IN_PROGRESS→RETURNED→COMPLETED；DRAFT/CONFIRMED 可取消。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:dispatch:list',
  query: 'gad:vehicle:dispatch:query',
  add: 'gad:vehicle:dispatch:add',
  edit: 'gad:vehicle:dispatch:edit',
  confirm: 'gad:vehicle:dispatch:confirm',
  start: 'gad:vehicle:dispatch:start',
  return: 'gad:vehicle:dispatch:return',
  complete: 'gad:vehicle:dispatch:complete',
  cancel: 'gad:vehicle:dispatch:cancel'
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

function isCancel(error: unknown): boolean {
  return error === 'cancel' || error === 'close'
}

function validateOptionalIds(): string {
  const fields: Array<[string, string]> = [
    ['站点ID', query.siteId],
    ['关联申请ID', query.applicationId],
    ['车辆ID', query.vehicleId],
    ['驾驶员ID', query.driverId]
  ]
  for (const [label, value] of fields) {
    const text = value.trim()
    if (text !== '' && !/^[1-9]\d*$/.test(text)) {
      return `${label}必须为正整数`
    }
  }
  return ''
}

const loading = ref(false)
const actionLoadingId = ref('')
const rows = ref<VehicleDispatchVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  siteId: string
  applicationId: string
  vehicleId: string
  driverId: string
  dispatchType: VehicleDispatchType | ''
  dispatchSource: VehicleDispatchSource | ''
  dispatchStatus: VehicleDispatchStatus | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  siteId: '',
  applicationId: '',
  vehicleId: '',
  driverId: '',
  dispatchType: '',
  dispatchSource: '',
  dispatchStatus: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const invalid = validateOptionalIds()
  if (invalid !== '') {
    ElMessage.warning(invalid)
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listDispatches({
      companyId: companyKey.value,
      siteId: query.siteId.trim() || undefined,
      applicationId: query.applicationId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      driverId: query.driverId.trim() || undefined,
      dispatchType: query.dispatchType || undefined,
      dispatchSource: query.dispatchSource || undefined,
      dispatchStatus: query.dispatchStatus || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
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
  query.siteId = ''
  query.applicationId = ''
  query.vehicleId = ''
  query.driverId = ''
  query.dispatchType = ''
  query.dispatchSource = ''
  query.dispatchStatus = ''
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

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增派车单权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VehicleDispatchVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑派车单权限')
    return
  }
  if (row.dispatchStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的派车单允许编辑')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
  if (detailVisible.value) {
    void loadDetail()
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<VehicleDispatchVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getDispatch(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleDispatchVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看派车单详情的权限')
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
    detail.value = null
  }
}

// ---------------------------------------------------------------- 状态动作

async function refreshAfterAction(id: string): Promise<void> {
  await getList()
  if (detailVisible.value && detailId.value === id) {
    await loadDetail()
  }
}

async function runConfirm(row: VehicleDispatchVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认派车单权限')
    return
  }
  if (row.dispatchStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的派车单可以确认')
    return
  }
  const missingPlannedTime = (row.plannedDepartureAt ?? '').trim() === ''
    || (row.plannedReturnAt ?? '').trim() === ''
  try {
    await ElMessageBox.confirm(
      missingPlannedTime
        ? `派车单「${row.dispatchNo || row.id}」尚未填写计划出发时间或计划返回时间，请先编辑补全后再确认。是否仍尝试确认？`
        : `确认派车单「${row.dispatchNo || row.id}」后将进入已确认状态，是否继续？`,
      '确认派车单',
      { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  await executeAction(row, '确认派车单成功', () => confirmDispatch(row.id, companyKey.value))
}

async function runStart(row: VehicleDispatchVO): Promise<void> {
  if (!hasPermission(PERM.start)) {
    ElMessage.warning('当前用户没有开始派车权限')
    return
  }
  if (row.dispatchStatus !== 'CONFIRMED') {
    ElMessage.warning('仅已确认状态的派车单可以开始')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认开始派车单「${row.dispatchNo || row.id}」？开始后进入执行中状态。`,
      '开始派车',
      { type: 'warning', confirmButtonText: '开始', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  await executeAction(row, '派车单已开始执行', () => startDispatch(row.id, companyKey.value))
}

async function runReturn(row: VehicleDispatchVO): Promise<void> {
  if (!hasPermission(PERM.return)) {
    ElMessage.warning('当前用户没有车辆归还登记权限')
    return
  }
  if (row.dispatchStatus !== 'IN_PROGRESS') {
    ElMessage.warning('仅执行中状态的派车单可以登记归还')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认登记派车单「${row.dispatchNo || row.id}」车辆已归还？登记后进入已归还状态。`,
      '登记归还',
      { type: 'warning', confirmButtonText: '登记归还', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  await executeAction(row, '车辆归还已登记', () => returnDispatch(row.id, companyKey.value))
}

async function runComplete(row: VehicleDispatchVO): Promise<void> {
  if (!hasPermission(PERM.complete)) {
    ElMessage.warning('当前用户没有完成派车单权限')
    return
  }
  if (row.dispatchStatus !== 'RETURNED') {
    ElMessage.warning('仅已归还状态的派车单可以完成')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认完成派车单「${row.dispatchNo || row.id}」？完成后派车单进入终态不可再变更。`,
      '完成派车单',
      { type: 'warning', confirmButtonText: '完成', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  await executeAction(row, '派车单已完成', () => completeDispatch(row.id, companyKey.value))
}

async function executeAction(
  row: VehicleDispatchVO,
  successText: string,
  action: () => Promise<void>
): Promise<void> {
  if (actionLoadingId.value !== '') return
  actionLoadingId.value = row.id
  try {
    await action()
    ElMessage.success(successText)
    await refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionLoadingId.value = ''
  }
}

const cancelVisible = ref(false)
const cancelSubmitting = ref(false)
const cancelTarget = ref<VehicleDispatchVO | null>(null)
const cancelReason = ref('')

function openCancel(row: VehicleDispatchVO): void {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消派车单权限')
    return
  }
  if (!isDispatchCancellable(row.dispatchStatus)) {
    ElMessage.warning('仅草稿或已确认状态的派车单可以取消')
    return
  }
  cancelTarget.value = row
  cancelReason.value = ''
  cancelVisible.value = true
}

function handleCancelVisibleChange(value: boolean): void {
  cancelVisible.value = value
  if (!value) {
    cancelTarget.value = null
    cancelReason.value = ''
  }
}

async function submitCancel(): Promise<void> {
  if (cancelSubmitting.value) return
  const target = cancelTarget.value
  if (!target) return
  if (cancelReason.value.trim().length > 1000) {
    ElMessage.warning('取消原因不能超过 1000 个字符')
    return
  }
  cancelSubmitting.value = true
  try {
    await cancelDispatch(target.id, {
      companyId: companyKey.value,
      reason: cancelReason.value.trim() || null
    })
    ElMessage.success('派车单已取消')
    cancelVisible.value = false
    await refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    cancelSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  actionLoadingId.value = ''
  rows.value = []
  total.value = 0
  query.pageNum = 1
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  cancelVisible.value = false
  cancelTarget.value = null
  cancelReason.value = ''
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="dispatch-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="dispatch-page__alert"
      title="当前未解析到公司上下文，无法查询派车单，请先选择公司。"
    />

    <el-card shadow="never" class="dispatch-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="派车单号/事由/备注"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="站点ID">
          <el-input
            v-model="query.siteId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="申请ID">
          <el-input
            v-model="query.applicationId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="驾驶员ID">
          <el-input
            v-model="query.driverId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 110px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="派车类型">
          <el-select v-model="query.dispatchType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in DISPATCH_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="派车来源">
          <el-select v-model="query.dispatchSource" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in DISPATCH_SOURCE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="派车状态">
          <el-select v-model="query.dispatchStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in DISPATCH_STATUS_OPTIONS"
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
        <div class="dispatch-page__toolbar">
          <span class="dispatch-page__title">派车单</span>
          <div class="dispatch-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增派车单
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
        empty-text="暂无派车单"
      >
        <el-table-column label="派车单号" prop="dispatchNo" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.dispatchNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="派车类型" width="100" align="center">
          <template #default="{ row }">
            {{ dispatchTypeLabel(row.dispatchType) }}
          </template>
        </el-table-column>
        <el-table-column label="派车来源" width="100" align="center">
          <template #default="{ row }">
            {{ dispatchSourceLabel(row.dispatchSource) }}
          </template>
        </el-table-column>
        <el-table-column label="车辆ID" prop="vehicleId" width="95" align="center" />
        <el-table-column label="驾驶员ID" width="95" align="center">
          <template #default="{ row }">
            {{ row.driverId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="派车日期" width="110" align="center">
          <template #default="{ row }">
            {{ row.dispatchDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="计划出发时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.plannedDepartureAt) }}
          </template>
        </el-table-column>
        <el-table-column label="计划返回时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.plannedReturnAt) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="dispatchStatusTagType(row.dispatchStatus)" size="small">
              {{ dispatchStatusLabel(row.dispatchStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="340" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.dispatchStatus === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.dispatchStatus === 'DRAFT'"
              link
              type="success"
              size="small"
              :loading="actionLoadingId === row.id"
              @click="runConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.start) && row.dispatchStatus === 'CONFIRMED'"
              link
              type="success"
              size="small"
              :loading="actionLoadingId === row.id"
              @click="runStart(row)"
            >
              开始
            </el-button>
            <el-button
              v-if="hasPermission(PERM.return) && row.dispatchStatus === 'IN_PROGRESS'"
              link
              type="warning"
              size="small"
              :loading="actionLoadingId === row.id"
              @click="runReturn(row)"
            >
              归还
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && row.dispatchStatus === 'RETURNED'"
              link
              type="success"
              size="small"
              :loading="actionLoadingId === row.id"
              @click="runComplete(row)"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && isDispatchCancellable(row.dispatchStatus)"
              link
              type="danger"
              size="small"
              @click="openCancel(row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="dispatch-page__pagination">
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

    <DispatchForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <DispatchDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="cancelVisible"
      title="取消派车单"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleCancelVisibleChange"
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="dispatch-page__dialog-alert"
        :title="`确认取消派车单「${cancelTarget?.dispatchNo || cancelTarget?.id || ''}」？当前状态：${dispatchStatusLabel(cancelTarget?.dispatchStatus)}，仅草稿或已确认状态可取消。`"
      />
      <el-form label-width="90px">
        <el-form-item label="取消原因">
          <el-input
            v-model="cancelReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，说明取消原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="cancelVisible = false">取 消</el-button>
        <el-button type="danger" :loading="cancelSubmitting" @click="submitCancel">
          确认取消
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.dispatch-page__alert {
  margin-bottom: 12px;
}

.dispatch-page__filter {
  margin-bottom: 12px;
}

.dispatch-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.dispatch-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dispatch-page__title {
  font-size: 15px;
  font-weight: 600;
}

.dispatch-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.dispatch-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.dispatch-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
