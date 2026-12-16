<template>
  <el-drawer v-model="visible" title="设备档案详情" size="760px" append-to-body destroy-on-close>
    <div v-loading="loading" class="drawer-body">
      <el-tabs v-if="detail" v-model="activeTab">
        <!-- 资产信息：来源资产只读展示 -->
        <el-tab-pane label="资产信息" name="asset">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="资产编号">{{ detail.asset?.assetCode || '-' }}</el-descriptions-item>
            <el-descriptions-item label="资产名称">{{ detail.asset?.assetName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="资产分类">{{ detail.asset?.categoryName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="规格型号">{{ detail.asset?.specModel || '-' }}</el-descriptions-item>
            <el-descriptions-item label="品牌">{{ detail.asset?.brand || '-' }}</el-descriptions-item>
            <el-descriptions-item label="序列号">{{ detail.asset?.serialNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="计量单位">{{ detail.asset?.unit || '-' }}</el-descriptions-item>
            <el-descriptions-item label="取得方式">{{ acquisitionLabel(detail.asset?.acquisitionType) }}</el-descriptions-item>
            <el-descriptions-item label="购置日期">{{ detail.asset?.purchaseDate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="启用日期">{{ detail.asset?.enableDate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="资产原值">{{ formatMoney(detail.asset?.originalValue) }}</el-descriptions-item>
            <el-descriptions-item label="资产状态">
              <el-tag size="small" :type="assetStatusType(detail.asset?.assetStatus) as any">
                {{ assetStatusLabel(detail.asset?.assetStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="使用部门">{{ detail.asset?.deptName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="保管人">{{ detail.asset?.custodianName || '-' }}</el-descriptions-item>
          </el-descriptions>
          <div class="tab-tip">资产来源字段只读；如需修正请在资产台账维护后，于修改弹窗执行「同步资产快照」</div>
        </el-tab-pane>

        <!-- 运营信息：设备档案自身字段 -->
        <el-tab-pane label="运营信息" name="operation">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="设备编号">{{ detail.equipment?.equipCode || '-' }}</el-descriptions-item>
            <el-descriptions-item label="设备名称">{{ detail.equipment?.assetName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="设备分类">{{ detail.equipment?.categoryName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="规格型号">{{ detail.equipment?.modelSpec || '-' }}</el-descriptions-item>
            <el-descriptions-item label="所属车间">{{ detail.equipment?.workshop || '-' }}</el-descriptions-item>
            <el-descriptions-item label="产线工位">{{ detail.equipment?.lineName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="责任人">{{ detail.equipment?.responsiblePerson || '-' }}</el-descriptions-item>
            <el-descriptions-item label="运行状态">
              <el-tag size="small" :type="equipStatusType(detail.equipment?.status) as any">
                {{ equipStatusLabel(detail.equipment?.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="最近更新人">{{ detail.equipment?.updateByName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="资产原值">{{ formatMoney(detail.equipment?.assetValue) }}</el-descriptions-item>
            <el-descriptions-item label="备注说明" :span="2">{{ detail.equipment?.remark || '-' }}</el-descriptions-item>
          </el-descriptions>
        </el-tab-pane>

        <!-- 关联业务：详情接口一次返回近 5 条维修/保养/校准 -->
        <el-tab-pane label="关联业务" name="business">
          <el-divider content-position="left">最近维修（近 5 条）</el-divider>
          <el-table :data="detail.recentRepairs || []" size="small" border>
            <el-table-column prop="repairNo" label="维修单号" width="150" />
            <el-table-column label="故障类型" width="110">
              <template #default="{ row }">{{ faultTypeLabel(row.faultType) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag size="small" :type="repairStatusType(row.repairStatus) as any">
                  {{ repairStatusLabel(row.repairStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="completedTime" label="完工时间" min-width="160" />
          </el-table>
          <el-divider content-position="left">最近保养（近 5 条）</el-divider>
          <el-table :data="detail.recentMaintenances || []" size="small" border>
            <el-table-column prop="taskNo" label="任务号" width="150" />
            <el-table-column label="级别" width="100" align="center">
              <template #default="{ row }">{{ levelLabel(row.level) }}</template>
            </el-table-column>
            <el-table-column prop="planDate" label="计划日期" width="110" align="center" />
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag size="small" :type="maintStatusType(row.status) as any">{{ maintStatusLabel(row.status) }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
          <el-divider content-position="left">最近校准（近 5 条）</el-divider>
          <el-table :data="detail.recentCalibrations || []" size="small" border>
            <el-table-column prop="certNo" label="证书编号" width="150" />
            <el-table-column prop="lastCalDate" label="上次校准" width="110" align="center" />
            <el-table-column prop="nextCalDate" label="到期日期" width="110" align="center" />
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag size="small" :type="calStatusType(calStatus(row)) as any">
                  {{ calStatusLabel(calStatus(row)) }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
      <el-empty v-else-if="!loading" description="未找到设备档案" />
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { getEquipment } from '@/api/gad/eam/equipment/equipment'
import type { EquipmentDetail } from '@/types/api/gad/eam/equipment/equipment'

const { erp_eam_equipment_status, erp_asset_status, erp_eam_maintenance_level, erp_eam_fault_type } = useDict(
  'erp_eam_equipment_status',
  'erp_asset_status',
  'erp_eam_maintenance_level',
  'erp_eam_fault_type'
)

const visible = ref(false)
const loading = ref(false)
const activeTab = ref('asset')
const detail = ref<EquipmentDetail>()

async function open(id: string) {
  visible.value = true
  activeTab.value = 'asset'
  detail.value = undefined
  loading.value = true
  try {
    const res = await getEquipment(id)
    detail.value = res.data as EquipmentDetail
  } catch {
    // 请求拦截器已统一提示
  } finally {
    loading.value = false
  }
}

defineExpose({ open })

// ---------- 展示映射 ----------
const EQUIP_STATUS: Record<string, { label: string; type: string }> = {
  RUNNING: { label: '正常运行', type: 'success' },
  STANDBY: { label: '待机停用', type: 'info' },
  REPAIRING: { label: '故障维修', type: 'warning' },
  MAINTENANCE: { label: '计划保养', type: 'primary' },
  SCRAPPED: { label: '已报废', type: 'danger' }
}
const ASSET_STATUS: Record<string, { label: string; type: string }> = {
  IDLE: { label: '闲置', type: 'info' },
  IN_USE: { label: '在用', type: 'success' },
  REPAIRING: { label: '维修中', type: 'warning' },
  SCRAPPED: { label: '已报废', type: 'danger' }
}
const REPAIR_STATUS: Record<string, { label: string; type: string }> = {
  PENDING: { label: '待维修', type: 'info' },
  REPAIRING: { label: '维修中', type: 'warning' },
  COMPLETED: { label: '已完结', type: 'success' },
  UNREPAIRABLE: { label: '无法修复', type: 'danger' }
}
const MAINT_STATUS: Record<string, { label: string; type: string }> = {
  SCHEDULED: { label: '计划中', type: 'info' },
  EXECUTING: { label: '执行中', type: 'warning' },
  COMPLETED: { label: '已完工', type: 'success' }
}
const CAL_STATUS: Record<string, { label: string; type: string }> = {
  VALID: { label: '有效', type: 'success' },
  EXPIRING_SOON: { label: '临期', type: 'warning' },
  EXPIRED: { label: '已过期', type: 'danger' }
}
const MAINT_LEVEL: Record<string, string> = {
  LEVEL_1: '一级保养',
  LEVEL_2: '二级保养',
  OVERHAUL: '年度大修'
}
const FAULT_TYPE: Record<string, string> = {
  MECHANICAL: '机械',
  ELECTRICAL: '电气',
  HYDRAULIC: '液压',
  PNEUMATIC: '气动',
  SOFTWARE: '软件',
  OTHER: '其他'
}
const ACQUISITION: Record<string, string> = {
  DOMESTIC: '内购',
  OVERSEAS: '外购',
  CONTRIBUTED: '投入'
}

function dictLabel(dictRef: any, value?: string) {
  return (dictRef?.value || []).find((d: any) => d.value === value)?.label
}
function dictTagType(dictRef: any, value?: string) {
  return (dictRef?.value || []).find((d: any) => d.value === value)?.elTagType
}
function equipStatusLabel(value?: string) {
  return dictLabel(erp_eam_equipment_status, value) || EQUIP_STATUS[value || '']?.label || value || '-'
}
function equipStatusType(value?: string) {
  return dictTagType(erp_eam_equipment_status, value) || EQUIP_STATUS[value || '']?.type || 'info'
}
function assetStatusLabel(value?: string) {
  return dictLabel(erp_asset_status, value) || ASSET_STATUS[value || '']?.label || value || '-'
}
function assetStatusType(value?: string) {
  return dictTagType(erp_asset_status, value) || ASSET_STATUS[value || '']?.type || 'info'
}
function repairStatusLabel(value?: string) {
  return REPAIR_STATUS[value || '']?.label || value || '-'
}
function repairStatusType(value?: string) {
  return REPAIR_STATUS[value || '']?.type || 'info'
}
function maintStatusLabel(value?: string) {
  return MAINT_STATUS[value || '']?.label || value || '-'
}
function maintStatusType(value?: string) {
  return MAINT_STATUS[value || '']?.type || 'info'
}
function calStatusLabel(value?: string) {
  return CAL_STATUS[value || '']?.label || value || '-'
}
function calStatusType(value?: string) {
  return CAL_STATUS[value || '']?.type || 'info'
}
function levelLabel(value?: string) {
  return dictLabel(erp_eam_maintenance_level, value) || MAINT_LEVEL[value || ''] || value || '-'
}
function faultTypeLabel(value?: string) {
  return dictLabel(erp_eam_fault_type, value) || FAULT_TYPE[value || ''] || value || '-'
}
/** 详情接口不返回校准计算列 status：按后端同口径（到期日 < 今天过期；<= 今天+30 临期）前端推导 */
function calStatus(row: { nextCalDate?: string }) {
  if (!row?.nextCalDate) return 'VALID'
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const due = new Date(row.nextCalDate + 'T00:00:00').getTime()
  if (due < today.getTime()) return 'EXPIRED'
  if (due <= today.getTime() + 30 * 86400000) return 'EXPIRING_SOON'
  return 'VALID'
}
function acquisitionLabel(value?: string) {
  return ACQUISITION[value || ''] || value || '-'
}
function formatMoney(value?: number) {
  return value == null
    ? '-'
    : Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
</script>

<style scoped>
.drawer-body {
  min-height: 200px;
}

.tab-tip {
  margin-top: 10px;
  color: #909399;
  font-size: 12px;
}
</style>
