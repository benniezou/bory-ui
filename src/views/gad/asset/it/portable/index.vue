<template>
  <div class="app-container">
    <!-- 检索栏 -->
    <el-form ref="queryRef" :model="queryParams" :inline="true" v-show="showSearch" label-width="68px">
      <el-form-item label="关键字" prop="keyword">
        <el-input
          v-model="queryParams.keyword"
          placeholder="资产编号/名称/IMEI/MAC"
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
          引入便携设备
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <!-- 便携设备档案列表 -->
    <el-table v-loading="loading" :data="archiveList">
      <el-table-column prop="assetCode" label="资产编号" width="150">
        <template #default="{ row }"><span class="mono-text">{{ row.assetCode }}</span></template>
      </el-table-column>
      <el-table-column prop="assetName" label="资产名称" min-width="140" show-overflow-tooltip />
      <el-table-column label="设备分类" width="90" align="center">
        <template #default="{ row }">{{ deviceTypeLabel(row.deviceType) }}</template>
      </el-table-column>
      <el-table-column label="使用模式" width="90" align="center">
        <template #default="{ row }">{{ usageModeLabel(row.usageMode) }}</template>
      </el-table-column>
      <el-table-column prop="imei1" label="IMEI1" width="150" show-overflow-tooltip />
      <el-table-column prop="cpuModel" label="CPU/芯片" width="130" show-overflow-tooltip />
      <el-table-column prop="memoryGb" label="内存(GB)" width="80" align="center" />
      <el-table-column prop="storageGb" label="存储(GB)" width="80" align="center" />
      <el-table-column prop="screenInch" label="屏幕(英寸)" width="90" align="center" />
      <el-table-column prop="wifiMac" label="Wi-Fi MAC" width="140" show-overflow-tooltip />
      <el-table-column label="MDM" width="90" align="center">
        <template #default="{ row }">{{ mdmLabel(row.mdmStatus) }}</template>
      </el-table-column>
      <el-table-column label="加密" width="90" align="center">
        <template #default="{ row }">{{ encryptionLabel(row.encryptionStatus) }}</template>
      </el-table-column>
      <el-table-column prop="custodianName" label="保管人" width="90" align="center" />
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

    <it-import-dialog v-model="importVisible" it-type="PORTABLE" title="引入便携设备档案" @imported="getList" />

    <!-- 编辑抽屉：复用 IT 扩展面板（只定位便携设备扩展子页） -->
    <el-drawer v-model="editVisible" title="便携设备档案" size="920px" append-to-body destroy-on-close>
      <ItExtensionPanel
        v-if="currentAsset"
        :asset-info="currentAsset"
        default-tab="portable"
        :only-tabs="['portable']"
        @updated="getList"
      />
    </el-drawer>
  </div>
</template>

<script setup name="ItPortableArchive" lang="ts">
/**
 * 便携设备档案（IT 资产管理 → 便携设备档案）
 *
 * 引入式维护：从资产台账「电脑设备」大类下资产分类为便携式计算机（笔记本）的资产引入
 * （未报废、未引入），引入即创建草稿行（必填项取 DDL 默认值），行内「编辑档案」复用
 * IT 扩展面板补全 IMEI/CPU/存储/MDM/加密等信息。
 */
import { onMounted, reactive, ref } from 'vue'
import type { FormInstance } from 'element-plus'
import { listItPortables } from '@/api/gad/asset/it/archive'
import type { ItArchivePortable, ItArchiveQuery } from '@/types/api/gad/asset/it/archive'
import type { AssetInfo } from '@/types/api/gad/asset/base/info'
import ItImportDialog from '../components/ItImportDialog.vue'
import ItExtensionPanel from '@/views/gad/asset/base/info/components/ItExtensionPanel.vue'

const loading = ref(false)
const showSearch = ref(true)
const archiveList = ref<ItArchivePortable[]>([])
const total = ref(0)
const queryRef = ref<FormInstance>()

const queryParams = reactive<ItArchiveQuery>({
  pageNum: 1,
  pageSize: 10,
  keyword: ''
})

/** 设备分类字典（与 08 DDL device_type 枚举一致） */
const DEVICE_TYPE_LABELS: Record<string, string> = {
  LAPTOP: '笔记本',
  TABLET: '平板',
  INDUSTRIAL_PDA: '工业PDA',
  SMARTPHONE: '手机',
  OTHER: '其他'
}
/** 使用模式字典（与 08 DDL usage_mode 枚举一致） */
const USAGE_MODE_LABELS: Record<string, string> = {
  LONG_TERM: '长期领用',
  TEMP_BORROW: '短期借用',
  PROJECT_DEDICATED: '项目专用'
}
/** MDM 纳管状态字典（与 08 DDL mdm_status 枚举一致） */
const MDM_LABELS: Record<string, string> = {
  ENROLLED: '已纳管',
  UNENROLLED: '未纳管',
  EXEMPT: '豁免'
}
/** 加密状态字典（与 08 DDL encryption_status 枚举一致） */
const ENCRYPTION_LABELS: Record<string, string> = {
  ENABLED: '已加密',
  DISABLED: '未加密',
  UNKNOWN: '未知'
}

function deviceTypeLabel(value?: string) {
  return value ? DEVICE_TYPE_LABELS[value] || value : '-'
}
function usageModeLabel(value?: string) {
  return value ? USAGE_MODE_LABELS[value] || value : '-'
}
function mdmLabel(value?: string) {
  return value ? MDM_LABELS[value] || value : '-'
}
function encryptionLabel(value?: string) {
  return value ? ENCRYPTION_LABELS[value] || value : '-'
}
/** 草稿判定：IMEI/CPU/存储/MAC 全空视为引入草稿（必填项均有 DB 默认值，以硬件信息补全为完善口径） */
function isDraft(row: ItArchivePortable) {
  return !row.imei1 && !row.cpuModel && !row.storageGb && !row.wifiMac
}

function getList() {
  loading.value = true
  listItPortables(queryParams)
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
function handleEdit(row: ItArchivePortable) {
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
