import type { BaseEntity, PageDomain } from '../../common'

/** 客户销售合约主档（表 customer_contract） */
export interface CustomerContract extends BaseEntity {
  /** 主键（后端 Long 序列化为字符串） */
  id?: string
  /** 系统合约流水号：编码中心 CUSTOMER_CONTRACT 发号（CC-YYYYMM-XXXXX） */
  systemCode?: string
  /** 客户外部合同编号（同一客户有效记录唯一，可空） */
  contractNo?: string
  /** 客户ID */
  customerId?: string
  /** 客户编码快照 */
  customerCode?: string
  /** 客户名称快照 */
  customerName?: string
  /** 签约销售员 */
  salespersonName?: string
  /** 签约日期 */
  signDate?: string
  /** 生效开始日期 */
  validFrom?: string
  /** 生效截止日期 */
  validTo?: string
  /** 结算币种 */
  currency?: string
  /** 付款条件 */
  paymentTerm?: string
  /** 交货与运费条款 */
  deliveryTerm?: string
  /** 默认合同税率（百分比，13.00 = 13%） */
  taxRate?: number
  /** 合约状态：字典 erp_contract_status（DRAFT/ACTIVE/EXPIRED/TERMINATED） */
  contractStatus?: string
  /** 合约明细行（详情接口附带） */
  lines?: CustomerContractLine[]
}

/** 客户销售合约明细（表 customer_contract_line） */
export interface CustomerContractLine extends BaseEntity {
  id?: string
  /** 合约主ID */
  contractId?: string
  /** 行号（10/20/30 步进，由服务端重排） */
  lineNo?: number
  /** 物料ID */
  materialId?: string
  /** 物料编码快照（保存时以主档覆盖） */
  materialCode?: string
  /** 物料名称快照（保存时以主档覆盖） */
  materialName?: string
  /** 规格型号快照 */
  specModel?: string
  /** 基本计量单位ID */
  baseUnitId?: string
  /** 基本单位名称快照 */
  baseUom?: string
  /** 合约约定总数量（必须大于0） */
  contractQty?: number
  /** 合约单价（含税/未税由 isTaxIncluded 标记） */
  contractPrice?: number
  /** 单价含税标记：字符串 "0" 未税 / "1" 含税 */
  isTaxIncluded?: string
  /** 是否禁止导入销售订单："0" 允许 / "1" 禁止 */
  importForbidden?: string
  /** 已占用数量（销售订单动态聚合，只读） */
  occupiedQty?: number
  /** 剩余可用数量 = 约定数量 - 已占用（只读） */
  availableQty?: number
}

/** 合约列表查询参数 */
export interface CustomerContractQueryParams extends PageDomain {
  /** 系统合约流水号（模糊） */
  systemCode?: string
  /** 外部合同编号（模糊） */
  contractNo?: string
  /** 客户名称（模糊） */
  customerName?: string
  /** 客户ID */
  customerId?: string
  /** 合约状态 */
  contractStatus?: string
}

/** 有效合约行选项（/customer/contract/line-options 出参，销售下单选择用） */
export interface ContractLineOption {
  /** 合约明细ID（下单回写 sales_order_line.contract_line_id） */
  id?: string
  /** 合约主ID */
  contractId?: string
  /** 系统合约流水号 */
  systemCode?: string
  /** 客户外部合同编号 */
  contractNo?: string
  /** 行号 */
  lineNo?: number
  /** 物料ID */
  materialId?: string
  /** 物料编码 */
  materialCode?: string
  /** 物料名称 */
  materialName?: string
  /** 规格型号 */
  specModel?: string
  /** 基本计量单位ID */
  baseUnitId?: string
  /** 基本单位名称 */
  baseUom?: string
  /** 合约约定总数量 */
  contractQty?: number
  /** 合约单价（含税/未税由 isTaxIncluded 标记） */
  contractPrice?: number
  /** 单价含税标记："0" 未税 / "1" 含税 */
  isTaxIncluded?: string
  /** 未税单价（服务端按合约税率还原，下单直接使用，与额度校验口径一致） */
  unitPriceExclTax?: number
  /** 合约主档税率（百分比） */
  taxRate?: number
  /** 合约有效期截止日 */
  validTo?: string
  /** 已占用数量 */
  occupiedQty?: number
  /** 剩余可用数量 */
  availableQty?: number
}
