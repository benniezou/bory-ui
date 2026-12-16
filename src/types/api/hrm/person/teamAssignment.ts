import type { PageDomain } from '../../common'

/* ==================== 班组派工（hr_employee_team_assignment） ==================== */

export interface TeamAssignment {
  id: string
  companyId?: string
  employeeId: string
  employmentId: string
  /** 生产模块班组ID（仅逻辑引用） */
  productionTeamId: string
  assignmentType: string | null
  startDate: string
  endDate: string | null
  /** ACTIVE/CLOSED */
  assignmentStatus: string
  sourceType: string | null
  remark?: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 班组派工分页查询参数 */
export interface TeamAssignmentQuery extends PageDomain {
  employeeId?: string
  employmentId?: string
  productionTeamId?: string
  assignmentStatus?: string
}

/** 班组派工新增入参 */
export interface TeamAssignmentSaveDTO {
  employeeId: string
  employmentId: string
  productionTeamId: string
  assignmentType?: string | null
  startDate: string
  endDate?: string | null
  sourceType?: string | null
  remark?: string | null
}

/** 班组派工修改入参（员工/用工关系冻结） */
export interface TeamAssignmentUpdateDTO {
  id: string
  productionTeamId?: string | null
  startDate?: string | null
  endDate?: string | null
  assignmentStatus?: string | null
}
