import type { PageDomain } from '../../common'

/* ==================== 员工主档（hr_employee，出参一律 EmployeeVo） ==================== */

/** 员工出参 VO（无账号字段、无证件号原文，仅掩码） */
export interface EmployeeVo {
  id: string
  employeeNo: string
  employeeName: string
  personCategory: 'EMPLOYEE' | 'LABOR'
  gender: string | null
  birthday: string | null
  mobile: string | null
  email: string | null
  idType: string | null
  /** 证件号掩码 */
  idNoMasked: string | null
  nationality: string | null
  /** ACTIVE/INACTIVE */
  employeeStatus: string
  remark: string | null
  createTime: string
}

/** 员工分页查询参数 */
export interface EmployeeQuery extends PageDomain {
  employeeNo?: string
  employeeName?: string
  personCategory?: string
  employeeStatus?: string
}

/** 员工新增/修改入参（工号由服务端按 personCategory 取号） */
export interface EmployeeSaveDTO {
  /** 修改时必填，新增时忽略 */
  id?: string
  employeeName: string
  personCategory: 'EMPLOYEE' | 'LABOR'
  gender?: string | null
  birthday?: string | null
  mobile?: string | null
  email?: string | null
  idType?: string | null
  /** 证件号（修改时为空表示不修改证件相关列） */
  idNo?: string | null
  nationality?: string | null
  /** ACTIVE/INACTIVE */
  employeeStatus?: string
  remark?: string | null
}
