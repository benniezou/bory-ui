import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { MrpCompareResult } from '@/types/api/production/mrpCompare'

/** 对比两个运算批次的净需求与建议差异（runIdA 基准、runIdB 对比） */
export function compareMrpBatches(runIdA: string, runIdB: string): Promise<AjaxResult<MrpCompareResult>> {
  return request({ url: '/production/mrp/compare', method: 'get', params: { runIdA, runIdB } })
}
