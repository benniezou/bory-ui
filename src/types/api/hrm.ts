/**
 * HRM 人事模块类型（组织/员工/用工/任职/异动/合同/附件/技能/班组派工/工号序列/职级/岗位/编制）
 *
 * - 字段名与后端 DTO/VO 驼峰一致；id 类字段统一 string（后端 ToStringSerializer 防精度丢失）
 * - 日期：LocalDate 为 'YYYY-MM-DD'，Date/DateTime 为 'YYYY-MM-DD HH:mm:ss'
 * - structureVersion：组织树乐观锁版本，由 GET /hrm/organization/version 取得，所有结构写操作必须回传
 */
import type { PageDomain } from './common'

/* ==================== 组织架构（hr_org） ==================== */

/** 组织树节点（列表/树/详情同构） */
export interface HrmOrg {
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
  children?: HrmOrg[]
}

/** 组织分页查询参数 */
export interface HrmOrgQuery extends PageDomain {
  orgCode?: string
  orgName?: string
  orgType?: string
  status?: string
}

/** 组织新增/修改入参（parentId 仅新增生效；修改忽略、移动走 /move） */
export interface HrmOrgSaveDTO {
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
export interface HrmOrgMoveDTO {
  orgId: string
  newParentId: string
  structureVersion: number
}

/** 组织启停入参（启停同样校验版本） */
export interface HrmOrgStatusDTO {
  orgId: string
  /** ACTIVE/INACTIVE */
  status: string
  structureVersion: number
}

/* ==================== 员工主档（hr_employee，出参一律 EmployeeVo） ==================== */

/** 员工出参 VO（无账号字段、无证件号原文，仅掩码） */
export interface HrmEmployeeVo {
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
export interface HrmEmployeeQuery extends PageDomain {
  employeeNo?: string
  employeeName?: string
  personCategory?: string
  employeeStatus?: string
}

/** 员工新增/修改入参（工号由服务端按 personCategory 取号） */
export interface HrmEmployeeSaveDTO {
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

/* ==================== 员工扩展信息（hr_employee_extension，一员工至多一行） ==================== */

/** 员工扩展信息（GET 不存在时 data 为 null） */
export interface HrmExtension {
  id: string
  companyId?: string
  employeeId: string
  educationLevel: string | null
  graduateSchool: string | null
  major: string | null
  address: string | null
  emergencyContact: string | null
  emergencyPhone: string | null
  /** 银行账号（V1 原样存储，列名沿用加密升级点） */
  bankAccountEncrypted: string | null
  bankName: string | null
  remark?: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 员工扩展信息保存入参（按 employeeId upsert） */
export interface HrmExtensionSaveDTO {
  employeeId: string
  educationLevel?: string | null
  graduateSchool?: string | null
  major?: string | null
  address?: string | null
  emergencyContact?: string | null
  emergencyPhone?: string | null
  bankAccountEncrypted?: string | null
  bankName?: string | null
  remark?: string | null
}

/* ==================== 用工关系（hr_employment） ==================== */

export interface HrmEmployment {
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
export interface HrmEmploymentQuery extends PageDomain {
  employeeId?: string
  employmentType?: string
  sourceType?: string
  settlementPartyType?: string
  employmentStatus?: string
}

/** 用工关系新增/修改入参 */
export interface HrmEmploymentSaveDTO {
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
export interface HrmEmploymentEndDTO {
  employmentId: string
  /** 结束日期（不含），必须晚于开始日期 */
  endDate: string
  reason?: string | null
}

/* ==================== 组织任职（hr_employee_assignment，只读查询面） ==================== */

export interface HrmAssignment {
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
export interface HrmAssignmentQuery extends PageDomain {
  employeeId?: string
  employmentId?: string
  orgId?: string
  positionId?: string
  assignmentType?: string
  assignmentStatus?: string
}

/* ==================== 人事异动（hr_employee_change，审批/执行双轨） ==================== */

export interface HrmChange {
  id: string
  companyId?: string
  changeNo: string
  employeeId: string
  employmentId: string | null
  /** TRANSFER/PROMOTION/DEMOTION/TERMINATION/OTHER */
  changeType: string
  effectiveDate: string
  reason: string | null
  beforeSnapshot: string | null
  /** 目标快照 JSON 文本（任职异动须含 assignment 节点） */
  afterSnapshot: string | null
  /** DRAFT/PENDING/APPROVED/REJECTED */
  approvalStatus: string
  approvedBy: string | null
  approvedTime: string | null
  /** PENDING/SUCCESS/FAILED */
  executeStatus: string
  executeRemark: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 人事异动分页查询参数 */
export interface HrmChangeQuery extends PageDomain {
  employeeId?: string
  changeType?: string
  approvalStatus?: string
  executeStatus?: string
}

/** 人事异动新增入参（create 落 DRAFT + PENDING，审批/执行走专用 PUT 路由） */
export interface HrmChangeSaveDTO {
  employeeId: string
  employmentId?: string | null
  changeType: string
  effectiveDate: string
  reason?: string | null
  afterSnapshot?: string | null
}

/* ==================== 劳动合同（hr_employee_contract） ==================== */

export interface HrmContract {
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
export interface HrmContractQuery extends PageDomain {
  employeeId?: string
  employmentId?: string
  contractNo?: string
  contractType?: string
  contractStatus?: string
}

/** 劳动合同新增入参 */
export interface HrmContractSaveDTO {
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
export interface HrmContractUpdateDTO {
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

/* ==================== 员工附件（hr_employee_attachment，仅元数据） ==================== */

/** 员工附件（remove 为物理删除） */
export interface HrmAttachment {
  id: string
  companyId?: string
  employeeId: string
  employmentId: string | null
  attachmentType: string
  fileName: string
  filePath: string
  fileSize: number | null
  fileExtension: string | null
  fileHash: string | null
  securityLevel: string | null
  uploadBy: string | null
  uploadTime: string | null
  remark: string | null
}

/** 员工附件分页查询参数 */
export interface HrmAttachmentQuery extends PageDomain {
  employeeId?: string
  employmentId?: string
  attachmentType?: string
  securityLevel?: string
}

/** 员工附件登记入参（上传走系统通用上传，本接口只登记元数据） */
export interface HrmAttachmentSaveDTO {
  employeeId: string
  employmentId?: string | null
  attachmentType: string
  fileName: string
  filePath: string
  fileSize?: number | null
  fileExtension?: string | null
  fileHash?: string | null
  securityLevel?: string | null
  remark?: string | null
}

/** 员工附件修改入参（仅文件名/密级/备注可改） */
export interface HrmAttachmentUpdateDTO {
  id: string
  fileName?: string | null
  securityLevel?: string | null
  remark?: string | null
}

/* ==================== 员工技能（hr_employee_skill，核验结果服务端盖章） ==================== */

export interface HrmSkill {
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
export interface HrmSkillQuery extends PageDomain {
  employeeId?: string
  skillCode?: string
  skillName?: string
  verificationStatus?: string
  skillStatus?: string
}

/** 员工技能新增入参 */
export interface HrmSkillSaveDTO {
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
export interface HrmSkillUpdateDTO {
  id: string
  skillName?: string | null
  skillLevel?: string | null
  certificateNo?: string | null
  issueDate?: string | null
  expiryDate?: string | null
  skillStatus?: string | null
}

/* ==================== 班组派工（hr_employee_team_assignment） ==================== */

export interface HrmTeamAssignment {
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
export interface HrmTeamAssignmentQuery extends PageDomain {
  employeeId?: string
  employmentId?: string
  productionTeamId?: string
  assignmentStatus?: string
}

/** 班组派工新增入参 */
export interface HrmTeamAssignmentSaveDTO {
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
export interface HrmTeamAssignmentUpdateDTO {
  id: string
  productionTeamId?: string | null
  startDate?: string | null
  endDate?: string | null
  assignmentStatus?: string | null
}

/* ==================== 分类工号序列（hr_employee_no_sequence） ==================== */

/** 工号序列（currentValue 不开放编辑，只能由取号推进） */
export interface HrmNoSequence {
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
export interface HrmNoSequenceQuery extends PageDomain {
  numberType?: string
  status?: string
}

/** 工号序列修改入参（稀疏补丁：仅改前缀/宽度/状态） */
export interface HrmNoSequenceUpdateDTO {
  id: string
  numberPrefix: string
  numberWidth: number
  status?: string | null
}

/* ==================== 职级（hr_job_level） ==================== */

export interface HrmJobLevel {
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
export interface HrmJobLevelQuery extends PageDomain {
  levelCode?: string
  levelName?: string
  status?: string
}

/** 职级新增/修改入参 */
export interface HrmJobLevelSaveDTO {
  id?: string
  levelCode: string
  levelName: string
  levelRank?: number | null
  status?: string | null
  remark?: string | null
}

/* ==================== 岗位（hr_position） ==================== */

export interface HrmPosition {
  id: string
  companyId?: string
  /** 岗位编码（修改时服务端沿用原值） */
  positionCode: string
  positionName: string
  positionCategory: string | null
  jobLevelId: string | null
  parentPositionId: string | null
  description: string | null
  qualificationRequired: number | null
  /** ACTIVE/INACTIVE */
  status: string
  remark: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 岗位分页查询参数 */
export interface HrmPositionQuery extends PageDomain {
  positionCode?: string
  positionName?: string
  positionCategory?: string
  jobLevelId?: string
  status?: string
}

/** 岗位新增/修改入参 */
export interface HrmPositionSaveDTO {
  id?: string
  positionCode: string
  positionName: string
  positionCategory?: string | null
  jobLevelId?: string | null
  parentPositionId?: string | null
  description?: string | null
  qualificationRequired?: number | null
  status?: string | null
  remark?: string | null
}

/* ==================== 组织岗位编制（hr_org_position） ==================== */

export interface HrmOrgPosition {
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
export interface HrmOrgPositionQuery extends PageDomain {
  orgId?: string
  positionId?: string
  status?: string
}

/** 组织编制新增/修改入参（org/position/effectiveStart 修改时冻结） */
export interface HrmOrgPositionSaveDTO {
  id?: string
  orgId: string
  positionId: string
  approvedHeadcount?: number | null
  warningHeadcount?: number | null
  effectiveStart: string
  effectiveEnd?: string | null
  status?: string | null
}
