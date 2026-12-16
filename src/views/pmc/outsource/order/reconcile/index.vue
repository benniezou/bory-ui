<script setup lang="ts" name="OutsourceReconcile">
/**
 * 委外月度对账
 *
 * - 生成：供应商 + 账期（yyyy-MM），服务端汇总账单期内未对账费用；同供应商同账期唯一
 * - 状态机：DRAFT → CONFIRMED → INVOICED → PARTIAL_PAID/PAID，操作按钮按状态启用
 * - 付款默认填未付余额并做前端软校验，最终以服务端「累计不超应付」为准
 */
import type { OsReconcileStatement } from '@/types/api/pmc/outsource/order/reconcile'
import type { Supplier } from '@/types/api/erp/supplier/info'
import {
  confirmStatement,
  generateStatement,
  invoiceStatement,
  listStatement,
  payStatement,
} from '@/api/pmc/outsource/order/reconcile'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import { checkPermi } from '@/utils/permission'
import StatementDetailDrawer from './components/StatementDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_os_statement_status } = useDict('erp_os_statement_status')
/** 无详情权限时单号降级为纯文本，避免点开链接 403 */
const hasQueryPermi = checkPermi(['outsource:reconcile:query'])

const list = ref<OsReconcileStatement[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const supplierOptions = ref<Supplier[]>([])
const detailDrawerRef = ref()

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  supplierId: undefined as string | undefined,
  period: undefined as string | undefined,
  statementStatus: undefined as string | undefined,
})

function buildQuery(): Record<string, any> {
  return {
    pageNum: query.pageNum,
    pageSize: query.pageSize,
    supplierId: query.supplierId,
    period: query.period,
    statementStatus: query.statementStatus,
  }
}

function getList() {
  loading.value = true
  listStatement(buildQuery())
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function loadSuppliers() {
  if (supplierOptions.value.length) return
  listSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  handleQuery()
}

function handleDetail(row: OsReconcileStatement) {
  detailDrawerRef.value.open(row.id)
}

/** 生成对账单弹窗 */
const generateVisible = ref(false)
const generating = ref(false)
const generateForm = reactive({ supplierId: '' as string, period: '' as string, remark: undefined as string | undefined })

function handleGenerate() {
  generateForm.supplierId = ''
  generateForm.period = ''
  generateForm.remark = undefined
  generateVisible.value = true
}

function submitGenerate() {
  if (!generateForm.supplierId) {
    proxy.$modal.msgWarning('请选择供应商')
    return
  }
  if (!generateForm.period) {
    proxy.$modal.msgWarning('请选择账期')
    return
  }
  generating.value = true
  generateStatement({
    supplierId: generateForm.supplierId,
    period: generateForm.period,
    remark: generateForm.remark,
  })
    .then(() => {
      proxy.$modal.msgSuccess('对账单已生成')
      generateVisible.value = false
      getList()
    })
    .finally(() => {
      generating.value = false
    })
}

/** 确认 */
function handleConfirm(row: OsReconcileStatement) {
  proxy.$modal
    .confirm(`确认对账单「${row.statementNo}」？确认后金额锁定，仅可继续开票与付款。`)
    .then(() => confirmStatement(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('对账已确认')
      getList()
    })
    .catch(() => {})
}

/** 当前操作行（开票/付款共用） */
const current = ref<OsReconcileStatement | null>(null)

/** 开票弹窗 */
const invoiceVisible = ref(false)
const invoicing = ref(false)
const invoiceForm = reactive({ invoiceNo: '', invoiceDate: today() })

function today(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function handleInvoice(row: OsReconcileStatement) {
  current.value = row
  invoiceForm.invoiceNo = ''
  invoiceForm.invoiceDate = today()
  invoiceVisible.value = true
}

function submitInvoice() {
  if (!invoiceForm.invoiceNo?.trim()) {
    proxy.$modal.msgWarning('请填写发票号')
    return
  }
  invoicing.value = true
  invoiceStatement(current.value!.id!, { invoiceNo: invoiceForm.invoiceNo.trim(), invoiceDate: invoiceForm.invoiceDate })
    .then(() => {
      proxy.$modal.msgSuccess('发票已登记')
      invoiceVisible.value = false
      getList()
    })
    .finally(() => {
      invoicing.value = false
    })
}

/** 付款弹窗 */
const payVisible = ref(false)
const paying = ref(false)
const payForm = reactive({ amount: 0 })
const unpaid = computed(() =>
  current.value ? Math.max(0, num(current.value.payableAmount) - num(current.value.paidAmount)) : 0,
)

function handlePay(row: OsReconcileStatement) {
  current.value = row
  payForm.amount = Number(unpaid.value.toFixed(2))
  payVisible.value = true
}

function submitPay() {
  const amount = num(payForm.amount)
  if (amount <= 0) {
    proxy.$modal.msgWarning('付款金额必须大于 0')
    return
  }
  if (Number(amount.toFixed(2)) !== amount) {
    proxy.$modal.msgWarning('付款金额最多 2 位小数')
    return
  }
  if (amount - unpaid.value > 0.001) {
    proxy.$modal.msgWarning(`付款金额不得超过未付余额 ${fmtMoney(unpaid.value)}`)
    return
  }
  paying.value = true
  payStatement(current.value!.id!, { amount })
    .then(() => {
      proxy.$modal.msgSuccess('付款已登记')
      payVisible.value = false
      getList()
    })
    .finally(() => {
      paying.value = false
    })
}

function num(value?: number | string | null): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function fmtMoney(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '0.00'
  return Number(value).toFixed(2)
}

function canConfirm(row: OsReconcileStatement): boolean {
  return row.statementStatus === 'DRAFT'
}

function canInvoice(row: OsReconcileStatement): boolean {
  return row.statementStatus === 'CONFIRMED'
}

function canPay(row: OsReconcileStatement): boolean {
  return row.statementStatus === 'INVOICED' || row.statementStatus === 'PARTIAL_PAID'
}

loadSuppliers()
getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="70px">
      <el-form-item label="供应商" prop="supplierId">
        <el-select v-model="query.supplierId" placeholder="全部供应商" clearable filterable style="width: 200px">
          <el-option v-for="item in supplierOptions" :key="item.id" :label="item.supplierName || ''" :value="item.id!" />
        </el-select>
      </el-form-item>
      <el-form-item label="账期" prop="period">
        <el-date-picker
          v-model="query.period"
          type="month"
          value-format="YYYY-MM"
          placeholder="选择账期"
          clearable
          style="width: 150px"
        />
      </el-form-item>
      <el-form-item label="状态" prop="statementStatus">
        <el-select v-model="query.statementStatus" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_os_statement_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleGenerate" v-hasPermi="['outsource:reconcile:generate']">
          生成对账单
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list">
      <el-table-column label="对账单号" width="185" fixed="left">
        <template #default="scope">
          <el-link v-if="hasQueryPermi" type="primary" @click="handleDetail(scope.row)">{{ scope.row.statementNo }}</el-link>
          <span v-else>{{ scope.row.statementNo }}</span>
        </template>
      </el-table-column>
      <el-table-column label="供应商" min-width="160" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.supplierName || '-' }}</template>
      </el-table-column>
      <el-table-column label="账期" prop="period" width="90" align="center" />
      <el-table-column label="加工费" width="110" align="right">
        <template #default="scope">{{ fmtMoney(scope.row.totalAmount) }}</template>
      </el-table-column>
      <el-table-column label="工废扣款" width="110" align="right">
        <template #default="scope">{{ fmtMoney(scope.row.deductAmount) }}</template>
      </el-table-column>
      <el-table-column label="调账" width="100" align="right">
        <template #default="scope">{{ fmtMoney(scope.row.adjustAmount) }}</template>
      </el-table-column>
      <el-table-column label="应付" width="110" align="right">
        <template #default="scope">
          <strong>{{ fmtMoney(scope.row.payableAmount) }}</strong>
        </template>
      </el-table-column>
      <el-table-column label="已付" width="110" align="right">
        <template #default="scope">{{ fmtMoney(scope.row.paidAmount) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_os_statement_status" :value="scope.row.statementStatus" />
        </template>
      </el-table-column>
      <el-table-column label="确认人 / 时间" width="160" align="center">
        <template #default="scope">
          <div v-if="scope.row.confirmedBy">
            <div>{{ scope.row.confirmedBy }}</div>
            <small class="text-muted">{{ scope.row.confirmedTime || '-' }}</small>
          </div>
          <span v-else class="text-muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="230" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button v-if="canConfirm(scope.row)" link type="success" icon="Check" @click="handleConfirm(scope.row)" v-hasPermi="['outsource:reconcile:confirm']">
            确认
          </el-button>
          <el-button v-if="canInvoice(scope.row)" link type="primary" icon="Tickets" @click="handleInvoice(scope.row)" v-hasPermi="['outsource:reconcile:invoice']">
            开票
          </el-button>
          <el-button v-if="canPay(scope.row)" link type="warning" icon="Money" @click="handlePay(scope.row)" v-hasPermi="['outsource:reconcile:pay']">
            付款
          </el-button>
          <el-button link type="info" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['outsource:reconcile:query']">
            详情
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <StatementDetailDrawer ref="detailDrawerRef" />

    <el-dialog v-model="generateVisible" title="生成对账单" width="520px" append-to-body destroy-on-close>
      <el-form :model="generateForm" label-width="80px">
        <el-form-item label="供应商" required>
          <el-select v-model="generateForm.supplierId" placeholder="选择供应商" filterable style="width: 100%">
            <el-option v-for="item in supplierOptions" :key="item.id" :label="item.supplierName || ''" :value="item.id!" />
          </el-select>
        </el-form-item>
        <el-form-item label="账期" required>
          <el-date-picker v-model="generateForm.period" type="month" value-format="YYYY-MM" placeholder="选择账期" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="generateForm.remark" type="textarea" :rows="2" maxlength="500" placeholder="选填" />
        </el-form-item>
      </el-form>
      <div class="dialog-tip">账单期内的加工费 − 工废扣款 + 调账将汇总为应付金额；同供应商同账期仅允许一张对账单。</div>
      <template #footer>
        <el-button @click="generateVisible = false">取 消</el-button>
        <el-button type="primary" :loading="generating" @click="submitGenerate">生 成</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="invoiceVisible" title="登记发票" width="480px" append-to-body destroy-on-close>
      <el-form :model="invoiceForm" label-width="80px">
        <el-form-item label="对账单">
          <span>{{ current?.statementNo }}（应付 {{ fmtMoney(current?.payableAmount) }}）</span>
        </el-form-item>
        <el-form-item label="发票号" required>
          <el-input v-model="invoiceForm.invoiceNo" maxlength="64" placeholder="请输入发票号" />
        </el-form-item>
        <el-form-item label="开票日期">
          <el-date-picker v-model="invoiceForm.invoiceDate" type="date" value-format="YYYY-MM-DD" placeholder="默认今天" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="invoiceVisible = false">取 消</el-button>
        <el-button type="primary" :loading="invoicing" @click="submitInvoice">确 定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="payVisible" title="付款核销" width="480px" append-to-body destroy-on-close>
      <el-form :model="payForm" label-width="90px">
        <el-form-item label="对账单">
          <span>{{ current?.statementNo }}</span>
        </el-form-item>
        <el-form-item label="应付 / 已付">
          <span>{{ fmtMoney(current?.payableAmount) }} / {{ fmtMoney(current?.paidAmount) }}</span>
        </el-form-item>
        <el-form-item label="未付余额">
          <strong>{{ fmtMoney(unpaid) }}</strong>
        </el-form-item>
        <el-form-item label="本次付款" required>
          <el-input-number v-model="payForm.amount" :min="0" :precision="2" :controls="false" style="width: 100%" />
        </el-form-item>
      </el-form>
      <div class="dialog-tip">付款金额须大于 0 且不超过未付余额；累计付清后单据状态自动变为“已付清”。</div>
      <template #footer>
        <el-button @click="payVisible = false">取 消</el-button>
        <el-button type="primary" :loading="paying" @click="submitPay">确 定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
.dialog-tip {
  margin: 0 0 4px 80px;
  color: #909399;
  font-size: 12px;
  line-height: 1.6;
}
</style>
