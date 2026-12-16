<script setup lang="ts" name="ProjectOverviewPanel">
/** 工作台-项目概况：基本信息 + 关键指标 + 里程碑 + 状态履历 */
import type { Project, ProjectOverview, ProjectStatusLog, ProjectMilestone } from '@/types/api/plm/project'
import { getProjectOverview, getProjectStatusLog } from '@/api/plm/project'
import { listProjectMilestones } from '@/api/plm/milestone'
import { useUserOptions } from '../../../shared/useUserOptions'
import { dictLabel, fmtMoney, fmtPercent, toDateText } from '../../../shared/utils'

const props = defineProps<{ project: Project }>()

const { userName } = useUserOptions()
const { erp_pm_project_status, erp_pm_project_source, erp_pm_priority, erp_pm_milestone_status, erp_pm_status_action } =
  useDict(
    'erp_pm_project_status',
    'erp_pm_project_source',
    'erp_pm_priority',
    'erp_pm_milestone_status',
    'erp_pm_status_action',
  )

const loading = ref(false)
const overview = ref<ProjectOverview>({})
const statusLog = ref<ProjectStatusLog[]>([])
const milestones = ref<ProjectMilestone[]>([])

function load() {
  if (!props.project.id) return
  loading.value = true
  Promise.all([
    getProjectOverview(props.project.id).then((res) => {
      overview.value = res.data || {}
    }),
    getProjectStatusLog(props.project.id).then((res) => {
      statusLog.value = (res.data || []).slice().reverse()
    }),
    listProjectMilestones(props.project.id).then((res) => {
      milestones.value = res.data || []
    }),
  ]).finally(() => {
    loading.value = false
  })
}

const overviewCards = computed(() => [
  { label: '任务总数', value: String(overview.value.taskTotal ?? 0) },
  { label: '已完成任务', value: String(overview.value.taskCompleted ?? 0), tone: 'success' },
  { label: '进行中任务', value: String(overview.value.taskInProgress ?? 0), tone: 'primary' },
  { label: '阻塞任务', value: String(overview.value.taskBlocked ?? 0), tone: 'danger' },
  { label: '项目成员', value: String(overview.value.memberCount ?? 0) },
  { label: '未关闭问题', value: String(overview.value.openIssueCount ?? 0), tone: 'warning' },
  {
    label: '交付物（已交付/总）',
    value: `${overview.value.deliverableDelivered ?? 0}/${overview.value.deliverableTotal ?? 0}`,
  },
  {
    label: '预算总额',
    value: overview.value.budgetTotalAmount === null || overview.value.budgetTotalAmount === undefined
      ? '未生效预算'
      : fmtMoney(overview.value.budgetTotalAmount),
  },
  { label: '已确认成本', value: fmtMoney(overview.value.confirmedCostAmount) },
])

load()
</script>

<template>
  <div v-loading="loading" class="overview-panel">
    <el-descriptions :column="3" border size="small" class="desc-block">
      <el-descriptions-item label="项目编号">{{ project.projectNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="项目状态">
        {{ dictLabel(erp_pm_project_status, project.status) }}
      </el-descriptions-item>
      <el-descriptions-item label="项目进度">{{ fmtPercent(project.progressPercent) }}</el-descriptions-item>
      <el-descriptions-item label="项目来源">{{ dictLabel(erp_pm_project_source, project.projectSource) }}</el-descriptions-item>
      <el-descriptions-item label="优先级">{{ dictLabel(erp_pm_priority, project.priority) }}</el-descriptions-item>
      <el-descriptions-item label="负责人">{{ userName(project.ownerUserId) }}</el-descriptions-item>
      <el-descriptions-item label="客户">{{ project.customerName || project.customerCode || '-' }}</el-descriptions-item>
      <el-descriptions-item label="产品物料">
        {{ [project.productCode, project.productName].filter(Boolean).join(' - ') || '-' }}
      </el-descriptions-item>
      <el-descriptions-item label="本位币">{{ project.baseCurrency || '-' }}</el-descriptions-item>
      <el-descriptions-item label="计划起止">
        {{ toDateText(project.planStartDate) }} ~ {{ toDateText(project.planEndDate) }}
      </el-descriptions-item>
      <el-descriptions-item label="实际起止">
        {{ toDateText(project.actualStartDate) }} ~ {{ toDateText(project.actualEndDate) }}
      </el-descriptions-item>
      <el-descriptions-item label="项目描述" :span="3">{{ project.description || '-' }}</el-descriptions-item>
    </el-descriptions>

    <div class="mini-kpi-grid">
      <div v-for="card in overviewCards" :key="card.label" class="mini-kpi" :class="card.tone ? 'tone-' + card.tone : ''">
        <div class="mini-label">{{ card.label }}</div>
        <div class="mini-value">{{ card.value }}</div>
      </div>
    </div>

    <el-row :gutter="12">
      <el-col :span="14">
        <div class="panel-title">里程碑</div>
        <el-table :data="milestones" size="small" border>
          <el-table-column label="编号" prop="milestoneCode" width="130" show-overflow-tooltip />
          <el-table-column label="里程碑" prop="milestoneName" min-width="150" show-overflow-tooltip />
          <el-table-column label="计划日期" prop="plannedDate" width="100" align="center" />
          <el-table-column label="实际日期" prop="actualDate" width="100" align="center" />
          <el-table-column label="状态" width="90" align="center">
            <template #default="{ row }">
              <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_milestone_status, row.status) }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-if="milestones.length === 0" description="暂无里程碑" :image-size="54" />
      </el-col>
      <el-col :span="10">
        <div class="panel-title">项目状态履历</div>
        <el-scrollbar max-height="320px">
          <el-timeline class="status-timeline">
            <el-timeline-item
              v-for="log in statusLog"
              :key="log.id"
              :timestamp="log.operatedAt"
              placement="top"
            >
              <div class="log-line">
                {{ dictLabel(erp_pm_status_action, log.actionCode) }}：
                {{ dictLabel(erp_pm_project_status, log.fromStatus) }} →
                {{ dictLabel(erp_pm_project_status, log.toStatus) }}
              </div>
              <div v-if="log.reason" class="log-reason">{{ log.reason }}</div>
            </el-timeline-item>
          </el-timeline>
          <el-empty v-if="statusLog.length === 0" description="暂无状态履历" :image-size="54" />
        </el-scrollbar>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.desc-block {
  margin-bottom: 12px;
}

.mini-kpi-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}

.mini-kpi {
  padding: 8px 10px;
  border: 1px solid #ebeef5;
  background: #fafbfc;
  border-left: 3px solid #c0c4cc;
}

.mini-kpi.tone-primary { border-left-color: #1d4ed8; }
.mini-kpi.tone-success { border-left-color: #16a34a; }
.mini-kpi.tone-danger { border-left-color: #dc2626; }
.mini-kpi.tone-warning { border-left-color: #d97706; }

.mini-label {
  font-size: 12px;
  color: #909399;
}

.mini-value {
  margin-top: 4px;
  font-size: 16px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #303133;
}

.panel-title {
  margin-bottom: 8px;
  font-weight: 600;
  color: #303133;
}

.status-timeline {
  padding-left: 4px;
}

.log-line {
  font-size: 13px;
  color: #303133;
}

.log-reason {
  margin-top: 2px;
  font-size: 12px;
  color: #909399;
}
</style>
