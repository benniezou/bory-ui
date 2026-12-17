<script setup lang="ts" name="AssetScrap">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
/**
 * 资产报废记录
 *
 * - 报废办理走 ScrapDialog；报废后资产进入 SCRAPPED 终态
 * - 列表保留报废时净值快照与残值收入，供财务对账
 */
import type { AssetScrapQuery, AssetScrapRecord } from '@/types/api/gad/asset/base/scrap'
import { getScrap, listScrap } from '@/api/gad/asset/base/scrap'
import ScrapDialog from './components/ScrapDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_asset_scrap_approval } = useDict('erp_asset_scrap_approval')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<AssetScrapRecord[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])
const dialogRef = ref()
const detailVisible = ref(false)
const detail = ref<AssetScrapRecord>({})

const query = reactive<AssetScrapQuery>({
  pageNum: 1,
  pageSize: 10,
  scrapNo: undefined,
  assetCode: undefined,
  approvalStatus: undefined,
})

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
}

function getList() {
  loading.value = true
  listScrap(proxy?.addDateRange({ ...query }, dateRange.value))
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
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
  dateRange.value = []
  proxy?.resetForm('queryRef')
  handleQuery()
}

function handleAdd() {
  dialogRef.value.open()
}

function handleDetail(row: AssetScrapRecord) {
  getScrap(row.id!).then((res) => {
    detail.value = res.data || row
    detailVisible.value = true
  })
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form v-show="showSearch" ref="queryRef" :model="query" :inline="true" label-width="82px">
      <el-form-item label="报废单号" prop="scrapNo">
        <el-input v-model="query.scrapNo" placeholder="请输入报废单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="资产编号" prop="assetCode">
        <el-input v-model="query.assetCode" placeholder="请输入资产编号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="审批状态" prop="approvalStatus">
        <el-select v-model="query.approvalStatus" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_asset_scrap_approval" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="办理日期">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="-"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 240px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Delete" @click="handleAdd" v-hasPermi="['asset:scrap:add']">办理报废</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list">
      <el-table-column label="报废单号" prop="scrapNo" width="170" />
      <el-table-column label="资产编号" prop="assetCode" width="150" />
      <el-table-column label="资产名称" prop="assetName" min-width="160" show-overflow-tooltip />
      <el-table-column label="报废日期" prop="scrapDate" width="120" align="center" />
      <el-table-column label="报废原因" prop="scrapReason" min-width="200" show-overflow-tooltip />
      <el-table-column label="报废时净值" width="130" align="right">
        <template #default="scope">{{ money(scope.row.netValueAtScrap) }}</template>
      </el-table-column>
      <el-table-column label="残值收入" width="120" align="right">
        <template #default="scope">{{ money(scope.row.salvageIncome) }}</template>
      </el-table-column>
      <el-table-column label="审批状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_asset_scrap_approval" :value="scope.row.approvalStatus" />
        </template>
      </el-table-column>
      <el-table-column label="操作人" prop="createBy" width="110"><template #default="{ row }"><GadRefLabel kind="person" :value="row.createBy" /></template></el-table-column>
      <el-table-column label="操作" align="center" width="90" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['asset:scrap:query']">
            详情
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      :total="total"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      @pagination="getList"
    />

    <ScrapDialog ref="dialogRef" @success="getList" />

    <el-dialog v-model="detailVisible" title="报废单详情" width="620px" append-to-body>
      <el-descriptions :column="2" border size="small">
        <el-descriptions-item label="报废单号">{{ detail.scrapNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="报废日期">{{ detail.scrapDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="资产编号">{{ detail.assetCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="资产名称">{{ detail.assetName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="报废时净值">{{ money(detail.netValueAtScrap) }}</el-descriptions-item>
        <el-descriptions-item label="残值收入">{{ money(detail.salvageIncome) }}</el-descriptions-item>
        <el-descriptions-item label="审批状态">
          <dict-tag :options="erp_asset_scrap_approval" :value="detail.approvalStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="操作人"><GadRefLabel kind="person" :value="detail.createBy" /></el-descriptions-item>
        <el-descriptions-item label="报废原因" :span="2">{{ detail.scrapReason || '-' }}</el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>
