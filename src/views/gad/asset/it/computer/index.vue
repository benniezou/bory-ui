<template>
  <div class="app-container">
    <!-- 检索栏 -->
    <el-form ref="queryRef" :model="queryParams" :inline="true" v-show="showSearch" label-width="68px">
      <el-form-item label="关键字" prop="keyword">
        <el-input
          v-model="queryParams.keyword"
          placeholder="资产编号/名称/主机名/IP"
          clearable
          style="width: 220px"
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
          引入电脑
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <!-- 电脑档案列表 -->
    <el-table v-loading="loading" :data="archiveList">
      <el-table-column prop="assetCode" label="资产编号" width="150">
        <template #default="{ row }"><span class="mono-text">{{ row.assetCode }}</span></template>
      </el-table-column>
      <el-table-column prop="assetName" label="资产名称" min-width="150" show-overflow-tooltip />
      <el-table-column prop="hostname" label="主机名" width="130" show-overflow-tooltip />
      <el-table-column label="电脑类型" width="100" align="center">
        <template #default="{ row }">{{ computerTypeLabel(row.computerType) }}</template>
      </el-table-column>
      <el-table-column prop="cpuModel" label="CPU型号" width="130" show-overflow-tooltip />
      <el-table-column prop="memoryGb" label="内存(GB)" width="90" align="right" />
      <el-table-column prop="ipAddress" label="IP地址" width="130" />
      <el-table-column prop="osVersion" label="操作系统" width="130" show-overflow-tooltip />
      <el-table-column prop="deptName" label="使用部门" width="110" show-overflow-tooltip />
      <el-table-column prop="custodianName" label="保管人" width="90" align="center" />
      <el-table-column label="资料状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag v-if="!row.cpuModel" type="warning" size="small">待完善</el-tag>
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

    <it-import-dialog v-model="importVisible" it-type="COMPUTER" title="引入电脑档案" @imported="getList" />

    <!-- 编辑抽屉：复用 IT 扩展面板（默认定位电脑扩展子页） -->
    <el-drawer v-model="editVisible" title="电脑档案" size="920px" append-to-body destroy-on-close>
      <ItExtensionPanel
        v-if="currentAsset"
        :asset-info="currentAsset"
        default-tab="computer"
        :only-tabs="['computer']"
        @updated="getList"
      />
    </el-drawer>
  </div>
</template>

<script setup name="ItComputerArchive" lang="ts">
/**
 * 电脑档案（IT 资产管理 → 电脑档案）
 *
 * 引入式维护：与设备档案一致，从资产台账按「电脑设备」大类引入（未报废、未引入），
 * 引入即创建草稿行（主机名以资产名称占位），行内「编辑档案」复用 IT 扩展面板补全详细信息。
 */
import { onMounted, reactive, ref } from 'vue'
import type { FormInstance } from 'element-plus'
import { listItComputers } from '@/api/gad/asset/it/archive'
import type { ItArchiveComputer, ItArchiveQuery } from '@/types/api/gad/asset/it/archive'
import type { AssetInfo } from '@/types/api/gad/asset/base/info'
import ItImportDialog from '../components/ItImportDialog.vue'
import ItExtensionPanel from '@/views/gad/asset/base/info/components/ItExtensionPanel.vue'

const loading = ref(false)
const showSearch = ref(true)
const archiveList = ref<ItArchiveComputer[]>([])
const total = ref(0)
const queryRef = ref<FormInstance>()

const queryParams = reactive<ItArchiveQuery>({
  pageNum: 1,
  pageSize: 10,
  keyword: ''
})

/** 电脑类型字典（与 08 DDL computer_type 枚举一致） */
const COMPUTER_TYPE_LABELS: Record<string, string> = {
  DESKTOP: '台式机',
  AIO: '一体机',
  WORKSTATION: '工作站',
  MINI_PC: '迷你主机'
}
function computerTypeLabel(value?: string) {
  return value ? COMPUTER_TYPE_LABELS[value] || value : '-'
}

function getList() {
  loading.value = true
  listItComputers(queryParams)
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
function handleEdit(row: ItArchiveComputer) {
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
