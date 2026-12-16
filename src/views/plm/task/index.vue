<script setup lang="ts" name="PmTaskCenter">
/**
 * 任务中心（任务列表 + 工时记录聚合页）
 *
 * - 任务状态机与后端 ProjectTaskServiceImpl.action 对齐：
 *   TODO → START → IN_PROGRESS →（PROGRESS/BLOCK/COMPLETE）→ COMPLETED/CANCELLED；BLOCKED → RESUME → IN_PROGRESS
 *   动作接口权限统一为 pm:task:progress，动作取值 START/PROGRESS/BLOCK/RESUME/COMPLETE/REOPEN/CANCEL
 * - 任务列表不返回项目名称/负责人姓名：项目按项目档案批量解析（无 pm:project:list 权限时回退项目ID）；
 *   负责人展示用户ID（后端 Long 序列化为字符串，前端不得转 Number，避免雪花ID精度丢失）
 * - 任务无独立优先级字段，列表「优先级」展示所属项目优先级（字典 erp_pm_priority），表头已注明
 * - 「主负责人」标记：任务负责人由成员主联系人回写（同一任务最多一名主联系人，服务端 replaceMembers 保证）
 * - 工时新增仅草稿、日期不晚于今天、确认后回写任务实际工时；冲销需填原因（后端写入备注）
 * - URL 携带 ?projectId=xxx（工作台跳转）时初始化任务页签项目过滤
 */
import { ElMessageBox } from 'element-plus'
import { useRoute } from 'vue-router'
import type { Project } from '@/types/api/plm/project'
import type {
  ProjectTask,
  ProjectTaskActionForm,
  ProjectTaskDependency,
  ProjectTaskDependencyForm,
  ProjectTaskDetail,
  ProjectTaskForm,
  ProjectTaskMember,
  ProjectTaskMemberForm,
  ProjectTaskQuery,
} from '@/types/api/plm/task'
import type { ProjectWorklog, ProjectWorklogQuery } from '@/types/api/plm/worklog'
import {
  addTask,
  addTaskDependency,
  delTask,
  delTaskDependency,
  getTask,
  listProjectTasks,
  listTask,
  taskAction,
  updateTask,
  updateTaskMemberStatus,
} from '@/api/plm/task'
import {
  addWorklog,
  confirmWorklog,
  delWorklog,
  listWorklog,
  updateWorklog,
  voidWorklog,
} from '@/api/plm/worklog'
import { listProject } from '@/api/plm/project'
import { checkPermi } from '@/utils/permission'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'

const { proxy } = getCurrentInstance() as any
const route = useRoute()

const {
  erp_pm_task_status,
  erp_pm_task_type,
  erp_pm_task_member_role,
  erp_pm_task_member_status,
  erp_pm_task_dependency_type,
  erp_pm_priority,
  erp_pm_status_action,
  erp_pm_worklog_status,
  erp_pm_worklog_type,
  erp_pm_worklog_source,
} = useDict(
  'erp_pm_task_status',
  'erp_pm_task_type',
  'erp_pm_task_member_role',
  'erp_pm_task_member_status',
  'erp_pm_task_dependency_type',
  'erp_pm_priority',
  'erp_pm_status_action',
  'erp_pm_worklog_status',
  'erp_pm_worklog_type',
  'erp_pm_worklog_source',
)

const canQueryTask = checkPermi(['pm:task:query'])
const canWorklog = checkPermi(['pm:task:worklog'])
const canDependency = checkPermi(['pm:task:dependency'])

/* ================= 通用展示helper ================= */

function dictItem(options: any[] | undefined, value?: string) {
  return (options || []).find((item: any) => item.value === value)
}

function dictLabel(options: any[] | undefined, value?: string): string {
  const hit = dictItem(options, value)
  return hit?.label || value || '-'
}

/** el-tag 的 type 取自字典 listClass（elTagType） */
function dictTagType(options: any[] | undefined, value?: string): any {
  return dictItem(options, value)?.elTagType || 'info'
}

function idText(value?: string): string {
  return value ? `#${value}` : '-'
}

/** 后端 LocalDateTime 可能为 ISO（2026-12-08T10:00:00），统一成展示/回填用格式 */
function toDateTimeText(value?: string): string | undefined {
  if (!value) return undefined
  return String(value).replace('T', ' ').replace(/\.\d+$/, '').slice(0, 19)
}

function dateTimeText(value?: string): string {
  return toDateTimeText(value) || '-'
}

function dateText(value?: string): string {
  const text = toDateTimeText(value)
  return text ? text.slice(0, 10) : '-'
}

/** BigDecimal 序列化为 number，但统一用 Number 兜底，避免字符串调用 toFixed 崩溃 */
function decimalText(value?: number | string | null, digits = 2): string {
  if (value === undefined || value === null || value === '') return '-'
  const num = Number(value)
  return Number.isFinite(num) ? num.toFixed(digits) : '-'
}

function progressValue(value?: number | string | null): number {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return 0
  return Math.min(100, Math.max(0, Math.round(num * 100) / 100))
}

function progressText(value?: number | string | null): string {
  if (value === undefined || value === null || value === '') return '-'
  return `${progressValue(value)}%`
}

function hoursText(value?: number | string | null): string {
  const text = decimalText(value)
  return text === '-' ? '-' : `${text} h`
}

/** ID 文本校验：后端 Long，必须是纯数字字符串（保持字符串精度） */
function isIdText(value?: string): boolean {
  return !!value && /^\d+$/.test(String(value).trim())
}

function todayText(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${mm}-${dd}`
}

/* ================= 项目档案解析（名称/优先级） ================= */

const projectMap = reactive<Record<string, Project>>({})
let projectMapRequested = false

function loadProjectMap() {
  if (projectMapRequested || !checkPermi(['pm:project:list'])) return
  projectMapRequested = true
  listProject({ pageNum: 1, pageSize: 500 })
    .then((res) => {
      ;(res.rows || []).forEach((item: Project) => {
        if (item.id) projectMap[item.id] = item
      })
    })
    .catch(() => {
      // 辅助信息解析失败不影响主流程，允许下次刷新重试；错误提示由全局拦截器负责
      projectMapRequested = false
    })
}

function projectLabel(projectId?: string): string {
  if (!projectId) return '-'
  const project = projectMap[projectId]
  return project ? [project.projectNo, project.projectName].filter(Boolean).join(' - ') || projectId : projectId
}

function projectPriority(projectId?: string): string | undefined {
  return projectId ? projectMap[projectId]?.priority : undefined
}

/* ================= 任务：查询与列表 ================= */

const routeProjectId = (() => {
  const raw = route.query.projectId
  const value = Array.isArray(raw) ? raw[0] : raw
  return value ? String(value) : undefined
})()

const activeTab = ref('task')
const showTaskSearch = ref(true)
const taskLoading = ref(false)
const taskList = ref<ProjectTask[]>([])
const taskTotal = ref(0)

const taskQuery = reactive<ProjectTaskQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: routeProjectId,
  status: undefined,
  taskType: undefined,
  ownerUserId: undefined,
  taskNo: undefined,
  taskName: undefined,
})

function taskQueryParams(): ProjectTaskQuery {
  return {
    pageNum: taskQuery.pageNum,
    pageSize: taskQuery.pageSize,
    projectId: taskQuery.projectId || undefined,
    status: taskQuery.status || undefined,
    taskType: taskQuery.taskType || undefined,
    ownerUserId: taskQuery.ownerUserId?.trim() || undefined,
    taskNo: taskQuery.taskNo?.trim() || undefined,
    taskName: taskQuery.taskName?.trim() || undefined,
  }
}

function getTaskList() {
  taskLoading.value = true
  listTask(taskQueryParams())
    .then((res) => {
      taskList.value = res.rows || []
      taskTotal.value = res.total || 0
      loadProjectMap()
    })
    .finally(() => {
      taskLoading.value = false
    })
}

function handleTaskQuery() {
  taskQuery.pageNum = 1
  getTaskList()
}

function resetTaskQuery() {
  taskQuery.projectId = undefined
  taskQuery.status = undefined
  taskQuery.taskType = undefined
  taskQuery.ownerUserId = undefined
  taskQuery.taskNo = undefined
  taskQuery.taskName = undefined
  handleTaskQuery()
}

function handleTaskExport() {
  proxy?.download('pm/task/export', { ...taskQuery }, '任务列表.xlsx')
}

/* ================= 任务动作 ================= */

/** 动作按钮文案（允许手写）；实际动作值以后端控制器/服务校验为准 */
const TASK_ACTION_LABEL: Record<string, string> = {
  START: '开始',
  PROGRESS: '更新进度',
  BLOCK: '标记阻塞',
  RESUME: '恢复',
  COMPLETE: '完成',
  REOPEN: '重开',
  CANCEL: '取消',
}

/** 各状态可执行动作（与后端 action 校验分支一致） */
function availableActions(status?: string): string[] {
  switch (status) {
    case 'TODO':
      return ['START', 'CANCEL']
    case 'IN_PROGRESS':
      return ['PROGRESS', 'BLOCK', 'COMPLETE', 'CANCEL']
    case 'BLOCKED':
      return ['RESUME', 'CANCEL']
    case 'COMPLETED':
      return ['REOPEN']
    default:
      return []
  }
}

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionTarget = ref<ProjectTask>({})
const actionForm = reactive<ProjectTaskActionForm>({
  action: '',
  progressPercent: undefined,
  blockedReason: '',
  completedRemark: '',
  remark: '',
})

const currentActionLabel = computed(() => TASK_ACTION_LABEL[actionForm.action] || '任务动作')

function handleActionCommand(row: ProjectTask, action: string) {
  actionTarget.value = row
  Object.assign(actionForm, {
    action,
    progressPercent: undefined,
    blockedReason: '',
    completedRemark: '',
    remark: '',
  })
  actionVisible.value = true
}

function submitAction() {
  if (!actionTarget.value.id) return
  if (actionForm.action === 'PROGRESS') {
    const percent = Number(actionForm.progressPercent)
    if (!Number.isFinite(percent) || percent < 0 || percent > 99) {
      proxy?.$modal.msgWarning('进度必须在 0-99 之间，完成请使用「完成」动作')
      return
    }
  }
  if (actionForm.action === 'BLOCK' && !actionForm.blockedReason?.trim()) {
    proxy?.$modal.msgWarning('阻塞原因不能为空')
    return
  }
  if (actionForm.action === 'CANCEL' && !actionForm.remark?.trim()) {
    proxy?.$modal.msgWarning('取消任务必须填写原因')
    return
  }
  const payload: ProjectTaskActionForm = {
    action: actionForm.action,
    remark: actionForm.remark?.trim() || undefined,
  }
  if (actionForm.action === 'PROGRESS') {
    payload.progressPercent = Number(actionForm.progressPercent)
  }
  if (actionForm.action === 'BLOCK') {
    payload.blockedReason = actionForm.blockedReason!.trim()
  }
  if (actionForm.action === 'COMPLETE') {
    payload.completedRemark = actionForm.completedRemark?.trim() || undefined
  }
  const taskId = actionTarget.value.id
  actionSubmitting.value = true
  taskAction(taskId, payload)
    .then(() => {
      proxy?.$modal.msgSuccess(`${currentActionLabel.value}成功`)
      actionVisible.value = false
      getTaskList()
      if (detailVisible.value && detailId.value === taskId) loadTaskDetail(taskId)
    })
    .finally(() => {
      actionSubmitting.value = false
    })
}

/* ================= 任务：新建/编辑 ================= */

interface TaskMemberEdit {
  userId?: string
  roleCode?: string
  isPrimary?: number
  responsibility?: string
}

const taskFormVisible = ref(false)
const taskFormMode = ref<'add' | 'edit'>('add')
const taskFormSubmitting = ref(false)
const taskFormRef = ref()

/** 表单内 ID 一律保持字符串（后端 Long 序列化为字符串，避免 JS Number 精度丢失） */
const taskForm = reactive({
  id: undefined as string | undefined,
  version: undefined as number | undefined,
  projectId: undefined as string | undefined,
  phaseId: undefined as string | undefined,
  parentTaskId: undefined as string | undefined,
  taskName: '',
  taskType: undefined as string | undefined,
  description: '',
  ownerUserId: undefined as string | undefined,
  plannedStartAt: undefined as string | undefined,
  plannedEndAt: undefined as string | undefined,
  estimatedHours: undefined as number | undefined,
  weight: undefined as number | undefined,
  sortOrder: undefined as number | undefined,
  members: [] as TaskMemberEdit[],
})

const taskFormRules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
  taskName: [{ required: true, message: '任务名称不能为空', trigger: 'blur' }],
  taskType: [{ required: true, message: '请选择任务类型', trigger: 'change' }],
  ownerUserId: [{ required: true, message: '负责人用户ID不能为空', trigger: 'blur' }],
}

function resetTaskForm() {
  Object.assign(taskForm, {
    id: undefined,
    version: undefined,
    projectId: undefined,
    phaseId: undefined,
    parentTaskId: undefined,
    taskName: '',
    taskType: undefined,
    description: '',
    ownerUserId: undefined,
    plannedStartAt: undefined,
    plannedEndAt: undefined,
    estimatedHours: undefined,
    weight: undefined,
    sortOrder: undefined,
  })
  taskForm.members = []
}

function addMemberRow() {
  taskForm.members.push({ userId: undefined, roleCode: 'RESPONSIBLE', isPrimary: 0, responsibility: '' })
}

function removeMemberRow(index: number) {
  taskForm.members.splice(index, 1)
}

/** 成员：用户ID必填且不重复；同一任务最多一名主负责人（与后端一致） */
function validateMembers(): boolean {
  const userIds = new Set<string>()
  let primaryCount = 0
  for (const member of taskForm.members) {
    const userId = member.userId?.trim()
    if (!isIdText(userId)) {
      proxy?.$modal.msgWarning('成员用户ID必须是数字')
      return false
    }
    if (userIds.has(userId!)) {
      proxy?.$modal.msgWarning(`任务成员重复：${userId}`)
      return false
    }
    userIds.add(userId!)
    if (member.isPrimary === 1) primaryCount += 1
  }
  if (primaryCount > 1) {
    proxy?.$modal.msgWarning('同一任务最多一名主负责人')
    return false
  }
  return true
}

function handleAddTask() {
  resetTaskForm()
  taskFormMode.value = 'add'
  if (taskQuery.projectId) taskForm.projectId = taskQuery.projectId
  taskFormVisible.value = true
  nextTick(() => taskFormRef.value?.clearValidate())
}

function handleEditTask(row: ProjectTask) {
  resetTaskForm()
  taskFormMode.value = 'edit'
  Object.assign(taskForm, {
    id: row.id,
    version: row.version,
    projectId: row.projectId,
    phaseId: row.phaseId,
    parentTaskId: row.parentTaskId,
    taskName: row.taskName || '',
    taskType: row.taskType,
    description: row.description || '',
    ownerUserId: row.ownerUserId,
    plannedStartAt: toDateTimeText(row.plannedStartAt),
    plannedEndAt: toDateTimeText(row.plannedEndAt),
    estimatedHours: row.estimatedHours != null ? Number(row.estimatedHours) : undefined,
    weight: row.weight != null ? Number(row.weight) : undefined,
    sortOrder: row.sortOrder,
  })
  taskFormVisible.value = true
  nextTick(() => taskFormRef.value?.clearValidate())
  // 列表不返回成员，编辑时补齐（需 pm:task:query；无权限时不发起请求，保存也不会变更成员）
  if (row.id && canQueryTask) {
    const editingId = row.id
    getTask(editingId)
      .then((res) => {
        if (taskFormMode.value !== 'edit' || taskForm.id !== editingId) return
        const detail = res.data || {}
        if (detail.task?.version != null) taskForm.version = detail.task.version
        if (!taskForm.ownerUserId && detail.task?.ownerUserId) taskForm.ownerUserId = detail.task.ownerUserId
        taskForm.members = (detail.members || []).map((member) => ({
          userId: member.userId,
          roleCode: member.roleCode,
          isPrimary: member.isPrimary === 1 ? 1 : 0,
          responsibility: member.responsibility || '',
        }))
      })
      .catch(() => {
        // 成员加载失败不阻断编辑主表单；错误提示由全局拦截器负责
      })
  }
}

function submitTaskForm() {
  taskFormRef.value
    ?.validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (!isIdText(taskForm.ownerUserId)) {
        proxy?.$modal.msgWarning('请输入数字形式的负责人用户ID')
        return
      }
      if (taskForm.phaseId && !isIdText(taskForm.phaseId)) {
        proxy?.$modal.msgWarning('阶段ID必须是数字')
        return
      }
      if (taskForm.parentTaskId && !isIdText(taskForm.parentTaskId)) {
        proxy?.$modal.msgWarning('父任务ID必须是数字')
        return
      }
      if (!validateMembers()) return
      if (taskForm.plannedStartAt && taskForm.plannedEndAt && taskForm.plannedStartAt > taskForm.plannedEndAt) {
        proxy?.$modal.msgWarning('计划结束时间不能早于计划开始时间')
        return
      }
      const isEdit = taskFormMode.value === 'edit'
      const members = taskForm.members.map((member: ProjectTaskMemberForm) => ({
        userId: member.userId?.trim(),
        roleCode: member.roleCode,
        isPrimary: member.isPrimary === 1 ? 1 : 0,
        responsibility: member.responsibility?.trim() || undefined,
      }))
      const payload: ProjectTaskForm = {
        id: taskForm.id,
        version: taskForm.version,
        projectId: taskForm.projectId,
        phaseId: taskForm.phaseId?.trim() || undefined,
        parentTaskId: taskForm.parentTaskId?.trim() || undefined,
        taskName: taskForm.taskName.trim(),
        taskType: taskForm.taskType,
        description: taskForm.description?.trim() || undefined,
        ownerUserId: taskForm.ownerUserId!.trim(),
        plannedStartAt: taskForm.plannedStartAt || undefined,
        plannedEndAt: taskForm.plannedEndAt || undefined,
        estimatedHours: taskForm.estimatedHours,
        weight: taskForm.weight,
        sortOrder: taskForm.sortOrder,
        // 传空数组会触发服务端“整体替换”并清空成员（负责人被置空），因此无成员时按“本次不动成员”处理
        members: members.length > 0 ? members : undefined,
      }
      if (isEdit && (!payload.id || payload.version == null)) {
        proxy?.$modal.msgWarning('缺少版本号，请刷新列表后重试')
        return
      }
      taskFormSubmitting.value = true
      const request = isEdit ? updateTask(payload) : addTask(payload)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(isEdit ? '修改成功' : '新增成功')
          taskFormVisible.value = false
          getTaskList()
          if (isEdit && detailVisible.value && detailId.value === payload.id) loadTaskDetail(payload.id!)
        })
        .finally(() => {
          taskFormSubmitting.value = false
        })
    })
}

function handleDeleteTask(row: ProjectTask) {
  proxy?.$modal
    .confirm(`是否确认删除任务「${row.taskNo || row.taskName || ''}」？仅待开始/已取消任务可删除。`)
    .then(() => delTask(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      if (detailId.value === row.id) detailVisible.value = false
      getTaskList()
    })
    .catch(() => {})
}

/* ================= 任务详情抽屉 ================= */

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref<string>()
const detail = ref<ProjectTaskDetail>({})
const detailProjectTasks = ref<ProjectTask[]>([])
const taskCache = reactive<Record<string, ProjectTask>>({})

const detailTask = computed<ProjectTask>(() => detail.value.task || {})
const dependencyCandidates = computed(() =>
  detailProjectTasks.value.filter((item: ProjectTask) => item.id && item.id !== detailTask.value.id),
)

function cacheTasks(tasks: ProjectTask[]) {
  tasks.forEach((item) => {
    if (item.id) taskCache[item.id] = item
  })
}

function taskLabel(taskId?: string): string {
  if (!taskId) return '-'
  const task = taskCache[taskId]
  return task ? [task.taskNo, task.taskName].filter(Boolean).join(' - ') || `#${taskId}` : `#${taskId}`
}

function openTaskDetail(row: ProjectTask) {
  if (!row.id) return
  detailVisible.value = true
  loadTaskDetail(row.id)
}

function loadTaskDetail(id: string) {
  detailId.value = id
  detailLoading.value = true
  getTask(id)
    .then((res) => {
      detail.value = res.data || {}
      resetDependencyForm()
      const projectId = detail.value.task?.projectId
      if (projectId) {
        listProjectTasks(projectId)
          .then((taskRes) => {
            detailProjectTasks.value = taskRes.data || []
            cacheTasks(detailProjectTasks.value)
          })
          .catch(() => {
            detailProjectTasks.value = []
          })
      }
    })
    .finally(() => {
      detailLoading.value = false
    })
}

const dependencyForm = reactive<ProjectTaskDependencyForm>({
  predecessorTaskId: undefined,
  dependencyType: 'FS',
  lagDays: 0,
})

function resetDependencyForm() {
  dependencyForm.predecessorTaskId = undefined
  dependencyForm.dependencyType = 'FS'
  dependencyForm.lagDays = 0
}

function handleAddDependency() {
  const task = detail.value.task
  const taskId = task?.id
  const projectId = task?.projectId
  if (!taskId || !projectId) return
  const predecessorTaskId = dependencyForm.predecessorTaskId
  if (!predecessorTaskId) {
    proxy?.$modal.msgWarning('请选择前置任务')
    return
  }
  if (predecessorTaskId === taskId) {
    proxy?.$modal.msgWarning('任务不能依赖自身')
    return
  }
  addTaskDependency({
    projectId,
    predecessorTaskId,
    successorTaskId: taskId,
    dependencyType: dependencyForm.dependencyType,
    lagDays: dependencyForm.lagDays ?? 0,
  })
    .then(() => {
      proxy?.$modal.msgSuccess('依赖关系已新增')
      resetDependencyForm()
      loadTaskDetail(taskId)
    })
    .catch(() => {
      // 环检测等业务错误由全局响应拦截器弹出，此处不重复提示
    })
}

function handleRemoveDependency(row: ProjectTaskDependency) {
  if (!row.id) return
  proxy?.$modal
    .confirm('是否确认删除该任务依赖关系？')
    .then(() => delTaskDependency(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('依赖关系已删除')
      if (detailId.value) loadTaskDetail(detailId.value)
    })
    .catch(() => {})
}

/** 成员个人责任状态：COMPLETED / WITHDRAWN（仅 ACTIVE 成员可变更） */
function handleMemberStatus(member: ProjectTaskMember, memberStatus: 'COMPLETED' | 'WITHDRAWN') {
  const taskId = detail.value.task?.id
  if (!taskId || !member.id) return
  const actionText = memberStatus === 'COMPLETED' ? '标记个人责任完成' : '退出任务'
  ElMessageBox.prompt(`是否将成员 ${idText(member.userId)} ${actionText}？可填写备注：`, '任务成员状态', {
    inputType: 'textarea',
    inputPlaceholder: '备注（可选）',
    inputValidator: () => true,
  })
    .then(({ value }: { value: string }) =>
      updateTaskMemberStatus(taskId, member.id!, memberStatus, value?.trim() || undefined).then(() => {
        proxy?.$modal.msgSuccess('成员状态已更新')
        loadTaskDetail(taskId)
      }),
    )
    .catch(() => {})
}

/* ================= 工时：查询与列表 ================= */

const showWorklogSearch = ref(true)
const worklogLoading = ref(false)
const worklogList = ref<ProjectWorklog[]>([])
const worklogTotal = ref(0)
const worklogDateRange = ref<string[]>([])
const worklogLoaded = ref(false)

const worklogQuery = reactive<ProjectWorklogQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: undefined,
  taskId: undefined,
  userId: undefined,
  recordStatus: undefined,
  beginDate: undefined,
  endDate: undefined,
})

function getWorklogList() {
  if (!canWorklog) return
  worklogLoading.value = true
  worklogQuery.beginDate = worklogDateRange.value?.[0] || undefined
  worklogQuery.endDate = worklogDateRange.value?.[1] || undefined
  listWorklog({
    pageNum: worklogQuery.pageNum,
    pageSize: worklogQuery.pageSize,
    projectId: worklogQuery.projectId || undefined,
    taskId: worklogQuery.taskId?.trim() || undefined,
    userId: worklogQuery.userId?.trim() || undefined,
    recordStatus: worklogQuery.recordStatus || undefined,
    beginDate: worklogQuery.beginDate,
    endDate: worklogQuery.endDate,
  })
    .then((res) => {
      worklogList.value = res.rows || []
      worklogTotal.value = res.total || 0
      loadProjectMap()
    })
    .finally(() => {
      worklogLoading.value = false
    })
}

function handleWorklogQuery() {
  worklogQuery.pageNum = 1
  getWorklogList()
}

function resetWorklogQuery() {
  worklogQuery.projectId = undefined
  worklogQuery.taskId = undefined
  worklogQuery.userId = undefined
  worklogQuery.recordStatus = undefined
  worklogDateRange.value = []
  handleWorklogQuery()
}

function ensureWorklogLoaded() {
  if (!worklogLoaded.value && canWorklog) {
    worklogLoaded.value = true
    getWorklogList()
  }
}

watch(activeTab, (tab: string) => {
  if (tab === 'worklog') ensureWorklogLoaded()
})

/* ================= 工时：新增/编辑/确认/冲销 ================= */

interface WorklogFormState {
  id?: string
  version?: number
  projectId?: string
  taskId?: string
  userId?: string
  workDate?: string
  workHours?: number
  workType?: string
  workContent: string
}

const worklogFormVisible = ref(false)
const worklogFormMode = ref<'add' | 'edit'>('add')
const worklogFormSubmitting = ref(false)
const worklogFormRef = ref()
const worklogTaskOptions = ref<ProjectTask[]>([])
const worklogTaskLoading = ref(false)

const worklogForm = reactive<WorklogFormState>({
  id: undefined,
  version: undefined,
  projectId: undefined,
  taskId: undefined,
  userId: undefined,
  workDate: todayText(),
  workHours: undefined,
  workType: undefined,
  workContent: '',
})

const worklogFormRules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
  taskId: [{ required: true, message: '请选择或输入任务ID', trigger: 'change' }],
  workDate: [{ required: true, message: '请选择工作日期', trigger: 'change' }],
  workHours: [{ required: true, message: '工时不能为空', trigger: 'blur' }],
}

/** 当前选中任务不在远程选项集时保留回显 */
const worklogTaskDisplayOptions = computed<ProjectTask[]>(() => {
  const options = worklogTaskOptions.value
  const currentId = worklogForm.taskId
  if (!currentId || options.some((item: ProjectTask) => item.id === currentId)) return options
  return [taskCache[currentId] || { id: currentId, taskName: `任务 #${currentId}` }, ...options]
})

function taskOptionLabel(task: ProjectTask): string {
  return [task.taskNo, task.taskName].filter(Boolean).join(' - ') || (task.id ? `#${task.id}` : '-')
}

function loadWorklogTaskOptions(projectId?: string) {
  worklogTaskOptions.value = []
  if (!projectId || !canQueryTask) return
  worklogTaskLoading.value = true
  listProjectTasks(projectId)
    .then((res) => {
      worklogTaskOptions.value = res.data || []
      cacheTasks(worklogTaskOptions.value)
    })
    .catch(() => {
      worklogTaskOptions.value = []
    })
    .finally(() => {
      worklogTaskLoading.value = false
    })
}

/** 项目切换后清空已选任务并重新加载候选 */
function handleWorklogProjectChange(value?: string) {
  worklogForm.taskId = undefined
  loadWorklogTaskOptions(value)
}

/** 工时日期不允许未来（后端同口径校验） */
function disabledFutureDate(date: Date): boolean {
  return date.getTime() > Date.now()
}

function resetWorklogForm() {
  Object.assign(worklogForm, {
    id: undefined,
    version: undefined,
    projectId: undefined,
    taskId: undefined,
    userId: undefined,
    workDate: todayText(),
    workHours: undefined,
    workType: undefined,
    workContent: '',
  })
  worklogTaskOptions.value = []
}

function handleAddWorklog() {
  resetWorklogForm()
  worklogFormMode.value = 'add'
  if (worklogQuery.projectId) {
    worklogForm.projectId = worklogQuery.projectId
    loadWorklogTaskOptions(worklogQuery.projectId)
  }
  worklogFormVisible.value = true
  nextTick(() => worklogFormRef.value?.clearValidate())
}

function handleEditWorklog(row: ProjectWorklog) {
  resetWorklogForm()
  worklogFormMode.value = 'edit'
  Object.assign(worklogForm, {
    id: row.id,
    version: row.version,
    projectId: row.projectId,
    taskId: row.taskId,
    userId: row.userId,
    workDate: row.workDate,
    workHours: row.workHours != null ? Number(row.workHours) : undefined,
    workType: row.workType,
    workContent: row.workContent || '',
  })
  if (row.projectId) loadWorklogTaskOptions(row.projectId)
  worklogFormVisible.value = true
  nextTick(() => worklogFormRef.value?.clearValidate())
}

function submitWorklogForm() {
  worklogFormRef.value
    ?.validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (!isIdText(worklogForm.taskId)) {
        proxy?.$modal.msgWarning('任务ID必须是数字')
        return
      }
      if (worklogForm.userId && !isIdText(worklogForm.userId)) {
        proxy?.$modal.msgWarning('人员ID必须是数字')
        return
      }
      const isEdit = worklogFormMode.value === 'edit'
      const payload: ProjectWorklog = {
        id: worklogForm.id,
        version: worklogForm.version,
        projectId: worklogForm.projectId,
        taskId: worklogForm.taskId?.trim(),
        userId: worklogForm.userId?.trim() || undefined,
        workDate: worklogForm.workDate,
        workHours: worklogForm.workHours,
        workType: worklogForm.workType,
        workContent: worklogForm.workContent?.trim() || undefined,
      }
      if (isEdit && (!payload.id || payload.version == null)) {
        proxy?.$modal.msgWarning('缺少版本号，请刷新列表后重试')
        return
      }
      worklogFormSubmitting.value = true
      const request = isEdit ? updateWorklog(payload) : addWorklog(payload)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(isEdit ? '修改成功' : '新增成功')
          worklogFormVisible.value = false
          worklogLoaded.value = true
          getWorklogList()
        })
        .finally(() => {
          worklogFormSubmitting.value = false
        })
    })
}

function handleConfirmWorklog(row: ProjectWorklog) {
  proxy?.$modal
    .confirm(`是否确认工时记录（${row.workDate || ''} / ${decimalText(row.workHours)} 小时）？确认后将回写任务实际工时。`)
    .then(() => confirmWorklog(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('工时已确认')
      getWorklogList()
    })
    .catch(() => {})
}

function handleVoidWorklog(row: ProjectWorklog) {
  ElMessageBox.prompt('冲销后该工时不再参与任务实际工时统计，请输入冲销原因', `冲销工时 - ${row.workDate || ''}`, {
    inputType: 'textarea',
    inputPlaceholder: '冲销原因',
    inputValidator: (value: string) => (value && value.trim() ? true : '冲销原因不能为空'),
  })
    .then(({ value }: { value: string }) =>
      voidWorklog(row.id!, value.trim()).then(() => {
        proxy?.$modal.msgSuccess('工时已冲销')
        getWorklogList()
      }),
    )
    .catch(() => {})
}

function handleDeleteWorklog(row: ProjectWorklog) {
  proxy?.$modal
    .confirm('仅草稿状态的工时记录可以删除，是否确认删除？')
    .then(() => delWorklog(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getWorklogList()
    })
    .catch(() => {})
}

/* ================= 初始化 ================= */

getTaskList()
</script>

<template>
  <div class="app-container">
    <el-tabs v-model="activeTab">
      <!-- ========== 任务列表 ========== -->
      <el-tab-pane label="任务列表" name="task">
        <el-form v-show="showTaskSearch" :model="taskQuery" :inline="true" label-width="82px">
          <el-form-item label="项目" prop="projectId">
            <ProjectSelect v-model="taskQuery.projectId" placeholder="按项目名称搜索" style="width: 220px" />
          </el-form-item>
          <el-form-item label="状态" prop="status">
            <el-select v-model="taskQuery.status" placeholder="全部" clearable style="width: 130px">
              <el-option v-for="item in erp_pm_task_status" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="任务类型" prop="taskType">
            <el-select v-model="taskQuery.taskType" placeholder="全部" clearable style="width: 130px">
              <el-option v-for="item in erp_pm_task_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="负责人" prop="ownerUserId">
            <el-input v-model="taskQuery.ownerUserId" placeholder="用户ID" clearable style="width: 120px" @keyup.enter="handleTaskQuery" />
          </el-form-item>
          <el-form-item label="任务编号" prop="taskNo">
            <el-input v-model="taskQuery.taskNo" placeholder="任务编号" clearable style="width: 150px" @keyup.enter="handleTaskQuery" />
          </el-form-item>
          <el-form-item label="任务名称" prop="taskName">
            <el-input v-model="taskQuery.taskName" placeholder="任务名称关键字" clearable style="width: 160px" @keyup.enter="handleTaskQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleTaskQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetTaskQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button v-hasPermi="['pm:task:add']" type="primary" plain icon="Plus" @click="handleAddTask">新建任务</el-button>
          </el-col>
          <el-col :span="1.5">
            <el-button v-hasPermi="['pm:task:export']" type="warning" plain icon="Download" @click="handleTaskExport">导出</el-button>
          </el-col>
          <right-toolbar v-model:show-search="showTaskSearch" @query-table="getTaskList" />
        </el-row>

        <el-table v-loading="taskLoading" :data="taskList" border>
          <el-table-column label="任务编号" prop="taskNo" width="150" show-overflow-tooltip />
          <el-table-column label="任务名称" prop="taskName" min-width="180" show-overflow-tooltip>
            <template #default="scope">
              <el-link v-if="canQueryTask" type="primary" :underline="false" @click="openTaskDetail(scope.row)">
                {{ scope.row.taskName || '-' }}
              </el-link>
              <span v-else>{{ scope.row.taskName || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="项目" min-width="180" show-overflow-tooltip>
            <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
          </el-table-column>
          <el-table-column label="阶段" width="100" align="center">
            <template #default="scope">{{ idText(scope.row.phaseId) }}</template>
          </el-table-column>
          <el-table-column label="类型" width="90" align="center">
            <template #default="scope">
              <dict-tag :options="erp_pm_task_type" :value="scope.row.taskType" />
            </template>
          </el-table-column>
          <el-table-column label="状态" width="95" align="center">
            <template #default="scope">
              <el-tag size="small" :type="dictTagType(erp_pm_task_status, scope.row.status)">
                {{ dictLabel(erp_pm_task_status, scope.row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="优先级" width="90" align="center">
            <template #header>
              <el-tooltip content="任务无独立优先级字段，展示所属项目优先级" placement="top">
                <span>优先级</span>
              </el-tooltip>
            </template>
            <template #default="scope">
              <el-tag
                v-if="projectPriority(scope.row.projectId)"
                size="small"
                :type="dictTagType(erp_pm_priority, projectPriority(scope.row.projectId))"
              >
                {{ dictLabel(erp_pm_priority, projectPriority(scope.row.projectId)) }}
              </el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="负责人" width="160" align="center">
            <template #default="scope">
              <span v-if="scope.row.ownerUserId" class="owner-cell">
                <span>{{ idText(scope.row.ownerUserId) }}</span>
                <el-tooltip content="任务负责人由成员主联系人回写（同一任务最多一名主负责人）" placement="top">
                  <el-tag size="small" type="success" effect="plain">主</el-tag>
                </el-tooltip>
              </span>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="计划起止" width="190" align="center">
            <template #default="scope">
              <div>{{ dateText(scope.row.plannedStartAt) }}</div>
              <div class="time-end">{{ dateText(scope.row.plannedEndAt) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="进度" width="140" align="center">
            <template #default="scope">
              <el-progress :percentage="progressValue(scope.row.progressPercent)" :stroke-width="8" />
            </template>
          </el-table-column>
          <el-table-column label="预估工时" width="95" align="right">
            <template #default="scope">{{ hoursText(scope.row.estimatedHours) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="235" align="center" fixed="right">
            <template #default="scope">
              <el-button v-hasPermi="['pm:task:query']" link type="primary" @click="openTaskDetail(scope.row)">详情</el-button>
              <el-button v-hasPermi="['pm:task:edit']" link type="primary" @click="handleEditTask(scope.row)">编辑</el-button>
              <el-button v-hasPermi="['pm:task:remove']" link type="danger" @click="handleDeleteTask(scope.row)">删除</el-button>
              <el-dropdown
                v-hasPermi="['pm:task:progress']"
                trigger="click"
                :disabled="availableActions(scope.row.status).length === 0"
                @command="(cmd: string) => handleActionCommand(scope.row, cmd)"
              >
                <el-button link type="primary" :disabled="availableActions(scope.row.status).length === 0">动作</el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item v-for="action in availableActions(scope.row.status)" :key="action" :command="action">
                      {{ TASK_ACTION_LABEL[action] }}
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="taskTotal > 0"
          v-model:page="taskQuery.pageNum"
          v-model:limit="taskQuery.pageSize"
          :total="taskTotal"
          @pagination="getTaskList"
        />
      </el-tab-pane>

      <!-- ========== 工时记录 ========== -->
      <el-tab-pane label="工时记录" name="worklog">
        <el-empty v-if="!canWorklog" description="缺少工时记录权限（pm:task:worklog）" />
        <template v-else>
          <el-form v-show="showWorklogSearch" :model="worklogQuery" :inline="true" label-width="82px">
            <el-form-item label="项目" prop="projectId">
              <ProjectSelect v-model="worklogQuery.projectId" placeholder="按项目名称搜索" style="width: 220px" />
            </el-form-item>
            <el-form-item label="任务" prop="taskId">
              <el-input v-model="worklogQuery.taskId" placeholder="任务ID" clearable style="width: 130px" @keyup.enter="handleWorklogQuery" />
            </el-form-item>
            <el-form-item label="人员" prop="userId">
              <el-input v-model="worklogQuery.userId" placeholder="用户ID" clearable style="width: 120px" @keyup.enter="handleWorklogQuery" />
            </el-form-item>
            <el-form-item label="记录状态" prop="recordStatus">
              <el-select v-model="worklogQuery.recordStatus" placeholder="全部" clearable style="width: 130px">
                <el-option v-for="item in erp_pm_worklog_status" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
            <el-form-item label="日期范围">
              <el-date-picker
                v-model="worklogDateRange"
                type="daterange"
                value-format="YYYY-MM-DD"
                range-separator="-"
                start-placeholder="开始日期"
                end-placeholder="结束日期"
                style="width: 240px"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" icon="Search" @click="handleWorklogQuery">搜索</el-button>
              <el-button icon="Refresh" @click="resetWorklogQuery">重置</el-button>
            </el-form-item>
          </el-form>

          <el-row :gutter="10" class="mb8">
            <el-col :span="1.5">
              <el-button v-hasPermi="['pm:task:worklog']" type="primary" plain icon="Plus" @click="handleAddWorklog">新增工时</el-button>
            </el-col>
            <right-toolbar v-model:show-search="showWorklogSearch" @query-table="getWorklogList" />
          </el-row>

          <el-table v-loading="worklogLoading" :data="worklogList" border>
            <el-table-column label="工作日期" prop="workDate" width="110" align="center" />
            <el-table-column label="项目" min-width="170" show-overflow-tooltip>
              <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
            </el-table-column>
            <el-table-column label="任务" min-width="170" show-overflow-tooltip>
              <template #default="scope">{{ taskLabel(scope.row.taskId) }}</template>
            </el-table-column>
            <el-table-column label="人员" width="110" align="center">
              <template #default="scope">{{ idText(scope.row.userId) }}</template>
            </el-table-column>
            <el-table-column label="工时" width="90" align="right">
              <template #default="scope">{{ hoursText(scope.row.workHours) }}</template>
            </el-table-column>
            <el-table-column label="类型" width="90" align="center">
              <template #default="scope">
                <dict-tag :options="erp_pm_worklog_type" :value="scope.row.workType" />
              </template>
            </el-table-column>
            <el-table-column label="状态" width="95" align="center">
              <template #default="scope">
                <el-tag size="small" :type="dictTagType(erp_pm_worklog_status, scope.row.recordStatus)">
                  {{ dictLabel(erp_pm_worklog_status, scope.row.recordStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="工作内容" prop="workContent" min-width="200" show-overflow-tooltip />
            <el-table-column label="来源" width="90" align="center">
              <template #default="scope">
                <dict-tag :options="erp_pm_worklog_source" :value="scope.row.sourceType" />
              </template>
            </el-table-column>
            <el-table-column label="确认信息" width="180" align="center">
              <template #default="scope">
                <span v-if="scope.row.confirmedBy || scope.row.confirmedAt">
                  {{ idText(scope.row.confirmedBy) }} {{ dateTimeText(scope.row.confirmedAt) }}
                </span>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="220" align="center" fixed="right">
              <template #default="scope">
                <el-button
                  v-if="scope.row.recordStatus === 'DRAFT'"
                  v-hasPermi="['pm:task:worklog']"
                  link
                  type="primary"
                  @click="handleEditWorklog(scope.row)"
                >编辑</el-button>
                <el-button
                  v-if="scope.row.recordStatus === 'DRAFT'"
                  v-hasPermi="['pm:task:worklog']"
                  link
                  type="success"
                  @click="handleConfirmWorklog(scope.row)"
                >确认</el-button>
                <el-button
                  v-if="scope.row.recordStatus !== 'VOID'"
                  v-hasPermi="['pm:task:worklog']"
                  link
                  type="warning"
                  @click="handleVoidWorklog(scope.row)"
                >冲销</el-button>
                <el-button
                  v-if="scope.row.recordStatus === 'DRAFT'"
                  v-hasPermi="['pm:task:worklog']"
                  link
                  type="danger"
                  @click="handleDeleteWorklog(scope.row)"
                >删除</el-button>
              </template>
            </el-table-column>
          </el-table>

          <pagination
            v-show="worklogTotal > 0"
            v-model:page="worklogQuery.pageNum"
            v-model:limit="worklogQuery.pageSize"
            :total="worklogTotal"
            @pagination="getWorklogList"
          />
        </template>
      </el-tab-pane>
    </el-tabs>

    <!-- ========== 任务新建/编辑弹窗 ========== -->
    <el-dialog
      v-model="taskFormVisible"
      :title="taskFormMode === 'edit' ? '编辑任务' : '新建任务'"
      width="960px"
      append-to-body
    >
      <el-form ref="taskFormRef" :model="taskForm" :rules="taskFormRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="项目" prop="projectId">
              <ProjectSelect v-model="taskForm.projectId" :disabled="taskFormMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="阶段ID" prop="phaseId">
              <el-input v-model="taskForm.phaseId" placeholder="可留空" clearable />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="父任务ID" prop="parentTaskId">
              <el-input v-model="taskForm.parentTaskId" placeholder="可留空" clearable />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="任务名称" prop="taskName">
              <el-input v-model="taskForm.taskName" placeholder="任务名称" maxlength="200" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="任务类型" prop="taskType">
              <el-select v-model="taskForm.taskType" placeholder="请选择任务类型" style="width: 100%">
                <el-option v-for="item in erp_pm_task_type" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="负责人ID" prop="ownerUserId">
              <el-input v-model="taskForm.ownerUserId" placeholder="用户ID" clearable />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="计划开始" prop="plannedStartAt">
              <el-date-picker
                v-model="taskForm.plannedStartAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="计划开始时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="计划结束" prop="plannedEndAt">
              <el-date-picker
                v-model="taskForm.plannedEndAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="计划结束时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="预估工时" prop="estimatedHours">
              <el-input-number v-model="taskForm.estimatedHours" :min="0" :precision="2" :controls="false" placeholder="小时" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="权重" prop="weight">
              <el-input-number v-model="taskForm.weight" :min="0" :precision="2" :controls="false" placeholder="默认 1" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="排序" prop="sortOrder">
              <el-input-number v-model="taskForm.sortOrder" :min="0" :precision="0" :controls="false" placeholder="同级排序" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="任务描述" prop="description">
              <el-input v-model="taskForm.description" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="任务说明" />
            </el-form-item>
          </el-col>
        </el-row>

        <div class="member-head">
          <span>任务成员（共同责任人 / 协作人）</span>
          <el-button type="primary" link icon="Plus" @click="addMemberRow">新增成员</el-button>
        </div>
        <el-table :data="taskForm.members" border size="small" empty-text="暂无成员">
          <el-table-column label="用户ID" width="140">
            <template #default="scope">
              <el-input v-model="scope.row.userId" placeholder="用户ID" clearable />
            </template>
          </el-table-column>
          <el-table-column label="角色" width="170">
            <template #default="scope">
              <el-select v-model="scope.row.roleCode" placeholder="角色" style="width: 100%">
                <el-option v-for="item in erp_pm_task_member_role" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="主负责人" width="150" align="center">
            <template #default="scope">
              <el-radio-group v-model="scope.row.isPrimary">
                <el-radio :value="1">是</el-radio>
                <el-radio :value="0">否</el-radio>
              </el-radio-group>
            </template>
          </el-table-column>
          <el-table-column label="职责" min-width="180">
            <template #default="scope">
              <el-input v-model="scope.row.responsibility" placeholder="职责说明" maxlength="200" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="80" align="center">
            <template #default="scope">
              <el-button link type="danger" @click="removeMemberRow(scope.$index)">移除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <div class="form-tip">
          同一任务最多一名主负责人；主负责人保存后会同步为任务负责人，无主负责人时取首位共同责任人。未添加成员时按负责人处理，成员表为空时提交不会清空服务端已有成员。编辑时若无法加载成员（缺
          pm:task:query 权限），保存同样不会变更成员。
        </div>
      </el-form>
      <template #footer>
        <el-button @click="taskFormVisible = false">取消</el-button>
        <el-button type="primary" :loading="taskFormSubmitting" @click="submitTaskForm">确定</el-button>
      </template>
    </el-dialog>

    <!-- ========== 任务动作弹窗 ========== -->
    <el-dialog v-model="actionVisible" :title="`任务动作 - ${currentActionLabel}`" width="520px" append-to-body>
      <el-form label-width="90px">
        <el-form-item label="任务">
          <span>{{ actionTarget.taskNo }} {{ actionTarget.taskName }}</span>
        </el-form-item>
        <el-form-item v-if="actionForm.action === 'PROGRESS'" label="进度">
          <el-input-number v-model="actionForm.progressPercent" :min="0" :max="99" :precision="0" style="width: 100%" />
          <div class="form-tip">进度范围 0-99；100 请使用「完成」动作。</div>
        </el-form-item>
        <el-form-item v-if="actionForm.action === 'BLOCK'" label="阻塞原因">
          <el-input v-model="actionForm.blockedReason" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="必填" />
        </el-form-item>
        <el-form-item v-if="actionForm.action === 'COMPLETE'" label="完成说明">
          <el-alert
            type="info"
            :closable="false"
            show-icon
            title="完成任务前，所有进行中的共同责任人须已标记个人责任完成。"
            class="action-alert"
          />
          <el-input v-model="actionForm.completedRemark" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="可选" />
        </el-form-item>
        <el-form-item v-if="actionForm.action === 'CANCEL'" label="取消原因">
          <el-input v-model="actionForm.remark" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="必填" />
        </el-form-item>
        <el-form-item v-if="['START', 'RESUME', 'REOPEN'].includes(actionForm.action)" label="备注">
          <el-input v-model="actionForm.remark" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="可选" />
        </el-form-item>
        <el-form-item
          v-if="['PROGRESS', 'BLOCK', 'COMPLETE'].includes(actionForm.action)"
          label="履历备注"
        >
          <el-input v-model="actionForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="可选" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取消</el-button>
        <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确定</el-button>
      </template>
    </el-dialog>

    <!-- ========== 任务详情抽屉 ========== -->
    <el-drawer v-model="detailVisible" title="任务详情" size="76%" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail.task">
          <el-descriptions :column="3" border size="small">
            <el-descriptions-item label="任务编号">{{ detailTask.taskNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="任务名称">{{ detailTask.taskName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag size="small" :type="dictTagType(erp_pm_task_status, detailTask.status)">
                {{ dictLabel(erp_pm_task_status, detailTask.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="项目">{{ projectLabel(detailTask.projectId) }}</el-descriptions-item>
            <el-descriptions-item label="阶段">{{ idText(detailTask.phaseId) }}</el-descriptions-item>
            <el-descriptions-item label="父任务">{{ idText(detailTask.parentTaskId) }}</el-descriptions-item>
            <el-descriptions-item label="类型">{{ dictLabel(erp_pm_task_type, detailTask.taskType) }}</el-descriptions-item>
            <el-descriptions-item label="负责人">{{ idText(detailTask.ownerUserId) }}</el-descriptions-item>
            <el-descriptions-item label="进度">{{ progressText(detailTask.progressPercent) }}</el-descriptions-item>
            <el-descriptions-item label="计划开始">{{ dateTimeText(detailTask.plannedStartAt) }}</el-descriptions-item>
            <el-descriptions-item label="计划结束">{{ dateTimeText(detailTask.plannedEndAt) }}</el-descriptions-item>
            <el-descriptions-item label="实际起止">
              {{ dateTimeText(detailTask.actualStartAt) }} ~ {{ dateTimeText(detailTask.actualEndAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="预估工时">{{ hoursText(detailTask.estimatedHours) }}</el-descriptions-item>
            <el-descriptions-item label="实际工时">{{ hoursText(detailTask.actualHours) }}</el-descriptions-item>
            <el-descriptions-item label="权重">{{ decimalText(detailTask.weight) }}</el-descriptions-item>
            <el-descriptions-item label="阻塞原因" :span="3">{{ detailTask.blockedReason || '-' }}</el-descriptions-item>
            <el-descriptions-item label="完成说明" :span="3">{{ detailTask.completedRemark || '-' }}</el-descriptions-item>
            <el-descriptions-item label="任务描述" :span="3">{{ detailTask.description || '-' }}</el-descriptions-item>
            <el-descriptions-item label="最后更新">
              {{ detailTask.updateByName || '-' }} {{ dateTimeText(detailTask.gmtModified) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ dateTimeText(detailTask.gmtCreate) }}</el-descriptions-item>
            <el-descriptions-item label="版本">{{ detailTask.version ?? '-' }}</el-descriptions-item>
          </el-descriptions>

          <div class="section-title">任务成员</div>
          <el-table :data="detail.members || []" border size="small" empty-text="暂无任务成员">
            <el-table-column label="用户ID" width="140" align="center">
              <template #default="scope">{{ idText(scope.row.userId) }}</template>
            </el-table-column>
            <el-table-column label="角色" width="110" align="center">
              <template #default="scope">{{ dictLabel(erp_pm_task_member_role, scope.row.roleCode) }}</template>
            </el-table-column>
            <el-table-column label="主负责人" width="95" align="center">
              <template #default="scope">
                <el-tag v-if="scope.row.isPrimary === 1" size="small" type="success">主</el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="责任状态" width="100" align="center">
              <template #default="scope">
                <el-tag size="small" :type="dictTagType(erp_pm_task_member_status, scope.row.memberStatus)">
                  {{ dictLabel(erp_pm_task_member_status, scope.row.memberStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="职责" min-width="160" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.responsibility || '-' }}</template>
            </el-table-column>
            <el-table-column label="完成时间" width="160" align="center">
              <template #default="scope">{{ dateTimeText(scope.row.completedAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="170" align="center">
              <template #default="scope">
                <template v-if="scope.row.memberStatus === 'ACTIVE'">
                  <el-button
                    v-hasPermi="['pm:task:member']"
                    link
                    type="success"
                    @click="handleMemberStatus(scope.row, 'COMPLETED')"
                  >完成责任</el-button>
                  <el-button
                    v-hasPermi="['pm:task:member']"
                    link
                    type="warning"
                    @click="handleMemberStatus(scope.row, 'WITHDRAWN')"
                  >退出</el-button>
                </template>
                <span v-else>-</span>
              </template>
            </el-table-column>
          </el-table>

          <div class="section-title">任务依赖</div>
          <el-form v-if="canDependency" :inline="true" class="dep-form">
            <el-form-item label="前置任务">
              <el-select
                v-model="dependencyForm.predecessorTaskId"
                filterable
                clearable
                placeholder="选择前置任务"
                style="width: 260px"
              >
                <el-option
                  v-for="item in dependencyCandidates"
                  :key="item.id!"
                  :label="taskOptionLabel(item)"
                  :value="item.id!"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="类型">
              <el-select v-model="dependencyForm.dependencyType" placeholder="依赖类型" style="width: 140px">
                <el-option
                  v-for="item in erp_pm_task_dependency_type"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="间隔天数">
              <el-input-number
                v-model="dependencyForm.lagDays"
                :min="0"
                :max="365"
                :precision="0"
                :controls="false"
                style="width: 100px"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleAddDependency">新增依赖</el-button>
            </el-form-item>
          </el-form>
          <el-table :data="detail.dependencies || []" border size="small" empty-text="暂无依赖关系">
            <el-table-column label="前置任务" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ taskLabel(scope.row.predecessorTaskId) }}</template>
            </el-table-column>
            <el-table-column label="后置任务" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ taskLabel(scope.row.successorTaskId) }}</template>
            </el-table-column>
            <el-table-column label="依赖类型" width="120" align="center">
              <template #default="scope">{{ dictLabel(erp_pm_task_dependency_type, scope.row.dependencyType) }}</template>
            </el-table-column>
            <el-table-column label="间隔天数" width="95" align="center">
              <template #default="scope">{{ scope.row.lagDays ?? 0 }}</template>
            </el-table-column>
            <el-table-column label="操作" width="90" align="center">
              <template #default="scope">
                <el-button v-hasPermi="['pm:task:dependency']" link type="danger" @click="handleRemoveDependency(scope.row)">
                  删除
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="section-title">执行履历</div>
          <el-table :data="detail.logs || []" border size="small" empty-text="暂无执行履历">
            <el-table-column label="动作" width="110" align="center">
              <template #default="scope">{{ dictLabel(erp_pm_status_action, scope.row.actionCode) }}</template>
            </el-table-column>
            <el-table-column label="状态变化" width="150" align="center">
              <template #default="scope">
                {{ dictLabel(erp_pm_task_status, scope.row.fromStatus) }} →
                {{ dictLabel(erp_pm_task_status, scope.row.toStatus) }}
              </template>
            </el-table-column>
            <el-table-column label="进度变化" width="120" align="center">
              <template #default="scope">{{ progressText(scope.row.fromProgress) }} → {{ progressText(scope.row.toProgress) }}</template>
            </el-table-column>
            <el-table-column label="备注" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.actionRemark || '-' }}</template>
            </el-table-column>
            <el-table-column label="操作人" width="120" align="center">
              <template #default="scope">{{ idText(scope.row.operatorUserId) }}</template>
            </el-table-column>
            <el-table-column label="时间" width="170" align="center">
              <template #default="scope">{{ dateTimeText(scope.row.operatedAt) }}</template>
            </el-table-column>
          </el-table>
        </template>
        <el-empty v-else description="暂无任务详情" />
      </div>
    </el-drawer>

    <!-- ========== 工时新增/编辑弹窗 ========== -->
    <el-dialog
      v-model="worklogFormVisible"
      :title="worklogFormMode === 'edit' ? '编辑工时' : '新增工时'"
      width="620px"
      append-to-body
    >
      <el-form ref="worklogFormRef" :model="worklogForm" :rules="worklogFormRules" label-width="100px">
        <el-form-item label="项目" prop="projectId">
          <ProjectSelect
            v-model="worklogForm.projectId"
            :disabled="worklogFormMode === 'edit'"
            @update:model-value="handleWorklogProjectChange"
          />
        </el-form-item>
        <el-form-item label="任务" prop="taskId">
          <el-select
            v-model="worklogForm.taskId"
            filterable
            allow-create
            default-first-option
            :loading="worklogTaskLoading"
            :disabled="worklogFormMode === 'edit'"
            placeholder="选择任务，或直接输入任务ID"
            style="width: 100%"
          >
            <el-option
              v-for="item in worklogTaskDisplayOptions"
              :key="item.id!"
              :label="taskOptionLabel(item)"
              :value="item.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="人员ID" prop="userId">
          <el-input v-model="worklogForm.userId" :disabled="worklogFormMode === 'edit'" placeholder="留空默认当前登录人" clearable />
        </el-form-item>
        <el-form-item label="工作日期" prop="workDate">
          <el-date-picker
            v-model="worklogForm.workDate"
            type="date"
            value-format="YYYY-MM-DD"
            :disabled-date="disabledFutureDate"
            placeholder="不能晚于今天"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="工时(小时)" prop="workHours">
          <el-input-number
            v-model="worklogForm.workHours"
            :min="0.01"
            :max="24"
            :precision="2"
            :controls="false"
            placeholder="必须大于 0"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="工时类型" prop="workType">
          <el-select v-model="worklogForm.workType" placeholder="可选" clearable style="width: 100%">
            <el-option v-for="item in erp_pm_worklog_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="工作内容" prop="workContent">
          <el-input
            v-model="worklogForm.workContent"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="工作内容"
          />
        </el-form-item>
      </el-form>
      <div v-if="worklogFormMode === 'edit'" class="form-tip">
        工时仅草稿状态可编辑，且只更新日期/工时/内容/类型；项目、任务与人员不可变更。
      </div>
      <template #footer>
        <el-button @click="worklogFormVisible = false">取消</el-button>
        <el-button type="primary" :loading="worklogFormSubmitting" @click="submitWorklogForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}

.form-tip {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: #909399;
}

.owner-cell {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}

.time-end {
  color: #909399;
}

.member-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 4px 0 8px;
  font-weight: 600;
}

.section-title {
  margin: 18px 0 10px;
  font-weight: 600;
  color: #303133;
}

.dep-form {
  margin-bottom: 4px;
}

.action-alert {
  margin-bottom: 8px;
}
</style>
