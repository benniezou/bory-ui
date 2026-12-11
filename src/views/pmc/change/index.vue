<script setup lang="ts" name="PmcChange">
/**
 * PMC 计划变更（变更单）
 *
 * 状态机主线：DRAFT（建单/改单/删除/提交）→ PENDING（审核/查看）→ APPROVED（生效/查看）
 * → REJECTED 或已 APPLIED（只读查看）。生效逐行写回目标对象，部分失败不回滚、可重试补失败行。
 * - 可变更字段完全来自 GET /pmc/change/fields 白名单（含按目标状态的守卫过滤：
 *   MPS 行 SCHEDULED/ORDERED 禁改 planQty；任务 ORDERED 及以后仅允许 remark），old 值与行号由服务端回填
 * - 变更类型 CANCEL（取消）不填字段明细：生效时整体取消目标对象（MPS 行关行并释放需求挂钩 /
 *   排程任务取消并复位其 MPS 行），已建单/已下达的对象由服务端拒绝
 * - fields 接口失败时禁用「新建」并提示，不渲染空下拉
 * - 目标对象选择复用 @/api/pmc/mps、@/api/pmc/schedule 既有导出（只读引用，不改其文件）；
 *   需要 pmc:mps:list / pmc:schedule:list 权限，加载失败时对应选择器给出提示并留空
 * - 查询区 changeType / sourceDocType 等服务端均已支持精确过滤
 */
import type {
  PmcChangeApplyResult,
  PmcChangeFieldGroup,
  PmcChangeFieldMeta,
  PmcChangeOrder,
  PmcChangeOrderQuery,
  PmcChangeLineSave,
  PmcChangeSaveRequest,
} from '@/types/api/pmc/change'
import type { AjaxResult } from '@/types/api/common'
import type { PmcMpsLine, PmcMpsPlan } from '@/types/api/pmc/mps'
import type { PmcSchedulePlan, PmcScheduleTask } from '@/types/api/pmc/schedule'
import {
  addChange,
  applyChange,
  auditChange,
  delChange,
  getChange,
  listChange,
  listChangeFields,
  submitChange,
  updateChange,
} from '@/api/pmc/change'
import { listMpsLines, listMpsPlan } from '@/api/pmc/mps'
import { getSchedulePlan, listSchedulePlan } from '@/api/pmc/schedule'

const { proxy } = getCurrentInstance() as any
const { erp_pmc_audit_status, erp_pmc_effect_status, erp_pmc_change_type, erp_pmc_mps_line_status, erp_pmc_schedule_task_status } =
  useDict('erp_pmc_audit_status', 'erp_pmc_effect_status', 'erp_pmc_change_type', 'erp_pmc_mps_line_status', 'erp_pmc_schedule_task_status')

function fmt(v?: string | number | null): string {
  return v == null || v === '' ? '-' : String(v)
}

// ==================== 字段白名单（新建/编辑的唯一下拉来源） ====================
const fieldGroups = ref<PmcChangeFieldGroup[]>([])
const fieldsFailed = ref(false)
/** fields 是页面核心元数据，失败即禁用新建（不渲染空下拉），重试入口为工具栏刷新 */
function loadFields(silent = false) {
  listChangeFields()
    .then((res) => {
      fieldGroups.value = res.data ?? []
      fieldsFailed.value = fieldGroups.value.length === 0
      if (fieldsFailed.value && !silent) proxy?.$modal.msgError('可变更字段白名单为空，无法发起变更')
    })
    .catch(() => {
      fieldGroups.value = []
      fieldsFailed.value = true
    })
}
loadFields(true)

/** bizType → bizLabel（来源接口返回，绝不硬编码）；接口失败时查询区回退技术码值 */
const bizLabelMap = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {}
  fieldGroups.value.forEach((g: PmcChangeFieldGroup) => (map[g.bizType] = g.bizLabel))
  return map
})
function bizLabel(v?: string): string {
  return (v && bizLabelMap.value[v]) || v || '-'
}
const sourceTypeOptions = computed(() =>
  fieldGroups.value.length
    ? fieldGroups.value.map((g: PmcChangeFieldGroup) => ({ value: g.bizType, label: g.bizLabel }))
    : [
        { value: 'MPS_LINE', label: 'MPS_LINE' },
        { value: 'SCHEDULE_TASK', label: 'SCHEDULE_TASK' },
      ],
)

// ==================== 列表查询 ====================
const loading = ref(false)
const showSearch = ref(true)
const list = ref<PmcChangeOrder[]>([])
const total = ref(0)
const ids = ref<string[]>([])
const multiple = ref(true)

const queryParams = reactive<PmcChangeOrderQuery>({
  pageNum: 1,
  pageSize: 10,
  changeNo: undefined,
  changeType: undefined,
  sourceDocType: undefined,
  auditStatus: undefined,
  effectStatus: undefined,
  sourceDocNo: undefined,
})

function getList() {
  loading.value = true
  listChange({ ...queryParams })
    .then((res) => {
      list.value = res.rows ?? []
      total.value = res.total ?? 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  queryParams.pageNum = 1
  getList()
}

function resetQuery() {
  proxy?.resetForm('queryRef')
  handleQuery()
}

/** 工具栏刷新：白名单此前加载失败时顺带回补（新建/修改的解禁入口） */
function handleRefresh() {
  if (fieldsFailed.value) loadFields(true)
  getList()
}

/** 批量删除只允许 DRAFT：非草稿行禁用勾选框 */
function selectableRow(row: PmcChangeOrder): boolean {
  return row.auditStatus === 'DRAFT'
}

function handleSelectionChange(selection: PmcChangeOrder[]) {
  ids.value = selection.map((item) => item.id!)
  multiple.value = !selection.length
}

// ==================== 行操作状态机 ====================
function isDraft(row: PmcChangeOrder) {
  return row.auditStatus === 'DRAFT'
}
function isPending(row: PmcChangeOrder) {
  return row.auditStatus === 'PENDING'
}
/** APPROVED 且尚未全部生效（含 FAILED 重试）才给生效入口；已 APPLIED 只读 */
function canApply(row: PmcChangeOrder) {
  return row.auditStatus === 'APPROVED' && row.effectStatus !== 'APPLIED'
}

function handleSubmit(row: PmcChangeOrder) {
  proxy?.$modal
    .confirm(`变更单【${row.changeNo}】提交后将进入待审核，目标对象状态会被服务端复核，是否继续？`)
    .then(() => submitChange(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('已提交审核')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row?: PmcChangeOrder) {
  const delIds = row ? [row.id!] : ids.value
  if (!delIds.length) {
    proxy?.$modal.msgWarning('请选择要删除的变更单')
    return
  }
  proxy?.$modal
    .confirm(`是否确认删除 ${delIds.length} 张草稿变更单？删除后明细快照一并清理，不可恢复。`)
    .then(() => delChange(delIds.join(',')))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

// ==================== 详情 ====================
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<PmcChangeOrder>({})

function handleView(row: PmcChangeOrder) {
  detail.value = {}
  detailVisible.value = true
  detailLoading.value = true
  getChange(row.id!)
    .then((res) => {
      detail.value = res.data ?? {}
    })
    .finally(() => {
      detailLoading.value = false
    })
}

// ==================== 审核 ====================
const auditVisible = ref(false)
const auditSubmitting = ref(false)
const auditTarget = ref<PmcChangeOrder>({})
const auditForm = reactive<{ approved: boolean | '', auditRemark: string }>({ approved: '', auditRemark: '' })

function handleAudit(row: PmcChangeOrder) {
  auditTarget.value = row
  auditForm.approved = ''
  auditForm.auditRemark = ''
  auditVisible.value = true
}

function submitAudit() {
  if (auditForm.approved === '') {
    proxy?.$modal.msgError('请选择审核结论')
    return
  }
  if (auditForm.approved === false && !auditForm.auditRemark.trim()) {
    proxy?.$modal.msgError('驳回必须填写审核意见')
    return
  }
  auditSubmitting.value = true
  auditChange(auditTarget.value.id!, {
    approved: auditForm.approved === true,
    auditRemark: auditForm.auditRemark.trim() || undefined,
  })
    .then(() => {
      proxy?.$modal.msgSuccess(auditForm.approved === true ? '审核通过，等待生效' : '已驳回')
      auditVisible.value = false
      getList()
    })
    .finally(() => {
      auditSubmitting.value = false
    })
}

// ==================== 生效（逐行写回，部分失败不回滚） ====================
const applyResultVisible = ref(false)
const applySubmitting = ref(false)
const applyResult = ref<PmcChangeApplyResult>({})

function handleApply(row: PmcChangeOrder) {
  const confirmText =
    row.changeType === 'CANCEL'
      ? `生效后将整体取消${bizLabel(row.sourceDocType)}「${row.sourceDocNo || row.id}」：关行并级联取消 PENDING 排程任务 / ` +
        '释放需求挂钩并按剩余覆盖量回落需求行状态；单事务执行，任一步失败整体回滚。是否继续？'
      : `生效后变更单【${row.changeNo}】的 ${row.lineCount ?? 0} 行新值将逐行写回${bizLabel(row.sourceDocType)}「${row.sourceDocNo || row.id}」；` +
        '已成功行不回滚，失败行可修正后重试。是否继续？'
  proxy?.$modal
    .confirm(confirmText)
    .then(() => {
      applySubmitting.value = true
      return applyChange(row.id!)
    })
    .then((res: AjaxResult<PmcChangeApplyResult>) => {
      applyResult.value = res.data ?? {}
      applyResultVisible.value = true
      getList()
    })
    .catch(() => {})
    .finally(() => {
      applySubmitting.value = false
    })
}

function applyRowClass({ row }: any): string {
  return row?.appliedFlag ? '' : 'apply-fail'
}

// ==================== 新建 / 修改对话框 ====================
interface ChangeLineRow {
  fieldName: string
  /** 按字段 valueType 绑定的原始输入（数字/日期串/文本），提交时统一转字符串 */
  value: any
}

const formVisible = ref(false)
const formTitle = ref('新建变更单')
const submitting = ref(false)
/** 编辑时记住原目标：不换目标则沿用，换目标则走下方选择器 */
const original = reactive<{ bizType: string; bizId: string; bizNo: string }>({ bizType: '', bizId: '', bizNo: '' })

const form = reactive<{
  id: string | undefined
  bizType: string
  changeType: string
  changeReason: string
  remark: string
  lines: ChangeLineRow[]
}>({
  id: undefined,
  bizType: '',
  changeType: '',
  changeReason: '',
  remark: '',
  lines: [],
})

/** 取消类：不填字段明细，生效时服务端整体取消目标对象（MPS 行关行+释放挂钩 / 任务取消） */
const isCancel = computed(() => form.changeType === 'CANCEL')

// ----- 目标对象：MPS 计划 → 明细行 -----
const mpsPlans = ref<PmcMpsPlan[]>([])
const mpsPlansError = ref(false)
const mpsPlansLoaded = ref(false)
const mpsLines = ref<PmcMpsLine[]>([])
const mpsLinesLoading = ref(false)
const pickedMpsPlanId = ref('')
const pickedMpsLineId = ref('')

function loadMpsPlans() {
  if (mpsPlansLoaded.value) return
  mpsPlansLoaded.value = true
  mpsPlansError.value = false
  listMpsPlan({ pageNum: 1, pageSize: 200, status: 'APPROVED' })
    .then((res) => {
      mpsPlans.value = res.rows ?? []
    })
    .catch(() => {
      mpsPlansError.value = true
      mpsPlansLoaded.value = false
    })
}

function onMpsPlanChange(planId: string) {
  pickedMpsLineId.value = ''
  mpsLines.value = []
  if (!planId) return
  mpsLinesLoading.value = true
  listMpsLines(planId)
    .then((res) => {
      // 只展示可被变更单指向的行；DRAFT 行应直接编辑计划、CLOSED 为终态，服务端一律拒绝
      mpsLines.value = res.data ?? []
    })
    .finally(() => {
      mpsLinesLoading.value = false
    })
}

const selectedMpsLine = computed<PmcMpsLine | undefined>(() =>
  mpsLines.value.find((l: PmcMpsLine) => l.id === pickedMpsLineId.value),
)
/** DRAFT/CLOSED 行选了就必被服务端拒绝 → 禁用并给出原因；取消类（CANCEL）额外拒绝已建单行 */
function mpsLineDisabledReason(line: PmcMpsLine): string {
  if (line.lineStatus === 'DRAFT') return '草稿行请直接编辑计划，无需变更单'
  if (line.lineStatus === 'CLOSED') return '行已关闭，不允许变更'
  if (isCancel.value && line.lineStatus === 'ORDERED') return '已建生产工单，请先在生产侧处理工单再取消'
  return ''
}

// ----- 目标对象：排程计划 → 排程任务 -----
const schedulePlans = ref<PmcSchedulePlan[]>([])
const schedulePlansError = ref(false)
const schedulePlansLoaded = ref(false)
const scheduleTasks = ref<PmcScheduleTask[]>([])
const scheduleTasksLoading = ref(false)
const pickedSchedulePlanId = ref('')
const pickedTaskId = ref('')

function loadSchedulePlans() {
  if (schedulePlansLoaded.value) return
  schedulePlansLoaded.value = true
  schedulePlansError.value = false
  listSchedulePlan({ pageNum: 1, pageSize: 200 })
    .then((res) => {
      schedulePlans.value = res.rows ?? []
    })
    .catch(() => {
      schedulePlansError.value = true
      schedulePlansLoaded.value = false
    })
}

function onSchedulePlanChange(planId: string) {
  pickedTaskId.value = ''
  scheduleTasks.value = []
  if (!planId) return
  scheduleTasksLoading.value = true
  getSchedulePlan(planId)
    .then((res) => {
      scheduleTasks.value = res.data?.tasks ?? []
    })
    .finally(() => {
      scheduleTasksLoading.value = false
    })
}

const selectedTask = computed<PmcScheduleTask | undefined>(() =>
  scheduleTasks.value.find((t: PmcScheduleTask) => t.id === pickedTaskId.value),
)
function taskDisabledReason(task: PmcScheduleTask): string {
  if (task.taskStatus === 'CANCELLED') return isCancel.value ? '任务已取消，不能重复取消' : '任务已取消，不允许变更'
  if (isCancel.value && task.taskStatus && task.taskStatus !== 'PENDING') {
    return '已建单/已下达，取消须在生产工单侧处理'
  }
  return ''
}
/** 已建单进执行的任务：数量/日期/车间须走生产工单侧，仅备注可改（对齐服务端守卫） */
const BEYOND_ORDERED = ['ORDERED', 'RELEASED', 'IN_PROGRESS', 'COMPLETED']
const taskBeyondOrdered = computed(() => {
  const st = selectedTask.value?.taskStatus
  return form.bizType === 'SCHEDULE_TASK' && !!st && BEYOND_ORDERED.includes(st)
})

// ----- 目标类型切换 / 提交目标 -----
/** 显式处理类型切换（不用 watch：编辑回填时先赋 bizType 会误清已回填的明细行） */
function onBizTypeChange(next: string) {
  pickedMpsPlanId.value = ''
  pickedMpsLineId.value = ''
  pickedSchedulePlanId.value = ''
  pickedTaskId.value = ''
  mpsLines.value = []
  scheduleTasks.value = []
  // 白名单随类型不同，已填行作废
  form.lines.forEach((row: ChangeLineRow) => {
    row.fieldName = ''
    row.value = undefined
  })
  if (next === 'MPS_LINE') loadMpsPlans()
  if (next === 'SCHEDULE_TASK') loadSchedulePlans()
}

/** 切换变更类型：从取消类切回普通类型时若无明细行则补一行（白名单取决于对象类型，未选类型时不动） */
function onChangeTypeChange(next: string) {
  if (next !== 'CANCEL' && form.bizType && availableFields.value.length > 0 && form.lines.length === 0) {
    addLineRow()
  }
}

const currentBizId = computed(() => {
  if (form.bizType === 'MPS_LINE') return pickedMpsLineId.value || (form.bizType === original.bizType ? original.bizId : '')
  if (form.bizType === 'SCHEDULE_TASK') return pickedTaskId.value || (form.bizType === original.bizType ? original.bizId : '')
  return ''
})

/** 对话框顶部「目标对象 + 当前值快照」回显（编辑未换目标时给单号提示） */
const targetSnapshot = computed<{ label: string; value: string }[]>(() => {
  const line = selectedMpsLine.value
  if (form.bizType === 'MPS_LINE' && line) {
    return [
      { label: '目标对象', value: `${fmt(line.materialCode)} ${fmt(line.materialName)}` },
      { label: '规格型号', value: fmt(line.specModel) },
      { label: '计划期间', value: `${fmt(line.periodStart)} ~ ${fmt(line.periodEnd)}` },
      { label: '当前计划数量', value: line.planQty == null ? '-' : Number(line.planQty).toFixed(6) },
      { label: '当前需求交期', value: fmt(line.requiredDate) },
      { label: '行状态', value: fmt(line.lineStatus) },
    ]
  }
  const task = selectedTask.value
  if (form.bizType === 'SCHEDULE_TASK' && task) {
    return [
      { label: '目标对象', value: `${fmt(task.materialCode)} ${fmt(task.materialName)}` },
      { label: '关联工单', value: fmt(task.productionOrderNo) },
      { label: '计划起止', value: `${fmt(task.planStartDate)} ~ ${fmt(task.planEndDate)}` },
      { label: '排程数量', value: task.scheduleQty == null ? '-' : Number(task.scheduleQty).toFixed(6) },
      { label: '车间/产线', value: fmt(task.workshopSiteName) },
      { label: '优先级', value: fmt(task.priority) },
      { label: '任务状态', value: fmt(task.taskStatus) },
    ]
  }
  return []
})

// ----- 变更行：字段白名单（按目标状态二次过滤） -----
const currentGroup = computed<PmcChangeFieldGroup | undefined>(() =>
  fieldGroups.value.find((g: PmcChangeFieldGroup) => g.bizType === form.bizType),
)
const availableFields = computed<PmcChangeFieldMeta[]>(() => {
  let fields = currentGroup.value?.fields ?? []
  const line = selectedMpsLine.value
  if (form.bizType === 'MPS_LINE' && line && (line.lineStatus === 'SCHEDULED' || line.lineStatus === 'ORDERED')) {
    // 服务端守卫：已排程/已建单行禁改 planQty（数量调整走排程切片）
    fields = fields.filter((f: PmcChangeFieldMeta) => f.fieldName !== 'planQty')
  }
  if (taskBeyondOrdered.value) {
    fields = fields.filter((f: PmcChangeFieldMeta) => f.fieldName === 'remark')
  }
  return fields
})
function fieldMeta(name: string): PmcChangeFieldMeta | undefined {
  return availableFields.value.find((f: PmcChangeFieldMeta) => f.fieldName === name)
}
/** 同一字段一行只能出现一次：其它行已选的字段在本行下拉里禁用 */
function fieldDisabled(fieldName: string, index: number): boolean {
  return form.lines.some((row: ChangeLineRow, i: number) => i !== index && row.fieldName === fieldName)
}
function addLineRow() {
  if (form.lines.length >= availableFields.value.length) {
    proxy?.$modal.msgWarning('可变更字段已全部添加，同一字段只能变更一次')
    return
  }
  form.lines.push({ fieldName: '', value: undefined })
}
function removeLineRow(index: number) {
  form.lines.splice(index, 1)
}
function onRowFieldChange(index: number) {
  // 控件类型随 valueType 变化，旧值必须作废
  form.lines[index].value = undefined
}

/** 目标对象当前值（仅新建且已选目标时可得，用于「新旧相同」前端预检） */
function currentValueText(fieldName: string): string | undefined {
  const line = selectedMpsLine.value
  if (form.bizType === 'MPS_LINE' && line) {
    if (fieldName === 'planQty') return line.planQty == null ? '' : String(line.planQty)
    if (fieldName === 'requiredDate') return line.requiredDate ?? ''
    if (fieldName === 'remark') return line.remark ?? ''
    return undefined
  }
  const task = selectedTask.value
  if (form.bizType === 'SCHEDULE_TASK' && task) {
    if (fieldName === 'scheduleQty') return task.scheduleQty == null ? '' : String(task.scheduleQty)
    if (fieldName === 'planStartDate') return task.planStartDate ?? ''
    if (fieldName === 'planEndDate') return task.planEndDate ?? ''
    if (fieldName === 'workshopSiteId') return task.workshopSiteId ?? ''
    if (fieldName === 'priority') return task.priority == null ? '' : String(task.priority)
    if (fieldName === 'remark') return task.remark ?? ''
    return undefined
  }
  return undefined
}

function sameValue(meta: PmcChangeFieldMeta, a: string, b: string): boolean {
  if (meta.valueType === 'DECIMAL') {
    const x = parseFloat(a)
    const y = parseFloat(b)
    if (!Number.isNaN(x) && !Number.isNaN(y)) return x === y
  }
  return a.trim() === b.trim()
}

function toText(value: any): string {
  return value == null ? '' : String(value).trim()
}

/** 提交前逐行校验（白名单/必填/去重/范围/新旧不同），返回规范化行；失败返回 null 并已弹提示 */
function buildLines(): PmcChangeLineSave[] | null {
  if (form.lines.length === 0) {
    proxy?.$modal.msgError('至少添加一行变更明细')
    return null
  }
  const seen = new Set<string>()
  const rows: PmcChangeLineSave[] = []
  for (const row of form.lines) {
    const meta = row.fieldName ? fieldMeta(row.fieldName) : undefined
    if (!meta) {
      proxy?.$modal.msgError('存在未选择或不在白名单内的变更字段，请检查变更明细')
      return null
    }
    if (seen.has(meta.fieldName)) {
      proxy?.$modal.msgError(`同一字段只能变更一行：${meta.fieldLabel} 重复`)
      return null
    }
    seen.add(meta.fieldName)
    const text = toText(row.value)
    if (meta.required && text === '') {
      proxy?.$modal.msgError(`${meta.fieldLabel} 的新值不能为空`)
      return null
    }
    if (text !== '') {
      if ((meta.valueType === 'DECIMAL' || meta.valueType === 'INTEGER' || meta.valueType === 'LONG') && !/^-?\d+(\.\d+)?$/.test(text)) {
        proxy?.$modal.msgError(`${meta.fieldLabel} 必须为合法数字`)
        return null
      }
      if (meta.fieldName === 'scheduleQty' && parseFloat(text) <= 0) {
        proxy?.$modal.msgError('排程数量必须大于 0')
        return null
      }
      if (meta.fieldName === 'planQty' && parseFloat(text) < 0) {
        proxy?.$modal.msgError('计划生产数量不能为负数')
        return null
      }
      if (meta.fieldName === 'priority') {
        const p = parseInt(text, 10)
        if (p < 1 || p > 9) {
          proxy?.$modal.msgError('优先级必须为 1-9')
          return null
        }
      }
      const old = currentValueText(meta.fieldName)
      if (old !== undefined && sameValue(meta, old, text)) {
        proxy?.$modal.msgError(`${meta.fieldLabel} 的新值与当前值相同，无需变更`)
        return null
      }
    }
    rows.push({ fieldName: meta.fieldName, newValue: text })
  }
  // 排程任务日期跨字段一致性（新值 vs 新值 / 当前值组合），对齐服务端 validateDatePair
  const startRow = rows.find((r) => r.fieldName === 'planStartDate')
  const endRow = rows.find((r) => r.fieldName === 'planEndDate')
  if (form.bizType === 'SCHEDULE_TASK' && startRow && endRow && startRow.newValue && endRow.newValue && endRow.newValue < startRow.newValue) {
    proxy?.$modal.msgError('计划完工日期必须 ≥ 计划开工日期（同一变更单内的新值组合）')
    return null
  }
  return rows
}

function submitForm() {
  if (!form.bizType) {
    proxy?.$modal.msgError('请先选择被变更对象类型')
    return
  }
  const bizId = currentBizId.value
  if (!bizId) {
    proxy?.$modal.msgError('请选择目标对象（MPS 明细行 / 排程任务）')
    return
  }
  if (!form.changeType) {
    proxy?.$modal.msgError('请选择变更类型')
    return
  }
  const reason = form.changeReason.trim()
  if (!reason) {
    proxy?.$modal.msgError('变更原因不能为空')
    return
  }
  if (reason.length > 500) {
    proxy?.$modal.msgError('变更原因不能超过 500 字')
    return
  }
  const lines = isCancel.value ? [] : buildLines()
  if (!lines) return
  const payload: PmcChangeSaveRequest = {
    id: form.id,
    bizType: form.bizType,
    bizId,
    changeType: form.changeType,
    changeReason: reason,
    remark: form.remark.trim() || undefined,
    lines,
  }
  submitting.value = true
  const req = form.id ? updateChange(payload) : addChange(payload)
  req
    .then(() => {
      proxy?.$modal.msgSuccess(form.id ? '保存成功，old 值快照已由服务端回填' : '新建成功（草稿），请提交审核')
      formVisible.value = false
      getList()
    })
    .finally(() => {
      submitting.value = false
    })
}

/** 编辑回填：明细值按 valueType 转成控件类型；old 值不回传（服务端重新快照） */
function prefillLines(order: PmcChangeOrder) {
  form.lines = (order.lines ?? []).map((line) => {
    const meta = fieldGroups.value.find((g: PmcChangeFieldGroup) => g.bizType === order.sourceDocType)?.fields.find((f: PmcChangeFieldMeta) => f.fieldName === line.fieldName)
    let value: any = line.newValue ?? ''
    if (meta && (meta.valueType === 'DECIMAL' || meta.valueType === 'INTEGER')) {
      const num = line.newValue == null ? NaN : Number(line.newValue)
      value = Number.isNaN(num) ? undefined : num
    }
    return { fieldName: line.fieldName ?? '', value }
  })
  // 取消类没有字段行，不补空行
  if (form.lines.length === 0 && !isCancel.value) addLineRow()
}

function handleAdd() {
  if (fieldsFailed.value) {
    proxy?.$modal.msgError('可变更字段白名单加载失败，请通过右上角刷新重试后再新建')
    return
  }
  formTitle.value = '新建变更单'
  form.id = undefined
  form.bizType = ''
  form.changeType = ''
  form.changeReason = ''
  form.remark = ''
  form.lines = []
  original.bizType = ''
  original.bizId = ''
  original.bizNo = ''
  pickedMpsPlanId.value = ''
  pickedMpsLineId.value = ''
  pickedSchedulePlanId.value = ''
  pickedTaskId.value = ''
  mpsLines.value = []
  scheduleTasks.value = []
  formVisible.value = true
}

function handleEdit(row: PmcChangeOrder) {
  if (fieldsFailed.value) {
    proxy?.$modal.msgError('可变更字段白名单加载失败，请通过右上角刷新重试后再编辑')
    return
  }
  formTitle.value = `修改变更单 ${row.changeNo ?? ''}`
  formVisible.value = true
  getChange(row.id!)
    .then((res) => {
      const order = res.data ?? {}
      form.id = order.id
      form.bizType = order.sourceDocType ?? ''
      form.changeType = order.changeType ?? ''
      form.changeReason = order.changeReason ?? ''
      form.remark = order.remark ?? ''
      original.bizType = order.sourceDocType ?? ''
      original.bizId = order.sourceDocId ?? ''
      original.bizNo = order.sourceDocNo ?? ''
      pickedMpsPlanId.value = ''
      pickedMpsLineId.value = ''
      pickedSchedulePlanId.value = ''
      pickedTaskId.value = ''
      mpsLines.value = []
      scheduleTasks.value = []
      if (form.bizType === 'MPS_LINE') loadMpsPlans()
      if (form.bizType === 'SCHEDULE_TASK') loadSchedulePlans()
      prefillLines(order)
    })
    .catch(() => {
      formVisible.value = false
    })
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" v-show="showSearch" :model="queryParams" inline>
      <el-form-item label="变更单号" prop="changeNo">
        <el-input v-model="queryParams.changeNo" placeholder="CHG- 单号，模糊" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="变更类型" prop="changeType">
        <el-select v-model="queryParams.changeType" placeholder="全部" clearable style="width: 140px">
          <el-option v-for="item in erp_pmc_change_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="来源类型" prop="sourceDocType">
        <el-select v-model="queryParams.sourceDocType" placeholder="全部" clearable style="width: 150px">
          <el-option v-for="item in sourceTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="来源单号" prop="sourceDocNo">
        <el-input v-model="queryParams.sourceDocNo" placeholder="目标对象单号，模糊" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="审核状态" prop="auditStatus">
        <el-select v-model="queryParams.auditStatus" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in erp_pmc_audit_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="生效状态" prop="effectStatus">
        <el-select v-model="queryParams.effectStatus" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in erp_pmc_effect_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-alert
      v-if="fieldsFailed"
      type="warning"
      :closable="false"
      show-icon
      class="mb8"
      title="可变更字段白名单（/pmc/change/fields）加载失败：新建与修改已禁用，请点击右上角刷新重试"
    />

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pmc:change:add']" type="primary" plain icon="Plus" :disabled="fieldsFailed" @click="handleAdd">
          新建
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          v-hasPermi="['pmc:change:remove']"
          type="danger"
          plain
          icon="Delete"
          :disabled="multiple"
          @click="handleDelete()"
        >
          删除
        </el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="handleRefresh" />
    </el-row>

    <el-table
      v-loading="loading"
      :data="list"
      border
      :empty-text="
        fieldsFailed
          ? '暂无变更单（字段白名单加载失败，请先刷新恢复）'
          : '暂无变更单：已审核的 MPS 行 / 排程任务需改字段时，点左上角「新建」发起变更单，走提交 → 审核 → 生效闭环'
      "
      @selection-change="handleSelectionChange"
    >
      <el-table-column type="selection" width="50" align="center" :selectable="selectableRow" />
      <el-table-column label="变更单号" prop="changeNo" width="160" show-overflow-tooltip />
      <el-table-column label="变更类型" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_change_type" :value="scope.row.changeType" />
        </template>
      </el-table-column>
      <el-table-column label="来源对象" width="120" align="center">
        <template #default="scope">{{ bizLabel(scope.row.sourceDocType) }}</template>
      </el-table-column>
      <el-table-column label="来源单号" prop="sourceDocNo" min-width="170" show-overflow-tooltip>
        <template #default="scope">{{ fmt(scope.row.sourceDocNo) }}</template>
      </el-table-column>
      <el-table-column label="审核状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_audit_status" :value="scope.row.auditStatus" />
        </template>
      </el-table-column>
      <el-table-column label="生效状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_effect_status" :value="scope.row.effectStatus" />
        </template>
      </el-table-column>
      <el-table-column label="行数" width="70" align="center">
        <template #default="scope">{{ scope.row.lineCount ?? 0 }}</template>
      </el-table-column>
      <el-table-column label="变更原因" prop="changeReason" min-width="180" show-overflow-tooltip />
      <el-table-column label="申请人" prop="applyBy" width="100" show-overflow-tooltip>
        <template #default="scope">{{ fmt(scope.row.applyBy) }}</template>
      </el-table-column>
      <el-table-column label="申请时间" width="160" align="center">
        <template #default="scope">{{ fmt(scope.row.applyTime) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="250" align="center" fixed="right">
        <template #default="scope">
          <template v-if="isDraft(scope.row)">
            <el-button v-hasPermi="['pmc:change:edit']" link type="primary" :disabled="fieldsFailed" @click="handleEdit(scope.row)">
              修改
            </el-button>
            <el-button v-hasPermi="['pmc:change:edit']" link type="warning" @click="handleSubmit(scope.row)">提交</el-button>
            <el-button v-hasPermi="['pmc:change:remove']" link type="danger" @click="handleDelete(scope.row)">删除</el-button>
          </template>
          <template v-else-if="isPending(scope.row)">
            <el-button v-hasPermi="['pmc:change:audit']" link type="success" @click="handleAudit(scope.row)">审核</el-button>
            <el-button v-hasPermi="['pmc:change:query']" link type="info" @click="handleView(scope.row)">查看</el-button>
          </template>
          <template v-else-if="canApply(scope.row)">
            <el-button
              v-hasPermi="['pmc:change:apply']"
              link
              type="primary"
              :loading="applySubmitting"
              @click="handleApply(scope.row)"
            >
              {{ scope.row.effectStatus === 'FAILED' ? '重试生效' : '生效' }}
            </el-button>
            <el-button v-hasPermi="['pmc:change:query']" link type="info" @click="handleView(scope.row)">查看</el-button>
          </template>
          <template v-else>
            <el-button v-hasPermi="['pmc:change:query']" link type="info" @click="handleView(scope.row)">查看</el-button>
          </template>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="queryParams.pageNum" v-model:limit="queryParams.pageSize" :total="total" @pagination="getList" />

    <!-- 新建 / 修改 -->
    <el-dialog v-model="formVisible" :title="formTitle" width="960px" append-to-body :close-on-click-outside="false">
      <el-form label-width="110px">
        <el-form-item label="对象类型" required>
          <el-radio-group v-model="form.bizType" @change="onBizTypeChange">
            <el-radio v-for="g in fieldGroups" :key="g.bizType" :value="g.bizType">{{ g.bizLabel }}</el-radio>
          </el-radio-group>
          <span v-if="!form.bizType" class="form-tip">一张变更单锁定一个目标对象，先选类型再选对象</span>
        </el-form-item>

        <template v-if="form.bizType === 'MPS_LINE'">
          <el-form-item label="MPS 计划">
            <el-select v-model="pickedMpsPlanId" filterable placeholder="仅已审核计划" style="width: 380px" @change="onMpsPlanChange">
              <el-option v-for="p in mpsPlans" :key="p.id" :label="[p.planNo, p.planName].filter(Boolean).join(' - ')" :value="p.id!" />
            </el-select>
            <span v-if="mpsPlansError" class="form-tip err">MPS 计划加载失败：需要 pmc:mps:list 权限，或稍后重试</span>
          </el-form-item>
          <el-form-item label="计划明细行">
            <el-select
              v-model="pickedMpsLineId"
              filterable
              :loading="mpsLinesLoading"
              :disabled="!pickedMpsPlanId"
              placeholder="先选计划，再选明细行"
              style="width: 640px"
            >
              <el-option
                v-for="l in mpsLines"
                :key="l.id"
                :label="`${l.materialCode || ''} ${l.materialName || ''} | ${l.periodStart || '?'}~${l.periodEnd || '?'} | 计划量 ${l.planQty ?? '-'}`"
                :value="l.id!"
                :disabled="!!mpsLineDisabledReason(l)"
              >
                <div class="line-option">
                  <span>{{ l.materialCode }} {{ l.materialName }} · 期间 {{ l.periodStart }} ~ {{ l.periodEnd }}</span>
                  <span class="line-option-right">
                    计划量 {{ l.planQty ?? '-' }}
                    <dict-tag :options="erp_pmc_mps_line_status" :value="l.lineStatus" />
                    <span v-if="mpsLineDisabledReason(l)" class="line-option-tip">{{ mpsLineDisabledReason(l) }}</span>
                  </span>
                </div>
              </el-option>
            </el-select>
          </el-form-item>
        </template>

        <template v-if="form.bizType === 'SCHEDULE_TASK'">
          <el-form-item label="排程计划">
            <el-select v-model="pickedSchedulePlanId" filterable placeholder="选择排程计划" style="width: 380px" @change="onSchedulePlanChange">
              <el-option
                v-for="p in schedulePlans"
                :key="p.id"
                :label="[p.planNo, p.planName].filter(Boolean).join(' - ')"
                :value="p.id!"
              />
            </el-select>
            <span v-if="schedulePlansError" class="form-tip err">排程计划加载失败：需要 pmc:schedule:list 权限，或稍后重试</span>
          </el-form-item>
          <el-form-item label="排程任务">
            <el-select
              v-model="pickedTaskId"
              filterable
              :loading="scheduleTasksLoading"
              :disabled="!pickedSchedulePlanId"
              placeholder="先选计划，再选任务"
              style="width: 640px"
            >
              <el-option
                v-for="t in scheduleTasks"
                :key="t.id"
                :label="`行${t.lineNo ?? '-'} ${t.materialCode || ''} ${t.materialName || ''} | ${t.planStartDate || '?'}~${t.planEndDate || '?'} | ${t.taskStatus || ''}`"
                :value="t.id!"
                :disabled="!!taskDisabledReason(t)"
              >
                <div class="line-option">
                  <span>
                    工单 {{ t.productionOrderNo || '-' }} · {{ t.materialCode }} {{ t.materialName }} ·
                    {{ t.planStartDate }} ~ {{ t.planEndDate }}
                  </span>
                  <span class="line-option-right">
                    <dict-tag :options="erp_pmc_schedule_task_status" :value="t.taskStatus" />
                    <span v-if="taskDisabledReason(t)" class="line-option-tip">{{ taskDisabledReason(t) }}</span>
                  </span>
                </div>
              </el-option>
            </el-select>
            <div v-if="taskBeyondOrdered" class="form-tip">
              该任务已建单/已下达，数量、日期、车间须在生产工单侧调整，变更单仅允许修改备注（服务端同规则）
            </div>
          </el-form-item>
        </template>

        <!-- 目标对象 + 当前值快照回显 -->
        <el-descriptions v-if="targetSnapshot.length" :column="3" size="small" border class="snapshot">
          <el-descriptions-item v-for="item in targetSnapshot" :key="item.label" :label="item.label">{{ item.value }}</el-descriptions-item>
        </el-descriptions>
        <div v-else-if="form.id && original.bizNo" class="form-tip" style="margin: 0 0 12px 110px">
          当前目标对象：{{ bizLabel(form.bizType) }}「{{ original.bizNo }}」（保存时服务端按目标对象重新快照 old 值；上方重选对象可换目标）
        </div>

        <el-form-item v-if="!isCancel" label="变更明细" required>
          <div class="lines-block">
            <el-table :data="form.lines" size="small" border empty-text="先选定目标对象，再添加要修改的字段">
              <el-table-column label="变更字段" width="240">
                <template #default="scope">
                  <el-select
                    v-model="form.lines[scope.$index].fieldName"
                    placeholder="来自服务端白名单"
                    style="width: 100%"
                    :disabled="!currentBizId && !form.id"
                    @change="onRowFieldChange(scope.$index)"
                  >
                    <el-option
                      v-for="f in availableFields"
                      :key="f.fieldName"
                      :label="f.fieldLabel"
                      :value="f.fieldName"
                      :disabled="fieldDisabled(f.fieldName, scope.$index)"
                    />
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column label="变更后新值" min-width="300">
                <template #default="scope">
                  <template v-if="fieldMeta(form.lines[scope.$index].fieldName)">
                    <el-input-number
                      v-if="fieldMeta(form.lines[scope.$index].fieldName)!.valueType === 'DECIMAL'"
                      v-model="form.lines[scope.$index].value"
                      :precision="6"
                      :controls="false"
                      :placeholder="fieldMeta(form.lines[scope.$index].fieldName)!.valueRange || '请输入数字'"
                      style="width: 100%"
                    />
                    <el-input-number
                      v-else-if="fieldMeta(form.lines[scope.$index].fieldName)!.valueType === 'INTEGER'"
                      v-model="form.lines[scope.$index].value"
                      :precision="0"
                      :controls="false"
                      :placeholder="fieldMeta(form.lines[scope.$index].fieldName)!.valueRange || '请输入整数'"
                      style="width: 100%"
                    />
                    <el-date-picker
                      v-else-if="fieldMeta(form.lines[scope.$index].fieldName)!.valueType === 'DATE'"
                      v-model="form.lines[scope.$index].value"
                      type="date"
                      value-format="YYYY-MM-DD"
                      :placeholder="fieldMeta(form.lines[scope.$index].fieldName)!.valueRange || 'yyyy-MM-dd'"
                      style="width: 100%"
                    />
                    <el-input
                      v-else
                      v-model="form.lines[scope.$index].value"
                      :maxlength="500"
                      :placeholder="fieldMeta(form.lines[scope.$index].fieldName)!.valueRange || '请输入新值'"
                    />
                  </template>
                  <el-input v-else :model-value="''" disabled placeholder="请先选择变更字段" />
                </template>
              </el-table-column>
              <el-table-column label="提示" min-width="200">
                <template #default="scope">
                  <span class="form-tip">{{ fieldMeta(form.lines[scope.$index].fieldName)?.valueRange || 'old 值由服务端按目标对象当前值快照' }}</span>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="70" align="center">
                <template #default="scope">
                  <el-button link type="danger" @click="removeLineRow(scope.$index)">移除</el-button>
                </template>
              </el-table-column>
            </el-table>
            <div class="lines-toolbar">
              <el-button
                type="primary"
                plain
                size="small"
                icon="Plus"
                :disabled="!form.bizType || availableFields.length === 0"
                @click="addLineRow"
              >
                添加变更行
              </el-button>
              <span class="form-tip">同一字段只能变更一行；old 值与行号由服务端回填，无需（也不允许）填写</span>
            </div>
          </div>
        </el-form-item>

        <!-- 取消类：不填字段明细，生效时整体取消目标对象 -->
        <el-form-item v-else label="取消说明">
          <el-alert type="warning" :closable="false" show-icon>
            <template #title>取消类变更单不填写字段明细，生效时整体取消目标对象（单事务，失败整体回滚）</template>
            <div class="form-tip" style="line-height: 1.8">
              MPS 明细行：APPROVED / SCHEDULED 行关闭为 CLOSED；其下 PENDING 排程任务级联取消，需求挂钩全部释放，
              需求行按剩余覆盖量回落为 OPEN / PARTIAL / PLANNED；已建生产工单（ORDERED）的行不允许从计划侧取消。<br />
              排程任务：仅 PENDING 任务可取消为 CANCELLED；若它是所属 MPS 行的最后一个任务，行状态由 SCHEDULED 复位为 APPROVED。
            </div>
          </el-alert>
        </el-form-item>

        <!-- 排除字段：让业务知道状态/快照/数量合计类字段为什么不能改 -->
        <el-form-item v-if="currentGroup && currentGroup.excludedFields.length" label="不可变更字段">
          <div class="excluded-block">
            <el-tooltip v-for="x in currentGroup.excludedFields" :key="x.fieldName" :content="x.valueRange || '由系统维护'" placement="top">
              <el-tag type="info" size="small" class="excluded-tag">{{ x.fieldLabel }}</el-tag>
            </el-tooltip>
            <span class="form-tip">悬停查看排除原因（状态推进、系统发号、运算快照等由服务端维护）</span>
          </div>
        </el-form-item>

        <el-form-item label="变更类型" required>
          <el-select v-model="form.changeType" placeholder="字典 erp_pmc_change_type" style="width: 220px" @change="onChangeTypeChange">
            <el-option v-for="item in erp_pmc_change_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因" required>
          <el-input
            v-model="form.changeReason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="必填，≤ 500 字：为什么要改（交期变化/需求调整等），审核人据此判断"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="可选，单据备注" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <!-- 审核 -->
    <el-dialog v-model="auditVisible" title="审核变更单" width="560px" append-to-body>
      <el-descriptions :column="1" size="small" border class="snapshot">
        <el-descriptions-item label="变更单号">{{ fmt(auditTarget.changeNo) }}</el-descriptions-item>
        <el-descriptions-item label="目标对象">
          {{ bizLabel(auditTarget.sourceDocType) }} · {{ fmt(auditTarget.sourceDocNo) }}
        </el-descriptions-item>
        <el-descriptions-item label="变更类型">
          <dict-tag :options="erp_pmc_change_type" :value="auditTarget.changeType" />
        </el-descriptions-item>
        <el-descriptions-item label="变更原因">{{ fmt(auditTarget.changeReason) }}</el-descriptions-item>
      </el-descriptions>
      <el-form label-width="90px" class="audit-form">
        <el-form-item label="审核结论" required>
          <el-radio-group v-model="auditForm.approved">
            <el-radio :value="true">通过（进入待生效）</el-radio>
            <el-radio :value="false">驳回（记录意见，不再生效）</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="审核意见" :required="auditForm.approved === false">
          <el-input
            v-model="auditForm.auditRemark"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            :placeholder="auditForm.approved === false ? '驳回必填：说明不通过的原因' : '可选：通过意见/生效注意事项'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="auditVisible = false">取消</el-button>
        <el-button type="primary" :loading="auditSubmitting" @click="submitAudit">提交审核结论</el-button>
      </template>
    </el-dialog>

    <!-- 生效结果 -->
    <el-dialog v-model="applyResultVisible" title="生效结果" width="760px" append-to-body>
      <el-descriptions :column="2" size="small" border class="snapshot">
        <el-descriptions-item label="变更单号">{{ fmt(applyResult.changeNo) }}</el-descriptions-item>
        <el-descriptions-item label="生效状态">
          <dict-tag :options="erp_pmc_effect_status" :value="applyResult.effectStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="本次处理行数">{{ applyResult.totalLines ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="成功 / 失败">
          <span class="ok-count">{{ applyResult.appliedCount ?? 0 }}</span> /
          <span class="fail-count">{{ applyResult.failedCount ?? 0 }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="结果说明" :span="2">{{ fmt(applyResult.effectMessage) }}</el-descriptions-item>
      </el-descriptions>
      <div class="block-title">逐行结果（已成功行不回滚，可修正后重试补失败行）</div>
      <el-table :data="applyResult.lines || []" size="small" border :row-class-name="applyRowClass">
        <el-table-column label="行号" prop="lineNo" width="70" align="center" />
        <el-table-column label="变更字段" prop="fieldLabel" width="150" />
        <el-table-column label="结果" width="90" align="center">
          <template #default="scope">
            <el-tag size="small" :type="scope.row.appliedFlag ? 'success' : 'danger'">
              {{ scope.row.appliedFlag ? '已生效' : '失败' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="说明" prop="applyResult" min-width="260" show-overflow-tooltip />
      </el-table>
      <template #footer>
        <el-button type="primary" @click="applyResultVisible = false">知道了</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-dialog v-model="detailVisible" title="变更单详情" width="920px" append-to-body>
      <div v-loading="detailLoading">
        <el-descriptions :column="2" size="small" border class="snapshot">
          <el-descriptions-item label="变更单号">{{ fmt(detail.changeNo) }}</el-descriptions-item>
          <el-descriptions-item label="变更类型">
            <dict-tag :options="erp_pmc_change_type" :value="detail.changeType" />
          </el-descriptions-item>
          <el-descriptions-item label="目标对象">
            {{ bizLabel(detail.sourceDocType) }} · {{ fmt(detail.sourceDocNo) }}
          </el-descriptions-item>
          <el-descriptions-item label="行数">{{ detail.lineCount ?? (detail.lines || []).length }}</el-descriptions-item>
          <el-descriptions-item label="审核状态">
            <dict-tag :options="erp_pmc_audit_status" :value="detail.auditStatus" />
          </el-descriptions-item>
          <el-descriptions-item label="生效状态">
            <dict-tag :options="erp_pmc_effect_status" :value="detail.effectStatus" />
          </el-descriptions-item>
          <el-descriptions-item label="申请人 / 时间">{{ fmt(detail.applyBy) }} {{ fmt(detail.applyTime) }}</el-descriptions-item>
          <el-descriptions-item label="审核人 / 时间">{{ fmt(detail.auditBy) }} {{ fmt(detail.auditTime) }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.auditStatus === 'REJECTED'" label="审核意见" :span="2">
            <span class="reject-remark">{{ fmt(detail.auditRemark) }}</span>
          </el-descriptions-item>
          <el-descriptions-item v-else-if="detail.auditRemark" label="审核意见" :span="2">
            {{ detail.auditRemark }}
          </el-descriptions-item>
          <el-descriptions-item label="生效时间">{{ fmt(detail.effectTime) }}</el-descriptions-item>
          <el-descriptions-item label="创建人">{{ fmt(detail.createBy) }}</el-descriptions-item>
          <el-descriptions-item label="生效说明" :span="2">{{ fmt(detail.effectMessage) }}</el-descriptions-item>
          <el-descriptions-item label="变更原因" :span="2">{{ fmt(detail.changeReason) }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.remark" label="备注" :span="2">{{ detail.remark }}</el-descriptions-item>
        </el-descriptions>
        <div class="block-title">变更明细（字段中文名 · 旧值 → 新值 · 逐行生效痕迹）</div>
        <el-table :data="detail.lines || []" size="small" border>
          <el-table-column label="行号" prop="lineNo" width="70" align="center" />
          <el-table-column label="变更字段" width="140">
            <template #default="scope">{{ fmt(scope.row.fieldLabel) }}<span class="field-code">({{ scope.row.fieldName }})</span></template>
          </el-table-column>
          <el-table-column label="旧值 → 新值" min-width="220">
            <template #default="scope">
              <span class="old-value">{{ scope.row.oldValue || '-' }}</span>
              <span class="arrow">→</span>
              <span class="new-value">{{ scope.row.newValue || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="生效" width="80" align="center">
            <template #default="scope">
              <el-tag size="small" :type="scope.row.appliedFlag ? 'success' : 'info'">
                {{ scope.row.appliedFlag ? '已生效' : '未生效' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="生效时间" width="160" align="center">
            <template #default="scope">{{ fmt(scope.row.applyTime) }}</template>
          </el-table-column>
          <el-table-column label="逐行结果" prop="applyResult" min-width="200" show-overflow-tooltip>
            <template #default="scope">{{ fmt(scope.row.applyResult) }}</template>
          </el-table-column>
        </el-table>
        <el-empty v-if="!detailLoading && !(detail.lines || []).length" description="本单暂无明细行" :image-size="60" />
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
  margin-left: 8px;
}

.form-tip.err {
  color: #f56c6c;
  margin-left: 8px;
}

.snapshot {
  margin-bottom: 14px;
}

.block-title {
  margin: 12px 0 8px;
  font-weight: 600;
  color: #303133;
}

.lines-block {
  width: 100%;
}

.lines-toolbar {
  margin-top: 8px;
  display: flex;
  align-items: center;
}

.excluded-block {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.excluded-tag {
  cursor: help;
}

.line-option {
  display: flex;
  justify-content: space-between;
  gap: 16px;
}

.line-option-right {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #909399;
  font-size: 12px;
}

.line-option-tip {
  color: #f56c6c;
}

.audit-form {
  margin-top: 12px;
}

.ok-count {
  color: #67c23a;
  font-weight: 600;
}

.fail-count {
  color: #f56c6c;
  font-weight: 600;
}

.field-code {
  color: #909399;
  font-size: 12px;
  margin-left: 4px;
}

.old-value {
  color: #909399;
  text-decoration: line-through;
}

.arrow {
  margin: 0 6px;
  color: #409eff;
}

.new-value {
  color: #303133;
  font-weight: 600;
}

.reject-remark {
  color: #f56c6c;
}

.el-table :deep(.apply-fail) {
  color: #f56c6c;
}
</style>
