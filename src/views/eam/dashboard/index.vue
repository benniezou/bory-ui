<script setup lang="ts" name="EamDashboard">
/**
 * 设备工作台
 *
 * - KPI 汇总（状态分布/健康率/MTBF/MTTR/校准预警/逾期保养）来自 getDashboardSummary()
 * - 趋势图仅渲染近 6 月故障次数柱状：trend.healthyRate 为服务端预留字段（无历史健康率快照，恒 null），不渲染折线
 * - 不展示 OEE（spec 5.6：月故障与健康率足以为决策提供依据，OEE 需生产节拍数据不在本期范围）
 * - 待处理维修 / 逾期保养行点击跳转对应管理页
 */
import { useRouter } from 'vue-router'
import * as echarts from 'echarts'
import type { DashboardSummary, WorkshopStat } from '@/types/api/eam/dashboard'
import { getDashboardSummary } from '@/api/eam/dashboard'

const router = useRouter()

const loading = ref(false)
const summary = ref<DashboardSummary>()
const trendChartRef = ref<HTMLElement>()
let chartInstance: echarts.ECharts | undefined

const kpiCards = computed(() => {
  const s = summary.value
  if (!s) return []
  return [
    { title: '设备总数', value: s.total, unit: '台', foot: `运行 ${s.running} / 待机 ${s.standby}` },
    { title: '维修中', value: s.repairing, unit: '台', foot: '停机工单实时监控', tone: 'warn' },
    { title: '保养中', value: s.maintenance, unit: '台', foot: '执行中的保养任务', tone: 'warn' },
    { title: '设备完好率', value: fmt(s.healthyRate), unit: '%', foot: '健康率 ≥ 95% 为良好', tone: 'primary' },
    { title: '平均无故障 MTBF', value: fmt(s.mtbfHours), unit: 'h', foot: `平均修复 MTTR ${fmt(s.mttrMinutes)} min` },
    { title: '校准预警', value: s.calibrationWarning, unit: '台', foot: '临期 + 超期台账', tone: s.calibrationWarning > 0 ? 'danger' : undefined },
    { title: '逾期保养', value: s.overdueMaintenance, unit: '项', foot: '到期未完工任务', tone: s.overdueMaintenance > 0 ? 'danger' : undefined },
    { title: '已报废', value: s.scrapped, unit: '台', foot: '不含在役统计', tone: undefined },
  ]
})

function fmt(value?: number | string | null): string {
  if (value == null || value === '') return '-'
  return Number(value).toFixed(1)
}

function healthyCell(row: WorkshopStat): string {
  if (!row.equipCount) return '-'
  const rate = ((row.equipCount - (row.repairingCount || 0)) / row.equipCount) * 100
  return `${rate.toFixed(1)}%`
}

function renderChart() {
  if (!trendChartRef.value || !summary.value) return
  chartInstance?.dispose()
  chartInstance = echarts.init(trendChartRef.value)
  chartInstance.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: 48, right: 24, top: 32, bottom: 28 },
    xAxis: { type: 'category', data: summary.value.trend.map((point) => point.month) },
    yAxis: { type: 'value', name: '故障(次)', minInterval: 1 },
    series: [
      {
        name: '故障次数',
        type: 'bar',
        barWidth: 22,
        itemStyle: { color: '#d97706' },
        data: summary.value.trend.map((point) => point.faultCount),
        label: { show: true, position: 'top', fontSize: 11 },
      },
    ],
  })
}

function handleResize() {
  chartInstance?.resize()
}

function goRepair() {
  router.push('/eam/repair')
}

function goMaintenance() {
  router.push('/eam/maintenance')
}

function getSummary() {
  loading.value = true
  getDashboardSummary()
    .then((res) => {
      summary.value = res.data
    })
    .finally(() => {
      loading.value = false
    })
}

onMounted(() => {
  getSummary()
  window.addEventListener('resize', handleResize)
})

// 图表依赖异步数据：拿到 trend 后再渲染
watch(summary, () => nextTick(renderChart))

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  chartInstance?.dispose()
})
</script>

<template>
  <div v-loading="loading" class="app-container">
    <!-- KPI 卡片行 -->
    <el-row v-if="summary" :gutter="12">
      <el-col v-for="card in kpiCards" :key="card.title" :xs="12" :sm="8" :md="6" :lg="3">
        <el-card shadow="never" class="kpi-card">
          <div class="kpi-title">{{ card.title }}</div>
          <div class="kpi-num" :class="card.tone ? `is-${card.tone}` : ''">
            {{ card.value }}<span class="kpi-unit">{{ card.unit }}</span>
          </div>
          <div class="kpi-foot">{{ card.foot }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="12" class="mt12">
      <!-- 趋势图 -->
      <el-col :xs="24" :md="14">
        <el-card shadow="never" class="panel-card">
          <template #header>
            <div class="card-header-bar">
              <span>近 6 个月故障次数</span>
            </div>
          </template>
          <div ref="trendChartRef" class="trend-chart" />
        </el-card>
      </el-col>
      <!-- 车间统计 -->
      <el-col :xs="24" :md="10">
        <el-card shadow="never" class="panel-card">
          <template #header>
            <div class="card-header-bar"><span>车间完好率排行</span></div>
          </template>
          <el-table :data="summary?.workshopStats || []" size="small" border max-height="300">
            <el-table-column label="车间" prop="workshop" min-width="110" show-overflow-tooltip />
            <el-table-column label="设备数" prop="equipCount" width="80" align="center" />
            <el-table-column label="故障次数" prop="faultCount" width="90" align="center" />
            <el-table-column label="维修中" prop="repairingCount" width="80" align="center" />
            <el-table-column label="完好率" width="90" align="center">
              <template #default="scope">{{ healthyCell(scope.row as WorkshopStat) }}</template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="12" class="mt12">
      <!-- 待处理维修工单 -->
      <el-col :xs="24" :md="12">
        <el-card shadow="never" class="panel-card">
          <template #header>
            <div class="card-header-bar">
              <span>待处理维修工单</span>
              <el-button link type="primary" @click="goRepair">进入维修管理</el-button>
            </div>
          </template>
          <el-table
            :data="summary?.pendingRepairs || []"
            size="small"
            border
            max-height="320"
            class="clickable-table"
            @row-click="goRepair"
          >
            <el-table-column label="工单号" prop="repairNo" width="150" />
            <el-table-column label="设备" min-width="160" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.assetCode }} {{ scope.row.assetName }}</template>
            </el-table-column>
            <el-table-column label="故障描述" prop="faultDesc" min-width="160" show-overflow-tooltip />
            <el-table-column label="状态" width="90" align="center">
              <template #default="scope">
                <el-tag size="small" :type="scope.row.repairStatus === 'REPAIRING' ? 'primary' : 'warning'">
                  {{ scope.row.repairStatus === 'REPAIRING' ? '维修中' : '待维修' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="报修时间" prop="gmtCreate" width="160" />
          </el-table>
        </el-card>
      </el-col>
      <!-- 逾期保养 -->
      <el-col :xs="24" :md="12">
        <el-card shadow="never" class="panel-card">
          <template #header>
            <div class="card-header-bar">
              <span>逾期保养任务</span>
              <el-button link type="primary" @click="goMaintenance">进入保养管理</el-button>
            </div>
          </template>
          <el-table
            :data="summary?.overdueTasks || []"
            size="small"
            border
            max-height="320"
            class="clickable-table"
            @row-click="goMaintenance"
          >
            <el-table-column label="任务号" prop="taskNo" width="150" />
            <el-table-column label="设备" min-width="160" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.equipCode }} {{ scope.row.equipName }}</template>
            </el-table-column>
            <el-table-column label="计划日期" prop="planDate" width="110" align="center" />
            <el-table-column label="级别" width="90" align="center">
              <template #default="scope">{{ scope.row.level === 'LEVEL_1' ? '一级保养' : scope.row.level === 'LEVEL_2' ? '二级保养' : scope.row.level === 'OVERHAUL' ? '年度大修' : scope.row.level }}</template>
            </el-table-column>
            <el-table-column label="执行人" prop="executor" width="90" />
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.mt12 {
  margin-top: 12px;
}

.kpi-card {
  border: 1px solid #d0d7de;
  margin-bottom: 12px;
}

.kpi-title {
  font-size: 12px;
  color: #57606a;
}

.kpi-num {
  font-size: 22px;
  font-weight: 700;
  font-family: Consolas, monospace;
  margin: 4px 0;
  color: #1f2329;
}

.kpi-num.is-primary {
  color: #1f5ca8;
}

.kpi-num.is-warn {
  color: #d97706;
}

.kpi-num.is-danger {
  color: #cf222e;
}

.kpi-unit {
  font-size: 12px;
  font-weight: 400;
  margin-left: 2px;
}

.kpi-foot {
  font-size: 11px;
  color: #57606a;
}

.panel-card {
  border: 1px solid #d0d7de;
  margin-bottom: 12px;
}

.card-header-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.trend-chart {
  height: 300px;
}

.clickable-table :deep(.el-table__row) {
  cursor: pointer;
}
</style>
