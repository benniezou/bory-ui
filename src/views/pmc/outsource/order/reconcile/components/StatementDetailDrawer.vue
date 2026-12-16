<script setup lang="ts" name="StatementDetailDrawer">
/**
 * 对账单详情抽屉
 *
 * - 只读展示对账单头与纳入费用的明细（费用与扣款在此可追溯）
 * - 费用类型/责任方/状态均走字典；金额右对齐两位小数
 */
import type { OsReconcileStatement, OsCostRecord } from '@/types/api/pmc/outsource/order/reconcile'
import { getStatement } from '@/api/pmc/outsource/order/reconcile'

const { erp_os_statement_status, erp_os_fee_type, erp_os_duty_party } = useDict(
  'erp_os_statement_status',
  'erp_os_fee_type',
  'erp_os_duty_party',
)

const visible = ref(false)
const loading = ref(false)
const statement = ref<OsReconcileStatement | null>(null)
const costs = ref<OsCostRecord[]>([])

function open(id?: string) {
  if (!id) return
  visible.value = true
  loading.value = true
  statement.value = null
  costs.value = []
  getStatement(id)
    .then((res) => {
      statement.value = res.data?.statement || null
      costs.value = res.data?.costs || []
    })
    .finally(() => {
      loading.value = false
    })
}

function fmtMoney(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '0.00'
  return Number(value).toFixed(2)
}

function fmtQty(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '-'
  return String(Number(Number(value).toFixed(6)))
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" title="对账单详情" size="820px" append-to-body destroy-on-close>
    <div v-loading="loading" class="detail-body">
      <el-descriptions :column="3" border size="small" class="mb12">
        <el-descriptions-item label="对账单号" :span="2">{{ statement?.statementNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <dict-tag :options="erp_os_statement_status" :value="statement?.statementStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="供应商" :span="2">{{ statement?.supplierName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="账期">{{ statement?.period || '-' }}</el-descriptions-item>
        <el-descriptions-item label="加工费">{{ fmtMoney(statement?.totalAmount) }}</el-descriptions-item>
        <el-descriptions-item label="工废扣款">{{ fmtMoney(statement?.deductAmount) }}</el-descriptions-item>
        <el-descriptions-item label="调账">{{ fmtMoney(statement?.adjustAmount) }}</el-descriptions-item>
        <el-descriptions-item label="应付金额">
          <strong>{{ fmtMoney(statement?.payableAmount) }}</strong>
        </el-descriptions-item>
        <el-descriptions-item label="已付金额">{{ fmtMoney(statement?.paidAmount) }}</el-descriptions-item>
        <el-descriptions-item label="未付余额">
          {{ fmtMoney(Math.max(0, Number(statement?.payableAmount || 0) - Number(statement?.paidAmount || 0))) }}
        </el-descriptions-item>
        <el-descriptions-item label="发票号">{{ statement?.invoiceNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="开票日期">{{ statement?.invoiceDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="确认人">{{ statement?.confirmedBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="确认时间" :span="3">{{ statement?.confirmedTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ statement?.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <div class="section-title">费用明细（{{ costs.length }} 笔）</div>
      <el-table :data="costs" size="small" border max-height="380">
        <el-table-column label="费用单号" prop="costNo" width="180" />
        <el-table-column label="费用类型" width="110" align="center">
          <template #default="scope">
            <dict-tag :options="erp_os_fee_type" :value="scope.row.feeType" />
          </template>
        </el-table-column>
        <el-table-column label="数量" width="90" align="right">
          <template #default="scope">{{ fmtQty(scope.row.qty) }}</template>
        </el-table-column>
        <el-table-column label="单价" width="100" align="right">
          <template #default="scope">{{ fmtMoney(scope.row.unitPrice) }}</template>
        </el-table-column>
        <el-table-column label="金额" width="110" align="right">
          <template #default="scope">
            <strong>{{ fmtMoney(scope.row.amount) }}</strong>
          </template>
        </el-table-column>
        <el-table-column label="责任方" width="100" align="center">
          <template #default="scope">
            <dict-tag v-if="scope.row.dutyParty" :options="erp_os_duty_party" :value="scope.row.dutyParty" />
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="业务日期" prop="bizDate" width="110" align="center" />
      </el-table>
      <div class="fee-tip">费用行在生成对账单时即置为已对账；确认时服务端会再次逐项比对金额。</div>
    </div>
  </el-drawer>
</template>

<style scoped>
.detail-body {
  padding: 0 4px 16px;
}
.mb12 {
  margin-bottom: 12px;
}
.section-title {
  margin: 4px 0 8px;
  font-weight: 600;
}
.fee-tip {
  margin-top: 8px;
  color: #909399;
  font-size: 12px;
}
</style>
