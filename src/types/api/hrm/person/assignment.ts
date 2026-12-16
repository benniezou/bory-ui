import type { PageDomain } from '../../common'

/* ==================== 组织任职（hr_employee_assignment，只读查询面） ==================== */

export interface Assignment {
  id: string
  companyId?: string
  employeeId: string
  employmentId: string
  orgId: string
  positionId: string | null
  /** PRIMARY/PART_TIME/TEMPORARY */
  assignmentType: string
  startDate: string
  /** 结束日期（含），null = 长期有效 */
  endDate: string | null
  /** ACTIVE/CLOSED */
  assignmentStatus: string
  changeId: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 组织任职分页查询参数 */
export interface AssignmentQuery extends PageDomain {
  employeeId?: string
  employmentId?: string
  orgId?: string
  positionId?: string
  assignmentType?: string
  assignmentStatus?: string
}
