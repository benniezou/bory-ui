<script setup lang="ts" name="ProjectMyTask">
/**
 * 我的任务
 *
 * 说明：列表按任务主负责人过滤；作为共同负责人/协作人参与的任务，
 * 请在“项目任务”中按项目筛选查看（后端任务列表暂不支持按成员反查）。
 */
import { useRouter } from 'vue-router'
import useUserStore from '@/store/modules/user'
import type { Project } from '@/types/api/plm/project'
import type { ProjectTask, ProjectTaskQuery } from '@/types/api/plm/task'
import { listTask } from '@/api/plm/task'
import { listProject } from '@/api/plm/project'
import ProjectSelect from '../../shared/ProjectSelect.vue'
import { runTaskAction, taskActionDefs } from '../../shared/taskActionHelper'
import { useUserOptions } from '../../shared/useUserOptions'
import { dictLabel, fmtPercent, toDateText } from '../../shared/utils'

const router = useRouter()
const userStore = useUserStore()
const { userName } = useUserOptions()
const { erp_pm_task_status, erp_pm_task_type } = useDict('erp_pm_task_status', 'erp_pm_task_type')

const selfId = computed(() => String(userStore.id ?? ''))
const projectId = ref<string>(undefined)
const status = ref<string>(undefined)
const taskName = ref('')
const loading = ref(false)
const list = ref<ProjectTask[]>([])
const total = ref(0)
const projectNames = ref<Record<string, string>>({})
const query = reactive<ProjectTaskQuery>({ pageNum: 1, pageSize: 10 })

function load() {
  if (!selfId.value) return
  query.pageNum = query.pageNum || 1
  query.ownerUserId = selfId.value
  query.projectId = projectId.value
  query.status = status.value
  query.taskName = taskName.value || undefined
  loading.value = true
  listTask(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function loadProjectNames() {
  listProject({ pageNum: 1, pageSize: 500 })
    .then((res) => {
      const map: Record<string, string> = {}
      ;(res.rows || []).forEach((item: Project) => {
        if (item.id) map[item.id] = [item.projectNo, item.projectName].filter(Boolean).join(' - ')
      })
      projectNames.value = map
    })
    .catch(() => {})
}

function handleQuery() {
  query.pageNum = 1
  load()
}

function resetQuery() {
  projectId.value = undefined
  status.value = undefined
  taskName.value = ''
  handleQuery()
}

async function handleAction(row: ProjectTask, command: string) {
  const done = await runTaskAction(row, command)
  if (done) load()
}

function openCenter() {
  router.push({ path: '/project/plan/task', query: { projectId: projectId.value } })
}

function openGantt() {
  if (!projectId.value) return
  router.push({ path: '/project/plan/gantt', query: { projectId: projectId.value } })
}

function projectName(pid?: string): string {
  return pid ? projectNames.value[pid] || pid : '-'
}

loadProjectNames()
load()
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="此处仅显示由我担任主负责人的任务；共同负责人任务请在“项目任务”中按项目查看。"
      class="tip"
    />
    <div class="page-toolbar">
      <div class="toolbar-left">
        <ProjectSelect v-model="projectId" style="width: 260px" placeholder="全部项目" />
        <el-select v-model="status" placeholder="全部状态" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_task_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-input v-model="taskName" placeholder="任务名称" clearable style="width: 160px" @keyup.enter="handleQuery" />
        <el-button type="primary" @click="handleQuery">查询</el-button>
        <el-button @click="resetQuery">重置</el-button>
      </div>
      <div class="toolbar-right">
        <el-button :disabled="!projectId" @click="openGantt">甘特图</el-button>
        <el-button type="primary" plain @click="openCenter">任务中心</el-button>
      </div>
    </div>

    <el-table v-loading="loading" :data="list" size="small" border>
      <el-table-column label="任务编号" prop="taskNo" width="140" show-overflow-tooltip />
      <el-table-column label="任务名称" min-width="220" show-overflow-tooltip />
      <el-table-column label="项目" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">{{ projectName(row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="类型" width="90" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_task_type, row.taskType) }}</template>
      </el-table-column>
      <el-table-column label="计划开始" width="105" align="center">
        <template #default="{ row }">{{ toDateText(row.plannedStartAt) }}</template>
      </el-table-column>
      <el-table-column label="计划结束" width="105" align="center">
        <template #default="{ row }">{{ toDateText(row.plannedEndAt) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="88" align="center">
        <template #default="{ row }">
          <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_task_status, row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="进度" width="90" align="center">
        <template #default="{ row }">{{ fmtPercent(row.progressPercent) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="120" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" @click="router.push({ path: '/project/plan/task', query: { projectId: row.projectId } })">
            查看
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
    <el-empty v-if="!loading && list.length === 0" description="暂无分配给您的任务" :image-size="70" />
    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="load"
    />
  </div>
</template>

<style scoped>
.tip {
  margin-bottom: 10px;
}

.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.toolbar-left,
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
