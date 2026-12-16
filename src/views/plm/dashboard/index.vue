<script setup lang="ts" name="ProjectDashboard">
/**
 * 项目驾驶舱
 *
 * - KPI：项目总数 / 进行中 / 延期 / 待结项 / 任务完成率 / 本月工时
 * - 项目进度：进行中项目按进度排序，点击进入项目工作台
 * - 风险与待办：未关闭问题、严重问题、待确认成本、我的待办、未来 30 天里程碑
 * 数据来源：/pm/workbench/stats + /pm/project/list + /pm/project/my
 */
import { useRouter } from 'vue-router'
import type { Project } from '@/types/api/plm/project'
import type { ProjectStatusCount, ProjectWorkbenchStats } from '@/types/api/plm/workbench'
import type { ProjectTask } from '@/types/api/plm/task'
import { listMyProject, listProject } from '@/api/plm/project'
import { getWorkbenchStats } from '@/api/plm/workbench'
import { dictLabel, fmtNum, fmtPercent, isProjectDelayed, todayStr, toDateText } from '../shared/utils'
import { useUserOptions } from '../shared/useUserOptions'

const router = useRouter()
const { userName } = useUserOptions()
const { erp_pm_project_status, erp_pm_task_status, erp_pm_closure_status, erp_pm_milestone_status } = useDict(
  'erp_pm_project_status',
  'erp_pm_task_status',
  'erp_pm_closure_status',
  'erp_pm_milestone_status',
)

const loading = ref(false)
const stats = ref<ProjectWorkbenchStats>({})
const activeProjects = ref<Project[]>([])
const allProjects = ref<Project[]>([])
const myProjects = ref<Project[]>([])

function loadAll() {
  loading.value = true
  Promise.all([
    getWorkbenchStats().then((res) => {
      stats.value = res.data || {}
    }),
    listProject({ pageNum: 1, pageSize: 100, status: 'ACTIVE' }).then((res) => {
      activeProjects.value = res.rows || []
    }),
    listProject({ pageNum: 1, pageSize: 100 }).then((res) => {
      allProjects.value = res.rows || []
    }),
    listMyProject({ pageNum: 1, pageSize: 50 }).then((res) => {
      myProjects.value = res.rows || []
    }),
  ]).finally(() => {
    loading.value = false
  })
}

const totalProjects = computed(() =>
  (stats.value.projectStatusCounts || []).reduce((sum: number, item: ProjectStatusCount) => sum + Number(item.count || 0), 0),
)

const delayedProjects = computed(() => activeProjects.value.filter((item: Project) => isProjectDelayed(item)))

const pendingClosure = computed(() =>
  allProjects.value.filter((item: Project) => ['CHECKING', 'READY'].includes(String(item.closureStatus))),
)

const taskCompletionRate = computed(() => {
  const counts = stats.value.taskStatusCounts || []
  const total = counts.reduce((sum: number, item: ProjectStatusCount) => sum + Number(item.count || 0), 0)
  if (!total) return 0
  const completed = counts.find((item: ProjectStatusCount) => item.code === 'COMPLETED')?.count || 0
  return (Number(completed) / total) * 100
})

const progressProjects = computed(() =>
  [...activeProjects.value].sort((a, b) => Number(b.progressPercent || 0) - Number(a.progressPercent || 0)).slice(0, 8),
)

const todoTasks = computed<ProjectTask[]>(() => stats.value.myTodoTasks || [])
const milestones = computed(() => stats.value.upcomingMilestones || [])

const statusChips = computed(() =>
  (stats.value.projectStatusCounts || []).filter((item: ProjectStatusCount) => Number(item.count || 0) > 0),
)

const kpiCards = computed(() => [
  { key: 'total', label: '项目总数', value: String(totalProjects.value), unit: '个', tone: 'primary' },
  { key: 'active', label: '进行中', value: String(stats.value.activeProjectCount ?? 0), unit: '个', tone: 'success' },
  { key: 'delayed', label: '延期项目', value: String(delayedProjects.value.length), unit: '个', tone: 'danger' },
  { key: 'closure', label: '待结项', value: String(pendingClosure.value.length), unit: '个', tone: 'warning' },
  { key: 'completion', label: '任务完成率', value: fmtPercent(taskCompletionRate.value), unit: '', tone: 'info' },
  {
    key: 'hours',
    label: '本月已确认工时',
    value: fmtNum(stats.value.myMonthWorklogHours, 1),
    unit: 'h',
    tone: 'info',
  },
])

function openProject(project?: Project) {
  if (project?.id) router.push(`/project/detail/${project.id}`)
}

function openCreate() {
  router.push({ path: '/project/archive/list', query: { create: '1' } })
}

loadAll()
</script>

<template>
  <div v-loading="loading" class="app-container cockpit">
    <div class="cockpit-head">
      <div>
        <div class="cockpit-title">项目驾驶舱</div>
        <div class="cockpit-sub">项目全局进度、风险与个人待办 · {{ todayStr() }}</div>
      </div>
      <div class="cockpit-actions">
        <el-button type="primary" @click="openCreate">新建项目</el-button>
        <el-button @click="router.push('/project/plan/task')">任务看板</el-button>
        <el-button @click="router.push('/project/plan/my')">我的任务</el-button>
        <el-button text @click="loadAll">刷新</el-button>
      </div>
    </div>

    <div class="kpi-grid">
      <div v-for="card in kpiCards" :key="card.key" class="kpi-card" :class="'tone-' + card.tone">
        <div class="kpi-label">{{ card.label }}</div>
        <div class="kpi-value">
          {{ card.value }}<span v-if="card.unit" class="kpi-unit">{{ card.unit }}</span>
        </div>
      </div>
    </div>

    <el-row :gutter="12">
      <el-col :span="16">
        <el-card shadow="never" class="erp-card">
          <template #header>
            <div class="panel-head">
              <span>进行中项目进度</span>
              <el-button link type="primary" @click="router.push('/project/archive/list')">全部项目</el-button>
            </div>
          </template>
          <el-table :data="progressProjects" size="small" border>
            <el-table-column label="项目" min-width="220" show-overflow-tooltip>
              <template #default="{ row }">
                <el-link type="primary" :underline="false" @click="openProject(row)">
                  {{ [row.projectNo, row.projectName].filter(Boolean).join(' - ') }}
                </el-link>
                <el-tag v-if="isProjectDelayed(row)" type="danger" size="small" effect="plain" class="delayed-tag">延期</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="负责人" width="90" align="center">
              <template #default="{ row }">{{ userName(row.ownerUserId) }}</template>
            </el-table-column>
            <el-table-column label="进度" min-width="150">
              <template #default="{ row }">
                <el-progress :percentage="Number(row.progressPercent || 0)" :stroke-width="8" :text-inside="true" />
              </template>
            </el-table-column>
            <el-table-column label="计划结束" width="105" align="center">
              <template #default="{ row }">
                <span :class="{ 'text-danger': isProjectDelayed(row) }">{{ toDateText(row.planEndDate) }}</span>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="progressProjects.length === 0" description="暂无进行中项目" :image-size="60" />
        </el-card>

        <el-card shadow="never" class="erp-card">
          <template #header>
            <div class="panel-head">
              <span>我的待办任务</span>
              <el-button link type="primary" @click="router.push('/project/plan/my')">进入我的任务</el-button>
            </div>
          </template>
          <el-table :data="todoTasks" size="small" border>
            <el-table-column label="任务名称" prop="taskName" min-width="200" show-overflow-tooltip />
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_task_status, row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="进度" width="70" align="center">
              <template #default="{ row }">{{ fmtPercent(row.progressPercent) }}</template>
            </el-table-column>
            <el-table-column label="计划结束" width="140" align="center">
              <template #default="{ row }">{{ row.plannedEndAt || '-' }}</template>
            </el-table-column>
          </el-table>
          <el-empty v-if="todoTasks.length === 0" description="暂无待办任务" :image-size="60" />
        </el-card>
      </el-col>

      <el-col :span="8">
        <el-card shadow="never" class="erp-card">
          <template #header>
            <div class="panel-head"><span>风险概览</span></div>
          </template>
          <div class="risk-grid">
            <div class="risk-item">
              <span class="risk-label">未关闭问题</span>
              <span class="risk-value">{{ stats.openIssueCount ?? 0 }}</span>
            </div>
            <div class="risk-item">
              <span class="risk-label">严重问题</span>
              <span class="risk-value text-danger">{{ stats.severeOpenIssueCount ?? 0 }}</span>
            </div>
            <div class="risk-item">
              <span class="risk-label">待确认成本</span>
              <span class="risk-value text-warning">{{ stats.pendingCostCount ?? 0 }}</span>
            </div>
            <div class="risk-item">
              <span class="risk-label">延期项目</span>
              <span class="risk-value text-danger">{{ delayedProjects.length }}</span>
            </div>
          </div>
          <div class="status-chips">
            <el-tag v-for="item in statusChips" :key="item.code" size="small" effect="plain" class="chip">
              {{ dictLabel(erp_pm_project_status, item.code) }}：{{ item.count }}
            </el-tag>
            <span v-if="statusChips.length === 0" class="empty-text">暂无项目</span>
          </div>
        </el-card>

        <el-card shadow="never" class="erp-card">
          <template #header>
            <div class="panel-head"><span>未来 30 天里程碑</span></div>
          </template>
          <el-table :data="milestones" size="small" border>
            <el-table-column label="里程碑" prop="milestoneName" min-width="130" show-overflow-tooltip />
            <el-table-column label="计划日期" prop="plannedDate" width="100" align="center" />
            <el-table-column label="状态" width="86" align="center">
              <template #default="{ row }">
                <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_milestone_status, row.status) }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="milestones.length === 0" description="近 30 天没有里程碑" :image-size="60" />
        </el-card>

        <el-card shadow="never" class="erp-card">
          <template #header>
            <div class="panel-head">
              <span>我的项目</span>
              <span class="sub-count">{{ myProjects.length }} 个</span>
            </div>
          </template>
          <div class="my-project-list">
            <div v-for="item in myProjects" :key="item.id" class="my-project-row" @click="openProject(item)">
              <div class="my-project-name">
                <span class="erp-code">{{ item.projectNo }}</span>
                <span>{{ item.projectName }}</span>
              </div>
              <div class="my-project-meta">
                <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_project_status, item.status) }}</el-tag>
                <span class="progress-text">{{ fmtPercent(item.progressPercent) }}</span>
                <span v-if="item.closureStatus && item.closureStatus !== 'NOT_STARTED'" class="closure-text">
                  {{ dictLabel(erp_pm_closure_status, item.closureStatus) }}
                </span>
              </div>
            </div>
            <el-empty v-if="myProjects.length === 0" description="暂无我参与的项目" :image-size="60" />
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.cockpit-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 12px;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid var(--el-border-color);
}

.cockpit-title {
  font-size: 18px;
  font-weight: 600;
  color: #1f2d3d;
}

.cockpit-sub {
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}

.cockpit-actions {
  display: flex;
  gap: 8px;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}

.kpi-card {
  padding: 12px 14px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  border-left: 3px solid #c0c4cc;
}

.kpi-card.tone-primary { border-left-color: #1d4ed8; }
.kpi-card.tone-success { border-left-color: #16a34a; }
.kpi-card.tone-danger { border-left-color: #dc2626; }
.kpi-card.tone-warning { border-left-color: #d97706; }
.kpi-card.tone-info { border-left-color: #64748b; }

.kpi-label {
  font-size: 12px;
  color: #909399;
}

.kpi-value {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #1f2d3d;
}

.kpi-unit {
  margin-left: 4px;
  font-size: 12px;
  font-weight: 400;
  color: #909399;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
}

.sub-count {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
}

.delayed-tag {
  margin-left: 6px;
}

.text-danger { color: #dc2626; }
.text-warning { color: #d97706; }

.risk-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.risk-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  background: #f7f8fa;
  border: 1px solid #ebeef5;
}

.risk-label {
  font-size: 12px;
  color: #606266;
}

.risk-value {
  font-size: 18px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.status-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.chip {
  margin: 0;
}

.empty-text {
  font-size: 12px;
  color: #909399;
}

.my-project-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 260px;
  overflow-y: auto;
}

.my-project-row {
  padding: 8px 10px;
  border: 1px solid #ebeef5;
  cursor: pointer;
  transition: border-color 0.15s;
}

.my-project-row:hover {
  border-color: #1d4ed8;
}

.my-project-name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #303133;
}

.my-project-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}

.progress-text {
  font-variant-numeric: tabular-nums;
}

.closure-text {
  color: #d97706;
}
</style>
