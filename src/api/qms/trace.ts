import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { QmsBatchTraceResult, QmsBusinessTraceResult } from '@/types/api/qms'

/** 按批次号追溯（链路 + 检验任务 + NCR + 冻结） */
export function traceByBatch(batchNo: string): Promise<AjaxResult<QmsBatchTraceResult>> {
  return request({ url: '/qms/trace/batch/' + encodeURIComponent(batchNo), method: 'get' })
}

/** 按业务对象追溯（一跳链路 + 关联 NCR/冻结） */
export function traceByBusiness(businessType: string, businessId: string): Promise<AjaxResult<QmsBusinessTraceResult>> {
  return request({ url: '/qms/trace/business', method: 'get', params: { businessType, businessId } })
}
