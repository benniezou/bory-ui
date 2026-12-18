<script setup lang="ts" name="SupplierInfo">
/**
 * 供应商列表页
 *
 * - 默认表格只展示主档核心 10 列（编码/全称/简称/类型/等级/注册资本/注册地址/官网/付款条件/结算币种）
 * - 点击「详细信息」才请求明细接口，在抽屉的选项卡中查看与维护基本信息、联系人、银行账户
 * - 新增/修改复用 SupplierFormDialog，明细复用 SupplierDetailDrawer
 */
import type { Supplier, SupplierQueryParams } from '@/types/api/erp/supplier/info'
import { delSupplier, listSupplier } from '@/api/erp/supplier/info'
import {
  enableStatusOptions,
  formatMoney,
  supplierLevelOptions,
  websiteHref,
} from './shared'
import SupplierFormDialog from './SupplierFormDialog.vue'
import SupplierDetailDrawer from './SupplierDetailDrawer.vue'

const { proxy } = getCurrentInstance()

/** 付款条件字典：列表按编码回显中文标签 */
const { supplier_payment_terms } = useDict('supplier_payment_terms')

/** 供应商类型字典：查询下拉与列表标签共用 */
const { supplier_type } = useDict('supplier_type')

/* ========== 列表数据 ========== */
const list = ref<Supplier[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  supplierCode: undefined,
  supplierName: undefined,
  supplierType: undefined,
  supplierLevel: undefined,
  status: undefined,
} as SupplierQueryParams)

const formDialogRef = ref()
const detailDrawerRef = ref()

/** 查询列表 */
function getList() {
  loading.value = true
  listSupplier(query)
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

/* ========== 行操作 ========== */
function handleAdd() {
  formDialogRef.value.open()
}

function handleUpdate(row: Supplier) {
  formDialogRef.value.open(row)
}

/** 详细信息：打开明细抽屉（此时才请求明细接口） */
function handleDetail(row: Supplier) {
  detailDrawerRef.value.open(row.id)
}

function handleDelete(row: Supplier) {
  proxy.$modal
    .confirm(`是否确认删除供应商「${row.supplierName}」？联系人、银行账户将一并删除。`)
    .then(() => {
      return delSupplier(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function handleExport() {
  proxy.download('supplier/info/export', { ...query }, `supplier_${Date.now()}.xlsx`)
}

getList()
</script>

<template>
  <div class="app-container">
    <!-- ==================== 查询条件 ==================== -->
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="90px">
      <el-form-item label="供应商编码" prop="supplierCode">
        <el-input v-model="query.supplierCode" placeholder="请输入供应商编码" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="供应商全称" prop="supplierName">
        <el-input v-model="query.supplierName" placeholder="请输入供应商全称" clearable style="width: 220px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="供应商类型" prop="supplierType">
        <el-select v-model="query.supplierType" placeholder="供应商类型" clearable filterable style="width: 150px">
          <el-option v-for="item in supplier_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="供应商等级" prop="supplierLevel">
        <el-select v-model="query.supplierLevel" placeholder="供应商等级" clearable style="width: 120px">
          <el-option v-for="item in supplierLevelOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="状态" clearable style="width: 110px">
          <el-option v-for="item in enableStatusOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- ==================== 工具栏 ==================== -->
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['supplier:info:add']">新增</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="warning" plain icon="Download" @click="handleExport" v-hasPermi="['supplier:info:export']">导出</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <!-- ==================== 列表（默认 10 列核心信息） ==================== -->
    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="供应商编码" align="center" prop="supplierCode" width="160" />
      <el-table-column label="供应商全称" align="left" prop="supplierName" min-width="200" :show-overflow-tooltip="true" />
      <el-table-column label="供应商简称" align="left" prop="shortName" width="120" :show-overflow-tooltip="true" />
      <el-table-column label="供应商类型" align="center" width="110">
        <template #default="scope">
          <el-tag v-if="scope.row.supplierType" type="info" effect="plain">
            {{ selectDictLabel(supplier_type, scope.row.supplierType) }}
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="供应商等级" align="center" prop="supplierLevel" width="95" />
      <el-table-column label="注册资本" align="right" width="150">
        <template #default="scope">{{ formatMoney(scope.row.registeredCapital, scope.row.registeredCapitalCurrency) }}</template>
      </el-table-column>
      <el-table-column label="注册地址" align="left" prop="regAddress" min-width="220" :show-overflow-tooltip="true" />
      <el-table-column label="官方网站" align="left" width="170" :show-overflow-tooltip="true">
        <template #default="scope">
          <el-link v-if="scope.row.website" type="primary" :href="websiteHref(scope.row.website)" target="_blank" rel="noopener noreferrer">
            {{ scope.row.website }}
          </el-link>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="付款条件" align="left" width="130" :show-overflow-tooltip="true">
        <template #default="scope">{{ selectDictLabel(supplier_payment_terms, scope.row.paymentTerms) || '-' }}</template>
      </el-table-column>
      <el-table-column label="结算币种" align="center" prop="settlementCurrency" width="90" />
      <el-table-column label="操作" align="center" width="240" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['supplier:info:query']">详细信息</el-button>
          <el-button link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['supplier:info:edit']">修改</el-button>
          <el-button link type="danger" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['supplier:info:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <!-- ==================== 新增/修改对话框 ==================== -->
    <SupplierFormDialog ref="formDialogRef" @success="getList" />

    <!-- ==================== 明细抽屉（选项卡：基本信息/联系人/银行账户） ==================== -->
    <SupplierDetailDrawer ref="detailDrawerRef" @refresh="getList" />
  </div>
</template>