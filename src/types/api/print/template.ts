import type { BaseEntity, PageDomain } from '../common'

/** 业务类型选项（模板/任务共用） */
export const PRINT_BIZ_TYPES = [
  { value: 'PURCHASE_ORDER', label: '采购订单' },
  { value: 'PRODUCTION_WO', label: '生产工单' },
  { value: 'SHIPMENT_NOTE', label: '出货单' },
  { value: 'RECEIPT', label: '收货单' },
  { value: 'LABEL', label: '标签' },
  { value: 'OTHER', label: '其他' }
]

/** 打印模板（表 print_template，受控文件版本链） */
export interface PrintTemplate extends BaseEntity {
  id?: string
  /** 模板编码 */
  templateCode?: string
  /** 模板名称 */
  templateName?: string
  /** 业务类型 */
  bizType?: string
  /** 模板类型：H=XHTML，D=DOCX */
  templateType?: string
  /** 纸张规格描述 */
  paperSize?: string
  /** 宽度(mm) */
  widthMm?: number
  /** 高度(mm) */
  heightMm?: number
  /** 渲染用 XHTML 片段 */
  htmlContent?: string
  /** 设计器画布快照（JSON） */
  designJson?: string
  /** 版本号 */
  version?: number
  /** 来源模板ID */
  sourceId?: string
  /** 状态：0草稿 1已批准 2已作废 */
  stat?: string
  /** 生效日期 */
  effectiveDate?: string
  /** 批准人 */
  approvedBy?: string
  /** 批准时间 */
  approveTime?: string
}

/** 打印模板查询参数 */
export interface PrintTemplateQueryParams extends PageDomain {
  templateCode?: string
  templateName?: string
  bizType?: string
  stat?: string
}
