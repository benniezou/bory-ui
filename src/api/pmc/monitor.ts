import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { PmcMonitorAlert, PmcMonitorAlertQuery, PmcMonitorOverview, PmcMonitorTrend } from '@/types/api/pmc/monitor'

/** 态势总览（最新快照 + OPEN 预警计数 + 任务状态漏斗 + MRP 缺料概况） */
export function getMonitorOverview(): Promise<AjaxResult<PmcMonitorOverview>> {
  return request({ url: '/pmc/monitor/overview', method: 'get' })
}

/** 按日趋势序列（days 默认 14、后端上限 90，超出截断） */
export function getMonitorTrend(days: number): Promise<AjaxResult<PmcMonitorTrend[]>> {
  return request({ url: '/pmc/monitor/trend', method: 'get', params: { days } })
}

/** 预警分页（类型/严重度/状态精确，bizNo/keyword 模糊） */
export function listMonitorAlert(query: PmcMonitorAlertQuery): Promise<TableDataInfo<PmcMonitorAlert[]>> {
  return request({ url: '/pmc/monitor/alert/list', method: 'get', params: query })
}

/** 预警详情 */
export function getMonitorAlert(id: string): Promise<AjaxResult<PmcMonitorAlert>> {
  return request({ url: '/pmc/monitor/alert/' + id, method: 'get' })
}

/** 确认预警（OPEN → ACKED） */
export function ackMonitorAlert(id: string): Promise<AjaxResult> {
  return request({ url: `/pmc/monitor/alert/${id}/ack`, method: 'put' })
}

/** 关闭预警（OPEN/ACKED → CLOSED，remark 必填由后端校验） */
export function closeMonitorAlert(id: string, remark: string): Promise<AjaxResult> {
  return request({ url: `/pmc/monitor/alert/${id}/close`, method: 'put', params: { remark } })
}

/** 手动生成当日执行快照（幂等，同日重跑整日替换；data 为写入行数） */
export function createMonitorSnapshot(): Promise<AjaxResult<number>> {
  return request({ url: '/pmc/monitor/snapshot', method: 'post' })
}

/** 手动预警扫描（按业务键去重；data 为写入行数） */
export function scanMonitorAlert(): Promise<AjaxResult<number>> {
  return request({ url: '/pmc/monitor/alert-scan', method: 'post' })
}
