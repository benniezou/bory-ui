<script setup lang="ts" name="AssetDepreciationPreviewDrawer">
/**
 * 折旧试算结果抽屉
 *
 * - 试算纯读：只回汇总与前 500 行明细，不产生批次
 * - truncated=true 表示参与计提的资产超过 500，提示以执行结果为准
 * - 「确认执行」把期间交回父页面，与手工执行走同一条 runDepreciation
 */
import type { AssetDepreciationPreviewResult } from '@/types/api/gad/asset/base/depreciation'
import { previewDepreciation } from '@/api/gad/asset/base/depreciation'

const emit = defineEmits<{ execute: [periodMonth: string] }>()

const { erp_asset_category } = useDict('erp_asset_category')

const visible = ref(false)
const loading = ref(false)
const periodMonth = ref('')
const result = ref<AssetDepreciationPreviewResult>({})

/** 请求序号：关闭/重开时作废旧响应，避免旧期间结果覆盖新期间 */
let seq = 0

/** 只有当前期间的试算成功返回后才允许执行（失败/过期结果不得放行） */
const ready = computed(() => !loading.value && !!result.value.periodMonth && result.value.periodMonth === periodMonth.value)

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
}

function open(period: string) {
  const mySeq = ++seq
  periodMonth.value = period
  visible.value = true
  loading.value = true
  result.value = {}
  previewDepreciation({ periodMonth: period })
    .then((res) => {
      if (mySeq !== seq) return
      result.value = res.data || {}
    })
    .finally(() => {
      if (mySeq === seq) loading.value = false
    })
}

/** 抽屉关闭后使在飞请求作废 */
function handleClosed() {
  seq++
}

function handleExecute() {
  visible.value = false
  emit('execute', periodMonth.value)
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" :title="`折旧试算 - ${periodMonth}`" size="920px" destroy-on-close @closed="handleClosed">
    <div v-loading="loading">
      <el-descriptions :column="4" border size="small">
        <el-descriptions-item label="应提资产">{{ result.assetTotal ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="参与计提">{{ result.eligibleCount ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="跳过">{{ result.skipCount ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="试算总额">{{ money(result.totalAmount) }}</el-descriptions-item>
      </el-descriptions>

      <el-alert
        v-if="result.truncated"
        type="warning"
        :closable="false"
        show-icon
        title="参与计提的资产超过 500 条，下方仅展示前 500 行；汇总金额为全量口径。"
        style="margin-top: 12px"
      />

      <div class="section-title">逐资产试算（前 500 行）</div>
      <el-table :data="result.lines || []" border size="small">
        <el-table-column label="资产编号" prop="assetCode" width="150" />
        <el-table-column label="资产名称" prop="assetName" min-width="160" show-overflow-tooltip />
        <el-table-column label="大类" width="100" align="center">
          <template #default="scope">
            <dict-tag :options="erp_asset_category" :value="scope.row.assetCategory" />
          </template>
        </el-table-column>
        <el-table-column label="原值" width="110" align="right">
          <template #default="scope">{{ money(scope.row.originalValue) }}</template>
        </el-table-column>
        <el-table-column label="计提前累计" width="120" align="right">
          <template #default="scope">{{ money(scope.row.accumulatedBefore) }}</template>
        </el-table-column>
        <el-table-column label="本期折旧" width="110" align="right">
          <template #default="scope">{{ money(scope.row.monthAmount) }}</template>
        </el-table-column>
        <el-table-column label="计提后累计" width="120" align="right">
          <template #default="scope">{{ money(scope.row.accumulatedAfter) }}</template>
        </el-table-column>
        <el-table-column label="计提后净值" width="120" align="right">
          <template #default="scope">{{ money(scope.row.netValueAfter) }}</template>
        </el-table-column>
      </el-table>
    </div>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button type="primary" :disabled="!ready" @click="handleExecute" v-hasPermi="['asset:depreciation:run']">
        确认执行
      </el-button>
    </template>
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
</style>
