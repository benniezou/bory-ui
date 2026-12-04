<script setup lang="ts" name="PurchaseOrder">
/**
 * 采购订单列表页
 *
 * - 表单只写业务字段，单号/金额/执行状态由服务端计算
 * - 草稿/已驳回可改可删；审批生效后才允许收货；关闭后不再允许收货
 * - 执行状态只由收货回写，页面无「改状态」入口
 */
import type { Supplier } from '@/types/api/supplier/info'
import type { PurchaseOrder, PurchaseOrderQueryParams } from '@/types/api/purchase/order'
import { approveOrder, closeOrder, delOrder, listOrder } from '@/api/purchase/order'
import { listPurchaseSupplierOptions } from '@/api/purchase/option'
import OrderFormDialog from './OrderFormDialog.vue'
import OrderDetailDrawer from './OrderDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_doc_audit_status, erp_po_status } = useDict('erp_doc_audit_status', 'erp_po_status')

const list = ref<PurchaseOrder[]>([])
const supplierOptions = ref<Supplier[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  poNo: undefined,
  supplierId: undefined,
  auditStatus: undefined,
  poStatus: undefined,
} as PurchaseOrderQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()

function editable(row: PurchaseOrder): boolean {
  return row.auditStatus === '0' || row.auditStatus === '3'
}

function closable(row: PurchaseOrder): boolean {
  return row.poStatus !== '3'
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

function handleUpdate(row: PurchaseOrder) {
  formDialogRef.value.open(row)
}

function handleDetail(row: PurchaseOrder) {
  detailDrawerRef.value.open(row.id)
}

function handleApprove(row: PurchaseOrder) {
  proxy.$modal
    .confirm(`是否确认审批生效采购订单「${row.poNo}」？生效后即可按明细收货。`)
    .then(() => {
      return approveOrder(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('已生效')
      getList()
    })
    .catch(() => {})
}

function handleClose(row: PurchaseOrder) {
  proxy.$modal
    .confirm(`是否确认关闭采购订单「${row.poNo}」？关闭后不再允许收货与作废收货单。`)
    .then(() => {
      return closeOrder(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('已关闭')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: PurchaseOrder) {
  proxy.$modal
    .confirm(`是否确认删除采购订单「${row.poNo}」？已存在收货记录的订单不允许删除。`)
    .then(() => {
      return delOrder(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

listPurchaseSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="订单号" prop="poNo">
        <el-input v-model="query.poNo" placeholder="请输入订单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="供应商" prop="supplierId">
        <el-select v-model="query.supplierId" placeholder="供应商" clearable filterable style="width: 180px">
          <el-option v-for="supplier in supplierOptions" :key="supplier.id" :label="supplier.supplierName!" :value="supplier.id!" />
        </el-select>
      </el-form-item>
      <el-form-item label="审批状态" prop="auditStatus">
        <el-select v-model="query.auditStatus" placeholder="审批状态" clearable style="width: 130px">
          <el-option v-for="item in erp_doc_audit_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="执行状态" prop="poStatus">
        <el-select v-model="query.poStatus" placeholder="执行状态" clearable style="width: 130px">
          <el-option v-for="item in erp_po_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['purchase:order:add']">新增</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="订单号" prop="poNo" width="180" />
      <el-table-column label="供应商" prop="supplierName" min-width="170" show-overflow-tooltip />
      <el-table-column label="下单日期" prop="orderDate" width="110" align="center" />
      <el-table-column label="约定交货" prop="deliveryDate" width="110" align="center" />
      <el-table-column label="含税金额" prop="totalAmount" width="130" align="right" />
      <el-table-column label="不含税金额" prop="untaxedAmount" width="130" align="right" />
      <el-table-column label="审批状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_doc_audit_status" :value="scope.row.auditStatus" />
        </template>
      </el-table-column>
      <el-table-column label="执行状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_po_status" :value="scope.row.poStatus" />
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="330" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['purchase:order:query']">详情</el-button>
          <el-button
            v-if="editable(scope.row)"
            link
            type="primary"
            icon="Edit"
            @click="handleUpdate(scope.row)"
            v-hasPermi="['purchase:order:edit']"
          >
            修改
          </el-button>
          <el-button
            v-if="editable(scope.row)"
            link
            type="success"
            icon="Select"
            @click="handleApprove(scope.row)"
            v-hasPermi="['purchase:order:approve']"
          >
            审批
          </el-button>
          <el-button
            v-if="closable(scope.row)"
            link
            type="warning"
            icon="CircleClose"
            @click="handleClose(scope.row)"
            v-hasPermi="['purchase:order:close']"
          >
            关闭
          </el-button>
          <el-button
            v-if="editable(scope.row)"
            link
            type="danger"
            icon="Delete"
            @click="handleDelete(scope.row)"
            v-hasPermi="['purchase:order:remove']"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <OrderFormDialog ref="formDialogRef" @success="getList" />
    <OrderDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
