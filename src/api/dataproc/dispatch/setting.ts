import request from '@/utils/request'
import type {AjaxResult} from '@/types'
import type {ScheduleJob} from '@/types/api/quartz/job'
import type {DispatchSettingConfig} from '@/types/api/dataproc/dispatch/setting'

// ==================== 配置中心 ====================

/** 读取 DI 配置项 + 连接池协调提示 */
export function getDispatchConfig(): Promise<AjaxResult<DispatchSettingConfig>> {
  return request({ url: '/dispatch/setting/config', method: 'get' })
}
/** 保存 DI 配置项 */
export function updateDispatchConfig(data: Record<string, string>): Promise<AjaxResult> {
  return request({ url: '/dispatch/setting/config', method: 'put', data })
}
/** 列出 DI 相关 Quartz 定时任务运行态 */
export function listDispatchJobs(): Promise<AjaxResult<ScheduleJob[]>> {
  return request({ url: '/dispatch/setting/jobs', method: 'get' })
}
/** 暂停/恢复 DI 定时任务(status: 0=正常 1=暂停) */
export function changeDispatchJobStatus(jobId: number, status: string): Promise<AjaxResult> {
  return request({ url: '/dispatch/setting/job/status', method: 'put', data: { jobId, status } })
}
/** 立即执行一次 DI 定时任务 */
export function runDispatchJob(jobId: number): Promise<AjaxResult> {
  return request({ url: '/dispatch/setting/job/run/' + jobId, method: 'post' })
}
