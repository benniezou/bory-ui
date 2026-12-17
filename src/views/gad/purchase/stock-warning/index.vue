<script setup name="GadPurchaseStockWarning" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  acknowledgeStockWarning,
  closeStockWarning,
  evaluateStockWarnings,
  getStockWarning,
  getStockWarningActions,
  ignoreStockWarning,
  listStockWarnings,
  processStockWarning,
  reopenStockWarning
} from '@/api/gad/purchase/stock-warning'
import type {
  Id,
  StockWarningActionCode,
  StockWarningActionPayload,
  StockWarningLevel,
  StockWarningStatus,
  StockWarningType,
  StockWarningVO
} from '@/types/gad/purchase/stock-warning'
import {
  STOCK_WARNING_LEVEL_OPTIONS,
  STOCK_WARNING_STATUS_OPTIONS,
  STOCK_WARNING_TYPE_OPTIONS,
  stockWarningLevelLabel,
  stockWarningLevelTagType,
  stockWarningStatusLabel,
  stockWarningStatusTagType,
  stockWarningTypeLabel
} from '@/types/gad/purchase/stock-warning'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.2.8 补货预警页（menu: gad/purchase/stock-warning/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:stock:alert:list',
  query: 'gad:supply:stock:alert:query',
  evaluate: 'gad:supply:stock:alert:evaluate',
  acknowledge: 'gad:supply:stock:alert:acknowledge',
  handle: 'gad:supply:stock:alert:handle',
  close: 'gad:supply:stock:alert:close',
  ignore: 'gad:supply:stock:alert:ignore',
  reopen: 'gad:supply:stock:alert:reopen'
} as const

const ACTION_PERMISSIONS: Record<StockWarningActionCode, string> = {
  VIEW: PERM.query,
  ACKNOWLEDGE: PERM.acknowledge,
  PROCESS: PERM.handle,
  CLOSE: PERM.close,
  IGNORE: PERM.ignore,
  REOPEN: PERM.reopen
}

const ACTION_LABELS: Record<StockWarningActionCode, string> = {
  VIEW: '详情',
  ACKNOWLEDGE: '确认',
  PROCESS: '处理',
  CLOSE: '关闭',
  IGNORE: '忽略',
  REOPEN: '重新打开'
}

const DIGITS_PATTERN = /^\d+$/

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  const message = normalized.message || '操作失败，请刷新后重试'
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

const query = reactive<{
  pageNum: number
  pageSize: number
  status: StockWarningStatus | ''
  warningType: StockWarningType | ''
  warningLevel: StockWarningLevel | ''
  itemId: string
  keyword: string
}>({
  pageNum: 1,
  pageSize: 10,
  status: '',
  warningType: '',
  warningLevel: '',
  itemId: '',
  keyword: ''
})

const loading = ref(false)
const rows = ref<StockWarningVO[]>([])
const total = ref(0)
let listSeq = 0

const canUseActionColumn = computed<boolean>(() => checkPermi(Object.values(ACTION_PERMISSIONS)))

async function loadList(): Promise<void> {
  if (companyKey.value === '') return
  const seq = listSeq + 1
  listSeq = seq
  loading.value = true
  try {
    const page = await listStockWarnings({
      companyId: companyKey.value,
      status: query.status || undefined,
      warningType: query.warningType || undefined,
      warningLevel: query.warningLevel || undefined,
      itemId: query.itemId.trim() || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    })
    if (seq !== listSeq) return
    rows.value = page.rows
    total.value = page.total
  } catch (error) {
    if (seq !== listSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listSeq) loading.value = false
  }
}

function handleSearch(): void {
  query.pageNum = 1
  void loadList()
}

function handleReset(): void {
  query.pageNum = 1
  query.pageSize = 10
  query.status = ''
  query.warningType = ''
  query.warningLevel = ''
  query.itemId = ''
  query.keyword = ''
  void loadList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void loadList()
}

function handleCurrentChange(page: number): void {
  query.pageNum = page
  void loadList()
}

function canRow(row: StockWarningVO, code: StockWarningActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function visibleActions(row: StockWarningVO): StockWarningActionCode[] {
  return (row.availableActions ?? []).filter(
    (code: StockWarningActionCode) => code !== 'VIEW' && canRow(row, code)
  )
}

const actionBusy = ref('')

async function runEvaluate(): Promise<void> {
  if (actionBusy.value !== '') return
  try {
    await ElMessageBox.confirm(
      '按物品库存上下限重新评估补货预警？将刷新或生成预警记录。',
      '预警评估',
      { confirmButtonText: '开始评估', cancelButtonText: '取消', type: 'warning' }
    )
    actionBusy.value = 'evaluate'
    const touched = await evaluateStockWarnings(companyKey.value)
    ElMessage.success(`本次评估触发/刷新 ${touched} 条预警`)
    await loadList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = ''
  }
}

async function runAction(row: StockWarningVO, code: StockWarningActionCode): Promise<void> {
  if (actionBusy.value !== '') return
  if (code === 'VIEW') {
    await openDetail(row.id)
    return
  }
  if (code === 'PROCESS' || code === 'CLOSE' || code === 'IGNORE' || code === 'REOPEN') {
    openActionDialog(row, code)
    return
  }
  if (code === 'ACKNOWLEDGE') {
    actionBusy.value = `${row.id}:ACKNOWLEDGE`
    try {
      await ElMessageBox.confirm(`确认补货预警 ${row.warningNo}？`, '确认预警', {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await acknowledgeStockWarning(row.id, companyKey.value)
      ElMessage.success('预警已确认')
      await loadList()
    } catch (error) {
      if (error === 'cancel' || error === 'close') return
      ElMessage.error(errorMessage(error))
      await loadList()
    } finally {
      actionBusy.value = ''
    }
  }
}

// ---------------------------------------------------------------- 处理 / 关闭 / 忽略 / 重开

type WarningActionMode = 'PROCESS' | 'CLOSE' | 'IGNORE' | 'REOPEN'

const actionDialogVisible = ref(false)
const actionMode = ref<WarningActionMode>('PROCESS')
const actionSaving = ref(false)
const actionTarget = ref<StockWarningVO | null>(null)
const actionForm = reactive<{
  handlingResult: string
  relatedRequestId: string
  reason: string
}>({
  handlingResult: '',
  relatedRequestId: '',
  reason: ''
})

const actionDialogTitle = computed<string>(() => {
  const no = actionTarget.value?.warningNo ?? ''
  if (actionMode.value === 'PROCESS') return `处理预警 - ${no}`
  if (actionMode.value === 'CLOSE') return `关闭预警 - ${no}`
  if (actionMode.value === 'IGNORE') return `忽略预警 - ${no}`
  return `重新打开预警 - ${no}`
})

const actionSubmitLabel = computed<string>(() => {
  if (actionMode.value === 'PROCESS') return '保存处理'
  if (actionMode.value === 'CLOSE') return '确认关闭'
  if (actionMode.value === 'IGNORE') return '确认忽略'
  return '重新打开'
})

function openActionDialog(row: StockWarningVO, mode: WarningActionMode): void {
  actionTarget.value = row
  actionMode.value = mode
  Object.assign(actionForm, {
    handlingResult: row.handlingResult ?? '',
    relatedRequestId: row.relatedRequestId ?? '',
    reason: ''
  })
  actionDialogVisible.value = true
}

async function submitActionDialog(): Promise<void> {
  if (actionSaving.value || !actionTarget.value) return
  const handlingResult = actionForm.handlingResult.trim()
  const relatedRequestId = actionForm.relatedRequestId.trim()
  const reason = actionForm.reason.trim()
  if (relatedRequestId !== '' && !DIGITS_PATTERN.test(relatedRequestId)) {
    ElMessage.warning('关联请购单 ID 必须为数字')
    return
  }
  if (actionMode.value === 'PROCESS' || actionMode.value === 'CLOSE') {
    if (handlingResult.length > 500) {
      ElMessage.warning('处理结果最多 500 字符')
      return
    }
    if (actionMode.value === 'CLOSE' && handlingResult === '') {
      ElMessage.warning('关闭预警时必须填写处理结果')
      return
    }
  }
  if (actionMode.value === 'IGNORE') {
    if (reason === '') {
      ElMessage.warning('忽略预警时必须填写原因')
      return
    }
    if (reason.length > 500) {
      ElMessage.warning('忽略原因最多 500 字符')
      return
    }
  }
  if (actionMode.value === 'REOPEN' && reason.length > 500) {
    ElMessage.warning('重开原因最多 500 字符')
    return
  }
  const payload: StockWarningActionPayload = {}
  if (actionMode.value === 'PROCESS' || actionMode.value === 'CLOSE') {
    payload.handlingResult = handlingResult || null
    payload.relatedRequestId = relatedRequestId || null
  } else {
    payload.reason = reason || null
  }
  const id = actionTarget.value.id
  const companyId = companyKey.value
  actionSaving.value = true
  try {
    if (actionMode.value === 'PROCESS') {
      await processStockWarning(id, companyId, payload)
    } else if (actionMode.value === 'CLOSE') {
      await closeStockWarning(id, companyId, payload)
    } else if (actionMode.value === 'IGNORE') {
      await ignoreStockWarning(id, companyId, payload)
    } else {
      await reopenStockWarning(id, companyId, payload)
    }
    ElMessage.success('操作成功')
    actionDialogVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSaving.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<StockWarningVO | null>(null)
let detailSeq = 0

async function openDetail(id: Id): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailSeq + 1
  detailSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const [result, actions] = await Promise.all([
      getStockWarning(id, companyKey.value),
      getStockWarningActions(id, companyKey.value)
    ])
    if (seq !== detailSeq) return
    detail.value = { ...result, availableActions: actions }
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailSeq) detailLoading.value = false
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listSeq += 1
  detailSeq += 1
  detailVisible.value = false
  detail.value = null
  actionDialogVisible.value = false
  actionTarget.value = null
  actionBusy.value = ''
  query.pageNum = 1
  rows.value = []
  total.value = 0
  if (value !== '') void loadList()
})

onMounted(() => {
  if (companyKey.value !== '') void loadList()
})
</script>

<template>
  <div class="app-container purchase-stock-warning">

    <el-form :inline="true" :model="query" class="sw__filters" @submit.prevent>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="option in STOCK_WARNING_STATUS_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="预警类型">
        <el-select v-model="query.warningType" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="option in STOCK_WARNING_TYPE_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="预警级别">
        <el-select v-model="query.warningLevel" clearable placeholder="全部" style="width: 110px">
          <el-option
            v-for="option in STOCK_WARNING_LEVEL_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="关键词">
        <el-input v-model="query.keyword" clearable placeholder="预警单号/物品" style="width: 150px" />
      </el-form-item>
      <el-form-item label="物品">
        <el-input v-model="query.itemId" clearable placeholder="物品 ID" style="width: 110px" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleSearch">查询</el-button>
        <el-button icon="Refresh" @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="sw__toolbar">
      <el-col :span="1.5">
        <el-button
          v-if="checkPermi([PERM.evaluate])"
          type="warning"
          plain
          icon="Refresh"
          :loading="actionBusy === 'evaluate'"
          :disabled="actionBusy !== '' && actionBusy !== 'evaluate'"
          @click="runEvaluate"
        >
          预警评估
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="loadList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="warningNo" label="预警单号" min-width="165" show-overflow-tooltip />
      <el-table-column label="物品" min-width="160" show-overflow-tooltip>
        <template #default="{ row }">{{ row.itemCode }} {{ row.itemName }}</template>
      </el-table-column>
      <el-table-column label="类型" width="90">
        <template #default="{ row }">{{ stockWarningTypeLabel(row.warningType) }}</template>
      </el-table-column>
      <el-table-column label="级别" width="80" align="center">
        <template #default="{ row }">
          <el-tag :type="stockWarningLevelTagType(row.warningLevel)" size="small">
            {{ stockWarningLevelLabel(row.warningLevel) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="当前数量" width="95" align="right">
        <template #default="{ row }">{{ row.currentQty ?? '—' }}</template>
      </el-table-column>
      <el-table-column label="阈值数量" width="95" align="right">
        <template #default="{ row }">{{ row.thresholdQty ?? '—' }}</template>
      </el-table-column>
      <el-table-column label="建议补货" width="95" align="right">
        <template #default="{ row }">{{ row.suggestedQty ?? '—' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="95" align="center">
        <template #default="{ row }">
          <el-tag :type="stockWarningStatusTagType(row.status)" size="small">
            {{ stockWarningStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="触发时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.triggeredAt) }}</template>
      </el-table-column>
      <el-table-column v-if="canUseActionColumn" label="操作" width="260" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="checkPermi([PERM.query])"
            link
            type="primary"
            :disabled="actionBusy !== ''"
            @click="openDetail(row.id)"
          >
            详情
          </el-button>
          <el-button
            v-for="code in visibleActions(row)"
            :key="code"
            link
            :type="code === 'IGNORE' ? 'danger' : 'primary'"
            :disabled="actionBusy !== ''"
            @click="runAction(row, code)"
          >
            {{ ACTION_LABELS[code] }}
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无补货预警" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="sw__pagination"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />

    <!-- 处理 / 关闭 / 忽略 / 重新打开 -->
    <el-dialog v-model="actionDialogVisible" :title="actionDialogTitle" width="560px" :close-on-click-modal="false">
      <el-form label-width="120px">
        <template v-if="actionMode === 'PROCESS' || actionMode === 'CLOSE'">
          <el-form-item label="处理结果" :required="actionMode === 'CLOSE'">
            <el-input
              v-model="actionForm.handlingResult"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              :placeholder="actionMode === 'CLOSE' ? '处理结果必填' : '处理结果（选填）'"
            />
          </el-form-item>
          <el-form-item label="关联请购单 ID">
            <el-input v-model="actionForm.relatedRequestId" maxlength="20" placeholder="选填（数字）" />
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item :label="actionMode === 'IGNORE' ? '忽略原因' : '重开原因'" :required="actionMode === 'IGNORE'">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              :placeholder="actionMode === 'IGNORE' ? '忽略原因必填' : '重开原因（选填）'"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="actionDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="actionSaving" @click="submitActionDialog">
          {{ actionSubmitLabel }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" :title="`预警详情 - ${detail?.warningNo ?? ''}`" size="680px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="预警单号">{{ detail.warningNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="stockWarningStatusTagType(detail.status)" size="small">
                {{ stockWarningStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="物品编码">{{ detail.itemCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="物品名称">{{ detail.itemName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="物品 ID">{{ detail.itemId }}</el-descriptions-item>
            <el-descriptions-item label="仓位"><GadRefLabel kind="location" :value="detail.locationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="预警类型">{{ stockWarningTypeLabel(detail.warningType) }}</el-descriptions-item>
            <el-descriptions-item label="预警级别">
              <el-tag :type="stockWarningLevelTagType(detail.warningLevel)" size="small">
                {{ stockWarningLevelLabel(detail.warningLevel) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="当前数量">{{ detail.currentQty ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="阈值数量">{{ detail.thresholdQty ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="建议补货数量">{{ detail.suggestedQty ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="触发时间">{{ formatDateTime(detail.triggeredAt) }}</el-descriptions-item>
            <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.acknowledgedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="确认时间">{{ formatDateTime(detail.acknowledgedAt) }}</el-descriptions-item>
            <el-descriptions-item label="处理人"><GadRefLabel kind="person" :value="detail.handledBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="处理时间">{{ formatDateTime(detail.handledAt) }}</el-descriptions-item>
            <el-descriptions-item label="处理结果" :span="2">{{ detail.handlingResult || '—' }}</el-descriptions-item>
            <el-descriptions-item label="关联请购单">{{ detail.relatedRequestId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="关闭时间">{{ formatDateTime(detail.closedAt) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间" :span="2">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          </el-descriptions>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-stock-warning {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sw__filters {
  margin-top: 0;
}

.sw__toolbar {
  margin-bottom: 8px;
}

.sw__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
