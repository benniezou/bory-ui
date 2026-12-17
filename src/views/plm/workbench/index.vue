<script setup lang="ts" name="PmWorkbench">
/**
 * 项目工作台
 *
 * - 顶部统计卡：进行中项目 / 我的项目 / 我的待办 / 未关闭严重问题 / 待确认成本 / 本月已确认工时
 * - 我的待办任务（最多 10 条，点击跳转任务中心并按项目过滤）
 * - 未来 30 天里程碑
 * - 项目/任务状态分布（字典驱动计数）
 */
import { useRouter } from 'vue-router'
import type { ProjectWorkbenchStats } from '@/types/api/plm/workbench'
import type { ProjectTask } from '@/types/api/plm/task'
import { getWorkbenchStats } from '@/api/plm/workbench'

const router = useRouter()
const { erp_pm_project_status, erp_pm_task_status, erp_pm_milestone_status } = useDict(
  'erp_pm_project_status',
  'erp_pm_task_status',
  'erp_pm_milestone_status',
)

const loading = ref(false)
const stats = ref<ProjectWorkbenchStats>({})

const statCards = computed(() => [
  { label: '进行中项目', value: String(stats.value.activeProjectCount ?? 0), cls: 'is-primary' },
  { label: '我的项目', value: String(stats.value.myProjectCount ?? 0), cls: 'is-info' },
  { label: '我的待办任务', value: String(stats.value.myTodoTaskCount ?? 0), cls: 'is-success' },
  { label: '未关闭严重问题', value: String(stats.value.severeOpenIssueCount ?? 0), cls: 'is-danger' },
  { label: '待确认成本', value: String(stats.value.pendingCostCount ?? 0), cls: 'is-warning' },
  { label: '本月已确认工时', value: `${Number(stats.value.myMonthWorklogHours ?? 0).toFixed(1)} h`, cls: 'is-info' },
])

const todoTasks = computed<ProjectTask[]>(() => stats.value.myTodoTasks || [])
const milestones = computed(() => stats.value.upcomingMilestones || [])

function loadStats() {
  loading.value = true
  getWorkbenchStats()
    .then((res) => {
      stats.value = res.data || {}
    })
    .finally(() => {
      loading.value = false
    })
}

function dictLabel(options: any, value?: string): string {
  const hit = (options || []).find((d: any) => d.value === value)
  return hit ? hit.label : value || '-'
}

function countList(list?: { code?: string; count?: number }[]) {
  return (list || []).filter((item) => (item.count ?? 0) > 0)
}

function openTask(task: ProjectTask) {
  router.push({ path: '/project/task', query: { projectId: task.projectId } })
}

function openProjectTasks(projectId?: string) {
  router.push({ path: '/project/task', query: { projectId } })
}

loadStats()
</script>

<template>
  <div v-loading="loading" class="app-container">
    <el-row :gutter="12" class="stat-row">
      <el-col v-for="card in statCards" :key="card.label" :span="4">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-label">{{ card.label }}</div>
          <div class="stat-value" :class="card.cls">{{ card.value }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="12">
      <el-col :span="14">
        <el-card shadow="never" class="panel">
          <template #header>
            <div class="panel-head">
              <span>我的待办任务</span>
              <el-button link type="primary" @click="openProjectTasks()">进入任务中心</el-button>
            </div>
          </template>
          <el-table :data="todoTasks" size="small" border>
            <el-table-column label="任务名称" prop="taskName" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">
                <el-link type="primary" :underline="false" @click="openTask(row)">{{ row.taskName }}</el-link>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag size="small">{{ dictLabel(erp_pm_task_status, row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="进度" width="70" align="center">
              <template #default="{ row }">{{ Number(row.progressPercent ?? 0).toFixed(0) }}%</template>
            </el-table-column>
            <el-table-column label="计划结束" prop="plannedEndAt" width="150" align="center" />
          </el-table>
          <el-empty v-if="todoTasks.length === 0" description="暂无待办任务" :image-size="60" />
        </el-card>
      </el-col>

      <el-col :span="10">
        <el-card shadow="never" class="panel">
          <template #header>
            <div class="panel-head"><span>未来 30 天里程碑</span></div>
          </template>
          <el-table :data="milestones" size="small" border>
            <el-table-column label="里程碑" prop="milestoneName" min-width="140" show-overflow-tooltip />
            <el-table-column label="计划日期" prop="plannedDate" width="105" align="center" />
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag size="small">{{ dictLabel(erp_pm_milestone_status, row.status) }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="milestones.length === 0" description="近 30 天没有里程碑" :image-size="60" />
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="12" class="dist-row">
      <el-col :span="12">
        <el-card shadow="never" class="panel">
          <template #header>
            <div class="panel-head"><span>项目状态分布</span></div>
          </template>
          <div class="dist-chips">
            <el-tag
              v-for="item in countList(stats.projectStatusCounts)"
              :key="item.code"
              size="large"
              type="info"
              class="dist-chip"
            >
              {{ dictLabel(erp_pm_project_status, item.code) }}：{{ item.count }}
            </el-tag>
            <span v-if="countList(stats.projectStatusCounts).length === 0" class="empty-text">暂无项目</span>
          </div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card shadow="never" class="panel">
          <template #header>
            <div class="panel-head"><span>任务状态分布</span></div>
          </template>
          <div class="dist-chips">
            <el-tag
              v-for="item in countList(stats.taskStatusCounts)"
              :key="item.code"
              size="large"
              type="info"
              class="dist-chip"
            >
              {{ dictLabel(erp_pm_task_status, item.code) }}：{{ item.count }}
            </el-tag>
            <span v-if="countList(stats.taskStatusCounts).length === 0" class="empty-text">暂无任务</span>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.stat-row {
  margin-bottom: 12px;
}

.stat-card :deep(.el-card__body) {
  padding: 14px 16px;
}

.stat-label {
  font-size: 12px;
  color: #909399;
}

.stat-value {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 600;
  color: #303133;
}

.stat-value.is-primary { color: #409eff; }
.stat-value.is-success { color: #67c23a; }
.stat-value.is-warning { color: #e6a23c; }
.stat-value.is-danger { color: #f56c6c; }
.stat-value.is-info { color: #909399; }

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
}

.dist-row {
  margin-top: 12px;
}

.dist-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dist-chip {
  margin: 0;
}

.empty-text {
  color: #909399;
  font-size: 13px;
}
</style>
