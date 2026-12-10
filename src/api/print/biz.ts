import request from '@/utils/request'
import type { AjaxResult } from '@/types'
import type { PrintJob } from '@/types/api/print/job'

export interface BizPrintResult {
  job?: PrintJob
  /** 任务已创建但 PDF 渲染失败时的原因（任务仍留在待打印队列） */
  renderError?: string
}

/**
 * 采购订单打印：服务端按已批准模板冻结参数快照、创建任务并渲染归档
 */
export function printPurchaseOrder(poId: string, copies?: number, printerCode?: string): Promise<AjaxResult<BizPrintResult>> {
  return request({
    url: '/print/biz/purchase-order/' + poId,
    method: 'post',
    params: { copies, printerCode },
    timeout: 120000
  })
}
