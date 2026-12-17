<script setup name="GadVehicleEnergy" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  confirmEnergy,
  getEnergy,
  listEnergies,
  reverseEnergy
} from '@/api/gad/vehicle/energy'
import {
  ENERGY_RECORD_STATUS_OPTIONS,
  ENERGY_SOURCE_TYPE_OPTIONS,
  ENERGY_TYPE_OPTIONS,
  energyRecordStatusLabel,
  energyRecordStatusTagType,
  energySourceTypeLabel,
  energyTypeLabel,
  type EnergyRecordStatus,
  type EnergySourceType,
  type EnergyType,
  type VehicleEnergyVO
} from '@/types/gad/vehicle/energy'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import EnergyForm from './components/EnergyForm.vue'
import EnergyDetail from './components/EnergyDetail.vue'

/**
 * GAD-08 车辆能源补给记录列表页（菜单组件 gad/vehicle/energy/index）。
 *
 * - 列表按公司隔离，支持关键字/站点/车辆/能源类型/来源类型/记录状态筛选；
 * - 新建缺省 CONFIRMED（可选 DRAFT）；仅 DRAFT 可编辑、确认；仅 CONFIRMED 可冲销。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:energy:list',
  query: 'gad:vehicle:energy:query',
  add: 'gad:vehicle:energy:add',
  edit: 'gad:vehicle:energy:edit',
  confirm: 'gad:vehicle:energy:confirm',
  reverse: 'gad:vehicle:energy:reverse'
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

const loading = ref(false)
const actionLoadingId = ref('')
const rows = ref<VehicleEnergyVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  siteId: string
  vehicleId: string
  energyType: EnergyType | ''
  sourceType: EnergySourceType | ''
  recordStatus: EnergyRecordStatus | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  siteId: '',
  vehicleId: '',
  energyType: '',
  sourceType: '',
  recordStatus: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const siteId = query.siteId.trim()
  if (siteId !== '' && !/^[1-9]\d*$/.test(siteId)) {
    ElMessage.warning('站点ID必须为正整数')
    return
  }
  const vehicleId = query.vehicleId.trim()
  if (vehicleId !== '' && !/^[1-9]\d*$/.test(vehicleId)) {
    ElMessage.warning('车辆ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listEnergies({
      companyId: companyKey.value,
      siteId: siteId || undefined,
      vehicleId: vehicleId || undefined,
      energyType: query.energyType || undefined,
      sourceType: query.sourceType || undefined,
      recordStatus: query.recordStatus || undefined,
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
  query.vehicleId = ''
  query.energyType = ''
  query.sourceType = ''
  query.recordStatus = ''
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
    ElMessage.warning('当前用户没有新增能源记录权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VehicleEnergyVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑能源记录权限')
    return
  }
  if (row.recordStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的能源记录允许编辑')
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
const detail = ref<VehicleEnergyVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getEnergy(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleEnergyVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看能源记录详情的权限')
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

async function executeAction(
  row: VehicleEnergyVO,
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

async function runConfirm(row: VehicleEnergyVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认能源记录权限')
    return
  }
  if (row.recordStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的能源记录可以确认')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认能源记录「${row.energyRecordNo || row.id}」？确认后进入已确认状态且不可再编辑（仅可冲销）。`,
      '确认能源记录',
      { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  await executeAction(row, '能源记录已确认', () => confirmEnergy(row.id, companyKey.value))
}

async function runReverse(row: VehicleEnergyVO): Promise<void> {
  if (!hasPermission(PERM.reverse)) {
    ElMessage.warning('当前用户没有冲销能源记录权限')
    return
  }
  if (row.recordStatus !== 'CONFIRMED') {
    ElMessage.warning('仅已确认的能源记录可以冲销')
    return
  }
  try {
    await ElMessageBox.confirm(
      `冲销能源记录「${row.energyRecordNo || row.id}」后记录进入已冲销终态，不可再修改或确认，是否继续？`,
      '冲销能源记录',
      { type: 'warning', confirmButtonText: '冲销', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  await executeAction(row, '能源记录已冲销', () => reverseEnergy(row.id, companyKey.value))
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
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="energy-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="energy-page__alert"
      title="当前未解析到公司上下文，无法查询能源补给记录，请先选择公司。"
    />

    <el-card shadow="never" class="energy-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="记录编号/外部流水/能源卡号"
            style="width: 210px"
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
        <el-form-item label="能源类型">
          <el-select v-model="query.energyType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ENERGY_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源类型">
          <el-select v-model="query.sourceType" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ENERGY_SOURCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="记录状态">
          <el-select v-model="query.recordStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in ENERGY_RECORD_STATUS_OPTIONS"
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
        <div class="energy-page__toolbar">
          <span class="energy-page__title">能源补给记录</span>
          <div class="energy-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增能源记录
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
        empty-text="暂无能源补给记录"
      >
        <el-table-column label="记录编号" prop="energyRecordNo" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.energyRecordNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="能源类型" width="90" align="center">
          <template #default="{ row }">
            {{ energyTypeLabel(row.energyType) }}
          </template>
        </el-table-column>
        <el-table-column label="车辆ID" prop="vehicleId" width="90" align="center" />
        <el-table-column label="补给时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.supplyAt) }}
          </template>
        </el-table-column>
        <el-table-column label="补给数量" width="120" align="right">
          <template #default="{ row }">
            {{ row.quantity ?? '—' }} {{ row.unitCode || '' }}
          </template>
        </el-table-column>
        <el-table-column label="总金额" width="120" align="right">
          <template #default="{ row }">
            {{ row.totalAmount ?? '—' }} {{ row.currencyCode || '' }}
          </template>
        </el-table-column>
        <el-table-column label="来源类型" width="90" align="center">
          <template #default="{ row }">
            {{ energySourceTypeLabel(row.sourceType) }}
          </template>
        </el-table-column>
        <el-table-column label="记录状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="energyRecordStatusTagType(row.recordStatus)" size="small">
              {{ energyRecordStatusLabel(row.recordStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.recordStatus === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.recordStatus === 'DRAFT'"
              link
              type="success"
              size="small"
              :loading="actionLoadingId === row.id"
              @click="runConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reverse) && row.recordStatus === 'CONFIRMED'"
              link
              type="danger"
              size="small"
              :loading="actionLoadingId === row.id"
              @click="runReverse(row)"
            >
              冲销
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="energy-page__pagination">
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

    <EnergyForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <EnergyDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />
  </div>
</template>

<style scoped>
.energy-page__alert {
  margin-bottom: 12px;
}

.energy-page__filter {
  margin-bottom: 12px;
}

.energy-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.energy-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.energy-page__title {
  font-size: 15px;
  font-weight: 600;
}

.energy-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.energy-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
