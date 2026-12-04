<script setup lang="ts" name="QcBaseline">
/**
 * 检验标准列表页
 *
 * - 基线决定来料是否需检：命中启用且在生效期内的 IQC 基线才触发建批（供应商 > 物料 > 分类 > 通用）
 * - 项目明细随主档整单保存，同一编码+版本唯一
 * - 删除为逻辑删除，已产生的检验批保留基线快照
 */
import type { QcBaseline, QcBaselineQueryParams } from '@/types/api/qc/baseline'
import type { MaterialCategoryOption, MaterialOption } from '@/types/api/material/info'
import type { Supplier } from '@/types/api/supplier/info'
import { delBaseline, listBaseline } from '@/api/qc/baseline'
import { listMaterialCategoryOptions, listMaterialOptions } from '@/api/material/info'
import { listSupplierOptions } from '@/api/supplier/info'
import BaselineFormDialog from './BaselineFormDialog.vue'

const { proxy } = getCurrentInstance()
const { qc_insp_type, qc_sampling_plan } = useDict('qc_insp_type', 'qc_sampling_plan')

const list = ref<QcBaseline[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const materialOptions = ref<MaterialOption[]>([])
const categoryOptions = ref<MaterialCategoryOption[]>([])
const supplierOptions = ref<Supplier[]>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  baselineCode: undefined,
  baselineName: undefined,
  inspType: undefined,
  status: undefined,
} as QcBaselineQueryParams)

const formDialogRef = ref()

const STATUS_OPTIONS = [
  { value: '0', label: '正常' },
  { value: '1', label: '停用' },
  { value: '2', label: '草稿' },
]

function statusLabel(status?: string): string {
  return STATUS_OPTIONS.find((item) => item.value === status)?.label || '-'
}

function statusTag(status?: string): string {
  return status === '0' ? 'success' : status === '1' ? 'info' : 'warning'
}

function materialLabel(row: QcBaseline): string {
  if (!row.materialId) return '不限物料'
  const option = materialOptions.value.find((item: MaterialOption) => item.id === row.materialId)
  return option ? `${option.materialCode} ${option.materialName}` : row.materialCode || row.materialId
}

function categoryLabel(categoryId?: string): string {
  if (!categoryId) return '不限分类'
  return categoryOptions.value.find((item: MaterialCategoryOption) => item.value === categoryId)?.label || categoryId
}

function supplierLabel(supplierId?: string): string {
  if (!supplierId) return '不限供应商'
  return supplierOptions.value.find((item: Supplier) => item.id === supplierId)?.supplierName || supplierId
}

function getList() {
  loading.value = true
  listBaseline(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function loadOptions() {
  listMaterialOptions().then((res) => {
    materialOptions.value = res.data || []
  })
  listMaterialCategoryOptions().then((res) => {
    categoryOptions.value = res.data || []
  })
  listSupplierOptions().then((res) => {
    supplierOptions.value = res.data || []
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

function handleEdit(row: QcBaseline) {
  formDialogRef.value.open(row.id)
}

function handleDelete(row: QcBaseline) {
  proxy.$modal
    .confirm(`是否确认删除检验标准「${row.baselineCode} ${row.baselineName}」？`)
    .then(() => {
      return delBaseline(row.id!)
    })
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

loadOptions()
getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="82px">
      <el-form-item label="标准编码" prop="baselineCode">
        <el-input v-model="query.baselineCode" placeholder="请输入标准编码" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="标准名称" prop="baselineName">
        <el-input v-model="query.baselineName" placeholder="请输入标准名称" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="检验类型" prop="inspType">
        <el-select v-model="query.inspType" placeholder="全部类型" clearable style="width: 140px">
          <el-option v-for="item in qc_insp_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 120px">
          <el-option v-for="item in STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['quality:baseline:add']">新增</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleEdit">
      <el-table-column label="标准编码" prop="baselineCode" width="150" />
      <el-table-column label="标准名称" prop="baselineName" min-width="160" show-overflow-tooltip />
      <el-table-column label="分类" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="qc_insp_type" :value="scope.row.inspType" />
        </template>
      </el-table-column>
      <el-table-column label="适用物料" min-width="170" show-overflow-tooltip>
        <template #default="scope">{{ materialLabel(scope.row) }}</template>
      </el-table-column>
      <el-table-column label="物料分类" width="120" show-overflow-tooltip>
        <template #default="scope">{{ categoryLabel(scope.row.categoryId) }}</template>
      </el-table-column>
      <el-table-column label="供应商" min-width="140" show-overflow-tooltip>
        <template #default="scope">{{ supplierLabel(scope.row.supplierId) }}</template>
      </el-table-column>
      <el-table-column label="版本" prop="version" width="80" align="center" />
      <el-table-column label="抽样方案" width="120" align="center">
        <template #default="scope">
          <dict-tag :options="qc_sampling_plan" :value="scope.row.samplingPlan" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="80" align="center">
        <template #default="scope">
          <el-tag :type="statusTag(scope.row.status)" size="small">{{ statusLabel(scope.row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="生效 / 失效" width="190" align="center">
        <template #default="scope">{{ scope.row.effectiveDate || '-' }} ~ {{ scope.row.expiryDate || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="150" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="Edit" @click="handleEdit(scope.row)" v-hasPermi="['quality:baseline:edit']">修改</el-button>
          <el-button link type="danger" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['quality:baseline:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <BaselineFormDialog ref="formDialogRef" @success="getList" />
  </div>
</template>
