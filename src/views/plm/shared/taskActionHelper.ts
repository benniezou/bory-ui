import { ElMessage, ElMessageBox } from 'element-plus'
import type { ProjectTask, ProjectTaskActionForm } from '@/types/api/plm/task'
import { taskAction } from '@/api/plm/task'

/** 与后端任务状态机对齐的动作定义 */
export interface TaskActionDef {
  label: string
  value: string
  /** reason：必填原因；progress：必填进度；remark：可选备注；requiredRemark：必填备注 */
  prompt?: 'reason' | 'progress' | 'remark' | 'requiredRemark'
}

export function taskActionDefs(status?: string): TaskActionDef[] {
  switch (status) {
    case 'TODO':
      return [
        { label: '开始', value: 'START' },
        { label: '取消', value: 'CANCEL', prompt: 'requiredRemark' },
      ]
    case 'IN_PROGRESS':
      return [
        { label: '更新进度', value: 'PROGRESS', prompt: 'progress' },
        { label: '阻塞', value: 'BLOCK', prompt: 'reason' },
        { label: '完成', value: 'COMPLETE', prompt: 'remark' },
        { label: '取消', value: 'CANCEL', prompt: 'requiredRemark' },
      ]
    case 'BLOCKED':
      return [
        { label: '恢复', value: 'RESUME' },
        { label: '取消', value: 'CANCEL', prompt: 'requiredRemark' },
      ]
    case 'COMPLETED':
      return [{ label: '重新打开', value: 'REOPEN', prompt: 'requiredRemark' }]
    default:
      return []
  }
}

/**
 * 执行任务动作，需要用户输入时弹框收集
 * @returns 动作是否已成功执行（用户取消返回 false）
 */
export async function runTaskAction(task: ProjectTask, value: string): Promise<boolean> {
  const def = taskActionDefs(task.status).find((item) => item.value === value)
  if (!def || !task.id) return false
  const data: ProjectTaskActionForm = { action: def.value }
  const title = `${def.label} - ${task.taskName || ''}`
  try {
    if (def.prompt === 'reason') {
      const { value: text } = await ElMessageBox.prompt('请输入阻塞原因', title, {
        inputType: 'textarea',
        inputValidator: (val: string) => (val && val.trim() ? true : '原因不能为空'),
      })
      data.blockedReason = text
    } else if (def.prompt === 'progress') {
      const { value: text } = await ElMessageBox.prompt('请输入当前进度（0-100）', title, {
        inputValue: String(task.progressPercent ?? 0),
        inputValidator: (val: string) => {
          const num = Number(val)
          return !Number.isNaN(num) && num >= 0 && num <= 100 ? true : '请输入 0-100 的数字'
        },
      })
      data.progressPercent = Number(text)
    } else if (def.prompt === 'remark') {
      const { value: text } = await ElMessageBox.prompt('请输入完成说明（可选）', title, {
        inputType: 'textarea',
        inputValidator: () => true,
      }).catch((err: any) => {
        if (err === 'cancel' || err === 'close') throw err
        return { value: '' }
      })
      data.completedRemark = text || ''
    } else if (def.prompt === 'requiredRemark') {
      const { value: text } = await ElMessageBox.prompt('请输入原因', title, {
        inputType: 'textarea',
        inputValidator: (val: string) => (val && val.trim() ? true : '原因不能为空'),
      })
      data.remark = text
    }
    await taskAction(task.id, data)
    ElMessage.success(`${def.label}成功`)
    return true
  } catch (error) {
    // 用户取消输入/取消确认不提示错误
    if (error === 'cancel' || error === 'close') return false
    return false
  }
}
