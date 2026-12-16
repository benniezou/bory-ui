/**
 * HRM 人事模块类型入口（组织/员工/用工/任职/异动/合同/附件/技能/班组派工/工号序列/职级/岗位/编制）
 *
 * 按域拆分后由本入口统一再导出，既有 `@/types/api/hrm` 引用保持不变。
 */
export * from './organization/organization'
export * from './person/employee'
export * from './person/extension'
export * from './person/employment'
export * from './person/assignment'
export * from './person/change'
export * from './person/contract'
export * from './person/attachment'
export * from './person/skill'
export * from './person/teamAssignment'
export * from './person/noSequence'
export * from './position/jobLevel'
export * from './position/position'
export * from './position/orgPosition'
