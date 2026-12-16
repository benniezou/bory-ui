<script setup lang="ts" name="AssetDetailDrawer">
/**
 * 资产详情抽屉
 *
 * - 主档 + 分类扩展 + 采购关联 + 可生产产品 + 业务时间线一次加载
 * - 金额统一保留两位；分类扩展按 assetCategory 只渲染对应区块
 */
import type { AssetDetail, AssetTimeline } from '@/types/api/gad/asset/base/info'
import { getAsset, getAssetTimeline } from '@/api/gad/asset/base/info'
import ItExtensionPanel from './ItExtensionPanel.vue'

const {
  erp_asset_category,
  erp_asset_status,
  erp_asset_depreciation_method,
  erp_asset_depreciation_start_rule,
  erp_asset_running_status,
  erp_asset_online_status,
  erp_asset_source_type,
  erp_asset_tax_type,
} = useDict(
  'erp_asset_category',
  'erp_asset_status',
  'erp_asset_depreciation_method',
  'erp_asset_depreciation_start_rule',
  'erp_asset_running_status',
  'erp_asset_online_status',
  'erp_asset_source_type',
  'erp_asset_tax_type',
)

const visible = ref(false)
const loading = ref(false)
const detail = ref<AssetDetail>({ asset: {} })
const timeline = ref<AssetTimeline[]>([])

type ItTab = 'computer' | 'server' | 'portable' | 'info' | 'transfer'

const activeTab = ref('basic')
const currentId = ref('')
const itDefaultTab = computed<ItTab>(() => {
  const category = detail.value.asset.assetCategory
  if (category === 'COMPUTER') return 'computer'
  if (category === 'SERVER') return 'server'
  return 'info'
})

const BIZ_LABELS: Record<string, string> = {
  CHANGE: '变更',
  INSPECTION: '点检',
  REPAIR: '维修',
  DEPRECIATION: '折旧',
  SCRAP: '报废',
}

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
}

function dictLabel(options: any[], value?: string): string {
  if (!value) return '-'
  return options.find((item: any) => item.value === value)?.label || value
}

function bizLabel(type?: string): string {
  return (type && BIZ_LABELS[type]) || type || '-'
}

function bizTag(type?: string): 'primary' | 'success' | 'warning' | 'info' | 'danger' {
  if (type === 'SCRAP') return 'danger'
  if (type === 'REPAIR') return 'warning'
  if (type === 'INSPECTION') return 'success'
  return 'info'
}

function open(id: string) {
  visible.value = true
  currentId.value = id
  activeTab.value = 'basic'
  detail.value = { asset: {} }
  timeline.value = []
  loading.value = true
  Promise.all([getAsset(id), getAssetTimeline(id)])
    .then(([assetRes, timelineRes]) => {
      detail.value = assetRes.data || { asset: {} }
      timeline.value = timelineRes.data || []
    })
    .catch(() => undefined)
    .finally(() => {
      loading.value = false
    })
}

/** 流转登记会联动主档状态/归属，成功后刷新摘要 */
function refreshAsset() {
  if (!currentId.value) return
  getAsset(currentId.value)
    .then((res) => {
      if (res.data) detail.value = res.data
    })
    .catch(() => undefined)
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" title="资产详情" size="920px" destroy-on-close>
    <div v-loading="loading">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="基础信息" name="basic">
      <el-descriptions title="基础信息" :column="2" border size="small">
        <el-descriptions-item label="资产编号">{{ detail.asset.assetCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="资产名称">{{ detail.asset.assetName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="别名">{{ detail.asset.aliasName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="资产大类">
          {{ dictLabel(erp_asset_category, detail.asset.assetCategory) }}
        </el-descriptions-item>
        <el-descriptions-item label="资产分类">
          {{ detail.asset.categoryName || detail.asset.categoryCode || '未分类' }}
        </el-descriptions-item>
        <el-descriptions-item label="分类编码">{{ detail.asset.categoryCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <dict-tag :options="erp_asset_status" :value="detail.asset.assetStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="设备引入">
          <el-tag v-if="detail.asset.introduceStatus === 1" type="success" size="small">已引入设备</el-tag>
          <span v-else>未引入</span>
        </el-descriptions-item>
        <el-descriptions-item label="规格型号">{{ detail.asset.specModel || '-' }}</el-descriptions-item>
        <el-descriptions-item label="序列号">{{ detail.asset.serialNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="铭牌编号">{{ detail.asset.nameplateNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="品牌">{{ detail.asset.brand || '-' }}</el-descriptions-item>
        <el-descriptions-item label="制造厂商">{{ detail.asset.manufacturer || '-' }}</el-descriptions-item>
        <el-descriptions-item label="代理厂商">{{ detail.asset.agent || '-' }}</el-descriptions-item>
        <el-descriptions-item label="计量单位">{{ detail.asset.unit || '-' }}</el-descriptions-item>
        <el-descriptions-item label="取得方式">
          {{ dictLabel(erp_asset_source_type, detail.asset.acquisitionType) }}
        </el-descriptions-item>
        <el-descriptions-item label="税别">
          {{ dictLabel(erp_asset_tax_type, detail.asset.taxType) }}
        </el-descriptions-item>
        <el-descriptions-item label="购置日期">{{ detail.asset.purchaseDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="启用日期">{{ detail.asset.enableDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="原值">{{ money(detail.asset.originalValue) }}</el-descriptions-item>
        <el-descriptions-item label="残值率(%)">{{ money(detail.asset.residualRate) }}</el-descriptions-item>
        <el-descriptions-item label="预计净残值">{{ money(detail.asset.residualValue) }}</el-descriptions-item>
        <el-descriptions-item label="累计折旧">{{ money(detail.asset.accumulatedDepreciation) }}</el-descriptions-item>
        <el-descriptions-item label="净值">{{ money(detail.asset.netValue) }}</el-descriptions-item>
        <el-descriptions-item label="使用寿命(月)">{{ detail.asset.usefulLifeMonths ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="折旧方法">
          {{ dictLabel(erp_asset_depreciation_method, detail.asset.depreciationMethod) }}
        </el-descriptions-item>
        <el-descriptions-item label="折旧起算规则">
          {{ dictLabel(erp_asset_depreciation_start_rule, detail.asset.depreciationStartRule) }}
        </el-descriptions-item>
        <el-descriptions-item label="折旧开始日期">{{ detail.asset.depreciationStartDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="折旧到期日">{{ detail.asset.depreciationExpireDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="是否到期">
          <el-tag v-if="detail.asset.depreciationExpired === true" type="danger" size="small">已到期</el-tag>
          <el-tag v-else-if="detail.asset.depreciationExpired === false" type="success" size="small">未到期</el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item label="使用部门">{{ detail.asset.deptName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="保管人">{{ detail.asset.custodianName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="责任者">{{ detail.asset.responsiblePerson || '-' }}</el-descriptions-item>
        <el-descriptions-item label="管理类别">{{ detail.asset.mgmtCategory || '-' }}</el-descriptions-item>
        <el-descriptions-item label="存放地点">{{ detail.asset.siteName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注">{{ detail.asset.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <template v-if="detail.equipment">
        <el-descriptions title="设备扩展" :column="2" border size="small" style="margin-top: 16px">
          <el-descriptions-item label="设备类型">{{ detail.equipment.equipmentType || '-' }}</el-descriptions-item>
          <el-descriptions-item label="所属车间">{{ detail.equipment.workshopName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="产线编码">{{ detail.equipment.prodLineCode || '-' }}</el-descriptions-item>
          <el-descriptions-item label="额定功率(kW)">{{ money(detail.equipment.ratedPowerKw) }}</el-descriptions-item>
          <el-descriptions-item label="电压规格">{{ detail.equipment.voltageSpec || '-' }}</el-descriptions-item>
          <el-descriptions-item label="保养周期(天)">{{ detail.equipment.maintenanceCycleDays ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="上次保养">{{ detail.equipment.lastMaintainDate || '-' }}</el-descriptions-item>
          <el-descriptions-item label="下次保养">{{ detail.equipment.nextMaintainDate || '-' }}</el-descriptions-item>
          <el-descriptions-item label="运行状态">
            {{ dictLabel(erp_asset_running_status, detail.equipment.runningStatus) }}
          </el-descriptions-item>
        </el-descriptions>
      </template>

      <template v-if="detail.computer">
        <el-descriptions title="电脑扩展" :column="2" border size="small" style="margin-top: 16px">
          <el-descriptions-item label="电脑类型">{{ detail.computer.computerType || '-' }}</el-descriptions-item>
          <el-descriptions-item label="CPU 型号">{{ detail.computer.cpuModel || '-' }}</el-descriptions-item>
          <el-descriptions-item label="内存(GB)">{{ detail.computer.memoryGb ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="磁盘规格">{{ detail.computer.diskSpec || '-' }}</el-descriptions-item>
          <el-descriptions-item label="操作系统">{{ detail.computer.osVersion || '-' }}</el-descriptions-item>
          <el-descriptions-item label="MAC 地址">{{ detail.computer.macAddress || '-' }}</el-descriptions-item>
          <el-descriptions-item label="IP 地址">{{ detail.computer.ipAddress || '-' }}</el-descriptions-item>
        </el-descriptions>
      </template>

      <template v-if="detail.server">
        <el-descriptions title="服务器扩展" :column="2" border size="small" style="margin-top: 16px">
          <el-descriptions-item label="主机名">{{ detail.server.hostname || '-' }}</el-descriptions-item>
          <el-descriptions-item label="机柜编号">{{ detail.server.cabinetNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="CPU 核数">{{ detail.server.cpuCores ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="内存(GB)">{{ detail.server.memoryGb ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="管理 IP">{{ detail.server.manageIp || '-' }}</el-descriptions-item>
          <el-descriptions-item label="业务 IP">{{ detail.server.businessIp || '-' }}</el-descriptions-item>
          <el-descriptions-item label="操作系统">{{ detail.server.osVersion || '-' }}</el-descriptions-item>
        </el-descriptions>
      </template>

      <template v-if="detail.camera">
        <el-descriptions title="监控扩展" :column="2" border size="small" style="margin-top: 16px">
          <el-descriptions-item label="摄像头类型">{{ detail.camera.cameraType || '-' }}</el-descriptions-item>
          <el-descriptions-item label="IP 地址">{{ detail.camera.ipAddress || '-' }}</el-descriptions-item>
          <el-descriptions-item label="RTSP 地址">{{ detail.camera.rtspUrl || '-' }}</el-descriptions-item>
          <el-descriptions-item label="NVR 通道">{{ detail.camera.nvrChannel || '-' }}</el-descriptions-item>
          <el-descriptions-item label="覆盖区域">{{ detail.camera.coverageArea || '-' }}</el-descriptions-item>
          <el-descriptions-item label="在线状态">
            {{ dictLabel(erp_asset_online_status, detail.camera.onlineStatus) }}
          </el-descriptions-item>
        </el-descriptions>
      </template>

      <template v-if="detail.purchaseRelation">
        <el-descriptions title="采购关联" :column="2" border size="small" style="margin-top: 16px">
          <el-descriptions-item label="采购订单号">{{ detail.purchaseRelation.purchaseOrderNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="收货单号">{{ detail.purchaseRelation.receiptNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="供应商">{{ detail.purchaseRelation.supplierName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="质保到期日">
            {{ detail.purchaseRelation.warrantyExpireDate || '-' }}
          </el-descriptions-item>
        </el-descriptions>
      </template>

      <template v-if="detail.products && detail.products.length > 0">
        <div class="section-title">可生产产品</div>
        <el-table :data="detail.products" border size="small">
          <el-table-column label="物料编码" prop="materialCode" width="150" />
          <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
          <el-table-column label="工序" prop="processName" width="120" show-overflow-tooltip />
          <el-table-column label="标准产能(件/小时)" width="150" align="right">
            <template #default="scope">{{ money(scope.row.standardCapacityPerHour) }}</template>
          </el-table-column>
        </el-table>
      </template>

      <div class="section-title">业务时间线</div>
      <el-empty v-if="timeline.length === 0" description="暂无业务记录" :image-size="70" />
      <el-timeline v-else>
        <el-timeline-item
          v-for="(item, index) in timeline"
          :key="`${item.bizType}-${item.bizNo}-${index}`"
          :timestamp="item.occurTime"
          placement="top"
        >
          <div class="timeline-title">
            <el-tag :type="bizTag(item.bizType)" size="small">{{ bizLabel(item.bizType) }}</el-tag>
            <span class="timeline-text">{{ item.title || '-' }}</span>
            <span v-if="item.bizNo" class="timeline-no">{{ item.bizNo }}</span>
          </div>
          <div v-if="item.content" class="timeline-content">{{ item.content }}</div>
        </el-timeline-item>
      </el-timeline>
        </el-tab-pane>
        <el-tab-pane label="IT 扩展" name="it">
          <ItExtensionPanel
            v-if="detail.asset.id"
            :key="detail.asset.id"
            :asset-info="detail.asset"
            :default-tab="itDefaultTab"
            @updated="refreshAsset"
          />
        </el-tab-pane>
      </el-tabs>
    </div>
  </el-drawer>
</template>

<style scoped>
.section-title {
  margin: 18px 0 8px;
  font-weight: 600;
  font-size: 14px;
  padding-left: 8px;
  border-left: 3px solid #409eff;
}
.timeline-title {
  display: flex;
  align-items: center;
  gap: 8px;
}
.timeline-text {
  font-weight: 600;
}
.timeline-no {
  color: #909399;
  font-size: 12px;
}
.timeline-content {
  margin-top: 4px;
  color: #606266;
  font-size: 13px;
}
</style>
