<script setup lang="ts" name="AssetRepairCostDrawer">
/**
 * 维修费用抽屉
 *
 * - 完结前快照字段为 null，实时备件成本照给，展示「尚未完结」
 * - 完结后对比实时备件成本与快照 partCost，delta>0 提示补过账部分未计入完结费用
 */
import type { AssetRepairCost } from '@/types/api/asset/repair'
import { getRepairCost } from '@/api/asset/repair'

const { erp_asset_repair_status } = useDict('erp_asset_repair_status')

const visible = ref(false)
const loading = ref(false)
const current = ref<AssetRepairCost>({})

/** 实例序号：旧工单的慢响应不得覆盖新工单费用 */
let openSeq = 0

function money(value?: number | null): string {
  return value == null ? '-' : Number(value).toFixed(2)
}

function open(repairId?: string) {
  if (!repairId) return
  const seq = ++openSeq
  visible.value = true
  loading.value = true
  current.value = {}
  getRepairCost(repairId)
    .then((res) => {
      if (seq !== openSeq) return
      current.value = res.data || {}
    })
    .finally(() => {
      if (seq === openSeq) loading.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" title="维修费用" size="620px" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="1" border size="small">
        <el-descriptions-item label="工单状态">
          <dict-tag :options="erp_asset_repair_status" :value="current.repairStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="其他费用">{{ money(current.otherCost) }}</el-descriptions-item>
        <el-descriptions-item label="备件成本（完结快照）">
          {{ current.partCost == null ? '尚未完结' : money(current.partCost) }}
        </el-descriptions-item>
        <el-descriptions-item label="合计（完结快照）">
          {{ current.totalCost == null ? '尚未完结' : money(current.totalCost) }}
        </el-descriptions-item>
        <el-descriptions-item label="实时备件成本">{{ money(current.currentPartCost) }}</el-descriptions-item>
        <el-descriptions-item label="补领差异">
          {{ current.delta == null ? '尚未完结' : money(current.delta) }}
        </el-descriptions-item>
      </el-descriptions>

      <el-alert
        v-if="current.delta != null && Number(current.delta) > 0"
        type="warning"
        :closable="false"
        show-icon
        :title="`有 ${money(current.delta)} 元备件成本在完结后才过账，未计入完结费用快照。`"
        style="margin-top: 12px"
      />
    </div>
  </el-drawer>
</template>
