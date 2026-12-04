<script setup lang="ts" name="AssetRepairDetailDrawer">
/**
 * 维修工单详情
 *
 * - 基本信息 + 备件 Tab；备件登记只在 PENDING/REPAIRING 时开放
 * - 费用走独立抽屉，避免详情页过早拉取成本聚合
 */
import type { AssetRepairPartItem, AssetRepairRecord } from '@/types/api/asset/repair'
import { listRepairParts } from '@/api/asset/repair'
import RepairPartEditor from './RepairPartEditor.vue'
import RepairCostDrawer from './RepairCostDrawer.vue'

const { erp_asset_repair_status, erp_asset_repair_source } = useDict(
  'erp_asset_repair_status',
  'erp_asset_repair_source',
)

const visible = ref(false)
const activeTab = ref('base')
const partsLoading = ref(false)
const current = ref<AssetRepairRecord>({})
const parts = ref<AssetRepairPartItem[]>([])
const partEditorRef = ref()
const costDrawerRef = ref()

/** 备件请求序号：旧工单的慢响应不得覆盖新工单备件列表 */
let partsSeq = 0

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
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
  listRepairParts(current.value.id)
    .then((res) => {
      if (seq !== partsSeq) return
      parts.value = res.data || []
    })
    .finally(() => {
      if (seq === partsSeq) partsLoading.value = false
    })
}

function open(row: AssetRepairRecord) {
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
            <dict-tag :options="erp_asset_repair_source" :value="current.sourceType" />
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <dict-tag :options="erp_asset_repair_status" :value="current.repairStatus" />
          </el-descriptions-item>
          <el-descriptions-item label="维修人">{{ current.repairPersonName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="维修费用（合计）">
            {{ current.repairStatus === 'COMPLETED' ? money(current.repairCost) : '尚未完结' }}
          </el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ current.completedTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="更新人">{{ current.updateByName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="故障描述" :span="2">{{ current.faultDesc || '-' }}</el-descriptions-item>
          <el-descriptions-item label="处理方案" :span="2">{{ current.solutionDesc || '-' }}</el-descriptions-item>
        </el-descriptions>
      </el-tab-pane>

      <el-tab-pane label="备件" name="parts">
        <div class="toolbar">
          <el-button
            v-if="canRegister()"
            type="primary"
            plain
            icon="Plus"
            @click="handleRegister"
            v-hasPermi="['asset:repair:part']"
          >
            登记备件
          </el-button>
          <el-button icon="Money" @click="handleCost" v-hasPermi="['asset:repair:query']">查看费用</el-button>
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
