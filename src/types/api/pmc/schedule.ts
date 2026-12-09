import type { BaseEntity, PageDomain } from '../common'

/**
 * PMC 排程计划（后端 PmcSchedulePlan / PmcSchedulePlanVO）
 *
 * - 雪花 Long id 后端 ToStringSerializer 序列化为字符串，前端一律 string
 * - 列表接口返回带 taskCount/orderedCount 补数；详情接口额外返回 tasks
 * - 状态：字典 erp_pmc_schedule_plan_status（DRAFT/PUBLISHED/CLOSED）
 */
export interface PmcSchedulePlan extends BaseEntity {
  id?: string
  /** 排程计划号（SCH-YYYYMM-XXXXX，编码中心发号，前端只读） */
  planNo?: string
  /** 排程计划名称 */
  planName?: string
  /** 来源 MPS 计划ID（空=独立排程） */
  mpsPlanId?: string
  /** 来源 MPS 计划号（后端补数） */
  mpsPlanNo?: string
  /** 排程展望期开始（yyyy-MM-dd，必填） */
  horizonStart?: string
  /** 排程展望期结束（yyyy-MM-dd，必填，跨度 ≤ 366 天） */
  horizonEnd?: string
  /** 状态：DRAFT/PUBLISHED/CLOSED */
  status?: string
  /** 发布人 */
  publishedBy?: string
  /** 发布时间（yyyy-MM-dd HH:mm:ss） */
  publishedTime?: string
  /** 有效任务数（不含 CANCELLED） */
  taskCount?: number
  /** 已建单任务数（ORDERED 及以后） */
  orderedCount?: number
  delFlag?: string
  /** 任务明细（仅详情接口返回） */
  tasks?: PmcScheduleTask[]
}

/**
 * PMC 排程任务（后端 PmcScheduleTaskVO）
 *
 * - 任务状态：字典 erp_pmc_schedule_task_status（PENDING/ORDERED/RELEASED/IN_PROGRESS/COMPLETED/CANCELLED）
 * - 仅 DRAFT 计划的 PENDING 任务可调整；改车间/开工日/数量后由后端按日历重算 planEndDate
 */
export interface PmcScheduleTask extends BaseEntity {
  id?: string
  planId?: string
  /** 行号（10 步进） */
  lineNo?: number
  /** 来源 MPS 明细行ID */
  mpsLineId?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  baseUnitId?: string
  /** 基本单位名称快照 */
  baseUom?: string
  /** 排程数量 */
  scheduleQty?: number
  /** 车间/产线地点ID */
  workshopSiteId?: string
  workshopSiteCode?: string
  workshopSiteName?: string
  /** 计划开工日期（yyyy-MM-dd） */
  planStartDate?: string
  /** 计划完工日期（后端按日历产能重算，前端提交不生效） */
  planEndDate?: string
  /** 同产线同日排程顺序号 */
  sequenceNo?: number
  /** 优先级 1-9（1 最高） */
  priority?: number
  /** 已建生产工单ID */
  productionOrderId?: string
  /** 已建生产工单号 */
  productionOrderNo?: string
  /** 任务状态 */
  taskStatus?: string
  createBy?: string
  gmtCreate?: string
}

/** 计划分页查询参数（计划号/名称模糊，状态/来源MPS精确） */
export interface PmcSchedulePlanQuery extends PageDomain {
  planNo?: string
  planName?: string
  status?: string
  mpsPlanId?: string
}

/** 自动排程手工行（独立排程专用） */
export interface ManualScheduleLine {
  materialId?: string
  scheduleQty?: number
  priority?: number
  workshopSiteId?: string
}

/** 自动排程入参（POST /pmc/schedule/{id}/auto） */
export interface AutoScheduleRequest {
  /** 默认车间（独立排程必填或逐行指定） */
  defaultWorkshopSiteId?: string
  /** 排程窗口开始（缺省=展望期开始，不得早于展望期） */
  dateStart?: string
  /** 排程窗口结束（缺省=展望期结束，不得晚于展望期） */
  dateEnd?: string
  /** 独立排程手工行（有 MPS 来源时后端忽略） */
  manualLines?: ManualScheduleLine[]
}

/** 未排程行 */
export interface RejectedScheduleLine {
  mpsLineId?: string
  materialId?: string
  materialCode?: string
  /** 未排程原因（中文，直接展示） */
  reason?: string
}

/** 自动排程结果 */
export interface AutoScheduleResult {
  scheduledCount?: number
  rejectedLines?: RejectedScheduleLine[]
}

/** 建单结果（POST /pmc/schedule/{id}/create-order） */
export interface CreateOrderResult {
  /** 本次生成的 DRAFT 工单数 */
  createdCount?: number
  moNos?: string[]
}

/** 产能负荷行（GET /pmc/schedule/{id}/load，车间×日期） */
export interface WorkshopLoadRow {
  siteId?: string
  siteCode?: string
  siteName?: string
  /** 日期（yyyy-MM-dd） */
  loadDate?: string
  /** 当日任务占用量（均摊口径） */
  taskQty?: number
  /** 当日覆盖任务数 */
  taskCount?: number
  /** 当日日历产能（null=该车间完全未维护日历） */
  capacityQty?: number | null
  /** 1=当日无日历行，产能取该车间 WORK 日均兜底 */
  capacityEstimated?: number
  /** 负荷档位 */
  level?: 'OVER' | 'FULL' | 'FREE'
}

/** 来源 MPS 计划下拉项（GET /pmc/mps/list 行的最小子集） */
export interface MpsPlanOption {
  id?: string
  planNo?: string
  planName?: string
  status?: string
}
