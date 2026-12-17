<script setup name="GadResourceAllocation" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  endResourceAllocation,
  expireResourceAllocation,
  getResourceAllocation,
  listResourceAllocationHistory,
  listResourceAllocations,
  recallResourceAllocation
} from '@/api/gad/resource/allocation'
import {
  RESOURCE_ALLOCATION_HISTORY_CHANGE_TYPE_OPTIONS,
  RESOURCE_ALLOCATION_STATUS_OPTIONS,
  RESOURCE_ALLOCATION_TARGET_TYPE_OPTIONS,
  resourceAllocationChangeTypeLabel,
  resourceAllocationStatusLabel,
  resourceAllocationStatusTagType,
  resourceAllocationTargetTypeLabel,
  type ResourceAllocationHistoryVO,
  type ResourceAllocationVO
} from '@/types/gad/resource/allocation'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 办公资源调拨页（菜单组件 gad/resource/allocation/index）。
 *
 * - 列表按公司上下文展示生效中的资源分配关系，支持资源、状态、目标类型/部门/人员、关键字筛选；
 * - 仅生效中（ACTIVE）分配可执行终止、召回、到期动作，动作必须填写变更原因；
 * - 详情抽屉展示分配明细与多部门使用范围；历史抽屉按资源/分配单/变更类型分页查询。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:allocation:list',
  query: 'gad:resource:allocation:query',
  end: 'gad:resource:allocation:end',
  recall: 'gad:resource:allocation:recall',
  expire: 'gad:resource:allocation:expire',
  history: 'gad:resource:allocation:history'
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
const rows = ref<ResourceAllocationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  resourceId: '',
  status: '',
  targetType: '',
  targetDeptId: '',
  targetEmployeeId: '',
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
    const result = await listResourceAllocations({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      resourceId: query.resourceId.trim() || undefined,
      status: query.status.trim() || undefined,
      targetType: query.targetType.trim() || undefined,
      targetDeptId: query.targetDeptId.trim() || undefined,
      targetEmployeeId: query.targetEmployeeId.trim() || undefined,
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
    { value: query.targetDeptId.trim(), label: '目标部门ID' },
    { value: query.targetEmployeeId.trim(), label: '目标人员ID' }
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
  query.targetType = ''
  query.targetDeptId = ''
  query.targetEmployeeId = ''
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ResourceAllocationVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getResourceAllocation(id, companyKey.value)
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

function openDetail(row: ResourceAllocationVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源调拨详情的权限')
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

// ---------------------------------------------------------------- 动作：终止 / 召回 / 到期

type AllocationActionType = 'end' | 'recall' | 'expire'

const actionVisible = ref(false)
const actionSaving = ref(false)
const actionType = ref<AllocationActionType>('end')
const actionRow = ref<ResourceAllocationVO | null>(null)
const actionForm = reactive({
  changeReason: ''
})

function actionLabel(type: AllocationActionType): string {
  if (type === 'end') return '终止'
  if (type === 'recall') return '召回'
  return '到期'
}

function actionPermission(type: AllocationActionType): string {
  if (type === 'end') return PERM.end
  if (type === 'recall') return PERM.recall
  return PERM.expire
}

function actionResultLabel(type: AllocationActionType): string {
  if (type === 'end') return '已终止'
  if (type === 'recall') return '已召回'
  return '已到期'
}

function openAction(row: ResourceAllocationVO, type: AllocationActionType): void {
  if (!hasPermission(actionPermission(type))) {
    ElMessage.warning(`当前用户没有${actionLabel(type)}资源调拨的权限`)
    return
  }
  if (row.status !== 'ACTIVE') {
    ElMessage.warning('仅生效中的资源调拨可执行该动作')
    return
  }
  actionRow.value = row
  actionType.value = type
  actionForm.changeReason = ''
  actionVisible.value = true
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionSaving.value = false
    actionRow.value = null
  }
}

async function handleActionSubmit(): Promise<void> {
  if (actionSaving.value) return
  const row = actionRow.value
  if (row === null) return
  const reason = actionForm.changeReason.trim()
  if (reason === '') {
    ElMessage.warning(`请填写${actionLabel(actionType.value)}原因`)
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('变更原因长度不能超过 1000 个字符')
    return
  }
  actionSaving.value = true
  try {
    const payload = { changeReason: reason }
    if (actionType.value === 'end') {
      await endResourceAllocation(row.id, payload, companyKey.value)
    } else if (actionType.value === 'recall') {
      await recallResourceAllocation(row.id, payload, companyKey.value)
    } else {
      await expireResourceAllocation(row.id, payload, companyKey.value)
    }
    ElMessage.success(`资源调拨${actionLabel(actionType.value)}成功`)
    actionVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSaving.value = false
  }
}

// ---------------------------------------------------------------- 调拨历史

const historyVisible = ref(false)
const historyLoading = ref(false)
const historyRows = ref<ResourceAllocationHistoryVO[]>([])
const historyTotal = ref(0)

const historyQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  resourceId: '',
  allocationId: '',
  changeType: ''
})

let historyRequestSeq = 0

async function getHistoryList(): Promise<void> {
  if (companyKey.value === '') {
    historyRows.value = []
    historyTotal.value = 0
    return
  }
  if (!hasPermission(PERM.history)) {
    historyRows.value = []
    historyTotal.value = 0
    return
  }
  const seq = historyRequestSeq + 1
  historyRequestSeq = seq
  historyLoading.value = true
  try {
    const result = await listResourceAllocationHistory({
      pageNum: historyQuery.pageNum,
      pageSize: historyQuery.pageSize,
      companyId: companyKey.value,
      resourceId: historyQuery.resourceId.trim() || undefined,
      allocationId: historyQuery.allocationId.trim() || undefined,
      changeType: historyQuery.changeType.trim() || undefined
    })
    if (seq !== historyRequestSeq) return
    historyRows.value = result.rows
    historyTotal.value = result.total
  } catch (error) {
    if (seq !== historyRequestSeq) return
    historyRows.value = []
    historyTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === historyRequestSeq) historyLoading.value = false
  }
}

function openHistory(row?: ResourceAllocationVO): void {
  if (!hasPermission(PERM.history)) {
    ElMessage.warning('当前用户没有查看调拨历史的权限')
    return
  }
  historyQuery.pageNum = 1
  historyQuery.pageSize = 10
  historyQuery.resourceId = row?.resourceId ?? ''
  historyQuery.allocationId = row?.id ?? ''
  historyQuery.changeType = ''
  historyVisible.value = true
  void getHistoryList()
}

function handleHistoryVisibleChange(value: boolean): void {
  historyVisible.value = value
  if (!value) {
    historyRequestSeq += 1
    historyLoading.value = false
    historyRows.value = []
    historyTotal.value = 0
  }
}

function handleHistoryQuery(): void {
  const checks: Array<{ value: string; label: string }> = [
    { value: historyQuery.resourceId.trim(), label: '资源ID' },
    { value: historyQuery.allocationId.trim(), label: '调拨单ID' }
  ]
  for (const item of checks) {
    if (item.value !== '' && !isPositiveId(item.value)) {
      ElMessage.warning(`${item.label}必须为正整数`)
      return
    }
  }
  historyQuery.pageNum = 1
  void getHistoryList()
}

function resetHistoryQuery(): void {
  historyQuery.resourceId = ''
  historyQuery.allocationId = ''
  historyQuery.changeType = ''
  historyQuery.pageNum = 1
  void getHistoryList()
}

function handleHistoryPageChange(page: number): void {
  historyQuery.pageNum = page
  void getHistoryList()
}

function handleHistorySizeChange(size: number): void {
  historyQuery.pageSize = size
  historyQuery.pageNum = 1
  void getHistoryList()
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  actionVisible.value = false
  historyRequestSeq += 1
  historyVisible.value = false
  historyLoading.value = false
  historyRows.value = []
  historyTotal.value = 0
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="allocation-page app-container">

    <el-card shadow="never" class="allocation-page__filter">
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
              v-for="item in RESOURCE_ALLOCATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="目标类型">
          <el-select v-model="query.targetType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in RESOURCE_ALLOCATION_TARGET_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="目标部门">
          <GadRefInput v-model="query.targetDeptId" kind="department" :company-id="companyKey" clearable placeholder="请选择目标部门" style="width: 130px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="目标人员">
          <GadRefInput v-model="query.targetEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择目标人员" style="width: 130px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="调拨单号"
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
        <div class="allocation-page__toolbar">
          <span class="allocation-page__title">资源调拨</span>
          <div class="allocation-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.history)" @click="openHistory()">调拨历史</el-button>
          </div>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无资源调拨"
      >
        <el-table-column label="调拨单号" prop="allocationNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="资源ID" prop="resourceId" min-width="105" show-overflow-tooltip />
        <el-table-column label="分配类型" prop="allocationType" width="100" show-overflow-tooltip />
        <el-table-column label="目标类型" width="100" align="center">
          <template #default="{ row }">{{ resourceAllocationTargetTypeLabel(row.targetType) }}</template>
        </el-table-column>
        <el-table-column label="目标部门" min-width="100" show-overflow-tooltip>
          <template #default="{ row }"><GadRefLabel kind="department" :value="row.targetDeptId" :company-id="companyKey" /></template>
        </el-table-column>
        <el-table-column label="目标人员" min-width="100" show-overflow-tooltip>
          <template #default="{ row }"><GadRefLabel kind="employee" :value="row.targetEmployeeId" :company-id="companyKey" /></template>
        </el-table-column>
        <el-table-column label="目标地点" min-width="100" show-overflow-tooltip>
          <template #default="{ row }"><GadRefLabel kind="location" :value="row.targetLocationId" :company-id="companyKey" /></template>
        </el-table-column>
        <el-table-column label="分配数量" width="90" align="right">
          <template #default="{ row }">{{ row.allocatedQty ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="生效开始" width="165">
          <template #default="{ row }">{{ formatDateTime(row.validFrom) }}</template>
        </el-table-column>
        <el-table-column label="生效结束" width="165">
          <template #default="{ row }">{{ formatDateTime(row.validTo) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="resourceAllocationStatusTagType(row.status)" size="small">
              {{ resourceAllocationStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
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
              v-if="hasPermission(PERM.end) && row.status === 'ACTIVE'"
              link
              type="danger"
              size="small"
              @click="openAction(row, 'end')"
            >
              终止
            </el-button>
            <el-button
              v-if="hasPermission(PERM.recall) && row.status === 'ACTIVE'"
              link
              type="warning"
              size="small"
              @click="openAction(row, 'recall')"
            >
              召回
            </el-button>
            <el-button
              v-if="hasPermission(PERM.expire) && row.status === 'ACTIVE'"
              link
              type="info"
              size="small"
              @click="openAction(row, 'expire')"
            >
              到期
            </el-button>
            <el-button
              v-if="hasPermission(PERM.history)"
              link
              type="primary"
              size="small"
              @click="openHistory(row)"
            >
              历史
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="allocation-page__pagination">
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

    <el-drawer
      :model-value="detailVisible"
      title="资源调拨详情"
      size="820px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="调拨单号">{{ detail.allocationNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="资源ID">{{ detail.resourceId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="申请单ID">{{ detail.applicationId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="申请行ID">{{ detail.applicationLineId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="分配类型">{{ detail.allocationType || '—' }}</el-descriptions-item>
            <el-descriptions-item label="目标类型">{{ resourceAllocationTargetTypeLabel(detail.targetType) }}</el-descriptions-item>
            <el-descriptions-item label="目标部门"><GadRefLabel kind="department" :value="detail.targetDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="目标人员"><GadRefLabel kind="employee" :value="detail.targetEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="目标地点"><GadRefLabel kind="location" :value="detail.targetLocationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="分配数量">{{ detail.allocatedQty ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="resourceAllocationStatusTagType(detail.status)" size="small">
                {{ resourceAllocationStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="生效开始">{{ formatDateTime(detail.validFrom) }}</el-descriptions-item>
            <el-descriptions-item label="生效结束">{{ formatDateTime(detail.validTo) }}</el-descriptions-item>
            <el-descriptions-item label="管理部门"><GadRefLabel kind="department" :value="detail.managerDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="管理人员"><GadRefLabel kind="employee" :value="detail.managerEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
            <el-descriptions-item label="终止人"><GadRefLabel kind="person" :value="detail.endedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="终止时间">{{ formatDateTime(detail.endedAt) }}</el-descriptions-item>
            <el-descriptions-item label="终止原因" :span="2">{{ detail.endReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          </el-descriptions>

          <div class="allocation-page__section-title">多部门使用范围</div>
          <el-table :data="detail.departments ?? []" border stripe size="small" empty-text="暂无多部门使用范围">
            <el-table-column label="部门" prop="deptId" min-width="120" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="department" :value="row.deptId" :company-id="companyKey" /></template></el-table-column>
            <el-table-column label="使用范围" prop="usageScope" min-width="120" show-overflow-tooltip />
            <el-table-column label="生效开始" width="160">
              <template #default="{ row }">{{ formatDateTime(row.validFrom) }}</template>
            </el-table-column>
            <el-table-column label="生效结束" width="160">
              <template #default="{ row }">{{ formatDateTime(row.validTo) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">{{ row.status || '—' }}</template>
            </el-table-column>
            <el-table-column label="创建时间" width="160">
              <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
            </el-table-column>
          </el-table>
        </template>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      :model-value="actionVisible"
      :title="`${actionLabel(actionType)}资源调拨`"
      width="520px"
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="调拨单号">{{ actionRow?.allocationNo || '—' }}</el-form-item>
        <el-form-item label="资源ID">{{ actionRow?.resourceId || '—' }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="resourceAllocationStatusTagType(actionRow?.status)" size="small">
            {{ resourceAllocationStatusLabel(actionRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态">
          <el-tag type="primary" size="small">{{ actionResultLabel(actionType) }}</el-tag>
        </el-form-item>
        <el-form-item label="变更原因" required>
          <el-input
            v-model="actionForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            :placeholder="`必填，请输入${actionLabel(actionType)}原因`"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleActionVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="actionSaving" @click="handleActionSubmit">
          确认{{ actionLabel(actionType) }}
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="historyVisible"
      title="资源调拨历史"
      size="860px"
      @update:model-value="handleHistoryVisibleChange"
    >
      <el-form :inline="true" :model="historyQuery" class="allocation-page__history-filter" @submit.prevent="handleHistoryQuery">
        <el-form-item label="资源ID">
          <el-input
            v-model="historyQuery.resourceId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleHistoryQuery"
          />
        </el-form-item>
        <el-form-item label="调拨单ID">
          <GadRefInput v-model="historyQuery.allocationId" kind="location" :company-id="companyKey" clearable placeholder="请选择调拨单ID" style="width: 130px" @keyup.enter="handleHistoryQuery" />
        </el-form-item>
        <el-form-item label="变更类型">
          <el-select v-model="historyQuery.changeType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in RESOURCE_ALLOCATION_HISTORY_CHANGE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="historyLoading" @click="handleHistoryQuery">查询</el-button>
          <el-button @click="resetHistoryQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table
        v-loading="historyLoading"
        :data="historyRows"
        border
        stripe
        row-key="id"
        size="small"
        empty-text="暂无调拨历史"
      >
        <el-table-column label="变更类型" width="95" align="center">
          <template #default="{ row }">{{ resourceAllocationChangeTypeLabel(row.changeType) }}</template>
        </el-table-column>
        <el-table-column label="资源ID" prop="resourceId" min-width="100" show-overflow-tooltip />
        <el-table-column label="调拨单ID" prop="allocationId" min-width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.allocationId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="变更原因" prop="changeReason" min-width="160" show-overflow-tooltip />
        <el-table-column label="变更前快照" prop="beforeSnapshot" min-width="180" show-overflow-tooltip />
        <el-table-column label="变更后快照" prop="afterSnapshot" min-width="180" show-overflow-tooltip />
        <el-table-column label="来源类型" prop="sourceType" width="100" show-overflow-tooltip />
        <el-table-column label="来源ID" prop="sourceId" width="100" show-overflow-tooltip />
        <el-table-column label="操作人" prop="operatorId" width="100" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.operatorId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="操作时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.operatedAt) }}</template>
        </el-table-column>
      </el-table>

      <div class="allocation-page__pagination">
        <el-pagination
          :current-page="historyQuery.pageNum"
          :page-size="historyQuery.pageSize"
          :total="historyTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleHistorySizeChange"
          @current-change="handleHistoryPageChange"
        />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.allocation-page__alert {
  margin-bottom: 12px;
}

.allocation-page__filter {
  margin-bottom: 12px;
}

.allocation-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.allocation-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.allocation-page__title {
  font-weight: 600;
}

.allocation-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.allocation-page__section-title {
  margin: 16px 0 8px;
  font-weight: 600;
}

.allocation-page__history-filter :deep(.el-form-item) {
  margin-bottom: 8px;
}
</style>
