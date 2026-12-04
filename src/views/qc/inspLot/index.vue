<script setup lang="ts" name="QcInspLot">
/**
 * 检验批列表
 *
 * - 收货过账命中启用基线时建批，库存同步落 IQC_PENDING
 * - 判定在服务端一次事务内完成「库存 IQC_PENDING → AVAILABLE/HOLD + NCR 生成」
 * - 放行异常态（FAILED）只做提示，V1 无 Outbox 重试入口
 */
import type { QcInspLot, QcInspLotQueryParams, QcInspLotStats } from '@/types/api/qc/inspLot'
import { cancelInspLot, getInspLotStats, listInspLot } from '@/api/qc/inspLot'
import InspJudgeDrawer from './components/InspJudgeDrawer.vue'

const { proxy } = getCurrentInstance()
const { qc_insp_type, qc_insp_status, qc_release_status } = useDict(
  'qc_insp_type',
  'qc_insp_status',
  'qc_release_status',
)

const list = ref<QcInspLot[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)

const stats = reactive<QcInspLotStats>({
  pendingCount: 0,
  inProgressCount: 0,
  releasedTodayCount: 0,
  failedCount: 0,
})

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  inspNo: undefined,
  sourceNo: undefined,
  materialCode: undefined,
  inspType: undefined,
  inspStatus: undefined,
  releaseStatus: undefined,
} as QcInspLotQueryParams)

const judgeDrawerRef = ref()

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0'
  return Number(value).toFixed(3)
}

function getList() {
  loading.value = true
  listInspLot(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function getStats() {
  getInspLotStats().then((res) => {
    Object.assign(stats, res.data || {})
  })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  handleQuery()
}

function refresh() {
  getList()
  getStats()
}

/** 待检或检验中才允许判定/取消 */
function isOpen(row: QcInspLot): boolean {
  return row.inspStatus === 'PENDING' || row.inspStatus === 'IN_PROGRESS'
}

function handleJudge(row: QcInspLot, readonly: boolean) {
  judgeDrawerRef.value.open(row.id, readonly)
}

function handleCancel(row: QcInspLot) {
  proxy.$modal
    .confirm(`是否取消检验批「${row.inspNo}」？取消后库存仍为 IQC_PENDING，需随收货单作废处理。`)
    .then(() => cancelInspLot(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已取消')
      refresh()
    })
    .catch(() => {})
}

refresh()
</script>

<template>
  <div class="app-container">
    <el-row :gutter="16" class="mb16">
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">待检验</div>
          <div class="stat-value text-warning">{{ stats.pendingCount }}</div>
          <div class="stat-desc">库存处于 IQC_PENDING</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">检验中</div>
          <div class="stat-value text-primary">{{ stats.inProgressCount }}</div>
          <div class="stat-desc">已开始录入实测结果</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">今日已放行</div>
          <div class="stat-value text-success">{{ stats.releasedTodayCount }}</div>
          <div class="stat-desc">已转为 AVAILABLE 可参与 MRP</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-title">放行异常</div>
          <div class="stat-value text-danger">{{ stats.failedCount }}</div>
          <div class="stat-desc">库存转换失败，需人工排查</div>
        </el-card>
      </el-col>
    </el-row>

    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="82px">
      <el-form-item label="检验单号" prop="inspNo">
        <el-input v-model="query.inspNo" placeholder="请输入检验单号" clearable style="width: 175px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="来源单号" prop="sourceNo">
        <el-input v-model="query.sourceNo" placeholder="收货单号" clearable style="width: 165px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="物料编码" prop="materialCode">
        <el-input v-model="query.materialCode" placeholder="物料编码/名称" clearable style="width: 165px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="检验类型" prop="inspType">
        <el-select v-model="query.inspType" placeholder="全部类型" clearable style="width: 130px">
          <el-option v-for="item in qc_insp_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="检验状态" prop="inspStatus">
        <el-select v-model="query.inspStatus" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in qc_insp_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="放行状态" prop="releaseStatus">
        <el-select v-model="query.releaseStatus" placeholder="全部放行状态" clearable style="width: 140px">
          <el-option v-for="item in qc_release_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Refresh" @click="refresh" v-hasPermi="['quality:inspLot:list']">刷新统计</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list">
      <el-table-column label="检验单号" width="185" fixed="left">
        <template #default="scope">
          <el-link type="primary" @click="handleJudge(scope.row, !isOpen(scope.row))">{{ scope.row.inspNo }}</el-link>
          <el-tag v-if="Number(scope.row.inspectionRound) > 1" size="small" type="warning" class="ml4">
            复检#{{ scope.row.inspectionRound }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="qc_insp_type" :value="scope.row.inspType" />
        </template>
      </el-table-column>
      <el-table-column label="来源单据 / 行号" width="185" show-overflow-tooltip>
        <template #default="scope">
          <div>{{ scope.row.sourceNo || '-' }}<span v-if="scope.row.sourceLineNo" class="text-muted"> #{{ scope.row.sourceLineNo }}</span></div>
          <small class="text-muted">{{ scope.row.sourceType }}</small>
        </template>
      </el-table-column>
      <el-table-column label="物料信息" min-width="190" show-overflow-tooltip>
        <template #default="scope">
          <div class="font-bold">{{ scope.row.materialCode }}</div>
          <div class="text-muted">{{ scope.row.materialName }}</div>
        </template>
      </el-table-column>
      <el-table-column label="仓库 / 批次" width="165">
        <template #default="scope">
          <div>{{ scope.row.whCode || '-' }}</div>
          <small class="text-muted">{{ scope.row.batchNo || '无批次' }}</small>
        </template>
      </el-table-column>
      <el-table-column label="报检 / 合格 / 不良" width="175" align="right">
        <template #default="scope">
          <div>总计: <b>{{ fmt(scope.row.totalQty) }}</b> {{ scope.row.unit }}</div>
          <div class="qty-line">
            <span class="text-success">合格: {{ fmt(scope.row.qtyPass) }}</span> |
            <span class="text-danger">不良: {{ fmt(scope.row.qtyRej) }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="期望放行" prop="expectedReleaseAt" width="160" align="center">
        <template #default="scope">{{ scope.row.expectedReleaseAt || '-' }}</template>
      </el-table-column>
      <el-table-column label="检验状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="qc_insp_status" :value="scope.row.inspStatus" />
        </template>
      </el-table-column>
      <el-table-column label="放行状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="qc_release_status" :value="scope.row.releaseStatus" />
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="180" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            v-if="isOpen(scope.row)"
            link
            type="primary"
            icon="Edit"
            @click="handleJudge(scope.row, false)"
            v-hasPermi="['quality:inspLot:judge']"
          >
            检验判定
          </el-button>
          <el-button v-else link type="info" icon="View" @click="handleJudge(scope.row, true)">详情</el-button>
          <el-button
            v-if="isOpen(scope.row)"
            link
            type="danger"
            icon="Close"
            @click="handleCancel(scope.row)"
            v-hasPermi="['quality:inspLot:cancel']"
          >
            取消
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <InspJudgeDrawer ref="judgeDrawerRef" @success="refresh" />
  </div>
</template>

<style scoped>
.mb16 {
  margin-bottom: 16px;
}
.ml4 {
  margin-left: 4px;
}
.font-bold {
  font-weight: 600;
}
.qty-line {
  font-size: 12px;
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
