import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { CalendarBatchRequest, CalendarListQuery, PmcWorkCalendar, WorkshopOption } from '@/types/api/pmc/calendar'

/** 查询日历日行列表（车间可空=全部；区间必填，返回 AjaxResult.data 数组，非分页） */
export function listCalendarDays(query: CalendarListQuery): Promise<AjaxResult<PmcWorkCalendar[]>> {
  return request({ url: '/pmc/calendar/list', method: 'get', params: query })
}

/** 生产车间下拉（primary_usage='PRODUCTION' 且 ENABLED；主数据未维护时为空数组） */
export function listWorkshops(): Promise<AjaxResult<WorkshopOption[]>> {
  return request({ url: '/pmc/calendar/workshops', method: 'get' })
}

/** 查询日历行详情 */
export function getCalendarDay(id: string): Promise<AjaxResult<PmcWorkCalendar>> {
  return request({ url: '/pmc/calendar/' + id, method: 'get' })
}

/** 批量铺日历（siteIds × 日期区间 upsert，返回提交行数） */
export function batchSaveCalendar(data: CalendarBatchRequest): Promise<AjaxResult<number>> {
  return request({ url: '/pmc/calendar/batch', method: 'post', data })
}

/** 修改单日行（班次/类型/产能/备注；siteId、calendarDate 可改但不得撞唯一键） */
export function updateCalendarDay(data: PmcWorkCalendar): Promise<AjaxResult> {
  return request({ url: '/pmc/calendar', method: 'put', data })
}

/** 删除日历行（逻辑删除，返回删除数） */
export function delCalendarDay(ids: string | string[]): Promise<AjaxResult<number>> {
  return request({ url: '/pmc/calendar/' + ids, method: 'delete' })
}
