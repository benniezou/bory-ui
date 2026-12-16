<script setup lang="ts" name="ProjectBudget">
/**
 * 项目预算（预算主档 + 明细 + 阶段/月度分配 + 调整）
 *
 * - 一项目一预算（服务端活行唯一键 project_id）：草稿可编辑/删除/生效，生效后改金额只能走「预算调整」
 * - 状态机：DRAFT → ACTIVE（生成 submitted/approved 快照）→ FROZEN（仅 edit 权限，原因写入备注）
 * - 预算总额一律由服务端按明细合计重算，表单里的合计仅作录入参考
 * - 明细金额 = 数量 × 单价自动带出，允许手工改写；明细整表替换（行号由服务端按顺序重排）
 * - 分配按明细整体替换（PUT /pm/budget/{budgetId}/allocation）：阶段与月份二选一、同维度不可重复，
 *   金额合计与明细预算额的差异只提示不阻断，超限/重复最终以服务端校验为准
 * - 调整仅 ACTIVE 可用，提交后 budget_version 自增并写调整履历（保存也会清空原分配，需重新维护）
 * - 权限与控制器一致：list/query/add/edit/remove + allocation/change（生效、冻结复用 edit）
 */
import type {
  ProjectBudget,
  ProjectBudgetAllocation,
  ProjectBudgetAllocationLine,
  ProjectBudgetChangeQuery,
  ProjectBudgetChangeRecord,
  ProjectBudgetDetail,
  ProjectBudgetForm,
  ProjectBudgetItem,
  ProjectBudgetItemForm,
  ProjectBudgetQuery,
} from '@/types/api/plm/budget'
import type { ProjectPhase } from '@/types/api/plm/phase'
import type { Project } from '@/types/api/plm/project'
import { ElMessageBox } from 'element-plus'
import { useRoute } from 'vue-router'
import {
  activateBudget,
  addBudget,
  changeBudget,
  delBudget,
  freezeBudget,
  getBudget,
  listBudget,
  listBudgetChanges,
  saveBudgetAllocation,
  updateBudget,
} from '@/api/plm/budget'
import { listProjectPhases } from '@/api/plm/phase'
import { getProject } from '@/api/plm/project'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'

const { proxy } = getCurrentInstance() as any
const route = useRoute()

const { erp_pm_budget_status, erp_pm_cost_category, erp_pm_budget_change_status } = useDict(
  'erp_pm_budget_status',
  'erp_pm_cost_category',
  'erp_pm_budget_change_status',
)

/* ================= 查询与列表 ================= */

const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProjectBudget[]>([])
const total = ref(0)

const queryProjectRef = ref()
const initialProjectId = typeof route.query.projectId === 'string' ? route.query.projectId : undefined

const query = reactive<ProjectBudgetQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: initialProjectId,
  status: undefined,
})

/** 项目ID → 项目主档缓存（预算行只落 projectId，名称按需回查） */
const projectCache = reactive<Record<string, Project>>({})

function projectLabel(id?: string): string {
  if (!id) return '-'
  const project = projectCache[id]
  if (!project) return String(id)
  return [project.projectNo, project.projectName].filter(Boolean).join(' - ')
}

/**
 * 按需回查项目主档：预算行只落 projectId。
 * 传入 selectRef 时用项目名作为关键字重载下拉选项，避免 ProjectSelect 回显裸 ID。
 */
function ensureProject(id?: string, selectRef?: any) {
  if (!id) return
  const cached = projectCache[id]
  if (cached) {
    selectRef?.value?.reload?.(cached.projectName)
    return
  }
  getProject(id)
    .then((res) => {
      const project = res.data
      if (!project) return
      projectCache[project.id || id] = project
      selectRef?.value?.reload?.(project.projectName)
    })
    .catch(() => {})
}

function fmtAmount(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toFixed(2)
}

function fmtDateTime(value?: string | null): string {
  if (!value) return '-'
  return String(value).replace('T', ' ').slice(0, 19)
}

/** useDict 选项查标签（模板里 options 已自动解包为数组） */
function dictLabel(options: any, value?: string | number): string {
  if (value === undefined || value === null || value === '') return '-'
  const hit = (options || []).find((item: any) => String(item.value) === String(value))
  return hit ? hit.label : String(value)
}

function isDraft(row: ProjectBudget): boolean {
  return row.status === 'DRAFT'
}

function isActive(row: ProjectBudget): boolean {
  return row.status === 'ACTIVE'
}

/** 分配：仅草稿或生效可维护（与 BudgetServiceImpl.saveAllocations 一致） */
function canAllocate(row: ProjectBudget): boolean {
  return isDraft(row) || isActive(row)
}

/** 履历：只有发生过调整（budget_version > 1）才有记录 */
function canShowHistory(row: ProjectBudget): boolean {
  return Number(row.budgetVersion || 1) > 1
}

function getList() {
  loading.value = true
  listBudget({ ...query })
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
      list.value.forEach((row: ProjectBudget) => ensureProject(row.projectId))
    })
    .catch(() => {})
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy?.resetForm('queryRef')
  query.projectId = undefined
  query.status = undefined
  handleQuery()
}

/* ================= 新建 / 编辑 / 调整弹窗（复用明细编辑表格） ================= */

interface BudgetItemRow extends ProjectBudgetItemForm {
  key: number
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit' | 'change'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref()
const formProjectRef = ref()

const form = reactive({
  projectId: undefined as string | undefined,
  currency: 'CNY',
  remark: '',
  changeReason: '',
})

/** 编辑/调整时的预算主档快照（乐观锁 version、budgetVersion、调整前总额都取自详情） */
const sourceBudget = ref<ProjectBudget>({})
const rows = ref<BudgetItemRow[]>([])

const formTitle = computed(() =>
  formMode.value === 'create' ? '新建项目预算' : formMode.value === 'edit' ? '编辑项目预算' : '预算调整',
)

let rowKeySeq = 0

function nextRowKey(): number {
  rowKeySeq += 1
  return rowKeySeq
}

function emptyRow(): BudgetItemRow {
  return {
    key: nextRowKey(),
    itemName: '',
    remark: '',
    budgetAmount: 0,
    allocationRequired: 0,
  }
}

function toItemRow(item: ProjectBudgetItem): BudgetItemRow {
  return {
    key: nextRowKey(),
    // phaseId 前端无录入列，但保存时原样带回，避免整表替换丢失默认归属阶段
    phaseId: item.phaseId,
    costCategory: item.costCategory,
    itemName: item.itemName || '',
    periodStart: item.periodStart,
    periodEnd: item.periodEnd,
    budgetQty: item.budgetQty === null || item.budgetQty === undefined ? undefined : Number(item.budgetQty),
    unitPrice: item.unitPrice === null || item.unitPrice === undefined ? undefined : Number(item.unitPrice),
    budgetAmount: item.budgetAmount === null || item.budgetAmount === undefined ? 0 : Number(item.budgetAmount),
    allocationRequired: item.allocationRequired ?? 0,
    remark: item.remark || '',
  }
}

function addItemRow() {
  rows.value.push(emptyRow())
}

function removeItemRow(index: number) {
  if (rows.value.length <= 1) return
  rows.value.splice(index, 1)
}

/** 数量/单价变化时自动带出金额（金额仍可手工改写，提交以表单值为准） */
function recalcAmount(row: BudgetItemRow) {
  if (row.budgetQty === null || row.budgetQty === undefined) return
  if (row.unitPrice === null || row.unitPrice === undefined) return
  row.budgetAmount = Math.round(Number(row.budgetQty) * Number(row.unitPrice) * 100) / 100
}

const formTotal = computed(() =>
  rows.value.reduce((sum: number, row: BudgetItemRow) => sum + Number(row.budgetAmount || 0), 0),
)

function handleAdd() {
  formMode.value = 'create'
  sourceBudget.value = {}
  Object.assign(form, {
    projectId: query.projectId,
    currency: 'CNY',
    remark: '',
    changeReason: '',
  })
  rows.value = [emptyRow()]
  formVisible.value = true
  nextTick(() => {
    formRef.value?.clearValidate()
    if (form.projectId) ensureProject(form.projectId, formProjectRef)
  })
}

function openEdit(row: ProjectBudget) {
  formMode.value = 'edit'
  openFormWithBudget(row)
}

function openChange(row: ProjectBudget) {
  formMode.value = 'change'
  openFormWithBudget(row)
}

/** 编辑/调整共用：拉详情回填（version 用最新的，避免列表快照过期） */
function openFormWithBudget(row: ProjectBudget) {
  formVisible.value = true
  formLoading.value = true
  sourceBudget.value = { ...row }
  Object.assign(form, {
    projectId: row.projectId,
    currency: row.currency || 'CNY',
    remark: row.remark || '',
    changeReason: '',
  })
  rows.value = []
  getBudget(row.id!)
    .then((res) => {
      const detail: ProjectBudgetDetail = res.data || {}
      const budget = detail.budget || {}
      sourceBudget.value = budget
      form.projectId = budget.projectId || row.projectId
      form.currency = budget.currency || 'CNY'
      form.remark = budget.remark || ''
      rows.value = (detail.items || []).map(toItemRow)
      if (rows.value.length === 0) rows.value = [emptyRow()]
      ensureProject(form.projectId)
    })
    .catch(() => {})
    .finally(() => {
      formLoading.value = false
      nextTick(() => formRef.value?.clearValidate())
    })
}

/** 明细前端校验并组装提交载荷（服务端会再做金额/期间/阶段归属校验） */
function buildItemPayload(): ProjectBudgetItemForm[] | null {
  if (rows.value.length === 0) {
    proxy?.$modal.msgWarning('请至少添加一条预算明细')
    return null
  }
  const items: ProjectBudgetItemForm[] = []
  for (let index = 0; index < rows.value.length; index++) {
    const row = rows.value[index]
    const line = index + 1
    if (!row.costCategory) {
      proxy?.$modal.msgWarning(`第 ${line} 行请选择费用类别`)
      return null
    }
    const itemName = (row.itemName || '').trim()
    if (!itemName) {
      proxy?.$modal.msgWarning(`第 ${line} 行请填写条目名称`)
      return null
    }
    if (row.budgetAmount === null || row.budgetAmount === undefined || Number(row.budgetAmount) < 0) {
      proxy?.$modal.msgWarning(`第 ${line} 行预算金额不能为空且不能为负数`)
      return null
    }
    if (row.periodStart && row.periodEnd && row.periodEnd < row.periodStart) {
      proxy?.$modal.msgWarning(`第 ${line} 行预算期间结束不能早于开始`)
      return null
    }
    items.push({
      phaseId: row.phaseId,
      costCategory: row.costCategory,
      itemName,
      periodStart: row.periodStart || undefined,
      periodEnd: row.periodEnd || undefined,
      budgetQty: row.budgetQty ?? undefined,
      unitPrice: row.unitPrice ?? undefined,
      budgetAmount: Number(row.budgetAmount),
      allocationRequired: row.allocationRequired ?? 0,
      remark: (row.remark || '').trim() || undefined,
    })
  }
  return items
}

function submitForm() {
  if (formSubmitting.value || formLoading.value) return
  if (!form.projectId) {
    proxy?.$modal.msgWarning('请选择项目')
    return
  }
  const items = buildItemPayload()
  if (!items) return

  if (formMode.value === 'change') {
    if (!sourceBudget.value.id) {
      proxy?.$modal.msgWarning('预算信息未加载完成，请关闭后重试')
      return
    }
    const changeReason = (form.changeReason || '').trim()
    if (!changeReason) {
      proxy?.$modal.msgWarning('请填写调整原因')
      return
    }
    formSubmitting.value = true
    changeBudget(sourceBudget.value.id, {
      version: sourceBudget.value.version,
      changeReason,
      items,
    })
      .then(() => {
        proxy?.$modal.msgSuccess('预算调整成功，版本已更新')
        formVisible.value = false
        getList()
      })
      .finally(() => {
        formSubmitting.value = false
      })
    return
  }

  const isEdit = formMode.value === 'edit'
  if (isEdit && !sourceBudget.value.id) {
    proxy?.$modal.msgWarning('预算信息未加载完成，请关闭后重试')
    return
  }
  const payload: ProjectBudgetForm = {
    projectId: form.projectId,
    currency: (form.currency || '').trim() || undefined,
    remark: (form.remark || '').trim() || undefined,
    items,
  }
  if (isEdit) {
    payload.id = sourceBudget.value.id
    // 乐观锁版本（pm_project_budget.version），不是 budgetVersion
    payload.version = sourceBudget.value.version
  }
  formSubmitting.value = true
  const request = isEdit ? updateBudget(payload) : addBudget(payload)
  request
    .then(() => {
      proxy?.$modal.msgSuccess(isEdit ? '预算已更新' : '预算已创建')
      formVisible.value = false
      getList()
    })
    .finally(() => {
      formSubmitting.value = false
    })
}

/* ================= 详情抽屉（主档 + 明细 + 分配） ================= */

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ProjectBudgetDetail>({})
const detailPhases = ref<ProjectPhase[]>([])

function phaseLabel(phase?: ProjectPhase): string {
  if (!phase) return ''
  return [phase.phaseCode, phase.phaseName].filter(Boolean).join(' - ')
}

function phaseName(id?: string): string {
  if (!id) return '-'
  const phase = detailPhases.value.find((item: ProjectPhase) => item.id === id)
  return phase ? phaseLabel(phase) : String(id)
}

function detailItemLabel(id?: string): string {
  const item = (detail.value.items || []).find((row: ProjectBudgetItem) => row.id === id)
  return item ? `${item.itemNo}. ${item.itemName}` : '-'
}

const detailTotalAmount = computed(() =>
  (detail.value.items || []).reduce((sum: number, item: ProjectBudgetItem) => sum + Number(item.budgetAmount || 0), 0),
)

const detailAllocationTotal = computed(() =>
  (detail.value.allocations || []).reduce((sum: number, item: ProjectBudgetAllocation) => sum + Number(item.allocationAmount || 0), 0),
)

function loadDetail(id: string) {
  detailLoading.value = true
  getBudget(id)
    .then((res) => {
      detail.value = res.data || {}
      const projectId = detail.value.budget?.projectId
      ensureProject(projectId)
      if (projectId) {
        listProjectPhases(projectId)
          .then((phaseRes) => {
            detailPhases.value = phaseRes.data || []
          })
          .catch(() => {})
      } else {
        detailPhases.value = []
      }
    })
    .catch(() => {})
    .finally(() => {
      detailLoading.value = false
    })
}

function handleDetail(row: ProjectBudget) {
  detailVisible.value = true
  detail.value = { budget: row }
  detailPhases.value = []
  loadDetail(row.id!)
}

/* ================= 分配编辑弹窗（按明细整体替换） ================= */

interface AllocLineRow {
  key: number
  /** 二选一：PHASE 阶段 / MONTH 月份 */
  dim: 'PHASE' | 'MONTH'
  phaseId?: string
  periodMonth?: string
  allocationAmount?: number
  allocationNote?: string
}

const allocVisible = ref(false)
const allocLoading = ref(false)
const allocSubmitting = ref(false)
const allocBudgetRow = ref<ProjectBudget>({})
const allocItems = ref<ProjectBudgetItem[]>([])
const allocPhases = ref<ProjectPhase[]>([])
const allocAllocations = ref<ProjectBudgetAllocation[]>([])
const allocItemId = ref<string | undefined>(undefined)
const allocLines = ref<AllocLineRow[]>([])

const selectedAllocItem = computed<ProjectBudgetItem | undefined>(() =>
  allocItems.value.find((item: ProjectBudgetItem) => item.id === allocItemId.value),
)

const allocTotal = computed(() =>
  allocLines.value.reduce((sum: number, line: AllocLineRow) => sum + Number(line.allocationAmount || 0), 0),
)

const allocDiff = computed(
  () => Number(selectedAllocItem.value?.budgetAmount || 0) - Number(allocTotal.value),
)

/** 差异仅提示：超出明细金额时服务端会拒绝保存 */
const allocSummary = computed(() => {
  const item = selectedAllocItem.value
  if (!item) return '请选择预算明细后再维护分配'
  const diff = Number(allocDiff.value)
  const suffix = diff === 0 ? '' : '（差额仅提示，保存时以服务端校验为准）'
  return `明细金额 ${fmtAmount(item.budgetAmount)}，分配合计 ${fmtAmount(allocTotal.value)}，差额 ${fmtAmount(diff)}${suffix}`
})

function emptyAllocLine(): AllocLineRow {
  return { key: nextRowKey(), dim: 'MONTH', allocationAmount: 0, allocationNote: '' }
}

function openAllocation(row: ProjectBudget) {
  allocVisible.value = true
  allocLoading.value = true
  allocBudgetRow.value = row
  allocItems.value = []
  allocPhases.value = []
  allocAllocations.value = []
  allocItemId.value = undefined
  allocLines.value = []
  const phaseRequest = row.projectId
    ? listProjectPhases(row.projectId)
    : Promise.resolve({ data: [] } as any)
  Promise.all([getBudget(row.id!), phaseRequest])
    .then(([detailRes, phaseRes]) => {
      const detailData: ProjectBudgetDetail = detailRes.data || {}
      allocItems.value = detailData.items || []
      allocAllocations.value = detailData.allocations || []
      allocPhases.value = (phaseRes as any)?.data || []
      const first = allocItems.value[0]
      if (first) selectAllocItem(first.id)
    })
    .catch(() => {})
    .finally(() => {
      allocLoading.value = false
    })
}

/** 切换明细：用服务端快照回填该明细已有的分配切片 */
function selectAllocItem(id?: string) {
  allocItemId.value = id
  const existing = allocAllocations.value.filter((row: ProjectBudgetAllocation) => row.budgetItemId === id)
  allocLines.value = existing.map((line: ProjectBudgetAllocation) => ({
    key: nextRowKey(),
    dim: line.phaseId ? 'PHASE' : 'MONTH',
    phaseId: line.phaseId,
    periodMonth: line.periodMonth,
    allocationAmount: line.allocationAmount === null || line.allocationAmount === undefined ? 0 : Number(line.allocationAmount),
    allocationNote: line.allocationNote || '',
  }))
  if (allocLines.value.length === 0) allocLines.value = [emptyAllocLine()]
}

/** 维度切换时清空另一侧取值，保证阶段/月份不会同时提交 */
function onAllocDimChange(row: AllocLineRow) {
  row.phaseId = undefined
  row.periodMonth = undefined
}

function addAllocLine() {
  allocLines.value.push(emptyAllocLine())
}

function removeAllocLine(index: number) {
  allocLines.value.splice(index, 1)
}

/** 前端分桶去重（阶段/月份各一桶），其余规则（超预算等）以服务端为准 */
function buildAllocLines(): ProjectBudgetAllocationLine[] | null {
  const phaseIds = new Set<string>()
  const months = new Set<string>()
  const lines: ProjectBudgetAllocationLine[] = []
  for (let index = 0; index < allocLines.value.length; index++) {
    const row = allocLines.value[index]
    const line = index + 1
    if (row.allocationAmount === null || row.allocationAmount === undefined || Number(row.allocationAmount) < 0) {
      proxy?.$modal.msgWarning(`第 ${line} 行分配金额不能为空且不能为负数`)
      return null
    }
    const allocationNote = (row.allocationNote || '').trim() || undefined
    if (row.dim === 'PHASE') {
      if (!row.phaseId) {
        proxy?.$modal.msgWarning(`第 ${line} 行请选择阶段`)
        return null
      }
      if (phaseIds.has(row.phaseId)) {
        proxy?.$modal.msgWarning(`第 ${line} 行阶段重复：同一明细不能重复分配同一阶段`)
        return null
      }
      phaseIds.add(row.phaseId)
      lines.push({ phaseId: row.phaseId, allocationAmount: Number(row.allocationAmount), allocationNote })
    } else {
      if (!row.periodMonth) {
        proxy?.$modal.msgWarning(`第 ${line} 行请选择月份`)
        return null
      }
      if (months.has(row.periodMonth)) {
        proxy?.$modal.msgWarning(`第 ${line} 行月份重复：同一明细不能重复分配同一月份`)
        return null
      }
      months.add(row.periodMonth)
      lines.push({ periodMonth: row.periodMonth, allocationAmount: Number(row.allocationAmount), allocationNote })
    }
  }
  return lines
}

function submitAllocation() {
  if (allocSubmitting.value || allocLoading.value) return
  if (!allocItemId.value) {
    proxy?.$modal.msgWarning('请选择预算明细')
    return
  }
  const lines = buildAllocLines()
  if (!lines) return
  const budgetId = allocBudgetRow.value.id!
  allocSubmitting.value = true
  saveBudgetAllocation(budgetId, { budgetItemId: allocItemId.value, lines })
    .then(() => {
      proxy?.$modal.msgSuccess(lines.length === 0 ? '该明细的分配已清空' : '预算分配已保存')
      allocVisible.value = false
      getList()
      if (detailVisible.value && detail.value.budget?.id === budgetId) {
        loadDetail(budgetId)
      }
    })
    .finally(() => {
      allocSubmitting.value = false
    })
}

/* ================= 调整履历抽屉 ================= */

const historyVisible = ref(false)
const historyLoading = ref(false)
const historyList = ref<ProjectBudgetChangeRecord[]>([])
const historyTotal = ref(0)
const historyScopeLabel = ref('')
const historyQuery = reactive<ProjectBudgetChangeQuery>({
  pageNum: 1,
  pageSize: 10,
  budgetId: undefined,
  projectId: undefined,
})

function openHistory(row?: ProjectBudget) {
  historyVisible.value = true
  historyQuery.budgetId = row?.id
  historyQuery.projectId = row ? undefined : query.projectId
  historyQuery.pageNum = 1
  historyScopeLabel.value = row
    ? `预算：${row.budgetNo || row.id}`
    : query.projectId
      ? `项目：${projectLabel(query.projectId)}`
      : '全部项目'
  loadHistory()
}

function loadHistory() {
  historyLoading.value = true
  listBudgetChanges({ ...historyQuery })
    .then((res) => {
      historyList.value = res.rows || []
      historyTotal.value = res.total || 0
    })
    .catch(() => {})
    .finally(() => {
      historyLoading.value = false
    })
}

/* ================= 行操作：生效 / 冻结 / 删除 ================= */

function handleActivate(row: ProjectBudget) {
  proxy?.$modal
    .confirm(`确认生效预算「${row.budgetNo || ''}」？生效后明细锁定，只能通过预算调整变更。`)
    .then(() => activateBudget(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('预算已生效')
      getList()
    })
    .catch(() => {})
}

function handleFreeze(row: ProjectBudget) {
  ElMessageBox.prompt(
    `冻结后预算不可再调整，冻结原因将写入预算备注。确认冻结「${row.budgetNo || ''}」？`,
    '预算冻结',
    {
      confirmButtonText: '确定冻结',
      cancelButtonText: '取消',
      inputType: 'textarea',
      inputPlaceholder: '请输入冻结原因（必填）',
      inputValidator: (value: string) => (value && value.trim() ? true : '冻结原因不能为空'),
      type: 'warning',
    },
  )
    .then(({ value }: { value: string }) => freezeBudget(row.id!, String(value).trim()))
    .then(() => {
      proxy?.$modal.msgSuccess('预算已冻结')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: ProjectBudget) {
  proxy?.$modal
    .confirm(`确认删除预算「${row.budgetNo || ''}」？仅草稿可删除，删除后不可恢复。`)
    .then(() => delBudget(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('预算已删除')
      getList()
    })
    .catch(() => {})
}

onMounted(() => {
  if (query.projectId) {
    ensureProject(query.projectId, queryProjectRef)
  }
})

getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="项目" prop="projectId">
        <div style="width: 240px">
          <ProjectSelect ref="queryProjectRef" v-model="query.projectId" placeholder="按项目名称搜索" />
        </div>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 140px">
          <el-option
            v-for="item in erp_pm_budget_status"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:budget:add']" type="primary" plain icon="Plus" @click="handleAdd">
          新建预算
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:budget:query']" plain icon="Tickets" @click="openHistory()">
          调整履历
        </el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="预算编号" prop="budgetNo" width="170" show-overflow-tooltip />
      <el-table-column label="项目" min-width="200" show-overflow-tooltip>
        <template #default="{ row }">{{ projectLabel(row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="版本" width="70" align="center">
        <template #default="{ row }">V{{ row.budgetVersion ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="币种" prop="currency" width="70" align="center">
        <template #default="{ row }">{{ row.currency || '-' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <dict-tag :options="erp_pm_budget_status" :value="row.status" />
        </template>
      </el-table-column>
      <el-table-column label="预算总额" width="120" align="right">
        <template #default="{ row }">{{ fmtAmount(row.totalBudgetAmount) }}</template>
      </el-table-column>
      <el-table-column label="已批金额" width="120" align="right">
        <template #default="{ row }">{{ fmtAmount(row.approvedAmount) }}</template>
      </el-table-column>
      <el-table-column label="备注" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.remark || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="280" align="center" fixed="right">
        <template #default="{ row }">
          <el-button v-hasPermi="['pm:budget:query']" link type="primary" @click="handleDetail(row)">
            详情
          </el-button>
          <el-button
            v-if="isDraft(row)"
            v-hasPermi="['pm:budget:edit']"
            link
            type="primary"
            @click="openEdit(row)"
          >
            编辑
          </el-button>
          <el-button
            v-if="isDraft(row)"
            v-hasPermi="['pm:budget:edit']"
            link
            type="success"
            @click="handleActivate(row)"
          >
            生效
          </el-button>
          <el-button
            v-if="canAllocate(row)"
            v-hasPermi="['pm:budget:allocation']"
            link
            type="warning"
            @click="openAllocation(row)"
          >
            分配
          </el-button>
          <el-button
            v-if="isActive(row)"
            v-hasPermi="['pm:budget:change']"
            link
            type="warning"
            @click="openChange(row)"
          >
            调整
          </el-button>
          <el-button
            v-if="isActive(row)"
            v-hasPermi="['pm:budget:edit']"
            link
            type="danger"
            @click="handleFreeze(row)"
          >
            冻结
          </el-button>
          <el-button
            v-if="canShowHistory(row)"
            v-hasPermi="['pm:budget:query']"
            link
            type="primary"
            @click="openHistory(row)"
          >
            履历
          </el-button>
          <el-button
            v-if="isDraft(row)"
            v-hasPermi="['pm:budget:remove']"
            link
            type="danger"
            @click="handleDelete(row)"
          >
            删除
          </el-button>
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

    <!-- 新建 / 编辑 / 调整（复用同一明细编辑表格） -->
    <el-dialog
      v-model="formVisible"
      :title="formTitle"
      width="1180px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading">
        <el-alert
          v-if="formMode === 'change'"
          type="warning"
          :closable="false"
          show-icon
          style="margin-bottom: 12px"
          :title="`调整生效预算 V${sourceBudget.budgetVersion ?? '-'}：提交后版本 +1，调整前总额 ${fmtAmount(sourceBudget.totalBudgetAmount)}，调整后合计 ${fmtAmount(formTotal)}；调整会整表替换明细并清空原有分配。`"
        />
        <el-form ref="formRef" :model="form" label-width="90px">
          <el-row :gutter="12">
            <el-col :span="formMode === 'change' ? 24 : 12">
              <el-form-item label="项目" prop="projectId">
                <ProjectSelect
                  v-if="formMode === 'create'"
                  ref="formProjectRef"
                  v-model="form.projectId"
                  placeholder="按项目名称搜索（一项目一预算）"
                />
                <el-input v-else :model-value="projectLabel(form.projectId)" disabled />
              </el-form-item>
            </el-col>
            <el-col v-if="formMode !== 'change'" :span="12">
              <el-form-item label="币种" prop="currency">
                <el-input v-model="form.currency" maxlength="8" placeholder="默认 CNY，留空取项目本位币" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-form-item v-if="formMode === 'change'" label="调整原因" prop="changeReason">
            <el-input
              v-model="form.changeReason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="必填，将写入调整履历"
            />
          </el-form-item>
          <el-form-item v-else label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="可选" />
          </el-form-item>
        </el-form>

        <div class="section-head">
          <span class="section-title">预算明细</span>
          <span class="section-tip">金额 = 数量 × 单价自动带出，可手工改写；总额由服务端按明细合计重算</span>
        </div>
        <el-table :data="rows" border size="small" max-height="360">
          <el-table-column label="序号" type="index" width="50" align="center" />
          <el-table-column label="费用类别" width="120">
            <template #default="{ row }">
              <el-select v-model="row.costCategory" placeholder="选择" size="small" filterable style="width: 100%">
                <el-option
                  v-for="item in erp_pm_cost_category"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="条目名称" min-width="150">
            <template #default="{ row }">
              <el-input v-model="row.itemName" size="small" maxlength="128" placeholder="预算条目名称" />
            </template>
          </el-table-column>
          <el-table-column label="期间" width="250">
            <template #default="{ row }">
              <div class="period-cell">
                <el-date-picker
                  v-model="row.periodStart"
                  type="date"
                  value-format="YYYY-MM-DD"
                  placeholder="开始"
                  size="small"
                  style="width: 110px"
                />
                <span class="period-sep">~</span>
                <el-date-picker
                  v-model="row.periodEnd"
                  type="date"
                  value-format="YYYY-MM-DD"
                  placeholder="结束"
                  size="small"
                  style="width: 110px"
                />
              </div>
            </template>
          </el-table-column>
          <el-table-column label="预算数量" width="90" align="right">
            <template #default="{ row }">
              <el-input-number
                v-model="row.budgetQty"
                :min="0"
                :precision="2"
                :controls="false"
                size="small"
                style="width: 100%"
                @change="recalcAmount(row)"
              />
            </template>
          </el-table-column>
          <el-table-column label="单价" width="100" align="right">
            <template #default="{ row }">
              <el-input-number
                v-model="row.unitPrice"
                :min="0"
                :precision="4"
                :controls="false"
                size="small"
                style="width: 100%"
                @change="recalcAmount(row)"
              />
            </template>
          </el-table-column>
          <el-table-column label="预算金额" width="110" align="right">
            <template #default="{ row }">
              <el-input-number
                v-model="row.budgetAmount"
                :min="0"
                :precision="2"
                :controls="false"
                size="small"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="需分配" width="70" align="center">
            <template #default="{ row }">
              <el-switch v-model="row.allocationRequired" :active-value="1" :inactive-value="0" size="small" />
            </template>
          </el-table-column>
          <el-table-column label="备注" min-width="130">
            <template #default="{ row }">
              <el-input v-model="row.remark" size="small" maxlength="255" placeholder="可选" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="60" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" :disabled="rows.length <= 1" @click="removeItemRow($index)">
                删除
              </el-button>
            </template>
          </el-table-column>
          <template #empty>请添加预算明细行</template>
        </el-table>
        <div class="items-footer">
          <el-button type="primary" link icon="Plus" @click="addItemRow">添加明细行</el-button>
          <span class="total-label">明细合计：{{ fmtAmount(formTotal) }}（服务端重算为准）</span>
        </div>
      </div>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">
          {{ formMode === 'change' ? '提交调整' : '确定' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉：主档 + 明细 + 分配 -->
    <el-drawer v-model="detailVisible" title="预算详情" size="1000px" append-to-body destroy-on-close>
      <div v-loading="detailLoading">
        <el-descriptions :column="3" border size="small">
          <el-descriptions-item label="预算编号">{{ detail.budget?.budgetNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="项目">{{ projectLabel(detail.budget?.projectId) }}</el-descriptions-item>
          <el-descriptions-item label="版本">V{{ detail.budget?.budgetVersion ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.budget?.currency || '-' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <dict-tag :options="erp_pm_budget_status" :value="detail.budget?.status" />
          </el-descriptions-item>
          <el-descriptions-item label="预算总额">
            {{ fmtAmount(detail.budget?.totalBudgetAmount) }}
          </el-descriptions-item>
          <el-descriptions-item label="已批金额">{{ fmtAmount(detail.budget?.approvedAmount) }}</el-descriptions-item>
          <el-descriptions-item label="批准时间">{{ fmtDateTime(detail.budget?.approvedAt) }}</el-descriptions-item>
          <el-descriptions-item label="备注">{{ detail.budget?.remark || '-' }}</el-descriptions-item>
        </el-descriptions>

        <div class="section-head">
          <span class="section-title">预算明细</span>
          <span class="section-tip">合计 {{ fmtAmount(detailTotalAmount) }}</span>
        </div>
        <el-table :data="detail.items || []" border size="small" max-height="360">
          <el-table-column label="行号" prop="itemNo" width="60" align="center" />
          <el-table-column label="阶段" width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ phaseName(row.phaseId) }}</template>
          </el-table-column>
          <el-table-column label="费用类别" width="100">
            <template #default="{ row }">{{ dictLabel(erp_pm_cost_category, row.costCategory) }}</template>
          </el-table-column>
          <el-table-column label="条目名称" prop="itemName" min-width="160" show-overflow-tooltip />
          <el-table-column label="期间" width="190" align="center">
            <template #default="{ row }">
              {{ row.periodStart || '-' }} ~ {{ row.periodEnd || '-' }}
            </template>
          </el-table-column>
          <el-table-column label="数量" width="90" align="right">
            <template #default="{ row }">{{ row.budgetQty ?? '-' }}</template>
          </el-table-column>
          <el-table-column label="单价" width="100" align="right">
            <template #default="{ row }">{{ fmtAmount(row.unitPrice) }}</template>
          </el-table-column>
          <el-table-column label="预算金额" width="110" align="right">
            <template #default="{ row }">{{ fmtAmount(row.budgetAmount) }}</template>
          </el-table-column>
          <el-table-column label="需分配" width="70" align="center">
            <template #default="{ row }">
              <el-tag :type="row.allocationRequired === 1 ? 'warning' : 'info'" size="small">
                {{ row.allocationRequired === 1 ? '是' : '否' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="备注" min-width="130" show-overflow-tooltip>
            <template #default="{ row }">{{ row.remark || '-' }}</template>
          </el-table-column>
          <template #empty>暂无明细</template>
        </el-table>

        <div class="section-head">
          <span class="section-title">阶段 / 月度分配</span>
          <span class="section-tip">合计 {{ fmtAmount(detailAllocationTotal) }}</span>
        </div>
        <el-table :data="detail.allocations || []" border size="small" max-height="320">
          <el-table-column label="预算明细" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ detailItemLabel(row.budgetItemId) }}</template>
          </el-table-column>
          <el-table-column label="阶段" width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ row.phaseId ? phaseName(row.phaseId) : '-' }}</template>
          </el-table-column>
          <el-table-column label="月份" width="90" align="center">
            <template #default="{ row }">{{ row.periodMonth || '-' }}</template>
          </el-table-column>
          <el-table-column label="分配金额" width="120" align="right">
            <template #default="{ row }">{{ fmtAmount(row.allocationAmount) }}</template>
          </el-table-column>
          <el-table-column label="备注" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ row.allocationNote || '-' }}</template>
          </el-table-column>
          <template #empty>暂无分配</template>
        </el-table>
      </div>
    </el-drawer>

    <!-- 分配编辑：按明细整体替换阶段/月度切片 -->
    <el-dialog
      v-model="allocVisible"
      title="预算分配"
      width="900px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="allocLoading">
        <el-form label-width="90px">
          <el-form-item label="预算明细">
            <el-select
              v-model="allocItemId"
              placeholder="选择预算明细"
              filterable
              style="width: 100%"
              @change="selectAllocItem"
            >
              <el-option
                v-for="item in allocItems"
                :key="item.id!"
                :label="`${item.itemNo}. ${item.itemName}（${fmtAmount(item.budgetAmount)}）`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-form>
        <el-alert
          :type="Number(allocDiff) === 0 ? 'success' : 'warning'"
          :closable="false"
          show-icon
          style="margin-bottom: 12px"
          :title="allocSummary"
        />
        <el-table :data="allocLines" border size="small" max-height="340">
          <el-table-column label="分配维度" width="140" align="center">
            <template #default="{ row }">
              <el-radio-group v-model="row.dim" size="small" @change="onAllocDimChange(row)">
                <el-radio-button value="PHASE">阶段</el-radio-button>
                <el-radio-button value="MONTH">月份</el-radio-button>
              </el-radio-group>
            </template>
          </el-table-column>
          <el-table-column label="阶段 / 月份" min-width="220">
            <template #default="{ row }">
              <el-select
                v-if="row.dim === 'PHASE'"
                v-model="row.phaseId"
                placeholder="选择阶段"
                filterable
                size="small"
                style="width: 100%"
              >
                <el-option
                  v-for="phase in allocPhases"
                  :key="phase.id!"
                  :label="phaseLabel(phase)"
                  :value="phase.id!"
                />
              </el-select>
              <el-date-picker
                v-else
                v-model="row.periodMonth"
                type="month"
                value-format="YYYY-MM"
                format="YYYY-MM"
                placeholder="选择月份"
                size="small"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="分配金额" width="130" align="right">
            <template #default="{ row }">
              <el-input-number
                v-model="row.allocationAmount"
                :min="0"
                :precision="2"
                :controls="false"
                size="small"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="备注" min-width="150">
            <template #default="{ row }">
              <el-input v-model="row.allocationNote" size="small" maxlength="255" placeholder="可选" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="60" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" @click="removeAllocLine($index)">删除</el-button>
            </template>
          </el-table-column>
          <template #empty>暂无分配行，保存空列表将清空该明细的分配</template>
        </el-table>
        <div class="items-footer">
          <el-button type="primary" link icon="Plus" @click="addAllocLine">添加分配行</el-button>
          <span class="total-label">分配合计：{{ fmtAmount(allocTotal) }}</span>
        </div>
      </div>
      <template #footer>
        <el-button @click="allocVisible = false">取消</el-button>
        <el-button type="primary" :loading="allocSubmitting" @click="submitAllocation">保存分配</el-button>
      </template>
    </el-dialog>

    <!-- 调整履历 -->
    <el-drawer v-model="historyVisible" title="预算调整履历" size="980px" append-to-body destroy-on-close>
      <div class="section-tip scope-tip">{{ historyScopeLabel }}</div>
      <el-table v-loading="historyLoading" :data="historyList" border size="small">
        <el-table-column label="调整编号" prop="changeNo" width="180" show-overflow-tooltip />
        <el-table-column label="版本变化" width="100" align="center">
          <template #default="{ row }">V{{ row.fromVersion ?? '-' }} → V{{ row.toVersion ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="调整前金额" width="115" align="right">
          <template #default="{ row }">{{ fmtAmount(row.beforeAmount) }}</template>
        </el-table-column>
        <el-table-column label="调整后金额" width="115" align="right">
          <template #default="{ row }">{{ fmtAmount(row.afterAmount) }}</template>
        </el-table-column>
        <el-table-column label="调整原因" prop="changeReason" min-width="200" show-overflow-tooltip />
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <dict-tag :options="erp_pm_budget_change_status" :value="row.approvalStatus" />
          </template>
        </el-table-column>
        <el-table-column label="批准时间" width="150" align="center">
          <template #default="{ row }">{{ fmtDateTime(row.approvedAt) }}</template>
        </el-table-column>
        <template #empty>暂无调整记录</template>
      </el-table>
      <pagination
        v-show="historyTotal > 0"
        v-model:page="historyQuery.pageNum"
        v-model:limit="historyQuery.pageSize"
        :total="historyTotal"
        @pagination="loadHistory"
      />
    </el-drawer>
  </div>
</template>

<style scoped>
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 16px 0 8px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.section-tip {
  font-size: 12px;
  color: #909399;
}

.scope-tip {
  margin-bottom: 10px;
}

.items-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
}

.total-label {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.period-cell {
  display: flex;
  align-items: center;
  gap: 4px;
}

.period-sep {
  color: #909399;
}
</style>
