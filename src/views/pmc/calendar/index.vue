<script setup lang="ts" name="PmcCalendar">
/**
 * PMC 工作日历页
 *
 * - 车间下拉取 /pmc/calendar/workshops（primary_usage=PRODUCTION 且启用）；主数据未维护时给空态引导
 * - 月视图按周铺开（周一开头），单元格 = 日期 + 该日各班次行（类型/班次/产能 dict-tag）
 * - 多选（点击切换、Shift 连选）后「批量设置」按车间×日期区间 upsert（/batch）；
 *   /batch 语义是区间铺行，故将所选日期拆成连续段逐段提交，不会误伤区间外的未选日期
 * - 双击/「编辑」单日：已有行逐条 PUT 修改或删除，新增班次行走 /batch 单日 upsert
 * - 未维护的日期后端按「标准工作日」兜底，单元格给灰字提示
 */
import type { PmcWorkCalendar, WorkshopOption } from '@/types/api/pmc/calendar'
import { batchSaveCalendar, delCalendarDay, listCalendarDays, listWorkshops, updateCalendarDay } from '@/api/pmc/calendar'

const { proxy } = getCurrentInstance()
const { erp_pmc_calendar_day_type, erp_pmc_shift_code } = useDict('erp_pmc_calendar_day_type', 'erp_pmc_shift_code')

/* ---------------- 车间 ---------------- */
const workshops = ref<WorkshopOption[]>([])
const workshopLoading = ref(false)
const siteId = ref<string>()

/* ---------------- 月份与网格 ---------------- */
const anchor = ref(currentMonth())
const loading = ref(false)
const dayMap = ref<Map<string, PmcWorkCalendar[]>>(new Map())

function currentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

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

/** 网格起止：覆盖整月的完整周（周一为首列） */
const gridRange = computed(() => {
  const [y, m] = anchor.value.split('-').map(Number)
  const first = fmtDate(new Date(y, m - 1, 1))
  const last = fmtDate(new Date(y, m, 0))
  const start = addDays(first, -((parseDate(first).getDay() + 6) % 7))
  const end = addDays(last, 6 - ((parseDate(last).getDay() + 6) % 7))
  return { start, end, monthFirst: first, monthLast: last }
})

const weeks = computed(() => {
  const { start, end, monthFirst, monthLast } = gridRange.value
  const list: Array<Array<{ date: string; inMonth: boolean; weekend: boolean }>> = []
  let cur = start
  while (cur <= end) {
    const week: Array<{ date: string; inMonth: boolean; weekend: boolean }> = []
    for (let i = 0; i < 7; i++) {
      const d = addDays(cur, i)
      const dw = parseDate(d).getDay()
      week.push({ date: d, inMonth: d >= monthFirst && d <= monthLast, weekend: dw === 0 || dw === 6 })
    }
    list.push(week)
    cur = addDays(cur, 7)
  }
  return list
})

const weekdays = ['一', '二', '三', '四', '五', '六', '日']

/* ---------------- 选择 ---------------- */
const selected = ref<string[]>([])
const lastPicked = ref<string>()
const selectedCount = computed(() => selected.value.length)

function isSelected(d: string): boolean {
  return selected.value.includes(d)
}

function onCellClick(date: string, ev: MouseEvent) {
  if (ev.shiftKey && lastPicked.value) {
    const [a, b] = [lastPicked.value, date].sort()
    const range: string[] = []
    for (let cur = a; cur <= b; cur = addDays(cur, 1)) range.push(cur)
    const merged = new Set([...selected.value, ...range])
    selected.value = Array.from(merged).sort()
    return
  }
  lastPicked.value = date
  if (isSelected(date)) {
    selected.value = selected.value.filter((d: string) => d !== date)
  } else {
    selected.value = [...selected.value, date].sort()
  }
}

function selectMonth() {
  const { monthFirst, monthLast } = gridRange.value
  const all: string[] = []
  for (let cur = monthFirst; cur <= monthLast; cur = addDays(cur, 1)) all.push(cur)
  selected.value = all
  lastPicked.value = monthLast
}

function clearSelection() {
  selected.value = []
  lastPicked.value = undefined
}

/* ---------------- 数据加载 ---------------- */
function loadWorkshops() {
  workshopLoading.value = true
  listWorkshops()
    .then((res) => {
      workshops.value = res.data || []
      if (!siteId.value && workshops.value.length) {
        siteId.value = workshops.value[0].siteId
      }
      if (workshops.value.length && !dayMap.value.size) loadDays()
    })
    .finally(() => {
      workshopLoading.value = false
    })
}

function loadDays() {
  loading.value = true
  const { start, end } = gridRange.value
  listCalendarDays({ siteId: siteId.value, startDate: start, endDate: end })
    .then((res) => {
      const map = new Map<string, PmcWorkCalendar[]>()
      for (const row of res.data || []) {
        const key = row.calendarDate!
        if (!map.has(key)) map.set(key, [])
        map.get(key)!.push(row)
      }
      dayMap.value = map
    })
    .finally(() => {
      loading.value = false
    })
}

watch(anchor, loadDays)
watch(siteId, () => {
  clearSelection()
  loadDays()
})

function shiftMonth(delta: number) {
  const [y, m] = anchor.value.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  anchor.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/* ---------------- 批量设置 ---------------- */
const batchVisible = ref(false)
const batchSubmitting = ref(false)
const batchForm = reactive({
  dayType: 'WORK',
  shiftCode: 'DAY',
  capacityQty: 0,
  remark: undefined as string | undefined,
})

function openBatch() {
  if (!siteId.value) {
    proxy.$modal.msgWarning('请先选择车间')
    return
  }
  if (!selectedCount.value) {
    proxy.$modal.msgWarning('请先在日历上点选日期（Shift 可连选区间）')
    return
  }
  batchVisible.value = true
}

/** 把所选日期拆成连续段（/batch 按区间铺行，拆段避免误伤未选日期） */
function toRuns(dates: string[]): Array<{ start: string; end: string }> {
  const sorted = [...dates].sort()
  const runs: Array<{ start: string; end: string }> = []
  let start = sorted[0]
  let prev = sorted[0]
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === addDays(prev, 1)) {
      prev = sorted[i]
    } else {
      runs.push({ start, end: prev })
      start = sorted[i]
      prev = sorted[i]
    }
  }
  runs.push({ start, end: prev })
  return runs
}

function submitBatch() {
  if (!siteId.value) return
  const runs = toRuns(selected.value)
  batchSubmitting.value = true
  let submitted = 0
  Promise.all(
    runs.map((r) =>
      batchSaveCalendar({
        siteIds: [siteId.value!],
        startDate: r.start,
        endDate: r.end,
        dayType: batchForm.dayType,
        shiftCode: batchForm.shiftCode,
        capacityQty: batchForm.capacityQty,
        remark: batchForm.remark || undefined,
      }).then((res) => {
        submitted += res.data || 0
      })
    )
  )
    .then(() => {
      proxy.$modal.msgSuccess(`批量设置完成，共提交 ${submitted} 行日历`)
      batchVisible.value = false
      loadDays()
    })
    .finally(() => {
      batchSubmitting.value = false
    })
}

/* ---------------- 单日编辑 ---------------- */
interface DayRowEdit {
  id?: string
  shiftCode: string
  dayType: string
  capacityQty: number
  remark?: string
}

const dayVisible = ref(false)
const daySaving = ref(false)
const dayDate = ref('')
const dayRows = ref<DayRowEdit[]>([])

function openDay(date: string) {
  dayDate.value = date
  const rows = dayMap.value.get(date) || []
  dayRows.value = rows.map((r: PmcWorkCalendar) => ({
    id: r.id,
    shiftCode: r.shiftCode || 'DAY',
    dayType: r.dayType || 'WORK',
    capacityQty: Number(r.capacityQty ?? 0),
    remark: r.remark,
  }))
  dayVisible.value = true
}

function addDayRow() {
  dayRows.value.push({ shiftCode: 'DAY', dayType: 'WORK', capacityQty: 0, remark: undefined })
}

function removeDayRow(index: number) {
  const row = dayRows.value[index]
  if (!row.id) {
    dayRows.value.splice(index, 1)
    return
  }
  proxy.$modal
    .confirm('是否删除该班次日历行？')
    .then(() => delCalendarDay(row.id!))
    .then(() => {
      dayRows.value.splice(index, 1)
      proxy.$modal.msgSuccess('已删除')
      loadDays()
    })
    .catch(() => {})
}

function submitDay() {
  if (!siteId.value) return
  daySaving.value = true
  const existing = dayRows.value.filter((r: DayRowEdit) => r.id)
  const fresh = dayRows.value.filter((r: DayRowEdit) => !r.id)
  const reqs: Array<Promise<any>> = existing.map((r: DayRowEdit) =>
    updateCalendarDay({
      id: r.id,
      siteId: siteId.value,
      calendarDate: dayDate.value,
      shiftCode: r.shiftCode,
      dayType: r.dayType,
      capacityQty: r.capacityQty,
      remark: r.remark,
    })
  )
  for (const r of fresh) {
    reqs.push(
      batchSaveCalendar({
        siteIds: [siteId.value],
        startDate: dayDate.value,
        endDate: dayDate.value,
        dayType: r.dayType,
        shiftCode: r.shiftCode,
        capacityQty: r.capacityQty,
        remark: r.remark,
      })
    )
  }
  Promise.all(reqs)
    .then(() => {
      proxy.$modal.msgSuccess('单日日历已保存')
      dayVisible.value = false
      loadDays()
    })
    .finally(() => {
      daySaving.value = false
    })
}

/* ---------------- 展示辅助 ---------------- */
function formatQty(qty?: number | null): string {
  if (qty === undefined || qty === null) return '0'
  const n = Number(qty)
  return Number.isFinite(n) ? String(parseFloat(n.toFixed(2))) : String(qty)
}

loadWorkshops()
</script>

<template>
  <div class="app-container">
    <el-row :gutter="12" class="mb8" align="middle">
      <el-col :span="4">
        <el-select v-model="siteId" placeholder="选择车间" :loading="workshopLoading" filterable style="width: 100%">
          <el-option
            v-for="w in workshops"
            :key="w.siteId"
            :label="`${w.siteCode} ${w.siteName}`"
            :value="w.siteId!"
          />
        </el-select>
      </el-col>
      <el-col :span="10">
        <el-button-group>
          <el-button icon="ArrowLeft" @click="shiftMonth(-1)">上月</el-button>
          <el-date-picker v-model="anchor" type="month" value-format="YYYY-MM" :clearable="false" style="width: 140px" />
          <el-button @click="shiftMonth(1)">
            下月<el-icon class="el-icon--right"><ArrowRight /></el-icon>
          </el-button>
        </el-button-group>
        <el-button class="ml8" @click="anchor = currentMonth()">本月</el-button>
        <el-button icon="Refresh" @click="loadDays">刷新</el-button>
      </el-col>
      <el-col :span="10" class="pmc-cal-actions">
        <span class="pmc-select-tip">已选 {{ selectedCount }} 天</span>
        <el-button size="small" @click="selectMonth">全选本月</el-button>
        <el-button size="small" :disabled="!selectedCount" @click="clearSelection">清空选择</el-button>
        <el-button
          type="primary"
          size="small"
          icon="Edit"
          :disabled="!selectedCount || !siteId"
          @click="openBatch"
          v-hasPermi="['pmc:calendar:add']"
        >
          批量设置
        </el-button>
      </el-col>
    </el-row>

    <el-alert
      v-if="!workshopLoading && !workshops.length"
      type="warning"
      :closable="false"
      show-icon
      title="暂无可选的生产车间"
      description="未找到 primary_usage=PRODUCTION 且启用状态的站点。请先在「基础数据 - 地点档案」维护生产车间，再回来维护工作日历。"
      class="mb8"
    />

    <el-card shadow="never" v-loading="loading">
      <el-empty
        v-if="!workshops.length && !workshopLoading"
        description="请先在基础数据维护生产车间（站点用途 PRODUCTION），日历将按车间维度维护"
      />
      <table v-else class="pmc-cal-table" border="0">
        <thead>
          <tr>
            <th v-for="w in weekdays" :key="w" class="pmc-cal-week">{{ w }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(week, wi) in weeks" :key="wi">
            <td
              v-for="cell in week"
              :key="cell.date"
              class="pmc-cal-cell"
              :class="{
                'pmc-cal-out': !cell.inMonth,
                'pmc-cal-weekend': cell.weekend,
                'pmc-cal-picked': isSelected(cell.date),
              }"
              @click="onCellClick(cell.date, $event)"
              @dblclick="cell.inMonth && siteId && openDay(cell.date)"
            >
              <div class="pmc-cal-date">
                <span>{{ parseDate(cell.date).getDate() }}</span>
                <el-button
                  v-if="cell.inMonth && siteId"
                  link
                  type="primary"
                  icon="EditPen"
                  class="pmc-cal-edit"
                  @click.stop="openDay(cell.date)"
                  v-hasPermi="['pmc:calendar:edit']"
                />
              </div>
              <div v-for="row in dayMap.get(cell.date) || []" :key="row.id" class="pmc-cal-row" @click.stop="openDay(cell.date)">
                <dict-tag :options="erp_pmc_calendar_day_type" :value="row.dayType" />
                <dict-tag :options="erp_pmc_shift_code" :value="row.shiftCode" />
                <span class="pmc-cal-cap">{{ formatQty(row.capacityQty) }}</span>
              </div>
              <div v-if="cell.inMonth && siteId && !(dayMap.get(cell.date) || []).length" class="pmc-cal-none">未维护·按标准工作日</div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="workshops.length" class="pmc-cal-tip">
        单击/Shift 单击选择日期后「批量设置」；双击日期格（或点格内编辑图标）维护单日各班次。产能 0 或非工作日表示当日该班次不排产。
      </div>
    </el-card>

    <!-- ============ 批量设置弹窗 ============ -->
    <el-dialog title="批量设置日期类型" v-model="batchVisible" width="520px" append-to-body>
      <el-alert
        :closable="false"
        type="info"
        show-icon
        :title="`将对 ${selectedCount} 个所选日期（拆为连续区间提交）按当前车间 upsert 日历行`"
        class="mb8"
      />
      <el-form :model="batchForm" label-width="90px">
        <el-form-item label="日期类型" required>
          <el-select v-model="batchForm.dayType" style="width: 100%">
            <el-option v-for="item in erp_pmc_calendar_day_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="班次" required>
          <el-select v-model="batchForm.shiftCode" style="width: 100%">
            <el-option v-for="item in erp_pmc_shift_code" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="标准产能">
          <el-input-number v-model="batchForm.capacityQty" :min="0" style="width: 100%" />
          <div class="pmc-form-tip">基本单位数量；0 = 该班次不排产（休息日/节假日请配 0）</div>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="batchForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="batchVisible = false">取 消</el-button>
        <el-button type="primary" :loading="batchSubmitting" @click="submitBatch">确 定</el-button>
      </template>
    </el-dialog>

    <!-- ============ 单日编辑弹窗 ============ -->
    <el-dialog :title="`${dayDate} 班次维护`" v-model="dayVisible" width="720px" append-to-body destroy-on-close>
      <el-table :data="dayRows" border size="small">
        <el-table-column label="班次" width="150">
          <template #default="scope">
            <el-select v-model="scope.row.shiftCode" :disabled="!!scope.row.id" style="width: 100%">
              <el-option v-for="item in erp_pmc_shift_code" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="日期类型" width="150">
          <template #default="scope">
            <el-select v-model="scope.row.dayType" style="width: 100%">
              <el-option v-for="item in erp_pmc_calendar_day_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="标准产能" width="140">
          <template #default="scope">
            <el-input-number v-model="scope.row.capacityQty" :min="0" :controls="false" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="备注" min-width="160">
          <template #default="scope">
            <el-input v-model="scope.row.remark" maxlength="500" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template #default="scope">
            <el-button link type="danger" icon="Delete" @click="removeDayRow(scope.$index)" v-hasPermi="['pmc:calendar:remove']" />
          </template>
        </el-table-column>
        <template #empty>
          <span>当日尚无日历行（按标准工作日参与排程），点「添加班次」维护</span>
        </template>
      </el-table>
      <el-button link type="primary" icon="Plus" class="mt4" @click="addDayRow">添加班次</el-button>
      <template #footer>
        <el-button @click="dayVisible = false">取 消</el-button>
        <el-button type="primary" :loading="daySaving" @click="submitDay">保 存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.pmc-cal-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.pmc-select-tip {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.ml8 {
  margin-left: 8px;
}

.mb8 {
  margin-bottom: 8px;
}

.mt4 {
  margin-top: 4px;
}

.pmc-cal-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}

.pmc-cal-week {
  padding: 6px 0;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.pmc-cal-cell {
  height: 92px;
  vertical-align: top;
  border: 1px solid var(--el-border-color-lighter);
  padding: 4px 6px;
  cursor: pointer;
  user-select: none;
}

.pmc-cal-cell:hover {
  background: var(--el-fill-color-light);
}

.pmc-cal-out {
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-placeholder);
}

.pmc-cal-weekend .pmc-cal-date {
  color: var(--el-color-danger);
}

.pmc-cal-picked {
  background: var(--el-color-primary-light-8);
  box-shadow: inset 0 0 0 2px var(--el-color-primary);
}

.pmc-cal-date {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 4px;
}

.pmc-cal-edit {
  opacity: 0;
  transition: opacity 0.15s;
}

.pmc-cal-cell:hover .pmc-cal-edit {
  opacity: 1;
}

.pmc-cal-row {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 2px;
  font-size: 12px;
}

.pmc-cal-cap {
  color: var(--el-text-color-secondary);
}

.pmc-cal-none {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.pmc-cal-tip {
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.pmc-form-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}
</style>
