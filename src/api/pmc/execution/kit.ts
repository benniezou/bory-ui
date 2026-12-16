import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { KitCheck, KitCheckLine, KitCheckQuery, KitLineQuery, KitRunForm, KitRunResult, SchedulePlanOption } from '@/types/api/pmc/execution/kit'

/** 齐套检查单分页（单号模糊 / 状态精确 / check_time 区间 beginTime,endTime=yyyy-MM-dd，时间倒序） */
export function listKitCheck(query: KitCheckQuery): Promise<TableDataInfo<KitCheck[]>> {
  return request({ url: '/pmc/kit/list', method: 'get', params: query })
}

/** 齐套检查单详情（头表汇总 + 明细行统计） */
export function getKitCheck(id: string): Promise<AjaxResult<KitCheck>> {
  return request({ url: '/pmc/kit/' + id, method: 'get' })
}

/** 检查明细行分页（lineStatus 精确、materialKeyword 对物料编码/名称模糊） */
export function listKitLines(id: string, query: KitLineQuery): Promise<TableDataInfo<KitCheckLine[]>> {
  return request({ url: `/pmc/kit/${id}/lines`, method: 'get', params: query })
}

/** 执行齐套检查（模拟齐套/下达复核，同步跑单；不锁库存、不改工单状态） */
export function runKitCheck(data: KitRunForm): Promise<AjaxResult<KitRunResult>> {
  return request({ url: '/pmc/kit/run', method: 'post', data })
}

/**
 * 排程计划下拉（齐套范围=SCHEDULE 时只读取列表用，非本模块端点，仅调用不展示操作入口）
 */
export function listSchedulePlanOption(query?: {
  pageNum?: number
  pageSize?: number
}): Promise<TableDataInfo<SchedulePlanOption[]>> {
  return request({ url: '/pmc/schedule/list', method: 'get', params: query || { pageNum: 1, pageSize: 200 } })
}
