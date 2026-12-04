<script setup lang="ts" name="SalesDelivery">
/**
 * 销售发货列表页（工业紧凑风）
 *
 * - 建单只落拣货行（库区/库位/批次/关联预占），不动库存
 * - 过账时生成并过账 SALES_OUT 出库单，按预占核销扣减六维余额并写台账
 * - 待拣货可改量/作废；已出库走红冲（红字回补库存、退回预占、回滚订单已发数量），重复过账幂等返回 0
 */
import type { AjaxResult } from '@/types'
import type { SalesDelivery, SalesDeliveryQueryParams } from '@/types/api/sales/delivery'
import { cancelDelivery, listDelivery, postDelivery, reverseDelivery } from '@/api/sales/delivery'
import DeliveryFormDialog from './DeliveryFormDialog.vue'
import DeliveryDetailDrawer from './DeliveryDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_delivery_status } = useDict('erp_delivery_status')

const list = ref<SalesDelivery[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 20,
  deliveryNo: undefined,
  orderNo: undefined,
  customerName: undefined,
  deliveryStatus: undefined,
} as SalesDeliveryQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()

/** 待拣货：可过账、可改量、可作废 */
function isDraft(row: SalesDelivery): boolean {
  return row.deliveryStatus === 'DRAFT'
}

/** 已出库：可红冲 */
function isPosted(row: SalesDelivery): boolean {
  return row.deliveryStatus === 'POSTED'
}

function fmtQty(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

function getList() {
  loading.value = true
  listDelivery(query)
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

function handleDetail(row: SalesDelivery) {
  detailDrawerRef.value.open(row.id)
}

function handlePost(row: SalesDelivery) {
  proxy.$modal
    .confirm(`是否对发货单「${row.deliveryNo}」执行过账？将生成并过账 SALES_OUT 出库单，扣减库存并核销预占，不可撤销。`)
    .then(() => postDelivery(row.id!))
    .then((res: AjaxResult<number>) => {
      proxy.$modal.msgSuccess(res.data ? `过账成功，写入 ${res.data} 条库存流水` : '该发货单已完成过账，无需重复处理')
      getList()
    })
    .catch(() => {})
}

function handleCancel(row: SalesDelivery) {
  proxy.$modal
    .confirm(`是否作废发货单「${row.deliveryNo}」？仅待拣货状态可作废，作废后单据不可恢复。`)
    .then(() => cancelDelivery(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已作废')
      getList()
    })
    .catch(() => {})
}

/** 待拣货改量：打开编辑对话框重建明细行 */
function handleEdit(row: SalesDelivery) {
  formDialogRef.value.open(row)
}

/** 已出库红冲：红字回补库存、退回预占并回滚订单已发数量 */
function handleReverse(row: SalesDelivery) {
  proxy.$modal
    .confirm(`是否红冲发货单「${row.deliveryNo}」？将按原出库流水红字回补库存、退回预占并回滚订单已发数量，历史流水与明细均保留。`)
    .then(() => reverseDelivery(row.id!))
    .then((res: AjaxResult<number>) => {
      proxy.$modal.msgSuccess(res.data ? `红冲成功，回补 ${res.data} 条库存流水` : '该发货单已红冲，无需重复处理')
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
        <strong class="erp-page-title">销售发货</strong>
        <span class="erp-page-sub">{{ total }} 条发货单 · 建单只落拣货行，过账生成 SALES_OUT 出库单并核销预占</span>
      </div>
      <div class="erp-page-actions">
        <el-button type="primary" size="small" icon="Plus" @click="handleAdd" v-hasPermi="['sales:delivery:add']">新建发货单</el-button>
        <el-button size="small" icon="Refresh" @click="getList">刷新</el-button>
      </div>
    </div>

    <!-- ==================== 查询条件 ==================== -->
    <el-card shadow="never" class="erp-card">
      <div class="filter-head">
        <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="84px" size="small" class="filter-form">
          <el-form-item label="发货单号" prop="deliveryNo">
            <el-input v-model="query.deliveryNo" placeholder="请输入发货单号" clearable style="width: 170px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="销售订单号" prop="orderNo">
            <el-input v-model="query.orderNo" placeholder="销售订单号" clearable style="width: 170px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="客户名称" prop="customerName">
            <el-input v-model="query.customerName" placeholder="客户名称" clearable style="width: 160px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="发货状态" prop="deliveryStatus">
            <el-select v-model="query.deliveryStatus" placeholder="全部状态" clearable style="width: 130px">
              <el-option v-for="item in erp_delivery_status" :key="item.value" :label="item.label" :value="item.value" />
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
        <el-table-column label="发货单号" prop="deliveryNo" width="170" :show-overflow-tooltip="true">
          <template #default="scope">
            <span class="erp-code">{{ scope.row.deliveryNo }}</span>
          </template>
        </el-table-column>
        <el-table-column label="销售订单号" prop="orderNo" width="170" :show-overflow-tooltip="true">
          <template #default="scope">
            <span class="erp-mono">{{ scope.row.orderNo }}</span>
          </template>
        </el-table-column>
        <el-table-column label="客户" prop="customerName" min-width="170" :show-overflow-tooltip="true" />
        <el-table-column label="发货仓库" prop="warehouseName" min-width="120" :show-overflow-tooltip="true" />
        <el-table-column label="计划发货" prop="plannedShipDate" width="105" align="center">
          <template #default="scope">
            <span class="erp-date">{{ scope.row.plannedShipDate || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="实际出库" width="160" align="center">
          <template #default="scope">
            <span class="erp-date">{{ scope.row.actualShipTime || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="出库单号" width="170" :show-overflow-tooltip="true">
          <template #default="scope">
            <span class="erp-mono">{{ scope.row.stockDocNo || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="发货状态" width="100" align="center">
          <template #default="scope">
            <dict-tag :options="erp_delivery_status" :value="scope.row.deliveryStatus" />
          </template>
        </el-table-column>
        <el-table-column label="发货数量" width="100" align="right">
          <template #default="scope">
            <span class="erp-amount">{{ fmtQty(scope.row.totalShipQty) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" align="center" width="320" fixed="right" class-name="small-padding fixed-width">
          <template #default="scope">
            <el-button link type="primary" size="small" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['sales:delivery:query']">详情</el-button>
            <el-button
              v-if="isDraft(scope.row)"
              link
              type="primary"
              size="small"
              icon="Edit"
              @click="handleEdit(scope.row)"
              v-hasPermi="['sales:delivery:edit']"
            >
              改量
            </el-button>
            <el-button
              v-if="isDraft(scope.row)"
              link
              type="success"
              size="small"
              icon="Box"
              @click="handlePost(scope.row)"
              v-hasPermi="['sales:delivery:post']"
            >
              过账
            </el-button>
            <el-button
              v-if="isDraft(scope.row)"
              link
              type="danger"
              size="small"
              icon="CircleClose"
              @click="handleCancel(scope.row)"
              v-hasPermi="['sales:delivery:cancel']"
            >
              作废
            </el-button>
            <el-button
              v-if="isPosted(scope.row)"
              link
              type="danger"
              size="small"
              icon="RefreshLeft"
              @click="handleReverse(scope.row)"
              v-hasPermi="['sales:delivery:reverse']"
            >
              红冲
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrap">
        <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />
      </div>
    </el-card>

    <DeliveryFormDialog ref="formDialogRef" @success="getList" />
    <DeliveryDetailDrawer ref="detailDrawerRef" />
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
