<script setup lang="ts" name="ProjectTaskPanel">
/** 工作台-任务管理：项目任务列表 + 新增/编辑 + 快捷动作 */
import { useRouter } from 'vue-router'
import type { ProjectPhase } from '@/types/api/plm/phase'
import type { ProjectTask } from '@/types/api/plm/task'
import { listProjectTasks } from '@/api/plm/task'
import { listProjectPhases } from '@/api/plm/phase'
import TaskFormDialog from '../../../shared/TaskFormDialog.vue'
import { runTaskAction, taskActionDefs } from '../../../shared/taskActionHelper'
import { useUserOptions } from '../../../shared/useUserOptions'
import { dictLabel, fmtPercent, toDateText } from '../../../shared/utils'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const router = useRouter()
const { userName } = useUserOptions()
const { erp_pm_task_status, erp_pm_task_type } = useDict('erp_pm_task_status', 'erp_pm_task_type')

const loading = ref(false)
const tasks = ref<ProjectTask[]>([])
const phases = ref<ProjectPhase[]>([])
const statusFilter = ref<string>()
const taskDialog = ref<InstanceType<typeof TaskFormDialog>>()

function load() {
  loading.value = true
  Promise.all([
    listProjectTasks(props.projectId).then((res) => {
      tasks.value = res.data || []
    }),
    listProjectPhases(props.projectId).then((res) => {
      phases.value = res.data || []
    }),
  ]).finally(() => {
    loading.value = false
  })
}

const filteredTasks = computed(() =>
  statusFilter.value ? tasks.value.filter((item: ProjectTask) => item.status === statusFilter.value) : tasks.value,
)

function phaseName(phaseId?: string): string {
  if (!phaseId) return '项目级'
  return phases.value.find((item: ProjectPhase) => item.id === phaseId)?.phaseName || '-'
}

async function handleAction(row: ProjectTask, command: string) {
  const done = await runTaskAction(row, command)
  if (done) {
    load()
    emit('changed')
  }
}

function openTaskCenter() {
  router.push({ path: '/project/plan/task', query: { projectId: props.projectId } })
}

load()
</script>

<template>
  <div v-loading="loading">
    <div class="panel-toolbar">
      <el-button type="primary" plain @click="taskDialog?.open()">新增任务</el-button>
      <el-select v-model="statusFilter" placeholder="全部状态" clearable size="small" style="width: 130px">
        <el-option v-for="item in erp_pm_task_status" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <span class="toolbar-tip">共 {{ tasks.length }} 个任务</span>
      <div class="toolbar-right">
        <el-button link type="primary" @click="openTaskCenter">进入任务中心</el-button>
      </div>
    </div>

    <el-table :data="filteredTasks" size="small" border>
      <el-table-column label="任务编号" prop="taskNo" width="140" show-overflow-tooltip />
      <el-table-column label="任务名称" prop="taskName" min-width="180" show-overflow-tooltip />
      <el-table-column label="阶段" width="110" show-overflow-tooltip>
        <template #default="{ row }">{{ phaseName(row.phaseId) }}</template>
      </el-table-column>
      <el-table-column label="类型" width="86" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_task_type, row.taskType) }}</template>
      </el-table-column>
      <el-table-column label="负责人" width="90" align="center">
        <template #default="{ row }">{{ userName(row.ownerUserId) }}</template>
      </el-table-column>
      <el-table-column label="计划结束" width="105" align="center">
        <template #default="{ row }">{{ toDateText(row.plannedEndAt) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="86" align="center">
        <template #default="{ row }">
          <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_task_status, row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="进度" width="80" align="center">
        <template #default="{ row }">{{ fmtPercent(row.progressPercent) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="210" fixed="right" align="center">
        <template #default="{ row }">
          <el-button
            v-if="row.status !== 'COMPLETED' && row.status !== 'CANCELLED'"
            link
            type="primary"
            @click="taskDialog?.open(row)"
          >
            编辑
          </el-button>
          <el-dropdown
            v-if="taskActionDefs(row.status).length > 0"
            trigger="click"
            @command="(cmd: string) => handleAction(row, cmd)"
          >
            <el-button link type="primary">动作</el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="item in taskActionDefs(row.status)" :key="item.value" :command="item.value">
                  {{ item.label }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && filteredTasks.length === 0" description="暂无任务" :image-size="60" />

    <TaskFormDialog ref="taskDialog" :project-id="projectId" @saved="load(); emit('changed')" />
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
