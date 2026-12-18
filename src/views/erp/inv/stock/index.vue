<script setup lang="ts" name="InvStock">
/**
 * 即时库存台账
 *
 * - 查询维度与 inv_balance 六维键一致：物料 / 仓库 / 库区 / 库位 / 批次 / 库存状态
 * - 库区跟随仓库、库位跟随库区级联清空，避免跨层级残留过滤条件
 * - 详情抽屉展示余额、批次档案与该行库存流水（后端只取最近 200 条）
 * - 预占管理：行内按余额行建立/释放预占，顶部入口为全局预占查询
 */
import type { InventoryBalance, StockQueryParams } from '@/types/api/erp/inv/stock/stock'
import { pageStock } from '@/api/erp/inv/stock/stock'
import StockDetailDrawer from './StockDetailDrawer.vue'
import StockReservationDialog from './StockReservationDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_inv_stock_status } = useDict('erp_inv_stock_status')

const list = ref<InventoryBalance[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  materialCode: undefined,
  materialName: undefined,
  warehouseSiteId: undefined,
  zoneSiteId: undefined,
  locationSiteId: undefined,
  lotNo: undefined,
  stockStatus: undefined,
  onlyInStock: true,
} as StockQueryParams)

const detailDrawerRef = ref()
const reservationDialogRef = ref()

/** 数量统一保留三位小数展示 */
function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

/** 仓库变化：下级库区/库位条件一并清空 */
function handleWarehouseChange() {
  query.zoneSiteId = undefined
  query.locationSiteId = undefined
}

/** 库区变化：库位条件清空 */
function handleZoneChange() {
  query.locationSiteId = undefined
}

function getList() {
  loading.value = true
  pageStock(query)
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

function handleDetail(row: InventoryBalance) {
  detailDrawerRef.value.open(row.id)
}

/** 按行建立/查看预占 */
function handleReservation(row: InventoryBalance) {
  reservationDialogRef.value.open(row)
}

/** 全局预占管理（不绑定余额行，仅查询与释放） */
function handleReservationManage() {
  reservationDialogRef.value.open()
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="物料编码" prop="materialCode">
        <el-input v-model="query.materialCode" placeholder="请输入物料编码" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="物料名称" prop="materialName">
        <el-input v-model="query.materialName" placeholder="请输入物料名称" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="仓库" prop="warehouseSiteId">
        <div style="width: 200px">
          <site-selector v-model="query.warehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="全部仓库" @change="handleWarehouseChange" />
        </div>
      </el-form-item>
      <el-form-item label="库区" prop="zoneSiteId">
        <div style="width: 200px">
          <site-selector v-model="query.zoneSiteId" domain-code="WAREHOUSE" usage-code="ZONE" :parent-id="query.warehouseSiteId" placeholder="全部库区" @change="handleZoneChange" />
        </div>
      </el-form-item>
      <el-form-item label="库位" prop="locationSiteId">
        <div style="width: 200px">
          <site-selector v-model="query.locationSiteId" domain-code="WAREHOUSE" usage-code="BIN" :parent-id="query.zoneSiteId" placeholder="全部库位" />
        </div>
      </el-form-item>
      <el-form-item label="批次号" prop="lotNo">
        <el-input v-model="query.lotNo" placeholder="请输入批次号" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="库存状态" prop="stockStatus">
        <el-select v-model="query.stockStatus" placeholder="全部状态" clearable style="width: 140px">
          <el-option v-for="item in erp_inv_stock_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="仅看有货" prop="onlyInStock">
        <el-checkbox v-model="query.onlyInStock" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Lock" @click="handleReservationManage" v-hasPermi="['inventory:reservation:list']">预占管理</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="物料编码" prop="materialCode" width="150" show-overflow-tooltip />
      <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
      <el-table-column label="规格型号" prop="specModel" min-width="120" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.specModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="仓库" prop="warehouseName" width="120" show-overflow-tooltip />
      <el-table-column label="库区" prop="zoneName" width="120" show-overflow-tooltip />
      <el-table-column label="库位" width="130" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.locationCode || scope.row.locationName || '-' }}</template>
      </el-table-column>
      <el-table-column label="批次号" width="140" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.lotNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="库存状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_stock_status" :value="scope.row.stockStatus" />
        </template>
      </el-table-column>
      <el-table-column label="在库数量" width="110" align="right">
        <template #default="scope">{{ fmt(scope.row.onHandQty) }}</template>
      </el-table-column>
      <el-table-column label="可用数量" width="110" align="right">
        <template #default="scope">{{ fmt(scope.row.availableQty) }}</template>
      </el-table-column>
      <el-table-column label="基本单位" prop="baseUom" width="90" align="center" />
      <el-table-column label="操作" align="center" width="150" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['inventory:stock:list']">详情</el-button>
          <el-button link type="warning" icon="Lock" @click="handleReservation(scope.row)" v-hasPermi="['inventory:reservation:list']">预占</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <StockDetailDrawer ref="detailDrawerRef" />
    <StockReservationDialog ref="reservationDialogRef" @refresh="getList" />
  </div>
</template>
