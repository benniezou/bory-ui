<script setup lang="ts" name="SalesOrderDetailDrawer">
/**
 * 销售订单详情抽屉：主档、履约信息、明细锁库/发货进度
 */
import type { SalesOrder } from '@/types/api/erp/sales/order'
import { getOrder } from '@/api/erp/sales/order'

const { erp_so_status, erp_so_reserve_status, erp_so_line_status } = useDict(
  'erp_so_status',
  'erp_so_reserve_status',
  'erp_so_line_status',
)

const visible = ref(false)
const loading = ref(false)
const detail = ref<SalesOrder>({})

function open(id?: string) {
  if (!id) return
  visible.value = true
  loading.value = true
  detail.value = {}
  getOrder(id)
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

function fmtAmount(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.00'
  return Number(value).toFixed(2)
}

defineExpose({ open })
</script>

<template>
  <el-drawer title="销售订单详情" v-model="visible" size="76%" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border>
        <el-descriptions-item label="订单号">{{ detail.orderNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="订单状态">
          <dict-tag :options="erp_so_status" :value="detail.orderStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="锁库状态">
          <dict-tag :options="erp_so_reserve_status" :value="detail.reserveStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="客户">{{ detail.customerName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="客户编码">{{ detail.customerCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="合约编号">{{ detail.contractNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="发货仓库">{{ detail.warehouseName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="订单日期">{{ detail.orderDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="交货日期">{{ detail.deliveryDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="销售员">{{ detail.salesperson || '-' }}</el-descriptions-item>
        <el-descriptions-item label="币种/税率">{{ detail.currency || '-' }} / {{ detail.taxRate ?? '-' }}%</el-descriptions-item>
        <el-descriptions-item label="付款条件">{{ detail.paymentTerm || '-' }}</el-descriptions-item>
        <el-descriptions-item label="审核信息">
          {{ detail.approvedBy || '-' }} {{ detail.approvedTime || '' }}
        </el-descriptions-item>
        <el-descriptions-item label="联系人">{{ detail.contactName || '-' }} {{ detail.contactPhone || '' }}</el-descriptions-item>
        <el-descriptions-item label="收货人">{{ detail.receiverName || '-' }} {{ detail.receiverPhone || '' }}</el-descriptions-item>
        <el-descriptions-item label="收货地址">{{ detail.shippingAddress || '-' }}</el-descriptions-item>
        <el-descriptions-item label="未税总额">{{ fmtAmount(detail.totalAmountExclTax) }}</el-descriptions-item>
        <el-descriptions-item label="税额合计">{{ fmtAmount(detail.totalTaxAmount) }}</el-descriptions-item>
        <el-descriptions-item label="价税合计">{{ fmtAmount(detail.totalAmountInclTax) }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-divider content-position="left">订单明细（锁库 / 发货进度）</el-divider>

      <el-table :data="detail.lines || []" border size="small">
        <el-table-column label="行号" prop="lineNo" width="64" align="center" />
        <el-table-column label="合约" width="64" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.contractLineId" type="success" effect="plain" size="small">合约</el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="物料编码" prop="materialCode" width="140" show-overflow-tooltip />
        <el-table-column label="物料名称" prop="materialName" min-width="150" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="110" show-overflow-tooltip />
        <el-table-column label="单位" prop="baseUom" width="70" align="center" />
        <el-table-column label="订购数量" width="95" align="right">
          <template #default="scope">{{ fmtQty(scope.row.orderQty) }}</template>
        </el-table-column>
        <el-table-column label="已预占" width="95" align="right">
          <template #default="scope">{{ fmtQty(scope.row.reservedQty) }}</template>
        </el-table-column>
        <el-table-column label="已发货" width="95" align="right">
          <template #default="scope">{{ fmtQty(scope.row.deliveredQty) }}</template>
        </el-table-column>
        <el-table-column label="未发数量" width="95" align="right">
          <template #default="scope">{{ fmtQty(scope.row.unshippedQty) }}</template>
        </el-table-column>
        <el-table-column label="未税单价" width="105" align="right">
          <template #default="scope">{{ Number(scope.row.unitPriceExclTax || 0).toFixed(6) }}</template>
        </el-table-column>
        <el-table-column label="税率%" width="76" align="right">
          <template #default="scope">{{ scope.row.taxRate ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="价税合计" width="105" align="right">
          <template #default="scope">{{ fmtAmount(scope.row.amountInclTax) }}</template>
        </el-table-column>
        <el-table-column label="行交货" prop="lineDeliveryDate" width="105" align="center" />
        <el-table-column label="行状态" width="95" align="center">
          <template #default="scope">
            <dict-tag :options="erp_so_line_status" :value="scope.row.lineStatus" />
          </template>
        </el-table-column>
      </el-table>
    </div>
  </el-drawer>
</template>
