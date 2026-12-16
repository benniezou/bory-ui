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
      <el-table-column label="操作" width="170" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" icon="View" @click="handleDetail(row)">详情</el-button>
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

    <!-- 详情抽屉：主档全字段 + 磁盘/网络/服务子表 + 配置变更历史 -->
    <el-drawer v-model="detailVisible" :title="detailTitle" size="980px" append-to-body destroy-on-close>
      <div v-loading="detailLoading" class="detail-body">
        <template v-if="detail">
          <el-descriptions title="基本信息" :column="3" border class="detail-block">
            <el-descriptions-item label="资产编号">
              <span class="mono-text">{{ text(detail.asset?.assetCode) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="资产名称">{{ text(detail.asset?.assetName) }}</el-descriptions-item>
            <el-descriptions-item label="资产状态">{{ text(detail.asset?.assetStatus) }}</el-descriptions-item>
            <el-descriptions-item label="服务器编号">{{ text(detail.server.serverCode) }}</el-descriptions-item>
            <el-descriptions-item label="服务器名称">{{ text(detail.server.serverName) }}</el-descriptions-item>
            <el-descriptions-item label="主机名/FQDN">{{ text(detail.server.hostname) }}</el-descriptions-item>
            <el-descriptions-item label="服务器类型">{{ mapLabel(SERVER_TYPE_LABELS, detail.server.serverType) }}</el-descriptions-item>
            <el-descriptions-item label="运行状态">{{ mapLabel(RUN_STATUS_LABELS, detail.server.runStatus) }}</el-descriptions-item>
            <el-descriptions-item label="服务状态">{{ mapLabel(SERVICE_STATUS_LABELS, detail.server.serviceStatus) }}</el-descriptions-item>
          </el-descriptions>

          <el-descriptions title="位置与环境" :column="3" border class="detail-block">
            <el-descriptions-item label="机房位置">{{ text(detail.asset?.siteName) }}</el-descriptions-item>
            <el-descriptions-item label="机柜号">{{ text(detail.server.cabinetNo) }}</el-descriptions-item>
            <el-descriptions-item label="U位">
              {{ uRangeLabel(detail.server.startU, detail.server.endU) }}
              <span v-if="detail.server.rackUnits" class="sub-text">（占用 {{ detail.server.rackUnits }}U）</span>
            </el-descriptions-item>
            <el-descriptions-item label="机箱编号">{{ text(detail.server.chassisNo) }}</el-descriptions-item>
            <el-descriptions-item label="形态规格">{{ mapLabel(FORM_FACTOR_LABELS, detail.server.formFactor) }}</el-descriptions-item>
            <el-descriptions-item label="环境属性">{{ envLabel(detail.server.envType) }}</el-descriptions-item>
            <el-descriptions-item label="重要性等级">{{ criticalityLabel(detail.server.criticalityLevel) }}</el-descriptions-item>
            <el-descriptions-item label="服务器用途">{{ text(detail.server.serverPurpose) }}</el-descriptions-item>
            <el-descriptions-item label="所属主机">
              {{ detail.server.hostServerId ? '虚拟机，宿主服务器 ID: ' + detail.server.hostServerId : '物理机' }}
            </el-descriptions-item>
          </el-descriptions>

          <el-descriptions title="硬件配置" :column="3" border class="detail-block">
            <el-descriptions-item label="厂商">{{ text(detail.server.manufacturer) }}</el-descriptions-item>
            <el-descriptions-item label="型号">{{ text(detail.server.serverModel) }}</el-descriptions-item>
            <el-descriptions-item label="CPU 型号">{{ text(detail.server.cpuModel) }}</el-descriptions-item>
            <el-descriptions-item label="CPU 路数">{{ text(detail.server.cpuSockets) }}</el-descriptions-item>
            <el-descriptions-item label="CPU 总核数">
              {{ text(detail.server.cpuTotalCores ?? detail.server.cpuCores) }}
            </el-descriptions-item>
            <el-descriptions-item label="内存(GB)">{{ text(detail.server.memoryGb) }}</el-descriptions-item>
            <el-descriptions-item label="内存明细" :span="3">{{ text(detail.server.memoryDetail) }}</el-descriptions-item>
            <el-descriptions-item label="磁盘配置" :span="3">{{ text(detail.server.diskConfig) }}</el-descriptions-item>
            <el-descriptions-item label="存储/RAID" :span="3">{{ text(detail.server.storageRaidConfig) }}</el-descriptions-item>
            <el-descriptions-item label="网络配置" :span="3">{{ text(detail.server.networkConfig) }}</el-descriptions-item>
            <el-descriptions-item label="电源配置" :span="3">{{ text(detail.server.powerConfig) }}</el-descriptions-item>
            <el-descriptions-item label="操作系统">{{ text(detail.server.operatingSystem) }}</el-descriptions-item>
            <el-descriptions-item label="虚拟化平台" :span="2">{{ text(detail.server.osHypervisor) }}</el-descriptions-item>
          </el-descriptions>

          <el-descriptions title="网络与监控" :column="3" border class="detail-block">
            <el-descriptions-item label="业务 IP">{{ text(detail.server.businessIp) }}</el-descriptions-item>
            <el-descriptions-item label="管理 IP">{{ text(detail.server.managementIp) }}</el-descriptions-item>
            <el-descriptions-item label="带外管理 IP">{{ text(detail.server.oobMgmtIp) }}</el-descriptions-item>
            <el-descriptions-item label="带外管理 URL" :span="2">{{ text(detail.server.oobMgmtUrl) }}</el-descriptions-item>
            <el-descriptions-item label="监控纳管">
              {{ mapLabel(MONITOR_AGENT_LABELS, detail.server.monitorAgentStatus) }}
            </el-descriptions-item>
          </el-descriptions>

          <el-descriptions title="运维信息" :column="3" border class="detail-block">
            <el-descriptions-item label="承载业务">{{ text(detail.server.businessSystem) }}</el-descriptions-item>
            <el-descriptions-item label="系统管理员">{{ text(detail.server.saOwnerName) }}</el-descriptions-item>
            <el-descriptions-item label="应用负责人">{{ text(detail.server.appOwnerName) }}</el-descriptions-item>
            <el-descriptions-item label="备岗负责人">{{ text(detail.server.backupOwnerName) }}</el-descriptions-item>
            <el-descriptions-item label="维保等级">{{ text(detail.server.warrantyLevel) }}</el-descriptions-item>
            <el-descriptions-item label="关键备件">{{ text(detail.server.keySpareParts) }}</el-descriptions-item>
            <el-descriptions-item label="上线日期">{{ text(detail.server.onlineDate) }}</el-descriptions-item>
            <el-descriptions-item label="保修到期">{{ text(detail.server.warrantyEndDate) }}</el-descriptions-item>
          </el-descriptions>

          <div class="detail-block">
            <div class="detail-subtitle">磁盘信息（{{ detail.disks.length }}）</div>
            <el-table :data="detail.disks" size="small" border empty-text="暂无磁盘记录">
              <el-table-column prop="diskName" label="磁盘名称" min-width="130" show-overflow-tooltip />
              <el-table-column prop="diskType" label="类型" width="90" align="center" />
              <el-table-column prop="capacityGb" label="容量(GB)" width="100" align="right" />
              <el-table-column prop="raidLevel" label="RAID" width="80" align="center" />
              <el-table-column prop="mountPoint" label="挂载点" min-width="120" show-overflow-tooltip />
            </el-table>
          </div>

          <div class="detail-block">
            <div class="detail-subtitle">网络接口（{{ detail.networks.length }}）</div>
            <el-table :data="detail.networks" size="small" border empty-text="暂无网络接口记录">
              <el-table-column prop="nicName" label="网卡名称" min-width="110" show-overflow-tooltip />
              <el-table-column prop="ipAddress" label="IP 地址" width="130" />
              <el-table-column prop="subnetMask" label="子网掩码" width="120" />
              <el-table-column prop="gateway" label="网关" width="120" />
              <el-table-column prop="macAddress" label="MAC" width="140" />
              <el-table-column prop="vlanId" label="VLAN" width="70" align="center" />
              <el-table-column prop="purpose" label="用途" min-width="100" show-overflow-tooltip />
            </el-table>
          </div>

          <div class="detail-block">
            <div class="detail-subtitle">服务信息（{{ detail.services.length }}）</div>
            <el-table :data="detail.services" size="small" border empty-text="暂无服务记录">
              <el-table-column prop="serviceName" label="服务名称" min-width="130" show-overflow-tooltip />
              <el-table-column prop="serviceCode" label="服务编码" width="110" />
              <el-table-column prop="port" label="端口" width="80" align="center" />
              <el-table-column prop="environment" label="环境" width="90" align="center" />
              <el-table-column label="状态" width="90" align="center">
                <template #default="{ row }">
                  {{ mapLabel(CHILD_SERVICE_STATUS_LABELS, row.serviceStatus) }}
                </template>
              </el-table-column>
            </el-table>
          </div>

          <div class="detail-block">
            <div class="detail-subtitle">配置变更历史（{{ detail.configHistory.length }}）</div>
            <el-table :data="detail.configHistory" size="small" border empty-text="暂无配置变更记录">
              <el-table-column type="expand">
                <template #default="{ row }">
                  <div class="config-diff">
                    <div class="config-diff-col">
                      <div class="config-diff-title">变更前</div>
                      <pre>{{ prettyJson(row.beforeConfig) }}</pre>
                    </div>
                    <div class="config-diff-col">
                      <div class="config-diff-title">变更后</div>
                      <pre>{{ prettyJson(row.afterConfig) }}</pre>
                    </div>
                  </div>
                </template>
              </el-table-column>
              <el-table-column prop="changeTime" label="变更时间" width="180" />
              <el-table-column prop="changeReason" label="变更原因" min-width="200" show-overflow-tooltip />
              <el-table-column prop="updateByName" label="操作人" width="110" align="center" />
            </el-table>
          </div>
        </template>
      </div>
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
import { computed, onMounted, reactive, ref } from 'vue'
import type { FormInstance } from 'element-plus'
import { listItServers } from '@/api/gad/asset/it/archive'
import { getItServerDetail } from '@/api/gad/asset/it/extension'
import type { ItArchiveQuery, ItArchiveServer, ItServerDetail } from '@/types/api/gad/asset/it/archive'
import type { AssetInfo } from '@/types/api/gad/asset/base/info'
import ItImportDialog from '../components/ItImportDialog.vue'
import ItExtensionPanel from '@/views/gad/asset/base/info/components/ItExtensionPanel.vue'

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
/** 形态规格字典（与 08 DDL form_factor 枚举一致） */
const FORM_FACTOR_LABELS: Record<string, string> = {
  '1U_RACK': '1U 机架',
  '2U_RACK': '2U 机架',
  '4U_RACK': '4U 机架',
  BLADE: '刀片',
  CABINET_NODE: '机柜节点',
  TOWER: '塔式'
}
/** 服务器类型字典 */
const SERVER_TYPE_LABELS: Record<string, string> = {
  PHYSICAL: '物理机',
  VM: '虚拟机',
  CLOUD: '云主机',
  BLADE: '刀片服务器'
}
/** 运行状态字典（与 08 DDL run_status 枚举一致） */
const RUN_STATUS_LABELS: Record<string, string> = {
  RUNNING: '运行中',
  MAINTENANCE: '维护中',
  STOPPED: '停机',
  FAULT: '故障'
}
/** 服务状态字典（与 08 DDL service_status 枚举一致） */
const SERVICE_STATUS_LABELS: Record<string, string> = {
  RUNNING: '运行中',
  STANDBY: '备用',
  MAINTENANCE: '维护中',
  OFFLINE: '已下线'
}
/** 监控纳管状态字典（与 08 DDL monitor_agent_status 枚举一致） */
const MONITOR_AGENT_LABELS: Record<string, string> = {
  MANAGED: '已纳管',
  UNMANAGED: '未纳管',
  ABNORMAL: '异常'
}
/** 子表服务状态（asset_server_service.service_status 枚举） */
const CHILD_SERVICE_STATUS_LABELS: Record<string, string> = {
  RUNNING: '运行中',
  STOPPED: '已停止'
}

function mapLabel(map: Record<string, string>, value?: string) {
  return value ? map[value] || value : '-'
}
function text(value?: string | number | null) {
  return value === undefined || value === null || value === '' ? '-' : String(value)
}
function envLabel(value?: string) {
  return value ? ENV_LABELS[value] || value : '-'
}
function criticalityLabel(value?: string) {
  return value ? CRITICALITY_LABELS[value] || value : '-'
}
function uRangeLabel(startU?: number, endU?: number) {
  return startU == null ? '-' : `${startU}-${endU ?? startU}U`
}
function uPositionLabel(row: ItArchiveServer) {
  return uRangeLabel(row.startU, row.endU)
}
function prettyJson(raw?: string) {
  if (!raw) return '-'
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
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

// ---------- 详情（主档 + 子表 + 配置历史，一次性数据包） ----------
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ItServerDetail>()
const detailTitle = computed(() => {
  const name = detail.value?.server?.serverName || detail.value?.asset?.assetName
  return name ? `${name} - 服务器详情` : '服务器详情'
})
function handleDetail(row: ItArchiveServer) {
  if (!row.assetId) return
  detail.value = undefined
  detailVisible.value = true
  detailLoading.value = true
  getItServerDetail(row.assetId)
    .then((res) => {
      detail.value = res.data
    })
    .finally(() => {
      detailLoading.value = false
    })
}

onMounted(getList)
</script>

<style scoped>
.mono-text {
  font-family: Consolas, monospace;
  font-weight: 600;
  color: #1f5ca8;
}
.sub-text {
  color: #909399;
  font-size: 12px;
}
.detail-body {
  min-height: 200px;
}
.detail-block {
  margin-bottom: 18px;
}
.detail-subtitle {
  font-size: 14px;
  font-weight: 600;
  margin: 4px 0 8px;
  color: #303133;
}
.config-diff {
  display: flex;
  gap: 12px;
  padding: 4px 12px 12px;
}
.config-diff-col {
  flex: 1;
  min-width: 0;
}
.config-diff-title {
  font-weight: 600;
  margin-bottom: 4px;
}
.config-diff pre {
  margin: 0;
  background: #f5f7fa;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 8px;
  font-size: 12px;
  max-height: 260px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
