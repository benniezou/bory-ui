import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ProjectTask,
  ProjectTaskActionForm,
  ProjectTaskDependency,
  ProjectTaskDependencyForm,
  ProjectTaskDetail,
  ProjectTaskForm,
  ProjectTaskQuery,
} from '@/types/api/plm/task'

/** 任务分页列表 */
export function listTask(query: ProjectTaskQuery): Promise<TableDataInfo<ProjectTask>> {
  return request({ url: '/pm/task/list', method: 'get', params: query })
}

/** 项目下全部任务（用于甘特/树/依赖选择，不分页） */
export function listProjectTasks(projectId: string): Promise<AjaxResult<ProjectTask[]>> {
  return request({ url: '/pm/task/project/' + projectId, method: 'get' })
}

/** 任务详情（含成员/依赖/履历） */
export function getTask(id: string): Promise<AjaxResult<ProjectTaskDetail>> {
  return request({ url: '/pm/task/' + id, method: 'get' })
}

/** 新增任务（返回任务ID；成员随表单整体提交） */
export function addTask(data: ProjectTaskForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/task', method: 'post', data })
}

/** 修改任务（需回传 version；成员整体替换） */
export function updateTask(data: ProjectTaskForm): Promise<AjaxResult> {
  return request({ url: '/pm/task', method: 'put', data })
}

/** 删除任务（仅待开始/已取消） */
export function delTask(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/task/' + ids, method: 'delete' })
}

/** 任务动作（START/PROGRESS/BLOCK/RESUME/COMPLETE/REOPEN/CANCEL） */
export function taskAction(id: string, data: ProjectTaskActionForm): Promise<AjaxResult> {
  return request({ url: '/pm/task/' + id + '/action', method: 'post', data })
}

/** 项目任务依赖列表 */
export function listTaskDependencies(projectId: string): Promise<AjaxResult<ProjectTaskDependency[]>> {
  return request({ url: '/pm/task/dependency/list', method: 'get', params: { projectId } })
}

/** 新增任务依赖（服务端做环检测） */
export function addTaskDependency(data: ProjectTaskDependencyForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/task/dependency', method: 'post', data })
}

/** 删除任务依赖 */
export function delTaskDependency(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/task/dependency/' + id, method: 'delete' })
}

/** 任务成员责任状态变更（COMPLETED/WITHDRAWN） */
export function updateTaskMemberStatus(
  taskId: string,
  memberId: string,
  memberStatus: string,
  remark?: string,
): Promise<AjaxResult> {
  return request({
    url: '/pm/task/' + taskId + '/member/' + memberId + '/status',
    method: 'put',
    params: { memberStatus, remark },
  })
}
