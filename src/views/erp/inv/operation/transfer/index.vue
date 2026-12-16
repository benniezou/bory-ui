<script setup lang="ts" name="InvTransfer">
/**
 * 库存调拨列表（跨仓调拨 / 同仓移库）
 *
 * - 状态机：草稿 → 已完成 / 已作废；已完成后不可作废（可创建反向调拨）
 * - 过账在同一事务内写调出 OUT 与调入 IN 两条流水，调出不足整单回滚
 * - 详情抽屉只读展示主档与明细，位置名称由地点树映射
 */
import type { AjaxResult } from '@/types'
import type { InventoryTransfer, TransferQueryParams } from '@/types/api/erp/inv/operation/transfer'
import { cancelTransfer, listTransfer, postTransfer } from '@/api/erp/inv/operation/transfer'
import TransferFormDialog from './TransferFormDialog.vue'
import TransferDetailDrawer from './TransferDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_inv_transfer_type, erp_inv_transfer_status } = useDict('erp_inv_transfer_type', 'erp_inv_transfer_status')

const list = ref<InventoryTransfer[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  transferNo: undefined,
  transferType: undefined,
  status: undefined,
} as TransferQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()

/** 草稿：可编辑、可过账、可作废 */
function isDraft(row: InventoryTransfer): boolean {
  return row.status === 'DRAFT'
}

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

function getList() {
  loading.value = true
  listTransfer(query)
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

function handleUpdate(row: InventoryTransfer) {
  formDialogRef.value.open(row.id)
}

function handleDetail(row: InventoryTransfer) {
  detailDrawerRef.value.open(row.id)
}

function handlePost(row: InventoryTransfer) {
  proxy.$modal
    .confirm(`是否对调拨单「${row.transferNo}」执行过账？将同时扣减调出库存并增加调入库存，不可撤销。`)
    .then(() => postTransfer(row.id!))
    .then((res: AjaxResult<number>) => {
      proxy.$modal.msgSuccess(res.data ? `过账成功，写入 ${res.data} 条库存流水` : '该单据已完成过账，无需重复处理')
      getList()
    })
    .catch(() => {})
}

function handleCancel(row: InventoryTransfer) {
  proxy.$modal
    .confirm(`是否作废调拨单「${row.transferNo}」？作废后单据不可恢复。`)
    .then(() => cancelTransfer(row.id!))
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
      <el-form-item label="调拨单号" prop="transferNo">
        <el-input v-model="query.transferNo" placeholder="请输入调拨单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="调拨类型" prop="transferType">
        <el-select v-model="query.transferType" placeholder="全部类型" clearable style="width: 140px">
          <el-option v-for="item in erp_inv_transfer_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 140px">
          <el-option v-for="item in erp_inv_transfer_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['inventory:transfer:add']">新建调拨单</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="调拨单号" prop="transferNo" width="180" show-overflow-tooltip />
      <el-table-column label="调拨类型" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_transfer_type" :value="scope.row.transferType" />
        </template>
      </el-table-column>
      <el-table-column label="调出仓库" prop="fromWarehouseName" min-width="130" show-overflow-tooltip />
      <el-table-column label="调入仓库" prop="toWarehouseName" min-width="130" show-overflow-tooltip />
      <el-table-column label="调拨日期" prop="transferDate" width="110" align="center" />
      <el-table-column label="经手人" prop="handlerName" width="110" show-overflow-tooltip />
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_transfer_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="总数量" width="110" align="right">
        <template #default="scope">{{ fmt(scope.row.totalQty) }}</template>
      </el-table-column>
      <el-table-column label="过账时间" prop="postedTime" width="170" align="center">
        <template #default="scope">{{ scope.row.postedTime || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="290" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['inventory:transfer:list']">详情</el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="primary"
            icon="Edit"
            @click="handleUpdate(scope.row)"
            v-hasPermi="['inventory:transfer:add']"
          >
            编辑
          </el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="success"
            icon="Box"
            @click="handlePost(scope.row)"
            v-hasPermi="['inventory:transfer:post']"
          >
            过账
          </el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleCancel(scope.row)"
            v-hasPermi="['inventory:transfer:cancel']"
          >
            作废
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <TransferFormDialog ref="formDialogRef" @success="getList" />
    <TransferDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
