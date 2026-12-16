<script setup lang="ts" name="OutsourceOrder">
/**
 * 委外订单工作台
 *
 * - 单据动线：草稿 → 审核 → 执行中（发料/收货自动推进）→ 完成 → 结案（三清校验）
 * - 订单号/行金额/汇总金额均由服务端计算，页面只提交计划量、单价、税率
 * - 统计卡用 4 次分页查询读 total（V1 不新增统计接口）；交付逾期取未处理预警数
 */
import type { OsOrder } from '@/types/api/pmc/outsource/order/order'
import type { Supplier } from '@/types/api/erp/supplier/info'
import { approveOrder, cancelOrder, delOrder, listAlerts, listOrder } from '@/api/pmc/outsource/order/order'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import OrderFormDrawer from './components/OrderFormDrawer.vue'
import OrderDetailDrawer from './components/OrderDetailDrawer.vue'
import CloseCheckDialog from './components/CloseCheckDialog.vue'
import ChangeFormDialog from './components/ChangeFormDialog.vue'
import AlertDrawer from './components/AlertDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_os_order_status, erp_os_order_type, erp_os_source_type } = useDict(
  'erp_os_order_status',
  'erp_os_order_type',
  'erp_os_source_type',
)

const list = ref<OsOrder[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const supplierOptions = ref<Supplier[]>([])
const dateRange = ref<[string, string] | null>(null)

const stats = reactive({
  draft: 0,
  approved: 0,
  inProgress: 0,
  overdue: 0,
})

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  orderNo: undefined as string | undefined,
  supplierId: undefined as string | undefined,
  orderStatus: undefined as string | undefined,
  orderType: undefined as string | undefined,
  sourceType: undefined as string | undefined,
})

const formDrawerRef = ref()
const detailDrawerRef = ref()
const closeDialogRef = ref()
const changeDialogRef = ref()
const alertDrawerRef = ref()

function buildQuery(): Record<string, any> {
  const params: Record<string, any> = {
    pageNum: query.pageNum,
    pageSize: query.pageSize,
    orderNo: query.orderNo,
    supplierId: query.supplierId,
    orderStatus: query.orderStatus,
    orderType: query.orderType,
    sourceType: query.sourceType,
  }
  if (dateRange.value && dateRange.value.length === 2) {
    params.params = { beginTime: dateRange.value[0], endTime: dateRange.value[1] }
  }
  return params
}

function getList() {
  loading.value = true
  listOrder(buildQuery())
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function getStats() {
  listOrder({ pageNum: 1, pageSize: 1, orderStatus: 'DRAFT' }).then((res) => (stats.draft = res.total))
  listOrder({ pageNum: 1, pageSize: 1, orderStatus: 'APPROVED' }).then((res) => (stats.approved = res.total))
  listOrder({ pageNum: 1, pageSize: 1, orderStatus: 'IN_PROGRESS' }).then((res) => (stats.inProgress = res.total))
  listAlerts({ pageNum: 1, pageSize: 1, alertType: 'DELIVERY_OVERDUE', handleStatus: 'UNHANDLED' }).then(
    (res) => (stats.overdue = res.total),
  )
}

function refresh() {
  getList()
  getStats()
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
  dateRange.value = null
  handleQuery()
}

/** 仅草稿可编辑/删除/审核 */
function isDraft(row: OsOrder): boolean {
  return row.orderStatus === 'DRAFT'
}

/** 已审核/执行中可发起变更 */
function changeable(row: OsOrder): boolean {
  return row.orderStatus === 'APPROVED' || row.orderStatus === 'IN_PROGRESS'
}

/** 已审核/执行中/已完成可结案 */
function closable(row: OsOrder): boolean {
  return changeable(row) || row.orderStatus === 'COMPLETED'
}

/** 草稿/已审核可取消 */
function cancellable(row: OsOrder): boolean {
  return isDraft(row) || row.orderStatus === 'APPROVED'
}

function handleAdd() {
  formDrawerRef.value.open()
}

function handleUpdate(row: OsOrder) {
  formDrawerRef.value.open(row.id)
}

function handleDetail(row: OsOrder) {
  detailDrawerRef.value.open(row.id)
}

function handleApprove(row: OsOrder) {
  proxy.$modal
    .confirm(`是否审核通过订单「${row.orderNo}」？审核后明细与金额将锁定。`)
    .then(() => approveOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('审核通过')
      refresh()
    })
    .catch(() => {})
}

function handleCancel(row: OsOrder) {
  proxy.$modal
    .confirm(`是否取消订单「${row.orderNo}」？已存在已确认发料/收货单据的订单不允许取消。`)
    .then(() => cancelOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已取消')
      refresh()
    })
    .catch(() => {})
}

function handleClose(row: OsOrder) {
  closeDialogRef.value.open(row.id, row.orderNo)
}

function handleChange(row: OsOrder) {
  changeDialogRef.value.open(row.id)
}

function handleAlerts(row: OsOrder) {
  alertDrawerRef.value.open(row.id, row.orderNo)
}

function handleDelete(row: OsOrder) {
  proxy.$modal
    .confirm(`是否删除草稿订单「${row.orderNo}」？`)
    .then(() => delOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      refresh()
    })
    .catch(() => {})
}

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.00'
  return Number(value).toFixed(2)
}

loadSuppliers()
refresh()
</script>

<template>
  <div class="app-container">
    <el-row :gutter="16" class="mb16">
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">草稿</div>
          <div class="stat-value text-primary">{{ stats.draft }}</div>
          <div class="stat-desc">待审核，可编辑/删除</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">已审核</div>
          <div class="stat-value text-success">{{ stats.approved }}</div>
          <div class="stat-desc">可发料/收货</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">执行中</div>
          <div class="stat-value text-warning">{{ stats.inProgress }}</div>
          <div class="stat-desc">已发生发料或收货</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">交付逾期</div>
          <div class="stat-value text-danger">{{ stats.overdue }}</div>
          <div class="stat-desc">未处理的交付逾期预警</div>
        </el-card>
      </el-col>
    </el-row>

    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="单号" prop="orderNo">
        <el-input v-model="query.orderNo" placeholder="订单号/来源单号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="供应商" prop="supplierId">
        <el-select v-model="query.supplierId" placeholder="全部供应商" clearable filterable style="width: 180px">
          <el-option v-for="item in supplierOptions" :key="item.id" :label="item.supplierName" :value="item.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="订单类型" prop="orderType">
        <el-select v-model="query.orderType" placeholder="全部类型" clearable style="width: 130px">
          <el-option v-for="item in erp_os_order_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="订单状态" prop="orderStatus">
        <el-select v-model="query.orderStatus" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_os_order_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="来源" prop="sourceType">
        <el-select v-model="query.sourceType" placeholder="全部来源" clearable style="width: 130px">
          <el-option v-for="item in erp_os_source_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="下单日期">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 240px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['outsource:order:add']">新增</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="refresh"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="订单号" width="185" fixed="left">
        <template #default="scope">
          <el-link type="primary" @click="handleDetail(scope.row)">{{ scope.row.orderNo }}</el-link>
          <div class="text-muted">{{ scope.row.sourceType }} · {{ scope.row.sourceRefNo || '手工' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="供应商" prop="supplierName" min-width="160" show-overflow-tooltip />
      <el-table-column label="类型" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_os_order_type" :value="scope.row.orderType" />
        </template>
      </el-table-column>
      <el-table-column label="下单 / 期望" width="170" align="center">
        <template #default="scope">
          <div>{{ scope.row.orderDate || '-' }}</div>
          <small class="text-muted">期望 {{ scope.row.expectedDate || '-' }}</small>
        </template>
      </el-table-column>
      <el-table-column label="总金额 / 未税" width="150" align="right">
        <template #default="scope">
          <div class="font-bold">{{ fmt(scope.row.totalAmount) }}</div>
          <small class="text-muted">{{ fmt(scope.row.untaxedAmount) }}</small>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_os_order_status" :value="scope.row.orderStatus" />
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="350" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['outsource:order:query']">
            详情
          </el-button>
          <el-button v-if="isDraft(scope.row)" link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['outsource:order:edit']">
            修改
          </el-button>
          <el-button v-if="isDraft(scope.row)" link type="success" icon="Check" @click="handleApprove(scope.row)" v-hasPermi="['outsource:order:approve']">
            审核
          </el-button>
          <el-button v-if="changeable(scope.row)" link type="warning" icon="EditPen" @click="handleChange(scope.row)" v-hasPermi="['outsource:order:change']">
            变更
          </el-button>
          <el-button v-if="closable(scope.row)" link type="info" icon="Finished" @click="handleClose(scope.row)" v-hasPermi="['outsource:order:close']">
            结案
          </el-button>
          <el-button v-if="cancellable(scope.row)" link type="danger" icon="Close" @click="handleCancel(scope.row)" v-hasPermi="['outsource:order:cancel']">
            取消
          </el-button>
          <el-button link type="warning" icon="Bell" @click="handleAlerts(scope.row)" v-hasPermi="['outsource:order:query']">
            预警
          </el-button>
          <el-button v-if="isDraft(scope.row)" link type="danger" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['outsource:order:remove']">
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <OrderFormDrawer ref="formDrawerRef" :supplier-options="supplierOptions" @success="refresh" />
    <OrderDetailDrawer ref="detailDrawerRef" />
    <CloseCheckDialog ref="closeDialogRef" @success="refresh" />
    <ChangeFormDialog ref="changeDialogRef" @success="refresh" />
    <AlertDrawer ref="alertDrawerRef" @success="getStats" />
  </div>
</template>

<style scoped>
.mb16 {
  margin-bottom: 16px;
}
.font-bold {
  font-weight: 600;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
.text-success {
  color: #67c23a;
}
.text-warning {
  color: #e6a23c;
}
.text-danger {
  color: #f56c6c;
}
.text-primary {
  color: #409eff;
}
.stat-card .stat-title {
  font-size: 13px;
  color: #606266;
}
.stat-card .stat-value {
  font-size: 26px;
  font-weight: 700;
  margin: 6px 0;
}
.stat-card .stat-desc {
  font-size: 12px;
  color: #909399;
}
</style>
