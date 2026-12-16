import type { PageDomain } from '../../common'

/* ==================== 用工关系（hr_employment） ==================== */

export interface Employment {
  id: string
  companyId?: string
  employeeId: string
  employmentNo: string
  /** LABOR_CONTRACT/SERVICE_AGREEMENT/DISPATCH/OTHER（创建后冻结） */
  employmentType: string
  /** DIRECT/AGENCY（创建后冻结） */
  sourceType: string
  /** 劳务供应商ID（AGENCY 时必填） */
  providerId: string | null
  startDate: string
  /** 结束日期（不含），null = 长期有效 */
  endDate: string | null
  /** PERSON/SUPPLIER */
  settlementPartyType: string
  settlementPartyId: string
  /** ACTIVE/ENDED */
  employmentStatus: string
  terminationReason: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 用工关系分页查询参数 */
export interface EmploymentQuery extends PageDomain {
  employeeId?: string
  employmentType?: string
  sourceType?: string
  settlementPartyType?: string
  employmentStatus?: string
}

/** 用工关系新增/修改入参 */
export interface EmploymentSaveDTO {
  id?: string
  employeeId: string
  employmentType: string
  sourceType: string
  providerId?: string | null
  settlementPartyType: string
  settlementPartyId: string
  startDate: string
  endDate?: string | null
}

/** 用工关系结束入参（只置 ENDED，不做物理删除） */
export interface EmploymentEndDTO {
  employmentId: string
  /** 结束日期（不含），必须晚于开始日期 */
  endDate: string
  reason?: string | null
}
