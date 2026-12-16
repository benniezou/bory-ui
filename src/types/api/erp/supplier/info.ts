import type { BaseEntity, PageDomain } from '../../common'

/** 供应商主档（表 supplier） */
export interface Supplier extends BaseEntity {
  /** 主键（后端 Long 序列化为字符串，避免精度丢失） */
  id?: string
  /** 供应商编码：系统生成且永久唯一，新增时留空由编码中心发号 */
  supplierCode?: string
  /** 供应商法定全称 */
  supplierName?: string
  /** 供应商简称 */
  shortName?: string
  /** 供应商类型：MANUFACTURER/DISTRIBUTOR/SERVICE/LOGISTICS/OTHER */
  supplierType?: string
  /** 供应商等级：按系统字典维护 */
  supplierLevel?: string
  /** 统一社会信用代码 */
  creditCode?: string
  /** 企业登记状态 */
  companyStatus?: string
  /** 成立日期（yyyy-MM-dd） */
  establishedDate?: string
  /** 注册资本金额 */
  registeredCapital?: number
  /** 注册资本币种 */
  registeredCapitalCurrency?: string
  /** 营业执照注册地址 */
  regAddress?: string
  /** 实际办公/经营地址 */
  officeAddress?: string
  /** 官方网站 */
  website?: string
  /** 邮政编码 */
  zipCode?: string
  /** 国家/地区代码 */
  countryCode?: string
  /** 纳税人识别号 */
  taxpayerId?: string
  /** 纳税人类型：GENERAL/SMALL_SCALE/OTHER */
  taxpayerType?: string
  /** 默认结算币种 */
  settlementCurrency?: string
  /** 付款条件，例如月结30天 */
  paymentTerms?: string
  /** 运费支付方式（字典 supplier_freight_pay） */
  freightPay?: string
  /** 运输方式（字典 supplier_transport） */
  transportMode?: string
  /** 贸易条款，例如 EXW/FOB/CIF/DDP */
  tradeTerms?: string
  /** 供应物料类别（JSON 数组） */
  materialCategories?: string[]
  /** 主要产品或服务描述 */
  coreProductsDesc?: string
  /** 标准交货周期（天） */
  deliveryLeadTime?: number
  /** 状态：0 启用，1 停用 */
  status?: string
  /** 乐观锁版本号：编辑保存时原样回传，版本不一致后端返回 409「已被他人修改」 */
  version?: number
  /** 详情接口附带：联系人列表 */
  contacts?: SupplierContact[]
  /** 详情接口附带：银行账户列表 */
  bankAccounts?: SupplierBankAccount[]
}

/** 供应商列表查询参数 */
export interface SupplierQueryParams extends PageDomain {
  /** 供应商编码（模糊） */
  supplierCode?: string
  /** 供应商全称（模糊） */
  supplierName?: string
  /** 供应商简称（模糊） */
  shortName?: string
  /** 统一社会信用代码（模糊） */
  creditCode?: string
  supplierType?: string
  supplierLevel?: string
  status?: string
}

/** 供应商联系人（表 supplier_contact） */
export interface SupplierContact extends BaseEntity {
  id?: string
  supplierId?: string
  /** 联系人姓名 */
  contactName?: string
  /** 职务 */
  contactPosition?: string
  /** 角色：PURCHASE/QUALITY/FINANCE/SALES/GENERAL/OTHER */
  contactRole?: string
  /** 所属部门 */
  departmentName?: string
  /** 联系电话 */
  phone?: string
  /** 手机号码 */
  mobile?: string
  /** 电子邮箱 */
  email?: string
  /** 传真 */
  fax?: string
  /** 是否主要联系人：0 否，1 是（每供应商最多一个启用主要联系人） */
  isPrimary?: number
  /** 联系人状态：0 启用，1 停用 */
  contactStatus?: string
  /** 乐观锁版本号：编辑保存时原样回传，版本不一致后端返回 409「已被他人修改」 */
  version?: number
  createName?: string
  updateName?: string
}

/** 供应商银行账户（表 supplier_bank_account） */
export interface SupplierBankAccount extends BaseEntity {
  id?: string
  supplierId?: string
  /** 银行账户名称 */
  accountName?: string
  /** 开户银行名称 */
  bankName?: string
  /** 开户支行 */
  bankBranch?: string
  /**
   * 银行账号明文：仅新增/修改时提交。
   * 后端加密落库且不回显（WRITE_ONLY）；修改时留空表示沿用原账号。
   */
  bankAccountNo?: string
  /** 银行账号末四位（只读，用于识别展示） */
  bankAccountLast4?: string
  /** 银行联行号/清算代码 */
  bankCode?: string
  /** 账户币种 */
  currency?: string
  /** 是否默认结算账户：0 否，1 是（每供应商最多一个启用默认账户） */
  isDefault?: number
  /** 账户状态：0 启用，1 停用 */
  accountStatus?: string
  /** 乐观锁版本号：编辑保存时原样回传，版本不一致后端返回 409「已被他人修改」 */
  version?: number
  createName?: string
  updateName?: string
}