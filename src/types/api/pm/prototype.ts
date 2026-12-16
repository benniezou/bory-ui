import type { BaseEntity, PageDomain } from '../common'

/**
 * 项目样品试制（表 pm_project_prototype）
 *
 * 编号与轮次由服务端生成（轮次 = 项目已有最大轮次 + 1），创建时测试状态固定 PENDING；
 * BOM 版本未传时取项目生效BOM关联，故项目需先在研发管理关联 BOM。
 */
export interface ProjectPrototype extends BaseEntity {
  id?: string
  projectId?: string
  /** 试制编号（服务端发号） */
  prototypeNo?: string
  /** 试制轮次 */
  prototypeRound?: number
  /** 项目唯一BOM主档 */
  bomId?: string
  /** 试制使用BOM版本 */
  bomVersionId?: string
  /** 计划样品数量 */
  plannedQty?: number
  /** 实际完成数量 */
  actualQty?: number
  /** 计划完成日期（yyyy-MM-dd） */
  plannedDate?: string
  /** 实际完成日期（yyyy-MM-dd） */
  actualDate?: string
  /** 测试状态：字典 erp_pm_prototype_test_status（仅通过测试状态接口推进） */
  testStatus?: string
  /** 客户反馈状态：字典 erp_pm_customer_feedback_status */
  customerFeedbackStatus?: string
  /** 试制结果摘要 */
  resultSummary?: string
  /** 更新者姓名 */
  updateByName?: string
  /** 乐观锁版本号（编辑/状态推进必传） */
  version?: number
}

/** 试制分页查询参数（服务端仅消费以下字段） */
export interface ProjectPrototypeQuery extends PageDomain {
  projectId?: string
  testStatus?: string
  customerFeedbackStatus?: string
  /** 试制编号（模糊） */
  prototypeNo?: string
}

/** 试制新增/编辑表单 */
export interface ProjectPrototypeForm {
  /** 编辑时必填 */
  id?: string
  /** 编辑时必填（乐观锁） */
  version?: number
  /** 新增时必填 */
  projectId?: string
  /** 新增可不传（取项目生效BOM关联） */
  bomVersionId?: string
  /** 新增必填且大于 0 */
  plannedQty?: number
  actualQty?: number
  plannedDate?: string
  actualDate?: string
  /** 客户反馈状态，空则服务端取 PENDING */
  customerFeedbackStatus?: string
  resultSummary?: string
  remark?: string
}

/** 测试状态推进表单（值取 erp_pm_prototype_test_status） */
export interface ProjectPrototypeTestStatusForm {
  /** 必填（乐观锁） */
  version?: number
  /** PENDING/TESTING/PASSED/FAILED */
  testStatus?: string
  remark?: string
}

/** 试制品质检验批次关联（表 pm_project_qa_link） */
export interface ProjectQaLink extends BaseEntity {
  id?: string
  projectId?: string
  prototypeId?: string
  /** 品质检验批次ID（服务端仅校验正整数，不跨模块校验） */
  inspLotId?: string
  /** 检验关联类型：字典 erp_pm_qa_link_type（空则 IQC） */
  linkType?: string
  /** 关联时间 */
  linkedAt?: string
  /** 关联人用户ID */
  linkedBy?: string
  updateByName?: string
}

/** 品质检验批次关联表单 */
export interface ProjectQaLinkForm {
  projectId?: string
  prototypeId?: string
  inspLotId?: string
  /** 空则服务端取 IQC */
  linkType?: string
  remark?: string
}
