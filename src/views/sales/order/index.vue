<script setup lang="ts" name="SalesOrder">
/**
 * 销售订单列表页（工业紧凑风）
 *
 * - 建单只落价税与快照；审核时才按库存余额 FIFO 锁库预占
 * - 审核后进入可发货池，发货进度只由发货单过账回写（页面无改状态入口）
 * - 作废仅限草稿/已审核且未发生发货，服务端复核并释放全部有效预占
 * - 导入：一份 Excel 一张订单，按客户 + 物料料号匹配有效合约行，无合约策略由参数控制
 */
import type { SalesOrder, SalesOrderQueryParams } from '@/types/api/sales/order'
import { approveOrder, cancelOrder, listOrder } from '@/api/sales/order'
import OrderFormDialog from './OrderFormDialog.vue'
import OrderDetailDrawer from './OrderDetailDrawer.vue'
import ResultImportDialog from '@/components/ExcelImportDialog/ResultImportDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_so_status, erp_so_reserve_status } = useDict('erp_so_status', 'erp_so_reserve_status')

const list = ref<SalesOrder[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 20,
  orderNo: undefined,
  customerName: undefined,
  orderStatus: undefined,
  reserveStatus: undefined,
} as SalesOrderQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()
const importDialogRef = ref()

/** 导入成功摘要字段 */
const importSummaryFields = [
  { label: '销售订单号', key: 'orderNo' },
  { label: '明细行数', key: 'lineCount' },
]

/** 仅草稿可审核 */
function canApprove(row: SalesOrder): boolean {
  return row.orderStatus === 'DRAFT'
}

/** 草稿与已审核可作废（已发货由服务端拒绝） */
function canCancel(row: SalesOrder): boolean {
  return row.orderStatus === 'DRAFT' || row.orderStatus === 'APPROVED'
}

function fmtAmount(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.00'
  return Number(value).toFixed(2)
}

function getList() {
  loading.value = true
  listOrder(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  handleQuery()
}

function handleAdd() {
  formDialogRef.value.open()
}

function handleDetail(row: SalesOrder) {
  detailDrawerRef.value.open(row.id)
}

function handleApprove(row: SalesOrder) {
  proxy.$modal
    .confirm(`是否审核销售订单「${row.orderNo}」？审核后按库存余额先进先出自动锁库预占，预占不足部分仍可后续补货发货。`)
    .then(() => approveOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('审核完成，已按库存先进先出锁库')
      getList()
    })
    .catch(() => {})
}

function handleCancel(row: SalesOrder) {
  proxy.$modal
    .confirm(`是否作废销售订单「${row.orderNo}」？作废将释放该订单全部有效预占，且不可恢复。`)
    .then(() => cancelOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已作废并释放预占')
      getList()
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="erp-page">
    <!-- ==================== 页面标题条 ==================== -->
    <div class="erp-page-header">
      <div>
        <strong class="erp-page-title">销售订单</strong>
        <span class="erp-page-sub">{{ total }} 条订单 · 审核时按库存余额先进先出自动锁库，发货进度由发货单过账回写</span>
      </div>
      <div class="erp-page-actions">
        <el-button type="primary" size="small" icon="Plus" @click="handleAdd" v-hasPermi="['sales:order:add']">新建订单</el-button>
        <el-button size="small" icon="Upload" @click="importDialogRef.open()" v-hasPermi="['sales:order:import']">导入订单</el-button>
        <el-button size="small" icon="Refresh" @click="getList">刷新</el-button>
      </div>
    </div>

    <!-- ==================== 查询条件 ==================== -->
    <el-card shadow="never" class="erp-card">
      <div class="filter-head">
        <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="76px" size="small" class="filter-form">
          <el-form-item label="订单号" prop="orderNo">
            <el-input v-model="query.orderNo" placeholder="请输入订单号" clearable style="width: 170px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="客户名称" prop="customerName">
            <el-input v-model="query.customerName" placeholder="客户名称" clearable style="width: 170px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="订单状态" prop="orderStatus">
            <el-select v-model="query.orderStatus" placeholder="全部状态" clearable style="width: 130px">
              <el-option v-for="item in erp_so_status" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="锁库状态" prop="reserveStatus">
            <el-select v-model="query.reserveStatus" placeholder="全部" clearable style="width: 130px">
              <el-option v-for="item in erp_so_reserve_status" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
        <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
      </div>
    </el-card>

    <!-- ==================== 列表 ==================== -->
    <el-card shadow="never" class="erp-card">
      <el-table v-loading="loading" :data="list" border size="small" @row-dblclick="handleDetail">
        <el-table-column label="订单号" prop="orderNo" width="170" :show-overflow-tooltip="true">
          <template #default="scope">
            <span class="erp-code">{{ scope.row.orderNo }}</span>
          </template>
        </el-table-column>
        <el-table-column label="客户" prop="customerName" min-width="180" :show-overflow-tooltip="true" />
        <el-table-column label="发货仓库" prop="warehouseName" min-width="130" :show-overflow-tooltip="true" />
        <el-table-column label="订单日期" prop="orderDate" width="105" align="center">
          <template #default="scope">
            <span class="erp-date">{{ scope.row.orderDate || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="交货日期" prop="deliveryDate" width="105" align="center">
          <template #default="scope">
            <span class="erp-date">{{ scope.row.deliveryDate || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="价税合计" width="120" align="right">
          <template #default="scope">
            <span class="erp-amount">{{ fmtAmount(scope.row.totalAmountInclTax) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="订单状态" width="110" align="center">
          <template #default="scope">
            <dict-tag :options="erp_so_status" :value="scope.row.orderStatus" />
          </template>
        </el-table-column>
        <el-table-column label="锁库状态" width="100" align="center">
          <template #default="scope">
            <dict-tag :options="erp_so_reserve_status" :value="scope.row.reserveStatus" />
          </template>
        </el-table-column>
        <el-table-column label="审核时间" width="160" align="center">
          <template #default="scope">
            <span class="erp-date">{{ scope.row.approvedTime || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" align="center" width="240" fixed="right" class-name="small-padding fixed-width">
          <template #default="scope">
            <el-button link type="primary" size="small" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['sales:order:query']">详情</el-button>
            <el-button
              v-if="canApprove(scope.row)"
              link
              type="success"
              size="small"
              icon="Select"
              @click="handleApprove(scope.row)"
              v-hasPermi="['sales:order:approve']"
            >
              审核锁库
            </el-button>
            <el-button
              v-if="canCancel(scope.row)"
              link
              type="danger"
              size="small"
              icon="CircleClose"
              @click="handleCancel(scope.row)"
              v-hasPermi="['sales:order:cancel']"
            >
              作废
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrap">
        <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />
      </div>
    </el-card>

    <OrderFormDialog ref="formDialogRef" @success="getList" />
    <OrderDetailDrawer ref="detailDrawerRef" />
    <!-- 导入：一份 Excel 一张订单，整单原子；无有效合约明细时按参数 STRICT/WARN 处理 -->
    <ResultImportDialog
      ref="importDialogRef"
      title="销售订单导入"
      action="/sales/order/importData"
      template-action="/sales/order/importTemplate"
      template-file-name="sales_order_import"
      hint="一份 Excel 只导入一张订单：订单头在首行填写，后续行仅填明细并继承；按「客户编码 + 物料料号」匹配有效合约明细，命中则单价默认取合约价，未命中策略由系统参数 sales.import.contract.mode 控制（默认 STRICT 拦截）。"
      :summary-fields="importSummaryFields"
      @success="getList"
    />
  </div>
</template>

<style scoped>
.erp-page {
  padding: 12px;
  min-height: calc(100vh - 84px);
  background: #f4f6f8;
}
.erp-page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  padding: 10px 14px;
  background: #fff;
  border: 1px solid #d8dee6;
}
.erp-page-title {
  font-size: 16px;
  color: #1e3a5f;
}
.erp-page-sub {
  margin-left: 10px;
  font-size: 12px;
  color: #6b7280;
}
.erp-card {
  margin-bottom: 12px;
  border: 1px solid #d8dee6;
  border-radius: 2px;
}
.erp-card :deep(.el-card__body) {
  padding: 10px 14px;
}
.erp-card :deep(.el-table th.el-table__cell) {
  background: #f5f7fa;
  color: #374151;
}
.filter-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
.filter-form :deep(.el-form-item) {
  margin-bottom: 8px;
}
.erp-code {
  font-family: Consolas, Monaco, monospace;
  font-weight: 600;
  color: #1e3a5f;
}
.erp-mono {
  font-family: Consolas, Monaco, monospace;
}
.erp-amount {
  font-family: Consolas, Monaco, monospace;
  font-weight: 600;
  color: #1e3a5f;
}
.erp-date {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  color: #4b5563;
}
.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}
</style>
