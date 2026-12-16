<script setup lang="ts" name="ProjectGantt">
/**
 * 项目甘特图（原生实现，无第三方库）
 *
 * - 按阶段分组展示任务条，按计划开始/结束日期定位
 * - 今日线、周末底色、状态图例
 * - 依赖关系以列表形式补充展示（图形连线不在第一版范围）
 */
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import type { ProjectPhase } from '@/types/api/plm/phase'
import type { ProjectTask, ProjectTaskDependency } from '@/types/api/plm/task'
import { listProjectTasks, listTaskDependencies } from '@/api/plm/task'
import { listProjectPhases } from '@/api/plm/phase'
import ProjectSelect from '../../shared/ProjectSelect.vue'
import { useUserOptions } from '../../shared/useUserOptions'
import { dictLabel } from '../../shared/utils'

const route = useRoute()
const router = useRouter()
const { userName } = useUserOptions()
const { erp_pm_task_status, erp_pm_phase_status, erp_pm_task_dependency_type } = useDict(
  'erp_pm_task_status',
  'erp_pm_phase_status',
  'erp_pm_task_dependency_type',
)

const DAY_WIDTH = 26
const projectId = ref<string>(typeof route.query.projectId === 'string' ? route.query.projectId : undefined)
const loading = ref(false)
const tasks = ref<ProjectTask[]>([])
const phases = ref<ProjectPhase[]>([])
const dependencies = ref<ProjectTaskDependency[]>([])
const scroller = ref<HTMLElement>()

watch(projectId, (val: string | undefined) => {
  router.replace({ query: { ...route.query, projectId: val } })
  load()
})

function toDate(value?: string): Date | undefined {
  if (!value) return undefined
  const [datePart] = value.split(' ')
  const parts = datePart.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return undefined
  return new Date(parts[0], parts[1] - 1, parts[2])
}

function dateKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + days)
  return copy
}

function diffDays(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((b - a) / 86400000)
}

const range = computed(() => {
  const dates: Date[] = []
  tasks.value.forEach((task: ProjectTask) => {
    const start = toDate(task.plannedStartAt)
    const end = toDate(task.plannedEndAt)
    if (start) dates.push(start)
    if (end) dates.push(end)
  })
  const today = new Date()
  if (dates.length === 0) {
    return { start: addDays(today, -7), end: addDays(today, 21) }
  }
  let min = dates[0]
  let max = dates[0]
  dates.forEach((date) => {
    if (date < min) min = date
    if (date > max) max = date
  })
  if (today < min && diffDays(today, min) < 30) min = today
  if (today > max && diffDays(max, today) < 30) max = today
  return { start: addDays(min, -3), end: addDays(max, 3) }
})

interface DayCell {
  key: string
  dayText: string
  monthText: string
  isWeekend: boolean
  isToday: boolean
}

const days = computed(() => {
  const total = diffDays(range.value.start, range.value.end) + 1
  const todayKey = dateKey(new Date())
  return Array.from({ length: total }, (_, index) => {
    const date = addDays(range.value.start, index)
    const dayOfWeek = date.getDay()
    return {
      key: dateKey(date),
      dayText: String(date.getDate()),
      monthText: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      isToday: dateKey(date) === todayKey,
    }
  })
})

const months = computed(() => {
  const groups: { label: string; count: number }[] = []
  days.value.forEach((day: DayCell) => {
    const last = groups[groups.length - 1]
    if (last && last.label === day.monthText) {
      last.count += 1
    } else {
      groups.push({ label: day.monthText, count: 1 })
    }
  })
  return groups
})

const todayOffset = computed(() => {
  const today = new Date()
  const offset = diffDays(range.value.start, today)
  return offset >= 0 && offset < days.value.length ? offset : -1
})

interface GanttRow {
  type: 'phase' | 'task'
  key: string
  label: string
  task?: ProjectTask
  bar?: { left: number; width: number; color: string; text: string }
}

const statusColors: Record<string, string> = {
  TODO: '#909399',
  IN_PROGRESS: '#1d4ed8',
  BLOCKED: '#f56c6c',
  COMPLETED: '#67c23a',
  CANCELLED: '#c0c4cc',
}

const rows = computed<GanttRow[]>(() => {
  const result: GanttRow[] = []
  const phaseOrder = phases.value.map((phase: ProjectPhase) => phase.id)
  const sorted = [...tasks.value].sort((a, b) => {
    const pa = phaseOrder.indexOf(a.phaseId || '')
    const pb = phaseOrder.indexOf(b.phaseId || '')
    if (pa !== pb) return (pa < 0 ? 999 : pa) - (pb < 0 ? 999 : pb)
    return (a.plannedStartAt || '9999').localeCompare(b.plannedStartAt || '9999')
  })
  const groups = new Map<string, ProjectTask[]>()
  sorted.forEach((task) => {
    const key = task.phaseId || ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(task)
  })
  groups.forEach((groupTasks, phaseId) => {
    const phase = phases.value.find((item: ProjectPhase) => item.id === phaseId)
    result.push({
      type: 'phase',
      key: 'phase-' + (phaseId || 'none'),
      label: phase ? `${phase.phaseName}（${dictLabel(erp_pm_phase_status.value, phase.status)}）` : '未归属阶段',
    })
    groupTasks.forEach((task) => {
      const start = toDate(task.plannedStartAt)
      const end = toDate(task.plannedEndAt) || start
      let bar
      if (start && end) {
        const left = diffDays(range.value.start, start) * DAY_WIDTH
        const width = Math.max((diffDays(start, end) + 1) * DAY_WIDTH - 2, DAY_WIDTH - 2)
        bar = {
          left,
          width,
          color: statusColors[task.status || 'TODO'] || '#909399',
          text: `${Number(task.progressPercent || 0).toFixed(0)}%`,
        }
      }
      result.push({
        type: 'task',
        key: task.id!,
        label: [task.taskNo, task.taskName].filter(Boolean).join(' '),
        task,
        bar,
      })
    })
  })
  return result
})

const unscheduled = computed(() => tasks.value.filter((task: ProjectTask) => !toDate(task.plannedStartAt)))

function depText(id?: string): string {
  return tasks.value.find((task: ProjectTask) => task.id === id)?.taskName || id || '-'
}

function scrollToToday() {
  if (!scroller.value || todayOffset.value < 0) return
  scroller.value.scrollLeft = Math.max(todayOffset.value * DAY_WIDTH - 200, 0)
}

function load() {
  if (!projectId.value) {
    tasks.value = []
    phases.value = []
    dependencies.value = []
    return
  }
  loading.value = true
  const pid = projectId.value
  Promise.all([
    listProjectTasks(pid).then((res) => {
      tasks.value = res.data || []
    }),
    listProjectPhases(pid).then((res) => {
      phases.value = res.data || []
    }),
    listTaskDependencies(pid).then((res) => {
      dependencies.value = res.data || []
    }),
  ])
    .catch(() => {
      ElMessage.error('甘特图数据加载失败')
    })
    .finally(() => {
      loading.value = false
      nextTick(scrollToToday)
    })
}

load()
</script>

<template>
  <div class="app-container gantt-page">
    <div class="page-toolbar">
      <div class="toolbar-left">
        <ProjectSelect v-model="projectId" style="width: 300px" placeholder="选择项目" />
        <el-button :disabled="!projectId" @click="scrollToToday">回到今天</el-button>
      </div>
      <div class="legend">
        <span v-for="(color, key) in statusColors" :key="key" class="legend-item">
          <i class="legend-dot" :style="{ background: color }"></i>
          {{ dictLabel(erp_pm_task_status, key) }}
        </span>
      </div>
    </div>

    <el-empty v-if="!projectId" description="请选择项目查看甘特图" :image-size="80" />
    <div v-else v-loading="loading" class="gantt-wrap">
      <div v-if="tasks.length === 0" class="gantt-empty">该项目暂无任务</div>
      <template v-else>
        <div class="gantt-scroll" ref="scroller">
          <div class="gantt-inner" :style="{ width: 320 + days.length * DAY_WIDTH + 'px' }">
            <div class="gantt-head">
              <div class="left-head">任务</div>
              <div class="right-head">
                <div class="month-row">
                  <div v-for="month in months" :key="month.label" class="month-cell" :style="{ width: month.count * DAY_WIDTH + 'px' }">
                    {{ month.label }}
                  </div>
                </div>
                <div class="day-row">
                  <div
                    v-for="day in days"
                    :key="day.key"
                    class="day-cell"
                    :class="{ 'is-weekend': day.isWeekend, 'is-today': day.isToday }"
                    :style="{ width: DAY_WIDTH + 'px' }"
                  >
                    {{ day.dayText }}
                  </div>
                </div>
              </div>
            </div>

            <div class="gantt-body">
              <div class="gantt-left">
                <div v-for="row in rows" :key="row.key" class="left-row" :class="{ 'is-phase': row.type === 'phase' }">
                  <template v-if="row.type === 'phase'">
                    <span class="phase-label">{{ row.label }}</span>
                  </template>
                  <template v-else>
                    <span class="task-label" :title="row.label">{{ row.label }}</span>
                    <span class="task-owner">{{ userName(row.task?.ownerUserId) }}</span>
                  </template>
                </div>
              </div>
              <div class="gantt-right" :style="{ width: days.length * DAY_WIDTH + 'px' }">
                <div class="grid-bg">
                  <div
                    v-for="day in days"
                    :key="day.key"
                    class="grid-col"
                    :class="{ 'is-weekend': day.isWeekend, 'is-today': day.isToday }"
                    :style="{ width: DAY_WIDTH + 'px' }"
                  ></div>
                </div>
                <div v-for="row in rows" :key="row.key" class="right-row" :class="{ 'is-phase': row.type === 'phase' }">
                  <div
                    v-if="row.bar"
                    class="gantt-bar"
                    :style="{ left: row.bar.left + 'px', width: row.bar.width + 'px', background: row.bar.color }"
                    :title="row.label"
                  >
                    <span class="bar-text">{{ row.bar.text }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-if="unscheduled.length > 0" class="unscheduled">
          <span class="unscheduled-title">未排期任务：</span>
          <el-tag v-for="task in unscheduled" :key="task.id" size="small" type="info" effect="plain" class="unscheduled-tag">
            {{ task.taskName }}
          </el-tag>
        </div>

        <div class="dep-panel">
          <div class="dep-title">任务依赖（{{ dependencies.length }}）</div>
          <el-table v-if="dependencies.length > 0" :data="dependencies" size="small" border>
            <el-table-column label="前置任务" min-width="180">
              <template #default="{ row }">{{ depText(row.predecessorTaskId) }}</template>
            </el-table-column>
            <el-table-column label="后置任务" min-width="180">
              <template #default="{ row }">{{ depText(row.successorTaskId) }}</template>
            </el-table-column>
            <el-table-column label="类型" width="90" align="center">
              <template #default="{ row }">{{ dictLabel(erp_pm_task_dependency_type, row.dependencyType) }}</template>
            </el-table-column>
            <el-table-column label="延时(天)" prop="lagDays" width="90" align="center" />
          </el-table>
          <div v-else class="dep-empty">该项目暂无任务依赖</div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.gantt-page {
  background: #f5f6f8;
}

.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.legend {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 12px;
  color: #606266;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.legend-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
}

.gantt-wrap {
  background: #fff;
  border: 1px solid var(--el-border-color);
}

.gantt-empty {
  padding: 60px 0;
  text-align: center;
  color: #909399;
}

.gantt-scroll {
  overflow: auto;
  max-height: 560px;
}

.gantt-inner {
  position: relative;
}

.gantt-head {
  display: flex;
  position: sticky;
  top: 0;
  z-index: 3;
  background: #f5f7fa;
  border-bottom: 1px solid #dcdfe6;
}

.left-head {
  width: 320px;
  min-width: 320px;
  padding: 0 10px;
  line-height: 52px;
  font-size: 13px;
  font-weight: 600;
  border-right: 1px solid #dcdfe6;
}

.right-head {
  flex: 1;
}

.month-row {
  display: flex;
  height: 26px;
  border-bottom: 1px solid #e4e7ed;
}

.month-cell {
  flex: none;
  font-size: 12px;
  text-align: center;
  line-height: 26px;
  color: #303133;
  border-right: 1px solid #e4e7ed;
  overflow: hidden;
  white-space: nowrap;
}

.day-row {
  display: flex;
  height: 26px;
}

.day-cell {
  flex: none;
  font-size: 11px;
  text-align: center;
  line-height: 26px;
  color: #606266;
  border-right: 1px solid #f0f2f5;
}

.day-cell.is-weekend {
  background: #f7f8fa;
  color: #a8abb2;
}

.day-cell.is-today {
  background: #fde2e2;
  color: #f56c6c;
  font-weight: 700;
}

.gantt-body {
  display: flex;
}

.gantt-left {
  width: 320px;
  min-width: 320px;
  border-right: 1px solid #dcdfe6;
}

.left-row {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 10px;
  border-bottom: 1px solid #f0f2f5;
  font-size: 12px;
}

.left-row.is-phase {
  background: #fafafa;
}

.phase-label {
  font-weight: 600;
  color: #303133;
  font-size: 12px;
}

.task-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #303133;
}

.task-owner {
  color: #909399;
  font-size: 11px;
  white-space: nowrap;
}

.gantt-right {
  position: relative;
  flex: none;
}

.grid-bg {
  position: absolute;
  inset: 0;
  display: flex;
  z-index: 0;
}

.grid-col {
  flex: none;
  height: 100%;
  border-right: 1px solid #f5f6f8;
}

.grid-col.is-weekend {
  background: #fafbfc;
}

.grid-col.is-today {
  background: #fdf3f3;
}

.right-row {
  position: relative;
  height: 34px;
  border-bottom: 1px solid #f0f2f5;
  z-index: 1;
}

.right-row.is-phase {
  background: rgba(250, 250, 250, 0.8);
}

.gantt-bar {
  position: absolute;
  top: 7px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 10px;
  overflow: hidden;
  white-space: nowrap;
}

.bar-text {
  padding: 0 4px;
}

.unscheduled {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-top: 1px solid #e4e7ed;
  font-size: 12px;
}

.unscheduled-title {
  color: #909399;
}

.unscheduled-tag {
  margin: 0;
}

.dep-panel {
  margin-top: 10px;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
}

.dep-title {
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 8px;
  color: #303133;
}

.dep-empty {
  color: #909399;
  font-size: 12px;
}
</style>
