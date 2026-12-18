<script setup name="GadVehicleDriver" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { changeDriverStatus, getDriver, listDrivers } from '@/api/gad/vehicle/driver'
import {
  DRIVER_STATUS_OPTIONS,
  DRIVER_TYPE_OPTIONS,
  QUALIFICATION_STATUS_OPTIONS,
  allowedDriverTargets,
  driverStatusLabel,
  driverStatusTagType,
  driverTypeLabel,
  qualificationStatusLabel,
  qualificationStatusTagType,
  type VehicleDriverStatus,
  type VehicleDriverType,
  type VehicleDriverVO,
  type VehicleQualificationStatus
} from '@/types/gad/vehicle/driver'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import DriverForm from './components/DriverForm.vue'
import DriverDetail from './components/DriverDetail.vue'

/**
 * GAD-08.5 驾驶员/操作人员档案列表页（菜单组件 gad/vehicle/driver/index）。
 *
 * - 列表按公司隔离，可按站点/人员类型/档案状态/资格状态/关键字筛选；
 * - 新建默认 ACTIVE、资格状态默认 PENDING；编辑不允许针对 INACTIVE 档案；
 * - 状态流转：ACTIVE ⇄ SUSPENDED，ACTIVE/SUSPENDED → INACTIVE（终态），按钮按权限 + 状态显隐。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:driver:list',
  query: 'gad:vehicle:driver:query',
  add: 'gad:vehicle:driver:add',
  edit: 'gad:vehicle:driver:edit',
  status: 'gad:vehicle:driver:status'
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
const rows = ref<VehicleDriverVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  siteId: string
  driverType: VehicleDriverType | ''
  driverStatus: VehicleDriverStatus | ''
  qualificationStatus: VehicleQualificationStatus | ''
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  siteId: '',
  driverType: '',
  driverStatus: '',
  qualificationStatus: ''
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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listDrivers({
      companyId: companyKey.value,
      siteId: siteId || undefined,
      driverType: query.driverType || undefined,
      driverStatus: query.driverStatus || undefined,
      qualificationStatus: query.qualificationStatus || undefined,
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
  query.driverType = ''
  query.driverStatus = ''
  query.qualificationStatus = ''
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
    ElMessage.warning('当前用户没有新增驾驶员档案权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VehicleDriverVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑驾驶员档案权限')
    return
  }
  if (row.driverStatus === 'INACTIVE') {
    ElMessage.warning('已停用的驾驶员档案不允许修改')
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
const detail = ref<VehicleDriverVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getDriver(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleDriverVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看驾驶员档案详情的权限')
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

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<VehicleDriverVO | null>(null)
const statusForm = reactive<{ targetStatus: VehicleDriverStatus | ''; reason: string }>({
  targetStatus: '',
  reason: ''
})

const statusTargetOptions = computed<Array<{ value: VehicleDriverStatus; label: string }>>(() =>
  allowedDriverTargets(statusTarget.value?.driverStatus).map((value) => ({
    value,
    label: driverStatusLabel(value)
  }))
)

function openStatus(row: VehicleDriverVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有驾驶员状态变更权限')
    return
  }
  const allowed = allowedDriverTargets(row.driverStatus)
  if (allowed.length === 0) {
    ElMessage.warning('已停用的驾驶员档案不可再变更状态')
    return
  }
  statusTarget.value = row
  statusForm.targetStatus = allowed[0]
  statusForm.reason = ''
  statusVisible.value = true
}

function handleStatusVisibleChange(value: boolean): void {
  statusVisible.value = value
  if (!value) {
    statusTarget.value = null
  }
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const target = statusTarget.value
  if (!target) return
  if (!statusForm.targetStatus) {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusForm.reason.trim().length > 1000) {
    ElMessage.warning('状态变更原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeDriverStatus(target.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('驾驶员档案状态已变更')
    statusVisible.value = false
    await getList()
    if (detailVisible.value && detailId.value === target.id) {
      await loadDetail()
    }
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
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  statusVisible.value = false
  statusTarget.value = null
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="driver-page app-container">

    <el-card shadow="never" class="driver-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="姓名/工号/联系电话"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="站点">
          <GadRefInput v-model="query.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" style="width: 130px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="人员类型">
          <el-select v-model="query.driverType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in DRIVER_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="档案状态">
          <el-select v-model="query.driverStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in DRIVER_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="资格状态">
          <el-select v-model="query.qualificationStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in QUALIFICATION_STATUS_OPTIONS"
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
        <div class="driver-page__toolbar">
          <span class="driver-page__title">驾驶员档案</span>
          <div class="driver-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增档案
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
        empty-text="暂无驾驶员档案"
      >
        <el-table-column label="员工姓名" prop="employeeName" min-width="110" show-overflow-tooltip />
        <el-table-column label="员工" prop="employeeId" width="100" align="center"><template #default="{ row }"><GadRefLabel kind="employee" :value="row.employeeId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="工号" prop="employeeNo" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.employeeNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="人员类型" width="130" align="center">
          <template #default="{ row }">
            {{ driverTypeLabel(row.driverType) }}
          </template>
        </el-table-column>
        <el-table-column label="联系电话" prop="mobile" width="130" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.mobile || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="档案状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="driverStatusTagType(row.driverStatus)" size="small">
              {{ driverStatusLabel(row.driverStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="资格状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="qualificationStatusTagType(row.qualificationStatus)" size="small">
              {{ qualificationStatusLabel(row.qualificationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="资格有效期" width="200" align="center">
          <template #default="{ row }">
            {{ row.effectiveFrom || '—' }} ~ {{ row.effectiveTo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.driverStatus !== 'INACTIVE'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && allowedDriverTargets(row.driverStatus).length > 0"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="driver-page__pagination">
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

    <DriverForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <DriverDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="statusVisible"
      title="驾驶员档案状态变更"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="driver-page__dialog-alert"
        :title="`当前档案「${statusTarget?.employeeName ?? ''}」状态为「${driverStatusLabel(statusTarget?.driverStatus)}」，请选择目标状态。`"
      />
      <el-form label-width="90px">
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.targetStatus" placeholder="请选择" style="width: 220px">
            <el-option
              v-for="item in statusTargetOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="statusForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，说明状态变更原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取 消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">
          确认变更
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.driver-page__alert {
  margin-bottom: 12px;
}

.driver-page__filter {
  margin-bottom: 12px;
}

.driver-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.driver-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.driver-page__title {
  font-size: 15px;
  font-weight: 600;
}

.driver-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.driver-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.driver-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
