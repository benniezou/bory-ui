import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { NoSequence, NoSequenceQuery, NoSequenceUpdateDTO } from '@/types/api/hrm'

/** 查询分类工号序列分页列表 */
export function listNoSequence(query: NoSequenceQuery): Promise<TableDataInfo<NoSequence[]>> {
  return request({ url: '/hrm/employee-no-sequence/list', method: 'get', params: query })
}

/** 查询工号序列详情 */
export function getNoSequence(id: string): Promise<AjaxResult<NoSequence>> {
  return request({ url: '/hrm/employee-no-sequence/' + id, method: 'get' })
}

/** 修改工号序列（仅 numberPrefix/numberWidth/status，currentValue 不可改） */
export function updateNoSequence(data: NoSequenceUpdateDTO): Promise<AjaxResult> {
  return request({ url: '/hrm/employee-no-sequence', method: 'put', data })
}
