<script setup lang="ts" name="ProjectBudgetAnalysis">
/**
 * 预算执行分析
 *
 * 数据口径：
 * - 预算：生效预算明细按成本科目汇总；月度预算取预算分配中的 periodMonth 切片（不重复计入总额）
 * - 实际：已确认成本（approvalStatus=CONFIRMED）按成本科目/成本日期月份汇总，取本位币金额
 * - 执行率 = 已确认成本 / 生效预算总额
 */
import * as echarts from 'echarts'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import type { ProjectBudgetAllocation, ProjectBudgetDetail, ProjectBudgetItem } from '@/types/api/plm/budget'
import type { ProjectCost } from '@/types/api/plm/cost'
import type { ProjectOverview } from '@/types/api/plm/project'
import { getBudget, listBudget } from '@/api/plm/budget'
import { listCost } from '@/api/plm/cost'
import { getProjectOverview } from '@/api/plm/project'
import ProjectSelect from '../../shared/ProjectSelect.vue'
import { dictLabel, fmtMoney, fmtPercent } from '../../shared/utils'

const route = useRoute()
const router = useRouter()
const { erp_pm_cost_category, erp_pm_budget_status } = useDict('erp_pm_cost_category', 'erp_pm_budget_status')

const projectId = ref<string>(typeof route.query.projectId === 'string' ? route.query.projectId : undefined)
const loading = ref(false)
const overview = ref<ProjectOverview>({})
const budgetDetail = ref<ProjectBudgetDetail>({})
const costs = ref<ProjectCost[]>([])
const hasBudget = computed(() => !!budgetDetail.value.budget?.id)

const categoryChartRef = ref<HTMLElement>()
const monthChartRef = ref<HTMLElement>()
let categoryChart: echarts.ECharts | null = null
let monthChart: echarts.ECharts | null = null

watch(projectId, (val: string | undefined) => {
  router.replace({ query: { ...route.query, projectId: val } })
  load()
})

interface CategoryRow {
  category: string
  label: string
  budget: number
  actual: number
  variance: number
  rate?: number
}

interface MonthRow {
  month: string
  budget: number
  actual: number
}

const categoryRows = computed(() => {
  const budgetMap = new Map<string, number>()
  ;(budgetDetail.value.items || []).forEach((item: ProjectBudgetItem) => {
    const key = item.costCategory || 'OTHER'
    budgetMap.set(key, (budgetMap.get(key) || 0) + Number(item.budgetAmount || 0))
  })
  const costMap = new Map<string, number>()
  costs.value.forEach((cost: ProjectCost) => {
    const key = cost.costCategory || 'OTHER'
    costMap.set(key, (costMap.get(key) || 0) + Number(cost.baseAmount ?? cost.amount ?? 0))
  })
  const keys = Array.from(new Set([...budgetMap.keys(), ...costMap.keys()]))
  return keys.map((key) => {
    const budget = budgetMap.get(key) || 0
    const actual = costMap.get(key) || 0
    return {
      category: key,
      label: dictLabel(erp_pm_cost_category.value, key),
      budget,
      actual,
      variance: budget - actual,
      rate: budget > 0 ? (actual / budget) * 100 : undefined,
    }
  })
})

const monthRows = computed(() => {
  const budgetMap = new Map<string, number>()
  ;(budgetDetail.value.allocations || []).forEach((line: ProjectBudgetAllocation) => {
    if (!line.periodMonth || line.periodMonth.startsWith('PHASE')) return
    // 阶段分配与月度分配二选一；仅统计形如 yyyy-MM 的切片，避免重复
    if (!/^\d{4}-\d{2}$/.test(line.periodMonth)) return
    budgetMap.set(line.periodMonth, (budgetMap.get(line.periodMonth) || 0) + Number(line.allocationAmount || 0))
  })
  const costMap = new Map<string, number>()
  costs.value.forEach((cost: ProjectCost) => {
    const month = (cost.costDate || '').slice(0, 7)
    if (!month) return
    costMap.set(month, (costMap.get(month) || 0) + Number(cost.baseAmount ?? cost.amount ?? 0))
  })
  const keys = Array.from(new Set([...budgetMap.keys(), ...costMap.keys()])).sort()
  return keys.map((month) => ({
    month,
    budget: budgetMap.get(month) || 0,
    actual: costMap.get(month) || 0,
  }))
})

const summary = computed(() => {
  const budgetTotal = Number(overview.value.budgetTotalAmount ?? budgetDetail.value.budget?.totalBudgetAmount ?? 0)
  const confirmed = Number(overview.value.confirmedCostAmount ?? 0)
  const rate = budgetTotal > 0 ? (confirmed / budgetTotal) * 100 : undefined
  return { budgetTotal, confirmed, remaining: budgetTotal - confirmed, rate }
})

function renderCharts() {
  if (categoryChartRef.value) {
    categoryChart = categoryChart || echarts.init(categoryChartRef.value)
    categoryChart.setOption(
      {
        tooltip: { trigger: 'axis', valueFormatter: (value: number) => fmtMoney(value) },
        legend: { data: ['预算', '已确认成本'], top: 0 },
        grid: { left: 80, right: 20, top: 36, bottom: 30 },
        xAxis: { type: 'category', data: categoryRows.value.map((row: CategoryRow) => row.label) },
        yAxis: { type: 'value' },
        series: [
          { name: '预算', type: 'bar', data: categoryRows.value.map((row: CategoryRow) => row.budget), itemStyle: { color: '#1d4ed8' }, barMaxWidth: 26 },
          { name: '已确认成本', type: 'bar', data: categoryRows.value.map((row: CategoryRow) => row.actual), itemStyle: { color: '#e6a23c' }, barMaxWidth: 26 },
        ],
      },
      true,
    )
  }
  if (monthChartRef.value) {
    monthChart = monthChart || echarts.init(monthChartRef.value)
    monthChart.setOption(
      {
        tooltip: { trigger: 'axis', valueFormatter: (value: number) => fmtMoney(value) },
        legend: { data: ['月度预算', '月度成本'], top: 0 },
        grid: { left: 80, right: 20, top: 36, bottom: 30 },
        xAxis: { type: 'category', data: monthRows.value.map((row: MonthRow) => row.month) },
        yAxis: { type: 'value' },
        series: [
          { name: '月度预算', type: 'line', step: 'middle', data: monthRows.value.map((row: MonthRow) => row.budget), itemStyle: { color: '#1d4ed8' } },
          { name: '月度成本', type: 'bar', data: monthRows.value.map((row: MonthRow) => row.actual), itemStyle: { color: '#67c23a' }, barMaxWidth: 26 },
        ],
      },
      true,
    )
  }
}

function resizeCharts() {
  categoryChart?.resize()
  monthChart?.resize()
}

function load() {
  if (!projectId.value) {
    overview.value = {}
    budgetDetail.value = {}
    costs.value = []
    return
  }
  loading.value = true
  const pid = projectId.value
  Promise.all([
    getProjectOverview(pid).then((res) => {
      overview.value = res.data || {}
    }),
    listBudget({ projectId: pid, pageNum: 1, pageSize: 1 }).then((res) => {
      const budget = res.rows?.[0]
      if (!budget?.id) {
        budgetDetail.value = {}
        return undefined
      }
      return getBudget(budget.id).then((detailRes) => {
        budgetDetail.value = detailRes.data || {}
      })
    }),
    listCost({ projectId: pid, pageNum: 1, pageSize: 500 }).then((res) => {
      costs.value = (res.rows || []).filter((cost) => cost.approvalStatus === 'CONFIRMED')
    }),
  ])
    .catch(() => {
      ElMessage.error('预算执行数据加载失败')
    })
    .finally(() => {
      loading.value = false
      nextTick(renderCharts)
    })
}

onMounted(() => {
  window.addEventListener('resize', resizeCharts)
  load()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resizeCharts)
  categoryChart?.dispose()
  monthChart?.dispose()
  categoryChart = null
  monthChart = null
})
</script>

<template>
  <div v-loading="loading" class="app-container analysis-page">
    <div class="page-toolbar">
      <ProjectSelect v-model="projectId" style="width: 300px" placeholder="选择项目" />
      <el-tag v-if="budgetDetail.budget" effect="plain" size="small">
        预算版本 V{{ budgetDetail.budget.budgetVersion }} · {{ dictLabel(erp_pm_budget_status, budgetDetail.budget.status) }}
      </el-tag>
      <el-tag v-else-if="projectId" type="warning" effect="plain" size="small">该项目暂无预算</el-tag>
    </div>

    <el-empty v-if="!projectId" description="请选择项目查看预算执行分析" :image-size="80" />
    <template v-else>
      <el-row :gutter="10" class="stat-row">
        <el-col :span="6">
          <el-card shadow="never" class="stat-card">
            <div class="stat-label">预算总额</div>
            <div class="stat-value">{{ fmtMoney(summary.budgetTotal) }}</div>
          </el-card>
        </el-col>
        <el-col :span="6">
          <el-card shadow="never" class="stat-card">
            <div class="stat-label">已确认成本</div>
            <div class="stat-value is-warning">{{ fmtMoney(summary.confirmed) }}</div>
          </el-card>
        </el-col>
        <el-col :span="6">
          <el-card shadow="never" class="stat-card">
            <div class="stat-label">预算余额</div>
            <div class="stat-value" :class="summary.remaining < 0 ? 'is-danger' : 'is-success'">
              {{ fmtMoney(summary.remaining) }}
            </div>
          </el-card>
        </el-col>
        <el-col :span="6">
          <el-card shadow="never" class="stat-card">
            <div class="stat-label">预算执行率</div>
            <div class="stat-value" :class="(summary.rate ?? 0) > 100 ? 'is-danger' : 'is-primary'">
              {{ summary.rate === undefined ? '-' : fmtPercent(summary.rate) }}
            </div>
          </el-card>
        </el-col>
      </el-row>

      <el-row :gutter="10">
        <el-col :span="14">
          <el-card shadow="never">
            <template #header><span class="card-title">按成本科目：预算 vs 已确认成本</span></template>
            <div v-show="categoryRows.length > 0" ref="categoryChartRef" class="chart"></div>
            <el-empty v-if="categoryRows.length === 0" description="暂无预算科目或成本数据" :image-size="60" />
          </el-card>
        </el-col>
        <el-col :span="10">
          <el-card shadow="never">
            <template #header><span class="card-title">按月：预算分配 vs 实际成本</span></template>
            <div v-show="monthRows.length > 0" ref="monthChartRef" class="chart"></div>
            <el-empty v-if="monthRows.length === 0" description="暂无月度预算分配或成本数据" :image-size="60" />
            <div class="chart-note">月度预算仅统计形如 yyyy-MM 的预算分配切片；阶段分配与月度分配不重复计入。</div>
          </el-card>
        </el-col>
      </el-row>

      <el-card shadow="never" class="detail-card">
        <template #header><span class="card-title">成本科目执行明细</span></template>
        <el-table :data="categoryRows" size="small" border>
          <el-table-column label="成本科目" min-width="140">
            <template #default="{ row }">{{ row.label }}</template>
          </el-table-column>
          <el-table-column label="预算金额" width="140" align="right">
            <template #default="{ row }">{{ fmtMoney(row.budget) }}</template>
          </el-table-column>
          <el-table-column label="已确认成本" width="140" align="right">
            <template #default="{ row }">{{ fmtMoney(row.actual) }}</template>
          </el-table-column>
          <el-table-column label="差额" width="140" align="right">
            <template #default="{ row }">
              <span :class="row.variance < 0 ? 'is-danger-text' : 'is-success-text'">{{ fmtMoney(row.variance) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="执行率" width="120" align="center">
            <template #default="{ row }">
              <span v-if="row.rate === undefined" class="muted">未编预算</span>
              <span v-else :class="row.rate > 100 ? 'is-danger-text' : ''">{{ fmtPercent(row.rate) }}</span>
            </template>
          </el-table-column>
        </el-table>
      </el-card>
    </template>
  </div>
</template>

<style scoped>
.analysis-page {
  background: #f5f6f8;
}

.page-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.stat-row {
  margin-bottom: 10px;
}

.stat-card :deep(.el-card__body) {
  padding: 12px 16px;
}

.stat-label {
  font-size: 12px;
  color: #909399;
}

.stat-value {
  margin-top: 4px;
  font-size: 22px;
  font-weight: 600;
  color: #303133;
}

.stat-value.is-primary { color: #1d4ed8; }
.stat-value.is-success { color: #67c23a; }
.stat-value.is-warning { color: #e6a23c; }
.stat-value.is-danger { color: #f56c6c; }

.card-title {
  font-weight: 600;
  font-size: 13px;
}

.chart {
  height: 300px;
}

.chart-note {
  margin-top: 6px;
  font-size: 12px;
  color: #909399;
}

.detail-card {
  margin-top: 10px;
}

.is-danger-text {
  color: #f56c6c;
}

.is-success-text {
  color: #67c23a;
}

.muted {
  color: #c0c4cc;
}
</style>
