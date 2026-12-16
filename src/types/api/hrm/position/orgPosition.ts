import type { PageDomain } from '../../common'

/* ==================== 组织岗位编制（hr_org_position） ==================== */

export interface OrgPosition {
  id: string
  companyId?: string
  orgId: string
  positionId: string
  approvedHeadcount: number | null
  warningHeadcount: number | null
  effectiveStart: string
  effectiveEnd: string | null
  /** ACTIVE/INACTIVE */
  status: string
  remark?: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 组织编制分页查询参数 */
export interface OrgPositionQuery extends PageDomain {
  orgId?: string
  positionId?: string
  status?: string
}

/** 组织编制新增/修改入参（org/position/effectiveStart 修改时冻结） */
export interface OrgPositionSaveDTO {
  id?: string
  orgId: string
  positionId: string
  approvedHeadcount?: number | null
  warningHeadcount?: number | null
  effectiveStart: string
  effectiveEnd?: string | null
  status?: string | null
}
