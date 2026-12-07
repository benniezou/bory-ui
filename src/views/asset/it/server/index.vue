<template>
  <div class="app-container">
    <!-- 检索栏 -->
    <el-form ref="queryRef" :model="queryParams" :inline="true" v-show="showSearch" label-width="68px">
      <el-form-item label="关键字" prop="keyword">
        <el-input
          v-model="queryParams.keyword"
          placeholder="资产编号/名称/主机名/机柜号"
          clearable
          style="width: 240px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- 操作工具条 -->
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" v-hasPermi="['asset:it:import']" @click="handleImport">
          引入服务器
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <!-- 服务器档案列表 -->
    <el-table v-loading="loading" :data="archiveList">
      <el-table-column prop="assetCode" label="资产编号" width="150">
        <template #default="{ row }"><span class="mono-text">{{ row.assetCode }}</span></template>
      </el-table-column>
      <el-table-column prop="assetName" label="资产名称" min-width="140" show-overflow-tooltip />
      <el-table-column prop="hostname" label="主机名/FQDN" width="150" show-overflow-tooltip />
      <el-table-column prop="cabinetNo" label="机柜号" width="90" align="center" />
      <el-table-column label="U位" width="80" align="center">
        <template #default="{ row }">{{ uPositionLabel(row) }}</template>
      </el-table-column>
      <el-table-column label="环境" width="80" align="center">
        <template #default="{ row }">{{ envLabel(row.envType) }}</template>
      </el-table-column>
      <el-table-column label="重要性" width="80" align="center">
        <template #default="{ row }">{{ criticalityLabel(row.criticalityLevel) }}</template>
      </el-table-column>
      <el-table-column prop="businessSystem" label="承载业务" min-width="130" show-overflow-tooltip />
      <el-table-column prop="saOwnerName" label="系统管理员" width="100" align="center" />
      <el-table-column prop="businessIp" label="业务IP" width="130" />
      <el-table-column label="资料状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag v-if="isDraft(row)" type="warning" size="small">待完善</el-tag>
          <el-tag v-else type="success" size="small">已完善</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="110" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" icon="Edit" v-hasPermi="['asset:it:edit']" @click="handleEdit(row)">
            编辑档案
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      :total="total"
      v-model:page="queryParams.pageNum"
      v-model:limit="queryParams.pageSize"
      @pagination="getList"
    />

    <it-import-dialog v-model="importVisible" it-type="SERVER" title="引入服务器档案" @imported="getList" />

    <!-- 编辑抽屉：复用 IT 扩展面板（默认定位服务器扩展子页） -->
    <el-drawer v-model="editVisible" title="服务器档案" size="920px" append-to-body destroy-on-close>
      <ItExtensionPanel
        v-if="currentAsset"
        :asset-info="currentAsset"
        default-tab="server"
        :only-tabs="['server']"
        @updated="getList"
      />
    </el-drawer>
  </div>
</template>

<script setup name="ItServerArchive" lang="ts">
/**
 * 服务器档案（IT 资产管理 → 服务器档案）
 *
 * 引入式维护：与设备档案一致，从资产台账按「服务器」大类引入（未报废、未引入），
 * 引入即创建草稿行（主机名以资产名称占位、U位默认 1-2），行内「编辑档案」复用 IT 扩展面板补全。
 */
import { onMounted, reactive, ref } from 'vue'
import type { FormInstance } from 'element-plus'
import { listItServers } from '@/api/asset/itArchive'
import type { ItArchiveQuery, ItArchiveServer } from '@/types/api/asset/itArchive'
import type { AssetInfo } from '@/types/api/asset/info'
import ItImportDialog from '../components/ItImportDialog.vue'
import ItExtensionPanel from '@/views/asset/info/components/ItExtensionPanel.vue'

const loading = ref(false)
const showSearch = ref(true)
const archiveList = ref<ItArchiveServer[]>([])
const total = ref(0)
const queryRef = ref<FormInstance>()

const queryParams = reactive<ItArchiveQuery>({
  pageNum: 1,
  pageSize: 10,
  keyword: ''
})

/** 环境属性字典（与 08 DDL env_type 枚举一致） */
const ENV_LABELS: Record<string, string> = {
  PROD: '生产',
  STAGE: '预发',
  TEST: '测试',
  DEV: '开发',
  DR: '灾备'
}
/** 重要性等级字典（与 08 DDL criticality_level 枚举一致） */
const CRITICALITY_LABELS: Record<string, string> = {
  TIER1: '一级',
  TIER2: '二级',
  TIER3: '三级',
  TIER4: '四级'
}

function envLabel(value?: string) {
  return value ? ENV_LABELS[value] || value : '-'
}
function criticalityLabel(value?: string) {
  return value ? CRITICALITY_LABELS[value] || value : '-'
}
function uPositionLabel(row: ItArchiveServer) {
  return row.startU == null ? '-' : `${row.startU}-${row.endU ?? row.startU}U`
}
/** 草稿判定：机柜号/承载业务/系统管理员任一为空即待完善（与 08 DDL 必填项一致） */
function isDraft(row: ItArchiveServer) {
  return !row.cabinetNo || !row.businessSystem || !row.saOwnerName
}

function getList() {
  loading.value = true
  listItServers(queryParams)
    .then((res) => {
      archiveList.value = res.rows ?? []
      total.value = res.total ?? 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  queryParams.pageNum = 1
  getList()
}

function resetQuery() {
  queryRef.value?.resetFields()
  handleQuery()
}

// ---------- 引入 ----------
const importVisible = ref(false)
function handleImport() {
  importVisible.value = true
}

// ---------- 编辑档案（复用 IT 扩展面板） ----------
const editVisible = ref(false)
const currentAsset = ref<AssetInfo>()
function handleEdit(row: ItArchiveServer) {
  // 面板仅读取主档摘要字段；完整主档由资产台账维护，这里组装展示所需的摘要对象
  currentAsset.value = {
    id: row.assetId,
    assetCode: row.assetCode,
    assetName: row.assetName,
    assetStatus: row.assetStatus,
    brand: row.brand,
    specModel: row.specModel,
    serialNo: row.serialNo,
    deptName: row.deptName,
    custodianName: row.custodianName,
    siteName: row.siteName
  } as unknown as AssetInfo
  editVisible.value = true
}

onMounted(getList)
</script>

<style scoped>
.mono-text {
  font-family: Consolas, monospace;
  font-weight: 600;
  color: #1f5ca8;
}
</style>
