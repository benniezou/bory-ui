import type { PageDomain } from '../../common'

/* ==================== 分类工号序列（hr_employee_no_sequence） ==================== */

/** 工号序列（currentValue 不开放编辑，只能由取号推进） */
export interface NoSequence {
  id: string
  companyId?: string
  /** 序列类型（建行后不可变更） */
  numberType: string
  numberPrefix: string
  currentValue: number
  numberWidth: number
  /** ACTIVE/INACTIVE */
  status: string
  updateTime: string | null
}

/** 工号序列分页查询参数 */
export interface NoSequenceQuery extends PageDomain {
  numberType?: string
  status?: string
}

/** 工号序列修改入参（稀疏补丁：仅改前缀/宽度/状态） */
export interface NoSequenceUpdateDTO {
  id: string
  numberPrefix: string
  numberWidth: number
  status?: string | null
}
