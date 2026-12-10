import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import { saveAs } from 'file-saver'
import type { PrintJob, PrintJobQueryParams, PrintReportRequest } from '@/types/api/print/job'

/** 查询打印任务分页列表 */
export function listJob(query: PrintJobQueryParams): Promise<TableDataInfo<PrintJob[]>> {
  return request({ url: '/print/job/list', method: 'get', params: query })
}

/** 查询打印任务详情 */
export function getJob(id: string): Promise<AjaxResult<PrintJob>> {
  return request({ url: '/print/job/' + id, method: 'get' })
}

/** 创建打印任务（模板必须已批准） */
export function addJob(data: PrintJob): Promise<AjaxResult<PrintJob>> {
  return request({ url: '/print/job', method: 'post', data })
}

/** 取消任务（仅待打印） */
export function cancelJob(id: string, reason?: string): Promise<AjaxResult> {
  return request({ url: '/print/job/cancel/' + id, method: 'put', params: { reason } })
}

/** 上报打印结果 */
export function reportJob(id: string, data: PrintReportRequest): Promise<AjaxResult> {
  return request({ url: '/print/job/report/' + id, method: 'put', data })
}

/** 重打（生成新任务并回指原任务） */
export function reprintJob(id: string): Promise<AjaxResult<PrintJob>> {
  return request({ url: '/print/job/reprint/' + id, method: 'post' })
}

/** 生成/刷新任务 PDF 归档（服务端按模板快照渲染并回填 pdfPath/pdfSha256） */
export function renderJob(id: string): Promise<AjaxResult<PrintJob>> {
  return request({ url: '/print/job/render/' + id, method: 'post', timeout: 120000 })
}

/** 下载任务 PDF（归档缺失时服务端按需渲染） */
export function downloadJobPdf(id: string, filename: string) {
  return request({
    url: '/print/job/pdf/' + id,
    method: 'get',
    responseType: 'blob',
    timeout: 120000
  }).then((data: any) => {
    saveAs(new Blob([data], { type: 'application/pdf' }), filename)
  })
}
