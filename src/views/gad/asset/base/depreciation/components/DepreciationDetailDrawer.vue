<script setup lang="ts" name="AssetDepreciationDetailDrawer">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
/**
 * 折旧批次明细抽屉
 *
 * - 展示批次汇总与逐资产计提明细（原值/本期折旧/计提后累计与净值）
 * - 金额统一两位小数，底部合计与批次总额口径一致
 */
import type { AssetDepreciation, AssetDepreciationDetailResult } from '@/types/api/gad/asset/base/depreciation'
import { getDepreciation } from '@/api/gad/asset/base/depreciation'

const { erp_asset_depreciation_status } = useDict('erp_asset_depreciation_status')

const visible = ref(false)
const loading = ref(false)
const current = ref<AssetDepreciation>({})
const detail = ref<AssetDepreciationDetailResult>({ details: [] })

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
}

function open(row: AssetDepreciation) {
  visible.value = true
  current.value = row
  detail.value = { batch: row, details: [] }
  loading.value = true
  getDepreciation(row.id!)
    .then((res) => {
      detail.value = res.data || { batch: row, details: [] }
    })
    .finally(() => {
      loading.value = false
    })
}

function summaryMethod({ columns, data }: { columns: any[]; data: AssetDepreciationDetailResult['details'] }) {
  const sums: string[] = []
  columns.forEach((column: any, index: number) => {
    if (index === 0) {
      sums[index] = '合计'
      return
    }
    if (column.property === 'monthDepreciationAmount') {
      sums[index] = money((data || []).reduce((total, row) => total + Number(row.monthDepreciationAmount ?? 0), 0))
      return
    }
    sums[index] = ''
  })
  return sums
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" :title="`折旧明细 - ${current.batchNo || current.periodMonth || ''}`" size="900px" destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="计提期间">{{ (detail.batch || current).periodMonth || '-' }}</el-descriptions-item>
        <el-descriptions-item label="批次号">{{ (detail.batch || current).batchNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="批次状态">
          <dict-tag :options="erp_asset_depreciation_status" :value="(detail.batch || current).batchStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="计提资产数">{{ (detail.batch || current).assetCount ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="计提总额">{{ money((detail.batch || current).totalDepreciationAmount) }}</el-descriptions-item>
        <el-descriptions-item label="操作人"><GadRefLabel kind="person" :value="(detail.batch || current).createBy" /></el-descriptions-item>
      </el-descriptions>

      <div class="section-title">计提明细</div>
      <el-table :data="detail.details || []" border size="small" show-summary :summary-method="summaryMethod">
        <el-table-column label="资产编号" prop="assetCode" width="150" />
        <el-table-column label="资产名称" prop="assetName" min-width="170" show-overflow-tooltip />
        <el-table-column label="原值" width="120" align="right">
          <template #default="scope">{{ money(scope.row.originalValue) }}</template>
        </el-table-column>
        <el-table-column label="本期折旧" width="120" align="right">
          <template #default="scope">{{ money(scope.row.monthDepreciationAmount) }}</template>
        </el-table-column>
        <el-table-column label="计提后累计折旧" width="140" align="right">
          <template #default="scope">{{ money(scope.row.accumulatedAfter) }}</template>
        </el-table-column>
        <el-table-column label="计提后净值" width="130" align="right">
          <template #default="scope">{{ money(scope.row.netValueAfter) }}</template>
        </el-table-column>
      </el-table>
    </div>
  </el-drawer>
</template>

<style scoped>
.section-title {
  margin: 18px 0 8px;
  font-weight: 600;
  font-size: 14px;
  padding-left: 8px;
  border-left: 3px solid #409eff;
}
</style>
