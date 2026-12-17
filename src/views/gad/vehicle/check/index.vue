<script setup name="GadVehicleCheck" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import { confirmCheck, getCheck, listChecks } from '@/api/gad/vehicle/check'
import {
  CHECK_RESULT_OPTIONS,
  CHECK_TYPE_OPTIONS,
  checkResultLabel,
  checkResultTagType,
  checkTypeLabel,
  vehicleRestrictedLabel,
  type VehicleCheckRecordVO,
  type VehicleCheckResult,
  type VehicleCheckType
} from '@/types/gad/vehicle/check'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import CheckForm from './components/CheckForm.vue'
import CheckDetail from './components/CheckDetail.vue'

/**
 * GAD-08.10 车辆日常安全检查记录列表页（菜单组件 gad/vehicle/check/index）。
 *
 * - 列表按公司隔离，可按站点/车辆/检查类型/结果/检查人/检查时间范围/关键字筛选；
 * - 仅支持登记（服务端生成检查编号）与一次复核确认，无编辑与删除端点；
 * - 复核按钮按权限码 + 未复核状态显隐。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:check:list',
  query: 'gad:vehicle:check:query',
  add: 'gad:vehicle:check:add',
  confirm: 'gad:vehicle:check:confirm'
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
const rows = ref<VehicleCheckRecordVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  siteId: string
  vehicleId: string
  checkerId: string
  checkType: VehicleCheckType | ''
  checkResult: VehicleCheckResult | ''
  dateFrom: string
  dateTo: string
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  siteId: '',
  vehicleId: '',
  checkerId: '',
  checkType: '',
  checkResult: '',
  dateFrom: '',
  dateTo: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const idFilters: Array<{ label: string; value: string }> = [
    { label: '站点ID', value: query.siteId.trim() },
    { label: '车辆ID', value: query.vehicleId.trim() },
    { label: '检查人ID', value: query.checkerId.trim() }
  ]
  for (const item of idFilters) {
    if (item.value !== '' && !/^[1-9]\d*$/.test(item.value)) {
      ElMessage.warning(`${item.label}必须为正整数`)
      return
    }
  }
  if (query.dateFrom.trim() !== '' && query.dateTo.trim() !== ''
    && query.dateFrom.trim() > query.dateTo.trim()) {
    ElMessage.warning('检查时间起不能晚于检查时间止')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listChecks({
      companyId: companyKey.value,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      checkerId: query.checkerId.trim() || undefined,
      checkType: query.checkType || undefined,
      checkResult: query.checkResult || undefined,
      dateFrom: query.dateFrom.trim() || undefined,
      dateTo: query.dateTo.trim() || undefined,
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
  query.checkerId = ''
  query.checkType = ''
  query.checkResult = ''
  query.dateFrom = ''
  query.dateTo = ''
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

// ---------------------------------------------------------------- 登记

const formVisible = ref(false)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有登记车辆检查权限')
    return
  }
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<VehicleCheckRecordVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCheck(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleCheckRecordVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆检查详情的权限')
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

// ---------------------------------------------------------------- 复核

async function handleConfirm(row: VehicleCheckRecordVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有车辆检查复核权限')
    return
  }
  if (row.confirmedBy) {
    ElMessage.warning('该检查记录已复核，不可重复确认')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认复核检查记录「${row.checkNo}」？复核后不可撤销。`,
      '车辆检查复核',
      { type: 'warning', confirmButtonText: '确认复核', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  try {
    await confirmCheck(row.id, companyKey.value)
    ElMessage.success('车辆检查记录已复核')
    await getList()
    if (detailVisible.value && detailId.value === row.id) {
      await loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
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
  <div class="check-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="check-page__alert"
      title="当前未解析到公司上下文，无法查询车辆检查记录，请先选择公司。"
    />

    <el-card shadow="never" class="check-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="检查编号/检查人姓名"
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
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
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
        <el-form-item label="检查类型">
          <el-select v-model="query.checkType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in CHECK_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检查结果">
          <el-select v-model="query.checkResult" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in CHECK_RESULT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检查人ID">
          <el-input
            v-model="query.checkerId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="检查时间起">
          <el-date-picker
            v-model="query.dateFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="开始时间"
            style="width: 195px"
          />
        </el-form-item>
        <el-form-item label="检查时间止">
          <el-date-picker
            v-model="query.dateTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="结束时间"
            style="width: 195px"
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
        <div class="check-page__toolbar">
          <span class="check-page__title">车辆日常检查</span>
          <div class="check-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              登记检查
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
        empty-text="暂无车辆检查记录"
      >
        <el-table-column label="检查编号" prop="checkNo" min-width="150" show-overflow-tooltip />
        <el-table-column label="检查类型" width="110" align="center">
          <template #default="{ row }">
            {{ checkTypeLabel(row.checkType) }}
          </template>
        </el-table-column>
        <el-table-column label="车辆ID" prop="vehicleId" width="95" align="center" />
        <el-table-column label="检查时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.checkAt) }}
          </template>
        </el-table-column>
        <el-table-column label="检查人" prop="checkerName" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.checkerName || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="检查结果" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="checkResultTagType(row.checkResult)" size="small">
              {{ checkResultLabel(row.checkResult) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="缺陷数量" width="90" align="center">
          <template #default="{ row }">
            {{ row.defectCount ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="使用限制" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.vehicleRestricted === 1 ? 'danger' : 'success'" size="small">
              {{ vehicleRestrictedLabel(row.vehicleRestricted) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="复核状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="row.confirmedBy ? 'success' : 'warning'" size="small">
              {{ row.confirmedBy ? '已复核' : '未复核' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="登记时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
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
              v-if="hasPermission(PERM.confirm) && !row.confirmedBy"
              link
              type="success"
              size="small"
              @click="handleConfirm(row)"
            >
              复核
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="check-page__pagination">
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

    <CheckForm v-model="formVisible" :company-id="companyKey" @saved="handleSaved" />

    <CheckDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />
  </div>
</template>

<style scoped>
.check-page__alert {
  margin-bottom: 12px;
}

.check-page__filter {
  margin-bottom: 12px;
}

.check-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.check-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.check-page__title {
  font-size: 15px;
  font-weight: 600;
}

.check-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.check-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
