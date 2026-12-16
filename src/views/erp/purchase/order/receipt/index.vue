<script setup lang="ts" name="PurchaseReceipt">
/**
 * 采购收货列表页
 *
 * - 新增即确认入库：落单与回写订单到货进度在同一事务内完成
 * - 作废会把数量从订单行原路扣回并同步冲销库存流水，订单已关闭或结存不足时后端拒绝
 * - 页面不提供「编辑收货单」，避免出现绕过回写的改数路径
 */
import type { PurchaseReceipt, PurchaseReceiptQueryParams } from '@/types/api/erp/purchase/order/receipt'
import { cancelReceipt, listReceipt } from '@/api/erp/purchase/order/receipt'
import ReceiptFormDialog from './ReceiptFormDialog.vue'
import ReceiptDetailDrawer from './ReceiptDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_receipt_status } = useDict('erp_receipt_status')

const list = ref<PurchaseReceipt[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  receiptNo: undefined,
  receiptStatus: undefined,
} as PurchaseReceiptQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()

/** 只有已入库的收货单允许作废；CNERP 历史导入单的数量未进入订单进度，后端禁止作废 */
function cancellable(row: PurchaseReceipt): boolean {
  return row.receiptStatus === '2' && !row.cCode
}

function getList() {
  loading.value = true
  listReceipt(query)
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

function handleDetail(row: PurchaseReceipt) {
  detailDrawerRef.value.open(row.id)
}

function handleCancel(row: PurchaseReceipt) {
  proxy.$modal
    .confirm(`是否确认作废收货单「${row.receiptNo}」？本次到货数量将从订单行原路扣回，并同步冲销已入库的库存台账（结存不足时作废失败）。`)
    .then(() => {
      return cancelReceipt(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('已作废并扣回数量')
      getList()
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="收货单号" prop="receiptNo">
        <el-input v-model="query.receiptNo" placeholder="请输入收货单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="单据状态" prop="receiptStatus">
        <el-select v-model="query.receiptStatus" placeholder="单据状态" clearable style="width: 140px">
          <el-option v-for="item in erp_receipt_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['purchase:receipt:add']">收货</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="收货单号" prop="receiptNo" width="180" />
      <el-table-column label="采购订单号" prop="poNo" width="180" />
      <el-table-column label="供应商" prop="supplierName" min-width="170" show-overflow-tooltip />
      <el-table-column label="收货日期" prop="receiptDate" width="110" align="center" />
      <el-table-column label="送货单号" prop="deliveryNoteNo" min-width="130" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.deliveryNoteNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="单据状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_receipt_status" :value="scope.row.receiptStatus" />
        </template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="150" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.remark || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="180" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['purchase:receipt:query']">详情</el-button>
          <el-button
            v-if="cancellable(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleCancel(scope.row)"
            v-hasPermi="['purchase:receipt:cancel']"
          >
            作废
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <ReceiptFormDialog ref="formDialogRef" @success="getList" />
    <ReceiptDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
