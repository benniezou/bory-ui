<script setup lang="ts" name="InvReceipt">
/**
 * 入库单列表（生产 / 退料 / 其他入库；采购入库统一走采购收货单）
 *
 * - 状态机：草稿 → 提交审核 → 审核通过 → 过账；已过账只读，作废需走冲销
 * - 过账 requestId 首次点击生成并按单据缓存，网络失败重试复用同一 requestId 保证幂等
 * - 详情抽屉只读展示主档与明细，库区/库位名称由地点树映射
 */
import type { AjaxResult } from '@/types'
import type { StockReceipt, StockReceiptQueryParams } from '@/types/api/erp/inv/operation/receipt'
import { auditReceipt, cancelReceipt, listReceipt, postReceipt, submitReceipt } from '@/api/erp/inv/operation/receipt'
import ReceiptFormDialog from './ReceiptFormDialog.vue'
import ReceiptDetailDrawer from './ReceiptDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_inv_doc_status, erp_inv_receipt_type } = useDict('erp_inv_doc_status', 'erp_inv_receipt_type')

const list = ref<StockReceipt[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  receiptNo: undefined,
  receiptType: undefined,
  docStatus: undefined,
  warehouseSiteId: undefined,
} as StockReceiptQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()

/** 过账幂等请求号：同一单据失败重试复用一个 requestId，成功后清理 */
const postRequestIds = new Map<string, string>()

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

/** 草稿：可编辑、可提交 */
function isDraft(row: StockReceipt): boolean {
  return row.docStatus === 'DRAFT'
}

/** 待审核：可审核 */
function isPendingAudit(row: StockReceipt): boolean {
  return row.docStatus === 'PENDING_AUDIT'
}

/** 已审核：可过账 */
function isAudited(row: StockReceipt): boolean {
  return row.docStatus === 'AUDITED'
}

/** 未过账且未作废：可作废 */
function cancellable(row: StockReceipt): boolean {
  return row.docStatus !== 'POSTED' && row.docStatus !== 'CANCELLED'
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

function handleUpdate(row: StockReceipt) {
  formDialogRef.value.open(row.id)
}

function handleDetail(row: StockReceipt) {
  detailDrawerRef.value.open(row.id)
}

function handleSubmit(row: StockReceipt) {
  proxy.$modal
    .confirm(`是否提交入库单「${row.receiptNo}」审核？提交后不可再编辑。`)
    .then(() => submitReceipt(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已提交审核')
      getList()
    })
    .catch(() => {})
}

function handleAudit(row: StockReceipt) {
  proxy.$modal
    .confirm(`是否审核通过入库单「${row.receiptNo}」？`)
    .then(() => auditReceipt(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('审核通过')
      getList()
    })
    .catch(() => {})
}

function handlePost(row: StockReceipt) {
  proxy.$modal
    .confirm(`是否对入库单「${row.receiptNo}」执行过账？过账后库存台账立即生效且不可撤销。`)
    .then(() => {
      let requestId = postRequestIds.get(row.id!)
      if (!requestId) {
        requestId = `${row.id}-${Date.now()}`
        postRequestIds.set(row.id!, requestId)
      }
      return postReceipt(row.id!, { requestId })
    })
    .then((res: AjaxResult<number>) => {
      postRequestIds.delete(row.id!)
      proxy.$modal.msgSuccess(res.data ? `过账成功，写入 ${res.data} 条库存流水` : '该单据已完成过账，无需重复处理')
      getList()
    })
    .catch(() => {})
}

function handleCancel(row: StockReceipt) {
  proxy.$modal
    .confirm(`是否作废入库单「${row.receiptNo}」？作废后单据不可恢复。`)
    .then(() => cancelReceipt(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已作废')
      getList()
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="入库单号" prop="receiptNo">
        <el-input v-model="query.receiptNo" placeholder="请输入入库单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="入库类型" prop="receiptType">
        <el-select v-model="query.receiptType" placeholder="全部类型" clearable style="width: 140px">
          <el-option v-for="item in erp_inv_receipt_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="单据状态" prop="docStatus">
        <el-select v-model="query.docStatus" placeholder="全部状态" clearable style="width: 140px">
          <el-option v-for="item in erp_inv_doc_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="仓库" prop="warehouseSiteId">
        <div style="width: 200px">
          <site-selector v-model="query.warehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="全部仓库" />
        </div>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['inventory:receipt:add']">新建入库单</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="入库单号" prop="receiptNo" width="180" show-overflow-tooltip />
      <el-table-column label="入库类型" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_receipt_type" :value="scope.row.receiptType" />
        </template>
      </el-table-column>
      <el-table-column label="仓库" prop="warehouseName" min-width="130" show-overflow-tooltip />
      <el-table-column label="入库日期" prop="receiptDate" width="110" align="center" />
      <el-table-column label="经手人" prop="handlerName" width="110" show-overflow-tooltip />
      <el-table-column label="单据状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_doc_status" :value="scope.row.docStatus" />
        </template>
      </el-table-column>
      <el-table-column label="总数量" width="110" align="right">
        <template #default="scope">{{ fmt(scope.row.totalQty) }}</template>
      </el-table-column>
      <el-table-column label="来源单据号" prop="sourceDocNo" min-width="140" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.sourceDocNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="过账时间" prop="postedTime" width="170" align="center">
        <template #default="scope">{{ scope.row.postedTime || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="300" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['inventory:receipt:list']">详情</el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="primary"
            icon="Edit"
            @click="handleUpdate(scope.row)"
            v-hasPermi="['inventory:receipt:edit']"
          >
            编辑
          </el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="success"
            icon="Promotion"
            @click="handleSubmit(scope.row)"
            v-hasPermi="['inventory:receipt:submit']"
          >
            提交
          </el-button>
          <el-button
            v-if="isPendingAudit(scope.row)"
            link
            type="warning"
            icon="Finished"
            @click="handleAudit(scope.row)"
            v-hasPermi="['inventory:receipt:audit']"
          >
            审核
          </el-button>
          <el-button
            v-if="isAudited(scope.row)"
            link
            type="success"
            icon="Box"
            @click="handlePost(scope.row)"
            v-hasPermi="['inventory:receipt:post']"
          >
            过账
          </el-button>
          <el-button
            v-if="cancellable(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleCancel(scope.row)"
            v-hasPermi="['inventory:receipt:cancel']"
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
