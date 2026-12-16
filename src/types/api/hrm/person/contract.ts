import type { PageDomain } from '../../common'

/* ==================== 劳动合同（hr_employee_contract） ==================== */

export interface Contract {
  id: string
  companyId?: string
  /** 合同号（服务端 "HT"+雪花ID） */
  contractNo: string
  employeeId: string
  employmentId: string
  contractType: string
  /** PERSON/SUPPLIER */
  signingPartyType: string
  signingPartyId: string | null
  startDate: string
  endDate: string | null
  signedDate: string | null
  contractStatus: string
  renewalRemindDays: number | null
  attachmentId: string | null
  terminationDate: string | null
  terminationReason: string | null
  remark?: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 劳动合同分页查询参数 */
export interface ContractQuery extends PageDomain {
  employeeId?: string
  employmentId?: string
  contractNo?: string
  contractType?: string
  contractStatus?: string
}

/** 劳动合同新增入参 */
export interface ContractSaveDTO {
  employeeId: string
  employmentId: string
  contractType: string
  signingPartyType: string
  signingPartyId?: string | null
  startDate: string
  endDate?: string | null
  signedDate?: string | null
  contractStatus?: string | null
  renewalRemindDays?: number | null
  attachmentId?: string | null
  terminationDate?: string | null
  terminationReason?: string | null
}

/** 劳动合同修改入参（合同号/员工/用工关系冻结） */
export interface ContractUpdateDTO {
  id: string
  startDate?: string | null
  endDate?: string | null
  signedDate?: string | null
  contractStatus?: string | null
  signingPartyType?: string | null
  signingPartyId?: string | null
  renewalRemindDays?: number | null
  terminationDate?: string | null
  terminationReason?: string | null
}
