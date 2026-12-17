<script setup lang="ts" name="ProductionMrpCompare">
/**
 * MRP 批次对比页
 *
 * - 选择两个成功批次：A 为基准、B 为对比，delta 一律 B − A
 * - 对比口径来自两侧批次的落库快照（mrp_requirement + 采购建议 + 生产建议），
 *   总缺口 = 采购建议缺口 + 生产建议净需求
 * - changeType：ADDED 新增缺口 / REMOVED 缺口消失 / CHANGED 数量变化 / UNCHANGED 不变
 */
import type { MrpCompareResult, MrpCompareRow } from '@/types/api/production/mrpCompare'
import { compareMrpBatches } from '@/api/production/mrpCompare'
import { listMrpRun } from '@/api/production/mrpPlan'

const { proxy } = getCurrentInstance()

const runOptions = ref<any[]>([])
const runIdA = ref<string>()
const runIdB = ref<string>()
const loading = ref(false)
const onlyChanged = ref(true)
const result = ref<MrpCompareResult | null>(null)

const changeTypeMap: Record<string, { label: string; type: string }> = {
  ADDED: { label: '新增缺口', type: 'danger' },
  REMOVED: { label: '缺口消失', type: 'success' },
  CHANGED: { label: '数量变化', type: 'warning' },
  UNCHANGED: { label: '无变化', type: 'info' },
}

const rows = computed<MrpCompareRow[]>(() => {
  const all = result.value?.rows || []
  return onlyChanged.value
    ? all.filter((row: MrpCompareRow) => row.changeType !== 'UNCHANGED')
    : all
})

function loadRuns() {
  listMrpRun({ pageNum: 1, pageSize: 100, status: 'SUCCESS' })
    .then((res) => {
      runOptions.value = res.rows || []
    })
    .catch(() => {})
}

function runLabel(run: Record<string, any>) {
  return `${run.runNo}（${run.startTime || '-'}）`
}

function handleCompare() {
  if (!runIdA.value || !runIdB.value) {
    proxy.$modal.msgWarning('请选择基准批次与对比批次')
    return
  }
  if (runIdA.value === runIdB.value) {
    proxy.$modal.msgWarning('基准批次与对比批次不能相同')
    return
  }
  loading.value = true
  compareMrpBatches(runIdA.value, runIdB.value)
    .then((res) => {
      result.value = res.data || null
    })
    .finally(() => {
      loading.value = false
    })
}

function resetCompare() {
  runIdA.value = undefined
  runIdB.value = undefined
  result.value = null
}

function qty(value?: number) {
  return value === null || value === undefined ? '-' : String(value)
}

/** 变化量着色：正数（缺口变大）标红、负数标绿，0 不着色 */
function deltaClass(value?: number) {
  if (value === null || value === undefined || Number(value) === 0) return ''
  return Number(value) > 0 ? 'delta-up' : 'delta-down'
}

loadRuns()
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="mb8"
      title="选择两个成功批次做差异对比：A 为基准、B 为对比，变化量一律 B − A；总缺口 = 采购建议缺口 + 生产建议净需求。"
    />

    <el-form :inline="true" label-width="80px">
      <el-form-item label="基准批次">
        <el-select v-model="runIdA" placeholder="请选择批次A" filterable style="width: 260px">
          <el-option v-for="run in runOptions" :key="run.id" :label="runLabel(run)" :value="run.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="对比批次">
        <el-select v-model="runIdB" placeholder="请选择批次B" filterable style="width: 260px">
          <el-option v-for="run in runOptions" :key="run.id" :label="runLabel(run)" :value="run.id" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="DataAnalysis" :loading="loading" @click="handleCompare" v-hasPermi="['production:mrp:compare:list']">
          开始对比
        </el-button>
        <el-button icon="Refresh" @click="resetCompare">重置</el-button>
      </el-form-item>
    </el-form>

    <template v-if="result">
      <el-row :gutter="12" class="mb8">
        <el-col :span="4">
          <el-card shadow="never"><div class="stat-label">物料行数</div><div class="stat-value">{{ result.totalRows ?? 0 }}</div></el-card>
        </el-col>
        <el-col :span="4">
          <el-card shadow="never"><div class="stat-label">新增缺口</div><div class="stat-value danger">{{ result.addedCount ?? 0 }}</div></el-card>
        </el-col>
        <el-col :span="4">
          <el-card shadow="never"><div class="stat-label">缺口消失</div><div class="stat-value success">{{ result.removedCount ?? 0 }}</div></el-card>
        </el-col>
        <el-col :span="4">
          <el-card shadow="never"><div class="stat-label">数量变化</div><div class="stat-value warning">{{ result.changedCount ?? 0 }}</div></el-card>
        </el-col>
        <el-col :span="4">
          <el-card shadow="never"><div class="stat-label">无变化</div><div class="stat-value">{{ result.unchangedCount ?? 0 }}</div></el-card>
        </el-col>
      </el-row>

      <el-row class="mb8">
        <el-checkbox v-model="onlyChanged">只看变化物料</el-checkbox>
      </el-row>

      <el-table :data="rows" border size="small" max-height="560">
        <el-table-column label="物料编码" prop="materialCode" width="140" fixed="left" />
        <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip fixed="left" />
        <el-table-column label="单位" prop="baseUom" width="70" align="center" />
        <el-table-column label="A 毛需求" width="100" align="right">
          <template #default="scope">{{ qty(scope.row.aGrossQty) }}</template>
        </el-table-column>
        <el-table-column label="A 净需求" width="100" align="right">
          <template #default="scope">{{ qty(scope.row.aNetQty) }}</template>
        </el-table-column>
        <el-table-column label="A 采购" width="90" align="right">
          <template #default="scope">{{ qty(scope.row.aPurchaseQty) }}</template>
        </el-table-column>
        <el-table-column label="A 生产" width="90" align="right">
          <template #default="scope">{{ qty(scope.row.aProductionQty) }}</template>
        </el-table-column>
        <el-table-column label="A 总缺口" width="100" align="right">
          <template #default="scope">{{ qty(scope.row.aShortageQty) }}</template>
        </el-table-column>
        <el-table-column label="B 毛需求" width="100" align="right">
          <template #default="scope">{{ qty(scope.row.bGrossQty) }}</template>
        </el-table-column>
        <el-table-column label="B 净需求" width="100" align="right">
          <template #default="scope">{{ qty(scope.row.bNetQty) }}</template>
        </el-table-column>
        <el-table-column label="B 采购" width="90" align="right">
          <template #default="scope">{{ qty(scope.row.bPurchaseQty) }}</template>
        </el-table-column>
        <el-table-column label="B 生产" width="90" align="right">
          <template #default="scope">{{ qty(scope.row.bProductionQty) }}</template>
        </el-table-column>
        <el-table-column label="B 总缺口" width="100" align="right">
          <template #default="scope">{{ qty(scope.row.bShortageQty) }}</template>
        </el-table-column>
        <el-table-column label="Δ净需求" width="100" align="right">
          <template #default="scope">
            <span :class="deltaClass(scope.row.deltaNetQty)">{{ qty(scope.row.deltaNetQty) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="Δ总缺口" width="100" align="right">
          <template #default="scope">
            <span :class="deltaClass(scope.row.deltaShortageQty)">{{ qty(scope.row.deltaShortageQty) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="变化类型" width="110" align="center" fixed="right">
          <template #default="scope">
            <el-tag size="small" :type="changeTypeMap[scope.row.changeType]?.type || 'info'">
              {{ changeTypeMap[scope.row.changeType]?.label || scope.row.changeType || '-' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
    </template>
    <el-empty v-else description="选择两个批次后点击「开始对比」" />
  </div>
</template>

<style scoped>
.stat-label {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.stat-value {
  font-size: 22px;
  font-weight: 600;
  margin-top: 4px;
}

.stat-value.danger {
  color: var(--el-color-danger);
}

.stat-value.success {
  color: var(--el-color-success);
}

.stat-value.warning {
  color: var(--el-color-warning);
}

.delta-up {
  color: var(--el-color-danger);
  font-weight: 600;
}

.delta-down {
  color: var(--el-color-success);
  font-weight: 600;
}
</style>
