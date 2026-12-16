import type { PageDomain } from '../common'

/** 检验任务（表 qm_inspection_task） */
export interface InspectionTask {
  id?: string
  taskNo?: string
  /** 字典 qms_inspection_type：IQC/FAI/IPQC/OPQC/FQC/OQC */
  inspectionType?: string
  sourceType?: string
  sourceId?: string
  sourceLineId?: string
  sourceNoSnapshot?: string
  companyId?: string
  siteId?: string
  materialId?: string
  materialCodeSnapshot?: string
  materialNameSnapshot?: string
  supplierId?: string
  productionOrderId?: string
  productionOperationId?: string
  equipmentId?: string
  warehouseId?: string
  locationId?: string
  batchNo?: string
  lotQty?: number
  inspectionPlanId?: string
  /** 字典 qms_priority */
  priority?: string
  /** 字典 qms_task_status */
  taskStatus?: string
  plannedAt?: string
  dueAt?: string
  assignedTo?: string
  assignedAt?: string
  autoHoldOnFail?: number
  latestOrderId?: string
  completedAt?: string
  cancelReason?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
}

/** 检验任务明细项快照（表 qm_inspection_task_item） */
export interface InspectionTaskItem {
  id?: string
  taskId?: string
  planItemId?: string
  inspectionItemId?: string
  itemCodeSnapshot?: string
  itemNameSnapshot?: string
  /** 字典 qms_data_type */
  dataType?: string
  /** 字典 qms_judgement_type */
  judgementType?: string
  standardText?: string
  targetValue?: number
  lowerLimit?: number
  upperLimit?: number
  toleranceMinus?: number
  tolerancePlus?: number
  optionValuesJson?: string
  unitCode?: string
  inspectionMethod?: string
  samplingPlanId?: string
  samplingRuleId?: string
  samplingModeSnapshot?: string
  sampleQty?: number
  acceptQty?: number
  rejectQty?: number
  samplingSnapshotJson?: string
  requiredFlag?: number
  allowNa?: number
  sortNo?: number
  createdAt?: string
}

/** 检验执行单（表 qm_inspection_order） */
export interface InspectionOrder {
  id?: string
  inspectionNo?: string
  taskId?: string
  attemptNo?: number
  reinspectionOfOrderId?: string
  /** 字典 qms_order_status */
  orderStatus?: string
  /** 字典 qms_overall_result */
  overallResult?: string
  inspectedQty?: number
  sampledQty?: number
  passQty?: number
  failQty?: number
  inspectorId?: string
  inspectedAt?: string
  submittedAt?: string
  confirmedBy?: string
  confirmedAt?: string
  conclusion?: string
  reinspectionReason?: string
  createdAt?: string
  updatedAt?: string
}

/** 检验实测结果（表 qm_inspection_result） */
export interface InspectionResult {
  id?: string
  inspectionOrderId?: string
  taskItemId?: string
  sampleNo?: number
  resultNumeric?: number
  resultText?: string
  resultOption?: string
  resultBoolean?: number
  /** 字典 qms_item_judgement */
  judgement?: string
  measuredBy?: string
  measuredAt?: string
  equipmentId?: string
  calibrationRecordId?: string
  remark?: string
  createdAt?: string
}

/** 检验缺陷登记（表 qm_inspection_defect） */
export interface InspectionDefect {
  id?: string
  inspectionOrderId?: string
  taskItemId?: string
  inspectionResultId?: string
  defectCodeId?: string
  defectCodeSnapshot?: string
  defectNameSnapshot?: string
  defectLevel?: string
  defectQty?: number
  description?: string
  createdBy?: string
  createdAt?: string
}

/** 不合格品单（表 qm_nonconformance） */
export interface Nonconformance {
  id?: string
  ncrNo?: string
  sourceType?: string
  sourceTaskId?: string
  sourceOrderId?: string
  companyId?: string
  siteId?: string
  materialId?: string
  materialCodeSnapshot?: string
  materialNameSnapshot?: string
  supplierId?: string
  productionOrderId?: string
  batchNo?: string
  affectedQty?: number
  defectQty?: number
  /** 字典 qms_defect_level */
  defectLevel?: string
  defectDescription?: string
  rootCauseCategory?: string
  responsibleType?: string
  responsibleId?: string
  holdRequired?: number
  /** 字典 qms_ncr_status */
  ncrStatus?: string
  reportedBy?: string
  reportedAt?: string
  closedBy?: string
  closedAt?: string
  createdAt?: string
  updatedAt?: string
}

/** 不合格处置决定（表 qm_nonconformance_disposition） */
export interface Disposition {
  id?: string
  ncrId?: string
  /** 字典 qms_disposition_type */
  dispositionType?: string
  dispositionQty?: number
  decisionReason?: string
  /** 字典 qms_disposition_status */
  decisionStatus?: string
  requestedBy?: string
  requestedAt?: string
  approvedBy?: string
  approvedAt?: string
  approvalRemark?: string
  createdAt?: string
  updatedAt?: string
}

/** 不合格处置执行（表 qm_nonconformance_action） */
export interface DispositionAction {
  id?: string
  dispositionId?: string
  actionNo?: string
  /** 字典 qms_ncr_action_status */
  actionStatus?: string
  handledQty?: number
  goodQty?: number
  badQty?: number
  relatedReworkOrderId?: string
  relatedReturnDocId?: string
  relatedScrapDocId?: string
  verificationOrderId?: string
  actionResult?: string
  handledBy?: string
  handledAt?: string
  createdAt?: string
  updatedAt?: string
}

/** 质量冻结（表 qm_quality_hold） */
export interface QualityHold {
  id?: string
  holdNo?: string
  ncrId?: string
  /** 字典 qms_hold_scope */
  holdScope?: string
  /** 字典 qms_inventory_ref_type */
  inventoryRefType?: string
  inventoryRefId?: string
  materialId?: string
  batchNo?: string
  warehouseId?: string
  locationId?: string
  holdQty?: number
  releasedQty?: number
  /** 字典 qms_hold_status */
  holdStatus?: string
  holdReason?: string
  heldBy?: string
  heldAt?: string
  lastReleaseBy?: string
  lastReleaseAt?: string
  createdAt?: string
  updatedAt?: string
}

/** 冻结事件（表 qm_quality_hold_event） */
export interface HoldEvent {
  id?: string
  holdId?: string
  eventNo?: string
  /** 字典 qms_hold_event_type */
  eventType?: string
  eventQty?: number
  beforeHeldQty?: number
  afterHeldQty?: number
  reason?: string
  operatorId?: string
  authorizedBy?: string
  authorizedAt?: string
  sourceEventKey?: string
  createdAt?: string
}

/** CAPA（表 qm_capa） */
export interface Capa {
  id?: string
  capaNo?: string
  /** 字典 qms_capa_type */
  capaType?: string
  /** 字典 qms_capa_source */
  sourceType?: string
  sourceId?: string
  ncrId?: string
  title?: string
  problemDescription?: string
  /** 字典 qms_root_cause_method */
  rootCauseMethod?: string
  rootCauseDescription?: string
  responsibleDeptId?: string
  ownerId?: string
  /** 字典 qms_priority */
  priority?: string
  /** 字典 qms_capa_status */
  capaStatus?: string
  targetDate?: string
  closedAt?: string
  closedBy?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
}

/** CAPA 措施（表 qm_capa_action） */
export interface CapaAction {
  id?: string
  capaId?: string
  /** 字典 qms_capa_action_type */
  actionType?: string
  actionDescription?: string
  ownerId?: string
  plannedDate?: string
  actualCompletedAt?: string
  /** 字典 qms_capa_action_status */
  actionStatus?: string
  completionEvidence?: string
  createdBy?: string
  createdAt?: string
  updatedAt?: string
}

/** CAPA 验证（表 qm_capa_verification） */
export interface CapaVerification {
  id?: string
  capaId?: string
  verificationNo?: string
  verificationMethod?: string
  verificationCriteria?: string
  /** 字典 qms_verify_result */
  verificationResult?: string
  verificationComment?: string
  verifiedBy?: string
  verifiedAt?: string
  nextReviewDate?: string
  createdAt?: string
}

/** 检验项目主数据（表 qm_inspection_item） */
export interface QualityInspectionItem {
  id?: string
  itemCode?: string
  itemName?: string
  itemCategory?: string
  /** 字典 qms_data_type */
  dataType?: string
  defaultMethod?: string
  defaultUnit?: string
  description?: string
  enabled?: number
  sortNo?: number
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
}

/** 缺陷代码主数据（表 qm_defect_code） */
export interface DefectCode {
  id?: string
  defectCode?: string
  defectName?: string
  defectCategory?: string
  /** 字典 qms_defect_level */
  defectLevel?: string
  description?: string
  enabled?: number
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
}

/** 抽样方案（表 qm_sampling_plan） */
export interface SamplingPlan {
  id?: string
  samplingCode?: string
  samplingName?: string
  versionNo?: number
  samplingBasis?: string
  description?: string
  /** 字典 qms_v? 方案状态：DRAFT/PUBLISHED/OBSOLETE */
  status?: string
  effectiveFrom?: string
  effectiveTo?: string
  publishedBy?: string
  publishedAt?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
}

/** 抽样规则（表 qm_sampling_rule） */
export interface SamplingRule {
  id?: string
  samplingPlanId?: string
  ruleNo?: string
  lotQtyMin?: number
  lotQtyMax?: number
  /** 字典 qms_sampling_mode：FULL/FIXED/PERCENT */
  sampleSizeMode?: string
  sampleSizeValue?: number
  minSampleQty?: number
  maxSampleQty?: number
  acceptQty?: number
  rejectQty?: number
  aqlLevel?: string
  ruleRemark?: string
  sortNo?: number
  createdBy?: string
  createdAt?: string
}

/** 检验方案（表 qm_inspection_plan） */
export interface InspectionPlan {
  id?: string
  planCode?: string
  planName?: string
  versionNo?: number
  /** 字典 qms_inspection_type */
  inspectionType?: string
  /** 字典 qms_trigger_mode */
  triggerMode?: string
  description?: string
  /** 字典 qms_plan_status */
  status?: string
  effectiveFrom?: string
  effectiveTo?: string
  publishedBy?: string
  publishedAt?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
}

/** 检验方案项目（表 qm_inspection_plan_item） */
export interface InspectionPlanItem {
  id?: string
  planId?: string
  inspectionItemId?: string
  itemCodeSnapshot?: string
  itemNameSnapshot?: string
  dataType?: string
  judgementType?: string
  standardText?: string
  targetValue?: number
  lowerLimit?: number
  upperLimit?: number
  toleranceMinus?: number
  tolerancePlus?: number
  optionValuesJson?: string
  unitCode?: string
  inspectionMethod?: string
  instrumentRequired?: number
  samplingPlanId?: string
  requiredFlag?: number
  allowNa?: number
  sortNo?: number
  createdBy?: string
  createdAt?: string
}

/** 检验方案适用范围（表 qm_inspection_plan_scope） */
export interface InspectionPlanScope {
  id?: string
  planId?: string
  /** 字典 qms_scope_type */
  scopeType?: string
  scopeRefId?: string
  priorityNo?: number
  createdAt?: string
}

/** 质量追溯关系（表 qm_quality_trace_link） */
export interface TraceLink {
  id?: string
  /** 字典 qms_trace_link_type */
  linkType?: string
  fromBusinessType?: string
  fromBusinessId?: string
  toBusinessType?: string
  toBusinessId?: string
  materialId?: string
  batchNo?: string
  relationQty?: number
  createdAt?: string
}

/** ============ 查询参数 ============ */

export interface TaskQueryParams extends PageDomain {
  taskNo?: string
  inspectionType?: string
  taskStatus?: string
  materialCodeSnapshot?: string
  batchNo?: string
  priority?: string
  assignedTo?: string
}

export interface OrderQueryParams extends PageDomain {
  inspectionNo?: string
  taskId?: string
  orderStatus?: string
  overallResult?: string
}

export interface NcrQueryParams extends PageDomain {
  ncrNo?: string
  ncrStatus?: string
  materialCodeSnapshot?: string
  batchNo?: string
  sourceType?: string
  defectLevel?: string
}

export interface HoldQueryParams extends PageDomain {
  holdNo?: string
  ncrId?: string
  holdStatus?: string
  materialId?: string
  batchNo?: string
}

export interface CapaQueryParams extends PageDomain {
  capaNo?: string
  capaStatus?: string
  capaType?: string
  priority?: string
}

export interface ItemQueryParams extends PageDomain {
  itemCode?: string
  itemName?: string
  itemCategory?: string
  enabled?: number
}

export interface DefectQueryParams extends PageDomain {
  defectCode?: string
  defectName?: string
  defectCategory?: string
  enabled?: number
}

export interface SamplingQueryParams extends PageDomain {
  samplingCode?: string
  samplingName?: string
  status?: string
}

export interface PlanQueryParams extends PageDomain {
  planCode?: string
  planName?: string
  inspectionType?: string
  status?: string
}

/** ============ DTO ============ */

export interface TaskCreateDTO {
  inspectionType: string
  sourceType?: string
  sourceId?: string
  sourceLineId?: string
  sourceNoSnapshot?: string
  companyId?: string
  siteId?: string
  materialId?: string
  materialCodeSnapshot?: string
  materialNameSnapshot?: string
  supplierId?: string
  productionOrderId?: string
  productionOperationId?: string
  equipmentId?: string
  warehouseId?: string
  locationId?: string
  batchNo?: string
  lotQty: number
  planId?: string
  priority?: string
  plannedAt?: string
  dueAt?: string
  assignedTo?: string
  autoHoldOnFail?: boolean
}

export interface ResultEntry {
  taskItemId: string
  sampleNo: number
  resultNumeric?: number | null
  resultText?: string
  resultOption?: string
  resultBoolean?: number | null
  judgement?: string
  remark?: string
  equipmentId?: string
  calibrationRecordId?: string
}

export interface ResultSaveDTO {
  orderId: string
  results: ResultEntry[]
}

export interface DefectEntryDTO {
  orderId: string
  taskItemId?: string
  inspectionResultId?: string
  defectCodeId: string
  defectQty: number
  description?: string
}

export interface OrderSubmitDTO {
  inspectedQty?: number
  passQty?: number
  failQty?: number
  conclusion?: string
}

export interface OrderConfirmDTO {
  result: string
  conclusion?: string
}

export interface ReinspectDTO {
  taskId: string
  reason: string
}

export interface NcrCreateDTO {
  sourceType: string
  materialId?: string
  materialCodeSnapshot?: string
  materialNameSnapshot?: string
  supplierId?: string
  productionOrderId?: string
  batchNo?: string
  affectedQty: number
  defectQty: number
  defectLevel: string
  defectDescription: string
  rootCauseCategory?: string
  responsibleType?: string
  responsibleId?: string
  holdRequired?: boolean
  holdScope?: string
  inventoryRefType?: string
  inventoryRefId?: string
  warehouseId?: string
  locationId?: string
  holdQty?: number
}

export interface DispositionCreateDTO {
  dispositionType: string
  dispositionQty: number
  decisionReason?: string
}

export interface DispositionApproveDTO {
  dispositionId: string
  approved: boolean
  remark?: string
}

export interface ActionCompleteDTO {
  actionId: string
  handledQty: number
  goodQty: number
  badQty: number
  actionResult?: string
  verificationOrderId?: string
  needVerify?: boolean
}

export interface HoldCreateDTO {
  ncrId?: string
  holdScope: string
  inventoryRefType: string
  inventoryRefId?: string
  materialId?: string
  batchNo?: string
  warehouseId?: string
  locationId?: string
  holdQty: number
  holdReason: string
}

export interface HoldReleaseDTO {
  releaseQty: number
  reason: string
}

export interface CapaCreateDTO {
  capaType: string
  sourceType: string
  sourceId?: string
  ncrId?: string
  title: string
  problemDescription: string
  responsibleDeptId?: string
  ownerId?: string
  priority?: string
  targetDate?: string
}

export interface CapaActionDTO {
  capaId: string
  actionType: string
  actionDescription: string
  ownerId?: string
  plannedDate?: string
}

export interface CapaActionCompleteDTO {
  capaActionId: string
  completionEvidence: string
}

export interface CapaVerifyDTO {
  verificationMethod: string
  verificationCriteria: string
  verificationResult: string
  verificationComment?: string
  nextReviewDate?: string
}

export interface SamplingSaveDTO {
  plan: SamplingPlan
  rules: SamplingRule[]
}

export interface PlanSaveDTO {
  plan: InspectionPlan
  scopes: InspectionPlanScope[]
  items: InspectionPlanItem[]
}

/** ============ 详情/看板聚合 ============ */

export interface TaskDetail {
  task: InspectionTask
  items: InspectionTaskItem[]
  orders: InspectionOrder[]
}

export interface OrderDetail {
  order: InspectionOrder
  task: InspectionTask
  items: InspectionTaskItem[]
  results: InspectionResult[]
  defects: InspectionDefect[]
}

export interface NcrDetail {
  ncr: Nonconformance
  dispositions: Disposition[]
  actions: DispositionAction[]
  holds: QualityHold[]
}

export interface HoldDetail {
  hold: QualityHold
  ncr?: Nonconformance
  events: HoldEvent[]
}

export interface CapaDetail {
  capa: Capa
  actions: CapaAction[]
  verifications: CapaVerification[]
}

export interface SamplingDetail {
  plan: SamplingPlan
  rules: SamplingRule[]
}

export interface PlanDetail {
  plan: InspectionPlan
  scopes: InspectionPlanScope[]
  items: InspectionPlanItem[]
}

export interface SamplingPreview {
  ruleId: string
  ruleNo: string
  samplingMode: string
  sampleQty: number
  acceptQty: number
  rejectQty: number
}

export interface BatchTraceResult {
  batchNo: string
  links: TraceLink[]
  tasks: InspectionTask[]
  ncrs: Nonconformance[]
  holds: QualityHold[]
}

export interface BusinessTraceResult {
  businessType: string
  businessId: string
  links: TraceLink[]
  ncr?: Nonconformance
  holds?: QualityHold[]
}

export interface WorkbenchOverview {
  pendingTaskCount: number
  inProgressTaskCount: number
  completedTodayCount: number
  openNcrCount: number
  totalNcrCount: number
  activeHoldCount: number
  activeCapaCount: number
  urgentTasks: InspectionTask[]
  recentNcrs: Nonconformance[]
}

/** 下拉选项（检验项目/缺陷代码/方案/规则） */
export interface Option {
  id: string
  code?: string
  name?: string
}
