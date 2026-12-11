<script setup lang="ts" generic="T">
import { computed, onMounted, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Close, Refresh, Search, Setting } from '@element-plus/icons-vue'
import DataTable from '@/components/DataTable/index.vue'
import Pagination from '@/components/Pagination/index.vue'
import type { ErpColumn, StatusOption, StatusTone } from '@/components/DataTable/types'
import type {
  ErpFilterField,
  ErpListColumn,
  ErpListPageResponse,
  ErpListQueryParams,
  ErpStatusTagConfig
} from './types/query-list'

interface Props {
  title?: string
  storageKey: string
  filterFields?: ErpFilterField[]
  primaryFilterCount?: number
  columns: ErpListColumn[]
  fetchList?: (query: ErpListQueryParams) => Promise<ErpListPageResponse<T>>
  rows?: T[]
  totalCount?: number
  loading?: boolean
  pageSizes?: number[]
  defaultPageSize?: number
  showSelection?: boolean
  showActionColumn?: boolean
  actionColumnWidth?: number | string
  showSummary?: boolean
  drawerTitle?: string
  drawerSize?: string | number
  openDrawerOnDocClick?: boolean
  docNoField?: string
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  filterFields: () => [],
  primaryFilterCount: 3,
  fetchList: undefined,
  rows: () => [],
  totalCount: 0,
  loading: false,
  pageSizes: () => [20, 50, 100, 200],
  defaultPageSize: 20,
  showSelection: true,
  showActionColumn: true,
  actionColumnWidth: 130,
  showSummary: true,
  drawerTitle: '单据详情',
  drawerSize: '76%',
  openDrawerOnDocClick: true,
  docNoField: 'docNo'
})

const emit = defineEmits<{
  (e: 'selection-change', rows: T[]): void
  (e: 'doc-click', row: T, column: ErpListColumn): void
  (e: 'drawer-open', row: T): void
  (e: 'drawer-close'): void
  (e: 'query-change', params: ErpListQueryParams): void
}>()

type ColumnState = { visible: boolean; fixed?: 'left' | 'right' }

const filterModel = ref<Record<string, any>>({})
const pageNum = ref(1)
const pageSize = ref(props.defaultPageSize)
const sortState = ref<{ prop: string; order: 'ascending' | 'descending' | null }>({ prop: '', order: null })
const internalRows = ref<T[]>([])
const internalTotal = ref(0)
const internalLoading = ref(false)
const selectedRows = ref<T[]>([])
const drawerVisible = ref(false)
const activeRow = ref<T | null>(null)
const showAdvanced = ref(false)
const columnPanelVisible = ref(false)
const columnState = ref<Record<string, Partial<ColumnState>>>({})

const COLUMN_TYPE_MAP: Record<NonNullable<ErpListColumn['type']>, ErpColumn['type']> = {
  text: 'text',
  docNo: 'code',
  status: 'status',
  number: 'number',
  money: 'money',
  date: 'date'
}

const TONE_MAP: Record<ErpStatusTagConfig['theme'], StatusTone> = {
  draft: 'mute',
  pending: 'warn',
  approved: 'info',
  completed: 'ok',
  danger: 'bad'
}

function initFilterModel(): void {
  const model: Record<string, any> = {}
  for (const field of props.filterFields) {
    model[field.prop] = field.type === 'daterange' ? [] : undefined
  }
  filterModel.value = model
}

function defaultColumnState(): Record<string, ColumnState> {
  const state: Record<string, ColumnState> = {}
  for (const col of props.columns) {
    state[col.prop] = { visible: col.visible !== false, fixed: col.fixed === 'left' || col.fixed === 'right' ? col.fixed : undefined }
  }
  return state
}

function loadColumnState(): void {
  const state = defaultColumnState()
  try {
    const raw = localStorage.getItem(props.storageKey)
    if (raw) {
      const saved = JSON.parse(raw) as Record<string, Partial<ColumnState>>
      for (const col of props.columns) {
        if (saved[col.prop]) {
          state[col.prop] = {
            visible: saved[col.prop].visible !== false,
            fixed: saved[col.prop].fixed === 'left' || saved[col.prop].fixed === 'right' ? saved[col.prop].fixed : undefined
          }
        }
      }
    }
  } catch {
    // 本地配置损坏时回退默认列状态
  }
  columnState.value = state
}

function persistColumnState(): void {
  try {
    localStorage.setItem(props.storageKey, JSON.stringify(columnState.value))
  } catch {
    // localStorage 不可用时仅保留内存态
  }
}

function setColumnVisible(prop: string, visible: boolean): void {
  const current = columnState.value[prop] ?? {}
  columnState.value = { ...columnState.value, [prop]: { ...current, visible } }
}

function setColumnFixed(prop: string, fixed?: 'left' | 'right'): void {
  const current = columnState.value[prop] ?? { visible: true }
  columnState.value = { ...columnState.value, [prop]: { ...current, fixed } }
}

function resetColumns(): void {
  columnState.value = defaultColumnState()
}

const primaryFilterFields = computed<ErpFilterField[]>(() => {
  const explicit = props.filterFields.filter((field: ErpFilterField) => field.primary)
  return explicit.length > 0 ? explicit : props.filterFields.slice(0, props.primaryFilterCount)
})

const advancedFilterFields = computed<ErpFilterField[]>(() => {
  const primarySet = new Set(primaryFilterFields.value.map((field: ErpFilterField) => field.prop))
  return props.filterFields.filter((field: ErpFilterField) => !primarySet.has(field.prop))
})

const renderedFilterFields = computed<ErpFilterField[]>(() =>
  showAdvanced.value
    ? [...primaryFilterFields.value, ...advancedFilterFields.value]
    : primaryFilterFields.value
)

const visibleColumns = computed<ErpListColumn[]>(() =>
  props.columns.filter((col: ErpListColumn) => columnState.value[col.prop]?.visible !== false)
)

function toStatusMap(col: ErpListColumn): Record<string | number, StatusOption> | undefined {
  if (!col.statusMap) return undefined
  const map: Record<string | number, StatusOption> = {}
  for (const [key, config] of Object.entries(col.statusMap)) {
    map[key] = { text: config.label, tone: TONE_MAP[config.theme] }
  }
  return map
}

const tableColumns = computed<ErpColumn[]>(() => {
  const cols: ErpColumn[] = visibleColumns.value.map((col: ErpListColumn) => {
    const fixed = columnState.value[col.prop]?.fixed
    return {
      prop: col.prop,
      label: col.label,
      width: col.width,
      minWidth: col.minWidth,
      align: col.align,
      type: COLUMN_TYPE_MAP[col.type ?? 'text'],
      fixed: fixed === 'left' || fixed === 'right' ? fixed : undefined,
      sortable: col.sortable,
      statusMap: toStatusMap(col)
    }
  })
  cols.unshift({
    prop: '__index',
    label: '序号',
    width: 54,
    type: 'index',
    align: 'center',
    indexBase: (pageNum.value - 1) * pageSize.value
  })
  return cols
})

const displayRows = computed<T[]>(() => (props.fetchList ? internalRows.value : props.rows))
const displayTotal = computed<number>(() => (props.fetchList ? internalTotal.value : props.totalCount || displayRows.value.length))
const displayLoading = computed<boolean>(() => props.loading || internalLoading.value)

const summaryCells = computed(() =>
  visibleColumns.value
    .filter((col: ErpListColumn) => col.summary === 'sum')
    .map((col: ErpListColumn) => {
      const total = displayRows.value.reduce((sum: number, row: T) => sum + Number((row as any)?.[col.prop] ?? 0), 0)
      return { prop: col.prop, label: col.label, total, precision: col.precision ?? 2, prefix: col.prefix ?? '' }
    })
)

const activeDocNo = computed<string>(() => {
  if (!activeRow.value) return ''
  return String((activeRow.value as any)?.[props.docNoField] ?? '')
})

function fieldWidth(field: ErpFilterField): string {
  if (typeof field.width === 'number') return `${field.width}px`
  return field.width ?? '160px'
}

function buildQueryParams(): ErpListQueryParams {
  const params: Record<string, any> = {
    pageNum: pageNum.value,
    pageSize: pageSize.value
  }
  for (const field of props.filterFields) {
    const value = filterModel.value[field.prop]
    if (field.type === 'daterange') {
      if (Array.isArray(value) && value.length === 2) {
        params[`${field.prop}Start`] = value[0]
        params[`${field.prop}End`] = value[1]
      }
      continue
    }
    if (value === '' || value === null || value === undefined) continue
    params[field.prop] = value
  }
  if (sortState.value.prop && sortState.value.order) {
    params.sortField = sortState.value.prop
    params.sortOrder = sortState.value.order
  }
  return params as ErpListQueryParams
}

function emitQueryChange(): void {
  emit('query-change', buildQueryParams())
}

async function executeFetch(): Promise<void> {
  const fetcher = props.fetchList
  if (!fetcher) return
  internalLoading.value = true
  try {
    const res = await fetcher(buildQueryParams())
    internalRows.value = res.list ?? []
    internalTotal.value = res.total ?? 0
  } catch {
    internalRows.value = []
    internalTotal.value = 0
  } finally {
    internalLoading.value = false
  }
}

function search(): void {
  pageNum.value = 1
  emitQueryChange()
  if (props.fetchList) executeFetch()
}

function handleReset(): void {
  initFilterModel()
  pageNum.value = 1
  sortState.value = { prop: '', order: null }
  emitQueryChange()
  if (props.fetchList) executeFetch()
}

function handleSortChange(payload: { prop: string; order: string | null }): void {
  sortState.value = {
    prop: payload.prop,
    order: payload.order === 'ascending' || payload.order === 'descending' ? payload.order : null
  }
  pageNum.value = 1
  emitQueryChange()
  if (props.fetchList) executeFetch()
}

// 页码/页大小由下方 Pagination 的 v-model 同步，此处仅触发查询；
// 若回写事件载荷，Pagination 内部 clamp 页码时载荷携带旧值，会导致切 pageSize 后页码回弹
function handlePagination(): void {
  emitQueryChange()
  if (props.fetchList) executeFetch()
}

function handleSelectionChange(rows: any[]): void {
  selectedRows.value = rows as T[]
  emit('selection-change', rows as T[])
}

function handleDocNoClick(row: T, column: ErpListColumn): void {
  activeRow.value = row
  emit('doc-click', row, column)
  if (props.openDrawerOnDocClick) drawerVisible.value = true
}

function openDetailDrawer(row: T): void {
  activeRow.value = row
  drawerVisible.value = true
  emit('drawer-open', row)
}

function closeDetailDrawer(): void {
  drawerVisible.value = false
  emit('drawer-close')
}

function resolveStatus(value: unknown, col: ErpListColumn): ErpStatusTagConfig {
  return col.statusMap?.[String(value)] ?? { label: String(value ?? '—'), theme: 'draft' }
}

function formatCellValue(value: unknown, col: ErpListColumn): string {
  if (value === null || value === undefined || value === '') return '—'
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  const digits = col.precision ?? (col.type === 'money' ? 2 : undefined)
  const text = digits === undefined
    ? num.toLocaleString('zh-CN')
    : num.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return `${col.prefix ?? ''}${text}`
}

function formatSummary(value: number, precision: number, prefix: string): string {
  return `${prefix}${value.toLocaleString('zh-CN', { minimumFractionDigits: precision, maximumFractionDigits: precision })}`
}

loadColumnState()
initFilterModel()

watch(columnState, persistColumnState, { deep: true })
watch(() => props.storageKey, loadColumnState)

onMounted(() => {
  if (props.fetchList) executeFetch()
})

defineExpose({ search, handleReset, openDetailDrawer, closeDetailDrawer })
</script>

<template>
  <div class="erp-query-list-page">
    <section class="erp-filter-card">
      <el-form :inline="true" class="filter-form" @submit.prevent>
        <el-form-item v-for="field in renderedFilterFields" :key="field.prop" :label="field.label" class="filter-item">
          <el-input
            v-if="field.type === 'text'"
            v-model="filterModel[field.prop]"
            :placeholder="field.placeholder ?? `请输入${field.label}`"
            :style="{ width: fieldWidth(field) }"
            clearable
            @keyup.enter="search"
          />
          <el-input-number
            v-else-if="field.type === 'number'"
            v-model="filterModel[field.prop]"
            :controls="false"
            :style="{ width: fieldWidth(field) }"
            @keyup.enter="search"
          />
          <el-select
            v-else-if="field.type === 'select'"
            v-model="filterModel[field.prop]"
            :placeholder="field.placeholder ?? `请选择${field.label}`"
            :style="{ width: fieldWidth(field) }"
            clearable
            filterable
          >
            <el-option v-for="opt in field.options ?? []" :key="String(opt.value)" :label="opt.label" :value="opt.value" />
          </el-select>
          <el-date-picker
            v-else-if="field.type === 'daterange'"
            v-model="filterModel[field.prop]"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            :style="{ width: fieldWidth(field) }"
          />
          <el-date-picker
            v-else-if="field.type === 'date'"
            v-model="filterModel[field.prop]"
            type="date"
            value-format="YYYY-MM-DD"
            :placeholder="field.placeholder ?? `请选择${field.label}`"
            :style="{ width: fieldWidth(field) }"
          />
        </el-form-item>

        <el-form-item class="filter-actions">
          <el-button type="primary" :icon="Search" @click="search">查询</el-button>
          <el-button :icon="Refresh" @click="handleReset">重置</el-button>
          <el-button v-if="advancedFilterFields.length > 0" link type="primary" @click="showAdvanced = !showAdvanced">
            {{ showAdvanced ? '收起高级' : '高级筛选' }}
            <el-icon><component :is="showAdvanced ? ArrowUp : ArrowDown" /></el-icon>
          </el-button>
        </el-form-item>
      </el-form>
    </section>

    <section class="erp-table-card">
      <div class="erp-list-toolbar">
        <div class="toolbar-left">
          <span class="list-title">{{ title }}</span>
          <span class="list-total tabular-nums">共 {{ displayTotal }} 条</span>
          <slot name="toolbar-left" />
        </div>
        <div class="toolbar-right">
          <slot name="toolbar-right" />
          <el-button size="small" :icon="Setting" @click="columnPanelVisible = true">列设置</el-button>
        </div>
      </div>

      <DataTable
        :columns="tableColumns"
        :data="displayRows"
        :loading="displayLoading"
        :row-height="28"
        :selectable="showSelection"
        :operation-width="actionColumnWidth"
        row-key="id"
        @selection-change="handleSelectionChange"
        @sort-change="handleSortChange"
      >
        <template v-for="col in visibleColumns" :key="col.prop" #[`col-${col.prop}`]="scope">
          <slot :name="`col-${col.prop}`" :row="scope.row" :value="scope.value" :index="scope.index" :column="col">
            <button
              v-if="col.isDocNo || col.type === 'docNo'"
              type="button"
              class="erp-doc-link"
              @click.stop="handleDocNoClick(scope.row, col)"
            >
              {{ scope.value ?? '—' }}
            </button>
            <span v-else-if="col.type === 'status'" class="erp-status-badge" :class="`is-${resolveStatus(scope.value, col).theme}`">
              {{ resolveStatus(scope.value, col).label }}
            </span>
            <span v-else-if="col.type === 'money' || col.type === 'number'" class="tabular-nums" :class="{ 'money-bold': col.type === 'money' }">
              {{ formatCellValue(scope.value, col) }}
            </span>
            <span v-else>{{ scope.value ?? '—' }}</span>
          </slot>
        </template>

        <template v-if="showActionColumn" #operation="{ row }">
          <slot name="row-actions" :row="row" :open-drawer="() => openDetailDrawer(row)">
            <el-button link type="primary" @click="openDetailDrawer(row)">详情</el-button>
          </slot>
        </template>
      </DataTable>

      <div v-if="showSummary && summaryCells.length > 0" class="erp-summary-bar">
        <span class="summary-label">本页合计</span>
        <span v-for="cell in summaryCells" :key="cell.prop" class="summary-cell">
          {{ cell.label }}：
          <strong class="tabular-nums">{{ formatSummary(cell.total, cell.precision, cell.prefix) }}</strong>
        </span>
      </div>

      <div class="erp-pagination-bar">
        <div class="pagination-info">已选 {{ selectedRows.length }} 条</div>
        <Pagination
          v-model:page="pageNum"
          v-model:limit="pageSize"
          :total="displayTotal"
          :page-sizes="pageSizes"
          @pagination="handlePagination"
        />
      </div>
    </section>

    <el-dialog v-model="columnPanelVisible" title="列设置" width="380px" append-to-body>
      <div class="col-setting-list">
        <div v-for="col in columns" :key="col.prop" class="col-setting-row">
          <el-checkbox
            :model-value="columnState[col.prop]?.visible !== false"
            :disabled="columnState[col.prop]?.visible !== false && visibleColumns.length <= 1"
            @update:model-value="(val: string | number | boolean) => setColumnVisible(col.prop, Boolean(val))"
          >
            {{ col.label }}
          </el-checkbox>
          <div class="fixed-btns">
            <button type="button" class="mini-fixed-btn" :class="{ active: !columnState[col.prop]?.fixed }" @click="setColumnFixed(col.prop)">无</button>
            <button type="button" class="mini-fixed-btn" :class="{ active: columnState[col.prop]?.fixed === 'left' }" @click="setColumnFixed(col.prop, 'left')">左</button>
            <button type="button" class="mini-fixed-btn" :class="{ active: columnState[col.prop]?.fixed === 'right' }" @click="setColumnFixed(col.prop, 'right')">右</button>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="resetColumns">恢复默认</el-button>
        <el-button type="primary" @click="columnPanelVisible = false">完成</el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="drawerVisible" :size="drawerSize" :with-header="false" append-to-body destroy-on-close @closed="activeRow = null">
      <div class="drawer-container">
        <div class="drawer-topbar">
          <div class="drawer-title-group">
            <span class="drawer-main-title">{{ drawerTitle }}</span>
            <span v-if="activeDocNo" class="drawer-doc-no">{{ activeDocNo }}</span>
          </div>
          <div class="drawer-topbar-actions">
            <slot name="drawer-header-actions" :row="activeRow" />
            <el-button size="small" :icon="Close" @click="closeDetailDrawer">关闭</el-button>
          </div>
        </div>
        <div class="drawer-content">
          <slot name="drawer" :row="activeRow" />
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-query-list-page { display: flex; flex-direction: column; gap: 8px; background-color: var(--erp-page-bg); }
.erp-filter-card, .erp-table-card { background-color: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; }
.erp-filter-card { padding: 8px 10px 2px; }
.filter-form { display: flex; flex-wrap: wrap; align-items: flex-start; }
.filter-item { margin-right: 10px !important; margin-bottom: 6px !important; }
.filter-actions { margin-bottom: 6px !important; margin-right: 0 !important; }
.erp-list-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 6px 10px;
  background-color: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .toolbar-left, .toolbar-right { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .list-title { font-size: t.$font-base; font-weight: 700; color: var(--erp-heading); margin-right: 4px; }
  .list-total { font-size: t.$font-sm; color: var(--erp-text-3); }
}
.col-setting-list { max-height: 300px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.col-setting-row { display: flex; align-items: center; justify-content: space-between; padding: 2px 4px; }
.fixed-btns { display: inline-flex; gap: 4px; }
.mini-fixed-btn {
  width: 20px; height: 18px; font-size: t.$font-xs; border: 1px solid var(--erp-border); border-radius: t.$radius-sm;
  background: var(--erp-surface); color: var(--erp-text-2); cursor: pointer;
  &.active { background: t.$accent-600; border-color: t.$accent-600; color: var(--erp-on-accent); }
}
.erp-doc-link { padding: 0; border: none; background: transparent; color: var(--erp-accent); font-size: t.$font-sm; font-weight: 600; text-decoration: underline; cursor: pointer; }
.erp-status-badge {
  display: inline-flex; align-items: center; height: 19px; padding: 0 6px; font-size: t.$font-xs; font-weight: 600; border-radius: t.$radius-sm; border: 1px solid transparent;
  &.is-draft { color: var(--erp-text-2); background: var(--erp-surface-3); border-color: var(--erp-border); }
  &.is-pending { color: var(--erp-warning); background: var(--erp-warning-bg); border-color: var(--erp-warning-border); }
  &.is-approved { color: var(--erp-info); background: var(--erp-info-bg); border-color: var(--erp-info-border); }
  &.is-completed { color: var(--erp-success); background: var(--erp-success-bg); border-color: var(--erp-success-border); }
  &.is-danger { color: var(--erp-danger); background: var(--erp-danger-bg); border-color: var(--erp-danger-border); }
}
.money-bold { font-weight: 600; color: var(--erp-heading); }
.tabular-nums { font-variant-numeric: tabular-nums; }
.erp-summary-bar {
  display: flex; align-items: center; flex-wrap: wrap; gap: 14px; padding: 5px 10px;
  background: var(--erp-surface-2); border-top: 1px solid var(--erp-border-light); font-size: t.$font-sm; color: var(--erp-text-2);
  .summary-label { font-weight: 600; color: var(--erp-heading); }
  .summary-cell strong { color: var(--erp-heading); }
}
.erp-pagination-bar { display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; background: var(--erp-surface-2); border-top: 1px solid var(--erp-border-light); .pagination-info { font-size: t.$font-sm; color: var(--erp-text-2); } }
.drawer-container { display: flex; flex-direction: column; height: 100%; background: var(--erp-page-bg); }
.drawer-topbar {
  display: flex; align-items: center; justify-content: space-between; height: 42px; padding: 0 14px; background: var(--erp-surface); border-bottom: 1px solid var(--erp-border);
  .drawer-title-group, .drawer-topbar-actions { display: flex; align-items: center; gap: 8px; }
  .drawer-main-title { font-size: calc(var(--erp-font-base) + 1px); font-weight: 700; color: var(--erp-heading); }
  .drawer-doc-no { font-size: t.$font-sm; font-weight: 600; color: var(--erp-info); background: var(--erp-info-bg); padding: 1px 6px; border-radius: t.$radius-sm; }
}
.drawer-content { flex: 1; overflow-y: auto; padding: 10px 12px; }
</style>
