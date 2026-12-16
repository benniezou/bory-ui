<script setup lang="ts" name="ProjectIssuePanel">
/** 工作台-问题风险：项目问题清单（维护入口跳转问题页） */
import { useRouter } from 'vue-router'
import type { ProjectIssue } from '@/types/api/plm/issue'
import { listProjectIssues } from '@/api/plm/issue'
import { useUserOptions } from '../../../shared/useUserOptions'
import { dictLabel } from '../../../shared/utils'

const props = defineProps<{ projectId: string }>()
const router = useRouter()
const { userName } = useUserOptions()
const { erp_pm_issue_status, erp_pm_issue_severity, erp_pm_issue_type } = useDict(
  'erp_pm_issue_status',
  'erp_pm_issue_severity',
  'erp_pm_issue_type',
)

const loading = ref(false)
const issues = ref<ProjectIssue[]>([])
const statusFilter = ref<string>()

function load() {
  loading.value = true
  listProjectIssues(props.projectId)
    .then((res) => {
      issues.value = res.data || []
    })
    .finally(() => {
      loading.value = false
    })
}

const filtered = computed(() =>
  statusFilter.value ? issues.value.filter((item: ProjectIssue) => item.status === statusFilter.value) : issues.value,
)

const severityTone: Record<string, string> = { SEVERE: 'danger', HIGH: 'warning', MEDIUM: 'primary', LOW: 'info' }

function openIssuePage() {
  router.push({ path: '/project/quality/issue', query: { projectId: props.projectId } })
}

load()
</script>

<template>
  <div v-loading="loading">
    <div class="panel-toolbar">
      <el-select v-model="statusFilter" placeholder="全部状态" clearable size="small" style="width: 130px">
        <el-option v-for="item in erp_pm_issue_status" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <span class="toolbar-tip">共 {{ issues.length }} 个问题</span>
      <div class="toolbar-right">
        <el-button link type="primary" @click="openIssuePage">进入问题管理</el-button>
      </div>
    </div>

    <el-table :data="filtered" size="small" border>
      <el-table-column label="问题编号" prop="issueNo" width="140" show-overflow-tooltip />
      <el-table-column label="标题" prop="title" min-width="180" show-overflow-tooltip />
      <el-table-column label="类型" width="90" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_issue_type, row.issueType) }}</template>
      </el-table-column>
      <el-table-column label="严重程度" width="90" align="center">
        <template #default="{ row }">
          <el-tag size="small" effect="plain" :type="(severityTone[row.severity] as any) || 'info'">
            {{ dictLabel(erp_pm_issue_severity, row.severity) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="责任人" width="90" align="center">
        <template #default="{ row }">{{ userName(row.ownerUserId) }}</template>
      </el-table-column>
      <el-table-column label="计划解决" prop="planResolveDate" width="100" align="center" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_issue_status, row.status) }}</el-tag>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && filtered.length === 0" description="暂无问题" :image-size="60" />
  </div>
</template>

<style scoped>
.panel-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.toolbar-tip {
  font-size: 12px;
  color: #909399;
}

.toolbar-right {
  margin-left: auto;
}
</style>
