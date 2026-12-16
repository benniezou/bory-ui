import type { PageDomain } from '../../common'

/* ==================== 职级（hr_job_level） ==================== */

export interface JobLevel {
  id: string
  companyId?: string
  /** 职级编码（修改时服务端沿用原值） */
  levelCode: string
  levelName: string
  levelRank: number | null
  /** ACTIVE/INACTIVE */
  status: string
  remark: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 职级分页查询参数 */
export interface JobLevelQuery extends PageDomain {
  levelCode?: string
  levelName?: string
  status?: string
}

/** 职级新增/修改入参 */
export interface JobLevelSaveDTO {
  id?: string
  levelCode: string
  levelName: string
  levelRank?: number | null
  status?: string | null
  remark?: string | null
}
