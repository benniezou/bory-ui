<script setup lang="ts" name="AssetInfo">
/**
 * 资产台账
 *
 * - 顶部统计卡（总数/在用/维修中/净值合计）与列表并行刷新
 * - 资产分类筛选支持选中非末级节点（后端按分类路径包含全部下级），也支持筛选已停用的历史分类
 * - 建档/编辑走抽屉（扩展信息仅建档可维护），详情抽屉带业务时间线
 * - 报修/报废提供轻量 prompt 入口；完整报废表单见报废页
 * - 已报废资产仍可编辑（抽屉内仅备注可改），报修/报废入口置灰
 * - 删除仅对闲置、无折旧、无业务记录的资产开放（服务端二次守卫）
 * - 导入按资产编号匹配：留空自动发号，勾选覆盖可更新已有资产
 */
import { ElMessageBox } from 'element-plus'
import type { AssetInfo, AssetInfoQuery, AssetStats } from '@/types/api/gad/asset/base/info'
import type { SiteNode } from '@/types/api/gad/site'
import { delAsset, getAssetStats, listAsset } from '@/api/gad/asset/base/info'
import { getCategoryTree } from '@/api/gad/asset/base/category'
import type { AssetCategoryNode } from '@/types/api/gad/asset/base/category'
import { querySelectableSites } from '@/api/gad/site'
import { addRepair } from '@/api/gad/eam/maintenance/repair'
import { addScrap } from '@/api/gad/asset/base/scrap'
import ExcelImportDialog from '@/components/ExcelImportDialog/index.vue'
import AssetFormDrawer from './components/AssetFormDrawer.vue'
import AssetDetailDrawer from './components/AssetDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_asset_category, erp_asset_status, erp_asset_source_type } = useDict(
  'erp_asset_category',
  'erp_asset_status',
  'erp_asset_source_type',
)

const loading = ref(false)
const showSearch = ref(true)
const list = ref<AssetInfo[]>([])
const total = ref(0)
const siteOptions = ref<SiteNode[]>([])
const categoryOptions = ref<AssetCategoryNode[]>([])
const formDrawerRef = ref()
const detailDrawerRef = ref()
const importDialogRef = ref()

const stats = reactive<AssetStats>({
  totalCount: 0,
  inUseCount: 0,
  repairingCount: 0,
  netValueTotal: 0,
})

const query = reactive<AssetInfoQuery>({
  pageNum: 1,
  pageSize: 10,
  keyword: undefined,
  assetCategory: undefined,
  categoryId: undefined,
  assetStatus: undefined,
  acquisitionType: undefined,
  siteId: undefined,
})

/** 分类筛选树：包含停用分类，便于查询历史资产；非末级节点同样可选（含下级） */
const categoryTreeOptions = computed(() => toQueryOptions(categoryOptions.value))

function toQueryOptions(nodes: AssetCategoryNode[]): Record<string, any>[] {
  return nodes.map((node) => ({
    id: node.id,
    label: node.categoryCode + ' ' + node.categoryName,
    children: node.children && node.children.length > 0 ? toQueryOptions(node.children) : undefined,
  }))
}

const statCards = computed(() => [
  { label: '资产总数', value: String(stats.totalCount ?? 0), cls: 'is-primary' },
  { label: '在用资产', value: String(stats.inUseCount ?? 0), cls: 'is-success' },
  { label: '维修中', value: String(stats.repairingCount ?? 0), cls: 'is-warning' },
  { label: '净值合计', value: money(stats.netValueTotal), cls: 'is-info' },
])

function money(value?: number): string {
  return Number(value ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function getList() {
  loading.value = true
  listAsset(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function loadStats() {
  getAssetStats().then((res) => {
    if (res.data) Object.assign(stats, res.data)
  })
}

function loadSiteOptions() {
  querySelectableSites({ onlyEnabled: true }).then((res) => {
    siteOptions.value = res.data || []
  })
}

function loadCategoryOptions() {
  if (categoryOptions.value.length > 0) return
  getCategoryTree().then((res) => {
    categoryOptions.value = res.data || []
  })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy?.resetForm('queryRef')
  handleQuery()
}

function refreshAll() {
  getList()
  loadStats()
}

function handleAdd() {
  formDrawerRef.value.open()
}

function handleEdit(row: AssetInfo) {
  formDrawerRef.value.open(row.id)
}

function handleDetail(row: AssetInfo) {
  detailDrawerRef.value.open(row.id)
}

function handleRepair(row: AssetInfo) {
  ElMessageBox.prompt('请输入故障描述', `报修 - ${row.assetName || row.assetCode}`, {
    inputType: 'textarea',
    inputPlaceholder: '如：主轴异响、无法启动',
    inputValidator: (value: string) => (value && value.trim() ? true : '故障描述不能为空'),
  })
    .then(({ value }: { value: string }) =>
      addRepair({ assetId: row.id!, faultDesc: value.trim() }).then(() => {
        proxy?.$modal.msgSuccess('报修成功，资产已进入维修中')
        refreshAll()
      }),
    )
    .catch(() => {})
}

function handleScrap(row: AssetInfo) {
  ElMessageBox.prompt(
    `报废后资产进入终态且不可恢复。当前净值：${money(row.netValue)}，请输入报废原因`,
    `报废 - ${row.assetCode}`,
    {
      inputType: 'textarea',
      inputPlaceholder: '请输入报废原因',
      inputValidator: (value: string) => (value && value.trim() ? true : '报废原因不能为空'),
    },
  )
    .then(({ value }: { value: string }) =>
      addScrap({ assetId: row.id, scrapReason: value.trim() }).then(() => {
        proxy?.$modal.msgSuccess('报废成功')
        refreshAll()
      }),
    )
    .catch(() => {})
}

function handleDelete(row: AssetInfo) {
  proxy?.$modal
    .confirm(`是否确认删除资产「${row.assetCode} ${row.assetName}」？仅闲置、无折旧、无业务记录的资产可删除。`)
    .then(() => delAsset(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      refreshAll()
    })
    .catch(() => {})
}

function canOperate(row: AssetInfo): boolean {
  return row.assetStatus !== 'SCRAPPED'
}

getList()
loadStats()
loadSiteOptions()
loadCategoryOptions()
</script>

<template>
  <div class="app-container">
    <el-row :gutter="12" class="stat-row">
      <el-col v-for="card in statCards" :key="card.label" :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-label">{{ card.label }}</div>
          <div class="stat-value" :class="card.cls">{{ card.value }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-form v-show="showSearch" ref="queryRef" :model="query" :inline="true" label-width="82px">
      <el-form-item label="关键字" prop="keyword">
        <el-input
          v-model="query.keyword"
          placeholder="编号/名称/序列号"
          clearable
          style="width: 190px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="资产大类" prop="assetCategory">
        <el-select v-model="query.assetCategory" placeholder="全部大类" clearable style="width: 140px">
          <el-option v-for="item in erp_asset_category" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="资产分类" prop="categoryId">
        <el-tree-select
          v-model="query.categoryId"
          :data="categoryTreeOptions"
          :props="{ label: 'label', value: 'id', children: 'children' }"
          node-key="id"
          check-strictly
          filterable
          clearable
          placeholder="含下级分类"
          style="width: 200px"
        />
      </el-form-item>
      <el-form-item label="状态" prop="assetStatus">
        <el-select v-model="query.assetStatus" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_asset_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="取得方式" prop="acquisitionType">
        <el-select v-model="query.acquisitionType" placeholder="全部方式" clearable style="width: 130px">
          <el-option v-for="item in erp_asset_source_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="存放地点" prop="siteId">
        <el-tree-select
          v-model="query.siteId"
          :data="siteOptions"
          :props="{ label: 'siteName', value: 'id', children: 'children' }"
          node-key="id"
          check-strictly
          filterable
          clearable
          placeholder="全部地点"
          style="width: 180px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['asset:info:add']">建档</el-button>
        <el-button v-hasPermi="['asset:info:import']" plain icon="Upload" @click="importDialogRef?.open()">导入</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="refreshAll"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="资产编号" prop="assetCode" width="160" />
      <el-table-column label="资产名称" prop="assetName" min-width="170" show-overflow-tooltip />
      <el-table-column label="大类" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_asset_category" :value="scope.row.assetCategory" />
        </template>
      </el-table-column>
      <el-table-column label="取得方式" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_asset_source_type" :value="scope.row.acquisitionType" />
        </template>
      </el-table-column>
      <el-table-column label="资产分类" min-width="170" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.categoryName || scope.row.categoryCode || '-' }}</template>
      </el-table-column>
      <el-table-column label="规格型号" prop="specModel" width="140" show-overflow-tooltip />
      <el-table-column label="单位" prop="unit" width="80" align="center" />
      <el-table-column label="存放地点" prop="siteName" min-width="160" show-overflow-tooltip />
      <el-table-column label="使用部门" prop="deptName" width="130" show-overflow-tooltip />
      <el-table-column label="保管人" prop="custodianName" width="100" />
      <el-table-column label="原值" width="120" align="right">
        <template #default="scope">{{ money(scope.row.originalValue) }}</template>
      </el-table-column>
      <el-table-column label="累计折旧" width="120" align="right">
        <template #default="scope">{{ money(scope.row.accumulatedDepreciation) }}</template>
      </el-table-column>
      <el-table-column label="净值" width="120" align="right">
        <template #default="scope">{{ money(scope.row.netValue) }}</template>
      </el-table-column>
      <el-table-column label="是否到期" width="100" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.depreciationExpired === true" type="danger" size="small">已到期</el-tag>
          <el-tag v-else-if="scope.row.depreciationExpired === false" type="success" size="small">未到期</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_asset_status" :value="scope.row.assetStatus" />
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="240" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['asset:info:query']">
            详情
          </el-button>
          <el-button
            link
            type="primary"
            icon="Edit"
            @click="handleEdit(scope.row)"
            v-hasPermi="['asset:info:edit']"
          >
            编辑
          </el-button>
          <el-button
            link
            type="warning"
            icon="Tools"
            :disabled="!canOperate(scope.row)"
            @click="handleRepair(scope.row)"
            v-hasPermi="['eam:repair:add']"
          >
            报修
          </el-button>
          <el-button
            link
            type="danger"
            icon="Delete"
            :disabled="!canOperate(scope.row)"
            @click="handleScrap(scope.row)"
            v-hasPermi="['asset:scrap:add']"
          >
            报废
          </el-button>
          <el-button link type="danger" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['asset:info:remove']">
            删除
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

    <AssetFormDrawer ref="formDrawerRef" @success="refreshAll" />
    <AssetDetailDrawer ref="detailDrawerRef" />

    <!-- 导入：按资产编号新增或覆盖更新，逐行事务，结果以汇总弹窗返回 -->
    <excel-import-dialog
      ref="importDialogRef"
      title="资产台账导入"
      action="/asset/info/importData"
      template-action="/asset/info/importTemplate"
      template-file-name="asset_info_import"
      update-support-label="是否更新已存在的资产（按资产编号匹配）"
      @success="refreshAll"
    />
  </div>
</template>

<style scoped>
.stat-row {
  margin-bottom: 12px;
}
.stat-card {
  text-align: center;
}
.stat-card :deep(.el-card__body) {
  padding: 14px 16px;
}
.stat-label {
  color: #909399;
  font-size: 13px;
}
.stat-value {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 600;
  line-height: 1.2;
}
.stat-value.is-primary {
  color: #409eff;
}
.stat-value.is-success {
  color: #67c23a;
}
.stat-value.is-warning {
  color: #e6a23c;
}
.stat-value.is-info {
  color: #606266;
}
</style>
