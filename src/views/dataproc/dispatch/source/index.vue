<template>
   <div class="app-container">
      <!-- ==================== 数据源列表 ==================== -->
      <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
         <el-form-item label="数据源编码" prop="code">
            <el-input v-model="query.code" placeholder="请输入数据源编码" clearable style="width: 200px" @keyup.enter="handleQuery" />
         </el-form-item>
         <el-form-item label="数据源名称" prop="name">
            <el-input v-model="query.name" placeholder="请输入数据源名称" clearable style="width: 200px" @keyup.enter="handleQuery" />
         </el-form-item>
         <el-form-item label="分类" prop="sourceCategory">
            <el-select v-model="query.sourceCategory" placeholder="数据源分类" clearable style="width: 150px">
               <el-option v-for="item in sourceCategoryOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
         </el-form-item>
         <el-form-item label="数据库类型" prop="dbType">
            <el-select v-model="query.dbType" placeholder="数据库类型" clearable style="width: 150px">
               <el-option v-for="item in dbTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
         </el-form-item>
         <el-form-item>
            <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetQuery">重置</el-button>
         </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
         <el-col :span="1.5">
            <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['dispatch:source:add']">新增</el-button>
         </el-col>
         <el-col :span="1.5">
            <el-button type="success" plain icon="Edit" :disabled="single" @click="handleUpdate" v-hasPermi="['dispatch:source:edit']">修改</el-button>
         </el-col>
         <el-col :span="1.5">
            <el-button type="danger" plain icon="Delete" :disabled="multiple" @click="handleDelete" v-hasPermi="['dispatch:source:remove']">删除</el-button>
         </el-col>
         <el-col :span="1.5">
            <el-button type="warning" plain icon="Download" @click="handleExport" v-hasPermi="['dispatch:source:export']">导出</el-button>
         </el-col>
         <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
      </el-row>

      <el-table v-loading="loading" :data="list" @selection-change="handleSelectionChange">
         <el-table-column type="selection" width="55" align="center" />
         <el-table-column label="数据源编码" align="center" prop="code" :show-overflow-tooltip="true" />
         <el-table-column label="数据源名称" align="center" prop="name" :show-overflow-tooltip="true" />
         <el-table-column label="分类" align="center" prop="sourceCategory" width="80" />
         <el-table-column label="数据库类型" align="center" prop="dbType" width="110" />
         <el-table-column label="连接信息" align="center" width="220">
            <template #default="scope">{{ formatConnection(scope.row) }}</template>
         </el-table-column>
         <el-table-column label="状态" align="center" prop="status" width="70">
            <template #default="scope">
               <el-tag :type="statusTagType(scope.row.status)">{{ statusLabel(scope.row.status) }}</el-tag>
            </template>
         </el-table-column>
         <el-table-column label="创建时间" align="center" prop="gmtCreate" width="160" />
         <el-table-column label="操作" align="center" width="200" class-name="small-padding fixed-width">
            <template #default="scope">
               <el-button link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['dispatch:source:edit']">修改</el-button>
               <el-button link type="primary" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['dispatch:source:remove']">删除</el-button>
            </template>
         </el-table-column>
      </el-table>

      <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

      <!-- ==================== 数据源对话框 ==================== -->
      <SourceDialog ref="sourceDialogRef" @success="getList" />
   </div>
</template>

<script setup lang="ts" name="DispatchSource">
/**
 * 数据管理 - 数据源列表（增删改查 + 测试连接）
 *   index.vue（本页）     — 数据源列表
 *   sourceDialog.vue      — 数据源新增/编辑对话框
 *   shared.ts             — 共享常量与工具函数
 */
import type { DispatchSource, SourceQueryParams } from '@/types/api/dataproc/dispatch/source'
import { listSource, delSource } from '@/api/dataproc/dispatch/source'
import { sourceCategoryOptions, dbTypeOptions, statusTagType, statusLabel, formatConnection } from './shared'
import SourceDialog from './sourceDialog.vue'

const { proxy } = getCurrentInstance()

/* ========== 数据源列表 ========== */
const list = ref<DispatchSource[]>([])
const loading = ref(false)
const showSearch = ref(true)
const ids = ref<number[]>([])
const single = ref(true)
const multiple = ref(true)
const total = ref(0)

const query = reactive({
   pageNum: 1, pageSize: 10,
   code: undefined, name: undefined,
   sourceCategory: undefined, dbType: undefined, status: undefined
} as SourceQueryParams)

const sourceDialogRef = ref()

/** 查询列表 */
function getList() {
   loading.value = true
   listSource(query).then(res => {
      list.value = res.rows
      total.value = res.total
      loading.value = false
   })
}
function handleQuery() { query.pageNum = 1; getList() }
function resetQuery() { proxy.resetForm('queryRef'); handleQuery() }
function handleSelectionChange(sel: DispatchSource[]) {
   ids.value = sel.map(i => i.id!)
   single.value = sel.length !== 1
   multiple.value = !sel.length
}

/* ========== 数据源 CRUD ========== */
function handleAdd() { sourceDialogRef.value.open() }
function handleUpdate(row?: DispatchSource) {
   sourceDialogRef.value.open(row || list.value.find((i: DispatchSource) => i.id === ids.value[0]))
}
function handleDelete(row?: DispatchSource) {
   const delIds = row?.id || ids.value
   proxy.$modal.confirm('是否确认删除选中的数据源？').then(() => {
      return delSource(delIds)
   }).then(() => {
      getList()
      proxy.$modal.msgSuccess('删除成功')
   }).catch(() => {})
}
function handleExport() {
   proxy.download('di/source/export', { ...query }, `source_${Date.now()}.xlsx`)
}

/* ========== 初始化 ========== */
getList()
</script>
