<script setup lang="ts" name="InvDashboard">
/**
 * 库存工作台
 *
 * - KPI 口径全部来自 inv_balance 即时余额，不做汇总表
 * - 待办为未过账入库单（草稿/待审/已审），点击跳转入库操作
 * - 最近流水只取最近 10 条，字段由后端裁剪
 */
import type { DashboardSummary, DashboardTodo, RecentTransaction } from '@/types/api/erp/inv/stock/dashboard'
import { getDashboardSummary, getDashboardTodo } from '@/api/erp/inv/stock/dashboard'

const router = useRouter()
const { erp_inv_doc_status, erp_inv_tx_type } = useDict('erp_inv_doc_status', 'erp_inv_tx_type')

const loading = ref(false)
const summary = ref<DashboardSummary>({})
const todos = ref<DashboardTodo[]>([])

/** 数量统一保留三位小数展示 */
function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

/** KPI 卡片：口径与后端 DashboardSummaryVO 一一对应 */
const kpiCards = computed(() => [
  { label: '物料 SKU', value: summary.value.materialSkuCount ?? 0, hint: '有库存的物料数' },
  { label: '在库总量', value: fmt(summary.value.totalOnHandQty), hint: '全部品质状态合计' },
  { label: '可用总量', value: fmt(summary.value.availableQty), hint: '在库 - 预留 - 冻结' },
  { label: '待检数量', value: fmt(summary.value.iqcPendingQty), hint: 'IQC_PENDING' },
  { label: '冻结数量', value: fmt(summary.value.holdQty), hint: '隔离/待报废' },
  { label: '临期预警', value: summary.value.warningCount ?? 0, hint: '15 天内到期批次' }
])

function getSummary() {
  loading.value = true
  getDashboardSummary()
    .then((res) => {
      summary.value = res.data || {}
    })
    .finally(() => {
      loading.value = false
    })
}

function getTodos() {
  getDashboardTodo().then((res) => {
    todos.value = res.data || []
  })
}

/** 待办跳转入库操作页，由用户继续提交/审核/过账 */
function handleTodo() {
  router.push('/inv/receipt')
}

getSummary()
getTodos()
</script>

<template>
  <div class="app-container">
    <div class="kpi-grid mb8" v-loading="loading">
      <div class="kpi-card" v-for="card in kpiCards" :key="card.label">
        <div class="kpi-label">{{ card.label }}</div>
        <div class="kpi-value">{{ card.value }}</div>
        <div class="kpi-hint">{{ card.hint }}</div>
      </div>
    </div>

    <el-row :gutter="12">
      <el-col :span="12">
        <el-card shadow="never">
          <template #header>
            <div class="card-header">
              <span>待办事项（未过账入库单）</span>
              <el-tag type="warning" size="small">共 {{ summary.pendingReceiptCount ?? 0 }} 张</el-tag>
            </div>
          </template>
          <el-table :data="todos" size="small">
            <el-table-column label="待办内容" prop="title" min-width="220" show-overflow-tooltip />
            <el-table-column label="单据状态" width="110" align="center">
              <template #default="scope">
                <dict-tag :options="erp_inv_doc_status" :value="scope.row.status" />
              </template>
            </el-table-column>
            <el-table-column label="业务日期" prop="bizDate" width="110" align="center" />
            <el-table-column label="操作" width="90" align="center">
              <template #default>
                <el-button link type="primary" @click="handleTodo">去处理</el-button>
              </template>
            </el-table-column>
            <template #empty>暂无待办</template>
          </el-table>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card shadow="never">
          <template #header>
            <div class="card-header">
              <span>最近过账流水</span>
              <el-tag type="info" size="small">仅显示最近 10 条</el-tag>
            </div>
          </template>
          <el-table :data="summary.recentTransactions || []" size="small">
            <el-table-column label="流水号" prop="txNo" width="180" show-overflow-tooltip />
            <el-table-column label="单据号" prop="docNo" width="160" show-overflow-tooltip />
            <el-table-column label="物料编码" prop="materialCode" width="120" />
            <el-table-column label="业务类型" width="100" align="center">
              <template #default="scope">
                <dict-tag :options="erp_inv_tx_type" :value="scope.row.bizType" />
              </template>
            </el-table-column>
            <el-table-column label="方向" width="70" align="center">
              <template #default="scope">
                <el-tag :type="scope.row.direction === 'IN' ? 'success' : 'danger'" size="small">
                  {{ scope.row.direction === 'IN' ? '入库' : '出库' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="变动" width="100" align="right">
              <template #default="scope">{{ fmt(scope.row.changeQty) }}</template>
            </el-table-column>
            <el-table-column label="结存" width="100" align="right">
              <template #default="scope">{{ fmt(scope.row.afterQty) }}</template>
            </el-table-column>
            <el-table-column label="过账时间" prop="txTime" width="170" align="center" />
            <template #empty>暂无流水</template>
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

// KPI 卡片等分：不依赖 24 栅格，避免被工具条外壳样式影响后列宽退化为内容宽度
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 1440px) {
  .kpi-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 960px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.kpi-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 96px;
  padding: 14px 12px;
  background: t.$surface;
  border: 1px solid t.$border;
  border-radius: t.$radius-card;
  text-align: center;
  transition: border-color 0.2s;
}

.kpi-card:hover {
  border-color: t.$border-strong;
}

.kpi-label {
  color: t.$text-2;
  font-size: t.$font-sm;
}

.kpi-value {
  color: t.$heading;
  font-size: calc(var(--erp-font-base, 13px) + 11px);
  font-weight: 600;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.kpi-hint {
  color: t.$text-3;
  font-size: t.$font-xs;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
