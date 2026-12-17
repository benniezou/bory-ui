<script setup lang="ts" name="ProjectWorkbench">
/**
 * 项目工作台
 *
 * 顶部：项目标识 + 状态/结项标签 + 负责人/计划/进度
 * 页签：项目概况 / 阶段计划 / 任务管理 / 预算成本 / 问题风险 / 需求 / 交付物 / BOM 关联 / 项目变更 / 文件中心 / 项目结项
 * 页签内容懒加载，写操作完成后刷新头部项目信息
 */
import { useRoute, useRouter } from 'vue-router'
import type { PmProject } from '@/types/api/pm/project'
import { getProject } from '@/api/pm/project'
import { useUserOptions } from '../../shared/useUserOptions'
import { dictLabel, fmtPercent, toDateText } from '../../shared/utils'
import OverviewPanel from './components/OverviewPanel.vue'
import PhasePanel from './components/PhasePanel.vue'
import TaskPanel from './components/TaskPanel.vue'
import BudgetPanel from './components/BudgetPanel.vue'
import IssuePanel from './components/IssuePanel.vue'
import RequirementPanel from './components/RequirementPanel.vue'
import DeliverablePanel from './components/DeliverablePanel.vue'
import BomPanel from './components/BomPanel.vue'
import ChangePanel from './components/ChangePanel.vue'
import FilePanel from './components/FilePanel.vue'
import ClosurePanel from './components/ClosurePanel.vue'

const route = useRoute()
const router = useRouter()
const { userName } = useUserOptions()
const { erp_pm_project_status, erp_pm_closure_status } = useDict('erp_pm_project_status', 'erp_pm_closure_status')

const projectId = computed(() => String(route.params.id || ''))
const loading = ref(false)
const project = ref<PmProject>({})
const notFound = ref(false)
const activeTab = ref('overview')

function loadProject() {
  if (!projectId.value) {
    notFound.value = true
    return
  }
  loading.value = true
  notFound.value = false
  getProject(projectId.value)
    .then((res) => {
      project.value = res.data || {}
      if (!project.value.id) notFound.value = true
    })
    .catch(() => {
      notFound.value = true
    })
    .finally(() => {
      loading.value = false
    })
}

function goList() {
  router.push('/project/archive/list')
}

function goTaskCenter() {
  router.push({ path: '/project/plan/task', query: { projectId: projectId.value } })
}

watch(projectId, () => {
  activeTab.value = 'overview'
  loadProject()
})

loadProject()
</script>

<template>
  <div v-loading="loading" class="app-container workbench">
    <el-result v-if="notFound" icon="warning" title="项目不存在或已删除" sub-title="请返回项目列表重新选择">
      <template #extra>
        <el-button type="primary" @click="goList">返回项目列表</el-button>
      </template>
    </el-result>

    <template v-else>
      <div class="wb-head">
        <div class="wb-head-main">
          <div class="wb-title-line">
            <el-button link @click="goList">← 项目列表</el-button>
            <span class="erp-code wb-no">{{ project.projectNo || '-' }}</span>
            <span class="wb-name">{{ project.projectName || '-' }}</span>
            <el-tag size="small" effect="dark">{{ dictLabel(erp_pm_project_status, project.status) }}</el-tag>
            <el-tag
              v-if="project.closureStatus && project.closureStatus !== 'NOT_STARTED'"
              size="small"
              type="warning"
              effect="plain"
            >
              {{ dictLabel(erp_pm_closure_status, project.closureStatus) }}
            </el-tag>
          </div>
          <div class="wb-meta">
            <span>负责人：{{ userName(project.ownerUserId) }}</span>
            <span>计划：{{ toDateText(project.planStartDate) }} ~ {{ toDateText(project.planEndDate) }}</span>
            <span>客户：{{ project.customerName || project.customerCode || '-' }}</span>
            <span>本位币：{{ project.baseCurrency || '-' }}</span>
          </div>
        </div>
        <div class="wb-head-side">
          <div class="wb-progress">
            <span class="wb-progress-label">总进度</span>
            <el-progress :percentage="Number(project.progressPercent || 0)" :stroke-width="12" style="width: 180px" />
          </div>
          <div class="wb-actions">
            <el-button size="small" @click="goTaskCenter">任务中心</el-button>
            <el-button size="small" @click="loadProject">刷新</el-button>
          </div>
        </div>
      </div>

      <el-tabs v-model="activeTab" class="wb-tabs">
        <el-tab-pane label="项目概况" name="overview" lazy>
          <OverviewPanel :project="project" />
        </el-tab-pane>
        <el-tab-pane label="阶段计划" name="phase" lazy>
          <PhasePanel :project-id="projectId" @changed="loadProject" />
        </el-tab-pane>
        <el-tab-pane label="任务管理" name="task" lazy>
          <TaskPanel :project-id="projectId" @changed="loadProject" />
        </el-tab-pane>
        <el-tab-pane label="预算成本" name="budget" lazy>
          <BudgetPanel :project-id="projectId" />
        </el-tab-pane>
        <el-tab-pane label="问题风险" name="issue" lazy>
          <IssuePanel :project-id="projectId" />
        </el-tab-pane>
        <el-tab-pane label="需求管理" name="requirement" lazy>
          <RequirementPanel :project-id="projectId" />
        </el-tab-pane>
        <el-tab-pane label="交付物" name="deliverable" lazy>
          <DeliverablePanel :project-id="projectId" />
        </el-tab-pane>
        <el-tab-pane label="BOM 关联" name="bom" lazy>
          <BomPanel :project-id="projectId" />
        </el-tab-pane>
        <el-tab-pane label="项目变更" name="change" lazy>
          <ChangePanel :project-id="projectId" />
        </el-tab-pane>
        <el-tab-pane label="文件中心" name="file" lazy>
          <FilePanel :project-id="projectId" />
        </el-tab-pane>
        <el-tab-pane label="项目结项" name="closure" lazy>
          <ClosurePanel :project-id="projectId" @changed="loadProject" />
        </el-tab-pane>
      </el-tabs>
    </template>
  </div>
</template>

<style scoped>
.workbench {
  background: #f5f6f8;
}

.wb-head {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.wb-head-main {
  min-width: 0;
}

.wb-title-line {
  display: flex;
  align-items: center;
  gap: 10px;
}

.wb-no {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  color: #64748b;
}

.wb-name {
  font-size: 18px;
  font-weight: 600;
  color: #1f2d3d;
}

.wb-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 8px;
  padding-left: 70px;
  font-size: 12px;
  color: #606266;
}

.wb-head-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
}

.wb-progress {
  display: flex;
  align-items: center;
  gap: 10px;
}

.wb-progress-label {
  font-size: 12px;
  color: #909399;
}

.wb-actions {
  display: flex;
  gap: 8px;
}

.wb-tabs {
  padding: 0 12px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
}
</style>
