import type { BaseEntity, PageDomain } from '../../common'

/**
 * MRP 采购建议（表 mrp_purchase_suggestion）
 *
 * - 转采购的落点是采购申请单（PR）而不是采购订单：PO 的唯一来源是「已审批申请转单」
 * - 转成后 status=CONVERTED，requisitionId/requisitionNo 回写，单向关联不做反向解除
 * - shortageQty = 毛需求 − 即时可用 − 未结案工单有效预占 − 已占用建议（OPEN + 已转且申请未删），> 0 才落行
 */
export interface MrpPurchaseSuggestion extends BaseEntity {
  id?: string
  /** 建议号：编码中心发号（MRP） */
  suggestionNo?: string
  /** 来源工单ID（全量运算可为空） */
  sourceMoId?: string
  sourceMoNo?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  baseUnitId?: string
  baseUom?: string
  /** 毛需求 */
  grossReqQty?: number
  /** 即时可用库存 */
  availableStockQty?: number
  /** 净缺口（建议采购量） */
  shortageQty?: number
  /** 需求日期 */
  requiredDate?: string
  /** 状态：字典 erp_mrp_status（OPEN/CONVERTED/IGNORED） */
  status?: string
  /** 转生成的采购申请ID（purchase_requisition.id） */
  requisitionId?: string
  /** 转生成的采购申请单号（PR-YYYYMM-XXXXX） */
  requisitionNo?: string
  /** 来源运算批次ID（mrp_plan_run.id；历史建议为空） */
  planRunId?: string
  delFlag?: string
}

/** 采购建议查询参数 */
export interface MrpSuggestionQueryParams extends PageDomain {
  suggestionNo?: string
  materialCode?: string
  materialName?: string
  sourceMoNo?: string
  status?: string
  /** 按运算批次过滤（历史建议为空，不传则查全部） */
  planRunId?: string
}

/** 转采购申请的单行入参（物料/单位/需求日期一律取建议快照，不可改写） */
export interface MrpConvertLine {
  /** 采购建议ID */
  suggestionId: string
  /** 申请数量，留空取建议净缺口；允许大于缺口（凑最小包装量） */
  qty?: number
  /** 建议供应商ID，可空 */
  suggestSupplierId?: string
  /** 预计含税单价，可空 */
  estimatedPrice?: number
}

/** POST /production/mrp/convert 入参（对应 MrpConvertRequest） */
export interface MrpConvertPayload {
  /** 申请日期，留空取当天 */
  applyDate?: string
  /** 期望到货日期，留空取所选建议里最早的需求日期 */
  requiredDate?: string
  /** 申请备注，留空按建议号自动汇总 */
  remark?: string
  lines: MrpConvertLine[]
}

/** 转采购申请结果（对应 MrpConvertResultVO） */
export interface MrpConvertResult {
  requisitionId?: string
  requisitionNo?: string
  lineCount?: number
}
