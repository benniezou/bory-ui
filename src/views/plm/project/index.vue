<script setup lang="ts" name="Project">
/**
 * 项目档案（项目聚合页：列表 + 详情抽屉多页签）
 *
 * - 列表支持项目编号/名称、状态、优先级、负责人查询与「我的项目」切换（/my 端点）
 * - 项目编号由编码中心发号；编辑必须回传 version（服务端乐观锁）
 * - 状态动作与后端状态机对齐：DRAFT→SUBMIT/CANCEL，ACTIVE→PAUSE/CANCEL，ON_HOLD→RESUME/CANCEL
 * - 详情抽屉懒加载：概览（统计卡 + 状态履历）、阶段（含评审履历）、里程碑、成员、预算摘要
 * - 阶段/里程碑/成员/评审写操作统一使用 pm:project:edit（与后端 @PreAuthorize 一致）
 * - 预算页签只读，完整维护跳转预算中心；快捷入口按 projectId 跳转各业务页
 */
import { ElMessageBox } from 'element-plus'
import type { Project, ProjectOverview, ProjectQuery, ProjectStatusLog } from '@/types/api/plm/project'
import type {
  ProjectGateReview,
  ProjectGateReviewSaveForm,
  ProjectMilestone,
  ProjectMilestoneSaveForm,
  ProjectMilestoneStatusForm,
  ProjectPhase,
  ProjectPhaseGateForm,
  ProjectPhaseSaveForm,
  ProjectMember,
  ProjectMemberSaveForm,
} from '@/types/api/plm/phase'
import type { ProjectBudget } from '@/types/api/plm/budget'
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { User } from '@/types/api/system/access/user'
import type { Customer } from '@/types/api/erp/customer/info'
import {
  addProject,
  changeProjectStatus,
  delProject,
  getProject,
  getProjectOverview,
  getProjectStatusLog,
  listMyProject,
  listProject,
  updateProject,
} from '@/api/plm/project'
import {
  addPhase,
  completePhase,
  delPhase,
  listProjectPhases,
  startPhase,
  updatePhase,
  updatePhaseGate,
} from '@/api/plm/phase'
import { addMilestone, changeMilestoneStatus, delMilestone, listProjectMilestones, updateMilestone } from '@/api/plm/milestone'
import { addMember, leaveMember, listProjectMembers, updateMember } from '@/api/plm/member'
import { listPhaseGateReviews, listProjectGateReviews, submitGateReview } from '@/api/plm/gate'
import { listBudget } from '@/api/plm/budget'
import { listUser } from '@/api/system/access/user'
import { listMaterialOptions } from '@/api/plm/material/info'

const { proxy } = getCurrentInstance() as any
const router = useRouter()
const route = useRoute()

const {
  erp_pm_project_status,
  erp_pm_priority,
  erp_pm_project_source,
  erp_pm_closure_status,
  erp_pm_phase_status,
  erp_pm_gate_result,
  erp_pm_gate_review_type,
  erp_pm_milestone_status,
  erp_pm_project_member_role,
  erp_pm_project_member_status,
  erp_pm_budget_status,
  erp_pm_status_action,
} = useDict(
  'erp_pm_project_status',
  'erp_pm_priority',
  'erp_pm_project_source',
  'erp_pm_closure_status',
  'erp_pm_phase_status',
  'erp_pm_gate_result',
  'erp_pm_gate_review_type',
  'erp_pm_milestone_status',
  'erp_pm_project_member_role',
  'erp_pm_project_member_status',
  'erp_pm_budget_status',
  'erp_pm_status_action',
)

/* ==================== 通用展示辅助 ==================== */

function dictLabel(options: any, value?: string): string {
  if (!value) return '-'
  const hit = (options || []).find((item: any) => item.value === value)
  return hit?.label || value
}

function money(value?: number | null, scale = 2): string {
  return value == null ? '-' : Number(value).toFixed(scale)
}

function yesNo(value?: number): string {
  return value === 1 ? '是' : '否'
}

function dateRangeText(start?: string, end?: string): string {
  return `${start || '-'} ~ ${end || '-'}`
}

function projectStatusLabel(value?: string): string {
  return dictLabel(erp_pm_project_status.value, value)
}

function statusActionLabel(value?: string): string {
  return dictLabel(erp_pm_status_action.value, value)
}

function closureStatusLabel(value?: string): string {
  return dictLabel(erp_pm_closure_status.value, value)
}

const currencyOptions = ['CNY', 'USD', 'EUR', 'HKD', 'JPY', 'GBP'].map((value) => ({ label: value, value }))

/* ==================== 用户选项（负责人/成员） ==================== */

const userOptions = ref<User[]>([])
const userSelectOptions = computed(() => userOptions.value.filter((item: User) => item.userId != null))

function loadUsers() {
  listUser({ pageNum: 1, pageSize: 200, status: '0' }).then((res) => {
    userOptions.value = res.rows || []
  })
}

function userLabel(userId?: number | string): string {
  if (userId == null || userId === '') return '-'
  const hit = userOptions.value.find((item: User) => String(item.userId) === String(userId))
  return hit?.cnName || hit?.userName || String(userId)
}

/* ==================== 列表查询 ==================== */

const loading = ref(false)
const showSearch = ref(true)
const list = ref<Project[]>([])
const total = ref(0)
const myOnly = ref(false)

const query = reactive<ProjectQuery>({
  pageNum: 1,
  pageSize: 10,
  projectNo: undefined,
  projectName: undefined,
  status: undefined,
  priority: undefined,
  ownerUserId: undefined,
})

function getList() {
  loading.value = true
  const request = myOnly.value ? listMyProject : listProject
  request({ ...query })
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  myOnly.value = false
  proxy?.resetForm('queryRef')
  handleQuery()
}

function handleExport() {
  proxy?.download('pm/project/export', { ...query }, '项目列表.xlsx')
}

/* ==================== 状态动作（对齐后端状态机） ==================== */

interface ProjectStatusAction {
  label: string
  value: string
  needReason?: boolean
}

function statusActions(status?: string): ProjectStatusAction[] {
  switch (status) {
    case 'DRAFT':
      return [
        { label: '启动项目', value: 'SUBMIT' },
        { label: '取消项目', value: 'CANCEL', needReason: true },
      ]
    case 'ACTIVE':
      return [
        { label: '暂停项目', value: 'PAUSE', needReason: true },
        { label: '取消项目', value: 'CANCEL', needReason: true },
      ]
    case 'ON_HOLD':
      return [
        { label: '恢复项目', value: 'RESUME' },
        { label: '取消项目', value: 'CANCEL', needReason: true },
      ]
    default:
      return []
  }
}

function doStatusChange(row: Project, action: string, reason?: string) {
  changeProjectStatus(row.id!, { action, reason }).then(() => {
    proxy?.$modal.msgSuccess('项目状态已更新')
    getList()
    if (detailVisible.value && detailProject.value.id === row.id) {
      loadDetail(row.id!)
    }
  })
}

function handleStatusCommand(row: Project, command: string) {
  const action = statusActions(row.status).find((item) => item.value === command)
  if (!action) return
  if (action.needReason) {
    ElMessageBox.prompt(`请输入${action.label}原因`, `${action.label} - ${row.projectNo || row.projectName || ''}`, {
      inputType: 'textarea',
      inputPlaceholder: '原因将写入项目状态履历',
      inputValidator: (value: string) => (value && value.trim() ? true : '原因不能为空'),
    })
      .then(({ value }: { value: string }) => doStatusChange(row, action.value, value.trim()))
      .catch(() => {})
  } else {
    proxy?.$modal
      .confirm(`确认${action.label}「${row.projectName || row.projectNo}」吗？`)
      .then(() => doStatusChange(row, action.value))
      .catch(() => {})
  }
}

function canEditProject(row: Project): boolean {
  return row.status !== 'CLOSED' && row.status !== 'CANCELLED'
}

/** 后端仅允许草稿（服务端还会校验下游数据）；已取消保留入口以便统一提示 */
function canDeleteProject(row: Project): boolean {
  return row.status === 'DRAFT' || row.status === 'CANCELLED'
}

function handleDelete(row: Project) {
  proxy?.$modal
    .confirm(`是否确认删除项目「${row.projectName || row.projectNo}」？仅草稿且无下游数据可删除。`)
    .then(() => delProject(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('项目已删除')
      getList()
    })
    .catch(() => {})
}

/* ==================== 新建/编辑项目弹窗 ==================== */

const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const formMode = ref<'add' | 'edit'>('add')
const planRange = ref<string[]>([])

const form = reactive<Project>({})

const formRules = {
  projectName: [{ required: true, message: '项目名称不能为空', trigger: 'blur' }],
  customerId: [{ required: true, message: '请选择客户', trigger: 'change' }],
}

/** 产品物料选项（来自物料主档，远程搜索，编辑回显时补充快照项） */
const productOptions = ref<MaterialOption[]>([])
const productLoading = ref(false)
const productLoaded = ref(false)
let productSeq = 0

function ensureProductOption() {
  if (!form.productId) return
  if (productOptions.value.some((item: MaterialOption) => item.id === form.productId)) return
  productOptions.value.unshift({ id: form.productId, materialCode: form.productCode, materialName: form.productName })
}

function searchProducts(keyword?: string) {
  const text = keyword?.trim()
  const seq = ++productSeq
  productLoading.value = true
  const request = text
    ? [listMaterialOptions({ materialCode: text }), listMaterialOptions({ materialName: text })]
    : [listMaterialOptions()]
  Promise.all(request)
    .then((results) => {
      if (seq !== productSeq) return
      const map = new Map<string, MaterialOption>()
      results.forEach((res) => {
        ;(res.data || []).forEach((item) => {
          if (item.id) map.set(item.id, item)
        })
      })
      productOptions.value = Array.from(map.values())
      productLoaded.value = true
      ensureProductOption()
    })
    .catch(() => {
      if (seq === productSeq) productOptions.value = []
    })
    .finally(() => {
      if (seq === productSeq) productLoading.value = false
    })
}

function handleCustomerChange(customer?: Customer) {
  form.customerCode = customer?.customerCode
  form.customerName = customer?.customerName
}

function handleProductChange(productId?: string) {
  const hit = productOptions.value.find((item: MaterialOption) => item.id === productId)
  form.productCode = hit?.materialCode
  form.productName = hit?.materialName
}

function resetProjectForm() {
  Object.assign(form, {
    id: undefined,
    projectNo: undefined,
    projectName: '',
    projectSource: undefined,
    customerId: undefined,
    customerCode: undefined,
    customerName: undefined,
    productId: undefined,
    productCode: undefined,
    productName: undefined,
    ownerUserId: undefined,
    priority: undefined,
    status: undefined,
    baseCurrency: 'CNY',
    planStartDate: undefined,
    planEndDate: undefined,
    description: '',
    version: undefined,
  })
  planRange.value = []
}

function openForm(row?: Project) {
  resetProjectForm()
  formMode.value = row?.id ? 'edit' : 'add'
  if (row) {
    Object.assign(form, {
      id: row.id,
      projectNo: row.projectNo,
      projectName: row.projectName || '',
      projectSource: row.projectSource,
      customerId: row.customerId,
      customerCode: row.customerCode,
      customerName: row.customerName,
      productId: row.productId,
      productCode: row.productCode,
      productName: row.productName,
      ownerUserId: row.ownerUserId,
      priority: row.priority,
      status: row.status,
      baseCurrency: row.baseCurrency || 'CNY',
      planStartDate: row.planStartDate,
      planEndDate: row.planEndDate,
      description: row.description || '',
      version: row.version,
    })
    planRange.value = row.planStartDate && row.planEndDate ? [row.planStartDate, row.planEndDate] : []
  }
  ensureProductOption()
  if (!productLoaded.value) searchProducts()
  formVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      form.planStartDate = planRange.value?.[0] || undefined
      form.planEndDate = planRange.value?.[1] || undefined
      formSubmitting.value = true
      const payload: Project = { ...form }
      const request = formMode.value === 'edit' ? updateProject(payload) : addProject(payload)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(formMode.value === 'edit' ? '项目修改成功' : '项目创建成功，项目编号已由系统生成')
          formVisible.value = false
          getList()
          if (detailVisible.value && payload.id && detailProject.value.id === payload.id) {
            loadDetail(payload.id)
          }
        })
        .finally(() => {
          formSubmitting.value = false
        })
    })
}

/* ==================== 详情抽屉：基础状态 ==================== */

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailProject = ref<Project>({})
const overview = ref<ProjectOverview>({})
const statusLog = ref<ProjectStatusLog[]>([])
const activeTab = ref('overview')

const phases = ref<ProjectPhase[]>([])
const phasesLoading = ref(false)
const phaseLoaded = ref(false)
const reviews = ref<ProjectGateReview[]>([])
const reviewsLoading = ref(false)
const reviewPhaseId = ref<string>()
const milestones = ref<ProjectMilestone[]>([])
const milestonesLoading = ref(false)
const milestoneLoaded = ref(false)
const members = ref<ProjectMember[]>([])
const membersLoading = ref(false)
const memberLoaded = ref(false)
const budgets = ref<ProjectBudget[]>([])
const budgetLoading = ref(false)
const budgetLoaded = ref(false)
const budgetError = ref(false)

function resetDetailState() {
  detailProject.value = {}
  overview.value = {}
  statusLog.value = []
  phases.value = []
  phaseLoaded.value = false
  reviews.value = []
  reviewPhaseId.value = undefined
  milestones.value = []
  milestoneLoaded.value = false
  members.value = []
  memberLoaded.value = false
  budgets.value = []
  budgetLoaded.value = false
  budgetError.value = false
}

function loadDetail(projectId: string) {
  detailLoading.value = true
  Promise.all([
    getProject(projectId).then((res) => {
      detailProject.value = res.data || {}
    }),
    getProjectOverview(projectId).then((res) => {
      overview.value = res.data || {}
    }),
    getProjectStatusLog(projectId).then((res) => {
      statusLog.value = res.data || []
    }),
  ])
    .catch(() => {})
    .finally(() => {
      detailLoading.value = false
    })
}

function openDetailById(projectId?: string) {
  if (!projectId) return
  activeTab.value = 'overview'
  resetDetailState()
  detailVisible.value = true
  loadDetail(projectId)
}

function handleTabChange(name: any) {
  if (name === 'phases' && !phaseLoaded.value) loadPhases()
  if (name === 'milestones' && !milestoneLoaded.value) loadMilestones()
  if (name === 'members' && !memberLoaded.value) loadMembers()
  if (name === 'budget' && !budgetLoaded.value) loadBudget()
}

/** 概览统计卡（预算总额为空表示暂无生效预算） */
const overviewCards = computed(() => {
  const data = overview.value
  return [
    { label: '任务总数', value: String(data.taskTotal ?? 0) },
    { label: '已完成任务', value: String(data.taskCompleted ?? 0) },
    { label: '进行中任务', value: String(data.taskInProgress ?? 0) },
    { label: '阻塞任务', value: String(data.taskBlocked ?? 0) },
    { label: '成员数', value: String(data.memberCount ?? 0) },
    { label: '未关闭问题', value: String(data.openIssueCount ?? 0) },
    { label: '交付物（已交付/总数）', value: `${data.deliverableDelivered ?? 0} / ${data.deliverableTotal ?? 0}` },
    { label: '已确认成本', value: money(data.confirmedCostAmount) },
    { label: '预算总额', value: money(data.budgetTotalAmount) },
    { label: '结项状态', value: closureStatusLabel(data.closureStatus) },
  ]
})

/* ==================== 阶段 ==================== */

function loadPhases() {
  const projectId = detailProject.value.id
  if (!projectId) return
  phasesLoading.value = true
  listProjectPhases(projectId)
    .then((res) => {
      phases.value = res.data || []
      phaseLoaded.value = true
      loadReviews()
    })
    .finally(() => {
      phasesLoading.value = false
    })
}

function loadReviews() {
  const projectId = detailProject.value.id
  if (!projectId) return
  reviewsLoading.value = true
  const request = reviewPhaseId.value ? listPhaseGateReviews(reviewPhaseId.value) : listProjectGateReviews(projectId)
  request
    .then((res) => {
      reviews.value = res.data || []
    })
    .catch(() => {
      reviews.value = []
    })
    .finally(() => {
      reviewsLoading.value = false
    })
}

function phaseName(phaseId?: string): string {
  if (!phaseId) return '-'
  return phases.value.find((item: ProjectPhase) => item.id === phaseId)?.phaseName || phaseId
}

function canEditPhase(row: ProjectPhase): boolean {
  return row.status !== 'COMPLETED' && row.status !== 'CANCELLED'
}

function canDeletePhase(row: ProjectPhase): boolean {
  return row.status === 'NOT_STARTED' || row.status === 'CANCELLED'
}

const phaseVisible = ref(false)
const phaseSubmitting = ref(false)
const phaseFormRef = ref()
const phaseForm = reactive<ProjectPhaseSaveForm>({})

const phaseRules = {
  phaseName: [{ required: true, message: '阶段名称不能为空', trigger: 'blur' }],
}

function openPhase(row?: ProjectPhase) {
  Object.assign(phaseForm, {
    id: undefined,
    version: undefined,
    projectId: detailProject.value.id,
    phaseName: '',
    plannedStartDate: undefined,
    plannedEndDate: undefined,
    ownerUserId: undefined,
    progressPercent: 0,
    gateRequired: 0,
    gateResult: undefined,
    gateRemark: '',
    completionCriteria: '',
    remark: '',
  })
  if (row) {
    Object.assign(phaseForm, {
      id: row.id,
      version: (row as any).version,
      phaseName: row.phaseName,
      plannedStartDate: row.plannedStartDate,
      plannedEndDate: row.plannedEndDate,
      ownerUserId: row.ownerUserId,
      progressPercent: row.progressPercent != null ? Number(row.progressPercent) : 0,
      gateRequired: row.gateRequired ?? 0,
      gateResult: row.gateResult,
      gateRemark: row.gateRemark,
      completionCriteria: row.completionCriteria,
      remark: row.remark,
    })
  }
  phaseVisible.value = true
  nextTick(() => phaseFormRef.value?.clearValidate())
}

function submitPhase() {
  phaseFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (phaseForm.plannedStartDate && phaseForm.plannedEndDate && phaseForm.plannedEndDate < phaseForm.plannedStartDate) {
        proxy?.$modal.msgError('计划结束日期不能早于计划开始日期')
        return
      }
      phaseSubmitting.value = true
      const payload: ProjectPhaseSaveForm = { ...phaseForm, projectId: detailProject.value.id }
      const request = payload.id ? updatePhase(payload) : addPhase(payload)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(payload.id ? '阶段修改成功' : '阶段新增成功')
          phaseVisible.value = false
          loadPhases()
        })
        .finally(() => {
          phaseSubmitting.value = false
        })
    })
}

function handleDeletePhase(row: ProjectPhase) {
  proxy?.$modal
    .confirm(`是否删除阶段「${row.phaseName}」？仅未开始或已取消的阶段可删除。`)
    .then(() => delPhase(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('阶段已删除')
      loadPhases()
    })
    .catch(() => {})
}

function handleStartPhase(row: ProjectPhase) {
  proxy?.$modal
    .confirm(`确认开始阶段「${row.phaseName}」？`)
    .then(() => startPhase(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('阶段已开始')
      loadPhases()
    })
    .catch(() => {})
}

function handleCompletePhase(row: ProjectPhase) {
  proxy?.$modal
    .confirm(`确认完成阶段「${row.phaseName}」？需要评审结果为 PASS/CONDITIONAL_PASS。`)
    .then(() => completePhase(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('阶段已完成')
      loadPhases()
    })
    .catch(() => {})
}

/* ==================== 阶段评审登记 / 提交评审 ==================== */

const gateVisible = ref(false)
const gateSubmitting = ref(false)
const gateFormRef = ref()
const gateTarget = ref<ProjectPhase>({})
const gateForm = reactive<ProjectPhaseGateForm>({ gateResult: undefined, gateRemark: '' })

const gateRules = {
  gateResult: [{ required: true, message: '请选择评审结果', trigger: 'change' }],
}

function openGate(row: ProjectPhase) {
  gateTarget.value = row
  gateForm.gateResult = row.gateResult
  gateForm.gateRemark = row.gateRemark || ''
  gateVisible.value = true
  nextTick(() => gateFormRef.value?.clearValidate())
}

function submitGate() {
  gateFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      gateSubmitting.value = true
      updatePhaseGate(gateTarget.value.id!, { ...gateForm })
        .then(() => {
          proxy?.$modal.msgSuccess('阶段评审结果已登记')
          gateVisible.value = false
          loadPhases()
        })
        .finally(() => {
          gateSubmitting.value = false
        })
    })
}

const reviewVisible = ref(false)
const reviewSubmitting = ref(false)
const reviewFormRef = ref()
const reviewTarget = ref<ProjectPhase>({})
const reviewForm = reactive<ProjectGateReviewSaveForm>({
  reviewType: 'EXIT',
  reviewResult: undefined,
  reviewSummary: '',
  conditionItems: '',
})

const reviewRules = {
  reviewType: [{ required: true, message: '请选择评审类型', trigger: 'change' }],
  reviewResult: [{ required: true, message: '请选择评审结果', trigger: 'change' }],
}

function openReview(row: ProjectPhase) {
  reviewTarget.value = row
  Object.assign(reviewForm, {
    reviewType: 'EXIT',
    reviewResult: row.gateResult,
    reviewSummary: '',
    conditionItems: '',
  })
  reviewVisible.value = true
  nextTick(() => reviewFormRef.value?.clearValidate())
}

/** 整改项后端按 JSON 校验（数组/对象均可），前端先做同口径校验 */
function conditionItemsValid(): boolean {
  const text = reviewForm.conditionItems?.trim()
  if (!text) return true
  try {
    JSON.parse(text)
    return true
  } catch (e) {
    proxy?.$modal.msgError('整改项必须是合法 JSON，例如 ["补充测试报告"]')
    return false
  }
}

function submitReview() {
  reviewFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (!conditionItemsValid()) return
      reviewSubmitting.value = true
      submitGateReview({
        ...reviewForm,
        projectId: detailProject.value.id,
        phaseId: reviewTarget.value.id,
      })
        .then(() => {
          proxy?.$modal.msgSuccess('阶段评审已提交，评审结果已回写阶段')
          reviewVisible.value = false
          loadPhases()
        })
        .finally(() => {
          reviewSubmitting.value = false
        })
    })
}

/* ==================== 里程碑 ==================== */

function loadMilestones() {
  const projectId = detailProject.value.id
  if (!projectId) return
  milestonesLoading.value = true
  listProjectMilestones(projectId)
    .then((res) => {
      milestones.value = res.data || []
      milestoneLoaded.value = true
    })
    .finally(() => {
      milestonesLoading.value = false
    })
}

function canEditMilestone(row: ProjectMilestone): boolean {
  return row.status !== 'ACHIEVED' && row.status !== 'CANCELLED'
}

function canDeleteMilestone(row: ProjectMilestone): boolean {
  return row.status === 'PENDING' || row.status === 'CANCELLED'
}

function canChangeMilestone(row: ProjectMilestone): boolean {
  return row.status === 'PENDING' || row.status === 'MISSED'
}

const milestoneVisible = ref(false)
const milestoneSubmitting = ref(false)
const milestoneFormRef = ref()
const milestoneForm = reactive<ProjectMilestoneSaveForm>({})

const milestoneRules = {
  milestoneName: [{ required: true, message: '里程碑名称不能为空', trigger: 'blur' }],
}

function openMilestone(row?: ProjectMilestone) {
  Object.assign(milestoneForm, {
    id: undefined,
    version: undefined,
    projectId: detailProject.value.id,
    phaseId: undefined,
    milestoneName: '',
    plannedDate: undefined,
    ownerUserId: undefined,
    acceptanceDesc: '',
    remark: '',
  })
  if (row) {
    Object.assign(milestoneForm, {
      id: row.id,
      version: (row as any).version,
      phaseId: row.phaseId,
      milestoneName: row.milestoneName,
      plannedDate: row.plannedDate,
      ownerUserId: row.ownerUserId,
      acceptanceDesc: row.acceptanceDesc,
      remark: row.remark,
    })
  }
  if (!phaseLoaded.value) loadPhases()
  milestoneVisible.value = true
  nextTick(() => milestoneFormRef.value?.clearValidate())
}

function submitMilestone() {
  milestoneFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      milestoneSubmitting.value = true
      const payload: ProjectMilestoneSaveForm = { ...milestoneForm, projectId: detailProject.value.id }
      const request = payload.id ? updateMilestone(payload) : addMilestone(payload)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(payload.id ? '里程碑修改成功' : '里程碑新增成功')
          milestoneVisible.value = false
          loadMilestones()
        })
        .finally(() => {
          milestoneSubmitting.value = false
        })
    })
}

function handleDeleteMilestone(row: ProjectMilestone) {
  proxy?.$modal
    .confirm(`是否删除里程碑「${row.milestoneName}」？仅待达成或已取消的里程碑可删除。`)
    .then(() => delMilestone(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('里程碑已删除')
      loadMilestones()
    })
    .catch(() => {})
}

const milestoneStatusVisible = ref(false)
const milestoneStatusSubmitting = ref(false)
const milestoneStatusRef = ref()
const milestoneTarget = ref<ProjectMilestone>({})
const milestoneStatusForm = reactive<ProjectMilestoneStatusForm>({ status: '', actualDate: undefined, remark: '' })

const milestoneStatusRules = {
  status: [{ required: true, message: '请选择目标状态', trigger: 'change' }],
}

/** 与后端 MILESTONE_TRANSITIONS 对齐：PENDING→ACHIEVED/MISSED/CANCELLED，MISSED→ACHIEVED/CANCELLED */
function allowedMilestoneStatuses(status?: string): string[] {
  if (status === 'PENDING') return ['ACHIEVED', 'MISSED', 'CANCELLED']
  if (status === 'MISSED') return ['ACHIEVED', 'CANCELLED']
  return []
}

const milestoneStatusOptions = computed(() => {
  const allowed = allowedMilestoneStatuses(milestoneTarget.value.status)
  return (erp_pm_milestone_status.value || []).filter((item: any) => allowed.includes(item.value))
})

function openMilestoneStatus(row: ProjectMilestone) {
  milestoneTarget.value = row
  Object.assign(milestoneStatusForm, { status: '', actualDate: undefined, remark: '' })
  milestoneStatusVisible.value = true
  nextTick(() => milestoneStatusRef.value?.clearValidate())
}

function submitMilestoneStatus() {
  milestoneStatusRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      const target = milestoneTarget.value
      if (!target.id) return
      milestoneStatusSubmitting.value = true
      changeMilestoneStatus(target.id, {
        status: milestoneStatusForm.status,
        actualDate: milestoneStatusForm.status === 'ACHIEVED' ? milestoneStatusForm.actualDate : undefined,
        remark: milestoneStatusForm.remark?.trim() || undefined,
      })
        .then(() => {
          proxy?.$modal.msgSuccess('里程碑状态已更新')
          milestoneStatusVisible.value = false
          loadMilestones()
        })
        .finally(() => {
          milestoneStatusSubmitting.value = false
        })
    })
}

/* ==================== 成员 ==================== */

function loadMembers() {
  const projectId = detailProject.value.id
  if (!projectId) return
  membersLoading.value = true
  listProjectMembers(projectId)
    .then((res) => {
      members.value = res.data || []
      memberLoaded.value = true
    })
    .finally(() => {
      membersLoading.value = false
    })
}

function canOperateMember(row: ProjectMember): boolean {
  return row.memberStatus === 'ACTIVE'
}

const memberVisible = ref(false)
const memberSubmitting = ref(false)
const memberFormRef = ref()
const memberMode = ref<'add' | 'edit'>('add')
const memberForm = reactive<ProjectMemberSaveForm>({})

const memberRules = {
  userId: [{ required: true, message: '请选择成员', trigger: 'change' }],
  roleCode: [{ required: true, message: '请选择项目角色', trigger: 'change' }],
}

function openMember(row?: ProjectMember) {
  memberMode.value = row?.id ? 'edit' : 'add'
  Object.assign(memberForm, {
    id: undefined,
    version: undefined,
    projectId: detailProject.value.id,
    userId: undefined,
    roleCode: undefined,
    responsibility: '',
    isPrimary: 0,
    joinDate: undefined,
    remark: '',
  })
  if (row) {
    Object.assign(memberForm, {
      id: row.id,
      version: (row as any).version,
      userId: row.userId,
      roleCode: row.roleCode,
      responsibility: row.responsibility,
      isPrimary: row.isPrimary ?? 0,
      joinDate: row.joinDate,
      remark: row.remark,
    })
  }
  memberVisible.value = true
  nextTick(() => memberFormRef.value?.clearValidate())
}

function submitMember() {
  memberFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      memberSubmitting.value = true
      const payload: ProjectMemberSaveForm = { ...memberForm, projectId: detailProject.value.id }
      const request = payload.id ? updateMember(payload) : addMember(payload)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(payload.id ? '成员修改成功' : '成员已加入项目')
          memberVisible.value = false
          loadMembers()
        })
        .finally(() => {
          memberSubmitting.value = false
        })
    })
}

function handleLeaveMember(row: ProjectMember) {
  proxy?.$modal
    .confirm(`确认成员「${userLabel(row.userId)}」退出项目？退出日期由服务端记录。`)
    .then(() => leaveMember(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('成员已退出项目')
      loadMembers()
    })
    .catch(() => {})
}

/* ==================== 预算摘要（只读） ==================== */

function loadBudget() {
  const projectId = detailProject.value.id
  if (!projectId) return
  budgetLoading.value = true
  listBudget({ projectId, pageNum: 1, pageSize: 100 })
    .then((res) => {
      budgets.value = res.rows || []
      budgetLoaded.value = true
      budgetError.value = false
    })
    .catch(() => {
      budgetError.value = true
    })
    .finally(() => {
      budgetLoading.value = false
    })
}

function goBudgetPage() {
  router.push({ path: '/project/budget', query: { projectId: detailProject.value.id } })
}

/* ==================== 快捷入口 ==================== */

const quickLinks = [
  { label: '任务中心', path: '/project/task' },
  { label: '问题', path: '/project/issue' },
  { label: '成本', path: '/project/cost' },
  { label: '文件中心', path: '/project/file' },
  { label: '交付物', path: '/project/deliverable' },
  { label: '需求', path: '/project/requirement' },
  { label: '试制', path: '/project/prototype' },
  { label: '研发', path: '/project/rd' },
  { label: '结项', path: '/project/closure' },
]

function openQuick(path: string) {
  router.push({ path, query: { projectId: detailProject.value.id } })
}

/* ==================== 初始化 ==================== */

getList()
loadUsers()

onMounted(() => {
  const value = route.query.projectId
  const projectId = Array.isArray(value) ? value[0] : value
  if (projectId) openDetailById(String(projectId))
})
</script>

<template>
  <div class="app-container">
    <!-- 查询 -->
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="项目编号" prop="projectNo">
        <el-input v-model="query.projectNo" placeholder="请输入项目编号" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="项目名称" prop="projectName">
        <el-input v-model="query.projectName" placeholder="请输入项目名称" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in erp_pm_project_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="优先级" prop="priority">
        <el-select v-model="query.priority" placeholder="全部" clearable style="width: 110px">
          <el-option v-for="item in erp_pm_priority" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="负责人" prop="ownerUserId">
        <el-select v-model="query.ownerUserId" placeholder="全部" filterable clearable style="width: 150px">
          <el-option v-for="item in userSelectOptions" :key="item.userId!" :label="item.cnName || item.userName || '-'" :value="String(item.userId)" />
        </el-select>
      </el-form-item>
      <el-form-item label="我的项目">
        <el-switch v-model="myOnly" @change="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- 工具栏 -->
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:project:add']" type="primary" plain icon="Plus" @click="openForm()">新建项目</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:project:export']" type="warning" plain icon="Download" @click="handleExport">导出</el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <!-- 列表 -->
    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="项目编号" prop="projectNo" width="150" />
      <el-table-column label="项目名称" prop="projectName" min-width="180" show-overflow-tooltip />
      <el-table-column label="来源" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_project_source" :value="scope.row.projectSource" />
        </template>
      </el-table-column>
      <el-table-column label="客户" prop="customerName" min-width="160" show-overflow-tooltip />
      <el-table-column label="负责人" width="110" align="center">
        <template #default="scope">{{ userLabel(scope.row.ownerUserId) }}</template>
      </el-table-column>
      <el-table-column label="优先级" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_priority" :value="scope.row.priority" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_project_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="计划起止" width="200" align="center">
        <template #default="scope">{{ dateRangeText(scope.row.planStartDate, scope.row.planEndDate) }}</template>
      </el-table-column>
      <el-table-column label="进度" width="140" align="center">
        <template #default="scope">
          <el-progress :percentage="Number(scope.row.progressPercent ?? 0)" :stroke-width="8" />
        </template>
      </el-table-column>
      <el-table-column label="结项状态" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_closure_status" :value="scope.row.closureStatus" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="250" align="center" fixed="right">
        <template #default="scope">
          <el-button v-hasPermi="['pm:project:query']" link type="primary" @click="openDetailById(scope.row.id)">详情</el-button>
          <el-button
            v-if="canEditProject(scope.row)"
            v-hasPermi="['pm:project:edit']"
            link
            type="primary"
            @click="openForm(scope.row)"
          >编辑</el-button>
          <el-button
            v-if="canDeleteProject(scope.row)"
            v-hasPermi="['pm:project:remove']"
            link
            type="danger"
            @click="handleDelete(scope.row)"
          >删除</el-button>
          <el-dropdown
            v-if="statusActions(scope.row.status).length"
            v-hasPermi="['pm:project:status']"
            trigger="click"
            @command="(command: string) => handleStatusCommand(scope.row, command)"
          >
            <el-button link type="primary" icon="ArrowDown">状态</el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="action in statusActions(scope.row.status)" :key="action.value" :command="action.value">
                  {{ action.label }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="getList"
    />

    <!-- 新建/编辑项目弹窗 -->
    <el-dialog
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑项目' : '新建项目'"
      width="760px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="项目编号">
              <el-input :model-value="formMode === 'edit' ? form.projectNo : '保存后由系统自动生成'" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目名称" prop="projectName">
              <el-input v-model="form.projectName" placeholder="请输入项目名称" maxlength="120" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目来源" prop="projectSource">
              <el-select v-model="form.projectSource" placeholder="请选择项目来源" clearable style="width: 100%">
                <el-option v-for="item in erp_pm_project_source" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="优先级" prop="priority">
              <el-select v-model="form.priority" placeholder="请选择优先级" clearable style="width: 100%">
                <el-option v-for="item in erp_pm_priority" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="客户" prop="customerId">
          <customer-selector v-model="form.customerId" placeholder="输入客户编码或名称搜索" @change="handleCustomerChange" />
          <div v-if="form.customerCode || form.customerName" class="form-tip">
            {{ [form.customerCode, form.customerName].filter(Boolean).join(' - ') }}
          </div>
        </el-form-item>
        <el-form-item label="产品物料" prop="productId">
          <el-select
            v-model="form.productId"
            filterable
            remote
            clearable
            :remote-method="searchProducts"
            :loading="productLoading"
            placeholder="输入物料编码/名称搜索（可选）"
            style="width: 100%"
            @change="handleProductChange"
          >
            <el-option
              v-for="item in productOptions"
              :key="item.id!"
              :label="[item.materialCode, item.materialName].filter(Boolean).join(' - ')"
              :value="item.id!"
            />
          </el-select>
          <div v-if="form.productCode || form.productName" class="form-tip">
            {{ [form.productCode, form.productName].filter(Boolean).join(' - ') }}
          </div>
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="负责人" prop="ownerUserId">
              <el-select v-model="form.ownerUserId" placeholder="请选择项目负责人" filterable clearable style="width: 100%">
                <el-option
                  v-for="item in userSelectOptions"
                  :key="item.userId!"
                  :label="item.cnName || item.userName || '-'"
                  :value="String(item.userId)"
                />
              </el-select>
              <div class="form-tip">启动项目前必须指定负责人</div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="本位币" prop="baseCurrency">
              <el-select v-model="form.baseCurrency" placeholder="请选择本位币" style="width: 100%">
                <el-option v-for="item in currencyOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="计划起止" prop="planStartDate">
          <el-date-picker
            v-model="planRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="-"
            start-placeholder="计划开始"
            end-placeholder="计划结束"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="项目描述" prop="description">
          <el-input v-model="form.description" type="textarea" :rows="3" placeholder="项目目标、范围等" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>

    <!-- 项目详情抽屉 -->
    <el-drawer v-model="detailVisible" size="70%" append-to-body>
      <template #header>
        <div class="drawer-header">
          <span class="drawer-title">{{ detailProject.projectNo || '项目详情' }}</span>
          <span class="drawer-name">{{ detailProject.projectName || '' }}</span>
          <dict-tag :options="erp_pm_project_status" :value="detailProject.status" />
        </div>
      </template>

      <div v-loading="detailLoading">
        <!-- 快捷入口 -->
        <div class="quick-links">
          <el-button v-for="item in quickLinks" :key="item.label" size="small" plain @click="openQuick(item.path)">
            {{ item.label }}
          </el-button>
        </div>

        <el-tabs v-model="activeTab" @tab-change="handleTabChange">
          <!-- 概览 -->
          <el-tab-pane label="概览" name="overview">
            <el-descriptions :column="3" border size="small" class="mb8">
              <el-descriptions-item label="项目编号">{{ detailProject.projectNo || '-' }}</el-descriptions-item>
              <el-descriptions-item label="来源">{{ dictLabel(erp_pm_project_source, detailProject.projectSource) }}</el-descriptions-item>
              <el-descriptions-item label="客户">{{ detailProject.customerName || '-' }}</el-descriptions-item>
              <el-descriptions-item label="产品">
                {{ [detailProject.productCode, detailProject.productName].filter(Boolean).join(' - ') || '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="负责人">{{ userLabel(detailProject.ownerUserId) }}</el-descriptions-item>
              <el-descriptions-item label="优先级">{{ dictLabel(erp_pm_priority, detailProject.priority) }}</el-descriptions-item>
              <el-descriptions-item label="计划起止">
                {{ dateRangeText(detailProject.planStartDate, detailProject.planEndDate) }}
              </el-descriptions-item>
              <el-descriptions-item label="实际起止">
                {{ dateRangeText(detailProject.actualStartDate, detailProject.actualEndDate) }}
              </el-descriptions-item>
              <el-descriptions-item label="结项状态">
                <dict-tag :options="erp_pm_closure_status" :value="detailProject.closureStatus" />
              </el-descriptions-item>
              <el-descriptions-item label="项目描述" :span="3">{{ detailProject.description || '-' }}</el-descriptions-item>
              <el-descriptions-item label="最近更新">{{ detailProject.updateByName || '-' }}</el-descriptions-item>
            </el-descriptions>

            <el-row :gutter="12" class="stat-row">
              <el-col v-for="card in overviewCards" :key="card.label" :span="6">
                <el-card shadow="never" class="stat-card">
                  <div class="stat-label">{{ card.label }}</div>
                  <div class="stat-value">{{ card.value }}</div>
                </el-card>
              </el-col>
            </el-row>

            <el-divider content-position="left">状态履历</el-divider>
            <el-timeline v-if="statusLog.length">
              <el-timeline-item v-for="log in statusLog" :key="log.id" :timestamp="log.operatedAt || ''" placement="top">
                <div class="timeline-title">
                  <el-tag size="small">{{ statusActionLabel(log.actionCode) }}</el-tag>
                  <span>{{ projectStatusLabel(log.fromStatus) }} → {{ projectStatusLabel(log.toStatus) }}</span>
                </div>
                <div class="timeline-meta">操作人：{{ userLabel(log.operatorUserId) }}</div>
                <div v-if="log.reason" class="timeline-meta">原因：{{ log.reason }}</div>
              </el-timeline-item>
            </el-timeline>
            <el-empty v-else description="暂无状态履历" :image-size="60" />
          </el-tab-pane>

          <!-- 阶段 -->
          <el-tab-pane label="阶段" name="phases" lazy>
            <div class="tab-toolbar">
              <el-button v-hasPermi="['pm:project:edit']" type="primary" plain size="small" icon="Plus" @click="openPhase()">新增阶段</el-button>
              <el-button size="small" icon="Refresh" @click="loadPhases">刷新</el-button>
            </div>
            <el-table v-loading="phasesLoading" :data="phases" border size="small">
              <el-table-column label="编码" prop="phaseCode" width="140" />
              <el-table-column label="名称" prop="phaseName" min-width="130" show-overflow-tooltip />
              <el-table-column label="顺序" prop="phaseOrder" width="70" align="center" />
              <el-table-column label="状态" width="100" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_pm_phase_status" :value="scope.row.status" />
                </template>
              </el-table-column>
              <el-table-column label="计划起止" width="180" align="center">
                <template #default="scope">{{ dateRangeText(scope.row.plannedStartDate, scope.row.plannedEndDate) }}</template>
              </el-table-column>
              <el-table-column label="实际起止" width="180" align="center">
                <template #default="scope">{{ dateRangeText(scope.row.actualStartDate, scope.row.actualEndDate) }}</template>
              </el-table-column>
              <el-table-column label="负责人" width="100" align="center">
                <template #default="scope">{{ userLabel(scope.row.ownerUserId) }}</template>
              </el-table-column>
              <el-table-column label="进度" width="120" align="center">
                <template #default="scope">
                  <el-progress :percentage="Number(scope.row.progressPercent ?? 0)" :stroke-width="6" />
                </template>
              </el-table-column>
              <el-table-column label="评审要求" width="90" align="center">
                <template #default="scope">{{ yesNo(scope.row.gateRequired) }}</template>
              </el-table-column>
              <el-table-column label="评审结果" width="110" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_pm_gate_result" :value="scope.row.gateResult" />
                </template>
              </el-table-column>
              <el-table-column label="允许下一阶段" width="110" align="center">
                <template #default="scope">{{ yesNo(scope.row.allowNextPhase) }}</template>
              </el-table-column>
              <el-table-column label="操作" width="400" align="center" fixed="right">
                <template #default="scope">
                  <el-button
                    v-if="canEditPhase(scope.row)"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="primary"
                    @click="openPhase(scope.row)"
                  >编辑</el-button>
                  <el-button
                    v-if="scope.row.status === 'NOT_STARTED'"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="success"
                    @click="handleStartPhase(scope.row)"
                  >开始</el-button>
                  <el-button
                    v-if="scope.row.status === 'IN_PROGRESS'"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="success"
                    @click="handleCompletePhase(scope.row)"
                  >完成</el-button>
                  <el-button
                    v-if="scope.row.status !== 'CANCELLED'"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="warning"
                    @click="openGate(scope.row)"
                  >评审结果</el-button>
                  <el-button v-hasPermi="['pm:project:edit']" link type="primary" @click="openReview(scope.row)">提交评审</el-button>
                  <el-button
                    v-if="canDeletePhase(scope.row)"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="danger"
                    @click="handleDeletePhase(scope.row)"
                  >删除</el-button>
                </template>
              </el-table-column>
            </el-table>

            <el-divider content-position="left">评审履历</el-divider>
            <div class="tab-toolbar">
              <el-select v-model="reviewPhaseId" placeholder="全部阶段" clearable size="small" style="width: 220px" @change="loadReviews">
                <el-option v-for="item in phases" :key="item.id!" :label="item.phaseName || item.phaseCode || ''" :value="item.id!" />
              </el-select>
            </div>
            <el-table v-loading="reviewsLoading" :data="reviews" border size="small">
              <el-table-column label="评审编号" prop="reviewNo" width="160" />
              <el-table-column label="阶段" width="130">
                <template #default="scope">{{ phaseName(scope.row.phaseId) }}</template>
              </el-table-column>
              <el-table-column label="类型" width="100" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_pm_gate_review_type" :value="scope.row.reviewType" />
                </template>
              </el-table-column>
              <el-table-column label="结果" width="110" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_pm_gate_result" :value="scope.row.reviewResult" />
                </template>
              </el-table-column>
              <el-table-column label="评审摘要" prop="reviewSummary" min-width="170" show-overflow-tooltip />
              <el-table-column label="整改项" prop="conditionItems" min-width="150" show-overflow-tooltip />
              <el-table-column label="评审人" width="100" align="center">
                <template #default="scope">{{ userLabel(scope.row.reviewerUserId) }}</template>
              </el-table-column>
              <el-table-column label="评审时间" prop="reviewedAt" width="160" align="center" />
            </el-table>
          </el-tab-pane>

          <!-- 里程碑 -->
          <el-tab-pane label="里程碑" name="milestones" lazy>
            <div class="tab-toolbar">
              <el-button v-hasPermi="['pm:project:edit']" type="primary" plain size="small" icon="Plus" @click="openMilestone()">新增里程碑</el-button>
              <el-button size="small" icon="Refresh" @click="loadMilestones">刷新</el-button>
            </div>
            <el-table v-loading="milestonesLoading" :data="milestones" border size="small">
              <el-table-column label="编码" prop="milestoneCode" width="140" />
              <el-table-column label="名称" prop="milestoneName" min-width="150" show-overflow-tooltip />
              <el-table-column label="所属阶段" width="130">
                <template #default="scope">{{ phaseName(scope.row.phaseId) }}</template>
              </el-table-column>
              <el-table-column label="计划日期" prop="plannedDate" width="110" align="center" />
              <el-table-column label="实际日期" prop="actualDate" width="110" align="center" />
              <el-table-column label="负责人" width="100" align="center">
                <template #default="scope">{{ userLabel(scope.row.ownerUserId) }}</template>
              </el-table-column>
              <el-table-column label="状态" width="100" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_pm_milestone_status" :value="scope.row.status" />
                </template>
              </el-table-column>
              <el-table-column label="验收说明" prop="acceptanceDesc" min-width="160" show-overflow-tooltip />
              <el-table-column label="操作" width="190" align="center" fixed="right">
                <template #default="scope">
                  <el-button
                    v-if="canEditMilestone(scope.row)"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="primary"
                    @click="openMilestone(scope.row)"
                  >编辑</el-button>
                  <el-button
                    v-if="canChangeMilestone(scope.row)"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="success"
                    @click="openMilestoneStatus(scope.row)"
                  >状态</el-button>
                  <el-button
                    v-if="canDeleteMilestone(scope.row)"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="danger"
                    @click="handleDeleteMilestone(scope.row)"
                  >删除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <!-- 成员 -->
          <el-tab-pane label="成员" name="members" lazy>
            <div class="tab-toolbar">
              <el-button v-hasPermi="['pm:project:edit']" type="primary" plain size="small" icon="Plus" @click="openMember()">新增成员</el-button>
              <el-button size="small" icon="Refresh" @click="loadMembers">刷新</el-button>
            </div>
            <el-table v-loading="membersLoading" :data="members" border size="small">
              <el-table-column label="成员" min-width="140">
                <template #default="scope">{{ userLabel(scope.row.userId) }}</template>
              </el-table-column>
              <el-table-column label="角色" width="110" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_pm_project_member_role" :value="scope.row.roleCode" />
                </template>
              </el-table-column>
              <el-table-column label="主成员" width="80" align="center">
                <template #default="scope">{{ yesNo(scope.row.isPrimary) }}</template>
              </el-table-column>
              <el-table-column label="加入日期" prop="joinDate" width="110" align="center" />
              <el-table-column label="退出日期" prop="leaveDate" width="110" align="center" />
              <el-table-column label="状态" width="100" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_pm_project_member_status" :value="scope.row.memberStatus" />
                </template>
              </el-table-column>
              <el-table-column label="职责" prop="responsibility" min-width="160" show-overflow-tooltip />
              <el-table-column label="操作" width="150" align="center" fixed="right">
                <template #default="scope">
                  <el-button
                    v-if="canOperateMember(scope.row)"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="primary"
                    @click="openMember(scope.row)"
                  >编辑</el-button>
                  <el-button
                    v-if="canOperateMember(scope.row)"
                    v-hasPermi="['pm:project:edit']"
                    link
                    type="warning"
                    @click="handleLeaveMember(scope.row)"
                  >退出</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <!-- 预算（只读摘要） -->
          <el-tab-pane label="预算" name="budget" lazy>
            <div class="tab-toolbar">
              <el-button type="primary" plain size="small" icon="Money" @click="goBudgetPage">前往预算页</el-button>
              <el-button size="small" icon="Refresh" @click="loadBudget">刷新</el-button>
            </div>
            <el-alert
              v-if="budgetError"
              type="warning"
              :closable="false"
              show-icon
              title="预算摘要加载失败（可能无 pm:budget:list 权限），请前往预算页查看"
              class="mb8"
            />
            <el-table v-loading="budgetLoading" :data="budgets" border size="small">
              <el-table-column label="预算编号" prop="budgetNo" width="170" />
              <el-table-column label="版本" width="80" align="center">
                <template #default="scope">V{{ scope.row.budgetVersion ?? 1 }}</template>
              </el-table-column>
              <el-table-column label="状态" width="100" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_pm_budget_status" :value="scope.row.status" />
                </template>
              </el-table-column>
              <el-table-column label="币种" prop="currency" width="80" align="center" />
              <el-table-column label="预算总额" width="140" align="right">
                <template #default="scope">{{ money(scope.row.totalBudgetAmount) }}</template>
              </el-table-column>
              <el-table-column label="批准金额" width="140" align="right">
                <template #default="scope">{{ money(scope.row.approvedAmount) }}</template>
              </el-table-column>
              <el-table-column label="更新时间" prop="gmtModified" width="160" align="center" />
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-drawer>

    <!-- 阶段新增/编辑弹窗 -->
    <el-dialog v-model="phaseVisible" :title="phaseForm.id ? '编辑阶段' : '新增阶段'" width="640px" append-to-body :close-on-click-modal="false">
      <el-form ref="phaseFormRef" :model="phaseForm" :rules="phaseRules" label-width="100px">
        <el-form-item label="阶段名称" prop="phaseName">
          <el-input v-model="phaseForm.phaseName" placeholder="请输入阶段名称" maxlength="120" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="计划开始" prop="plannedStartDate">
              <el-date-picker v-model="phaseForm.plannedStartDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划结束" prop="plannedEndDate">
              <el-date-picker v-model="phaseForm.plannedEndDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="负责人" prop="ownerUserId">
              <el-select v-model="phaseForm.ownerUserId" placeholder="请选择" filterable clearable style="width: 100%">
                <el-option
                  v-for="item in userSelectOptions"
                  :key="item.userId!"
                  :label="item.cnName || item.userName || '-'"
                  :value="String(item.userId)"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="进度(%)" prop="progressPercent">
              <el-input-number v-model="phaseForm.progressPercent" :min="0" :max="100" :precision="0" :controls="false" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="评审要求" prop="gateRequired">
          <el-radio-group v-model="phaseForm.gateRequired">
            <el-radio :value="1">需要评审</el-radio>
            <el-radio :value="0">不需要评审</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="验收标准" prop="completionCriteria">
          <el-input v-model="phaseForm.completionCriteria" type="textarea" :rows="2" placeholder="阶段完成标准" maxlength="300" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="phaseForm.remark" type="textarea" :rows="2" placeholder="备注" maxlength="300" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="phaseVisible = false">取消</el-button>
        <el-button type="primary" :loading="phaseSubmitting" @click="submitPhase">确定</el-button>
      </template>
    </el-dialog>

    <!-- 阶段评审结果登记 -->
    <el-dialog v-model="gateVisible" title="登记阶段评审结果" width="480px" append-to-body>
      <el-form ref="gateFormRef" :model="gateForm" :rules="gateRules" label-width="90px">
        <el-form-item label="阶段">
          <el-input :model-value="gateTarget.phaseName" disabled />
        </el-form-item>
        <el-form-item label="评审结果" prop="gateResult">
          <el-select v-model="gateForm.gateResult" placeholder="请选择评审结果" style="width: 100%">
            <el-option v-for="item in erp_pm_gate_result" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注" prop="gateRemark">
          <el-input v-model="gateForm.gateRemark" type="textarea" :rows="3" placeholder="评审说明/整改要求" maxlength="300" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="gateVisible = false">取消</el-button>
        <el-button type="primary" :loading="gateSubmitting" @click="submitGate">确定</el-button>
      </template>
    </el-dialog>

    <!-- 提交阶段评审 -->
    <el-dialog v-model="reviewVisible" title="提交阶段评审" width="620px" append-to-body :close-on-click-modal="false">
      <el-form ref="reviewFormRef" :model="reviewForm" :rules="reviewRules" label-width="100px">
        <el-form-item label="阶段">
          <el-input :model-value="reviewTarget.phaseName" disabled />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="评审类型" prop="reviewType">
              <el-select v-model="reviewForm.reviewType" placeholder="请选择" style="width: 100%">
                <el-option v-for="item in erp_pm_gate_review_type" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="评审结果" prop="reviewResult">
              <el-select v-model="reviewForm.reviewResult" placeholder="请选择" style="width: 100%">
                <el-option v-for="item in erp_pm_gate_result" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="评审摘要" prop="reviewSummary">
          <el-input v-model="reviewForm.reviewSummary" type="textarea" :rows="3" placeholder="评审结论与说明" maxlength="500" />
        </el-form-item>
        <el-form-item label="整改项" prop="conditionItems">
          <el-input
            v-model="reviewForm.conditionItems"
            type="textarea"
            :rows="3"
            placeholder='JSON 格式，可选，如 ["补充测试报告","复测通过"]'
          />
          <div class="form-tip">后端按 JSON 校验；留空表示无整改项。PASS/CONDITIONAL_PASS 将允许下一阶段</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="reviewSubmitting" @click="submitReview">提交评审</el-button>
      </template>
    </el-dialog>

    <!-- 里程碑新增/编辑 -->
    <el-dialog v-model="milestoneVisible" :title="milestoneForm.id ? '编辑里程碑' : '新增里程碑'" width="620px" append-to-body :close-on-click-modal="false">
      <el-form ref="milestoneFormRef" :model="milestoneForm" :rules="milestoneRules" label-width="100px">
        <el-form-item label="里程碑名称" prop="milestoneName">
          <el-input v-model="milestoneForm.milestoneName" placeholder="请输入里程碑名称" maxlength="120" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="所属阶段" prop="phaseId">
              <el-select v-model="milestoneForm.phaseId" placeholder="可选" clearable style="width: 100%">
                <el-option v-for="item in phases" :key="item.id!" :label="item.phaseName || item.phaseCode || ''" :value="item.id!" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划日期" prop="plannedDate">
              <el-date-picker v-model="milestoneForm.plannedDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="负责人" prop="ownerUserId">
          <el-select v-model="milestoneForm.ownerUserId" placeholder="请选择" filterable clearable style="width: 100%">
            <el-option
              v-for="item in userSelectOptions"
              :key="item.userId!"
              :label="item.cnName || item.userName || '-'"
              :value="String(item.userId)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="验收说明" prop="acceptanceDesc">
          <el-input v-model="milestoneForm.acceptanceDesc" type="textarea" :rows="2" placeholder="里程碑验收标准" maxlength="300" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="milestoneForm.remark" type="textarea" :rows="2" placeholder="备注" maxlength="300" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="milestoneVisible = false">取消</el-button>
        <el-button type="primary" :loading="milestoneSubmitting" @click="submitMilestone">确定</el-button>
      </template>
    </el-dialog>

    <!-- 里程碑状态流转 -->
    <el-dialog v-model="milestoneStatusVisible" title="里程碑状态流转" width="480px" append-to-body>
      <el-form ref="milestoneStatusRef" :model="milestoneStatusForm" :rules="milestoneStatusRules" label-width="110px">
        <el-form-item label="里程碑">
          <el-input :model-value="milestoneTarget.milestoneName" disabled />
        </el-form-item>
        <el-form-item label="当前状态">
          <dict-tag :options="erp_pm_milestone_status" :value="milestoneTarget.status" />
        </el-form-item>
        <el-form-item label="目标状态" prop="status">
          <el-select v-model="milestoneStatusForm.status" placeholder="请选择目标状态" style="width: 100%">
            <el-option v-for="item in milestoneStatusOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="milestoneStatusForm.status === 'ACHIEVED'" label="实际达成日期" prop="actualDate">
          <el-date-picker v-model="milestoneStatusForm.actualDate" type="date" value-format="YYYY-MM-DD" placeholder="默认取今天" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="milestoneStatusForm.remark" type="textarea" :rows="2" placeholder="备注" maxlength="300" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="milestoneStatusVisible = false">取消</el-button>
        <el-button type="primary" :loading="milestoneStatusSubmitting" @click="submitMilestoneStatus">确定</el-button>
      </template>
    </el-dialog>

    <!-- 成员新增/编辑 -->
    <el-dialog v-model="memberVisible" :title="memberMode === 'edit' ? '编辑成员' : '新增成员'" width="560px" append-to-body :close-on-click-modal="false">
      <el-form ref="memberFormRef" :model="memberForm" :rules="memberRules" label-width="100px">
        <el-form-item label="成员" prop="userId">
          <el-select v-model="memberForm.userId" placeholder="请选择成员" filterable clearable :disabled="memberMode === 'edit'" style="width: 100%">
            <el-option
              v-for="item in userSelectOptions"
              :key="item.userId!"
              :label="item.cnName || item.userName || '-'"
              :value="String(item.userId)"
            />
          </el-select>
          <div v-if="memberMode === 'edit'" class="form-tip">成员用户不允许变更，如需调整请退出后重新添加</div>
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="项目角色" prop="roleCode">
              <el-select v-model="memberForm.roleCode" placeholder="请选择角色" style="width: 100%">
                <el-option v-for="item in erp_pm_project_member_role" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="加入日期" prop="joinDate">
              <el-date-picker v-model="memberForm.joinDate" type="date" value-format="YYYY-MM-DD" placeholder="默认今天" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="主成员" prop="isPrimary">
          <el-switch v-model="memberForm.isPrimary" :active-value="1" :inactive-value="0" active-text="设为主成员" />
          <div class="form-tip">主成员唯一，设置后服务端会自动取消其他主成员</div>
        </el-form-item>
        <el-form-item label="职责" prop="responsibility">
          <el-input v-model="memberForm.responsibility" type="textarea" :rows="2" placeholder="职责说明" maxlength="300" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="memberForm.remark" type="textarea" :rows="2" placeholder="备注" maxlength="300" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="memberVisible = false">取消</el-button>
        <el-button type="primary" :loading="memberSubmitting" @click="submitMember">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.drawer-header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.drawer-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.drawer-name {
  color: #606266;
}

.quick-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.stat-row {
  margin-bottom: 12px;
}

.stat-card {
  margin-bottom: 12px;
  background: #f7f8fa;
}

.stat-label {
  font-size: 12px;
  color: #909399;
}

.stat-value {
  margin-top: 4px;
  font-size: 20px;
  font-weight: 600;
  color: #303133;
}

.tab-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.timeline-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.timeline-meta {
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}
</style>
