<script setup lang="ts" name="InvCount">
/**
 * 库存盘点列表
 *
 * - 创建时按仓库/库区快照账面余额生成明细（只取在库量 > 0 的行）
 * - 状态机：草稿 → 已过账 / 已作废；草稿可录入实盘并反复保存
 * - 过账按行差异写盘盈 COUNT_GAIN / 盘亏 COUNT_LOSS 流水，重复点击幂等
 */
import type { AjaxResult } from '@/types'
import type { CountQueryParams, InventoryCount } from '@/types/api/erp/inv/operation/count'
import { cancelCount, listCount, postCount } from '@/api/erp/inv/operation/count'
import CountFormDialog from './CountFormDialog.vue'
import CountDetailDrawer from './CountDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_inv_count_status } = useDict('erp_inv_count_status')

/** 盘点范围选项（无字典，后端枚举固定） */
const scopeOptions = [
  { value: 'WAREHOUSE', label: '整仓盘点' },
  { value: 'ZONE', label: '按库区盘点' },
]

const list = ref<InventoryCount[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  countNo: undefined,
  status: undefined,
  countScope: undefined,
} as CountQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()

/** 草稿：可录入实盘、可过账、可作废 */
function isDraft(row: InventoryCount): boolean {
  return row.status === 'DRAFT'
}

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

function scopeLabel(scope?: string): string {
  const option = scopeOptions.find((item) => item.value === scope)
  return option?.label || '-'
}

function getList() {
  loading.value = true
  listCount(query)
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

function handleDetail(row: InventoryCount) {
  detailDrawerRef.value.open(row.id, false)
}

function handleEdit(row: InventoryCount) {
  detailDrawerRef.value.open(row.id, true)
}

function handlePost(row: InventoryCount) {
  proxy.$modal
    .confirm(`是否对盘点单「${row.countNo}」执行过账？将按实盘差异写盘盈/盘亏流水，过账后不可撤销。`)
    .then(() => postCount(row.id!))
    .then((res: AjaxResult<number>) => {
      proxy.$modal.msgSuccess(res.data ? `过账成功，写入 ${res.data} 条库存流水` : '该单据已完成过账，无需重复处理')
      getList()
    })
    .catch(() => {})
}

function handleCancel(row: InventoryCount) {
  proxy.$modal
    .confirm(`是否作废盘点单「${row.countNo}」？作废后单据不可恢复。`)
    .then(() => cancelCount(row.id!))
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
      <el-form-item label="盘点单号" prop="countNo">
        <el-input v-model="query.countNo" placeholder="请输入盘点单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="盘点范围" prop="countScope">
        <el-select v-model="query.countScope" placeholder="全部范围" clearable style="width: 140px">
          <el-option v-for="item in scopeOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 140px">
          <el-option v-for="item in erp_inv_count_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['inventory:count:add']">新建盘点单</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="盘点单号" prop="countNo" width="180" show-overflow-tooltip />
      <el-table-column label="盘点范围" width="110" align="center">
        <template #default="scope">
          <el-tag :type="scope.row.countScope === 'ZONE' ? 'info' : 'primary'" size="small">
            {{ scopeLabel(scope.row.countScope) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="仓库" prop="warehouseName" min-width="130" show-overflow-tooltip />
      <el-table-column label="库区" prop="zoneName" min-width="120" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.zoneName || '-' }}</template>
      </el-table-column>
      <el-table-column label="基准日期" prop="countDate" width="110" align="center" />
      <el-table-column label="盲盘" width="80" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.isBlind === 1" type="warning" size="small">盲盘</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_count_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="盘盈合计" width="110" align="right">
        <template #default="scope">{{ fmt(scope.row.totalGainQty) }}</template>
      </el-table-column>
      <el-table-column label="盘亏合计" width="110" align="right">
        <template #default="scope">{{ fmt(scope.row.totalLossQty) }}</template>
      </el-table-column>
      <el-table-column label="过账时间" prop="postedTime" width="170" align="center">
        <template #default="scope">{{ scope.row.postedTime || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="290" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['inventory:count:list']">详情</el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="primary"
            icon="Edit"
            @click="handleEdit(scope.row)"
            v-hasPermi="['inventory:count:edit']"
          >
            录入实盘
          </el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="success"
            icon="Box"
            @click="handlePost(scope.row)"
            v-hasPermi="['inventory:count:post']"
          >
            过账
          </el-button>
          <el-button
            v-if="isDraft(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleCancel(scope.row)"
            v-hasPermi="['inventory:count:cancel']"
          >
            作废
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <CountFormDialog ref="formDialogRef" @success="getList" />
    <CountDetailDrawer ref="detailDrawerRef" @success="getList" />
  </div>
</template>
