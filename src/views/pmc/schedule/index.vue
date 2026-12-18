<script setup lang="ts" name="PmcSchedule">
/**
 * PMC 生产排程页
 *
 * 流程：维护排程计划（DRAFT）→ 自动排程铺任务（幂等重排）→ 甘特/负荷核对 →
 * 手工微调任务（仅 DRAFT 计划 + PENDING 任务）→ 发布（日期对外承诺）→ 建 DRAFT 生产工单。
 * - 计划号由编码中心发号；雪花 id 一律按字符串处理
 * - 甘特为「表格 + 日期色块」自绘，未引入甘特库；日期列超过 92 天截断展示
 * - 生成工单只会创建 DRAFT 工单，下达锁库由计划员在工单侧决定
 */
import type { PmcSchedulePlan, PmcScheduleTask, WorkshopLoadRow, MpsPlanOption } from '@/types/api/pmc/schedule'
import type { AjaxResult } from '@/types/api/common'
import type { AutoScheduleResult, CreateOrderResult, ManualScheduleLine } from '@/types/api/pmc/schedule'
import type { MaterialOption } from '@/types/api/material/info'
import {
  addSchedulePlan,
  autoSchedulePlan,
  createScheduleOrders,
  delSchedulePlan,
  delScheduleTask,
  getScheduleLoad,
  getSchedulePlan,
  listMpsPlanOptions,
  listSchedulePlan,
  publishSchedulePlan,
  updateSchedulePlan,
  updateScheduleTask,
} from '@/api/pmc/schedule'
import { listMaterialOptions } from '@/api/material/info'

const { proxy } = getCurrentInstance()
const { erp_pmc_schedule_plan_status, erp_pmc_schedule_task_status } = useDict(
  'erp_pmc_schedule_plan_status',
  'erp_pmc_schedule_task_status'
)

/** 甘特/负荷单次最多渲染天数（后端展望期上限 366 天，全铺会拖垮表格） */
const MAX_GANTT_DAYS = 92

/* ---------------- 计划列表 ---------------- */
const loading = ref(false)
const showSearch = ref(true)
const planList = ref<PmcSchedulePlan[]>([])
const total = ref(0)
const planIds = ref<string[]>([])
const planMultiple = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  planNo: undefined,
  planName: undefined,
  status: undefined,
} as Record<string, any>)

/* ---------------- 当前计划与任务 ---------------- */
const currentPlan = ref<PmcSchedulePlan | null>(null)
const tasks = ref<PmcScheduleTask[]>([])
const taskLoading = ref(false)
const selectedTaskIds = ref<string[]>([])
const activeTab = ref('gantt')

/* ---------------- 计划表单弹窗 ---------------- */
const planDialogVisible = ref(false)
const planSubmitting = ref(false)
const planDialogTitle = ref('新建排程计划')
const planFormRef = ref()
const planForm = reactive<PmcSchedulePlan>({
  id: undefined,
  planNo: undefined,
  planName: undefined,
  mpsPlanId: undefined,
  horizonStart: undefined,
  horizonEnd: undefined,
  remark: undefined,
})
const planRules = {
  planName: [{ required: true, message: '计划名称不能为空', trigger: 'blur' }],
  horizonStart: [{ required: true, message: '展望期开始不能为空', trigger: 'change' }],
  horizonEnd: [{ required: true, message: '展望期结束不能为空', trigger: 'change' }],
}
const mpsOptions = ref<MpsPlanOption[]>([])
const mpsOptionsFailed = ref(false)

/* ---------------- 自动排程弹窗 ---------------- */
const autoDialogVisible = ref(false)
const autoSubmitting = ref(false)
const autoForm = reactive({
  defaultWorkshopSiteId: undefined as string | undefined,
  dateStart: undefined as string | undefined,
  dateEnd: undefined as string | undefined,
  manualLines: [] as ManualScheduleLine[],
})
const materialOptions = ref<MaterialOption[]>([])

/* ---------------- 自动排程结果弹窗 ---------------- */
const autoResultVisible = ref(false)
const autoResult = ref<AutoScheduleResult | null>(null)

/* ---------------- 任务调整弹窗 ---------------- */
const taskDialogVisible = ref(false)
const taskSubmitting = ref(false)
const taskForm = reactive({
  id: '' as string,
  info: '' as string,
  workshopSiteId: undefined as string | undefined,
  planStartDate: undefined as string | undefined,
  priority: 5 as number | undefined,
  sequenceNo: undefined as number | undefined,
  remark: undefined as string | undefined,
})

/* ---------------- 建单结果弹窗 ---------------- */
const orderResultVisible = ref(false)
const orderResult = ref<CreateOrderResult | null>(null)

/* ---------------- 产能负荷 ---------------- */
const loadLoading = ref(false)
const loadRows = ref<WorkshopLoadRow[]>([])

const isDraftPlan = computed(() => currentPlan.value?.status === 'DRAFT')

/* ---------------- 日期工具 ---------------- */
function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function fmtDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function addDays(s: string, n: number): string {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return fmtDate(d)
}

/** [start, end] 逐日列表，最多 limit 天，返回（列表、是否截断） */
function dayList(start?: string, end?: string, limit = MAX_GANTT_DAYS): { days: string[]; truncated: boolean } {
  if (!start || !end || start > end) return { days: [], truncated: false }
  const span = Math.round((parseDate(end).getTime() - parseDate(start).getTime()) / 86400000) + 1
  const capped = Math.min(span, limit)
  const days: string[] = []
  for (let i = 0; i < capped; i++) days.push(addDays(start, i))
  return { days, truncated: span > capped }
}

/* ---------------- 甘特数据 ---------------- */
/** 甘特窗口：优先取计划展望期，缺省回退任务日期极值 */
const ganttRange = computed(() => {
  const plan = currentPlan.value
  if (plan?.horizonStart && plan?.horizonEnd) return { start: plan.horizonStart, end: plan.horizonEnd }
  if (!tasks.value.length) return { start: undefined, end: undefined }
  let min: string | undefined
  let max: string | undefined
  for (const t of tasks.value) {
    if (t.planStartDate && (!min || t.planStartDate < min)) min = t.planStartDate
    if (t.planEndDate && (!max || t.planEndDate > max)) max = t.planEndDate
  }
  return { start: min, end: max }
})

const ganttView = computed(() => dayList(ganttRange.value.start, ganttRange.value.end))

/** 任务在某日是否落色块（已取消任务不画） */
function inBar(task: PmcScheduleTask, day: string): boolean {
  if (task.taskStatus === 'CANCELLED') return false
  return !!task.planStartDate && !!task.planEndDate && day >= task.planStartDate && day <= task.planEndDate
}

function barClass(task: PmcScheduleTask, day: string): string {
  return inBar(task, day) ? `gantt-bar st-${task.taskStatus || 'PENDING'}` : ''
}

/** tooltip：工单号/物料/数量/起止 */
function taskTip(task: PmcScheduleTask): string {
  const parts = [
    `${task.materialCode || ''} ${task.materialName || ''}`.trim(),
    `数量 ${formatQty(task.scheduleQty)} ${task.baseUom || ''}`.trim(),
    `${task.planStartDate || '-'} ~ ${task.planEndDate || '-'}`,
  ]
  if (task.productionOrderNo) parts.push(`工单 ${task.productionOrderNo}`)
  return parts.join('　')
}

function formatQty(qty?: number | null): string {
  if (qty === undefined || qty === null) return '-'
  const n = Number(qty)
  return Number.isFinite(n) ? String(parseFloat(n.toFixed(2))) : String(qty)
}

/* ---------------- 负荷矩阵 ---------------- */
const loadView = computed(() => {
  const dateSet = new Set<string>(loadRows.value.map((r: WorkshopLoadRow) => String(r.loadDate)))
  const dates = Array.from(dateSet).sort()
  const truncated = dates.length > MAX_GANTT_DAYS
  const cols: string[] = dates.slice(0, MAX_GANTT_DAYS)
  const bySite = new Map<string, { siteCode?: string; siteName?: string; cells: Map<string, WorkshopLoadRow> }>()
  for (const row of loadRows.value) {
    const key = String(row.siteId || row.siteName || '-')
    if (!bySite.has(key)) bySite.set(key, { siteCode: row.siteCode, siteName: row.siteName, cells: new Map() })
    bySite.get(key)!.cells.set(String(row.loadDate), row)
  }
  const entries = Array.from(bySite.entries())
  const matrixRows = entries.map((pair) => ({
    siteId: pair[0],
    siteCode: pair[1].siteCode,
    siteName: pair[1].siteName,
    cells: cols.map((d: string) => pair[1].cells.get(d)),
  }))
  return {
    days: cols,
    truncated,
    rows: matrixRows,
  }
})

function loadCellClass(cell?: WorkshopLoadRow): string {
  if (!cell || !cell.level) return ''
  return `load-${cell.level.toLowerCase()}`
}

function loadCellText(cell?: WorkshopLoadRow): string {
  if (!cell) return ''
  return `${formatQty(cell.taskQty)}${cell.capacityQty !== null && cell.capacityQty !== undefined ? ' / ' + formatQty(cell.capacityQty) : ''}`
}

function loadTip(cell?: WorkshopLoadRow): string {
  if (!cell) return '无任务'
  const cap = cell.capacityQty === null || cell.capacityQty === undefined ? '未维护日历（按空闲）' : formatQty(cell.capacityQty)
  return `${cell.loadDate} 占用 ${formatQty(cell.taskQty)} / 产能 ${cap}（${cell.taskCount ?? 0} 个任务${cell.capacityEstimated === 1 ? '，产能为兜底估算' : ''}）`
}

/* ---------------- 计划列表加载 ---------------- */
function getList() {
  loading.value = true
  listSchedulePlan(query)
    .then((res) => {
      planList.value = res.rows || []
      total.value = res.total
      const still = currentPlan.value && planList.value.find((p: PmcSchedulePlan) => p.id === currentPlan.value!.id)
      if (currentPlan.value && !still) {
        clearCurrent()
      } else if (still) {
        currentPlan.value = still
      }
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
  proxy.resetForm('queryRef')
  handleQuery()
}

function handlePlanSelectionChange(selection: PmcSchedulePlan[]) {
  planIds.value = selection.map((item) => item.id!)
  planMultiple.value = !selection.length
}

/* ---------------- 选中计划 → 任务区 ---------------- */
function handlePlanSelect(row?: PmcSchedulePlan) {
  if (!row || !row.id) return
  currentPlan.value = row
  selectedTaskIds.value = []
  loadRows.value = []
  loadTasks()
}

function loadTasks() {
  if (!currentPlan.value?.id) return
  taskLoading.value = true
  getSchedulePlan(currentPlan.value.id)
    .then((res) => {
      if (!res.data || res.data.id !== currentPlan.value?.id) return
      currentPlan.value = res.data
      tasks.value = res.data.tasks || []
    })
    .finally(() => {
      taskLoading.value = false
    })
}

function clearCurrent() {
  currentPlan.value = null
  tasks.value = []
  selectedTaskIds.value = []
  loadRows.value = []
}

/* ---------------- 计划 CRUD ---------------- */
function loadMpsOptions() {
  if (mpsOptions.value.length || mpsOptionsFailed.value) return
  listMpsPlanOptions()
    .then((res) => {
      mpsOptions.value = res.rows || []
    })
    .catch(() => {
      mpsOptionsFailed.value = true
    })
}

function handleAddPlan() {
  planDialogTitle.value = '新建排程计划'
  Object.assign(planForm, {
    id: undefined,
    planNo: undefined,
    planName: undefined,
    mpsPlanId: undefined,
    horizonStart: undefined,
    horizonEnd: undefined,
    remark: undefined,
  })
  planDialogVisible.value = true
  loadMpsOptions()
}

function handleUpdatePlan(row: PmcSchedulePlan) {
  getSchedulePlan(row.id!).then((res) => {
    const data = res.data || {}
    planDialogTitle.value = '修改排程计划'
    Object.assign(planForm, {
      id: data.id,
      planNo: data.planNo,
      planName: data.planName,
      mpsPlanId: data.mpsPlanId,
      horizonStart: data.horizonStart,
      horizonEnd: data.horizonEnd,
      remark: data.remark,
    })
    planDialogVisible.value = true
    loadMpsOptions()
  })
}

function submitPlan() {
  planFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    if (planForm.horizonStart && planForm.horizonEnd && planForm.horizonEnd < planForm.horizonStart) {
      proxy.$modal.msgError('展望期结束不能早于开始')
      return
    }
    planSubmitting.value = true
    const payload: PmcSchedulePlan = {
      id: planForm.id,
      planName: planForm.planName,
      mpsPlanId: planForm.mpsPlanId || undefined,
      horizonStart: planForm.horizonStart,
      horizonEnd: planForm.horizonEnd,
      remark: planForm.remark,
    }
    const req = payload.id ? updateSchedulePlan(payload) : addSchedulePlan(payload)
    req
      .then((res) => {
        proxy.$modal.msgSuccess(payload.id ? '保存成功' : `新建成功：${(res.data as PmcSchedulePlan)?.planNo || ''}`)
        planDialogVisible.value = false
        if (!payload.id && res.data) {
          // 新建后直接选中新计划，省去一次列表点击
          currentPlan.value = { ...(res.data as PmcSchedulePlan), taskCount: 0, orderedCount: 0, tasks: [] }
          tasks.value = []
          selectedTaskIds.value = []
          loadRows.value = []
        }
        getList()
      })
      .finally(() => {
        planSubmitting.value = false
      })
  })
}

function handleDeletePlan(row?: PmcSchedulePlan) {
  const targetIds = row?.id ? [row.id] : planIds.value
  if (!targetIds.length) {
    proxy.$modal.msgWarning('请先选择要删除的排程计划')
    return
  }
  proxy.$modal
    .confirm(`是否确认删除选中的 ${targetIds.length} 条排程计划？将连带删除任务；已发布或存在已建单任务的计划会被拒绝。`)
    .then(() => delSchedulePlan(targetIds))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function handlePublish(row: PmcSchedulePlan) {
  proxy.$modal
    .confirm(`是否发布计划「${row.planNo}」？发布后任务日期视为对外承诺，计划与任务将不可再调整。`)
    .then(() => publishSchedulePlan(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('发布成功')
      getList()
      if (currentPlan.value?.id === row.id) loadTasks()
    })
    .catch(() => {})
}

/* ---------------- 自动排程 ---------------- */
function openAutoDialog() {
  if (!currentPlan.value) return
  Object.assign(autoForm, {
    defaultWorkshopSiteId: undefined,
    dateStart: undefined,
    dateEnd: undefined,
    manualLines: currentPlan.value.mpsPlanId ? [] : [{ materialId: undefined, scheduleQty: undefined, priority: 5, workshopSiteId: undefined }],
  })
  autoDialogVisible.value = true
  if (!currentPlan.value.mpsPlanId && !materialOptions.value.length) {
    listMaterialOptions().then((res) => {
      materialOptions.value = res.data || []
    })
  }
}

function addManualLine() {
  autoForm.manualLines.push({ materialId: undefined, scheduleQty: undefined, priority: 5, workshopSiteId: undefined })
}

function removeManualLine(index: number) {
  autoForm.manualLines.splice(index, 1)
}

function submitAuto() {
  const plan = currentPlan.value
  if (!plan?.id) return
  const isStandalone = !plan.mpsPlanId
  const manualLines = autoForm.manualLines
    .filter((l: ManualScheduleLine) => l.materialId && l.scheduleQty && Number(l.scheduleQty) > 0)
    .map((l: ManualScheduleLine) => ({
      materialId: l.materialId,
      scheduleQty: l.scheduleQty,
      priority: l.priority,
      workshopSiteId: l.workshopSiteId || undefined,
    }))
  if (isStandalone && !manualLines.length) {
    proxy.$modal.msgError('独立排程需至少填写一行「物料 + 数量」')
    return
  }
  autoSubmitting.value = true
  autoSchedulePlan(plan.id, {
    defaultWorkshopSiteId: autoForm.defaultWorkshopSiteId || undefined,
    dateStart: autoForm.dateStart || undefined,
    dateEnd: autoForm.dateEnd || undefined,
    manualLines: isStandalone ? manualLines : undefined,
  })
    .then((res) => {
      autoResult.value = res.data || null
      autoDialogVisible.value = false
      autoResultVisible.value = true
      getList()
      loadTasks()
    })
    .finally(() => {
      autoSubmitting.value = false
    })
}

/* ---------------- 任务调整 / 删除 ---------------- */
function handleTaskSelectionChange(selection: PmcScheduleTask[]) {
  selectedTaskIds.value = selection.map((item) => item.id!)
}

/** 仅草稿计划的待建单任务可选/可调 */
function canSelectTask(row: PmcScheduleTask): boolean {
  return isDraftPlan.value && row.taskStatus === 'PENDING'
}

function handleEditTask(row: PmcScheduleTask) {
  Object.assign(taskForm, {
    id: row.id!,
    info: `${row.materialCode || ''} ${row.materialName || ''}（${formatQty(row.scheduleQty)} ${row.baseUom || ''}）`,
    workshopSiteId: row.workshopSiteId,
    planStartDate: row.planStartDate,
    priority: row.priority ?? 5,
    sequenceNo: row.sequenceNo,
    remark: row.remark,
  })
  taskDialogVisible.value = true
}

function submitTask() {
  if (!taskForm.planStartDate) {
    proxy.$modal.msgError('请选择计划开工日期')
    return
  }
  taskSubmitting.value = true
  updateScheduleTask({
    id: taskForm.id,
    workshopSiteId: taskForm.workshopSiteId,
    planStartDate: taskForm.planStartDate,
    priority: taskForm.priority,
    sequenceNo: taskForm.sequenceNo,
    remark: taskForm.remark,
  })
    .then(() => {
      proxy.$modal.msgSuccess('任务已调整（完工日期由后端按车间日历重算）')
      taskDialogVisible.value = false
      loadTasks()
    })
    .finally(() => {
      taskSubmitting.value = false
    })
}

function handleDeleteTask(row?: PmcScheduleTask) {
  const targetIds = row?.id ? [row.id] : selectedTaskIds.value
  if (!targetIds.length) {
    proxy.$modal.msgWarning('请先勾选要删除的任务')
    return
  }
  proxy.$modal
    .confirm(`是否确认删除选中的 ${targetIds.length} 条排程任务？已建生产工单的任务会被拒绝。`)
    .then(() => delScheduleTask(targetIds))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      loadTasks()
      getList()
    })
    .catch(() => {})
}

/* ---------------- 产能负荷 ---------------- */
function handleTabChange(name: string) {
  if (name === 'load' && currentPlan.value?.id && !loadRows.value.length) {
    loadLoading.value = true
    getScheduleLoad(currentPlan.value.id)
      .then((res) => {
        loadRows.value = res.data || []
      })
      .finally(() => {
        loadLoading.value = false
      })
  }
}

function refreshLoad() {
  loadRows.value = []
  handleTabChange('load')
}

/* ---------------- 生成工单 ---------------- */
function pendingTaskCount(): number {
  return tasks.value.filter((t: PmcScheduleTask) => t.taskStatus === 'PENDING' && !t.productionOrderId).length
}

function handleCreateOrders() {
  const plan = currentPlan.value
  if (!plan?.id) return
  const scoped = selectedTaskIds.value.length ? `选中的 ${selectedTaskIds.value.length} 个任务` : `全部 ${pendingTaskCount()} 个待建单任务`
  proxy.$modal
    .confirm(
      `将为计划「${plan.planNo}」${scoped} 生成生产工单。注意：只创建 DRAFT（草稿）工单，不会自动下达，也不会锁定库存；下达时机请在生产工单页决定。是否继续？`
    )
    .then(() => createScheduleOrders(plan.id!, selectedTaskIds.value.length ? selectedTaskIds.value : undefined))
    .then((res: AjaxResult<CreateOrderResult>) => {
      orderResult.value = res.data || null
      orderResultVisible.value = true
      selectedTaskIds.value = []
      loadTasks()
      getList()
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="app-container">
    <!-- ============ 计划区 ============ -->
    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="70px">
      <el-form-item label="计划号" prop="planNo">
        <el-input v-model="query.planNo" placeholder="请输入计划号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="计划名称" prop="planName">
        <el-input v-model="query.planName" placeholder="请输入计划名称" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_pmc_schedule_plan_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAddPlan" v-hasPermi="['pmc:schedule:add']">新建计划</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          type="danger"
          plain
          icon="Delete"
          :disabled="planMultiple"
          @click="handleDeletePlan()"
          v-hasPermi="['pmc:schedule:remove']"
        >
          删除
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table
      v-loading="loading"
      :data="planList"
      border
      highlight-current-row
      size="small"
      @selection-change="handlePlanSelectionChange"
      @current-change="handlePlanSelect"
    >
      <el-table-column type="selection" width="45" align="center" />
      <el-table-column label="计划号" prop="planNo" width="160" />
      <el-table-column label="计划名称" prop="planName" min-width="160" show-overflow-tooltip />
      <el-table-column label="来源MPS计划" width="160" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.mpsPlanNo || '独立排程' }}</template>
      </el-table-column>
      <el-table-column label="展望期" width="190" align="center">
        <template #default="scope">{{ scope.row.horizonStart }} ~ {{ scope.row.horizonEnd }}</template>
      </el-table-column>
      <el-table-column label="任务/已建单" width="110" align="center">
        <template #default="scope">
          <span class="pmc-count">{{ scope.row.taskCount ?? 0 }}</span>
          /
          <span class="pmc-count-ordered">{{ scope.row.orderedCount ?? 0 }}</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pmc_schedule_plan_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="发布人/时间" width="170" align="center">
        <template #default="scope">
          <span v-if="scope.row.publishedBy">{{ scope.row.publishedBy }} {{ scope.row.publishedTime }}</span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="120" show-overflow-tooltip />
      <el-table-column label="操作" align="center" width="210" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            link
            type="primary"
            icon="Edit"
            :disabled="scope.row.status !== 'DRAFT'"
            @click.stop="handleUpdatePlan(scope.row)"
            v-hasPermi="['pmc:schedule:edit']"
          >
            编辑
          </el-button>
          <el-button
            link
            type="success"
            icon="Promotion"
            :disabled="scope.row.status !== 'DRAFT'"
            @click.stop="handlePublish(scope.row)"
            v-hasPermi="['pmc:schedule:publish']"
          >
            发布
          </el-button>
          <el-button link type="danger" icon="Delete" @click.stop="handleDeletePlan(scope.row)" v-hasPermi="['pmc:schedule:remove']">
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <!-- ============ 任务区 ============ -->
    <el-card class="pmc-task-card" shadow="never">
      <template #header>
        <div class="pmc-task-header">
          <div class="pmc-task-title">
            <template v-if="currentPlan">
              <span class="pmc-plan-no">{{ currentPlan.planNo }}</span>
              <span>{{ currentPlan.planName }}</span>
              <dict-tag :options="erp_pmc_schedule_plan_status" :value="currentPlan.status" />
              <span class="pmc-plan-horizon">展望期 {{ currentPlan.horizonStart }} ~ {{ currentPlan.horizonEnd }}</span>
            </template>
            <template v-else>排程任务</template>
          </div>
          <div v-if="currentPlan">
            <el-button
              type="primary"
              plain
              icon="MagicStick"
              :disabled="!isDraftPlan"
              @click="openAutoDialog"
              v-hasPermi="['pmc:schedule:add']"
            >
              自动排程
            </el-button>
            <el-button
              type="success"
              plain
              icon="Tickets"
              :disabled="currentPlan.status !== 'PUBLISHED' || !pendingTaskCount()"
              @click="handleCreateOrders"
              v-hasPermi="['pmc:schedule:createOrder']"
            >
              生成工单
            </el-button>
            <el-button
              type="danger"
              plain
              icon="Delete"
              :disabled="!isDraftPlan || !selectedTaskIds.length"
              @click="handleDeleteTask()"
              v-hasPermi="['pmc:schedule:remove']"
            >
              删除任务
            </el-button>
            <el-button icon="Refresh" @click="loadTasks">刷新</el-button>
          </div>
        </div>
      </template>

      <el-empty
        v-if="!currentPlan"
        description="请先在上方计划列表点击一行选择排程计划；无计划时可先「新建计划」（挂已审核 MPS 计划或独立排程）"
      />

      <el-tabs v-else v-model="activeTab" @tab-change="handleTabChange">
        <!-- ============ 甘特视图 ============ -->
        <el-tab-pane label="任务甘特" name="gantt">
          <div class="pmc-gantt-tip">
            <span>
              色块按任务状态取色，覆盖日期为 {{ ganttView.days[0] || '-' }} ~ {{ ganttView.days[ganttView.days.length - 1] || '-' }}
              <template v-if="ganttView.truncated">（展望期超过 {{ MAX_GANTT_DAYS }} 天，甘特仅展示前 {{ MAX_GANTT_DAYS }} 天）</template>
            </span>
            <span class="pmc-legend">
              <span><i class="gantt-legend st-PENDING"></i>待建单</span>
              <span><i class="gantt-legend st-ORDERED"></i>已建单</span>
              <span><i class="gantt-legend st-RELEASED"></i>已下达</span>
              <span><i class="gantt-legend st-IN_PROGRESS"></i>进行中</span>
              <span><i class="gantt-legend st-COMPLETED"></i>已完工</span>
            </span>
          </div>
          <el-table
            v-loading="taskLoading"
            :data="tasks"
            border
            size="small"
            max-height="480"
            row-key="id"
            @selection-change="handleTaskSelectionChange"
          >
            <el-table-column type="selection" width="45" align="center" :selectable="canSelectTask" />
            <el-table-column label="行号" prop="lineNo" width="55" align="center" fixed="left" />
            <el-table-column label="物料" min-width="170" fixed="left" show-overflow-tooltip>
              <template #default="scope">
                <span class="pmc-mat-code">{{ scope.row.materialCode }}</span> {{ scope.row.materialName }}
              </template>
            </el-table-column>
            <el-table-column label="数量" width="100" align="right" fixed="left">
              <template #default="scope">{{ formatQty(scope.row.scheduleQty) }} {{ scope.row.baseUom }}</template>
            </el-table-column>
            <el-table-column label="车间/产线" prop="workshopSiteName" width="110" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.workshopSiteName || '-' }}</template>
            </el-table-column>
            <el-table-column label="开工" prop="planStartDate" width="95" align="center" />
            <el-table-column label="完工" prop="planEndDate" width="95" align="center" />
            <el-table-column label="状态" width="85" align="center">
              <template #default="scope">
                <dict-tag :options="erp_pmc_schedule_task_status" :value="scope.row.taskStatus" />
              </template>
            </el-table-column>
            <el-table-column label="生产工单号" width="140" align="center">
              <template #default="scope">{{ scope.row.productionOrderNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="操作" width="110" align="center" fixed="right" class-name="small-padding fixed-width">
              <template #default="scope">
                <el-button
                  link
                  type="primary"
                  icon="Edit"
                  :disabled="!canSelectTask(scope.row)"
                  @click="handleEditTask(scope.row)"
                  v-hasPermi="['pmc:schedule:edit']"
                >
                  调整
                </el-button>
                <el-button
                  link
                  type="danger"
                  icon="Delete"
                  :disabled="!canSelectTask(scope.row)"
                  @click="handleDeleteTask(scope.row)"
                  v-hasPermi="['pmc:schedule:remove']"
                >
                  删除
                </el-button>
              </template>
            </el-table-column>
            <el-table-column
              v-for="d in ganttView.days"
              :key="d"
              :label="d.slice(8)"
              :width="30"
              align="center"
              class-name="gantt-day-col"
            >
              <template #header>
                <el-tooltip :content="d" placement="top">
                  <span>{{ d.slice(8) }}</span>
                </el-tooltip>
              </template>
              <template #default="scope">
                <div class="gantt-cell">
                  <el-tooltip v-if="barClass(scope.row, d)" :content="taskTip(scope.row)" placement="top">
                    <div :class="barClass(scope.row, d)"></div>
                  </el-tooltip>
                </div>
              </template>
            </el-table-column>
            <template #empty>
              <span>该计划暂无排程任务{{ isDraftPlan ? '，请点击「自动排程」按车间日历铺任务' : '' }}</span>
            </template>
          </el-table>
        </el-tab-pane>

        <!-- ============ 产能负荷 ============ -->
        <el-tab-pane label="产能负载" name="load">
          <div class="pmc-gantt-tip">
            <span>
              占用 = 覆盖当日任务量按天数均摊（跨计划竞争同一车间产能）；产能 = 当日 WORK 班次日历合计。
              <template v-if="loadView.truncated">（超过 {{ MAX_GANTT_DAYS }} 天仅展示前 {{ MAX_GANTT_DAYS }} 天）</template>
            </span>
            <span class="pmc-legend">
              <span><i class="load-legend load-over"></i>超产</span>
              <span><i class="load-legend load-full"></i>满负荷</span>
              <span><i class="load-legend load-free"></i>空闲</span>
            </span>
            <el-button link type="primary" icon="Refresh" @click="refreshLoad">重新计算</el-button>
          </div>
          <el-table v-loading="loadLoading" :data="loadView.rows" border size="small" max-height="420">
            <el-table-column label="车间/产线" width="150" fixed="left" show-overflow-tooltip>
              <template #default="scope">
                <span class="pmc-mat-code">{{ scope.row.siteCode }}</span> {{ scope.row.siteName }}
              </template>
            </el-table-column>
            <el-table-column
              v-for="(d, idx) in loadView.days"
              :key="d"
              :width="72"
              align="center"
              :class-name="'load-col-' + (parseDate(d).getDay() === 0 || parseDate(d).getDay() === 6 ? 'weekend' : 'workday')"
            >
              <template #header>
                <el-tooltip :content="d" placement="top">
                  <span>{{ d.slice(5) }}</span>
                </el-tooltip>
              </template>
              <template #default="scope">
                <el-tooltip :content="loadTip(scope.row.cells[idx])" placement="top">
                  <div class="load-cell" :class="loadCellClass(scope.row.cells[idx])">{{ loadCellText(scope.row.cells[idx]) }}</div>
                </el-tooltip>
              </template>
            </el-table-column>
            <template #empty>
              <span>{{ loadLoading ? '负荷计算中…' : '暂无负荷数据（计划无任务或展望期超 366 天）' }}</span>
            </template>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <!-- ============ 计划表单弹窗 ============ -->
    <el-dialog :title="planDialogTitle" v-model="planDialogVisible" width="620px" append-to-body destroy-on-close>
      <el-form :model="planForm" ref="planFormRef" :rules="planRules" label-width="110px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="计划号">
              <el-input :model-value="planForm.planNo || '保存后自动生成'" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划名称" prop="planName">
              <el-input v-model="planForm.planName" placeholder="例如：2026 年 12 月生产排程" maxlength="128" show-word-limit />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="展望期开始" prop="horizonStart">
              <el-date-picker v-model="planForm.horizonStart" type="date" value-format="YYYY-MM-DD" placeholder="必填" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="展望期结束" prop="horizonEnd">
              <el-date-picker v-model="planForm.horizonEnd" type="date" value-format="YYYY-MM-DD" placeholder="必填（跨度 ≤ 366 天）" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="来源MPS计划">
              <el-select v-model="planForm.mpsPlanId" placeholder="留空 = 独立排程（仅列已审核 MPS 计划）" clearable filterable style="width: 100%">
                <el-option v-for="item in mpsOptions" :key="item.id" :label="`${item.planNo} ${item.planName || ''}`" :value="item.id" />
              </el-select>
              <div v-if="mpsOptionsFailed" class="pmc-form-tip">MPS 计划列表加载失败（可能缺少 pmc:mps:list 权限），可直接留空做独立排程。</div>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="planForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="planDialogVisible = false">取 消</el-button>
        <el-button type="primary" :loading="planSubmitting" @click="submitPlan">确 定</el-button>
      </template>
    </el-dialog>

    <!-- ============ 自动排程弹窗 ============ -->
    <el-dialog title="自动排程" v-model="autoDialogVisible" width="760px" append-to-body destroy-on-close>
      <el-alert
        :closable="false"
        type="info"
        show-icon
        title="自动排程会把已审核 MPS 行（或下方手工行）按车间工作日历逐日消耗产能铺成任务；重排前会清理未建单的旧任务，已建单任务存在时会被拒绝。"
        class="mb8"
      />
      <el-form label-width="110px">
        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="窗口开始">
              <el-date-picker
                v-model="autoForm.dateStart"
                type="date"
                value-format="YYYY-MM-DD"
                :placeholder="currentPlan?.horizonStart || '默认展望期开始'"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="窗口结束">
              <el-date-picker
                v-model="autoForm.dateEnd"
                type="date"
                value-format="YYYY-MM-DD"
                :placeholder="currentPlan?.horizonEnd || '默认展望期结束'"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="默认车间">
              <site-selector v-model="autoForm.defaultWorkshopSiteId" domain-code="PRODUCTION" usage-code="PRODUCTION" placeholder="可空：按物料历史工单推断" />
            </el-form-item>
          </el-col>
        </el-row>
        <template v-if="currentPlan && !currentPlan.mpsPlanId">
          <el-form-item label="排程行">
            <div class="pmc-manual-table">
              <el-table :data="autoForm.manualLines" border size="small">
                <el-table-column label="物料" min-width="220">
                  <template #default="scope">
                    <el-select v-model="scope.row.materialId" filterable placeholder="选择物料" style="width: 100%">
                      <el-option
                        v-for="m in materialOptions"
                        :key="m.id"
                        :label="`${m.materialCode} ${m.materialName} ${m.specModel || ''}`"
                        :value="m.id"
                      />
                    </el-select>
                  </template>
                </el-table-column>
                <el-table-column label="数量" width="140">
                  <template #default="scope">
                    <el-input-number v-model="scope.row.scheduleQty" :min="0.000001" :controls="false" style="width: 100%" />
                  </template>
                </el-table-column>
                <el-table-column label="优先级" width="110">
                  <template #default="scope">
                    <el-input-number v-model="scope.row.priority" :min="1" :max="9" :controls="false" style="width: 100%" />
                  </template>
                </el-table-column>
                <el-table-column label="指定车间（可空）" min-width="200">
                  <template #default="scope">
                    <site-selector v-model="scope.row.workshopSiteId" domain-code="PRODUCTION" usage-code="PRODUCTION" placeholder="走默认车间/历史车间" />
                  </template>
                </el-table-column>
                <el-table-column label="操作" width="60" align="center">
                  <template #default="scope">
                    <el-button link type="danger" icon="Delete" @click="removeManualLine(scope.$index)" />
                  </template>
                </el-table-column>
              </el-table>
              <el-button link type="primary" icon="Plus" class="mt4" @click="addManualLine">添加行</el-button>
            </div>
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="autoDialogVisible = false">取 消</el-button>
        <el-button type="primary" :loading="autoSubmitting" @click="submitAuto">开始排程</el-button>
      </template>
    </el-dialog>

    <!-- ============ 自动排程结果弹窗 ============ -->
    <el-dialog title="自动排程结果" v-model="autoResultVisible" width="560px" append-to-body>
      <el-descriptions :column="1" border>
        <el-descriptions-item label="本次生成任务">{{ autoResult?.scheduledCount ?? 0 }} 行</el-descriptions-item>
        <el-descriptions-item label="未排程行">{{ autoResult?.rejectedLines?.length ?? 0 }} 行</el-descriptions-item>
      </el-descriptions>
      <el-table v-if="autoResult?.rejectedLines?.length" :data="autoResult.rejectedLines" border size="small" class="mt8" max-height="260">
        <el-table-column label="物料编码" prop="materialCode" width="160" />
        <el-table-column label="未排程原因" prop="reason" show-overflow-tooltip />
      </el-table>
      <template #footer>
        <el-button type="primary" @click="autoResultVisible = false">知道了</el-button>
      </template>
    </el-dialog>

    <!-- ============ 任务调整弹窗 ============ -->
    <el-dialog title="调整排程任务" v-model="taskDialogVisible" width="560px" append-to-body destroy-on-close>
      <el-form label-width="110px">
        <el-form-item label="任务">
          <span>{{ taskForm.info }}</span>
        </el-form-item>
        <el-form-item label="车间/产线">
          <site-selector v-model="taskForm.workshopSiteId" domain-code="PRODUCTION" usage-code="PRODUCTION" placeholder="保持原车间可不改" />
        </el-form-item>
        <el-form-item label="计划开工日" required>
          <el-date-picker
            v-model="taskForm.planStartDate"
            type="date"
            value-format="YYYY-MM-DD"
            :default-value="ganttRange.start ? parseDate(ganttRange.start) : undefined"
            placeholder="须落在计划展望期内"
            style="width: 100%"
          />
          <div class="pmc-form-tip">改车间/开工日后，完工日期由后端按该车间日历产能与占用重算，无需手工填写。</div>
        </el-form-item>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="优先级">
              <el-input-number v-model="taskForm.priority" :min="1" :max="9" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="同日序号">
              <el-input-number v-model="taskForm.sequenceNo" :min="0" :controls="false" placeholder="留空自动取最大值+10" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input v-model="taskForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="taskDialogVisible = false">取 消</el-button>
        <el-button type="primary" :loading="taskSubmitting" @click="submitTask">保 存</el-button>
      </template>
    </el-dialog>

    <!-- ============ 建单结果弹窗 ============ -->
    <el-dialog title="生成工单结果" v-model="orderResultVisible" width="560px" append-to-body>
      <el-descriptions :column="1" border>
        <el-descriptions-item label="新建 DRAFT 工单">{{ orderResult?.createdCount ?? 0 }} 张</el-descriptions-item>
        <el-descriptions-item label="工单号">
          <span class="pmc-mo-nos">{{ (orderResult?.moNos || []).join('、') || '-' }}</span>
        </el-descriptions-item>
      </el-descriptions>
      <div class="pmc-form-tip">工单均为草稿状态，请在生产工单页核对后自行下达（下达将锁定库存）。</div>
      <template #footer>
        <el-button type="primary" @click="orderResultVisible = false">知道了</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.pmc-task-card {
  margin-top: 12px;
}

.pmc-task-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.pmc-task-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.pmc-plan-no {
  font-family: var(--el-font-family-mono, monospace);
  color: #1e3a5f;
}

.pmc-plan-horizon {
  font-weight: 400;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.pmc-count {
  font-weight: 600;
}

.pmc-count-ordered {
  color: var(--el-color-success);
}

.pmc-mat-code {
  font-family: var(--el-font-family-mono, monospace);
  font-weight: 600;
  color: #1e3a5f;
}

.pmc-gantt-tip {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.pmc-legend {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.pmc-legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gantt-legend,
.load-legend {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 3px;
}

.gantt-cell {
  height: 22px;
  line-height: 22px;
}

.gantt-bar {
  height: 16px;
  margin: 3px 1px;
  border-radius: 3px;
}

/* 状态取色与字典 list_class 语义对齐 */
.st-PENDING {
  background: #409eff;
}

.st-ORDERED {
  background: #67c23a;
}

.st-RELEASED {
  background: #e6a23c;
}

.st-IN_PROGRESS {
  background: #9254de;
}

.st-COMPLETED {
  background: #13c2c2;
}

.st-CANCELLED {
  background: #c0c4cc;
}

:deep(.gantt-day-col) {
  padding: 2px 0 !important;
}

:deep(.gantt-day-col .cell) {
  padding: 0 1px;
}

.load-cell {
  border-radius: 3px;
  padding: 1px 2px;
  font-size: 12px;
  min-height: 20px;
}

.load-over {
  background: var(--el-color-danger);
  color: #fff;
  font-weight: 600;
}

.load-full {
  background: var(--el-color-warning);
  color: #fff;
}

.load-free {
  background: var(--el-color-success-light-8);
  color: var(--el-color-success);
}

:deep(.load-col-weekend .cell) {
  color: var(--el-text-color-secondary);
}

.pmc-form-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}

.pmc-manual-table {
  width: 100%;
}

.pmc-mo-nos {
  word-break: break-all;
}

.mt8 {
  margin-top: 8px;
}

.mt4 {
  margin-top: 4px;
}

.mb8 {
  margin-bottom: 8px;
}
</style>
