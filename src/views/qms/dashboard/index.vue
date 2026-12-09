<script setup lang="ts" name="QmsDashboard">
/**
 * 质量工作台
 *
 * - 顶部 7 项关键指标：待检验 / 检验中 / 今日完成 / 未关闭 NCR / 活动冻结 / 活动 CAPA / 待派巡检
 * - 紧急任务（到期最近）与最近不合格单两个工作队列，均支持直达处理页面
 */
import type { QmsWorkbenchOverview } from '@/types/api/qms'
import { getWorkbenchOverview } from '@/api/qms/workbench'

const router = useRouter()
const { proxy } = getCurrentInstance()
const { qms_inspection_type, qms_priority, qms_ncr_status, qms_defect_level } = useDict(
  'qms_inspection_type',
  'qms_priority',
  'qms_ncr_status',
  'qms_defect_level'
)

const loading = ref(false)
const data = reactive<QmsWorkbenchOverview>({
  pendingTaskCount: 0,
  inProgressTaskCount: 0,
  completedTodayCount: 0,
  openNcrCount: 0,
  totalNcrCount: 0,
  activeHoldCount: 0,
  activeCapaCount: 0,
  pendingPatrolCount: 0,
  urgentTasks: [],
  recentNcrs: []
})

function load() {
  loading.value = true
  getWorkbenchOverview()
    .then((res) => {
      Object.assign(data, res.data || {})
    })
    .finally(() => {
      loading.value = false
    })
}

function goTask(taskId?: string) {
  router.push({ path: '/qms/inspection/task', query: taskId ? { taskId } : {} })
}

function goNcr(ncrId?: string) {
  router.push({ path: '/qms/nonconformance/ncr', query: ncrId ? { ncrId } : {} })
}

function go(path: string) {
  router.push(path)
}

function isDueSoon(dueAt?: string): boolean {
  if (!dueAt) return false
  const due = new Date(dueAt.replace(/-/g, '/')).getTime()
  return due - Date.now() < 24 * 3600 * 1000
}

load()
</script>

<template>
  <div class="app-container qm-workbench" v-loading="loading">
    <div class="qm-hero">
      <div>
        <div class="qm-hero-title">质量工作台</div>
        <div class="qm-hero-sub">检验任务、不合格处置、质量冻结与 CAPA 的实时工作队列</div>
      </div>
      <el-button-group>
        <el-button type="primary" @click="go('/qms/inspection/task')">检验任务</el-button>
        <el-button @click="go('/qms/nonconformance/ncr')">不合格品</el-button>
        <el-button @click="go('/qms/analysis/trace')">批次追溯</el-button>
      </el-button-group>
    </div>

    <el-row :gutter="14" class="qm-stat-grid">
      <el-col :xs="12" :sm="8" :md="6" :lg="3">
        <el-card shadow="never" class="stat-card" @click="go('/qms/inspection/task')">
          <div class="stat-title">待检验</div>
          <div class="stat-value text-warning">{{ data.pendingTaskCount }}</div>
          <div class="stat-desc">未开始的任务</div>
        </el-card>
      </el-col>
      <el-col :xs="12" :sm="8" :md="6" :lg="3">
        <el-card shadow="never" class="stat-card" @click="go('/qms/inspection/order')">
          <div class="stat-title">检验中</div>
          <div class="stat-value text-primary">{{ data.inProgressTaskCount }}</div>
          <div class="stat-desc">执行单进行中</div>
        </el-card>
      </el-col>
      <el-col :xs="12" :sm="8" :md="6" :lg="3">
        <el-card shadow="never" class="stat-card">
          <div class="stat-title">今日完成</div>
          <div class="stat-value text-success">{{ data.completedTodayCount }}</div>
          <div class="stat-desc">当日判定任务</div>
        </el-card>
      </el-col>
      <el-col :xs="12" :sm="8" :md="6" :lg="3">
        <el-card shadow="never" class="stat-card" @click="go('/qms/nonconformance/ncr')">
          <div class="stat-title">未关闭 NCR</div>
          <div class="stat-value text-danger">{{ data.openNcrCount }}</div>
          <div class="stat-desc">累计 {{ data.totalNcrCount }}</div>
        </el-card>
      </el-col>
      <el-col :xs="12" :sm="8" :md="6" :lg="3">
        <el-card shadow="never" class="stat-card" @click="go('/qms/nonconformance/hold')">
          <div class="stat-title">活动冻结</div>
          <div class="stat-value text-danger">{{ data.activeHoldCount }}</div>
          <div class="stat-desc">待释放冻结单</div>
        </el-card>
      </el-col>
      <el-col :xs="12" :sm="8" :md="6" :lg="3">
        <el-card shadow="never" class="stat-card" @click="go('/qms/improve/capa')">
          <div class="stat-title">活动 CAPA</div>
          <div class="stat-value text-warning">{{ data.activeCapaCount }}</div>
          <div class="stat-desc">未关闭改善单</div>
        </el-card>
      </el-col>
      <el-col :xs="12" :sm="8" :md="6" :lg="3">
        <el-card shadow="never" class="stat-card" @click="go('/qms/standard/patrol')">
          <div class="stat-title">待派巡检</div>
          <div class="stat-value">{{ data.pendingPatrolCount }}</div>
          <div class="stat-desc">未生成任务的排程</div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="14">
      <el-col :md="14" :xs="24">
        <el-card shadow="never" class="qm-panel">
          <template #header>
            <div class="qm-panel-head">
              <span>紧急检验任务</span>
              <el-link type="primary" :underline="false" @click="go('/qms/inspection/task')">全部</el-link>
            </div>
          </template>
          <el-table :data="data.urgentTasks" size="small" @row-click="(row: any) => goTask(row.id)">
            <el-table-column prop="taskNo" label="任务号" min-width="150" />
            <el-table-column label="类型" width="90">
              <template #default="{ row }">
                <dict-tag :options="qms_inspection_type" :value="row.inspectionType" />
              </template>
            </el-table-column>
            <el-table-column label="物料" min-width="160">
              <template #default="{ row }">
                <div>{{ row.materialCodeSnapshot || '-' }}</div>
                <div class="stat-desc">{{ row.materialNameSnapshot }}</div>
              </template>
            </el-table-column>
            <el-table-column prop="batchNo" label="批次" min-width="110" />
            <el-table-column label="优先级" width="80">
              <template #default="{ row }">
                <dict-tag :options="qms_priority" :value="row.priority" />
              </template>
            </el-table-column>
            <el-table-column label="到期时间" width="160">
              <template #default="{ row }">
                <span :class="{ 'text-danger': isDueSoon(row.dueAt) }">{{ row.dueAt || '-' }}</span>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
      <el-col :md="10" :xs="24">
        <el-card shadow="never" class="qm-panel">
          <template #header>
            <div class="qm-panel-head">
              <span>最近不合格单</span>
              <el-link type="primary" :underline="false" @click="go('/qms/nonconformance/ncr')">全部</el-link>
            </div>
          </template>
          <el-table :data="data.recentNcrs" size="small" @row-click="(row: any) => goNcr(row.id)">
            <el-table-column prop="ncrNo" label="单号" min-width="150" />
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <dict-tag :options="qms_ncr_status" :value="row.ncrStatus" />
              </template>
            </el-table-column>
            <el-table-column label="等级" width="80">
              <template #default="{ row }">
                <dict-tag :options="qms_defect_level" :value="row.defectLevel" />
              </template>
            </el-table-column>
            <el-table-column prop="defectQty" label="不良数" width="80" align="right" />
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.qm-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px;
  margin-bottom: 14px;
  border: 1px solid var(--erp-border-light);
  border-radius: 6px;
  background: linear-gradient(90deg, var(--erp-surface) 0%, var(--erp-surface-2) 100%);
}
.qm-hero-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--erp-text-1);
}
.qm-hero-sub {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--erp-text-3);
}
.qm-stat-grid {
  margin-bottom: 2px;
}
.stat-card {
  margin-bottom: 14px;
  cursor: pointer;
  border: 1px solid var(--erp-border-light);
}
.stat-card :deep(.el-card__body) {
  padding: 14px 16px;
}
.stat-title {
  font-size: 12.5px;
  color: var(--erp-text-3);
}
.stat-value {
  margin: 6px 0 2px;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--erp-text-1);
}
.stat-desc {
  font-size: 12px;
  color: var(--erp-text-4);
}
.qm-panel {
  border: 1px solid var(--erp-border-light);
}
.qm-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
  color: var(--erp-text-1);
}
.text-primary { color: var(--erp-accent); }
.text-success { color: var(--erp-success); }
.text-warning { color: var(--erp-warning); }
.text-danger { color: var(--erp-danger); }
:deep(.el-table) {
  cursor: pointer;
}
</style>
