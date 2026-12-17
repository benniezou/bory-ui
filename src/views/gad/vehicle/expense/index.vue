<script setup name="GadVehicleExpense" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelExpense,
  confirmExpense,
  getExpense,
  listExpenseSyncLogs,
  listExpenses,
  markExpenseSyncResult
} from '@/api/gad/vehicle/expense'
import {
  EXPENSE_COLLECT_STATUS_OPTIONS,
  EXPENSE_STATUS_OPTIONS,
  EXPENSE_SYNC_RESULT_OPTIONS,
  EXPENSE_SYNC_STATUS_OPTIONS,
  EXPENSE_TYPE_OPTIONS,
  expenseCollectStatusLabel,
  expenseCollectStatusTagType,
  expenseStatusLabel,
  expenseStatusTagType,
  expenseSyncStatusLabel,
  expenseSyncStatusTagType,
  expenseTypeLabel,
  isExpenseCancellable,
  isSyncResultMarkable,
  type ExpenseCollectStatus,
  type ExpenseStatus,
  type ExpenseSyncResultStatus,
  type ExpenseSyncStatus,
  type ExpenseType,
  type VehicleExpenseSyncLogVO,
  type VehicleExpenseVO
} from '@/types/gad/vehicle/expense'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import ExpenseForm from './components/ExpenseForm.vue'
import ExpenseDetail from './components/ExpenseDetail.vue'

/**
 * GAD-08.10 车辆费用登记列表页（菜单组件 gad/vehicle/expense/index）。
 *
 * - 费用列表按公司隔离，可按关键字/站点/车辆/费用类型/状态/归集状态筛选；
 * - 新建为 DRAFT，仅 DRAFT 可编辑与确认；确认生成 GAD-10 待归集交接记录（PENDING）；
 * - 取消：DRAFT 直接取消；CONFIRMED 仅在归集状态为 PENDING/FAILED 时可取消并冲回交接记录；
 * - 归集交接记录抽屉（SYNC 权限）支持按费用ID/归集状态筛选并登记归集结果（SUCCESS 时目标费用ID必填）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:expense:list',
  query: 'gad:vehicle:expense:query',
  add: 'gad:vehicle:expense:add',
  edit: 'gad:vehicle:expense:edit',
  confirm: 'gad:vehicle:expense:confirm',
  cancel: 'gad:vehicle:expense:cancel',
  sync: 'gad:vehicle:expense:sync'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function isCancel(error: unknown): boolean {
  return error === 'cancel' || error === 'close'
}

const loading = ref(false)
const rows = ref<VehicleExpenseVO[]>([])
const total = ref(0)
let listRequestSeq = 0

const query = reactive({
  keyword: '',
  siteId: '',
  vehicleId: '',
  expenseType: '' as ExpenseType | '',
  status: '' as ExpenseStatus | '',
  gad10CollectStatus: '' as ExpenseCollectStatus | '',
  pageNum: 1,
  pageSize: 10
})

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenses({
      companyId: companyKey.value,
      keyword: query.keyword.trim() || undefined,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      expenseType: query.expenseType || undefined,
      status: query.status || undefined,
      gad10CollectStatus: query.gad10CollectStatus || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    ElMessage.error(errorMessage(error, '车辆费用列表加载失败'))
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
  query.vehicleId = ''
  query.expenseType = ''
  query.status = ''
  query.gad10CollectStatus = ''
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

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref<string | undefined>(undefined)

function openCreate(): void {
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VehicleExpenseVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('缺少车辆费用编辑权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态车辆费用可编辑')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
  if (detailVisible.value && detailId.value !== '') {
    void loadDetail(detailId.value)
  }
}

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<VehicleExpenseVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpense(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error, '车辆费用详情加载失败'))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function openDetail(row: VehicleExpenseVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少车辆费用查看权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  void loadDetail(row.id)
}

function handleDetailVisibleChange(visible: boolean): void {
  detailVisible.value = visible
  if (!visible) {
    detailRequestSeq += 1
    detailLoading.value = false
    detailId.value = ''
    detail.value = null
  }
}

const confirmLoadingId = ref('')

async function handleConfirm(row: VehicleExpenseVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('缺少车辆费用确认权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态车辆费用可确认')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认车辆费用「${row.expenseNo || row.id}」后将生成 GAD-10 待归集交接记录，且确认后不可编辑，是否继续？`,
      '确认车辆费用',
      { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    throw error
  }
  if (confirmLoadingId.value !== '') return
  confirmLoadingId.value = row.id
  try {
    await confirmExpense(row.id, companyKey.value)
    ElMessage.success('车辆费用已确认，已生成待归集交接记录')
    await getList()
    if (detailVisible.value && detailId.value === row.id) {
      await loadDetail(row.id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error, '确认车辆费用失败'))
  } finally {
    if (confirmLoadingId.value === row.id) confirmLoadingId.value = ''
  }
}

const cancelVisible = ref(false)
const cancelSubmitting = ref(false)
const cancelTarget = ref<VehicleExpenseVO | null>(null)
const cancelForm = reactive({ reason: '' })

function openCancel(row: VehicleExpenseVO): void {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('缺少车辆费用取消权限')
    return
  }
  if (!isExpenseCancellable(row)) {
    ElMessage.warning(
      row.status === 'CONFIRMED'
        ? '已归集至 GAD-10 的费用不可取消'
        : '当前状态车辆费用不可取消'
    )
    return
  }
  cancelTarget.value = row
  cancelForm.reason = ''
  cancelVisible.value = true
}

function handleCancelVisibleChange(visible: boolean): void {
  cancelVisible.value = visible
  if (!visible) {
    cancelTarget.value = null
    cancelForm.reason = ''
  }
}

async function submitCancel(): Promise<void> {
  if (cancelSubmitting.value) return
  const target = cancelTarget.value
  if (!target) return
  const reason = cancelForm.reason.trim()
  if (reason.length > 500) {
    ElMessage.warning('取消原因不能超过 500 个字符')
    return
  }
  if (!isExpenseCancellable(target)) {
    ElMessage.warning('当前车辆费用不可取消')
    handleCancelVisibleChange(false)
    return
  }
  cancelSubmitting.value = true
  try {
    await cancelExpense(target.id, { companyId: companyKey.value, reason: reason || null })
    ElMessage.success('车辆费用已取消')
    handleCancelVisibleChange(false)
    await getList()
    if (detailVisible.value && detailId.value === target.id) {
      await loadDetail(target.id)
    }
    if (syncDrawerVisible.value) {
      await getSyncList()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error, '取消车辆费用失败'))
  } finally {
    cancelSubmitting.value = false
  }
}

const syncDrawerVisible = ref(false)
const syncLoading = ref(false)
const syncRows = ref<VehicleExpenseSyncLogVO[]>([])
const syncTotal = ref(0)
let syncRequestSeq = 0

const syncQuery = reactive({
  sourceId: '',
  syncStatus: '' as ExpenseSyncStatus | '',
  pageNum: 1,
  pageSize: 10
})

async function getSyncList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.sync)) {
    syncRows.value = []
    syncTotal.value = 0
    return
  }
  const seq = syncRequestSeq + 1
  syncRequestSeq = seq
  syncLoading.value = true
  try {
    const result = await listExpenseSyncLogs({
      companyId: companyKey.value,
      sourceId: syncQuery.sourceId.trim() || undefined,
      syncStatus: syncQuery.syncStatus || undefined,
      pageNum: syncQuery.pageNum,
      pageSize: syncQuery.pageSize
    })
    if (seq !== syncRequestSeq) return
    syncRows.value = result.rows
    syncTotal.value = result.total
  } catch (error) {
    if (seq !== syncRequestSeq) return
    ElMessage.error(errorMessage(error, '归集交接记录加载失败'))
  } finally {
    if (seq === syncRequestSeq) syncLoading.value = false
  }
}

function openSyncLogs(sourceId?: string): void {
  if (!hasPermission(PERM.sync)) {
    ElMessage.warning('缺少归集交接记录权限')
    return
  }
  syncQuery.sourceId = sourceId ?? ''
  syncQuery.syncStatus = ''
  syncQuery.pageNum = 1
  syncRows.value = []
  syncTotal.value = 0
  syncDrawerVisible.value = true
  void getSyncList()
}

function handleSyncQuery(): void {
  syncQuery.pageNum = 1
  void getSyncList()
}

function resetSyncQuery(): void {
  syncQuery.sourceId = ''
  syncQuery.syncStatus = ''
  syncQuery.pageNum = 1
  void getSyncList()
}

function handleSyncPageChange(page: number): void {
  syncQuery.pageNum = page
  void getSyncList()
}

function handleSyncSizeChange(size: number): void {
  syncQuery.pageSize = size
  syncQuery.pageNum = 1
  void getSyncList()
}

function handleSyncDrawerClosed(): void {
  syncRequestSeq += 1
  syncLoading.value = false
  syncRows.value = []
  syncTotal.value = 0
  syncQuery.sourceId = ''
  syncQuery.syncStatus = ''
  syncQuery.pageNum = 1
  syncResultVisible.value = false
  syncResultTarget.value = null
}

const syncResultVisible = ref(false)
const syncResultSubmitting = ref(false)
const syncResultTarget = ref<VehicleExpenseSyncLogVO | null>(null)
const syncResultForm = reactive({
  syncStatus: 'SUCCESS' as ExpenseSyncResultStatus,
  targetRecordId: '',
  resultMessage: ''
})

const syncResultTargetIdRequired = computed(
  () => syncResultForm.syncStatus === 'SUCCESS'
)

function openSyncResult(row: VehicleExpenseSyncLogVO): void {
  if (!hasPermission(PERM.sync)) {
    ElMessage.warning('缺少登记归集结果权限')
    return
  }
  if (!isSyncResultMarkable(row)) {
    ElMessage.warning('当前归集状态不可登记结果')
    return
  }
  syncResultTarget.value = row
  syncResultForm.syncStatus = 'SUCCESS'
  syncResultForm.targetRecordId = row.targetRecordId ?? ''
  syncResultForm.resultMessage = row.resultMessage ?? ''
  syncResultVisible.value = true
}

function handleSyncResultVisibleChange(visible: boolean): void {
  syncResultVisible.value = visible
  if (!visible) {
    syncResultTarget.value = null
    syncResultForm.syncStatus = 'SUCCESS'
    syncResultForm.targetRecordId = ''
    syncResultForm.resultMessage = ''
  }
}

async function submitSyncResult(): Promise<void> {
  if (syncResultSubmitting.value) return
  const target = syncResultTarget.value
  if (!target) return
  const targetRecordId = syncResultForm.targetRecordId.trim()
  const resultMessage = syncResultForm.resultMessage.trim()

  if (syncResultForm.syncStatus === 'SUCCESS' && targetRecordId === '') {
    ElMessage.warning('登记成功结果时必须填写目标费用ID')
    return
  }
  if (targetRecordId !== '' && !/^[1-9]\d*$/.test(targetRecordId)) {
    ElMessage.warning('目标费用ID必须为正整数')
    return
  }
  if (resultMessage.length > 2000) {
    ElMessage.warning('结果说明不能超过 2000 个字符')
    return
  }

  syncResultSubmitting.value = true
  try {
    await markExpenseSyncResult(target.id, {
      companyId: companyKey.value,
      targetRecordId: targetRecordId || null,
      syncStatus: syncResultForm.syncStatus,
      resultMessage: resultMessage || null
    })
    ElMessage.success('归集结果已登记')
    handleSyncResultVisibleChange(false)
    await getSyncList()
    await getList()
    if (detailVisible.value && detailId.value !== '') {
      await loadDetail(detailId.value)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error, '登记归集结果失败'))
  } finally {
    syncResultSubmitting.value = false
  }
}

watch(
  companyKey,
  (value: string, previous: string) => {
    if (value === previous) return
    listRequestSeq += 1
    detailRequestSeq += 1
    syncRequestSeq += 1
    loading.value = false
    detailLoading.value = false
    syncLoading.value = false
    rows.value = []
    total.value = 0
    detail.value = null
    detailId.value = ''
    detailVisible.value = false
    formVisible.value = false
    cancelVisible.value = false
    cancelTarget.value = null
    cancelForm.reason = ''
    confirmLoadingId.value = ''
    syncResultVisible.value = false
    syncResultTarget.value = null
    syncRows.value = []
    syncTotal.value = 0
    syncQuery.sourceId = ''
    syncQuery.syncStatus = ''
    syncQuery.pageNum = 1
    syncDrawerVisible.value = false
    query.pageNum = 1
    if (value !== '') {
      void getList()
    }
  }
)

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="gad-vehicle-expense">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      title="缺少公司上下文，无法加载车辆费用数据"
    />

    <template v-else>
      <el-card shadow="never" class="gad-vehicle-expense__filter">
        <el-form :inline="true" :model="query" @submit.prevent>
          <el-form-item label="关键字">
            <el-input
              v-model="query.keyword"
              placeholder="费用编号/说明"
              clearable
              style="width: 200px"
              @keyup.enter="handleQuery"
            />
          </el-form-item>
          <el-form-item label="站点ID">
            <el-input v-model="query.siteId" placeholder="数字ID" clearable style="width: 130px" />
          </el-form-item>
          <el-form-item label="车辆ID">
            <el-input v-model="query.vehicleId" placeholder="数字ID" clearable style="width: 130px" />
          </el-form-item>
          <el-form-item label="费用类型">
            <el-select v-model="query.expenseType" placeholder="全部" clearable style="width: 150px">
              <el-option
                v-for="item in EXPENSE_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="费用状态">
            <el-select v-model="query.status" placeholder="全部" clearable style="width: 130px">
              <el-option
                v-for="item in EXPENSE_STATUS_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="归集状态">
            <el-select v-model="query.gad10CollectStatus" placeholder="全部" clearable style="width: 130px">
              <el-option
                v-for="item in EXPENSE_COLLECT_STATUS_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="handleQuery">查 询</el-button>
            <el-button @click="resetQuery">重 置</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never" class="gad-vehicle-expense__table">
        <div class="gad-vehicle-expense__toolbar">
          <el-button
            v-if="hasPermission(PERM.add)"
            type="primary"
            @click="openCreate"
          >
            新增费用
          </el-button>
          <el-button
            v-if="hasPermission(PERM.sync)"
            @click="openSyncLogs()"
          >
            归集交接记录
          </el-button>
        </div>

        <el-table v-loading="loading" :data="rows" border stripe>
          <el-table-column prop="expenseNo" label="费用编号" min-width="180" show-overflow-tooltip />
          <el-table-column label="费用类型" width="120">
            <template #default="{ row }">
              {{ expenseTypeLabel(row.expenseType) }}
            </template>
          </el-table-column>
          <el-table-column prop="vehicleId" label="车辆ID" width="100" />
          <el-table-column prop="expenseDate" label="费用日期" width="120" />
          <el-table-column prop="expenseDescription" label="费用说明" min-width="200" show-overflow-tooltip />
          <el-table-column label="金额" width="140">
            <template #default="{ row }">
              {{ row.amount ?? '—' }} {{ row.currencyCode || '' }}
            </template>
          </el-table-column>
          <el-table-column label="费用状态" width="100">
            <template #default="{ row }">
              <el-tag :type="expenseStatusTagType(row.status)" size="small">
                {{ expenseStatusLabel(row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="归集状态" width="110">
            <template #default="{ row }">
              <el-tag :type="expenseCollectStatusTagType(row.gad10CollectStatus)" size="small">
                {{ expenseCollectStatusLabel(row.gad10CollectStatus) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="更新时间" width="170">
            <template #default="{ row }">
              {{ formatDateTime(row.updatedAt) }}
            </template>
          </el-table-column>
          <el-table-column label="操作" width="320" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="hasPermission(PERM.query)"
                type="primary"
                link
                size="small"
                @click="openDetail(row)"
              >
                查看
              </el-button>
              <el-button
                v-if="hasPermission(PERM.edit) && row.status === 'DRAFT'"
                type="primary"
                link
                size="small"
                @click="openEdit(row)"
              >
                编辑
              </el-button>
              <el-button
                v-if="hasPermission(PERM.confirm) && row.status === 'DRAFT'"
                type="success"
                link
                size="small"
                :loading="confirmLoadingId === row.id"
                @click="handleConfirm(row)"
              >
                确认
              </el-button>
              <el-button
                v-if="hasPermission(PERM.cancel) && isExpenseCancellable(row)"
                type="danger"
                link
                size="small"
                @click="openCancel(row)"
              >
                取消
              </el-button>
              <el-button
                v-if="hasPermission(PERM.sync)"
                type="primary"
                link
                size="small"
                @click="openSyncLogs(row.id)"
              >
                归集记录
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="gad-vehicle-expense__pagination">
          <el-pagination
            :current-page="query.pageNum"
            :page-size="query.pageSize"
            :page-sizes="[10, 20, 50, 100]"
            :total="total"
            layout="total, sizes, prev, pager, next, jumper"
            @size-change="handleSizeChange"
            @current-change="handlePageChange"
          />
        </div>
      </el-card>
    </template>

    <ExpenseForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <ExpenseDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="cancelVisible"
      title="取消车辆费用"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleCancelVisibleChange"
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="gad-vehicle-expense__dialog-alert"
        title="草稿费用取消后直接置为已取消；已确认费用仅在归集状态为待归集或归集失败时允许取消，取消后将同步冲回归集交接记录。"
      />
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="费用编号">
          <span>{{ cancelTarget?.expenseNo || cancelTarget?.id || '—' }}</span>
        </el-form-item>
        <el-form-item label="取消原因">
          <el-input
            v-model="cancelForm.reason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="选填，最长 500 字符"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleCancelVisibleChange(false)">取 消</el-button>
        <el-button type="danger" :loading="cancelSubmitting" @click="submitCancel">
          确认取消
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      v-model="syncDrawerVisible"
      title="GAD-10 费用归集交接记录"
      size="1180px"
      append-to-body
      @closed="handleSyncDrawerClosed"
    >
      <div class="gad-vehicle-expense__sync">
        <el-form :inline="true" :model="syncQuery" @submit.prevent>
          <el-form-item label="费用ID">
            <el-input
              v-model="syncQuery.sourceId"
              placeholder="来源业务ID（车辆费用ID）"
              clearable
              style="width: 190px"
              @keyup.enter="handleSyncQuery"
            />
          </el-form-item>
          <el-form-item label="归集状态">
            <el-select v-model="syncQuery.syncStatus" placeholder="全部" clearable style="width: 140px">
              <el-option
                v-for="item in EXPENSE_SYNC_STATUS_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="handleSyncQuery">查 询</el-button>
            <el-button @click="resetSyncQuery">重 置</el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="syncLoading" :data="syncRows" border stripe>
          <el-table-column prop="syncKey" label="同步键" min-width="200" show-overflow-tooltip />
          <el-table-column prop="sourceId" label="费用ID" width="90" />
          <el-table-column prop="targetModule" label="目标模块" width="100" />
          <el-table-column prop="targetRecordId" label="目标费用ID" width="120" />
          <el-table-column label="归集状态" width="100">
            <template #default="{ row }">
              <el-tag :type="expenseSyncStatusTagType(row.syncStatus)" size="small">
                {{ expenseSyncStatusLabel(row.syncStatus) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="attemptCount" label="尝试次数" width="90" />
          <el-table-column label="最近尝试时间" width="170">
            <template #default="{ row }">
              {{ formatDateTime(row.lastAttemptAt) }}
            </template>
          </el-table-column>
          <el-table-column prop="resultMessage" label="结果说明" min-width="160" show-overflow-tooltip />
          <el-table-column prop="payloadSnapshot" label="载荷快照" min-width="180" show-overflow-tooltip />
          <el-table-column label="创建时间" width="170">
            <template #default="{ row }">
              {{ formatDateTime(row.createdAt) }}
            </template>
          </el-table-column>
          <el-table-column label="更新时间" width="170">
            <template #default="{ row }">
              {{ formatDateTime(row.updatedAt) }}
            </template>
          </el-table-column>
          <el-table-column label="操作" width="130" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="hasPermission(PERM.sync) && isSyncResultMarkable(row)"
                type="primary"
                link
                size="small"
                @click="openSyncResult(row)"
              >
                登记结果
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="gad-vehicle-expense__pagination">
          <el-pagination
            :current-page="syncQuery.pageNum"
            :page-size="syncQuery.pageSize"
            :page-sizes="[10, 20, 50, 100]"
            :total="syncTotal"
            layout="total, sizes, prev, pager, next, jumper"
            @size-change="handleSyncSizeChange"
            @current-change="handleSyncPageChange"
          />
        </div>
      </div>
    </el-drawer>

    <el-dialog
      :model-value="syncResultVisible"
      title="登记归集结果"
      width="600px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleSyncResultVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="gad-vehicle-expense__dialog-alert"
        title="仅待处理或失败状态的交接记录可登记结果；登记成功时目标费用ID必填；登记后关联车辆费用的归集状态将同步更新（成功→已归集，失败→归集失败）。"
      />
      <el-form label-width="110px" @submit.prevent>
        <el-form-item label="同步键">
          <span>{{ syncResultTarget?.syncKey || '—' }}</span>
        </el-form-item>
        <el-form-item label="费用ID">
          <span>{{ syncResultTarget?.sourceId || '—' }}</span>
        </el-form-item>
        <el-form-item label="归集结果" required>
          <el-radio-group v-model="syncResultForm.syncStatus">
            <el-radio
              v-for="item in EXPENSE_SYNC_RESULT_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="目标费用ID" :required="syncResultTargetIdRequired">
          <el-input
            v-model="syncResultForm.targetRecordId"
            maxlength="19"
            placeholder="GAD-10 生成的费用ID（登记成功时必填）"
            style="width: 280px"
          />
        </el-form-item>
        <el-form-item label="结果说明">
          <el-input
            v-model="syncResultForm.resultMessage"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="选填，最长 2000 字符"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleSyncResultVisibleChange(false)">取 消</el-button>
        <el-button type="primary" :loading="syncResultSubmitting" @click="submitSyncResult">
          提交结果
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.gad-vehicle-expense__filter {
  margin-bottom: 12px;
}

.gad-vehicle-expense__toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.gad-vehicle-expense__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.gad-vehicle-expense__dialog-alert {
  margin-bottom: 12px;
}

.gad-vehicle-expense__sync {
  padding: 0 12px;
}
</style>
