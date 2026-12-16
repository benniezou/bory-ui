import type { PageDomain } from '../../common'

/* ==================== 组织架构（hr_org） ==================== */

/** 组织树节点（列表/树/详情同构） */
export interface Org {
  id: string
  companyId?: string
  /** 父组织ID；null = 公司根组织 */
  parentId: string | null
  /** 组织编码（创建时可输入；未输入由服务端生成 orgType + "-" + id，创建后不可变更） */
  orgCode: string
  orgName: string
  /** COMPANY/FACTORY/DIVISION/DEPARTMENT/WORKSHOP/TEAM/PRODUCTION_LINE/OTHER */
  orgType: string
  /** 组织简称 */
  shortName?: string | null
  /** 组织别名 */
  alias?: string | null
  /** 旧 CodeInfo 分类值 */
  orgCategory?: string | null
  /** 是否在组织图展示：1是 0否 */
  showInOrg?: number
  /** 是否核算组织：1是 0否 */
  isAccountingOrg?: number
  /** 组织负责人用户ID */
  ownerUserId?: string | null
  /** 展示层级 */
  displayLevel?: string | null
  /** 负责人员工ID */
  managerEmployeeId: string | null
  sortOrder: number
  /** 生效日期（含） */
  effectiveStart: string
  /** 失效日期（不含），null = 长期有效 */
  effectiveEnd: string | null
  /** ACTIVE/INACTIVE（停用 ≠ 删除） */
  status: string
  remark?: string | null
  gmtCreate?: string
  gmtModified?: string
  children?: Org[]
}

/** 组织分页查询参数 */
export interface OrgQuery extends PageDomain {
  orgCode?: string
  orgName?: string
  orgType?: string
  status?: string
}

/** 组织新增/修改入参（parentId 仅新增生效；修改忽略、移动走 /move） */
export interface OrgSaveDTO {
  /** 修改时必填，新增时忽略 */
  id?: string
  /** 父组织ID（新增时必填） */
  parentId?: string | null
  /** 组织编码（D2：创建时可选，非空须满足 [A-Za-z0-9_-]{1,64} 且公司内唯一；创建后不可变更） */
  orgCode?: string
  orgName: string
  orgType: string
  /** 组织简称 */
  shortName?: string | null
  /** 组织别名 */
  alias?: string | null
  /** 旧 CodeInfo 分类值 */
  orgCategory?: string | null
  /** 是否在组织图展示：1是 0否 */
  showInOrg?: number
  /** 是否核算组织：1是 0否 */
  isAccountingOrg?: number
  /** 组织负责人用户ID */
  ownerUserId?: string | null
  /** 展示层级 */
  displayLevel?: string | null
  managerEmployeeId?: string | null
  sortOrder?: number
  /** 生效日期（含），DB NOT NULL */
  effectiveStart: string
  effectiveEnd?: string | null
  /** ACTIVE/INACTIVE（启停请走 /status） */
  status?: string
  remark?: string | null
  /** 前端持有的组织结构版本（乐观锁） */
  structureVersion: number
}

/** 组织移动入参 */
export interface OrgMoveDTO {
  orgId: string
  newParentId: string
  structureVersion: number
}

/** 组织启停入参（启停同样校验版本） */
export interface OrgStatusDTO {
  orgId: string
  /** ACTIVE/INACTIVE */
  status: string
  structureVersion: number
}
