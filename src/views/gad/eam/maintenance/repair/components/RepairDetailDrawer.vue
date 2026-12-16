<script setup lang="ts" name="EamRepairDetailDrawer">
/**
 * 设备维修工单详情
 *
 * - 基本信息（含故障类型/停机分钟/工单时间轴：报修=gmtCreate、开始=startTime、完工=completedTime）
 * - 备件 Tab；备件登记只在 PENDING/REPAIRING 时开放；费用走独立抽屉
 */
import type { RepairPartItem, RepairRecord } from '@/types/api/gad/eam/maintenance/repair'
import { listRepairPart } from '@/api/gad/eam/maintenance/repair'
import RepairPartEditor from './RepairPartEditor.vue'
import RepairCostDrawer from './RepairCostDrawer.vue'

const { erp_eam_fault_type } = useDict('erp_eam_fault_type')

const repairStatusOptions = [
  { label: '待维修', value: 'PENDING', elTagType: 'warning' },
  { label: '维修中', value: 'REPAIRING', elTagType: 'primary' },
  { label: '已完结', value: 'COMPLETED', elTagType: 'success' },
  { label: '无法修复', value: 'UNREPAIRABLE', elTagType: 'danger' },
]
const sourceOptions = [
  { label: '手工报修', value: 'MANUAL', elTagType: 'info' },
  { label: '点检异常', value: 'INSPECTION', elTagType: 'warning' },
]

const visible = ref(false)
const activeTab = ref('base')
const partsLoading = ref(false)
const current = ref<RepairRecord>({})
const parts = ref<RepairPartItem[]>([])
const partEditorRef = ref()
const costDrawerRef = ref()

/** 备件请求序号：旧工单的慢响应不得覆盖新工单备件列表 */
let partsSeq = 0

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
}

/** 停机分钟仅在完结/无法修复后才有业务含义；未完结的行恒为 0，展示为 '-' 避免误读为零停机 */
function downtimeText(value?: number, status?: string): string {
  const finished = status === 'COMPLETED' || status === 'UNREPAIRABLE'
  return finished && value != null ? `${value} 分钟` : '-'
}

/** 时间轴归一化：兼容 ISO 形态（T...含毫秒）并保证三个节点展示格式一致 */
function formatTime(value?: string): string {
  if (!value) return '-'
  return String(value).replace('T', ' ').replace(/\.\d+$/, '')
}

function canRegister(): boolean {
  return current.value.repairStatus === 'PENDING' || current.value.repairStatus === 'REPAIRING'
}

function issueStatusLabel(status?: string): string {
  if (status === 'POSTED') return '已过账'
  if (status === 'CANCELLED') return '已作废'
  if (status === 'DRAFT') return '未过账'
  return '-'
}

function issueStatusType(status?: string): 'success' | 'info' | 'warning' {
  if (status === 'POSTED') return 'success'
  if (status === 'CANCELLED') return 'info'
  return 'warning'
}

function loadParts() {
  if (!current.value.id) return
  const seq = ++partsSeq
  partsLoading.value = true
  listRepairPart(current.value.id)
    .then((res) => {
      if (seq !== partsSeq) return
      parts.value = res.data || []
    })
    .finally(() => {
      if (seq === partsSeq) partsLoading.value = false
    })
}

function open(row: RepairRecord) {
  visible.value = true
  activeTab.value = 'base'
  current.value = row
  parts.value = []
  loadParts()
}

function handleRegister() {
  partEditorRef.value.open(current.value)
}

function handleCost() {
  costDrawerRef.value.open(current.value.id)
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" :title="`维修详情 - ${current.repairNo || ''}`" size="920px" destroy-on-close>
    <el-tabs v-model="activeTab">
      <el-tab-pane label="基本信息" name="base">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="维修单号">{{ current.repairNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="资产">{{ current.assetCode }} {{ current.assetName }}</el-descriptions-item>
          <el-descriptions-item label="来源">
            <dict-tag :options="sourceOptions" :value="current.sourceType" />
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <dict-tag :options="repairStatusOptions" :value="current.repairStatus" />
          </el-descriptions-item>
          <el-descriptions-item label="故障类型">
            <dict-tag :options="erp_eam_fault_type" :value="current.faultType" />
          </el-descriptions-item>
          <el-descriptions-item label="停机分钟">{{ downtimeText(current.downtimeMinutes, current.repairStatus) }}</el-descriptions-item>
          <el-descriptions-item label="维修人">{{ current.repairPersonName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="维修费用（合计）">
            {{ current.repairStatus === 'COMPLETED' ? money(current.repairCost) : '尚未完结' }}
          </el-descriptions-item>
          <el-descriptions-item label="更新人">{{ current.updateByName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ current.completedTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="故障描述" :span="2">{{ current.faultDesc || '-' }}</el-descriptions-item>
          <el-descriptions-item label="处理方案" :span="2">{{ current.solutionDesc || '-' }}</el-descriptions-item>
        </el-descriptions>

        <el-divider content-position="left">工单时间轴</el-divider>
        <el-timeline>
          <el-timeline-item :timestamp="formatTime(current.gmtCreate)" type="primary">报修</el-timeline-item>
          <el-timeline-item v-if="current.startTime" :timestamp="formatTime(current.startTime)" type="warning">开始维修</el-timeline-item>
          <el-timeline-item
            v-if="current.completedTime"
            :timestamp="formatTime(current.completedTime)"
            :type="current.repairStatus === 'UNREPAIRABLE' ? 'danger' : 'success'"
          >
            {{ current.repairStatus === 'UNREPAIRABLE' ? '标记无法修复' : '维修完结' }}
          </el-timeline-item>
        </el-timeline>
      </el-tab-pane>

      <el-tab-pane label="备件" name="parts">
        <div class="toolbar">
          <el-button
            v-if="canRegister()"
            type="primary"
            plain
            icon="Plus"
            @click="handleRegister"
            v-hasPermi="['eam:repair:part']"
          >
            登记备件
          </el-button>
          <el-button icon="Money" @click="handleCost" v-hasPermi="['eam:repair:query']">查看费用</el-button>
        </div>

        <el-table v-loading="partsLoading" :data="parts" border size="small">
          <el-table-column label="行号" prop="lineNo" width="70" align="center" />
          <el-table-column label="物料编码" prop="materialCode" width="140" />
          <el-table-column label="物料名称" prop="materialName" min-width="150" show-overflow-tooltip />
          <el-table-column label="规格型号" prop="specModel" width="130" show-overflow-tooltip />
          <el-table-column label="单位" prop="unitName" width="70" align="center" />
          <el-table-column label="计划领用" prop="planQty" width="90" align="right" />
          <el-table-column label="实领" width="90" align="right">
            <template #default="scope">{{ scope.row.issuedQty == null ? '-' : scope.row.issuedQty }}</template>
          </el-table-column>
          <el-table-column label="领料单号" prop="issueNo" width="150">
            <template #default="scope">{{ scope.row.issueNo || '-' }}</template>
          </el-table-column>
          <el-table-column label="领料状态" width="100" align="center">
            <template #default="scope">
              <el-tag v-if="scope.row.issueStatus" :type="issueStatusType(scope.row.issueStatus)">
                {{ issueStatusLabel(scope.row.issueStatus) }}
              </el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="备件成本" width="100" align="right">
            <template #default="scope">{{ money(scope.row.partCost) }}</template>
          </el-table-column>
          <el-table-column label="批次号" prop="lotNo" width="120" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.lotNo || '-' }}</template>
          </el-table-column>
        </el-table>

        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="备件登记后会生成/并入领料草稿，仓管过账后才扣减库存并计入备件成本。"
          style="margin-top: 12px"
        />
      </el-tab-pane>
    </el-tabs>

    <RepairPartEditor ref="partEditorRef" @success="loadParts" />
    <RepairCostDrawer ref="costDrawerRef" />
  </el-drawer>
</template>

<style scoped>
.toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
</style>
