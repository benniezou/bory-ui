import type { BaseEntity, PageDomain } from '../../common'

/**
 * MRP 生产建议（表 mrp_production_suggestion）
 *
 * - 由全量运算对制造件（BUY/MAKE 判定为 MAKE 且有默认已发布 BOM）的净需求逐行产出
 * - parentSuggestionId 串起 BOM 父子链路，bomLevel 顶层为 0
 * - 下推后 status=CONVERTED 并回写 productionOrderId/No，之后由工单剩余产出接管供应
 */
export interface MrpProductionSuggestion extends BaseEntity {
  id?: string
  /** 建议号：编码中心发号（MPS-YYYYMM-XXXXX） */
  suggestionNo?: string
  /** 来源运算批次ID */
  planRunId?: string
  /** 来源需求快照行ID（mrp_requirement.id） */
  requirementId?: string
  /** 父建议ID（BOM 父子链路，顶层为空） */
  parentSuggestionId?: string
  /** BOM 层级（顶层=0） */
  bomLevel?: number
  /** 来源根工单ID */
  rootMoId?: string
  /** 来源根工单号 */
  rootMoNo?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  baseUnitId?: string
  baseUom?: string
  /** 毛需求 */
  grossReqQty?: number
  /** 净需求 */
  netQty?: number
  /** 建议生产数量（=净需求） */
  suggestedQty?: number
  /** 需求日期 */
  requiredDate?: string
  /** 提前期天数（物料未维护时默认 1） */
  leadTimeDays?: number
  /** 建议生产车间 */
  workshopSiteId?: string
  workshopSiteName?: string
  /** 状态：字典 erp_mrp_status（OPEN/CONVERTED/IGNORED） */
  status?: string
  /** 已下推工单ID */
  productionOrderId?: string
  /** 已下推工单号 */
  productionOrderNo?: string
  delFlag?: string
}

/** 生产建议查询参数 */
export interface MrpProductionSuggestionQueryParams extends PageDomain {
  suggestionNo?: string
  status?: string
  materialCode?: string
  materialName?: string
  materialId?: string
  planRunId?: string
  bomLevel?: number
  rootMoNo?: string
}

/** 下推入参（POST /production/mrp/suggestion/push，对应 MrpPushRequest） */
export interface MrpPushPayload {
  /** 勾选的生产建议ID（仅 OPEN 有效） */
  suggestionIds: string[]
  /** 建单后是否立即下达锁料，默认否（草稿工单用料不进入本轮 MRP 需求） */
  autoRelease?: boolean
  /** 计划开工日期，留空按需求日期 − 提前期推算 */
  planStartDate?: string
  /** 工单备注，留空按建议号自动汇总 */
  remark?: string
}

/** 下推生成的单张工单（对应 MrpPushResultVO.OrderItem） */
export interface MrpPushOrderItem {
  orderId?: string
  orderNo?: string
  productCode?: string
  productName?: string
  planQty?: number
  planStartDate?: string
  planEndDate?: string
  bomLevel?: number
  /** 父工单号（顶层为空） */
  parentOrderNo?: string
  moStatus?: string
  /** 合入本工单的建议号 */
  suggestionNos?: string[]
}

/** 下推结果（对应 MrpPushResultVO） */
export interface MrpPushResult {
  orderCount?: number
  suggestionCount?: number
  orders?: MrpPushOrderItem[]
}
