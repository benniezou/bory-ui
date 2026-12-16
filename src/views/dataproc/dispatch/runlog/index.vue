<template>
  <div class="app-container">
    <!-- ============ 调度批次日志(dispatch_run_log) ============ -->
    <el-form :model="batchQuery" ref="batchQueryRef" :inline="true" label-width="80px">
      <el-form-item label="调度名称" prop="dispatchName">
        <el-input v-model="batchQuery.dispatchName" placeholder="请输入" clearable style="width: 180px" @keyup.enter="handleBatchQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="batchQuery.status" placeholder="全部" clearable style="width: 120px">
          <el-option label="成功" value="0" />
          <el-option label="失败" value="1" />
          <el-option label="运行中" value="2" />
          <el-option label="已取消" value="3" />
        </el-select>
      </el-form-item>
      <el-form-item label="执行时间">
        <el-date-picker
          v-model="batchDateRange"
          type="datetimerange"
          range-separator="至"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          value-format="YYYY-MM-DD HH:mm:ss"
          style="width: 360px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleBatchQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetBatchQuery">重置</el-button>
      </el-form-item>
    </el-form>
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="warning" plain icon="Download" @click="handleBatchExport" v-hasPermi="['dispatch:runlog:export']">导出</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" :type="autoRefresh ? 'primary' : ''" plain @click="toggleAutoRefresh">
          {{ autoRefresh ? '自动刷新中' : '自动刷新' }}
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <span class="refresh-hint">每 5 秒刷新一次；有运行中的批次时会自动开启</span>
      </el-col>
    </el-row>
    <!-- 最近一次结果摘要：不必翻表即可看到最新执行成败与计数 -->
    <el-alert v-if="latestRun" :type="runAlertType(latestRun.status)" :closable="false" show-icon class="mb8">
      <template #title>
        <div class="run-summary">
          <span class="rs-head">最近执行：<b>{{ latestRun.dispatchName }}</b></span>
          <el-tag size="small" :type="runTagType(latestRun.status)">{{ runLabel(latestRun.status) }}</el-tag>
          <el-tag v-if="latestRun.phase" size="small" effect="plain" type="info">{{ phaseLabel(latestRun.phase) }}</el-tag>
          <span class="rs-item">读取 {{ latestRun.rowsRead ?? latestRun.totalCount ?? 0 }}</span>
          <span class="rs-item rs-ok">成功 {{ latestRun.successCount ?? 0 }}</span>
          <span class="rs-item rs-bad">失败 {{ latestRun.failCount ?? 0 }}</span>
          <span v-if="latestRun.batchCount" class="rs-item">批次 {{ latestRun.batchCount }}</span>
          <span v-if="latestRun.wmTo" class="rs-item">已同步至 {{ latestRun.wmTo }}</span>
          <span class="rs-item">耗时 {{ latestRun.executeTime ?? 0 }}ms</span>
          <span class="rs-item rs-time">{{ latestRun.startTime }}</span>
        </div>
      </template>
      <div v-if="latestRun.errorMsg" class="rs-err">{{ latestRun.errorMsg }}</div>
    </el-alert>
    <el-table v-loading="batchLoading" :data="batchList" border stripe>
      <el-table-column label="调度名称" align="center" prop="dispatchName" min-width="150" show-overflow-tooltip />
      <el-table-column label="源数据源" align="center" prop="sourceName" width="120" show-overflow-tooltip />
      <el-table-column label="目标表" align="center" prop="targetTable" width="120" show-overflow-tooltip />
      <el-table-column label="操作类型" align="center" prop="operationType" width="90" />
      <el-table-column label="阶段" align="center" width="90">
        <template #default="{ row }">
          <el-tag v-if="row.phase" size="small" effect="plain" :type="row.status === '2' ? 'primary' : 'info'">{{ phaseLabel(row.phase) }}</el-tag>
          <span v-else class="muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="读取" align="center" width="80">
        <template #default="{ row }">{{ row.rowsRead ?? row.totalCount ?? 0 }}</template>
      </el-table-column>
      <el-table-column label="批次数" align="center" prop="batchCount" width="80">
        <template #default="{ row }">{{ row.batchCount ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="成功" align="center" prop="successCount" width="70" />
      <el-table-column label="失败" align="center" prop="failCount" width="70">
        <template #default="{ row }">
          <span :style="{ color: row.failCount > 0 ? '#f56c6c' : '' }">{{ row.failCount }}</span>
        </template>
      </el-table-column>
      <el-table-column label="同步位置" align="center" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">
          <span v-if="row.wmFrom || row.wmTo" class="wm-range">{{ row.wmFrom || '起点' }} → {{ row.wmTo || '-' }}</span>
          <span v-else class="muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" align="center" prop="status" width="80">
        <template #default="{ row }">
          <el-tag size="small" :type="runTagType(row.status)">
            <span v-if="row.status === '2'" class="dot-running" />{{ runLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="耗时(ms)" align="center" prop="executeTime" width="90" />
      <el-table-column label="开始时间" align="center" prop="startTime" width="160" />
      <el-table-column label="操作" align="center" width="200" fixed="right" class-name="small-padding fixed-width">
        <template #default="{ row }">
          <el-button link type="primary" icon="View" @click="handleBatchDetail(row)">详情</el-button>
          <el-button v-if="row.status === '2'" link type="danger" icon="CircleClose" @click="handleCancel(row)" v-hasPermi="['dispatch:info:execute']">取消</el-button>
          <el-button v-if="row.status === '1'" link type="warning" icon="RefreshRight" @click="handleRerun(row)" v-hasPermi="['dispatch:runlog:rerun']">重跑</el-button>
        </template>
      </el-table-column>
    </el-table>
    <pagination v-show="batchTotal > 0" :total="batchTotal" v-model:page="batchQuery.pageNum" v-model:limit="batchQuery.pageSize" @pagination="getBatchList()" />

    <!-- 批次日志详情 -->
    <el-dialog title="批次运行详情" v-model="batchDetailOpen" width="760px" append-to-body>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="调度名称">{{ batchDetail.dispatchName }}</el-descriptions-item>
        <el-descriptions-item label="批次号">{{ batchDetail.id }}</el-descriptions-item>
        <el-descriptions-item label="操作类型">{{ batchDetail.operationType }}</el-descriptions-item>
        <el-descriptions-item label="源数据源">{{ batchDetail.sourceName }}</el-descriptions-item>
        <el-descriptions-item label="目标数据源">{{ batchDetail.targetName }}</el-descriptions-item>
        <el-descriptions-item label="目标表">{{ batchDetail.targetTable }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag size="small" :type="runTagType(batchDetail.status)">{{ runLabel(batchDetail.status) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="阶段">{{ phaseLabel(batchDetail.phase) }}</el-descriptions-item>
        <el-descriptions-item label="读取行">{{ batchDetail.rowsRead ?? batchDetail.totalCount }}</el-descriptions-item>
        <el-descriptions-item label="提交批次">{{ batchDetail.batchCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="成功/失败">{{ batchDetail.successCount }} / {{ batchDetail.failCount }}</el-descriptions-item>
        <el-descriptions-item label="同步位置">{{ batchDetail.wmFrom || '首次' }} → {{ batchDetail.wmTo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="开始时间">{{ batchDetail.startTime }}</el-descriptions-item>
        <el-descriptions-item label="结束时间">{{ batchDetail.endTime }}</el-descriptions-item>
        <el-descriptions-item label="耗时">{{ batchDetail.executeTime }} ms</el-descriptions-item>
        <el-descriptions-item label="速率">{{ throughputLabel(batchDetail) }}</el-descriptions-item>
        <el-descriptions-item label="错误信息" :span="2">{{ batchDetail.errorMsg }}</el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button v-if="batchDetail.status === '2'" type="danger" @click="handleCancel(batchDetail)" v-hasPermi="['dispatch:info:execute']">取消执行</el-button>
        <el-button @click="batchDetailOpen = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="DispatchLog">
/**
 * 运行日志 - 调度批次(dispatch_run_log)
 * 以查询/详情为主，日志由调度自动写入；失败批次支持一键重跑。
 */
import type { DispatchLog } from '@/types/api/dataproc/dispatch/runlog'
import { listRunLog, rerunDispatch } from '@/api/dataproc/dispatch/runlog'
import { cancelDispatch } from '@/api/dataproc/dispatch/info'

const { proxy } = getCurrentInstance()

/* ========== 调度批次日志 ========== */
const batchList = ref<DispatchLog[]>([])
const batchLoading = ref(false)
const batchTotal = ref(0)
const batchQuery = reactive({ pageNum: 1, pageSize: 10, dispatchName: undefined, status: undefined } as any)
const batchDateRange = ref<string[]>([])
const batchDetailOpen = ref(false)
const batchDetail = ref<DispatchLog>({})
/* 列表按 gmt_create 倒序（后端 DispatchLog::getGmtCreate），首行即最近一次执行 */
const latestRun = computed<DispatchLog | null>(() => (batchList.value.length ? batchList.value[0] : null))

/** status: 0成功 1失败 2运行中 3已取消 */
function runLabel(status?: string) {
  return status === '0' ? '成功' : status === '1' ? '失败' : status === '2' ? '运行中' : status === '3' ? '已取消' : '未知'
}
function runTagType(status?: string) {
  return status === '0' ? 'success' : status === '1' ? 'danger' : status === '2' ? 'primary' : status === '3' ? 'warning' : 'info'
}
function runAlertType(status?: string) {
  return status === '0' ? 'success' : status === '1' ? 'error' : status === '2' ? 'info' : 'warning'
}
function phaseLabel(phase?: string) {
  const map: Record<string, string> = { PREPARING: '准备中', READING: '读取源', WRITING: '写入中', DONE: '已完成', CANCELED: '已取消', FAILED: '已失败', PARTIAL: '部分行已落库' }
  return phase ? map[phase] || phase : '-'
}
/** 行/秒：读取行数 ÷ 耗时，运行中的批次不显示(数据还在动) */
function throughputLabel(row: DispatchLog) {
  const rows = row.rowsRead ?? row.totalCount ?? 0
  const ms = row.executeTime ?? 0
  if (!rows || !ms || row.status === '2') return '-'
  const rate = (rows * 1000) / ms
  return (rate >= 1000 ? (rate / 1000).toFixed(1) + 'k' : Math.round(rate)) + ' 行/秒'
}

/* 自动刷新：手动开关 + 存在运行中批次时自动开启 */
const autoRefresh = ref(false)
let refreshTimer: ReturnType<typeof setInterval> | null = null
function startRefresh() {
  if (refreshTimer) return
  refreshTimer = setInterval(() => { getBatchList(true) }, 5000)
}
function stopRefresh() {
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null }
}
function toggleAutoRefresh() {
  autoRefresh.value = !autoRefresh.value
  if (autoRefresh.value) startRefresh()
  else stopRefresh()
}
function syncRefreshWithList() {
  const hasRunning = batchList.value.some((r: DispatchLog) => r.status === '2')
  if (hasRunning && !refreshTimer) { autoRefresh.value = true; startRefresh() }
  else if (!hasRunning && autoRefresh.value && !batchQuery.status) { autoRefresh.value = false; stopRefresh() }
}

/** 后端按 params.beginTime / endTime 过滤 start_time */
function buildQuery() {
  const q: any = { ...batchQuery }
  if (batchDateRange.value && batchDateRange.value.length === 2) {
    q.params = { beginTime: batchDateRange.value[0], endTime: batchDateRange.value[1] }
  }
  return q
}

function getBatchList(silent = false) {
  if (!silent) batchLoading.value = true
  listRunLog(buildQuery()).then(res => {
    batchList.value = res.rows
    batchTotal.value = res.total
    batchLoading.value = false
    syncRefreshWithList()
  }).catch(() => { batchLoading.value = false })
}
function handleBatchQuery() { batchQuery.pageNum = 1; getBatchList() }
function resetBatchQuery() { batchDateRange.value = []; proxy.resetForm('batchQueryRef'); handleBatchQuery() }
function handleBatchDetail(row: DispatchLog) { batchDetail.value = row; batchDetailOpen.value = true }
function handleBatchExport() {
  proxy.download('dispatch/runlog/export', buildQuery(), `runlog_${Date.now()}.xlsx`)
}
function handleRerun(row: DispatchLog) {
  proxy.$modal.confirm(`确认重跑调度 "${row.dispatchName}"？`).then(() => rerunDispatch(row.dispatchId!)).then(() => {
    proxy.$modal.msgSuccess('已触发重跑')
    getBatchList()
  }).catch(() => {})
}
/** 取消运行中的批次：已提交的批次不回滚，只停止后续读取与写入 */
function handleCancel(row: DispatchLog) {
  if (!row.id) return
  proxy.$modal.confirm(`确认取消批次 ${row.id}？已写入的数据会保留，未写入的部分不再继续。`).then(() => cancelDispatch(row.id!)).then(() => {
    proxy.$modal.msgSuccess('取消请求已发送')
    setTimeout(() => getBatchList(true), 800)
  }).catch(() => {})
}

/* ========== 初始化 ========== */
getBatchList()
onUnmounted(stopRefresh)
</script>

<style scoped>
.run-summary { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.rs-head b { margin: 0 2px; }
.rs-item { font-size: 13px; color: #606266; }
.rs-ok { color: #67c23a; }
.rs-bad { color: #f56c6c; }
.rs-time { color: #909399; font-size: 12px; }
.rs-err { margin-top: 4px; font-size: 12px; color: #f56c6c; word-break: break-all; }
.refresh-hint { font-size: 12px; color: #909399; line-height: 32px; }
.muted { color: #c0c4cc; }
.wm-range { font-size: 12px; color: #606266; }
.dot-running { display: inline-block; width: 6px; height: 6px; margin-right: 4px; border-radius: 50%; background: #409eff; animation: dispatch-blink 1s ease-in-out infinite; }
@keyframes dispatch-blink { 0%, 100% { opacity: 1 } 50% { opacity: .25 } }
</style>
