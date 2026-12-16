<script setup lang="ts" name="StockDetailDrawer">
/**
 * 库存明细抽屉
 *
 * - 余额字段全部取自 inv_balance（名称/编码为过账时快照，不 join 主档）
 * - 批次档案仅在启用批次管理的物料上有值
 * - 流水按过账时间倒序，后端限最近 200 条，前端不再分页
 */
import type { StockDetail } from '@/types/api/erp/inv/stock/stock'
import { getStockDetail } from '@/api/erp/inv/stock/stock'

const { erp_inv_stock_status, erp_inv_tx_type, erp_inv_lot_status } = useDict(
  'erp_inv_stock_status',
  'erp_inv_tx_type',
  'erp_inv_lot_status'
)

const visible = ref(false)
const loading = ref(false)
const detail = ref<StockDetail>({ stock: {}, transactions: [] })

/** 数量统一保留三位小数展示 */
function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

function open(id?: string) {
  if (!id) return
  visible.value = true
  loading.value = true
  detail.value = { stock: {}, transactions: [] }
  getStockDetail(id)
    .then((res) => {
      detail.value = res.data || { stock: {}, transactions: [] }
    })
    .finally(() => {
      loading.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer title="库存明细" v-model="visible" size="900px" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions title="库存余额" :column="3" border size="small">
        <el-descriptions-item label="物料编码">{{ detail.stock.materialCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="物料名称">{{ detail.stock.materialName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="规格型号">{{ detail.stock.specModel || '-' }}</el-descriptions-item>
        <el-descriptions-item label="仓库">{{ detail.stock.warehouseName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="库区">{{ detail.stock.zoneName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="库位">{{ detail.stock.locationCode || detail.stock.locationName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="批次号">{{ detail.stock.lotNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="库存状态">
          <dict-tag :options="erp_inv_stock_status" :value="detail.stock.stockStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="基本单位">{{ detail.stock.baseUom || '-' }}</el-descriptions-item>
        <el-descriptions-item label="在库数量">{{ fmt(detail.stock.onHandQty) }}</el-descriptions-item>
        <el-descriptions-item label="可用数量">{{ fmt(detail.stock.availableQty) }}</el-descriptions-item>
        <el-descriptions-item label="预留 / 冻结">
          {{ fmt(detail.stock.reservedQty) }} / {{ fmt(detail.stock.frozenQty) }}
        </el-descriptions-item>
        <el-descriptions-item label="单位成本">{{ fmt(detail.stock.unitCost) }}</el-descriptions-item>
        <el-descriptions-item label="最近来源单号">{{ detail.stock.lastSourceNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="数据版本">{{ detail.stock.version ?? '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-descriptions v-if="detail.lot?.id" title="批次档案" :column="3" border size="small" class="section">
        <el-descriptions-item label="批次号">{{ detail.lot.lotNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="供应商批号">{{ detail.lot.supplierLotNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="批次状态">
          <dict-tag :options="erp_inv_lot_status" :value="detail.lot.status" />
        </el-descriptions-item>
        <el-descriptions-item label="生产日期">{{ detail.lot.productionDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="有效期至">{{ detail.lot.expiryDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="首次来源">{{ detail.lot.sourceDocNo || '-' }}</el-descriptions-item>
      </el-descriptions>

      <div class="section-title">库存流水（最近 200 条）</div>
      <el-table :data="detail.transactions" size="small" max-height="380">
        <el-table-column label="流水号" prop="txNo" width="170" show-overflow-tooltip />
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
        <el-table-column label="单据号" prop="docNo" width="160" show-overflow-tooltip />
        <el-table-column label="操作人" prop="operator" width="100" show-overflow-tooltip />
        <el-table-column label="过账时间" prop="txTime" width="170" align="center" />
        <template #empty>暂无流水</template>
      </el-table>
    </div>
  </el-drawer>
</template>

<style scoped>
.section {
  margin-top: 16px;
}

.section-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
</style>
