<script setup lang="ts" name="ProjectTask">
/**
 * 项目任务中心
 *
 * - 列表视图：跨项目分页查询（项目/状态/类型/负责人/编号/名称）
 * - 看板视图：选定项目后按任务状态分列，卡片点击打开任务抽屉
 * - 抽屉：任务信息 + 共同负责人状态 + 依赖管理 + 执行履历
 * - 新增/编辑复用 TaskFormDialog；动作走统一状态机（开始/进展/阻塞/恢复/完成/取消/重开）
 */
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import type { ProjectPhase } from '@/types/api/plm/phase'
import type { Project } from '@/types/api/plm/project'
import type {
  ProjectTask,
  ProjectTaskDependencyForm,
  ProjectTaskDetail,
  ProjectTaskMember,
  ProjectTaskQuery,
} from '@/types/api/plm/task'
import {
  addTaskDependency,
  delTaskDependency,
  getTask,
  listProjectTasks,
  listTask,
  updateTaskMemberStatus,
} from '@/api/plm/task'
import { listProjectPhases } from '@/api/plm/phase'
import { listProject } from '@/api/plm/project'
import ProjectSelect from '../../shared/ProjectSelect.vue'
import TaskFormDialog from '../../shared/TaskFormDialog.vue'
import { runTaskAction, taskActionDefs } from '../../shared/taskActionHelper'
import { useUserOptions } from '../../shared/useUserOptions'
import { dictLabel, fmtPercent, toDateText } from '../../shared/utils'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const router = useRouter()
const { users, userName } = useUserOptions()
const {
  erp_pm_task_status,
  erp_pm_task_type,
  erp_pm_task_member_role,
  erp_pm_task_member_status,
  erp_pm_task_dependency_type,
} = useDict(
  'erp_pm_task_status',
  'erp_pm_task_type',
  'erp_pm_task_member_role',
  'erp_pm_task_member_status',
  'erp_pm_task_dependency_type',
)

const projectId = ref<string>(typeof route.query.projectId === 'string' ? route.query.projectId : undefined)
const viewMode = ref<'list' | 'kanban'>('list')
const loading = ref(false)
const list = ref<ProjectTask[]>([])
const total = ref(0)
const phases = ref<ProjectPhase[]>([])
const projectTasks = ref<ProjectTask[]>([])
const projectNames = ref<Record<string, string>>({})
const taskDialog = ref<InstanceType<typeof TaskFormDialog>>()

const query = reactive<ProjectTaskQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: projectId.value,
  status: undefined,
  taskType: undefined,
  ownerUserId: undefined,
  taskNo: undefined,
  taskName: undefined,
})

const searchForm = reactive({
  status: undefined as string | undefined,
  taskType: undefined as string | undefined,
  ownerUserId: undefined as string | undefined,
  taskNo: '',
  taskName: '',
})

function buildQuery() {
  query.status = searchForm.status
  query.taskType = searchForm.taskType
  query.ownerUserId = searchForm.ownerUserId
  query.taskNo = searchForm.taskNo || undefined
  query.taskName = searchForm.taskName || undefined
  query.projectId = projectId.value
}

function loadList() {
  buildQuery()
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

function loadProjectTasks() {
  if (!projectId.value) {
    projectTasks.value = []
    phases.value = []
    return
  }
  Promise.all([
    listProjectTasks(projectId.value).then((res) => {
      projectTasks.value = res.data || []
    }),
    listProjectPhases(projectId.value).then((res) => {
      phases.value = res.data || []
    }),
  ])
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
  loadList()
  if (viewMode.value === 'kanban') loadProjectTasks()
}

function resetQuery() {
  Object.assign(searchForm, {
    status: undefined,
    taskType: undefined,
    ownerUserId: undefined,
    taskNo: '',
    taskName: '',
  })
  projectId.value = undefined
  handleQuery()
}

function loadAll() {
  loadProjectTasks()
  if (viewMode.value === 'list') loadList()
}

watch(projectId, (val: string | undefined) => {
  query.pageNum = 1
  router.replace({ query: { ...route.query, projectId: val } })
  loadAll()
})

watch(viewMode, (val: 'list' | 'kanban') => {
  if (val === 'kanban' && projectId.value) loadProjectTasks()
})

function phaseName(phaseId?: string): string {
  if (!phaseId) return '项目级'
  return phases.value.find((item: ProjectPhase) => item.id === phaseId)?.phaseName || '-'
}

function projectName(pid?: string): string {
  if (!pid) return '-'
  return projectNames.value[pid] || pid
}

/* ==================== 看板 ==================== */

const kanbanColumns = computed(() =>
  ['TODO', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED'].map((status) => ({
    status,
    label: dictLabel(erp_pm_task_status.value, status),
    tasks: projectTasks.value.filter((item: ProjectTask) => item.status === status),
  })),
)

/* ==================== 任务抽屉 ==================== */

const drawerVisible = ref(false)
const drawerLoading = ref(false)
const detail = ref<ProjectTaskDetail>({})

function openDetail(task: ProjectTask) {
  if (!task.id) return
  drawerVisible.value = true
  drawerLoading.value = true
  getTask(task.id)
    .then((res) => {
      detail.value = res.data || {}
    })
    .finally(() => {
      drawerLoading.value = false
    })
}

function reloadDetail() {
  if (detail.value.task?.id) openDetail(detail.value.task)
}

async function handleDetailAction(command: string) {
  if (!detail.value.task) return
  const done = await runTaskAction(detail.value.task, command)
  if (!done) return
  loadAll()
  if (viewMode.value === 'list') loadList()
  reloadDetail()
}

async function handleRowAction(row: ProjectTask, command: string) {
  const done = await runTaskAction(row, command)
  if (done) {
    loadList()
    if (projectId.value) loadProjectTasks()
  }
}

/* ==================== 成员状态 ==================== */

function memberCanChange(member: ProjectTaskMember): boolean {
  return member.memberStatus !== 'COMPLETED' && member.memberStatus !== 'WITHDRAWN'
}

function handleMemberAction(member: ProjectTaskMember, status: string) {
  const label = status === 'COMPLETED' ? '完成' : '退出'
  ElMessageBox.prompt(`请输入成员${label}说明（可选）`, `成员${label} - ${userName(member.userId)}`, {
    inputType: 'textarea',
    inputValidator: () => true,
  })
    .then(({ value }: { value: string }) =>
      updateTaskMemberStatus(detail.value.task!.id!, member.id!, status, value || undefined),
    )
    .then(() => {
      ElMessage.success(`成员已${label}`)
      reloadDetail()
    })
    .catch(() => {})
}

/* ==================== 依赖管理 ==================== */

const depVisible = ref(false)
const depSubmitting = ref(false)
const depFormRef = ref()
const depForm = reactive<ProjectTaskDependencyForm>({ dependencyType: 'FS', lagDays: 0 })
const depRules = {
  predecessorTaskId: [{ required: true, message: '请选择前置任务', trigger: 'change' }],
  successorTaskId: [{ required: true, message: '请选择后置任务', trigger: 'change' }],
}

function openDependency() {
  Object.assign(depForm, {
    projectId: projectId.value,
    predecessorTaskId: undefined,
    successorTaskId: undefined,
    dependencyType: 'FS',
    lagDays: 0,
  })
  depVisible.value = true
  nextTick(() => depFormRef.value?.clearValidate())
}

function submitDependency() {
  depFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (depForm.predecessorTaskId === depForm.successorTaskId) {
        ElMessage.warning('前置任务与后置任务不能相同')
        return
      }
      depSubmitting.value = true
      addTaskDependency({ ...depForm, projectId: projectId.value })
        .then(() => {
          proxy?.$modal.msgSuccess('任务依赖已创建')
          depVisible.value = false
          reloadDetail()
        })
        .finally(() => {
          depSubmitting.value = false
        })
    })
}

function handleDeleteDependency(id: string) {
  proxy?.$modal
    .confirm('确认删除该任务依赖？')
    .then(() => delTaskDependency(id))
    .then(() => {
      proxy?.$modal.msgSuccess('依赖已删除')
      reloadDetail()
    })
    .catch(() => {})
}

function taskNameOf(id?: string): string {
  return projectTasks.value.find((item: ProjectTask) => item.id === id)?.taskName || id || '-'
}

/* ==================== 其它 ==================== */

function openGantt() {
  if (!projectId.value) {
    ElMessage.warning('请先选择项目')
    return
  }
  router.push({ path: '/project/plan/gantt', query: { projectId: projectId.value } })
}

function handleSaved(taskId?: string) {
  loadAll()
  if (viewMode.value === 'list') loadList()
  if (drawerVisible.value && detail.value.task?.id === taskId) reloadDetail()
}

loadProjectNames()
loadAll()
</script>

<template>
  <div class="app-container task-page">
    <div class="page-toolbar">
      <div class="toolbar-left">
        <ProjectSelect v-model="projectId" style="width: 300px" placeholder="选择项目（看板必选）" />
        <el-select v-model="searchForm.status" placeholder="全部状态" clearable size="default" style="width: 120px">
          <el-option v-for="item in erp_pm_task_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-select v-model="searchForm.taskType" placeholder="全部类型" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_task_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-select v-model="searchForm.ownerUserId" placeholder="全部负责人" filterable clearable style="width: 140px">
          <el-option
            v-for="item in users"
            :key="item.userId!"
            :label="item.cnName || item.userName || '-'"
            :value="String(item.userId)"
          />
        </el-select>
        <el-input v-model="searchForm.taskNo" placeholder="任务编号" clearable style="width: 130px" @keyup.enter="handleQuery" />
        <el-input v-model="searchForm.taskName" placeholder="任务名称" clearable style="width: 150px" @keyup.enter="handleQuery" />
        <el-button type="primary" @click="handleQuery">查询</el-button>
        <el-button @click="resetQuery">重置</el-button>
      </div>
      <div class="toolbar-right">
        <el-radio-group v-model="viewMode" size="default">
          <el-radio-button value="list">列表</el-radio-button>
          <el-radio-button value="kanban">看板</el-radio-button>
        </el-radio-group>
        <el-button type="primary" plain :disabled="!projectId" @click="taskDialog?.open()">新增任务</el-button>
        <el-button :disabled="!projectId" @click="openGantt">甘特图</el-button>
      </div>
    </div>

    <template v-if="viewMode === 'list'">
      <el-table v-loading="loading" :data="list" size="small" border>
        <el-table-column label="任务编号" prop="taskNo" width="140" show-overflow-tooltip />
        <el-table-column label="任务名称" min-width="190" show-overflow-tooltip>
          <template #default="{ row }">
            <el-link type="primary" :underline="false" @click="openDetail(row)">{{ row.taskName }}</el-link>
          </template>
        </el-table-column>
        <el-table-column label="项目" min-width="170" show-overflow-tooltip>
          <template #default="{ row }">{{ projectName(row.projectId) }}</template>
        </el-table-column>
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
        <el-table-column label="操作" width="160" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">详情</el-button>
            <el-button v-if="row.status !== 'COMPLETED' && row.status !== 'CANCELLED'" link type="primary" @click="taskDialog?.open(row)">
              编辑
            </el-button>
            <el-dropdown
              v-if="taskActionDefs(row.status).length > 0"
              trigger="click"
              @command="(cmd: string) => handleRowAction(row, cmd)"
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
      <el-empty v-if="!loading && list.length === 0" description="暂无任务" :image-size="70" />
      <pagination
        v-show="total > 0"
        v-model:page="query.pageNum"
        v-model:limit="query.pageSize"
        :total="total"
        @pagination="loadList"
      />
    </template>

    <el-empty v-else-if="!projectId" description="看板视图需要先选择项目" :image-size="80" />

    <div v-else v-loading="loading" class="kanban">
      <div v-for="col in kanbanColumns" :key="col.status" class="kanban-col">
        <div class="kanban-col-head">
          <span>{{ col.label }}</span>
          <span class="col-count">{{ col.tasks.length }}</span>
        </div>
        <div class="kanban-col-body">
          <div v-for="task in col.tasks" :key="task.id" class="kanban-card" @click="openDetail(task)">
            <div class="card-top">
              <span class="card-no">{{ task.taskNo }}</span>
              <el-tag size="small" effect="plain" type="info">{{ dictLabel(erp_pm_task_type, task.taskType) }}</el-tag>
            </div>
            <div class="card-name">{{ task.taskName }}</div>
            <div class="card-meta">
              <span>{{ userName(task.ownerUserId) }}</span>
              <span>{{ toDateText(task.plannedEndAt) }}</span>
            </div>
            <el-progress :percentage="Number(task.progressPercent || 0)" :stroke-width="6" />
          </div>
          <div v-if="col.tasks.length === 0" class="kanban-empty">暂无任务</div>
        </div>
      </div>
    </div>

    <el-drawer v-model="drawerVisible" size="640px" append-to-body>
      <template #header>
        <div class="drawer-head">
          <span class="drawer-title">{{ detail.task?.taskNo || '任务详情' }}</span>
          <el-tag v-if="detail.task" size="small" effect="plain">{{ dictLabel(erp_pm_task_status, detail.task.status) }}</el-tag>
        </div>
      </template>
      <div v-loading="drawerLoading">
        <template v-if="detail.task">
          <div class="drawer-task-name">{{ detail.task.taskName }}</div>
          <div class="drawer-actions">
            <el-button
              v-if="detail.task.status !== 'COMPLETED' && detail.task.status !== 'CANCELLED'"
              size="small"
              @click="taskDialog?.open(detail.task)"
            >
              编辑任务
            </el-button>
            <el-dropdown trigger="click" @command="handleDetailAction">
              <el-button size="small" type="primary" plain>任务动作</el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-for="item in taskActionDefs(detail.task.status)" :key="item.value" :command="item.value">
                    {{ item.label }}
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="项目">{{ projectName(detail.task.projectId) }}</el-descriptions-item>
            <el-descriptions-item label="所属阶段">{{ phaseName(detail.task.phaseId) }}</el-descriptions-item>
            <el-descriptions-item label="任务类型">{{ dictLabel(erp_pm_task_type, detail.task.taskType) }}</el-descriptions-item>
            <el-descriptions-item label="负责人">{{ userName(detail.task.ownerUserId) }}</el-descriptions-item>
            <el-descriptions-item label="计划开始">{{ detail.task.plannedStartAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="计划结束">{{ detail.task.plannedEndAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="预计工时">{{ detail.task.estimatedHours ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="实际工时">{{ detail.task.actualHours ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="进度">{{ fmtPercent(detail.task.progressPercent) }}</el-descriptions-item>
            <el-descriptions-item label="权重">{{ detail.task.weight ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="说明" :span="2">{{ detail.task.description || '-' }}</el-descriptions-item>
            <el-descriptions-item v-if="detail.task.blockedReason" label="阻塞原因" :span="2">
              {{ detail.task.blockedReason }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="panel-title" style="margin-top: 14px">共同负责人 / 协作人</div>
          <el-table :data="detail.members || []" size="small" border>
            <el-table-column label="成员" min-width="110">
              <template #default="{ row }">{{ userName(row.userId) }}</template>
            </el-table-column>
            <el-table-column label="角色" width="100" align="center">
              <template #default="{ row }">{{ dictLabel(erp_pm_task_member_role, row.roleCode) }}</template>
            </el-table-column>
            <el-table-column label="主联系人" width="80" align="center">
              <template #default="{ row }">{{ row.isPrimary === 1 ? '是' : '否' }}</template>
            </el-table-column>
            <el-table-column label="责任状态" width="100" align="center">
              <template #default="{ row }">{{ dictLabel(erp_pm_task_member_status, row.memberStatus) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="110" align="center">
              <template #default="{ row }">
                <template v-if="memberCanChange(row)">
                  <el-button link type="primary" @click="handleMemberAction(row, 'COMPLETED')">完成</el-button>
                  <el-button link type="danger" @click="handleMemberAction(row, 'WITHDRAWN')">退出</el-button>
                </template>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
          </el-table>

          <div class="panel-title" style="margin-top: 14px">
            任务依赖
            <el-button link type="primary" @click="openDependency">新增依赖</el-button>
          </div>
          <el-table :data="detail.dependencies || []" size="small" border>
            <el-table-column label="前置任务" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">{{ taskNameOf(row.predecessorTaskId) }}</template>
            </el-table-column>
            <el-table-column label="后置任务" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">{{ taskNameOf(row.successorTaskId) }}</template>
            </el-table-column>
            <el-table-column label="类型" width="80" align="center">
              <template #default="{ row }">{{ dictLabel(erp_pm_task_dependency_type, row.dependencyType) }}</template>
            </el-table-column>
            <el-table-column label="延时(天)" prop="lagDays" width="80" align="center" />
            <el-table-column label="操作" width="70" align="center">
              <template #default="{ row }">
                <el-button link type="danger" @click="handleDeleteDependency(row.id!)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="(detail.dependencies || []).length === 0" description="暂无依赖" :image-size="48" />

          <div class="panel-title" style="margin-top: 14px">执行履历</div>
          <el-timeline>
            <el-timeline-item v-for="log in detail.logs || []" :key="log.id" :timestamp="log.operatedAt" placement="top">
              <div class="log-line">
                {{ log.actionCode }}
                <span v-if="log.fromStatus || log.toStatus" class="log-sub">
                  （{{ dictLabel(erp_pm_task_status, log.fromStatus) }} → {{ dictLabel(erp_pm_task_status, log.toStatus) }}）
                </span>
                <span v-if="log.fromProgress != null" class="log-sub">
                  {{ log.fromProgress }}% → {{ log.toProgress }}%
                </span>
              </div>
              <div v-if="log.actionRemark" class="log-sub">{{ log.actionRemark }}</div>
              <div class="log-sub">{{ userName(log.operatorUserId) }}</div>
            </el-timeline-item>
          </el-timeline>
          <el-empty v-if="(detail.logs || []).length === 0" description="暂无执行履历" :image-size="48" />
        </template>
      </div>
    </el-drawer>

    <TaskFormDialog v-if="projectId" ref="taskDialog" :project-id="projectId!" @saved="handleSaved" />

    <el-dialog v-model="depVisible" title="新增任务依赖" width="520px" append-to-body>
      <el-form ref="depFormRef" :model="depForm" :rules="depRules" label-width="96px">
        <el-form-item label="前置任务" prop="predecessorTaskId">
          <el-select v-model="depForm.predecessorTaskId" filterable placeholder="选择前置任务" style="width: 100%">
            <el-option
              v-for="item in projectTasks"
              :key="item.id!"
              :label="[item.taskNo, item.taskName].filter(Boolean).join(' - ')"
              :value="item.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="后置任务" prop="successorTaskId">
          <el-select v-model="depForm.successorTaskId" filterable placeholder="选择后置任务" style="width: 100%">
            <el-option
              v-for="item in projectTasks"
              :key="item.id!"
              :label="[item.taskNo, item.taskName].filter(Boolean).join(' - ')"
              :value="item.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="依赖类型">
          <el-select v-model="depForm.dependencyType" style="width: 100%">
            <el-option v-for="item in erp_pm_task_dependency_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="延时(天)">
          <el-input-number v-model="depForm.lagDays" :min="0" :controls="false" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="depVisible = false">取消</el-button>
        <el-button type="primary" :loading="depSubmitting" @click="submitDependency">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.task-page {
  background: #f5f6f8;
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

.kanban {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 8px;
}

.kanban-col {
  flex: 1 0 240px;
  min-width: 240px;
  background: #f0f2f5;
  border: 1px solid #e4e7ed;
}

.kanban-col-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  font-size: 13px;
  font-weight: 600;
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
}

.col-count {
  font-weight: 400;
  color: #909399;
}

.kanban-col-body {
  min-height: 200px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.kanban-card {
  padding: 8px 10px;
  background: #fff;
  border: 1px solid #e4e7ed;
  cursor: pointer;
  transition: border-color 0.15s;
}

.kanban-card:hover {
  border-color: #1d4ed8;
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.card-no {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  color: #64748b;
}

.card-name {
  margin-top: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.card-meta {
  display: flex;
  justify-content: space-between;
  margin: 6px 0;
  font-size: 12px;
  color: #909399;
}

.kanban-empty {
  padding: 16px 0;
  text-align: center;
  font-size: 12px;
  color: #c0c4cc;
}

.drawer-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.drawer-title {
  font-weight: 600;
}

.drawer-task-name {
  font-size: 16px;
  font-weight: 600;
  color: #1f2d3d;
}

.drawer-actions {
  display: flex;
  gap: 8px;
  margin: 10px 0 12px;
}

.panel-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-weight: 600;
  color: #303133;
}

.log-line {
  font-size: 13px;
  color: #303133;
}

.log-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #909399;
}

.muted {
  color: #c0c4cc;
}
</style>
