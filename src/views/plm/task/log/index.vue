<script setup lang="ts" name="ProjectTaskLog">
/**
 * 任务操作记录：选择项目与任务后查看该任务的执行履历（创建/开始/进展/阻塞/恢复/完成/重开/编辑等）。
 */
import { useRoute, useRouter } from 'vue-router'
import type { ProjectTask, ProjectTaskLog } from '@/types/api/plm/task'
import { getTask, listProjectTasks } from '@/api/plm/task'
import ProjectSelect from '../../shared/ProjectSelect.vue'
import { useUserOptions } from '../../shared/useUserOptions'
import { dictLabel } from '../../shared/utils'

const route = useRoute()
const router = useRouter()
const { userName } = useUserOptions()
const { erp_pm_task_status } = useDict('erp_pm_task_status')

const actionLabels: Record<string, string> = {
  CREATE: '创建',
  START: '开始',
  PROGRESS: '更新进展',
  BLOCK: '阻塞',
  RESUME: '恢复',
  COMPLETE: '完成',
  REOPEN: '重开',
  CANCEL: '取消',
  ASSIGN: '指派',
  EDIT: '编辑',
}

const projectId = ref<string>(typeof route.query.projectId === 'string' ? route.query.projectId : undefined)
const taskId = ref<string>(typeof route.query.taskId === 'string' ? route.query.taskId : undefined)
const tasks = ref<ProjectTask[]>([])
const logs = ref<ProjectTaskLog[]>([])
const loading = ref(false)

watch(projectId, (val: string | undefined) => {
  taskId.value = undefined
  logs.value = []
  router.replace({ query: { projectId: val } })
  tasks.value = []
  if (!val) return
  listProjectTasks(val)
    .then((res) => {
      tasks.value = res.data || []
    })
    .catch(() => {})
})

watch(taskId, (val: string | undefined) => {
  if (!val) {
    logs.value = []
    return
  }
  loading.value = true
  getTask(val)
    .then((res) => {
      logs.value = res.data?.logs || []
    })
    .finally(() => {
      loading.value = false
    })
})

function actionLabel(code?: string): string {
  return code ? actionLabels[code] || code : '-'
}

if (projectId.value) {
  listProjectTasks(projectId.value).then((res) => {
    tasks.value = res.data || []
  })
}
</script>

<template>
  <div class="app-container">
    <div class="page-toolbar">
      <ProjectSelect v-model="projectId" style="width: 280px" placeholder="选择项目" />
      <el-select v-model="taskId" placeholder="选择任务" filterable clearable :disabled="!projectId" style="width: 280px">
        <el-option
          v-for="item in tasks"
          :key="item.id!"
          :label="[item.taskNo, item.taskName].filter(Boolean).join(' - ')"
          :value="item.id!"
        />
      </el-select>
    </div>

    <el-empty v-if="!projectId" description="请选择项目与任务查看操作记录" :image-size="80" />
    <el-empty v-else-if="!taskId" description="请选择任务" :image-size="80" />
    <el-table v-else v-loading="loading" :data="logs" size="small" border>
      <el-table-column label="时间" prop="operatedAt" width="170" align="center" />
      <el-table-column label="动作" width="100" align="center">
        <template #default="{ row }">{{ actionLabel(row.actionCode) }}</template>
      </el-table-column>
      <el-table-column label="状态变化" width="180" align="center">
        <template #default="{ row }">
          <span v-if="row.fromStatus || row.toStatus">
            {{ dictLabel(erp_pm_task_status, row.fromStatus) }} → {{ dictLabel(erp_pm_task_status, row.toStatus) }}
          </span>
          <span v-else class="muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="进度变化" width="110" align="center">
        <template #default="{ row }">
          <span v-if="row.fromProgress !== undefined && row.fromProgress !== null">
            {{ row.fromProgress }}% → {{ row.toProgress }}%
          </span>
          <span v-else class="muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="操作人" width="110" align="center">
        <template #default="{ row }">{{ userName(row.operatorUserId) }}</template>
      </el-table-column>
      <el-table-column label="备注" min-width="200" show-overflow-tooltip>
        <template #default="{ row }">{{ row.actionRemark || '-' }}</template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.page-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.muted {
  color: #c0c4cc;
}
</style>
