import type { BaseEntity, PageDomain } from '../../common'

/** 客户主档（表 customer） */
export interface Customer extends BaseEntity {
  /** 主键（后端 Long 序列化为字符串，避免精度丢失） */
  id?: string
  /** 客户编码：编码中心发号，新增时留空由后端生成 */
  customerCode?: string
  /** 客户全称 */
  customerName?: string
  /** 客户简称 */
  shortName?: string
  /** 客户类型：字典 erp_customer_type（1终端制造 2授权经销商 3贸易商 4委外协作） */
  customerType?: string
  /** 客户分级：字典 erp_customer_level（A核心 B重点 C普通 D潜在） */
  customerLevel?: string
  /** 所属行业 */
  industry?: string
  /** 统一社会信用代码 */
  creditCode?: string
  /** 开票抬头 */
  invoiceTitle?: string
  /** 默认税率(%) */
  taxRate?: number
  /** 授信额度 */
  creditLimit?: number
  /** 付款条件/账期：字典 erp_customer_payment_term（COD/NET30/NET60/NET90） */
  paymentTerm?: string
  /** 默认交易币种 */
  currency?: string
  /** 默认发货地点ID（site.id，用途 WAREHOUSE） */
  defaultWarehouseSiteId?: string
  /** 客商同体：0否 1是 */
  isAlsoSupplier?: string
  /** 关联供应商ID（客商同体时填写） */
  linkedSupplierId?: string
  /** 归属销售员ID（null 表示在公海池） */
  ownerUserId?: string | null
  /** 归属销售员姓名（列表/详情联查出参，只读） */
  ownerUserName?: string
  /** 归属状态：字典 erp_customer_pool（0公海池 1私海跟进中 2已成交） */
  poolStatus?: string
  /** 状态：字典 erp_customer_status（0正常 1冻结 2流失） */
  status?: string
  /** 列表富化：首要联系人姓名（只读） */
  defaultContactName?: string
  /** 列表富化：首要联系人手机号（已掩码，只读） */
  defaultContactMobile?: string
  /** 详情接口附带：联系人列表 */
  contacts?: CustomerContact[]
  /** 详情接口附带：地址簿列表 */
  addresses?: CustomerAddress[]
  /** 详情接口附带：银行账户列表 */
  banks?: CustomerBank[]
  /** 详情接口附带：负责人履历 */
  owners?: CustomerOwner[]
  /** 详情/列表附带：标签 */
  tags?: CustomerTag[]
  /** 详情接口附带：外部系统编码 */
  externalRefs?: CustomerExternalRef[]
  /** 移交原因（仅写入，落审计日志） */
  changeReason?: string
}

/** 客户列表查询参数 */
export interface CustomerQueryParams extends PageDomain {
  /** 客户编码（模糊） */
  customerCode?: string
  /** 客户全称（模糊） */
  customerName?: string
  /** 客户简称（模糊） */
  shortName?: string
  /** 统一社会信用代码（模糊） */
  creditCode?: string
  /** 所属行业（模糊） */
  industry?: string
  customerType?: string
  customerLevel?: string
  /** 归属状态：0 公海池 1 私海跟进中 2 已成交 */
  poolStatus?: string
  /** 状态：0 正常 1 冻结 2 流失 */
  status?: string
  /** 归属销售员ID */
  ownerUserId?: string
}

/** 客户联系人（表 customer_contact，逻辑删除） */
export interface CustomerContact extends BaseEntity {
  id?: string
  customerId?: string
  /** 联系人姓名 */
  contactName?: string
  /** 性别 */
  gender?: string
  /** 部门 */
  department?: string
  /** 角色定位：字典 erp_contact_role（1关键决策人 2采购经办 3技术研发 4财务收货） */
  roleType?: string
  /** 职位 */
  position?: string
  /** 手机号 */
  mobile?: string
  /** 微信号 */
  wechat?: string
  /** 邮箱 */
  email?: string
  /** 是否首要联系人：字符串 "0" 否 / "1" 是（每客户最多一个） */
  isDefault?: string
  /** 状态：0启用 1停用 */
  status?: string
}

/** 客户地址簿（表 customer_address，逻辑删除） */
export interface CustomerAddress extends BaseEntity {
  id?: string
  customerId?: string
  /** 地址类型：字典 erp_address_type（1收货地址 2开票注册地址 3发票邮寄地址 4寄售驻厂点） */
  addressType?: string
  /** 收件/收货人 */
  receiverName?: string
  /** 收货电话 */
  receiverMobile?: string
  province?: string
  city?: string
  district?: string
  /** 邮政编码 */
  postalCode?: string
  /** 详细地址 */
  detailAddress?: string
  /** 内部地点ID（site.id，寄售/驻厂场景） */
  internalSiteId?: string
  /** 是否默认地址：字符串 "0" 否 / "1" 是（同客户同类型最多一个） */
  isDefault?: string
  /** 状态：0启用 1停用 */
  status?: string
}

/** 客户银行账户（表 customer_bank，账号只出末四位） */
export interface CustomerBank extends BaseEntity {
  id?: string
  customerId?: string
  /** 开户名称 */
  accountName?: string
  /** 开户银行 */
  bankName?: string
  /** 开户支行 */
  bankBranch?: string
  /** 银行账号明文：仅新增/修改时写入，不落库不出参 */
  bankAccountNo?: string
  /** 银行账号末四位（只读展示） */
  bankAccountLast4?: string
  /** 银行行号/联行号 */
  bankCode?: string
  /** SWIFT代码 */
  swiftCode?: string
  /** 账户币种 */
  currency?: string
  /** 是否默认账户：字符串 "0" 否 / "1" 是 */
  isDefault?: string
  /** 状态：0启用 1停用 */
  status?: string
}

/** 客户负责人履历（表 customer_owner） */
export interface CustomerOwner extends BaseEntity {
  id?: string
  customerId?: string
  /** 负责人用户ID */
  ownerUserId?: string
  /** 负责人姓名快照 */
  ownerUserName?: string
  /** 负责人部门快照 */
  ownerDeptName?: string
  /** 是否在任：字符串 "0" 否 / "1" 是 */
  isCurrent?: string
  /** 接任时间 */
  startTime?: string
  /** 卸任时间 */
  endTime?: string
  /** 移交原因 */
  handoverReason?: string
}

/** 客户标签（表 customer_tag） */
export interface CustomerTag extends BaseEntity {
  id?: string
  /** 标签编码 */
  tagCode?: string
  /** 标签名称 */
  tagName?: string
  /** 标签分组 */
  tagGroup?: string
  /** 颜色（#RRGGBB） */
  colorHex?: string
  /** 状态：0启用 1停用 */
  status?: string
  /** 排序号 */
  sortOrder?: number
}

/** 客户外部系统编码（表 customer_external_ref） */
export interface CustomerExternalRef extends BaseEntity {
  id?: string
  customerId?: string
  /** 来源系统，如 CNERP */
  sourceSystem?: string
  /** 外部系统主键 */
  externalId?: string
  /** 外部系统编码 */
  externalCode?: string
}

/** 客户变更审计日志（表 customer_change_log，库端禁止改删） */
export interface CustomerChangeLog {
  id?: string
  customerId?: string
  customerCode?: string
  /** 模块：MASTER/CONTACT/ADDRESS/BANK/OWNER/TAG */
  moduleType?: string
  /** 操作：CREATE/UPDATE/DELETE/ASSIGN/DEFAULT/STATUS/BIND */
  operationType?: string
  /** 变更前快照（JSON 字符串） */
  beforeSnapshot?: string
  /** 变更后快照（JSON 字符串） */
  afterSnapshot?: string
  /** 变更原因/说明 */
  changeReason?: string
  /** 操作人 */
  operator?: string
  /** 操作时间 */
  operateTime?: string
}

/** 归属销售员选择器项（/customer/info/ownerOptions 出参） */
export interface OwnerOption {
  /** 用户ID（Long 序列化为字符串） */
  userId?: string
  /** 登录账号 */
  userName?: string
  /** 中文姓名（优先展示） */
  cnName?: string
}
