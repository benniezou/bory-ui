<script setup lang="ts" name="AssetChange">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
/**
 * 资产变更记录
 *
 * - 变更登记走 ChangeFormDialog，变更前/后快照由服务端从数据库当前值回填
 * - 列表按单号/资产编号/类型/登记日期筛选，保留前后归属对照
 */
import type { AssetChangeQuery, AssetChangeRecord } from '@/types/api/gad/asset/base/change'
import { getChange, listChange } from '@/api/gad/asset/base/change'
import ChangeFormDialog from './components/ChangeFormDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_asset_change_type } = useDict('erp_asset_change_type')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<AssetChangeRecord[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])
const detailVisible = ref(false)
const detail = ref<AssetChangeRecord>({})
const formDialogRef = ref()

const query = reactive<AssetChangeQuery>({
  pageNum: 1,
  pageSize: 10,
  changeNo: undefined,
  assetCode: undefined,
  changeType: undefined,
})

function getList() {
  loading.value = true
  listChange(proxy?.addDateRange({ ...query }, dateRange.value))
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
  formDialogRef.value.open()
}

function handleDetail(row: AssetChangeRecord) {
  getChange(row.id!).then((res) => {
    detail.value = res.data || row
    detailVisible.value = true
  })
}

function changeText(before?: string, after?: string): string {
  if (!before && !after) return '-'
  return `${before || '-'} → ${after || '-'}`
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form v-show="showSearch" ref="queryRef" :model="query" :inline="true" label-width="82px">
      <el-form-item label="变更单号" prop="changeNo">
        <el-input v-model="query.changeNo" placeholder="请输入变更单号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="资产编号" prop="assetCode">
        <el-input v-model="query.assetCode" placeholder="请输入资产编号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="变更类型" prop="changeType">
        <el-select v-model="query.changeType" placeholder="全部类型" clearable style="width: 140px">
          <el-option v-for="item in erp_asset_change_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="登记日期">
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
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['asset:change:add']">变更登记</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list">
      <el-table-column label="变更单号" prop="changeNo" width="170" />
      <el-table-column label="资产编号" prop="assetCode" width="150" />
      <el-table-column label="资产名称" prop="assetName" min-width="150" show-overflow-tooltip />
      <el-table-column label="变更类型" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_asset_change_type" :value="scope.row.changeType" />
        </template>
      </el-table-column>
      <el-table-column label="部门变化" min-width="200" show-overflow-tooltip>
        <template #default="scope">{{ changeText(scope.row.beforeDeptName, scope.row.afterDeptName) }}</template>
      </el-table-column>
      <el-table-column label="保管人变化" min-width="150" show-overflow-tooltip>
        <template #default="scope">{{ changeText(scope.row.beforeCustodianName, scope.row.afterCustodianName) }}</template>
      </el-table-column>
      <el-table-column label="地点变化" min-width="240" show-overflow-tooltip>
        <template #default="scope">{{ changeText(scope.row.beforeSiteName, scope.row.afterSiteName) }}</template>
      </el-table-column>
      <el-table-column label="变更原因" prop="changeReason" min-width="140" show-overflow-tooltip />
      <el-table-column label="登记时间" prop="gmtCreate" width="170" />
      <el-table-column label="操作" align="center" width="90" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['asset:change:query']">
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

    <ChangeFormDialog ref="formDialogRef" @success="getList" />

    <el-dialog v-model="detailVisible" title="变更单详情" width="680px" append-to-body>
      <el-descriptions :column="2" border size="small">
        <el-descriptions-item label="变更单号">{{ detail.changeNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="变更类型">
          <dict-tag :options="erp_asset_change_type" :value="detail.changeType" />
        </el-descriptions-item>
        <el-descriptions-item label="资产编号">{{ detail.assetCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="资产名称">{{ detail.assetName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="变更前部门">{{ detail.beforeDeptName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="变更后部门">{{ detail.afterDeptName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="变更前保管人">{{ detail.beforeCustodianName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="变更后保管人">{{ detail.afterCustodianName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="变更前地点">{{ detail.beforeSiteName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="变更后地点">{{ detail.afterSiteName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="变更原因" :span="2">{{ detail.changeReason || '-' }}</el-descriptions-item>
        <el-descriptions-item label="登记时间">{{ detail.gmtCreate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="操作人"><GadRefLabel kind="person" :value="detail.createBy" /></el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>
