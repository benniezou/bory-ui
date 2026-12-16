import type { PageDomain } from '../../common'

/* ==================== 员工技能（hr_employee_skill，核验结果服务端盖章） ==================== */

export interface Skill {
  id: string
  companyId?: string
  employeeId: string
  skillCode: string
  skillName: string
  skillLevel: string | null
  certificateNo: string | null
  issueDate: string | null
  expiryDate: string | null
  /** PENDING/VERIFIED/REJECTED（只经 /{id}/verify 变更） */
  verificationStatus: string
  verifiedBy: string | null
  verifiedTime: string | null
  skillStatus: string
  remark?: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 员工技能分页查询参数 */
export interface SkillQuery extends PageDomain {
  employeeId?: string
  skillCode?: string
  skillName?: string
  verificationStatus?: string
  skillStatus?: string
}

/** 员工技能新增入参 */
export interface SkillSaveDTO {
  employeeId: string
  skillCode: string
  skillName: string
  skillLevel?: string | null
  certificateNo?: string | null
  issueDate?: string | null
  expiryDate?: string | null
  skillStatus?: string | null
}

/** 员工技能修改入参（不含核验列） */
export interface SkillUpdateDTO {
  id: string
  skillName?: string | null
  skillLevel?: string | null
  certificateNo?: string | null
  issueDate?: string | null
  expiryDate?: string | null
  skillStatus?: string | null
}
