import type { BaseEntity, PageDomain } from '../common'

/**
 * PMC 齐套检查单（表 pmc_kit_check 的查询视图 PmcKitCheckVO）
 *
 * - 检查类型 checkType：字典 erp_pmc_kit_check_type（SIMULATION 模拟齐套 / RELEASE 下达复核，
 *   下达复核只圈草稿工单，下达动作仍由生产模块执行）
 * - 检查范围 scopeType：字典 erp_pmc_kit_scope（ALL/SITE/SCHEDULE），SITE/SCHEDULE 时 scopeRefId 指向车间或排程计划
 * - orderCount/kittedCount/shortageCount/shortageMaterialCount 为模拟收尾回写的头表统计；
 *   totalLineCount/shortageLineCount 为查询时按明细行现算的补充统计
 * - 后端 Long 主键经 ToStringSerializer 输出为字符串，前端类型一律 string
 */
export interface PmcKitCheck extends BaseEntity {
  id?: string
  /** 齐套检查单号（KIT-YYYYMM-XXXXX） */
  checkNo?: string
  /** 检查类型：字典 erp_pmc_kit_check_type */
  checkType?: string
  /** 检查范围：字典 erp_pmc_kit_scope（ALL/SITE/SCHEDULE） */
  scopeType?: string
  /** 范围引用ID（site.id 或 pmc_schedule_plan.id） */
  scopeRefId?: string
  /** 范围引用编码快照 */
  scopeRefNo?: string
  /** 参与检查的工单数 */
  orderCount?: number
  /** 可齐套工单数 */
  kittedCount?: number
  /** 缺料工单数 */
  shortageCount?: number
  /** 缺料物料种类数 */
  shortageMaterialCount?: number
  /** 检查时点（yyyy-MM-dd HH:mm:ss） */
  checkTime?: string
  /** 检查状态：字典 erp_pmc_kit_check_status（RUNNING/COMPLETED/FAILED） */
  status?: string
  /** 失败原因（status=FAILED 时有值） */
  errorMessage?: string
  remark?: string
  createBy?: string
  /** 创建时间（yyyy-MM-dd HH:mm:ss） */
  gmtCreate?: string
  /** 明细行总数（查询时现算） */
  totalLineCount?: number
  /** 缺料明细行数（查询时现算） */
  shortageLineCount?: number
}

/** 检查单分页查询参数（后端仅支持单号模糊 / 状态精确 / check_time 区间，不支持按范围过滤） */
export interface PmcKitCheckQuery extends PageDomain {
  /** 检查单号（模糊） */
  checkNo?: string
  /** 检查状态（精确） */
  status?: string
  /** 检查时间起（yyyy-MM-dd） */
  beginTime?: string
  /** 检查时间止（yyyy-MM-dd） */
  endTime?: string
}

/** POST /pmc/kit/run 入参（scopeRefId 兼容字符串/数字，前端统一传字符串） */
export interface PmcKitRunForm {
  /** 检查范围：ALL/SITE/SCHEDULE */
  scopeType: 'ALL' | 'SITE' | 'SCHEDULE'
  /** 范围引用ID：SITE=车间ID，SCHEDULE=排程计划ID；ALL 传空 */
  scopeRefId?: string
  /** 检查类型：SIMULATION 模拟齐套（缺省）/ RELEASE 下达复核（只圈草稿工单） */
  checkType?: 'SIMULATION' | 'RELEASE'
}

/** 齐套检查执行结果（PmcKitRunResultVO，只回汇总，明细走 /{id}/lines） */
export interface PmcKitRunResult {
  checkId?: string
  checkNo?: string
  /** 检查类型：SIMULATION/RELEASE */
  checkType?: string
  scopeType?: string
  scopeRefNo?: string
  orderCount?: number
  kittedCount?: number
  shortageCount?: number
  shortageMaterialCount?: number
  lineCount?: number
}

/** 供应来源明细行（PmcSupplyPool.Item，内嵌在检查明细行 items 中） */
export interface PmcKitSupplyItem {
  /** 来源类型编码 */
  sourceType?: string
  /** 来源描述快照 */
  sourceDesc?: string
  /** 可用日期（yyyy-MM-dd） */
  availableDate?: string
  /** 本次分配数量 */
  qty?: number
}

/**
 * 齐套检查明细行（表 pmc_kit_check_line 的查询视图 PmcKitCheckLineVO）
 *
 * - lineStatus：字典 erp_pmc_kit_line_status（KITTING可齐套/SHORTAGE缺料）
 * - shortageQty = max(requiredQty − allocatedQty, 0)
 * - earliestCoverDate 为缺料行按池内剩余供应推算的最早齐套日，供应总量仍不足时为 null
 */
export interface PmcKitCheckLine {
  id?: string
  checkId?: string
  /** 行号（10 步进） */
  lineNo?: number
  productionOrderId?: string
  /** 生产工单号快照 */
  productionOrderNo?: string
  moMaterialId?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  baseUnitId?: string
  /** 基本单位名称快照 */
  baseUom?: string
  /** 待领需求量 */
  requiredQty?: number
  /** 本次模拟分配到的供应量 */
  allocatedQty?: number
  /** 缺口 */
  shortageQty?: number
  /** 需求日期（yyyy-MM-dd） */
  requiredDate?: string
  /** 行状态：字典 erp_pmc_kit_line_status */
  lineStatus?: string
  remark?: string
  /** 预计齐套日（yyyy-MM-dd；供应不足为 null） */
  earliestCoverDate?: string
  /** 本次分配用到的供应来源明细 */
  items?: PmcKitSupplyItem[]
}

/** 明细行分页查询参数 */
export interface PmcKitLineQuery extends PageDomain {
  /** 行状态（精确）：KITTING/SHORTAGE */
  lineStatus?: string
  /** 物料编码/名称模糊 */
  materialKeyword?: string
}

/** 排程计划下拉项（齐套范围=SCHEDULE 时只读调用 /pmc/schedule/list，字段取 PmcSchedulePlanVO 所需子集） */
export interface PmcSchedulePlanOption {
  id?: string
  planNo?: string
  planName?: string
  status?: string
}
