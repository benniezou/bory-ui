<script setup lang="ts" name="OrderDetailDrawer">
/**
 * 采购订单详情抽屉：主档、金额汇总、明细执行进度
 */
import type { PurchaseOrder } from '@/types/api/erp/purchase/order/order'
import { getOrder } from '@/api/erp/purchase/order/order'

const { erp_doc_audit_status, erp_po_status } = useDict('erp_doc_audit_status', 'erp_po_status')

const visible = ref(false)
const loading = ref(false)
const detail = ref<PurchaseOrder>({})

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

defineExpose({ open })
</script>

<template>
  <el-drawer title="采购订单详情" v-model="visible" size="70%" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border>
        <el-descriptions-item label="订单号">{{ detail.poNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="供应商">{{ detail.supplierName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="供应商编码">{{ detail.supplierCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="下单日期">{{ detail.orderDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="约定交货">{{ detail.deliveryDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="结算币种">{{ detail.currency || '-' }}</el-descriptions-item>
        <el-descriptions-item label="审批状态">
          <dict-tag :options="erp_doc_audit_status" :value="detail.auditStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="执行状态">
          <dict-tag :options="erp_po_status" :value="detail.poStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="账期(天)">{{ detail.paymentDays ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="不含税金额">{{ detail.untaxedAmount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="税额">{{ detail.taxAmount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="含税金额">{{ detail.totalAmount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-divider content-position="left">订单明细</el-divider>

      <el-table :data="detail.items || []" border size="small">
        <el-table-column label="行号" prop="lineNo" width="70" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="150" />
        <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="130" show-overflow-tooltip />
        <el-table-column label="单位" prop="unitName" width="80" align="center" />
        <el-table-column label="订购数量" prop="orderQty" width="100" align="right" />
        <el-table-column label="含税单价" prop="unitPrice" width="100" align="right" />
        <el-table-column label="税率%" prop="taxRate" width="80" align="right" />
        <el-table-column label="含税金额" prop="totalAmount" width="110" align="right" />
        <el-table-column label="已收货" prop="receivedQty" width="90" align="right" />
        <el-table-column label="合格入库" prop="qualifiedQty" width="100" align="right" />
        <el-table-column label="剩余可收" prop="remainQty" width="100" align="right" />
        <el-table-column label="行状态" width="100" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.lineStatus === '0'" type="info" effect="plain">待到货</el-tag>
            <el-tag v-else-if="scope.row.lineStatus === '1'" type="warning" effect="plain">部分到货</el-tag>
            <el-tag v-else-if="scope.row.lineStatus === '2'" type="success" effect="plain">已完成</el-tag>
            <el-tag v-else type="danger" effect="plain">已关闭</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="行交货日期" prop="deliveryDate" width="120" align="center" />
      </el-table>
    </div>
  </el-drawer>
</template>
