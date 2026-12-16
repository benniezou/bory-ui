<script setup lang="ts" name="SalesDeliveryDetailDrawer">
/**
 * 销售发货详情抽屉：主档、物流信息、出库回写与拣货明细
 */
import type { SalesDelivery } from '@/types/api/erp/sales/delivery'
import { getDelivery } from '@/api/erp/sales/delivery'

const { erp_delivery_status, erp_inv_stock_status } = useDict('erp_delivery_status', 'erp_inv_stock_status')

const visible = ref(false)
const loading = ref(false)
const detail = ref<SalesDelivery>({})

function open(id?: string) {
  if (!id) return
  visible.value = true
  loading.value = true
  detail.value = {}
  getDelivery(id)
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

function fmtQty(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

defineExpose({ open })
</script>

<template>
  <el-drawer title="销售发货详情" v-model="visible" size="76%" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border>
        <el-descriptions-item label="发货单号">{{ detail.deliveryNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="发货状态">
          <dict-tag :options="erp_delivery_status" :value="detail.deliveryStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="销售订单号">{{ detail.orderNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="客户">{{ detail.customerName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="客户编码">{{ detail.customerCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="发货仓库">{{ detail.warehouseName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="计划发货">{{ detail.plannedShipDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="实际出库">{{ detail.actualShipTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="出库单号">{{ detail.stockDocNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="收货人">{{ detail.receiverName || '-' }} {{ detail.receiverPhone || '' }}</el-descriptions-item>
        <el-descriptions-item label="承运商">{{ detail.carrierName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="运单号">{{ detail.trackingNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="收货地址" :span="2">{{ detail.shippingAddress || '-' }}</el-descriptions-item>
        <el-descriptions-item label="发货总数量">{{ fmtQty(detail.totalShipQty) }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-divider content-position="left">拣货明细（过账时按预占核销）</el-divider>

      <el-table :data="detail.lines || []" border size="small">
        <el-table-column label="行号" prop="lineNo" width="64" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="140" show-overflow-tooltip />
        <el-table-column label="物料名称" prop="materialName" min-width="150" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="110" show-overflow-tooltip />
        <el-table-column label="单位" prop="baseUom" width="70" align="center" />
        <el-table-column label="库区" prop="zoneName" width="110" show-overflow-tooltip />
        <el-table-column label="库位" width="130" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.locationCode }} {{ scope.row.locationName }}</template>
        </el-table-column>
        <el-table-column label="批次号" width="110" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.lotNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="库存状态" width="95" align="center">
          <template #default="scope">
            <dict-tag :options="erp_inv_stock_status" :value="scope.row.stockStatus" />
          </template>
        </el-table-column>
        <el-table-column label="发货数量" width="100" align="right">
          <template #default="scope">{{ fmtQty(scope.row.shipQty) }}</template>
        </el-table-column>
        <el-table-column label="预占ID" prop="reservationId" width="180" show-overflow-tooltip />
      </el-table>
    </div>
  </el-drawer>
</template>
