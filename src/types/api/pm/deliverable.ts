import type { BaseEntity, PageDomain } from '../common'

/**
 * 项目交付物（表 pm_project_deliverable）
 *
 * 交付状态只能经「审核 / 交付」动作推进：新增固定 PLANNED，
 * 审核通过后可交付（服务端写 DELIVERED + deliveredAt），终态 DELIVERED/ACCEPTED 不可删除。
 */
export interface ProjectDeliverable extends BaseEntity {
  id?: string
  projectId?: string
  /** 所属阶段（须属于同一项目） */
  phaseId?: string
  /** 交付物编号（服务端发号） */
  deliverableCode?: string
  deliverableName?: string
  /** 交付物类型：字典 erp_pm_deliverable_type（空则 DOCUMENT） */
  deliverableType?: string
  /** 项目文件中心文件ID */
  fileId?: string
  /** 交付物业务版本（字符串，如 A/1.0，非乐观锁版本） */
  versionNo?: string
  /** 责任人用户ID，可跨部门 */
  ownerUserId?: string
  /** 审核状态：字典 erp_pm_deliverable_review_status */
  reviewStatus?: string
  /** 交付状态：字典 erp_pm_delivery_status */
  deliveryStatus?: string
  /** 实际交付时间 */
  deliveredAt?: string
  /** 更新者姓名 */
  updateByName?: string
  /** 乐观锁版本号（编辑/审核/交付必传） */
  version?: number
}

/** 交付物分页查询参数（服务端仅消费以下字段） */
export interface ProjectDeliverableQuery extends PageDomain {
  projectId?: string
  phaseId?: string
  deliverableType?: string
  reviewStatus?: string
  deliveryStatus?: string
  /** 交付物编号（模糊） */
  deliverableCode?: string
  /** 交付物名称（模糊） */
  deliverableName?: string
}

/**
 * 交付物新增/编辑表单
 *
 * 新增时交付状态只能为 PLANNED（服务端强制，可不传）；
 * 审核状态由审核动作推进，前端不在保存时提交。
 */
export interface ProjectDeliverableForm {
  /** 编辑时必填 */
  id?: string
  /** 编辑时必填（乐观锁） */
  version?: number
  /** 新增时必填 */
  projectId?: string
  phaseId?: string
  deliverableName?: string
  deliverableType?: string
  fileId?: string
  versionNo?: string
  ownerUserId?: string
  remark?: string
}

/** 交付物审核表单（驳回原因前端必填） */
export interface ProjectDeliverableReviewForm {
  /** 必填（乐观锁） */
  version?: number
  /** APPROVED/REJECTED */
  reviewStatus?: string
  /** 审核意见，服务端写入交付物备注 */
  remark?: string
}

/** 交付物交付确认表单 */
export interface ProjectDeliverableDeliverForm {
  /** 必填（乐观锁） */
  version?: number
  remark?: string
}

/** 阶段下拉项（复用 pm_project_phase，仅本页展示/选择用） */
export interface ProjectPhaseOption {
  id?: string
  projectId?: string
  phaseCode?: string
  phaseName?: string
  phaseOrder?: number
}
