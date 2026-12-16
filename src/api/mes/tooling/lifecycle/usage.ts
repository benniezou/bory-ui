import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { Mold } from '@/types/api/mes/tooling/mold/mold'
import type { MoldAvailableQuery, MoldUsage, MoldUsageQuery, StartUsageForm, FinishUsageForm } from '@/types/api/mes/tooling/lifecycle/usage'

/** 查询使用记录分页列表（单号模糊，模具/类型/状态/工单精确） */
export function listUsage(query: MoldUsageQuery): Promise<TableDataInfo<MoldUsage[]>> {
  return request({ url: '/tooling/usage/list', method: 'get', params: query })
}

/** 使用记录详情（USING 且产量计量时 autoOutputQty 为实时预览，供下模弹窗展示） */
export function getUsage(id: string): Promise<AjaxResult<MoldUsage>> {
  return request({ url: `/tooling/usage/${id}`, method: 'get' })
}

/** 下模结算（重复提交幂等返回同一结算结果） */
export function finishUsage(data: FinishUsageForm): Promise<AjaxResult<MoldUsage>> {
  return request({ url: '/tooling/usage/finish', method: 'post', data })
}

/** 上模登记（唯一入口：锁模具 → 校验可用/适用产品有效期/工单 → 插入 → IN_USE） */
export function startUsage(data: StartUsageForm): Promise<AjaxResult<string>> {
  return request({ url: '/tooling/usage/start', method: 'post', data })
}

/** 可用模具（enabled=1、AVAILABLE、无 USING；物料/BOM 给定时过滤适用产品有效期） */
export function listAvailableMolds(query: MoldAvailableQuery): Promise<AjaxResult<Mold[]>> {
  return request({ url: '/tooling/mold/available', method: 'get', params: query })
}
