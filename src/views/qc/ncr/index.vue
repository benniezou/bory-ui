<script setup lang="ts" name="QcNcr">
/**
 * 不合格品单（NCR）列表
 *
 * - 检验判定冻结数量时自动建单，状态 OPEN → REVIEWING → DISPOSING → CLOSED（驳回回 OPEN）
 * - 处置与库存转换同事务：RTV/SCRAP → REJECTED，CONCESSION/DOWNGRADE → AVAILABLE，REWORK 保留 HOLD
 * - 统计含各状态数量与未关闭冻结总量，便于跟踪待处置风险敞口
 */
import type { QcNcr, QcNcrQueryParams, QcNcrStats } from '@/types/api/qc/ncr'
import { approveNcrReview, getNcrStats, listNcr, rejectNcrReview, submitNcrReview } from '@/api/qc/ncr'
import NcrDisposeDialog from './components/NcrDisposeDialog.vue'

const { proxy } = getCurrentInstance()
const { qc_ncr_status, qc_defect_level, qc_disposition_type } = useDict(
  'qc_ncr_status',
  'qc_defect_level',
  'qc_disposition_type',
)

const list = ref<QcNcr[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const stats = reactive<QcNcrStats>({
  openCount: 0,
  reviewingCount: 0,
  disposingCount: 0,
  closedCount: 0,
  openHoldQty: 0,
})

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  ncrNo: undefined,
  materialCode: undefined,
  defectLevel: undefined,
  ncrStatus: undefined,
  dispositionType: undefined,
} as QcNcrQueryParams)

const disposeDialogRef = ref()

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0'
  return Number(value).toFixed(3)
}

function getList() {
  loading.value = true
  listNcr(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function getStats() {
  getNcrStats().then((res) => {
    Object.assign(stats, res.data || {})
  })
}

function refresh() {
  getList()
  getStats()
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  handleQuery()
}

function isClosed(row: QcNcr): boolean {
  return row.ncrStatus === 'CLOSED'
}

function handleSubmitReview(row: QcNcr) {
  proxy.$modal
    .confirm(`是否将不合格品单「${row.ncrNo}」提交评审？提交后进入评审中状态。`)
    .then(() => submitNcrReview(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已提交评审')
      refresh()
    })
    .catch(() => {})
}

function handleApprove(row: QcNcr) {
  proxy.$modal
    .confirm(`是否审批通过「${row.ncrNo}」？通过后进入处置执行。`)
    .then(() => approveNcrReview(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('评审已通过')
      refresh()
    })
    .catch(() => {})
}

function handleReject(row: QcNcr) {
  proxy.$modal
    .confirm(`是否驳回「${row.ncrNo}」的评审？驳回后退回待评审状态。`)
    .then(() => rejectNcrReview(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已驳回')
      refresh()
    })
    .catch(() => {})
}

function handleDispose(row: QcNcr) {
  disposeDialogRef.value.open(row)
}

refresh()
</script>

<template>
  <div class="app-container">
    <el-row :gutter="16" class="mb16">
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">待评审</div>
          <div class="stat-value text-warning">{{ stats.openCount }}</div>
          <div class="stat-desc">未关闭冻结量: {{ fmt(stats.openHoldQty) }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">评审中</div>
          <div class="stat-value text-primary">{{ stats.reviewingCount }}</div>
          <div class="stat-desc">待审批通过或驳回</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">处置执行中</div>
          <div class="stat-value text-warning">{{ stats.disposingCount }}</div>
          <div class="stat-desc">待选择处置方式并关闭</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">已关闭</div>
          <div class="stat-value text-success">{{ stats.closedCount }}</div>
          <div class="stat-desc">处置完成、库存已转换</div>
        </el-card>
      </el-col>
    </el-row>

    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="82px">
      <el-form-item label="NCR单号" prop="ncrNo">
        <el-input v-model="query.ncrNo" placeholder="请输入NCR单号" clearable style="width: 175px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="物料编码" prop="materialCode">
        <el-input v-model="query.materialCode" placeholder="物料编码/名称" clearable style="width: 165px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="缺陷等级" prop="defectLevel">
        <el-select v-model="query.defectLevel" placeholder="全部等级" clearable style="width: 125px">
          <el-option v-for="item in qc_defect_level" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="单据状态" prop="ncrStatus">
        <el-select v-model="query.ncrStatus" placeholder="全部状态" clearable style="width: 140px">
          <el-option v-for="item in qc_ncr_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="处置方式" prop="dispositionType">
        <el-select v-model="query.dispositionType" placeholder="全部处置" clearable style="width: 140px">
          <el-option v-for="item in qc_disposition_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Refresh" @click="refresh" v-hasPermi="['quality:ncr:list']">刷新统计</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list">
      <el-table-column label="NCR单号" prop="ncrNo" width="180" fixed="left" show-overflow-tooltip />
      <el-table-column label="来源" prop="sourceType" width="90" align="center" />
      <el-table-column label="物料信息" min-width="190" show-overflow-tooltip>
        <template #default="scope">
          <div class="font-bold">{{ scope.row.materialCode }}</div>
          <div class="text-muted">{{ scope.row.materialName }}</div>
        </template>
      </el-table-column>
      <el-table-column label="批次号" width="140" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.batchNo || '无批次' }}</template>
      </el-table-column>
      <el-table-column label="不良 / 冻结 / 已处置" width="185" align="right">
        <template #default="scope">
          <span class="text-danger font-bold">{{ fmt(scope.row.qtyNg) }}</span> /
          <span class="text-warning">{{ fmt(scope.row.qtyHold) }}</span> /
          <span class="text-success">{{ fmt(scope.row.qtyDisposed) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="缺陷等级" width="95" align="center">
        <template #default="scope">
          <dict-tag :options="qc_defect_level" :value="scope.row.defectLevel" />
        </template>
      </el-table-column>
      <el-table-column label="不合格现象" prop="defectSummary" min-width="200" show-overflow-tooltip />
      <el-table-column label="处置方式" width="120" align="center">
        <template #default="scope">
          <dict-tag :options="qc_disposition_type" :value="scope.row.dispositionType" />
        </template>
      </el-table-column>
      <el-table-column label="单据状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="qc_ncr_status" :value="scope.row.ncrStatus" />
        </template>
      </el-table-column>
      <el-table-column label="处理人 / 关闭时间" width="185" align="center">
        <template #default="scope">
          <div>{{ scope.row.handlerName || '-' }}</div>
          <small class="text-muted">{{ scope.row.closedAt || '-' }}</small>
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="230" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            v-if="scope.row.ncrStatus === 'OPEN'"
            link
            type="primary"
            icon="Promotion"
            @click="handleSubmitReview(scope.row)"
            v-hasPermi="['quality:ncr:dispose']"
          >
            提交评审
          </el-button>
          <template v-if="scope.row.ncrStatus === 'REVIEWING'">
            <el-button link type="success" icon="Check" @click="handleApprove(scope.row)" v-hasPermi="['quality:ncr:dispose']">通过</el-button>
            <el-button link type="danger" icon="Close" @click="handleReject(scope.row)" v-hasPermi="['quality:ncr:dispose']">驳回</el-button>
          </template>
          <el-button
            v-if="!isClosed(scope.row)"
            link
            type="warning"
            icon="Finished"
            @click="handleDispose(scope.row)"
            v-hasPermi="['quality:ncr:dispose']"
          >
            处置
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <NcrDisposeDialog ref="disposeDialogRef" @success="refresh" />
  </div>
</template>

<style scoped>
.mb16 {
  margin-bottom: 16px;
}
.font-bold {
  font-weight: 600;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
.text-success {
  color: #67c23a;
}
.text-warning {
  color: #e6a23c;
}
.text-danger {
  color: #f56c6c;
}
.text-primary {
  color: #409eff;
}
.stat-card .stat-title {
  font-size: 13px;
  color: #606266;
}
.stat-card .stat-value {
  font-size: 26px;
  font-weight: 700;
  margin: 6px 0;
}
.stat-card .stat-desc {
  font-size: 12px;
  color: #909399;
}
</style>
