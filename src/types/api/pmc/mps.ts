import type { BaseEntity, PageDomain } from '../common'

/**
 * PMC 主生产计划（表 pmc_mps_plan，列表/详情返回体 PmcMpsPlanVO）
 *
 * - id 等雪花 ID 后端序列化为字符串，前端一律按 string 处理
 * - lineCount/periodCount/各合计为列表接口一次聚合回填的派生字段（行数为 0 表示尚未运算）
 * - planNo 由编码中心 PMC_MPS_PLAN 发号，前端只读；状态恒 DRAFT 起，审核是独立动作
 */
export interface PmcMpsPlan extends BaseEntity {
  id?: string
  /** 计划号（MPS-YYYYMM-XXXXX） */
  planNo?: string
  planName?: string
  /** 计划期间类型：字典 erp_pmc_mps_period_type（WEEK/MONTH） */
  periodType?: string
  /** 展望期开始（yyyy-MM-dd） */
  horizonStart?: string
  /** 展望期结束（yyyy-MM-dd） */
  horizonEnd?: string
  /** 计划状态：字典 erp_pmc_mps_plan_status */
  status?: string
  approvedBy?: string
  approvedTime?: string
  delFlag?: string
  /** MPS 明细行数（派生） */
  lineCount?: number
  /** 已生成行覆盖的期间数（派生） */
  periodCount?: number
  /** 毛需求合计（派生） */
  grossDemandQtyTotal?: number
  /** 可用供应合计（运算时点快照，派生） */
  supplyQtyTotal?: number
  /** 净需求合计（派生） */
  netQtyTotal?: number
  /** 计划生产量合计（排程消费口径，派生） */
  planQtyTotal?: number
}

/** 计划分页查询参数（计划号/名称模糊，状态精确） */
export interface PmcMpsPlanQueryParams extends PageDomain {
  planNo?: string
  planName?: string
  status?: string
}

/**
 * MPS 明细行（表 pmc_mps_line，返回体 PmcMpsLineVO）
 *
 * - grossDemandQty/supplyQty/netQty 是运算时点快照，不随库存实时刷新
 * - planQty 是计划员可调的量（默认=净需求），仅 DRAFT 行可改
 * - demandNos/demandLineCount 是 pegging 回填：本行挂钩的需求单号（去重）与真实需求行数
 */
export interface PmcMpsLine extends BaseEntity {
  id?: string
  planId?: string
  lineNo?: number
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  baseUnitId?: string
  baseUom?: string
  /** 计划期间开始（yyyy-MM-dd） */
  periodStart?: string
  /** 计划期间结束（yyyy-MM-dd） */
  periodEnd?: string
  grossDemandQty?: number
  supplyQty?: number
  /** 净需求 = max(毛需求 - 可用供应, 0) */
  netQty?: number
  planQty?: number
  /** 期间内最早需求交期 */
  requiredDate?: string
  /** 行状态：字典 erp_pmc_mps_line_status */
  lineStatus?: string
  /** pegging 需求单号（去重，按优先级→交期排序） */
  demandNos?: string[]
  /** pegging 需求明细行数 */
  demandLineCount?: number
}

/** 改行入参：仅 DRAFT 行允许改 planQty（>=0）与 remark */
export interface PmcMpsLineSave {
  id: string
  planQty?: number
  remark?: string
}

/**
 * 净需求运算结果（PmcMpsCalcResultVO，一次运算的账目摘要，不落库）
 *
 * - skippedDemandLineCount/lineStatusUpdatedCount 是排障字段：
 *   前者=因缺物料/数量/交期被跳过的需求行数，后者=本轮改状态的需求行数
 */
export interface PmcMpsCalcResult {
  planId?: string
  planNo?: string
  periodType?: string
  horizonStart?: string
  horizonEnd?: string
  /** 参与运算的物料数 */
  materialCount?: number
  /** 生成的 MPS 明细行数 */
  lineCount?: number
  /** 切分出的期间数 */
  periodCount?: number
  grossDemandQtyTotal?: number
  supplyQtyTotal?: number
  netQtyTotal?: number
  planQtyTotal?: number
  /** 参与运算的有效需求明细行数 */
  demandLineCount?: number
  /** 被跳过的需求明细行数 */
  skippedDemandLineCount?: number
  /** 写入的 pegging 关系行数 */
  peggingCount?: number
  /** 由 OPEN 改为 PARTIAL/PLANNED 的需求明细行数 */
  lineStatusUpdatedCount?: number
  /** 本计划本轮清理掉的旧行数（首次运算为 0） */
  replacedLineCount?: number
}
