<script setup lang="ts" name="OrderDetailDrawer">
/**
 * 委外订单详情抽屉
 *
 * - 数据来自 GET /outsource/orders/{id}：订单头 + 明细/工序/用料/模具/变更 + 发料收货汇总
 * - 模具 Tab 展示累计模次与寿命进度（仅 COMPANY 模具参与）
 * - 明细行状态/已收/合格/不良/报废由发料、收货、质检服务回写
 */
import type {
  OsOrderDetailVO,
  OsOrderDetail,
  OsOrderOperation,
  OsOrderMaterial,
  OsOrderMold,
  OsOrderChange,
} from '@/types/api/pmc/outsource/order/order'
import { getOrder } from '@/api/pmc/outsource/order/order'

const { proxy } = getCurrentInstance()
const { erp_os_order_status, erp_os_order_type, erp_os_source_type, erp_os_line_status, erp_os_change_type, erp_os_change_status, erp_os_mode, erp_os_mold_owner, erp_os_mold_status } =
  useDict(
    'erp_os_order_status',
    'erp_os_order_type',
    'erp_os_source_type',
    'erp_os_line_status',
    'erp_os_change_type',
    'erp_os_change_status',
    'erp_os_mode',
    'erp_os_mold_owner',
    'erp_os_mold_status',
  )

const visible = ref(false)
const loading = ref(false)
const activeTab = ref('details')
const detail = ref<OsOrderDetailVO>({})

const order = computed(() => detail.value.order || {})

const lineNoMap = computed(() => {
  const map = new Map<string, number>()
  ;(detail.value.details || []).forEach((row: OsOrderDetail) => {
    if (row.id) map.set(row.id, Number(row.lineNo || 0))
  })
  return map
})

/** 工序/用料按明细行号排序后展示 */
const operationRows = computed(() =>
  [...(detail.value.operations || [])].sort(
    (a: OsOrderOperation, b: OsOrderOperation) =>
      (lineNoMap.value.get(a.orderDetailId || '') || 0) - (lineNoMap.value.get(b.orderDetailId || '') || 0) ||
      Number(a.operationSeq || 0) - Number(b.operationSeq || 0),
  ),
)

const materialRows = computed(() =>
  [...(detail.value.materials || [])].sort(
    (a: OsOrderMaterial, b: OsOrderMaterial) =>
      (lineNoMap.value.get(a.orderDetailId || '') || 0) - (lineNoMap.value.get(b.orderDetailId || '') || 0) ||
      Number(a.lineNo || 0) - Number(b.lineNo || 0),
  ),
)

const moldRows = computed(() =>
  [...(detail.value.molds || [])].sort(
    (a: OsOrderMold, b: OsOrderMold) =>
      (lineNoMap.value.get(a.orderDetailId || '') || 0) - (lineNoMap.value.get(b.orderDetailId || '') || 0),
  ),
)

const changeRows = computed(() => detail.value.changes || [])

function open(id?: string) {
  if (!id) return
  visible.value = true
  activeTab.value = 'details'
  detail.value = {}
  load(id)
}

function load(id: string) {
  loading.value = true
  getOrder(id)
    .then((res) => {
      detail.value = res.data || {}
    })
    .finally(() => {
      loading.value = false
    })
}

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0'
  return Number(value).toFixed(3)
}

function fmtAmount(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.00'
  return Number(value).toFixed(2)
}

function lineNo(detailId?: string): string {
  return detailId ? String(lineNoMap.value.get(detailId) || '-') : '-'
}

function moldPercentage(row: OsOrderMold): number {
  const life = Number(row.lifeShots || 0)
  if (!life) return 0
  const percentage = (Number(row.accumulatedShots || 0) / life) * 100
  return Math.min(100, Math.max(0, Number(percentage.toFixed(1))))
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" title="委外订单详情" size="72%" destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="订单号">{{ order.orderNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="供应商">{{ order.supplierName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <dict-tag :options="erp_os_order_status" :value="order.orderStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="订单类型">
          <dict-tag :options="erp_os_order_type" :value="order.orderType" />
        </el-descriptions-item>
        <el-descriptions-item label="来源">
          <dict-tag :options="erp_os_source_type" :value="order.sourceType" />
          <span v-if="order.sourceRefNo" class="ml6">{{ order.sourceRefNo }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="下单日期">{{ order.orderDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="期望交期">{{ order.expectedDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="总金额">{{ fmtAmount(order.totalAmount) }}</el-descriptions-item>
        <el-descriptions-item label="未税金额">{{ fmtAmount(order.untaxedAmount) }}</el-descriptions-item>
        <el-descriptions-item label="审核人">{{ order.auditBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="审核时间">{{ order.auditTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="结案人">{{ order.closeBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ order.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-row :gutter="16" class="summary-row">
        <el-col :span="4"><div class="summary-item">发料单<b>{{ detail.issueDocCount ?? 0 }}</b></div></el-col>
        <el-col :span="4"><div class="summary-item">收货单<b>{{ detail.receiptDocCount ?? 0 }}</b></div></el-col>
        <el-col :span="4"><div class="summary-item">待检记录<b class="text-warning">{{ detail.pendingQcCount ?? 0 }}</b></div></el-col>
        <el-col :span="3"><div class="summary-item">累计发料<b>{{ fmt(detail.totalIssuedQty) }}</b></div></el-col>
        <el-col :span="3"><div class="summary-item">累计收货<b>{{ fmt(detail.totalReceivedQty) }}</b></div></el-col>
        <el-col :span="3"><div class="summary-item">累计合格<b class="text-success">{{ fmt(detail.totalQualifiedQty) }}</b></div></el-col>
        <el-col :span="3"><div class="summary-item">不良/报废<b class="text-danger">{{ fmt(detail.totalRejectedQty) }} / {{ fmt(detail.totalScrapQty) }}</b></div></el-col>
      </el-row>

      <el-tabs v-model="activeTab">
        <el-tab-pane label="明细" name="details">
          <el-table :data="detail.details || []" size="small" border>
            <el-table-column label="行号" width="60" align="center">
              <template #default="scope">{{ scope.row.lineNo }}</template>
            </el-table-column>
            <el-table-column label="委外方式" width="100" align="center">
              <template #default="scope">
                <dict-tag :options="erp_os_mode" :value="scope.row.subcontractMode" />
              </template>
            </el-table-column>
            <el-table-column label="物料" min-width="190" show-overflow-tooltip>
              <template #default="scope">
                <div>{{ scope.row.materialCode }}</div>
                <small class="text-muted">{{ scope.row.materialName }}</small>
              </template>
            </el-table-column>
            <el-table-column label="计划" width="95" align="right">
              <template #default="scope">{{ fmt(scope.row.planQty) }}</template>
            </el-table-column>
            <el-table-column label="已收" width="95" align="right">
              <template #default="scope">{{ fmt(scope.row.receivedQty) }}</template>
            </el-table-column>
            <el-table-column label="合格" width="95" align="right">
              <template #default="scope">{{ fmt(scope.row.qualifiedQty) }}</template>
            </el-table-column>
            <el-table-column label="不良" width="95" align="right">
              <template #default="scope">{{ fmt(scope.row.rejectedQty) }}</template>
            </el-table-column>
            <el-table-column label="单价 / 金额" width="140" align="right">
              <template #default="scope">
                <div>{{ fmtAmount(scope.row.unitPrice) }}</div>
                <small class="text-muted">{{ fmtAmount(scope.row.amount) }}</small>
              </template>
            </el-table-column>
            <el-table-column label="期望交期" width="110" align="center">
              <template #default="scope">{{ scope.row.expectedDate || '-' }}</template>
            </el-table-column>
            <el-table-column label="行状态" width="110" align="center">
              <template #default="scope">
                <dict-tag :options="erp_os_line_status" :value="scope.row.lineStatus" />
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="工序" name="operations">
          <el-table :data="operationRows" size="small" border>
            <el-table-column label="明细行" width="70" align="center">
              <template #default="scope">{{ lineNo(scope.row.orderDetailId) }}</template>
            </el-table-column>
            <el-table-column label="序号" prop="operationSeq" width="60" align="center" />
            <el-table-column label="工序编码" prop="operationCode" width="120" />
            <el-table-column label="工序名称" prop="operationName" min-width="160" show-overflow-tooltip />
            <el-table-column label="计划 / 完成" width="150" align="right">
              <template #default="scope">{{ fmt(scope.row.planQty) }} / {{ fmt(scope.row.completedQty) }}</template>
            </el-table-column>
            <el-table-column label="单价 / 金额" width="130" align="right">
              <template #default="scope">{{ fmtAmount(scope.row.unitPrice) }} / {{ fmtAmount(scope.row.amount) }}</template>
            </el-table-column>
            <el-table-column label="技术要求" prop="techRequirement" min-width="150" show-overflow-tooltip />
            <el-table-column label="状态" width="100" align="center">
              <template #default="scope">{{ scope.row.status || '-' }}</template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="用料" name="materials">
          <el-table :data="materialRows" size="small" border>
            <el-table-column label="明细行" width="70" align="center">
              <template #default="scope">{{ lineNo(scope.row.orderDetailId) }}</template>
            </el-table-column>
            <el-table-column label="供料方式" width="100" align="center">
              <template #default="scope">{{ scope.row.supplyMode === 'COMPANY' ? '客供料' : '供应商自备' }}</template>
            </el-table-column>
            <el-table-column label="物料" min-width="190" show-overflow-tooltip>
              <template #default="scope">
                <div>{{ scope.row.materialCode }}</div>
                <small class="text-muted">{{ scope.row.materialName }}</small>
              </template>
            </el-table-column>
            <el-table-column label="单件用量" width="95" align="right">
              <template #default="scope">{{ fmt(scope.row.perQty) }}</template>
            </el-table-column>
            <el-table-column label="损耗率" width="85" align="right">
              <template #default="scope">{{ fmt(scope.row.lossRate) }}</template>
            </el-table-column>
            <el-table-column label="需求" width="95" align="right">
              <template #default="scope">{{ fmt(scope.row.planQty) }}</template>
            </el-table-column>
            <el-table-column v-if="materialRows.some((row: OsOrderMaterial) => row.supplyMode === 'COMPANY')" label="已发" width="90" align="right">
              <template #default="scope">{{ scope.row.supplyMode === 'COMPANY' ? fmt(scope.row.issuedQty) : '-' }}</template>
            </el-table-column>
            <el-table-column v-if="materialRows.some((row: OsOrderMaterial) => row.supplyMode === 'COMPANY')" label="已耗" width="90" align="right">
              <template #default="scope">{{ scope.row.supplyMode === 'COMPANY' ? fmt(scope.row.consumedQty) : '-' }}</template>
            </el-table-column>
            <el-table-column v-if="materialRows.some((row: OsOrderMaterial) => row.supplyMode === 'COMPANY')" label="已退" width="90" align="right">
              <template #default="scope">{{ scope.row.supplyMode === 'COMPANY' ? fmt(scope.row.returnedQty) : '-' }}</template>
            </el-table-column>
            <el-table-column label="单位成本" width="100" align="right">
              <template #default="scope">{{ fmtAmount(scope.row.unitCost) }}</template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="模具" name="molds">
          <el-table :data="moldRows" size="small" border>
            <el-table-column label="明细行" width="70" align="center">
              <template #default="scope">{{ lineNo(scope.row.orderDetailId) }}</template>
            </el-table-column>
            <el-table-column label="资产" min-width="180" show-overflow-tooltip>
              <template #default="scope">
                <div>{{ scope.row.assetCode }}</div>
                <small class="text-muted">{{ scope.row.assetName }}</small>
              </template>
            </el-table-column>
            <el-table-column label="归属" width="110" align="center">
              <template #default="scope">
                <dict-tag :options="erp_os_mold_owner" :value="scope.row.moldOwner" />
              </template>
            </el-table-column>
            <el-table-column label="型腔数" prop="cavityCount" width="80" align="center" />
            <el-table-column label="累计 / 寿命" width="130" align="right">
              <template #default="scope">{{ scope.row.accumulatedShots ?? 0 }} / {{ scope.row.lifeShots ?? 0 }}</template>
            </el-table-column>
            <el-table-column label="寿命进度" min-width="160">
              <template #default="scope">
                <el-progress :percentage="moldPercentage(scope.row)" :status="moldPercentage(scope.row) >= 100 ? 'exception' : undefined" />
              </template>
            </el-table-column>
            <el-table-column label="状态" width="100" align="center">
              <template #default="scope">
                <dict-tag :options="erp_os_mold_status" :value="scope.row.moldStatus" />
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="变更" name="changes">
          <el-table :data="changeRows" size="small" border>
            <el-table-column label="变更单号" prop="changeNo" width="200" />
            <el-table-column label="类型" width="100" align="center">
              <template #default="scope">
                <dict-tag :options="erp_os_change_type" :value="scope.row.changeType" />
              </template>
            </el-table-column>
            <el-table-column label="原因" prop="changeReason" min-width="200" show-overflow-tooltip />
            <el-table-column label="审核状态" width="110" align="center">
              <template #default="scope">
                <dict-tag :options="erp_os_change_status" :value="scope.row.auditStatus" />
              </template>
            </el-table-column>
            <el-table-column label="审核人" prop="auditBy" width="100" align="center" />
            <el-table-column label="审核时间" prop="auditTime" width="160" align="center" />
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </div>
  </el-drawer>
</template>

<style scoped>
.summary-row {
  margin: 14px 0 4px;
}
.summary-item {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
  color: #909399;
}
.summary-item b {
  font-size: 18px;
  color: #303133;
}
.ml6 {
  margin-left: 6px;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
.text-success {
  color: #67c23a;
}
.text-warning {
  color: #e6a23c;
}
.text-danger {
  color: #f56c6c;
}
</style>
