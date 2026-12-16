<script setup lang="ts" name="ReceiptDetailDrawer">
/**
 * 采购收货单详情抽屉：主档 + 到货/质检数量明细
 */
import type { PurchaseReceipt } from '@/types/api/erp/purchase/order/receipt'
import { getReceipt } from '@/api/erp/purchase/order/receipt'

const { erp_receipt_status, erp_asset_category } = useDict('erp_receipt_status', 'erp_asset_category')

const visible = ref(false)
const loading = ref(false)
const detail = ref<PurchaseReceipt>({})

function open(id?: string) {
  if (!id) return
  visible.value = true
  loading.value = true
  detail.value = {}
  getReceipt(id)
    .then((res) => {
      detail.value = res.data || {}
    })
    .catch(() => {
      visible.value = false
    })
    .finally(() => {
      loading.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer title="采购收货单详情" v-model="visible" size="65%" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border>
        <el-descriptions-item label="收货单号">{{ detail.receiptNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="采购订单号">{{ detail.poNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="供应商">{{ detail.supplierName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="收货日期">{{ detail.receiptDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="送货单号">{{ detail.deliveryNoteNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="单据状态">
          <dict-tag :options="erp_receipt_status" :value="detail.receiptStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-divider content-position="left">收货明细</el-divider>

      <el-table :data="detail.items || []" border size="small">
        <el-table-column label="行号" prop="lineNo" width="70" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="150" />
        <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="130" show-overflow-tooltip />
        <el-table-column label="资产类" width="80" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.assetFlag === '1'" type="success" size="small">资产</el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="资产大类" width="110" align="center">
          <template #default="scope">
            <dict-tag v-if="scope.row.assetFlag === '1'" :options="erp_asset_category" :value="scope.row.assetCategory" />
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="单位" prop="unitName" width="80" align="center" />
        <el-table-column label="本次到货" prop="arrivalQty" width="100" align="right" />
        <el-table-column label="合格" prop="qualifiedQty" width="90" align="right" />
        <el-table-column label="不合格" prop="unqualifiedQty" width="90" align="right" />
        <el-table-column label="拒收" prop="rejectedQty" width="90" align="right" />
        <el-table-column label="批次号" prop="batchNo" width="130" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.batchNo || '-' }}</template>
        </el-table-column>
      </el-table>
    </div>
  </el-drawer>
</template>
