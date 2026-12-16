<script setup lang="ts" name="OutsourceWarehouse">
/**
 * 外协仓配置
 *
 * - 供应商与 WAREHOUSE 地点一对一绑定；唯一性由服务端唯一键兜底
 * - 停用仅把 status 改为 DISABLED，不删除映射；存在在途订单时服务端拒绝
 */
import type { OsOutsideWarehouse } from '@/types/api/pmc/outsource/support/warehouse'
import type { Supplier } from '@/types/api/erp/supplier/info'
import { listOutsideWarehouse, updateOutsideWarehouse } from '@/api/pmc/outsource/support/warehouse'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import OutsideWarehouseDialog from './components/OutsideWarehouseDialog.vue'

const { proxy } = getCurrentInstance()

const statusOptions = [
  { label: '启用', value: 'ENABLED' },
  { label: '停用', value: 'DISABLED' },
]

const list = ref<OsOutsideWarehouse[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const supplierOptions = ref<Supplier[]>([])
const dialogRef = ref()

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  supplierId: undefined as string | undefined,
  warehouseName: undefined as string | undefined,
  status: undefined as string | undefined,
})

function buildQuery(): Record<string, any> {
  return {
    pageNum: query.pageNum,
    pageSize: query.pageSize,
    supplierId: query.supplierId,
    warehouseName: query.warehouseName,
    status: query.status,
  }
}

function getList() {
  loading.value = true
  listOutsideWarehouse(buildQuery())
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function loadSuppliers() {
  if (supplierOptions.value.length) return
  listSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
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
  dialogRef.value.open()
}

function handleUpdate(row: OsOutsideWarehouse) {
  dialogRef.value.open(row)
}

function statusText(status?: string): string {
  return status === 'ENABLED' ? '启用' : status === 'DISABLED' ? '停用' : '-'
}

function statusTagType(status?: string): string {
  return status === 'ENABLED' ? 'success' : 'info'
}

/** 停用/启用仅切换 status；绑定信息原样回传，避免触发换绑 */
function handleToggleStatus(row: OsOutsideWarehouse) {
  const target = row.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
  const action = target === 'DISABLED' ? '停用' : '启用'
  proxy.$modal
    .confirm(`是否${action}供应商「${row.supplierName || ''}」的外协仓映射？停用仅在新建订单时不可选，历史单据不受影响。`)
    .then(() =>
      updateOutsideWarehouse(row.id!, {
        supplierId: row.supplierId || '',
        warehouseSiteId: row.warehouseSiteId || '',
        status: target,
        remark: row.remark,
      }),
    )
    .then(() => {
      proxy.$modal.msgSuccess(`已${action}`)
      getList()
    })
    .catch(() => {})
}

loadSuppliers()
getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="70px">
      <el-form-item label="供应商" prop="supplierId">
        <el-select v-model="query.supplierId" placeholder="全部供应商" clearable filterable style="width: 200px">
          <el-option v-for="item in supplierOptions" :key="item.id" :label="item.supplierName || ''" :value="item.id!" />
        </el-select>
      </el-form-item>
      <el-form-item label="仓库名称" prop="warehouseName">
        <el-input v-model="query.warehouseName" placeholder="仓库名称" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 120px">
          <el-option v-for="item in statusOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['outsource:warehouse:add']">新增</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list">
      <el-table-column label="供应商" min-width="200" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.supplierName || '-' }}</template>
      </el-table-column>
      <el-table-column label="外协仓地点" min-width="200" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.warehouseName || '-' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <el-tag :type="statusTagType(scope.row.status)" size="small">{{ statusText(scope.row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="备注" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.remark || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="180" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['outsource:warehouse:edit']">
            修改
          </el-button>
          <el-button
            link
            :type="scope.row.status === 'ENABLED' ? 'danger' : 'success'"
            :icon="scope.row.status === 'ENABLED' ? 'CircleClose' : 'CircleCheck'"
            @click="handleToggleStatus(scope.row)"
            v-hasPermi="['outsource:warehouse:edit']"
          >
            {{ scope.row.status === 'ENABLED' ? '停用' : '启用' }}
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <OutsideWarehouseDialog ref="dialogRef" @success="getList" />
  </div>
</template>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}
</style>
