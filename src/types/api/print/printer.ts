import type { BaseEntity, PageDomain } from '../common'

/** 打印机（表 print_printer） */
export interface PrintPrinter extends BaseEntity {
  id?: string
  /** 打印机编码 */
  printerCode?: string
  /** 打印机名称 */
  printerName?: string
  /** 连接类型：LOCAL/SHARE/NETWORK */
  connectionType?: string
  /** 所属打印代理编码 */
  agentCode?: string
  /** 打印机地址（本机名/共享路径/IP:PORT） */
  printerAddr?: string
  /** 安装位置 */
  location?: string
  /** 是否默认：0否 1是 */
  isDefault?: string
  /** 状态：0启用 1停用 */
  status?: string
  /** 最近心跳时间 */
  lastHeartbeat?: string
}

/** 打印机查询参数 */
export interface PrintPrinterQueryParams extends PageDomain {
  printerCode?: string
  printerName?: string
  connectionType?: string
  status?: string
}
