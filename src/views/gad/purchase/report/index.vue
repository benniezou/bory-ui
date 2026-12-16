<script setup name="PurchaseReport" lang="ts">
/**
 * GAD-02.1.9 行政零星采购·统计报表（菜单 4713，component `gad/purchase/report/index`）。
 *
 * 硬性口径（设计文档 D01/D04/D05 + 后端合同）：
 * - 报表目录固定 PR-01～PR-10，页面只消费 `/catalog`，不硬编报表；
 * - 金额/数量是字符串小数，**不做 Number() 相加**；跨币种永不相加，
 *   列由服务端 `ReportVO.columns` 驱动，前端只按 type 格式化，绝不合成合计行；
 * - 数据状态必须标注：REALTIME 实时 / SNAPSHOT 已结账快照 / PROVISIONAL 预结，
 *   同时展示 dataAsOf 与区间内已结账期间 closedPeriods；
 * - `truncated` 为真时提示收窄条件，不把截断结果当全量展示；
 * - 下钻按 reportCode 判定：含供应商维度（PR-02/PR-03/PR-08）行给供应商下钻，
 *   PR-08 台账行给执行单下钻；鉴权由服务端二次裁决，前端不判断角色；
 * - 导出权限 `gad:supply:report:export` 控制按钮显隐；服务端同步写留痕，
 *   超 5 万行拒绝的文案原样透出；前端无 xlsx 依赖，导出为 UTF-8 BOM CSV；
 * - 后端非 200 业务码 request 已 reject，catch 里 normalizeError 后 ElMessage.error；
 * - companyId 走 useGadCompany；请求竞态用自增序号守卫；ID 一律 string。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  drillExecutionReport,
  drillSupplierReport,
  exportReportRows,
  getReportCatalog,
  listReportExportLogs,
  queryReport
} from '@/api/gad/purchase/report'
import { getItemCategoryTree } from '@/api/gad/purchase/item-category'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import { listUser } from '@/api/system/access/user'
import type { User } from '@/types/api/system/access/user'
import type { ItemCategoryNode } from '@/types/gad/purchase/item-category'
import type {
  Id,
  ReportCatalogItem,
  ReportColumn,
  ReportExportLog,
  ReportQuery,
  ReportRow,
  ReportVO
} from '@/types/gad/purchase/report'
import {
  DATA_BASIS_LABELS,
  DATA_BASIS_TAG_TYPES,
  EXPORT_LOGS_DEFAULT_LIMIT
} from '@/types/gad/purchase/report'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:report:list',
  query: 'gad:supply:report:query',
  export: 'gad:supply:report:export'
} as const

const canQuery = computed(() => checkPermi([PERM.query]))
const canExport = computed(() => checkPermi([PERM.export]))

const DASH = '—'

/** 空值一律「—」；字符串小数原样展示，不做数值化改写 */
function dash(value?: string | number | null): string {
  if (value === null || value === undefined) return DASH
  const text = String(value).trim()
  return text === '' ? DASH : text
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function currentPeriod(): string {
  const now = new Date()
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
}

// ---------------------------------------------------------------- 报表目录

const catalogLoading = ref(false)
const catalog = ref<ReportCatalogItem[]>([])
const reportCode = ref('')

const currentCatalogName = computed(
  () => catalog.value.find((item: ReportCatalogItem) => item.code === reportCode.value)?.name ?? ''
)

async function loadCatalog(): Promise<void> {
  if (!checkPermi([PERM.list])) return
  catalogLoading.value = true
  try {
    catalog.value = await getReportCatalog()
  } catch (error) {
    catalog.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    catalogLoading.value = false
  }
}

// ---------------------------------------------------------------- 筛选条件

const filter = reactive({
  /** yyyyMM 单期间；与区间同传后端以单期间为准，页面同步提示 */
  periodKey: '',
  startPeriod: '',
  endPeriod: '',
  currencyCode: '',
  supplierId: '' as Id,
  categoryId: '' as Id,
  executorId: '' as Id,
  topN: undefined as number | undefined,
  includeZero: false
})

const periodConflict = computed(
  () => filter.periodKey !== '' && (filter.startPeriod !== '' || filter.endPeriod !== '')
)

/** 供应商 / 类别 / 经办人选择器：复用 GAD 现成主数据接口，加载失败退化为空选项提示手输不可用 */
const supplierOptions = ref<Array<{ id: Id; name: string }>>([])
const userOptions = ref<Array<{ id: Id; name: string }>>([])
const categoryTree = ref<ItemCategoryNode[]>([])

function loadSuppliers(): void {
  if (supplierOptions.value.length > 0) return
  listSupplierOptions()
    .then((res) => {
      supplierOptions.value = (res.data ?? []).map((row) => ({
        id: String(row.id ?? ''),
        name: String(row.supplierName ?? row.id ?? '')
      }))
    })
    .catch(() => {
      supplierOptions.value = []
    })
}

function loadUsers(): void {
  if (userOptions.value.length > 0) return
  listUser({ pageNum: 1, pageSize: 200, status: '0' })
    .then((res) => {
      // listUser 声明 TableDataInfo<User[]> 叠加 rows: T[] 会推成 User[][]，本地校正回 User[]
      const rows = (res.rows ?? []) as unknown as User[]
      userOptions.value = rows.map((row) => ({
        id: String(row.userId ?? ''),
        // User 无 nickName 字段，中文名取 cnName
        name: row.cnName ? `${row.cnName}（${row.userName ?? ''}）` : String(row.userName ?? row.userId ?? '')
      }))
    })
    .catch(() => {
      userOptions.value = []
    })
}

function loadCategoryTree(): void {
  if (companyKey.value === '' || categoryTree.value.length > 0) return
  getItemCategoryTree(companyKey.value, 'ACTIVE')
    .then((nodes) => {
      categoryTree.value = nodes
    })
    .catch(() => {
      categoryTree.value = []
    })
}

/** 组装下发条件：不带下钻字段（下钻另走独立端点，二次鉴权） */
function buildQuery(): ReportQuery {
  return {
    companyId: companyKey.value,
    reportCode: reportCode.value,
    periodKey: filter.periodKey,
    startPeriod: filter.startPeriod,
    endPeriod: filter.endPeriod,
    currencyCode: filter.currencyCode,
    supplierId: filter.supplierId,
    categoryId: filter.categoryId,
    executorId: filter.executorId,
    topN: filter.topN,
    includeZero: filter.includeZero ? 1 : 0
  }
}

// ---------------------------------------------------------------- 动态报表结果

const queryLoading = ref(false)
const report = ref<ReportVO | null>(null)
let querySeq = 0

const reportColumns = computed<ReportColumn[]>(() =>
  Array.isArray(report.value?.columns) ? (report.value.columns as ReportColumn[]) : []
)
const reportRows = computed<Array<Record<string, string | number | null>>>(
  () => report.value?.rows ?? []
)

const columnsAligned = computed(() =>
  reportColumns.value.map((column: ReportColumn) => ({
    ...column,
    align: isNumericColumn(column) ? 'right' : 'left',
    minWidth: isDateColumn(column) ? 160 : 130
  }))
)

function isNumericColumn(column: ReportColumn): boolean {
  const type = (column.type ?? '').toLowerCase()
  return type === 'amount' || type === 'quantity' || type === 'number' || type === 'decimal'
}

function isDateColumn(column: ReportColumn): boolean {
  const type = (column.type ?? '').toLowerCase()
  return type === 'date' || type === 'datetime'
}

/** 列驱动单元格：金额/数量原样透出字符串小数；日期走 formatDateTime；空值「—」 */
function cellText(
  row: Record<string, string | number | null>,
  column: ReportColumn
): string {
  const value = row[column.key]
  if (isDateColumn(column)) {
    return typeof value === 'string' ? formatDateTime(value) : dash(value)
  }
  return dash(value)
}

const dataBasisLabel = computed(() => {
  const basis = report.value?.dataBasis
  if (!basis) return DASH
  return DATA_BASIS_LABELS[basis] ? `${DATA_BASIS_LABELS[basis]}（${basis}）` : basis
})

const dataBasisTagType = computed(() => {
  const basis = report.value?.dataBasis ?? ''
  return DATA_BASIS_TAG_TYPES[basis] ?? 'info'
})

const closedPeriodsText = computed(() =>
  (report.value?.closedPeriods ?? []).length > 0
    ? (report.value?.closedPeriods ?? []).join('、')
    : '无'
)

async function runQuery(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，统计报表必须按公司隔离查询')
    return
  }
  if (reportCode.value === '') {
    ElMessage.warning('请先选择报表')
    return
  }
  if (!canQuery.value) {
    ElMessage.warning('当前用户无报表取数权限（gad:supply:report:query）')
    return
  }
  const seq = querySeq + 1
  querySeq = seq
  queryLoading.value = true
  try {
    const result = await queryReport(buildQuery())
    if (seq !== querySeq) return
    report.value = result
  } catch (error) {
    if (seq !== querySeq) return
    report.value = null
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === querySeq) queryLoading.value = false
  }
}

// ---------------------------------------------------------------- 行下钻（服务端二次鉴权）

/** 含供应商维度、给供应商下钻入口的报表（PR-02 供应商月报 / PR-03 交易明细 / PR-08 排名） */
const SUPPLIER_DIM_REPORTS = ['PR-02', 'PR-03', 'PR-08']

function drillValue(row: Record<string, string | number | null>, ...keys: string[]): Id {
  for (const key of keys) {
    const value = row[key]
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      return String(value).trim()
    }
  }
  return ''
}

function rowSupplierId(row: Record<string, string | number | null>): Id {
  return drillValue(row, 'supplierId', 'dimensionId')
}

function rowExecutionId(row: Record<string, string | number | null>): Id {
  return drillValue(row, 'executionId', 'id')
}

const showSupplierDrill = computed(
  () => canQuery.value && SUPPLIER_DIM_REPORTS.includes(reportCode.value)
)
const showExecutionDrill = computed(
  () => canQuery.value && reportCode.value === 'PR-08'
)

const drillDialogVisible = ref(false)
const drillLoading = ref(false)
const drillTitle = ref('')
const drillReport = ref<ReportVO | null>(null)
let drillSeq = 0

const drillColumns = computed<ReportColumn[]>(() =>
  Array.isArray(drillReport.value?.columns) ? (drillReport.value.columns as ReportColumn[]) : []
)
const drillRows = computed<Array<Record<string, string | number | null>>>(
  () => drillReport.value?.rows ?? []
)

async function openDrill(
  kind: 'supplier' | 'execution',
  row: Record<string, string | number | null>
): Promise<void> {
  if (!canQuery.value) return
  const query = buildQuery()
  if (kind === 'supplier') {
    const supplierId = rowSupplierId(row)
    if (supplierId === '') {
      ElMessage.info('该行未回溯到供应商 ID，无法下钻交易明细')
      return
    }
    query.drillSupplierId = supplierId
  } else {
    const executionId = rowExecutionId(row)
    if (executionId === '') {
      ElMessage.info('该行未回溯到执行单 ID，无法下钻执行单')
      return
    }
    query.drillExecutionId = executionId
  }
  const seq = drillSeq + 1
  drillSeq = seq
  drillLoading.value = true
  drillReport.value = null
  drillTitle.value = kind === 'supplier' ? '供应商交易明细下钻' : '执行单下钻'
  drillDialogVisible.value = true
  try {
    const result = kind === 'supplier'
      ? await drillSupplierReport(query)
      : await drillExecutionReport(query)
    if (seq !== drillSeq) return
    drillReport.value = result
  } catch (error) {
    if (seq !== drillSeq) return
    drillDialogVisible.value = false
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === drillSeq) drillLoading.value = false
  }
}

// ---------------------------------------------------------------- 导出（前端 CSV + 服务端留痕）

/** `/export` 合同固定字段，CSV 表头按此顺序 */
const EXPORT_CSV_FIELDS: Array<{ key: keyof ReportRow; title: string }> = [
  { key: 'periodKey', title: '期间' },
  { key: 'dimensionName', title: '维度名称' },
  { key: 'dimensionCode', title: '维度编码' },
  { key: 'currencyCode', title: '币种' },
  { key: 'procurementAmount', title: '采购金额' },
  { key: 'acceptanceAmount', title: '验收金额' },
  { key: 'invoiceAmount', title: '发票金额' },
  { key: 'paymentAmount', title: '付款金额' },
  { key: 'diffAmount', title: '差异金额' },
  { key: 'quantity', title: '数量' },
  { key: 'rowCount', title: '行数' },
  { key: 'note', title: '备注' }
]

function csvEscape(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function defaultExportName(): string {
  const period = filter.periodKey !== ''
    ? filter.periodKey
    : `${filter.startPeriod || 'ALL'}-${filter.endPeriod || 'ALL'}`
  return `${reportCode.value}_${period}.csv`
}

function downloadCsv(rows: ReportRow[]): void {
  const lines = [
    EXPORT_CSV_FIELDS.map((field) => csvEscape(field.title)).join(','),
    ...rows.map((row) =>
      EXPORT_CSV_FIELDS.map((field) => csvEscape(row[field.key])).join(',')
    )
  ]
  // UTF-8 BOM，保证 Excel 直接打开不乱码
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}\r\n`], {
    type: 'text/csv;charset=utf-8'
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = exportFileName.value
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

const exporting = ref(false)
const exportFileName = ref(defaultExportName())

async function handleExport(): Promise<void> {
  if (!canExport.value || reportCode.value === '') return
  let fileName = defaultExportName()
  try {
    const input = await ElMessageBox.prompt('请输入导出文件名（.csv）', '导出报表', {
      inputValue: fileName,
      inputPattern: /^[^/\\:*?"<>|\r\n]{1,100}$/,
      inputErrorMessage: '文件名不能包含路径分隔符等特殊字符，且不超过 100 字符',
      confirmButtonText: '导出',
      cancelButtonText: '取消'
    })
    fileName = String(input.value ?? '').trim()
    if (!fileName.toLowerCase().endsWith('.csv')) fileName = `${fileName}.csv`
  } catch {
    return // 用户取消
  }
  exportFileName.value = fileName
  exporting.value = true
  try {
    // 服务端同步写导出留痕；超 5 万行直接拒绝，reject 文案原样展示
    const rows = await exportReportRows(buildQuery(), fileName)
    downloadCsv(rows)
    ElMessage.success(`已导出 ${rows.length} 行（服务端留痕已记录）`)
    void loadExportLogs()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    exporting.value = false
  }
}

// ---------------------------------------------------------------- 导出留痕

const logsLoading = ref(false)
const exportLogs = ref<ReportExportLog[]>([])
let logsSeq = 0

async function loadExportLogs(): Promise<void> {
  if (companyKey.value === '' || !canQuery.value) return
  const seq = logsSeq + 1
  logsSeq = seq
  logsLoading.value = true
  try {
    const result = await listReportExportLogs(
      companyKey.value,
      reportCode.value,
      EXPORT_LOGS_DEFAULT_LIMIT
    )
    if (seq !== logsSeq) return
    exportLogs.value = result
  } catch (error) {
    if (seq !== logsSeq) return
    exportLogs.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === logsSeq) logsLoading.value = false
  }
}

/** filterJson / scopeSnapshot 面板摘要：超长截断，完整内容走 tooltip */
function snapshotText(value?: string | null): string {
  const text = (value ?? '').trim()
  if (text === '') return DASH
  return text.length > 120 ? `${text.slice(0, 120)}…` : text
}

// ---------------------------------------------------------------- 生命周期

watch(companyKey, (value: string) => {
  report.value = null
  categoryTree.value = []
  if (value === '') return
  loadCategoryTree()
  void loadExportLogs()
})

watch(reportCode, () => {
  report.value = null
  void loadExportLogs()
})

onMounted(() => {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，统计报表必须按公司隔离查询')
    return
  }
  void loadCatalog()
  loadSuppliers()
  loadUsers()
  loadCategoryTree()
  void loadExportLogs()
})
</script>

<template>
  <div class="app-container">
    <el-alert
      v-if="companyKey === ''"
      title="缺少公司上下文"
      description="统计报表按公司隔离查询，请从带公司上下文的公司入口进入本页。"
      type="warning"
      :closable="false"
      show-icon
    />

    <!-- 报表选择 + 筛选 -->
    <el-form class="filter-form" inline :disabled="companyKey === ''">
      <el-form-item label="报表">
        <el-select
          v-model="reportCode"
          filterable
          clearable
          placeholder="选择报表（PR-01～PR-10）"
          style="width: 260px"
          :loading="catalogLoading"
        >
          <el-option
            v-for="item in catalog"
            :key="item.code"
            :label="`${item.code} ${item.name}`"
            :value="item.code"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="单期间">
        <el-date-picker
          v-model="filter.periodKey"
          type="month"
          value-format="YYYYMM"
          format="YYYY年MM月"
          placeholder="yyyyMM"
          clearable
          style="width: 140px"
        />
      </el-form-item>
      <el-form-item label="区间">
        <el-date-picker
          v-model="filter.startPeriod"
          type="month"
          value-format="YYYYMM"
          placeholder="起"
          clearable
          style="width: 120px"
        />
        <span class="range-sep">—</span>
        <el-date-picker
          v-model="filter.endPeriod"
          type="month"
          value-format="YYYYMM"
          placeholder="止"
          clearable
          style="width: 120px"
        />
      </el-form-item>
      <el-form-item label="币种">
        <el-input v-model="filter.currencyCode" placeholder="如 CNY" clearable style="width: 90px" />
      </el-form-item>
      <el-form-item label="供应商">
        <el-select
          v-model="filter.supplierId"
          filterable
          clearable
          placeholder="供应商"
          style="width: 180px"
          no-data-text="供应商选项加载失败"
        >
          <el-option v-for="opt in supplierOptions" :key="opt.id" :label="opt.name" :value="opt.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="类别">
        <el-tree-select
          v-model="filter.categoryId"
          :data="categoryTree"
          :props="{ label: 'categoryName', children: 'children', value: 'id' }"
          node-key="id"
          check-strictly
          filterable
          clearable
          placeholder="物品分类"
          style="width: 180px"
        />
      </el-form-item>
      <el-form-item label="经办人">
        <el-select
          v-model="filter.executorId"
          filterable
          clearable
          placeholder="经办人"
          style="width: 170px"
          no-data-text="用户选项加载失败"
        >
          <el-option v-for="opt in userOptions" :key="opt.id" :label="opt.name" :value="opt.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="TopN">
        <el-input-number v-model="filter.topN" :min="1" :max="1000" controls-position="right" style="width: 110px" />
      </el-form-item>
      <el-form-item label="含零值行">
        <el-switch v-model="filter.includeZero" />
      </el-form-item>
      <el-form-item>
        <el-button
          type="primary"
          icon="Search"
          :loading="queryLoading"
          :disabled="!canQuery || reportCode === ''"
          @click="runQuery"
        >
          查询
        </el-button>
        <el-button
          icon="Download"
          :loading="exporting"
          :disabled="reportCode === ''"
          v-if="canExport"
          @click="handleExport"
        >
          导出
        </el-button>
      </el-form-item>
    </el-form>
    <el-alert
      v-if="periodConflict"
      title="单期间与区间同时填写时，服务端以单期间为准"
      type="info"
      :closable="false"
      show-icon
      class="mb8"
    />

    <!-- 结果：状态标注 + 动态表格 -->
    <div v-loading="queryLoading" class="report-wrap">
      <div v-if="report" class="report-meta">
        <span class="report-name">{{ report.reportCode }} {{ report.reportName ?? currentCatalogName }}</span>
        <el-tag :type="dataBasisTagType" size="small" effect="dark">{{ dataBasisLabel }}</el-tag>
        <span class="meta-item">取数时间：{{ formatDateTime(report.dataAsOf) }}</span>
        <span class="meta-item">已结账期间：{{ closedPeriodsText }}</span>
        <span class="meta-item">
          期间：{{ dash(report.startPeriod) }} ~ {{ dash(report.endPeriod) }}
        </span>
        <span class="meta-item">币种口径：跨币种不相加，各列独立</span>
      </div>
      <el-alert
        v-if="report?.truncated"
        type="warning"
        :closable="false"
        show-icon
        class="mb8"
        :title="`结果已截断，共 ${report.totalRows ?? '未知'} 行，请收窄期间或筛选条件`"
      />
      <el-empty
        v-if="companyKey !== '' && !queryLoading && report === null"
        description="选择报表与期间后点击查询"
      />
      <el-table
        v-if="report"
        :data="reportRows"
        border
        stripe
        size="small"
        max-height="520"
        empty-text="当前条件下无数据"
      >
        <el-table-column type="index" label="#" width="52" align="center" fixed />
        <el-table-column
          v-for="column in columnsAligned"
          :key="column.key"
          :prop="column.key"
          :label="column.title"
          :min-width="column.minWidth"
          :align="column.align"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ cellText(row, column) }}</template>
        </el-table-column>
        <el-table-column
          v-if="showSupplierDrill || showExecutionDrill"
          label="下钻"
          width="150"
          align="center"
          fixed="right"
        >
          <template #default="{ row }">
            <el-button
              v-if="showSupplierDrill && rowSupplierId(row) !== ''"
              link
              type="primary"
              size="small"
              @click="openDrill('supplier', row)"
            >
              交易明细
            </el-button>
            <el-button
              v-if="showExecutionDrill && rowExecutionId(row) !== ''"
              link
              type="primary"
              size="small"
              @click="openDrill('execution', row)"
            >
              执行单
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- 导出留痕 -->
    <div class="section-head">
      <h3 class="section-title">导出留痕（近 {{ EXPORT_LOGS_DEFAULT_LIMIT }} 条）</h3>
      <el-button size="small" icon="Refresh" :loading="logsLoading" @click="loadExportLogs">
        刷新留痕
      </el-button>
    </div>
    <el-table
      v-loading="logsLoading"
      :data="exportLogs"
      border
      size="small"
      empty-text="暂无导出记录"
    >
      <el-table-column label="导出时间" width="160">
        <template #default="{ row }">{{ formatDateTime(row.exportTime) }}</template>
      </el-table-column>
      <el-table-column label="导出人" width="120">
        <template #default="{ row }">{{ dash(row.exporterName ?? row.exporterId) }}</template>
      </el-table-column>
      <el-table-column label="报表" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          {{ dash(row.reportCode) }} {{ row.reportName ?? '' }}
        </template>
      </el-table-column>
      <el-table-column label="期间" width="90" align="center">
        <template #default="{ row }">{{ dash(row.periodKey) }}</template>
      </el-table-column>
      <el-table-column label="数据状态" width="110" align="center">
        <template #default="{ row }">
          <el-tag
            v-if="row.dataBasis"
            :type="DATA_BASIS_TAG_TYPES[row.dataBasis] ?? 'info'"
            size="small"
          >
            {{ DATA_BASIS_LABELS[row.dataBasis] ?? row.dataBasis }}
          </el-tag>
          <span v-else>{{ DASH }}</span>
        </template>
      </el-table-column>
      <el-table-column label="行数" width="80" align="right">
        <template #default="{ row }">{{ dash(row.rowCount) }}</template>
      </el-table-column>
      <el-table-column label="文件名" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ dash(row.fileName) }}</template>
      </el-table-column>
      <el-table-column label="筛选条件" min-width="200" show-overflow-tooltip>
        <template #default="{ row }">
          <el-tooltip v-if="row.filterJson" :content="row.filterJson" placement="top">
            <span>{{ snapshotText(row.filterJson) }}</span>
          </el-tooltip>
          <span v-else>{{ DASH }}</span>
        </template>
      </el-table-column>
      <el-table-column label="数据范围快照" min-width="200" show-overflow-tooltip>
        <template #default="{ row }">
          <el-tooltip v-if="row.scopeSnapshot" :content="row.scopeSnapshot" placement="top">
            <span>{{ snapshotText(row.scopeSnapshot) }}</span>
          </el-tooltip>
          <span v-else>{{ DASH }}</span>
        </template>
      </el-table-column>
    </el-table>

    <!-- 下钻弹窗：同样列驱动，只读展示 -->
    <el-dialog
      v-model="drillDialogVisible"
      :title="drillTitle"
      width="900px"
      append-to-body
      destroy-on-close
    >
      <div v-loading="drillLoading" class="report-meta">
        <template v-if="drillReport">
          <el-tag :type="DATA_BASIS_TAG_TYPES[drillReport.dataBasis ?? ''] ?? 'info'" size="small">
            {{ DATA_BASIS_LABELS[drillReport.dataBasis ?? ''] ?? dash(drillReport.dataBasis) }}
          </el-tag>
          <span class="meta-item">取数时间：{{ formatDateTime(drillReport.dataAsOf) }}</span>
          <span v-if="drillReport.truncated" class="meta-item is-warn">
            下钻结果已截断，共 {{ drillReport.totalRows ?? '未知' }} 行，请收窄条件
          </span>
        </template>
      </div>
      <el-table
        v-if="drillReport"
        :data="drillRows"
        border
        stripe
        size="small"
        max-height="420"
        empty-text="该目标暂无下钻明细"
      >
        <el-table-column type="index" label="#" width="52" align="center" />
        <el-table-column
          v-for="column in drillColumns"
          :key="column.key"
          :prop="column.key"
          :label="column.title"
          :min-width="isDateColumn(column) ? 160 : 130"
          :align="isNumericColumn(column) ? 'right' : 'left'"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ cellText(row, column) }}</template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<style scoped>
.filter-form {
  margin-bottom: 4px;
}
.filter-form .el-form-item {
  margin-bottom: 10px;
}
.range-sep {
  margin: 0 6px;
  color: var(--el-text-color-secondary);
}
.mb8 {
  margin-bottom: 8px;
}
.report-wrap {
  min-height: 120px;
  margin-bottom: 16px;
}
.report-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin: 8px 0 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.report-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.meta-item.is-warn {
  color: var(--el-color-warning);
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 0 8px;
}
.section-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
</style>
