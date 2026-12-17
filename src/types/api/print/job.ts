import type { BaseEntity, PageDomain } from '../common'

/** 打印任务（表 print_job） */
export interface PrintJob extends BaseEntity {
  id?: string
  /** 打印任务号（编码中心 PRINT_JOB） */
  jobNo?: string
  /** 模板ID */
  templateId?: string
  /** 模板编码（快照） */
  templateCode?: string
  /** 模板版本（快照） */
  templateVersion?: number
  /** 业务类型 */
  bizType?: string
  /** 业务单据ID */
  bizId?: string
  /** 业务单号 */
  bizNo?: string
  /** 渲染参数快照（JSON） */
  paramsJson?: string
  /** 打印份数 */
  copies?: number
  /** 目标打印机编码 */
  printerCode?: string
  /** 执行打印的代理编码 */
  agentCode?: string
  /** 状态：0待打印 1已发送 2成功 3失败 4已取消 */
  status?: string
  /** 失败信息 */
  errorMsg?: string
  /** 发起人 */
  printBy?: string
  /** 打印完成时间 */
  printTime?: string
  /** 是否重打：0否 1是 */
  reprintFlag?: string
  /** 原任务ID */
  originJobId?: string
  /** 归档PDF路径 */
  pdfPath?: string
  /** 归档PDF SHA-256 */
  pdfSha256?: string
}

/** 打印任务查询参数 */
export interface PrintJobQueryParams extends PageDomain {
  jobNo?: string
  bizNo?: string
  templateCode?: string
  printerCode?: string
  bizType?: string
  status?: string
}

/** 打印结果上报 */
export interface PrintReportRequest {
  /** 2=成功，3=失败 */
  status: string
  errorMsg?: string
  pdfPath?: string
  pdfSha256?: string
}
