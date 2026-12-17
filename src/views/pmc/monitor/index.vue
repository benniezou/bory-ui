<script setup lang="ts" name="PmcMonitor">
/**
 * PMC 计划跟踪（监控看板）
 *
 * - 顶部指标卡 + 分车间小表取 overview.factory / siteSnapshots（全厂快照行 siteId='0'）；
 *   库中从未生成快照时 snapshotDate 为 null，快照区块走空态，其余分片照常渲染
 * - 「待下达」= taskOrdered − taskReleased（VO 无独立字段，由快照列现算并标注口径）；
 *   头表无「今日产出」独立字段，产出取 completedQty（完工数量合计，快照日口径）
 * - 漏斗取 overview.taskFunnel（字典 erp_pmc_schedule_task_status），趋势走 GET /pmc/monitor/trend（days 上限 90，后端截断）
 * - 预警处理：确认 PUT /alert/{id}/ack；关闭 PUT /alert/{id}/close?remark=（处理说明后端必填，前端同规则校验）
 * - 生成快照 / 预警扫描同挂 pmc:monitor:snapshot 权限，返回 data 为写入行数
 */
import * as echarts from 'echarts'
import type { PmcMonitorAlert, PmcMonitorAlertQuery, PmcMonitorFunnelStat, PmcMonitorOverview, PmcMonitorTrend } from '@/types/api/pmc/monitor'
import {
  ackMonitorAlert,
  closeMonitorAlert,
  createMonitorSnapshot,
  getMonitorAlert,
  getMonitorOverview,
  getMonitorTrend,
  listMonitorAlert,
  scanMonitorAlert,
} from '@/api/pmc/monitor'

const { proxy } = getCurrentInstance() as any
const { erp_pmc_alert_type, erp_pmc_alert_severity, erp_pmc_alert_status, erp_pmc_schedule_task_status } = useDict(
  'erp_pmc_alert_type',
  'erp_pmc_alert_severity',
  'erp_pmc_alert_status',
  'erp_pmc_schedule_task_status',
)

/** 数字占位：null/undefined 一律显示 - 而不是 NaN */
function num(value?: number | null, unit = ''): string {
  return value == null ? '-' : `${value}${unit}`
}

function rateText(done?: number | null, plan?: number | null): string {
  const d = Number(done)
  const p = Number(plan)
  if (done == null || plan == null || !p) return '-'
  return `${((d / p) * 100).toFixed(1)}%`
}

// ===== 态势总览 =====
const overviewLoading = ref(false)
const overview = ref<PmcMonitorOverview>()
const funnelChartRef = ref<HTMLElement>()
let funnelChart: echarts.ECharts | undefined

/** 「待下达」= 已建工单任务数 − 已下达任务数（快照列现算） */
const pendingRelease = computed<number | null>(() => {
  const f = overview.value?.factory
  if (!f || f.taskOrdered == null || f.taskReleased == null) return null
  return Math.max(f.taskOrdered - f.taskReleased, 0)
})

const kpiCards = computed(() => {
  const f = overview.value?.factory
  return [
    { key: 'completed', title: '已完工任务', value: num(f?.taskCompleted), foot: `任务总数 ${num(f?.taskTotal)}`, tone: '' },
    { key: 'release', title: '待下达任务', value: num(pendingRelease.value), foot: '已建工单 − 已下达', tone: 'warn' },
    { key: 'delayed', title: '延期任务', value: num(f?.taskDelayed), foot: '计划完工日已过且未完工', tone: 'danger' },
    { key: 'shortage', title: '缺料工单', value: num(f?.orderShortage), foot: '备料状态 PARTIAL 工单', tone: 'danger' },
    { key: 'output', title: '完工数量', value: num(f?.completedQty), foot: `计划数量 ${num(f?.planQty)} · 达成 ${rateText(f?.completedQty, f?.planQty)}`, tone: 'primary' },
    { key: 'alert', title: 'OPEN 预警', value: num(overview.value?.openAlertTotal), foot: '待处理预警合计', tone: 'danger' },
  ]
})

function dictLabel(options: { value: string; label: string }[] | undefined, value?: string): string {
  if (!value) return '-'
  return options?.find((d) => d.value === value)?.label || value
}

function renderFunnel() {
  if (!funnelChartRef.value) return
  funnelChart?.dispose()
  funnelChart = echarts.init(funnelChartRef.value)
  const data = (overview.value?.taskFunnel || [])
    .map((item: PmcMonitorFunnelStat) => ({ name: dictLabel(erp_pmc_schedule_task_status.value, item.taskStatus), value: Number(item.taskCount) || 0 }))
    .sort((a: { name: string; value: number }, b: { name: string; value: number }) => b.value - a.value)
  funnelChart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c}' },
    series: [
      {
        type: 'funnel',
        left: '8%',
        width: '84%',
        top: 12,
        bottom: 12,
        minSize: '12%',
        sort: 'descending',
        gap: 2,
        label: { show: true, position: 'inside', formatter: '{b} {c}' },
        itemStyle: { borderColor: '#fff', borderWidth: 1 },
        data,
      },
    ],
  })
}

const funnelEmpty = computed(() => !(overview.value?.taskFunnel || []).length)

function loadOverview() {
  overviewLoading.value = true
  getMonitorOverview()
    .then((res) => {
      overview.value = res.data || {}
    })
    .finally(() => {
      overviewLoading.value = false
    })
}

// ===== 按日趋势 =====
const trendDays = ref(14)
const trendLoading = ref(false)
const trend = ref<PmcMonitorTrend[]>([])
const trendChartRef = ref<HTMLElement>()
let trendChart: echarts.ECharts | undefined

function loadTrend() {
  trendLoading.value = true
  getMonitorTrend(trendDays.value)
    .then((res) => {
      trend.value = res.data || []
    })
    .finally(() => {
      trendLoading.value = false
    })
}

function pointValue(value?: number | null): number | null {
  return value == null ? null : Number(value)
}

function renderTrend() {
  if (!trendChartRef.value) return
  trendChart?.dispose()
  trendChart = echarts.init(trendChartRef.value)
  trendChart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['完工任务', '延期任务', '新增预警'], top: 0 },
    grid: { left: 48, right: 24, top: 32, bottom: 28 },
    xAxis: { type: 'category', data: trend.value.map((p: PmcMonitorTrend) => p.snapshotDate || '-') },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      { name: '完工任务', type: 'line', smooth: true, data: trend.value.map((p: PmcMonitorTrend) => pointValue(p.taskCompleted)) },
      { name: '延期任务', type: 'line', smooth: true, itemStyle: { color: '#e6a23c' }, data: trend.value.map((p: PmcMonitorTrend) => pointValue(p.taskDelayed)) },
      { name: '新增预警', type: 'line', smooth: true, itemStyle: { color: '#f56c6c' }, data: trend.value.map((p: PmcMonitorTrend) => pointValue(p.alertNewCount)) },
    ],
  })
}

watch(trendDays, () => loadTrend())
// 图表依赖异步数据：拿到分片后再渲染
watch(overview, () => nextTick(renderFunnel))
watch(trend, () => nextTick(renderTrend))

function handleResize() {
  funnelChart?.resize()
  trendChart?.resize()
}

// ===== 工具动作：快照 / 扫描 =====
const snapshotLoading = ref(false)
const scanLoading = ref(false)

function handleSnapshot() {
  snapshotLoading.value = true
  createMonitorSnapshot()
    .then((res) => {
      proxy?.$modal.msgSuccess(`快照生成完成，写入 ${res.data ?? 0} 行`)
      loadOverview()
      loadTrend()
      getList()
    })
    .finally(() => {
      snapshotLoading.value = false
    })
}

function handleScan() {
  scanLoading.value = true
  scanMonitorAlert()
    .then((res) => {
      proxy?.$modal.msgSuccess(`预警扫描完成，写入 ${res.data ?? 0} 行`)
      loadOverview()
      getList()
    })
    .finally(() => {
      scanLoading.value = false
    })
}

// ===== 预警列表 =====
const alertLoading = ref(false)
const alertList = ref<PmcMonitorAlert[]>([])
const alertTotal = ref(0)
const query = reactive<PmcMonitorAlertQuery>({
  pageNum: 1,
  pageSize: 10,
  alertType: undefined,
  severity: undefined,
  alertStatus: undefined,
  bizNo: undefined,
  keyword: undefined,
})

function getList() {
  alertLoading.value = true
  listMonitorAlert({ ...query })
    .then((res) => {
      alertList.value = res.rows || []
      alertTotal.value = res.total || 0
    })
    .finally(() => {
      alertLoading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy?.resetForm('alertQueryRef')
  handleQuery()
}

/** 确认：OPEN → ACKED */
function handleAck(row: PmcMonitorAlert) {
  if (!row.id) return
  proxy?.$modal
    .confirm(`是否确认预警「${row.alertNo || ''}」？确认后状态变为已确认。`)
    .then(() => ackMonitorAlert(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('预警已确认')
      getList()
      loadOverview()
    })
    .catch(() => {})
}

/** 关闭：处理说明必填（后端同样校验） */
const closeVisible = ref(false)
const closeSubmitting = ref(false)
const closeFormRef = ref()
const closeTarget = ref<PmcMonitorAlert>({})
const closeForm = reactive({ remark: '' })
const closeRules = {
  remark: [{ required: true, message: '处理说明不能为空', trigger: 'blur' }],
}

function handleClose(row: PmcMonitorAlert) {
  closeTarget.value = row
  closeForm.remark = ''
  closeVisible.value = true
  nextTick(() => closeFormRef.value?.clearValidate())
}

function submitClose() {
  closeFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid || !closeTarget.value.id) return
      closeSubmitting.value = true
      closeMonitorAlert(closeTarget.value.id!, closeForm.remark.trim())
        .then(() => {
          proxy?.$modal.msgSuccess('预警已关闭')
          closeVisible.value = false
          getList()
          loadOverview()
        })
        .finally(() => {
          closeSubmitting.value = false
        })
    })
}

/** 详情 */
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<PmcMonitorAlert>({})

function openDetail(row: PmcMonitorAlert) {
  if (!row.id) return
  detail.value = row
  detailVisible.value = true
  detailLoading.value = true
  getMonitorAlert(row.id)
    .then((res) => {
      detail.value = res.data || row
    })
    .finally(() => {
      detailLoading.value = false
    })
}

function refreshAll() {
  loadOverview()
  loadTrend()
  getList()
}

onMounted(() => {
  refreshAll()
  window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  funnelChart?.dispose()
  trendChart?.dispose()
})
</script>

<template>
  <div class="app-container">
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pmc:monitor:snapshot']" type="primary" plain icon="Camera" :loading="snapshotLoading" @click="handleSnapshot">
          生成快照
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button v-hasPermi="['pmc:monitor:snapshot']" type="warning" plain icon="Search" :loading="scanLoading" @click="handleScan">
          预警扫描
        </el-button>
      </el-col>
      <right-toolbar @query-table="refreshAll" />
    </el-row>

    <!-- 指标卡 -->
    <el-row v-loading="overviewLoading" :gutter="12">
      <el-col v-for="card in kpiCards" :key="card.key" :xs="12" :sm="8" :md="6" :lg="4">
        <el-card shadow="never" class="kpi-card">
          <div class="kpi-title">{{ card.title }}</div>
          <div class="kpi-value" :class="card.tone">{{ card.value }}</div>
          <div class="kpi-foot">{{ overview?.snapshotDate ? `快照日 ${overview.snapshotDate}` : '暂无快照' }} · {{ card.foot }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="12" class="mt8">
      <!-- 分车间小表 -->
      <el-col :xs="24" :lg="14">
        <el-card shadow="never" class="panel-card">
          <template #header>分车间执行情况</template>
          <el-table v-if="(overview?.siteSnapshots || []).length" :data="overview?.siteSnapshots || []" size="small" border>
            <el-table-column label="车间" prop="siteName" min-width="120" show-overflow-tooltip />
            <el-table-column label="任务数" prop="taskTotal" width="76" align="center" />
            <el-table-column label="已下达" prop="taskReleased" width="76" align="center" />
            <el-table-column label="已完工" prop="taskCompleted" width="76" align="center" />
            <el-table-column label="延期" width="66" align="center">
              <template #default="scope">
                <span :class="Number(scope.row.taskDelayed) > 0 ? 'text-danger' : ''">{{ scope.row.taskDelayed ?? '-' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="缺料工单" width="86" align="center">
              <template #default="scope">
                <span :class="Number(scope.row.orderShortage) > 0 ? 'text-danger' : ''">{{ scope.row.orderShortage ?? '-' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="达成率" width="80" align="center">
              <template #default="scope">{{ rateText(scope.row.completedQty, scope.row.planQty) }}</template>
            </el-table-column>
          </el-table>
          <el-empty v-else description="暂无快照数据，可点击「生成快照」" :image-size="60" />
        </el-card>
      </el-col>

      <!-- 任务状态漏斗 -->
      <el-col :xs="24" :lg="10">
        <el-card shadow="never" class="panel-card">
          <template #header>排程任务状态漏斗</template>
          <div v-show="!funnelEmpty" ref="funnelChartRef" class="chart-box" />
          <el-empty v-if="funnelEmpty" description="暂无任务状态数据" :image-size="60" />
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="12" class="mt8">
      <!-- 按日趋势 -->
      <el-col :xs="24" :lg="16">
        <el-card shadow="never" class="panel-card">
          <template #header>
            <div class="panel-header">
              <span>按日趋势</span>
              <el-radio-group v-model="trendDays" size="small">
                <el-radio-button :value="7">7天</el-radio-button>
                <el-radio-button :value="14">14天</el-radio-button>
                <el-radio-button :value="30">30天</el-radio-button>
                <el-radio-button :value="90">90天</el-radio-button>
              </el-radio-group>
            </div>
          </template>
          <div v-loading="trendLoading" class="chart-box" style="height: 300px">
            <div v-show="trend.length" ref="trendChartRef" style="width: 100%; height: 100%" />
            <el-empty v-if="!trend.length" description="暂无趋势数据" :image-size="60" />
          </div>
        </el-card>
      </el-col>

      <!-- MRP 缺料概况 -->
      <el-col :xs="24" :lg="8">
        <el-card shadow="never" class="panel-card">
          <template #header>MRP 缺料概况</template>
          <el-descriptions :column="1" size="small" border>
            <el-descriptions-item label="当前启用计划">{{ overview?.mrpPlanNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="缺料物料种类">
              <span :class="(overview?.mrpShortageMaterialCount ?? 0) > 0 ? 'text-danger' : ''">
                {{ num(overview?.mrpShortageMaterialCount) }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="口径说明">最近一次成功 MRP 批次的计划层缺料，与齐套检查的分工单缺料口径不同</el-descriptions-item>
          </el-descriptions>
          <el-divider content-position="left">OPEN 预警分布</el-divider>
          <el-table v-if="(overview?.alertStats || []).length" :data="overview?.alertStats || []" size="small" border>
            <el-table-column label="类型" align="center">
              <template #default="scope">
                <dict-tag :options="erp_pmc_alert_type" :value="scope.row.alertType" />
              </template>
            </el-table-column>
            <el-table-column label="严重度" width="90" align="center">
              <template #default="scope">
                <dict-tag :options="erp_pmc_alert_severity" :value="scope.row.severity" />
              </template>
            </el-table-column>
            <el-table-column label="数量" prop="alertCount" width="80" align="center" />
          </el-table>
          <el-empty v-else description="暂无 OPEN 预警" :image-size="48" />
        </el-card>
      </el-col>
    </el-row>

    <!-- 预警区 -->
    <el-card shadow="never" class="panel-card mt8">
      <template #header>异常预警</template>
      <el-form ref="alertQueryRef" :model="query" inline>
        <el-form-item label="类型" prop="alertType">
          <el-select v-model="query.alertType" placeholder="全部" clearable style="width: 130px">
            <el-option v-for="item in erp_pmc_alert_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="严重度" prop="severity">
          <el-select v-model="query.severity" placeholder="全部" clearable style="width: 110px">
            <el-option v-for="item in erp_pmc_alert_severity" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态" prop="alertStatus">
          <el-select v-model="query.alertStatus" placeholder="全部" clearable style="width: 110px">
            <el-option v-for="item in erp_pmc_alert_status" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="关联单号" prop="bizNo">
          <el-input v-model="query.bizNo" placeholder="模糊" clearable style="width: 150px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字" prop="keyword">
          <el-input v-model="query.keyword" placeholder="标题/内容" clearable style="width: 150px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="alertLoading" :data="alertList" border size="small">
        <el-table-column label="预警单号" prop="alertNo" width="150" show-overflow-tooltip />
        <el-table-column label="类型" width="90" align="center">
          <template #default="scope">
            <dict-tag :options="erp_pmc_alert_type" :value="scope.row.alertType" />
          </template>
        </el-table-column>
        <el-table-column label="严重度" width="85" align="center">
          <template #default="scope">
            <dict-tag :options="erp_pmc_alert_severity" :value="scope.row.severity" />
          </template>
        </el-table-column>
        <el-table-column label="状态" width="85" align="center">
          <template #default="scope">
            <dict-tag :options="erp_pmc_alert_status" :value="scope.row.alertStatus" />
          </template>
        </el-table-column>
        <el-table-column label="关联单号" prop="bizNo" width="140" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.bizNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="物料" min-width="150" show-overflow-tooltip>
          <template #default="scope">{{ [scope.row.materialCode, scope.row.materialName].filter(Boolean).join(' ') || '-' }}</template>
        </el-table-column>
        <el-table-column label="预警标题" prop="alertTitle" min-width="200" show-overflow-tooltip />
        <el-table-column label="产生时间" prop="gmtCreate" width="160" align="center">
          <template #default="scope">{{ scope.row.gmtCreate || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180" align="center" fixed="right">
          <template #default="scope">
            <el-button v-hasPermi="['pmc:monitor:query']" link type="info" @click="openDetail(scope.row)">详情</el-button>
            <el-button
              v-if="scope.row.alertStatus === 'OPEN'"
              v-hasPermi="['pmc:monitor:handle']"
              link
              type="primary"
              @click="handleAck(scope.row)"
            >确认</el-button>
            <el-button
              v-if="scope.row.alertStatus !== 'CLOSED'"
              v-hasPermi="['pmc:monitor:handle']"
              link
              type="warning"
              @click="handleClose(scope.row)"
            >关闭</el-button>
          </template>
        </el-table-column>
      </el-table>

      <pagination
        v-show="alertTotal > 0"
        v-model:page="query.pageNum"
        v-model:limit="query.pageSize"
        :total="alertTotal"
        @pagination="getList"
      />
    </el-card>

    <!-- 关闭预警 -->
    <el-dialog v-model="closeVisible" title="关闭预警" width="520px" append-to-body>
      <el-form ref="closeFormRef" :model="closeForm" :rules="closeRules" label-width="80px">
        <el-form-item label="预警单号">
          <span>{{ closeTarget.alertNo || '-' }}</span>
        </el-form-item>
        <el-form-item label="处理说明" prop="remark">
          <el-input v-model="closeForm.remark" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="必填：说明处理结论与后续动作" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="closeSubmitting" @click="submitClose">确 定</el-button>
        <el-button @click="closeVisible = false">取 消</el-button>
      </template>
    </el-dialog>

    <!-- 预警详情 -->
    <el-dialog v-model="detailVisible" title="预警详情" width="720px" append-to-body>
      <div v-loading="detailLoading">
        <el-descriptions :column="2" size="small" border>
          <el-descriptions-item label="预警单号">{{ detail.alertNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <dict-tag :options="erp_pmc_alert_status" :value="detail.alertStatus" />
          </el-descriptions-item>
          <el-descriptions-item label="类型">
            <dict-tag :options="erp_pmc_alert_type" :value="detail.alertType" />
          </el-descriptions-item>
          <el-descriptions-item label="严重度">
            <dict-tag :options="erp_pmc_alert_severity" :value="detail.severity" />
          </el-descriptions-item>
          <el-descriptions-item label="关联对象">{{ [detail.bizType, detail.bizNo].filter(Boolean).join(' / ') || '-' }}</el-descriptions-item>
          <el-descriptions-item label="物料">{{ [detail.materialCode, detail.materialName].filter(Boolean).join(' ') || '-' }}</el-descriptions-item>
          <el-descriptions-item label="标题" :span="2">{{ detail.alertTitle || '-' }}</el-descriptions-item>
          <el-descriptions-item label="明细" :span="2">{{ detail.alertContent || '-' }}</el-descriptions-item>
          <el-descriptions-item label="确认人/时间">{{ [detail.ackBy, detail.ackTime].filter(Boolean).join(' ') || '-' }}</el-descriptions-item>
          <el-descriptions-item label="关闭人/时间">{{ [detail.closeBy, detail.closeTime].filter(Boolean).join(' ') || '-' }}</el-descriptions-item>
          <el-descriptions-item label="处理说明" :span="2">{{ detail.handleRemark || '-' }}</el-descriptions-item>
          <el-descriptions-item label="产生时间">{{ detail.gmtCreate || '-' }}</el-descriptions-item>
          <el-descriptions-item label="创建人">{{ detail.createBy || '-' }}</el-descriptions-item>
        </el-descriptions>
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关 闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.kpi-card {
  margin-bottom: 8px;
}
.kpi-title {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.kpi-value {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 600;
}
.kpi-value.warn {
  color: var(--el-color-warning);
}
.kpi-value.danger {
  color: var(--el-color-danger);
}
.kpi-value.primary {
  color: var(--el-color-primary);
}
.kpi-foot {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
.panel-card :deep(.el-card__header) {
  padding: 10px 16px;
  font-weight: 600;
}
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.chart-box {
  width: 100%;
  height: 260px;
}
.text-danger {
  color: var(--el-color-danger);
  font-weight: 600;
}
.mt8 {
  margin-top: 8px;
}
</style>
