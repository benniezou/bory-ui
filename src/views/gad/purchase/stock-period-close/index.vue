<script setup name="GadPurchaseStockPeriodClose" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  checkStockPeriodClose,
  closeStockPeriodClose,
  generateStockPeriodClose,
  getStockPeriodClose,
  getStockPeriodCloseActions,
  listStockPeriodCloses,
  reopenStockPeriodClose
} from '@/api/gad/purchase/stock-period-close'
import type {
  Id,
  StockPeriodCloseActionCode,
  StockPeriodCloseStatus,
  StockPeriodSnapshotVO,
  StockPeriodCloseVO
} from '@/types/gad/purchase/stock-period-close'
import {
  STOCK_PERIOD_CLOSE_STATUS_OPTIONS,
  stockPeriodCloseStatusLabel,
  stockPeriodCloseStatusTagType
} from '@/types/gad/purchase/stock-period-close'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.2.10 库存月结页（menu: gad/purchase/stock-period-close/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:stock:period:list',
  query: 'gad:supply:stock:period:query',
  generate: 'gad:supply:stock:period:generate',
  check: 'gad:supply:stock:period:check',
  close: 'gad:supply:stock:period:close',
  reopen: 'gad:supply:stock:period:reopen'
} as const

const ACTION_PERMISSIONS: Record<StockPeriodCloseActionCode, string> = {
  VIEW: PERM.query,
  CHECK: PERM.check,
  CLOSE: PERM.close,
  REOPEN: PERM.reopen
}

const ACTION_LABELS: Record<StockPeriodCloseActionCode, string> = {
  VIEW: '详情',
  CHECK: '核对',
  CLOSE: '关闭月结',
  REOPEN: '重开'
}

const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

function currentPeriodCode(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  return `${now.getFullYear()}-${month}`
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  const message = normalized.message || '操作失败，请刷新后重试'
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function requiredTextValidator(label: string): (text: string) => true | string {
  return (text: string) => {
    const value = String(text ?? '').trim()
    if (value === '') return `${label}不能为空`
    if (value.length > 500) return `${label}最多 500 字符`
    return true
  }
}

const query = reactive<{
  pageNum: number
  pageSize: number
  periodCode: string
  status: StockPeriodCloseStatus | ''
}>({
  pageNum: 1,
  pageSize: 10,
  periodCode: '',
  status: ''
})

const loading = ref(false)
const rows = ref<StockPeriodCloseVO[]>([])
const total = ref(0)
let listSeq = 0

const canUseActionColumn = computed<boolean>(() => checkPermi(Object.values(ACTION_PERMISSIONS)))

async function loadList(): Promise<void> {
  if (companyKey.value === '') return
  const seq = listSeq + 1
  listSeq = seq
  loading.value = true
  try {
    const page = await listStockPeriodCloses({
      companyId: companyKey.value,
      periodCode: query.periodCode.trim() || undefined,
      status: query.status || undefined,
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
  query.periodCode = ''
  query.status = ''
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

function canRow(row: StockPeriodCloseVO, code: StockPeriodCloseActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function visibleActions(row: StockPeriodCloseVO): StockPeriodCloseActionCode[] {
  return (row.availableActions ?? []).filter(
    (code: StockPeriodCloseActionCode) => code !== 'VIEW' && canRow(row, code)
  )
}

const actionBusy = ref('')

async function runAction(row: StockPeriodCloseVO, code: StockPeriodCloseActionCode): Promise<void> {
  if (actionBusy.value !== '') return
  if (code === 'VIEW') {
    await openDetail(row.id)
    return
  }
  const companyId = companyKey.value
  actionBusy.value = `${row.id}:${code}`
  try {
    if (code === 'CHECK') {
      await ElMessageBox.confirm(`对期间 ${row.periodCode}（第 ${row.closeVersion ?? 1} 版月结）执行月结核对？`, '核对确认', {
        confirmButtonText: '开始核对',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await checkStockPeriodClose(row.id, companyId)
    } else if (code === 'CLOSE') {
      await ElMessageBox.confirm(
        `关闭期间 ${row.periodCode}（第 ${row.closeVersion ?? 1} 版月结）？关闭后将固化库存快照并限制该期间库存业务，确认执行？`,
        '关闭月结确认',
        { confirmButtonText: '关闭月结', cancelButtonText: '取消', type: 'warning' }
      )
      await closeStockPeriodClose(row.id, companyId)
    } else if (code === 'REOPEN') {
      const { value } = await ElMessageBox.prompt(`重开已关闭期间 ${row.periodCode}，重开原因必填。`, '重开月结', {
        inputType: 'textarea',
        inputPlaceholder: '重开原因（必填）',
        inputValidator: requiredTextValidator('重开原因')
      })
      await reopenStockPeriodClose(row.id, companyId, { reason: String(value ?? '').trim() })
    }
    ElMessage.success('操作成功')
    await loadList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await loadList()
  } finally {
    actionBusy.value = ''
  }
}

// ---------------------------------------------------------------- 生成月结

const generateVisible = ref(false)
const generating = ref(false)
const generateForm = reactive<{
  periodCode: string
  remark: string
}>({
  periodCode: '',
  remark: ''
})

function openGenerate(): void {
  if (companyKey.value === '') return
  generateForm.periodCode = ''
  generateForm.remark = ''
  generateVisible.value = true
}

async function submitGenerate(): Promise<void> {
  if (generating.value) return
  const periodCode = generateForm.periodCode.trim()
  if (!PERIOD_PATTERN.test(periodCode)) {
    ElMessage.warning('会计期间格式必须为 YYYY-MM（例如 2026-05）')
    return
  }
  if (periodCode > currentPeriodCode()) {
    ElMessage.warning('月结期间不能晚于当前月份')
    return
  }
  if (generateForm.remark.trim().length > 500) {
    ElMessage.warning('备注最多 500 字符')
    return
  }
  generating.value = true
  try {
    await generateStockPeriodClose({
      companyId: companyKey.value,
      periodCode,
      remark: generateForm.remark.trim() || null
    })
    ElMessage.success('月结记录已生成')
    generateVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    generating.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<StockPeriodCloseVO | null>(null)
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
      getStockPeriodClose(id, companyKey.value),
      getStockPeriodCloseActions(id, companyKey.value)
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
  generateVisible.value = false
  actionBusy.value = ''
  query.pageNum = 1
  rows.value = []
  total.value = 0
  if (value !== '') void loadList()
})

onMounted(() => {
  if (companyKey.value !== '') void loadList()
})

function snapshotText(value?: string | null): string {
  return value === undefined || value === null || value === '' ? '—' : value
}
</script>

<template>
  <div class="app-container purchase-stock-period-close">

    <el-form :inline="true" :model="query" class="sp__filters" @submit.prevent>
      <el-form-item label="会计期间">
        <el-input v-model="query.periodCode" clearable placeholder="YYYY-MM" style="width: 130px" />
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="option in STOCK_PERIOD_CLOSE_STATUS_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleSearch">查询</el-button>
        <el-button icon="Refresh" @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="sp__toolbar">
      <el-col :span="1.5">
        <el-button v-if="checkPermi([PERM.generate])" type="primary" plain icon="Plus" @click="openGenerate">
          生成月结
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="loadList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="periodCode" label="会计期间" width="110" />
      <el-table-column prop="closeVersion" label="版本" width="70" align="center" />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="stockPeriodCloseStatusTagType(row.status)" size="small">
            {{ stockPeriodCloseStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="totalItemCount" label="快照条目数" width="100" align="right" />
      <el-table-column label="库存总量" width="110" align="right">
        <template #default="{ row }">{{ snapshotText(row.totalStockQty) }}</template>
      </el-table-column>
      <el-table-column label="库存金额" width="120" align="right">
        <template #default="{ row }">{{ snapshotText(row.totalStockAmount) }}</template>
      </el-table-column>
      <el-table-column label="业务截止时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.transactionCutoff) }}</template>
      </el-table-column>
      <el-table-column label="关闭时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.closedAt) }}</template>
      </el-table-column>
      <el-table-column label="创建时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column v-if="canUseActionColumn" label="操作" width="220" fixed="right">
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
            :type="code === 'REOPEN' ? 'danger' : 'primary'"
            :disabled="actionBusy !== ''"
            @click="runAction(row, code)"
          >
            {{ ACTION_LABELS[code] }}
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无月结记录" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="sp__pagination"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />

    <!-- 生成月结 -->
    <el-dialog v-model="generateVisible" title="生成月结" width="560px" :close-on-click-modal="false">
      <el-form label-width="100px">
        <el-form-item label="会计期间" required>
          <el-input v-model="generateForm.periodCode" maxlength="7" placeholder="YYYY-MM，例如 2026-05" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="generateForm.remark" type="textarea" :rows="3" maxlength="500" show-word-limit />
        </el-form-item>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="同一期间若已存在未重开的月结记录将无法重复生成；生成时要求存在带仓位的库存余额。"
        />
      </el-form>
      <template #footer>
        <el-button @click="generateVisible = false">取消</el-button>
        <el-button type="primary" :loading="generating" @click="submitGenerate">生成</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" :title="`月结详情 - ${detail?.periodCode ?? ''}`" size="1080px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border class="sp__desc">
            <el-descriptions-item label="会计期间">{{ detail.periodCode }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="stockPeriodCloseStatusTagType(detail.status)" size="small">
                {{ stockPeriodCloseStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="月结版本">{{ detail.closeVersion ?? 1 }}</el-descriptions-item>
            <el-descriptions-item label="快照条目数">{{ detail.totalItemCount ?? 0 }}</el-descriptions-item>
            <el-descriptions-item label="库存总量">{{ snapshotText(detail.totalStockQty) }}</el-descriptions-item>
            <el-descriptions-item label="库存金额">{{ snapshotText(detail.totalStockAmount) }}</el-descriptions-item>
            <el-descriptions-item label="业务截止时间">{{ formatDateTime(detail.transactionCutoff) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="关闭人"><GadRefLabel kind="person" :value="detail.closedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="关闭时间">{{ formatDateTime(detail.closedAt) }}</el-descriptions-item>
            <el-descriptions-item label="重开人"><GadRefLabel kind="person" :value="detail.reopenedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="重开时间">{{ formatDateTime(detail.reopenedAt) }}</el-descriptions-item>
            <el-descriptions-item label="重开原因" :span="2">{{ detail.reopenReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="核对结果" :span="2">{{ detail.checkResult || '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          </el-descriptions>
          <el-table :data="detail.snapshots || []" border size="small">
            <el-table-column prop="itemCode" label="物品编码" width="120" fixed="left" />
            <el-table-column prop="itemName" label="物品名称" min-width="130" show-overflow-tooltip fixed="left" />
            <el-table-column label="仓位" width="80">
              <template #default="{ row }">{{ snapshotText(row.locationId) }}</template>
            </el-table-column>
            <el-table-column label="批次" width="100">
              <template #default="{ row }">{{ snapshotText(row.lotNo) }}</template>
            </el-table-column>
            <el-table-column label="单位" width="70">
              <template #default="{ row }">{{ snapshotText(row.unitCode) }}</template>
            </el-table-column>
            <el-table-column label="期初" width="85" align="right">
              <template #default="{ row }">{{ snapshotText(row.openingQty) }}</template>
            </el-table-column>
            <el-table-column label="入库" width="85" align="right">
              <template #default="{ row }">{{ snapshotText(row.inboundQty) }}</template>
            </el-table-column>
            <el-table-column label="退货" width="85" align="right">
              <template #default="{ row }">{{ snapshotText(row.returnQty) }}</template>
            </el-table-column>
            <el-table-column label="出库" width="85" align="right">
              <template #default="{ row }">{{ snapshotText(row.issueQty) }}</template>
            </el-table-column>
            <el-table-column label="调拨入" width="85" align="right">
              <template #default="{ row }">{{ snapshotText(row.transferInQty) }}</template>
            </el-table-column>
            <el-table-column label="调拨出" width="85" align="right">
              <template #default="{ row }">{{ snapshotText(row.transferOutQty) }}</template>
            </el-table-column>
            <el-table-column label="报废" width="85" align="right">
              <template #default="{ row }">{{ snapshotText(row.scrapQty) }}</template>
            </el-table-column>
            <el-table-column label="调整" width="85" align="right">
              <template #default="{ row }">{{ snapshotText(row.adjustmentQty) }}</template>
            </el-table-column>
            <el-table-column label="期末" width="85" align="right">
              <template #default="{ row }">{{ snapshotText(row.closingQty) }}</template>
            </el-table-column>
            <el-table-column label="单位成本" width="95" align="right">
              <template #default="{ row }">{{ snapshotText(row.unitCost) }}</template>
            </el-table-column>
            <el-table-column label="期末金额" width="110" align="right">
              <template #default="{ row }">{{ snapshotText(row.closingAmount) }}</template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-stock-period-close {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sp__filters {
  margin-top: 0;
}

.sp__toolbar {
  margin-bottom: 8px;
}

.sp__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.sp__desc {
  margin-bottom: 12px;
}
</style>
