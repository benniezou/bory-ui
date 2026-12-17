<script setup name="GadVehicleContract" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  activateContract,
  getContract,
  listContracts,
  terminateContract
} from '@/api/gad/vehicle/contract'
import {
  CONTRACT_STATUS_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  contractSettlementLabel,
  contractStatusLabel,
  contractStatusTagType,
  contractTypeLabel,
  type VehicleContractStatus,
  type VehicleContractType,
  type VehicleContractVO
} from '@/types/gad/vehicle/contract'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import ContractForm from './components/ContractForm.vue'
import ContractDetail from './components/ContractDetail.vue'

/**
 * GAD-08.3 车辆租赁/外包合同列表页（菜单组件 gad/vehicle/contract/index）。
 *
 * - 列表按公司隔离，可按车辆/合同类型/状态/关键字筛选；
 * - 新增为草稿；仅草稿可编辑与生效；生效后可终止（必须填写终止原因）；
 * - 按钮按权限码 + 合同状态显隐，动作后刷新列表与详情。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:contract:list',
  query: 'gad:vehicle:contract:query',
  add: 'gad:vehicle:contract:add',
  edit: 'gad:vehicle:contract:edit',
  activate: 'gad:vehicle:contract:activate',
  terminate: 'gad:vehicle:contract:terminate'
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
const rows = ref<VehicleContractVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  contractType: VehicleContractType | ''
  contractStatus: VehicleContractStatus | ''
  vehicleId: string
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  contractType: '',
  contractStatus: '',
  vehicleId: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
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
    const result = await listContracts({
      companyId: companyKey.value,
      vehicleId: vehicleId || undefined,
      contractType: query.contractType || undefined,
      contractStatus: query.contractStatus || undefined,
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
  query.contractType = ''
  query.contractStatus = ''
  query.vehicleId = ''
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
    ElMessage.warning('当前用户没有新增车辆合同权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VehicleContractVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑车辆合同权限')
    return
  }
  if (row.contractStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的车辆合同可编辑')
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
const detail = ref<VehicleContractVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getContract(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleContractVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆合同详情的权限')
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

// ---------------------------------------------------------------- 合同生效

async function handleActivate(row: VehicleContractVO): Promise<void> {
  if (!hasPermission(PERM.activate)) {
    ElMessage.warning('当前用户没有车辆合同生效权限')
    return
  }
  if (row.contractStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的车辆合同可生效')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认将合同「${row.contractNo}」置为生效？生效后不可再编辑，仅可终止。`,
      '合同生效',
      { type: 'warning', confirmButtonText: '确认生效', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  try {
    await activateContract(row.id, companyKey.value)
    ElMessage.success('车辆合同已生效')
    await getList()
    if (detailVisible.value && detailId.value === row.id) {
      await loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 合同终止

const terminateVisible = ref(false)
const terminateSubmitting = ref(false)
const terminateTarget = ref<VehicleContractVO | null>(null)
const terminateFormRef = ref<FormInstance>()
const terminateForm = reactive({ reason: '' })

const terminateRules: FormRules = {
  reason: [
    { required: true, message: '请输入终止原因', trigger: 'blur' },
    { max: 1000, message: '终止原因不能超过 1000 个字符', trigger: 'blur' }
  ]
}

function openTerminate(row: VehicleContractVO): void {
  if (!hasPermission(PERM.terminate)) {
    ElMessage.warning('当前用户没有车辆合同终止权限')
    return
  }
  if (row.contractStatus !== 'ACTIVE') {
    ElMessage.warning('仅生效中的车辆合同可终止')
    return
  }
  terminateTarget.value = row
  terminateForm.reason = ''
  terminateVisible.value = true
}

function handleTerminateVisibleChange(value: boolean): void {
  terminateVisible.value = value
  if (!value) {
    terminateFormRef.value?.clearValidate()
  }
}

async function submitTerminate(): Promise<void> {
  if (terminateSubmitting.value) return
  const target = terminateTarget.value
  if (!target) return
  const instance = terminateFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  const reason = terminateForm.reason.trim()
  if (reason === '') {
    ElMessage.warning('请输入终止原因')
    return
  }
  terminateSubmitting.value = true
  try {
    await terminateContract(target.id, { companyId: companyKey.value, reason })
    ElMessage.success('车辆合同已终止')
    terminateVisible.value = false
    await getList()
    if (detailVisible.value && detailId.value === target.id) {
      await loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    terminateSubmitting.value = false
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
  terminateVisible.value = false
  terminateTarget.value = null
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="contract-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="contract-page__alert"
      title="当前未解析到公司上下文，无法查询车辆合同，请先选择公司。"
    />

    <el-card shadow="never" class="contract-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="合同编号/供应商名称"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="合同类型">
          <el-select v-model="query.contractType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in CONTRACT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="合同状态">
          <el-select v-model="query.contractStatus" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in CONTRACT_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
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
        <div class="contract-page__toolbar">
          <span class="contract-page__title">车辆合同</span>
          <div class="contract-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增合同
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
        empty-text="暂无车辆合同"
      >
        <el-table-column label="合同编号" prop="contractNo" min-width="150" show-overflow-tooltip />
        <el-table-column label="合同类型" width="95" align="center">
          <template #default="{ row }">
            {{ contractTypeLabel(row.contractType) }}
          </template>
        </el-table-column>
        <el-table-column label="车辆ID" prop="vehicleId" width="100" align="center" />
        <el-table-column label="供应商名称" prop="supplierName" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.supplierName || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="开始日期" prop="startDate" width="110" align="center">
          <template #default="{ row }">
            {{ row.startDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="结束日期" prop="endDate" width="110" align="center">
          <template #default="{ row }">
            {{ row.endDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="结算方式" width="100" align="center">
          <template #default="{ row }">
            {{ contractSettlementLabel(row.settlementMethod) }}
          </template>
        </el-table-column>
        <el-table-column label="合同金额" width="110" align="right">
          <template #default="{ row }">
            {{ row.contractAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="contractStatusTagType(row.contractStatus)" size="small">
              {{ contractStatusLabel(row.contractStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="240" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.contractStatus === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.activate) && row.contractStatus === 'DRAFT'"
              link
              type="success"
              size="small"
              @click="handleActivate(row)"
            >
              生效
            </el-button>
            <el-button
              v-if="hasPermission(PERM.terminate) && row.contractStatus === 'ACTIVE'"
              link
              type="danger"
              size="small"
              @click="openTerminate(row)"
            >
              终止
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="contract-page__pagination">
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

    <ContractForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <ContractDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="terminateVisible"
      title="终止车辆合同"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleTerminateVisibleChange"
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="contract-page__dialog-alert"
        :title="`将终止合同「${terminateTarget?.contractNo ?? ''}」，终止后不可恢复。`"
      />
      <el-form ref="terminateFormRef" :model="terminateForm" :rules="terminateRules" label-width="90px">
        <el-form-item label="终止原因" prop="reason">
          <el-input
            v-model="terminateForm.reason"
            type="textarea"
            :rows="4"
            maxlength="1000"
            show-word-limit
            placeholder="必填，说明终止原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="terminateVisible = false">取 消</el-button>
        <el-button type="danger" :loading="terminateSubmitting" @click="submitTerminate">
          确认终止
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.contract-page__alert {
  margin-bottom: 12px;
}

.contract-page__filter {
  margin-bottom: 12px;
}

.contract-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.contract-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.contract-page__title {
  font-size: 15px;
  font-weight: 600;
}

.contract-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.contract-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.contract-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
