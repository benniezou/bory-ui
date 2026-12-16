<script setup lang="ts" name="InvIssue">
/**
 * 出库单列表（生产领料 / 销售出库 / 其他出库）
 *
 * - 状态机：草稿 → 已过账 / 已作废；已过账不可作废（需冲销）
 * - 过账在同一事务内扣减六维余额并写台账，重复点击幂等（后端已过账直接返回 0）
 * - 详情抽屉只读展示主档与明细，库区/库位名称由地点树映射
 */
import type { AjaxResult } from '@/types'
import type { InventoryIssue, IssueQueryParams } from '@/types/api/erp/inv/operation/issue'
import { cancelIssue, listIssue, postIssue } from '@/api/erp/inv/operation/issue'
import IssueFormDialog from './IssueFormDialog.vue'
import IssueDetailDrawer from './IssueDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_inv_doc_status, erp_inv_issue_type } = useDict('erp_inv_doc_status', 'erp_inv_issue_type')

const list = ref<InventoryIssue[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  issueNo: undefined,
  issueType: undefined,
  docStatus: undefined,
} as IssueQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()

/** 草稿：可编辑、可过账、可作废 */
function isDraft(row: InventoryIssue): boolean {
  return row.docStatus === 'DRAFT'
}

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

function getList() {
  loading.value = true
  listIssue(query)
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

function handleUpdate(row: InventoryIssue) {
  formDialogRef.value.open(row.id)
}

function handleDetail(row: InventoryIssue) {
  detailDrawerRef.value.open(row.id)
}

function handlePost(row: InventoryIssue) {
  proxy.$modal
    .confirm(`是否对出库单「${row.issueNo}」执行过账？过账后立即扣减库存并写入台账，不可撤销。`)
    .then(() => postIssue(row.id!))
    .then((res: AjaxResult<number>) => {
      proxy.$modal.msgSuccess(res.data ? `过账成功，写入 ${res.data} 条库存流水` : '该单据已完成过账，无需重复处理')
      getList()
    })
    .catch(() => {})
}

function handleCancel(row: InventoryIssue) {
  proxy.$modal
    .confirm(`是否作废出库单「${row.issueNo}」？作废后单据不可恢复。`)
    .then(() => cancelIssue(row.id!))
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
      <el-form-item label="出库单号" prop="issueNo">
        <el-input v-model="query.issueNo" placeholder="请输入出库单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="出库类型" prop="issueType">
        <el-select v-model="query.issueType" placeholder="全部类型" clearable style="width: 140px">
          <el-option v-for="item in erp_inv_issue_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="单据状态" prop="docStatus">
        <el-select v-model="query.docStatus" placeholder="全部状态" clearable style="width: 140px">
          <el-option v-for="item in erp_inv_doc_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['inventory:issue:add']">新建出库单</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="出库单号" prop="issueNo" width="180" show-overflow-tooltip />
      <el-table-column label="出库类型" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_issue_type" :value="scope.row.issueType" />
        </template>
      </el-table-column>
      <el-table-column label="仓库" prop="warehouseName" min-width="130" show-overflow-tooltip />
      <el-table-column label="出库日期" prop="issueDate" width="110" align="center" />
      <el-table-column label="经手人" prop="handlerName" width="110" show-overflow-tooltip />
      <el-table-column label="领用部门" prop="receivingDept" min-width="130" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.receivingDept || '-' }}</template>
      </el-table-column>
      <el-table-column label="单据状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_doc_status" :value="scope.row.docStatus" />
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
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['inventory:issue:list']">详情</el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="primary"
            icon="Edit"
            @click="handleUpdate(scope.row)"
            v-hasPermi="['inventory:issue:edit']"
          >
            编辑
          </el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="success"
            icon="Box"
            @click="handlePost(scope.row)"
            v-hasPermi="['inventory:issue:post']"
          >
            过账
          </el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleCancel(scope.row)"
            v-hasPermi="['inventory:issue:cancel']"
          >
            作废
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <IssueFormDialog ref="formDialogRef" @success="getList" />
    <IssueDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
