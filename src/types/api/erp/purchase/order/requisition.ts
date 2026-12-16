import type { BaseEntity, PageDomain } from '../../../common'

/** 采购申请明细（表 purchase_requisition_item） */
export interface PurchaseRequisitionItem extends BaseEntity {
  /** 主键（Long 序列化为字符串） */
  id?: string
  /** 采购申请主表ID */
  prId?: string
  /** 行号（10/20/30…） */
  lineNo?: number
  /** 物料ID */
  materialId?: string
  /** 计量单位ID：字典 erp_material_unit 的 dict_code */
  unitId?: string
  /** 申请数量 */
  applyQty?: number
  /** 已转订单数量（只读） */
  orderedQty?: number
  /** 预计含税单价 */
  estimatedPrice?: number
  /** 建议供应商ID */
  suggestSupplierId?: string
  /** 行期望到货日期 */
  requiredDate?: string
  /** 行状态：0 待转单 / 1 部分转单 / 2 已完成 / 3 已关闭 */
  lineStatus?: string
  /** 物料编码（只读回填） */
  materialCode?: string
  /** 物料名称（只读回填） */
  materialName?: string
  /** 规格型号（只读回填） */
  specModel?: string
  /** 单位名称（只读回填） */
  unitName?: string
  /** 剩余可转量（只读回填） */
  remainQty?: number
}

/** 采购申请主表（表 purchase_requisition） */
export interface PurchaseRequisition extends BaseEntity {
  id?: string
  /** 申请单号：编码中心发号，新增/修改时不可写 */
  prNo?: string
  /** 申请部门ID */
  reqDeptId?: string
  /** 申请人用户ID：新增时为空则取当前登录用户 */
  applicantUserId?: string
  /** 申请日期（yyyy-MM-dd） */
  applyDate?: string
  /** 期望到货日期（yyyy-MM-dd） */
  requiredDate?: string
  /** 来源类型：字典 erp_pr_source_type */
  sourceType?: string
  /** 来源单据号 */
  sourceRefNo?: string
  /** 审批状态：字典 erp_doc_audit_status */
  auditStatus?: string
  /** 单据状态：字典 erp_pr_status */
  prStatus?: string
  delFlag?: string
  /** 明细行 */
  items?: PurchaseRequisitionItem[]
}

/** 采购申请查询参数 */
export interface PurchaseRequisitionQueryParams extends PageDomain {
  prNo?: string
  sourceType?: string
  auditStatus?: string
  prStatus?: string
  reqDeptId?: string
}

/** 转单行 */
export interface PurchaseConvertLine {
  prItemId: string
  qty: number
}

/** 采购申请转订单入参：items 为空表示按剩余量整单转 */
export interface PurchaseConvertPayload {
  prId: string
  supplierId: string
  deliveryDate?: string
  remark?: string
  items?: PurchaseConvertLine[]
}
