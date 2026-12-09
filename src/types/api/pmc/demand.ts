import type { BaseEntity, PageDomain } from '../common'

/**
 * PMC 需求池单据（表 pmc_demand，列表/详情返回体 PmcDemandVO）
 *
 * - id / sourceDocId 等雪花 ID 后端用 ToStringSerializer 序列化为字符串，前端一律按 string 处理
 * - lineCount / totalQty 是列表接口一次聚合回填的派生字段（无明细补 0）
 * - lines 仅详情接口填充，列表接口为空
 */
export interface PmcDemand extends BaseEntity {
  id?: string
  /** 需求单号（DEM-YYYYMM-XXXXX，编码中心发号，前端只读） */
  demandNo?: string
  /** 需求来源：字典 erp_pmc_demand_source */
  sourceType?: string
  /** 来源单据ID（PROJECT=pm_project.id，SALES_ORDER=sales_order.id） */
  sourceDocId?: string
  /** 来源单据号快照 */
  sourceDocNo?: string
  /** 来源单据日期快照 */
  sourceDocDate?: string
  /** 需求优先级（1-9，1 最高） */
  priority?: number
  /** 需求交期（= 明细行最早需求日期，服务端计算） */
  requiredDate?: string
  /** 需求状态：字典 erp_pmc_demand_status */
  status?: string
  /** 明细行数（派生，列表回填） */
  lineCount?: number
  /** 需求数量合计（派生，基本单位，列表回填） */
  totalQty?: number
  /** 明细行（仅详情返回） */
  lines?: PmcDemandLine[]
}

/** 需求池明细行（PmcDemandLineVO） */
export interface PmcDemandLine {
  id?: string
  demandId?: string
  /** 行号（10 步进，服务端重排） */
  lineNo?: number
  /** 来源明细行ID（销售来源=sales_order_line.id） */
  sourceLineId?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  baseUnitId?: string
  baseUom?: string
  /** 需求数量（基本单位） */
  demandQty?: number
  requiredDate?: string
  /** 行状态：字典 erp_pmc_demand_line_status */
  lineStatus?: string
  remark?: string
  gmtCreate?: string
}

/** 需求单分页查询参数 */
export interface PmcDemandQueryParams extends PageDomain {
  /** 单号（模糊） */
  demandNo?: string
  /** 来源（精确） */
  sourceType?: string
  /** 状态（精确） */
  status?: string
  /** 优先级（精确） */
  priority?: number
  /** 需求交期区间起（yyyy-MM-dd） */
  requiredFrom?: string
  /** 需求交期区间止（yyyy-MM-dd） */
  requiredTo?: string
}

/** 保存入参的明细行（只收计划员录入字段，快照列由服务端回填） */
export interface PmcDemandLineSave {
  materialId?: string
  demandQty?: number
  requiredDate?: string
  remark?: string
}

/** 需求单头 + 明细保存入参（新建/修改共用，PmcDemandSaveRequest） */
export interface PmcDemandSaveParams {
  /** 修改必填，新建为空 */
  id?: string
  /** PROJECT/MANUAL/FORECAST（SALES_ORDER 走导入接口） */
  sourceType?: string
  /** 来源单据ID（PROJECT=pm_project.id；MANUAL/FORECAST 为空） */
  sourceDocId?: string
  /** 优先级（1-9，空默认 5） */
  priority?: number
  remark?: string
  lines?: PmcDemandLineSave[]
}

/** 可导入的销售订单行（PmcSalesOrderLineVO） */
export interface PmcSalesOrderLine {
  orderId?: string
  orderNo?: string
  orderDate?: string
  customerId?: string
  customerName?: string
  /** 销售订单行ID（导入入参取这个） */
  lineId?: string
  lineNo?: number
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  baseUnitId?: string
  baseUom?: string
  orderQty?: number
  deliveredQty?: number
  /** 已预留数量（仅展示） */
  reservedQty?: number
  /** 净待交付量 = orderQty - deliveredQty */
  netQty?: number
  requiredDate?: string
}

/** 销售订单行选择器过滤参数（PmcSalesLineQuery） */
export interface PmcSalesLineQuery extends PageDomain {
  orderNo?: string
  customerName?: string
  materialKeyword?: string
  requiredFrom?: string
  requiredTo?: string
}

/** 销售订单导入入参（ImportRequest；lineIds 为雪花ID字符串数组） */
export interface PmcDemandImportParams {
  lineIds: string[]
  /** 统一优先级（1-9，可空默认 5） */
  priority?: number
  /** 单据备注（写入每张生成的需求单） */
  remark?: string
}

/** 导入结果计数（PmcDemandVO.ImportResult） */
export interface PmcDemandImportResult {
  /** 新增需求单数（一张销售订单一单） */
  docCount: number
  /** 新增明细行数 */
  lineCount: number
  /** 因重复导入被跳过的行数 */
  skippedLineCount: number
}

/** 项目下拉选项（PmcProjectOptionVO） */
export interface PmcProjectOption {
  id?: string
  projectNo?: string
  projectName?: string
  status?: string
}
