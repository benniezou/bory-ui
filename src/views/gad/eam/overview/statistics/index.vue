<script setup lang="ts" name="EamStatistics">
/**
 * 设备统计
 *
 * - 顶部日期区间（默认近 12 个月）驱动 getStatisticsSummary()，change 即重查
 * - 指标五项：MTBF/MTTR/完好率/故障次数/停机总分钟；MTBF 无工时数据时为近似值
 * - 图表四项：停机原因分布（饼图）、车间维度（故障次数/停机分钟双轴柱状）、
 *   保养完成率（柱状 + 折线）、校准到期分布（饼图）
 * - 空数据图表显示 el-empty；指标数值为 0 而非空白
 */
import * as echarts from 'echarts'
import type { DistributionItem, MaintenanceCompletionItem, StatisticsSummary, StatisticsWorkshopItem } from '@/types/api/gad/eam/overview/statistics'
import { getStatisticsSummary } from '@/api/gad/eam/overview/statistics'

const loading = ref(false)
const summary = ref<StatisticsSummary>()
const dateRange = ref<[string, string]>([fmtDate(monthsAgo(12)), fmtDate(new Date())])

// 故障类型为字典编码（MECHANICAL/ELECTRICAL/...），前端映射中文展示
const { erp_eam_fault_type } = useDict('erp_eam_fault_type')

const CAL_STATUS_LABEL: Record<string, string> = {
  VALID: '有效',
  EXPIRING_SOON: '临期',
  EXPIRED: '已过期',
}

interface KpiCard {
  title: string
  value: number | string
  unit: string
  foot: string
  tone?: string
}

const kpiCards = computed<KpiCard[]>(() => {
  const s = summary.value
  if (!s) return []
  return [
    { title: '平均无故障 MTBF', value: fmt(s.mtbfHours), unit: 'h', foot: '无工时数据时为近似值' },
    { title: '平均修复 MTTR', value: fmt(s.mttrMinutes), unit: 'min', foot: '区间内已完结工单平均停机' },
    { title: '设备完好率', value: fmt(s.healthyRate), unit: '%', foot: '与工作台同口径（扣保养/报废）', tone: 'primary' },
    { title: '故障次数', value: s.totalFaults, unit: '次', foot: `区间内完结 ${s.completedFaults} 单（按完工时间）` },
    { title: '停机总分钟', value: s.totalDowntimeMinutes, unit: 'min', foot: '区间内完结工单停机累计' },
  ]
})

// 故障类型编码 → 字典中文；OTHER/未知值兜底
function faultLabel(value: string): string {
  if (!value) return '未分类'
  if (value === 'OTHER') return '其他'
  const hit = erp_eam_fault_type.value?.find((item: any) => item.value === value)
  return hit?.label || value
}

const faultPieData = computed(() =>
  (summary.value?.faultTypeDistribution || []).map((row: DistributionItem) => ({ name: faultLabel(row.name), value: row.value })),
)

const calibrationPieData = computed(() => {
  // 固定语义配色：有效绿 / 临期黄 / 过期红，未知状态灰
  const colorOf = (label: string) =>
    label === '有效' ? '#16a34a' : label === '临期' ? '#d97706' : label === '已过期' ? '#cf222e' : '#8b949e'
  return (summary.value?.calibrationDistribution || [])
    .map((row: DistributionItem) => ({ name: CAL_STATUS_LABEL[row.name] || row.name, value: row.value }))
    // 后端仅返回出现过的状态，过滤 0 值为防御兜底
    .filter((row: DistributionItem) => row.value > 0)
    .map((row: DistributionItem) => ({ ...row, itemStyle: { color: colorOf(row.name) } }))
})

const workshopRows = computed(() => summary.value?.workshopStats || [])
const completionRows = computed(() => summary.value?.maintenanceCompletion || [])

// 车间统计为设备 LEFT JOIN 维修，无设备或区间内零故障时图表无意义，走空态
const workshopEmpty = computed(() => {
  const rows = workshopRows.value
  return rows.length === 0 || rows.every((row: StatisticsWorkshopItem) => !row.faultCount && !row.downtimeMinutes)
})

const faultPieRef = ref<HTMLElement>()
const workshopChartRef = ref<HTMLElement>()
const completionChartRef = ref<HTMLElement>()
const calibrationPieRef = ref<HTMLElement>()
let faultPie: echarts.ECharts | undefined
let workshopChart: echarts.ECharts | undefined
let completionChart: echarts.ECharts | undefined
let calibrationPie: echarts.ECharts | undefined

function fmt(value?: number | string | null): string {
  if (value == null || value === '') return '-'
  return Number(value).toFixed(1)
}

function fmtDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** N 个月前的同一天（月末夹取，与后端 LocalDate.minusMonths 同口径） */
function monthsAgo(months: number): Date {
  const now = new Date()
  const firstOfTarget = new Date(now.getFullYear(), now.getMonth() - months, 1)
  const daysInTarget = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate()
  return new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth(), Math.min(now.getDate(), daysInTarget))
}

function renderFaultPie() {
  faultPie?.dispose()
  faultPie = undefined
  if (!faultPieRef.value || !faultPieData.value.length) return
  faultPie = echarts.init(faultPieRef.value)
  faultPie.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c} 次 ({d}%)' },
    legend: { bottom: 0, type: 'scroll' },
    series: [
      {
        type: 'pie',
        radius: ['40%', '64%'],
        center: ['50%', '44%'],
        data: faultPieData.value,
        label: { formatter: '{b}\n{c} 次' },
      },
    ],
  })
}

function renderWorkshopChart() {
  workshopChart?.dispose()
  workshopChart = undefined
  if (!workshopChartRef.value || workshopEmpty.value) return
  workshopChart = echarts.init(workshopChartRef.value)
  workshopChart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { top: 0 },
    grid: { left: 48, right: 56, top: 36, bottom: 28 },
    xAxis: { type: 'category', data: workshopRows.value.map((row: StatisticsWorkshopItem) => row.workshop) },
    yAxis: [
      { type: 'value', name: '故障(次)', minInterval: 1 },
      { type: 'value', name: '停机(min)' },
    ],
    series: [
      { name: '故障次数', type: 'bar', barWidth: 16, itemStyle: { color: '#d97706' }, data: workshopRows.value.map((row: StatisticsWorkshopItem) => row.faultCount) },
      { name: '停机分钟', type: 'bar', barWidth: 16, yAxisIndex: 1, itemStyle: { color: '#1f5ca8' }, data: workshopRows.value.map((row: StatisticsWorkshopItem) => row.downtimeMinutes) },
    ],
  })
}

function renderCompletionChart() {
  completionChart?.dispose()
  completionChart = undefined
  const rows = completionRows.value
  if (!completionChartRef.value || !rows.length) return
  const rateOf = (total: number, completed: number) => (total ? (completed / total) * 100 : 0)
  completionChart = echarts.init(completionChartRef.value)
  completionChart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { top: 0 },
    grid: { left: 44, right: 56, top: 36, bottom: 28 },
    xAxis: { type: 'category', data: rows.map((row: MaintenanceCompletionItem) => row.month) },
    yAxis: [
      { type: 'value', name: '任务数', minInterval: 1 },
      { type: 'value', name: '完成率(%)', min: 0, max: 100 },
    ],
    series: [
      { name: '计划任务', type: 'bar', barWidth: 14, itemStyle: { color: '#8b949e' }, data: rows.map((row: MaintenanceCompletionItem) => row.total) },
      { name: '已完成', type: 'bar', barWidth: 14, itemStyle: { color: '#16a34a' }, data: rows.map((row: MaintenanceCompletionItem) => row.completed) },
      {
        name: '完成率',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        itemStyle: { color: '#cf222e' },
        tooltip: { valueFormatter: (value: number) => `${value}%` },
        data: rows.map((row: MaintenanceCompletionItem) => Number(rateOf(row.total, row.completed).toFixed(1))),
      },
    ],
  })
}

function renderCalibrationPie() {
  calibrationPie?.dispose()
  calibrationPie = undefined
  if (!calibrationPieRef.value || !calibrationPieData.value.length) return
  calibrationPie = echarts.init(calibrationPieRef.value)
  calibrationPie.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c} 台 ({d}%)' },
    legend: { bottom: 0 },
    series: [{ type: 'pie', radius: ['40%', '64%'], center: ['50%', '44%'], data: calibrationPieData.value }],
  })
}

function renderCharts() {
  renderFaultPie()
  renderWorkshopChart()
  renderCompletionChart()
  renderCalibrationPie()
}

function handleResize() {
  faultPie?.resize()
  workshopChart?.resize()
  completionChart?.resize()
  calibrationPie?.resize()
}

let reqSeq = 0

function getSummary() {
  if (!dateRange.value) return
  const [beginDate, endDate] = dateRange.value
  // 连续改区间时只认最后一次请求，防旧响应乱序覆盖
  const seq = ++reqSeq
  loading.value = true
  getStatisticsSummary({ beginDate, endDate })
    .then((res) => {
      if (seq === reqSeq) summary.value = res.data
    })
    .finally(() => {
      if (seq === reqSeq) loading.value = false
    })
}

let chartResizeObserver: ResizeObserver | undefined

onMounted(() => {
  getSummary()
  window.addEventListener('resize', handleResize)
  // 侧栏折叠等容器级尺寸变化不触发 window.resize，观察图表容器兜底
  chartResizeObserver = new ResizeObserver(handleResize)
  ;[faultPieRef, workshopChartRef, completionChartRef, calibrationPieRef].forEach((chartRef) => {
    if (chartRef.value) chartResizeObserver?.observe(chartRef.value)
  })
})

// 图表依赖异步数据：汇总或故障类型字典到货后重渲染（空数据由模板 el-empty 承接）
watch([summary, erp_eam_fault_type], () => nextTick(renderCharts))

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  chartResizeObserver?.disconnect()
  faultPie?.dispose()
  workshopChart?.dispose()
  completionChart?.dispose()
  calibrationPie?.dispose()
})
</script>

<template>
  <div v-loading="loading" class="app-container">
    <!-- 时间范围 -->
    <div class="filter-bar">
      <span class="filter-label">统计区间</span>
      <el-date-picker
        v-model="dateRange"
        type="daterange"
        value-format="YYYY-MM-DD"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        :clearable="false"
        @change="getSummary"
      />
      <span class="filter-tip">默认近 12 个月；故障次数按报修时间、停机/MTTR 按完工时间归属；完好率为当前设备状态口径</span>
    </div>

    <!-- KPI 指标区 -->
    <el-row v-if="summary" :gutter="12">
      <el-col v-for="card in kpiCards" :key="card.title" :xs="12" :sm="8" :md="6" :lg="4">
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
      <!-- 停机原因分布 -->
      <el-col :xs="24" :md="12">
        <el-card shadow="never" class="panel-card">
          <template #header>
            <div class="card-header-bar"><span>停机原因分布</span></div>
          </template>
          <div class="chart-wrap">
            <div ref="faultPieRef" v-show="faultPieData.length > 0" class="chart" />
            <el-empty v-if="faultPieData.length === 0" :image-size="64" description="区间内暂无故障记录" />
          </div>
        </el-card>
      </el-col>
      <!-- 车间维度 -->
      <el-col :xs="24" :md="12">
        <el-card shadow="never" class="panel-card">
          <template #header>
            <div class="card-header-bar"><span>车间维度（故障次数 / 停机分钟）</span></div>
          </template>
          <div class="chart-wrap">
            <div ref="workshopChartRef" v-show="!workshopEmpty" class="chart" />
            <el-empty v-if="workshopEmpty" :image-size="64" description="区间内暂无车间维修数据" />
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="12">
      <!-- 保养完成率 -->
      <el-col :xs="24" :md="12">
        <el-card shadow="never" class="panel-card">
          <template #header>
            <div class="card-header-bar"><span>保养完成率（按月）</span></div>
          </template>
          <div class="chart-wrap">
            <div ref="completionChartRef" v-show="completionRows.length > 0" class="chart" />
            <el-empty v-if="completionRows.length === 0" :image-size="64" description="区间内暂无保养计划" />
          </div>
        </el-card>
      </el-col>
      <!-- 校准到期分布 -->
      <el-col :xs="24" :md="12">
        <el-card shadow="never" class="panel-card">
          <template #header>
            <div class="card-header-bar"><span>校准到期分布</span></div>
          </template>
          <div class="chart-wrap">
            <div ref="calibrationPieRef" v-show="calibrationPieData.length > 0" class="chart" />
            <el-empty v-if="calibrationPieData.length === 0" :image-size="64" description="暂无校准台账" />
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.mt12 {
  margin-top: 12px;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.filter-label {
  font-size: 13px;
  color: #57606a;
}

.filter-tip {
  font-size: 12px;
  color: #8b949e;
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

.chart-wrap {
  position: relative;
}

.chart {
  height: 280px;
}
</style>
