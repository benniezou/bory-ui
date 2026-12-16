<script setup lang="ts" name="RequisitionDetailDrawer">
/**
 * 采购申请详情抽屉：主档 + 明细（含已转数量与剩余可转量）
 */
import type { PurchaseRequisition } from '@/types/api/erp/purchase/order/requisition'
import { getRequisition } from '@/api/erp/purchase/order/requisition'

const { proxy } = getCurrentInstance()
const { erp_pr_source_type, erp_doc_audit_status, erp_pr_status } = useDict(
  'erp_pr_source_type',
  'erp_doc_audit_status',
  'erp_pr_status',
)

const visible = ref(false)
const loading = ref(false)
const detail = ref<PurchaseRequisition>({})

function open(id?: string) {
  if (!id) return
  visible.value = true
  loading.value = true
  detail.value = {}
  getRequisition(id)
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
  <el-drawer title="采购申请详情" v-model="visible" size="60%" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border>
        <el-descriptions-item label="申请单号">{{ detail.prNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="申请日期">{{ detail.applyDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="期望到货">{{ detail.requiredDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="来源类型">
          <dict-tag :options="erp_pr_source_type" :value="detail.sourceType" />
        </el-descriptions-item>
        <el-descriptions-item label="来源单据号">{{ detail.sourceRefNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="单据状态">
          <dict-tag :options="erp_pr_status" :value="detail.prStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="审批状态">
          <dict-tag :options="erp_doc_audit_status" :value="detail.auditStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="申请人ID">{{ detail.applicantUserId || '-' }}</el-descriptions-item>
        <el-descriptions-item label="申请部门ID">{{ detail.reqDeptId || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-divider content-position="left">申请明细</el-divider>

      <el-table :data="detail.items || []" border size="small">
        <el-table-column label="行号" prop="lineNo" width="70" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="150" />
        <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="130" show-overflow-tooltip />
        <el-table-column label="单位" prop="unitName" width="80" align="center" />
        <el-table-column label="申请数量" prop="applyQty" width="100" align="right" />
        <el-table-column label="已转数量" prop="orderedQty" width="100" align="right" />
        <el-table-column label="剩余可转" prop="remainQty" width="100" align="right" />
        <el-table-column label="预计单价" prop="estimatedPrice" width="110" align="right" />
        <el-table-column label="行状态" width="100" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.lineStatus === '0'" type="info" effect="plain">待转单</el-tag>
            <el-tag v-else-if="scope.row.lineStatus === '1'" type="warning" effect="plain">部分转单</el-tag>
            <el-tag v-else-if="scope.row.lineStatus === '2'" type="success" effect="plain">已完成</el-tag>
            <el-tag v-else type="danger" effect="plain">已关闭</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="行到货日期" prop="requiredDate" width="120" align="center" />
      </el-table>
    </div>
  </el-drawer>
</template>
