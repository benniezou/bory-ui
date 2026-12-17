<script setup name="GadReportRun" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelReportRun,
  completeReportRun,
  createReportRun,
  failReportRun,
  getReportRun,
  listReportRuns,
  startReportRun
} from '@/api/gad/report/run-run'
import {
  REPORT_RUN_CURRENCY_VIEW_OPTIONS,
  REPORT_RUN_EXECUTION_TYPE_OPTIONS,
  REPORT_RUN_STATUS_OPTIONS,
  runCurrencyViewLabel,
  runExecutionTypeLabel,
  runStatusLabel,
  runStatusTagType,
  type ReportRunVO
} from '@/types/gad/report/run-run'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-11 报表中心 - 报表运行记录页面（菜单组件 gad/report/run/run/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:run:list',
  query: 'gad:report:run:query',
  add: 'gad:report:run:add',
  start: 'gad:report:run:start',
  complete: 'gad:report:run:complete',
  fail: 'gad:report:run:fail',
  cancel: 'gad:report:run:cancel'
} as const

type RunActionMode = 'start' | 'complete' | 'fail' | 'cancel'

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function numericIdValidator(label: string, required: boolean) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) {
        callback(new Error(`请填写${label}`))
        return
      }
      callback()
      return
    }
    if (!/^\d+$/.test(text) || text === '0') {
      callback(new Error(`${label}必须为大于 0 的数字ID`))
      return
    }
    callback()
  }
}

function jsonValidator(label: string, required: boolean, maxLen = 20000) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) {
        callback(new Error(`${label}不能为空`))
        return
      }
      callback()
      return
    }
    if (text.length > maxLen) {
      callback(new Error(`${label}超长，最多 ${maxLen} 字符`))
      return
    }
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed === null) {
        callback(new Error(`${label}必须是合法的 JSON`))
        return
      }
    } catch {
      callback(new Error(`${label}必须是合法的 JSON`))
      return
    }
    callback()
  }
}

function prettyJson(value?: string | null): string {
  if (!value) return '—'
  try {
    const parsed: unknown = JSON.parse(value)
    return JSON.stringify(parsed, null, 2)
  } catch {
    return value
  }
}

function formatDuration(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return `${value} ms`
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ReportRunVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  reportId: '',
  executedBy: '',
  executionType: '',
  executionStatus: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    loading.value = false
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const reportId = query.reportId.trim()
  if (reportId !== '' && (!/^\d+$/.test(reportId) || reportId === '0')) {
    ElMessage.warning('报表ID必须为大于 0 的数字ID')
    return
  }
  const executedBy = query.executedBy.trim()
  if (executedBy !== '' && (!/^\d+$/.test(executedBy) || executedBy === '0')) {
    ElMessage.warning('执行人ID必须为大于 0 的数字ID')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportRuns({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportId: reportId || undefined,
      executedBy: executedBy || undefined,
      executionType: query.executionType || undefined,
      executionStatus: query.executionStatus || undefined,
      keyword: query.keyword.trim() || undefined
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.reportId = ''
  query.executedBy = ''
  query.executionType = ''
  query.executionStatus = ''
  query.keyword = ''
  query.pageNum = 1
  void getList()
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ReportRunVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ReportRunVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看报表运行详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查看报表运行详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getReportRun(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

watch(detailVisible, (visible: boolean) => {
  if (!visible) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
})

// ---------------------------------------------------------------- 创建

interface RunFormModel {
  reportId: string
  reportVersion: number | undefined
  datasetId: string
  executionType: string
  currencyView: string
  baseCurrencyCode: string
  exchangeRateDate: string
  queryParameters: string
  dataScopeSnapshot: string
  reason: string
}

const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<RunFormModel>({
  reportId: '',
  reportVersion: undefined,
  datasetId: '',
  executionType: 'MANUAL',
  currencyView: 'ORIGINAL',
  baseCurrencyCode: '',
  exchangeRateDate: '',
  queryParameters: '',
  dataScopeSnapshot: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    reportId: '',
    reportVersion: undefined,
    datasetId: '',
    executionType: 'MANUAL',
    currencyView: 'ORIGINAL',
    baseCurrencyCode: '',
    exchangeRateDate: '',
    queryParameters: '',
    dataScopeSnapshot: '',
    reason: ''
  })
}

watch(
  () => form.currencyView,
  (view: string) => {
    if (view === 'ORIGINAL') {
      form.baseCurrencyCode = ''
      form.exchangeRateDate = ''
    }
  }
)

const rules: FormRules = {
  reportId: [{ validator: numericIdValidator('报表ID', true), trigger: 'blur' }],
  reportVersion: [
    {
      validator: (_rule: unknown, value: number | undefined, callback: (error?: string | Error) => void) => {
        if (value === null || value === undefined) {
          callback()
          return
        }
        if (!Number.isInteger(value) || value < 1) {
          callback(new Error('报表版本必须为大于 0 的整数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  datasetId: [{ validator: numericIdValidator('数据集ID', false), trigger: 'blur' }],
  executionType: [{ required: true, message: '请选择执行方式', trigger: 'change' }],
  currencyView: [{ required: true, message: '请选择币种视图', trigger: 'change' }],
  baseCurrencyCode: [
    {
      validator: (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
        const text = (value ?? '').trim().toUpperCase()
        if (form.currencyView === 'ORIGINAL') {
          callback()
          return
        }
        if (text === '') {
          callback(new Error('当前币种视图必须填写本位币'))
          return
        }
        if (!/^[A-Z]{3}$/.test(text)) {
          callback(new Error('本位币必须为 3 位大写字母代码'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  exchangeRateDate: [
    {
      validator: (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
        const text = (value ?? '').trim()
        if (form.currencyView !== 'MIXED') {
          callback()
          return
        }
        if (text === '') {
          callback(new Error('混合币种视图必须填写汇率日期'))
          return
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
          callback(new Error('汇率日期格式必须为 YYYY-MM-DD'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  queryParameters: [{ validator: jsonValidator('查询参数快照', false), trigger: 'blur' }],
  dataScopeSnapshot: [{ validator: jsonValidator('数据权限范围快照', false), trigger: 'blur' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有创建报表运行记录的权限')
    return
  }
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法创建报表运行记录')
    return
  }
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    await createReportRun({
      companyId: companyKey.value,
      reportId: form.reportId.trim(),
      reportVersion: form.reportVersion ?? null,
      datasetId: form.datasetId.trim() || null,
      executionType: form.executionType as 'MANUAL' | 'SCHEDULED' | 'SUBSCRIPTION',
      currencyView: form.currencyView as 'ORIGINAL' | 'BASE' | 'MIXED',
      baseCurrencyCode:
        form.currencyView === 'ORIGINAL' ? null : form.baseCurrencyCode.trim().toUpperCase() || null,
      exchangeRateDate: form.currencyView === 'ORIGINAL' ? null : form.exchangeRateDate.trim() || null,
      queryParameters: form.queryParameters.trim() || null,
      dataScopeSnapshot: form.dataScopeSnapshot.trim() || null,
      reason: form.reason.trim() || null
    })
    ElMessage.success('报表运行记录已创建')
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态动作

const actionVisible = ref(false)
const actionMode = ref<RunActionMode>('start')
const actionRow = ref<ReportRunVO | null>(null)
const actionSubmitting = ref(false)
const actionFormRef = ref<FormInstance>()

const actionForm = reactive({
  reason: '',
  resultCount: undefined as number | undefined,
  executionDurationMs: undefined as number | undefined,
  errorMessage: ''
})

const actionTitles: Record<RunActionMode, string> = {
  start: '开始执行报表运行',
  complete: '完成报表运行',
  fail: '标记报表运行失败',
  cancel: '取消报表运行'
}

const actionRules = computed<FormRules>(() => ({
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }],
  errorMessage:
    actionMode.value === 'fail'
      ? [
          { required: true, message: '请填写失败原因', trigger: 'blur' },
          { max: 2000, message: '失败原因不能超过 2000 个字符', trigger: 'blur' }
        ]
      : []
}))

function openAction(row: ReportRunVO, mode: RunActionMode, code: string): void {
  if (!hasPermission(code)) {
    ElMessage.warning('当前用户没有执行该操作权限')
    return
  }
  actionRow.value = row
  actionMode.value = mode
  actionForm.reason = ''
  actionForm.resultCount = undefined
  actionForm.executionDurationMs = undefined
  actionForm.errorMessage = ''
  actionVisible.value = true
  void nextTick(() => actionFormRef.value?.clearValidate())
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value || !actionRow.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法执行该操作')
    return
  }
  if (!actionFormRef.value) return
  const valid = await actionFormRef.value.validate().catch(() => false)
  if (!valid) return
  actionSubmitting.value = true
  const row = actionRow.value
  try {
    if (actionMode.value === 'start') {
      await startReportRun(row.id, companyKey.value, { reason: actionForm.reason.trim() || null })
      ElMessage.success('报表运行已开始')
    } else if (actionMode.value === 'complete') {
      await completeReportRun(row.id, companyKey.value, {
        resultCount: actionForm.resultCount ?? 0,
        executionDurationMs: actionForm.executionDurationMs ?? 0,
        reason: actionForm.reason.trim() || null
      })
      ElMessage.success('报表运行已完成')
    } else if (actionMode.value === 'fail') {
      await failReportRun(row.id, companyKey.value, {
        errorMessage: actionForm.errorMessage.trim(),
        reason: actionForm.reason.trim() || null
      })
      ElMessage.success('报表运行已标记失败')
    } else {
      await cancelReportRun(row.id, companyKey.value, { reason: actionForm.reason.trim() || null })
      ElMessage.success('报表运行已取消')
    }
    actionVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司上下文

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  formVisible.value = false
  actionVisible.value = false
  actionRow.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value !== '') void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="run-page app-container">

    <el-card shadow="never" class="run-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="报表ID">
          <el-input v-model="query.reportId" placeholder="数字ID" clearable style="width: 120px" />
        </el-form-item>
        <el-form-item label="执行人">
          <GadRefInput v-model="query.executedBy" kind="user" :company-id="companyKey" clearable placeholder="请选择执行人" style="width: 120px" />
        </el-form-item>
        <el-form-item label="执行方式">
          <el-select v-model="query.executionType" placeholder="全部" clearable style="width: 140px">
            <el-option
              v-for="item in REPORT_RUN_EXECUTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="执行状态">
          <el-select v-model="query.executionStatus" placeholder="全部" clearable style="width: 140px">
            <el-option
              v-for="item in REPORT_RUN_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input v-model="query.keyword" placeholder="运行编号" clearable style="width: 180px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
          <el-button v-if="hasPermission(PERM.add)" type="primary" plain @click="openCreate">
            新增运行
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="run-page__toolbar">
        <span class="run-page__title">报表运行记录</span>
      </div>
      <el-table v-loading="loading" :data="rows" border empty-text="暂无报表运行记录">
        <el-table-column label="运行编号" prop="runNo" min-width="170" show-overflow-tooltip />
        <el-table-column label="报表ID" prop="reportId" width="90" align="center" />
        <el-table-column label="版本" prop="reportVersion" width="70" align="center">
          <template #default="{ row }">{{ row.reportVersion ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="数据集ID" prop="datasetId" width="100" align="center">
          <template #default="{ row }">{{ row.datasetId || '—' }}</template>
        </el-table-column>
        <el-table-column label="执行方式" width="100" align="center">
          <template #default="{ row }">{{ runExecutionTypeLabel(row.executionType) }}</template>
        </el-table-column>
        <el-table-column label="币种视图" width="110" align="center">
          <template #default="{ row }">{{ runCurrencyViewLabel(row.currencyView) }}</template>
        </el-table-column>
        <el-table-column label="执行状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="runStatusTagType(row.executionStatus)" size="small">
              {{ runStatusLabel(row.executionStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="结果数" prop="resultCount" width="90" align="right">
          <template #default="{ row }">{{ row.resultCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="耗时" width="110" align="right">
          <template #default="{ row }">{{ formatDuration(row.executionDurationMs) }}</template>
        </el-table-column>
        <el-table-column label="执行人" prop="executedBy" width="100" align="center"><template #default="{ row }"><GadRefLabel kind="person" :value="row.executedBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="创建时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column
          v-if="
            hasPermission(PERM.query) ||
            hasPermission(PERM.start) ||
            hasPermission(PERM.complete) ||
            hasPermission(PERM.fail) ||
            hasPermission(PERM.cancel)
          "
          label="操作"
          width="260"
          fixed="right"
          align="center"
        >
          <template #default="{ row }">
            <el-button v-if="hasPermission(PERM.query)" link type="primary" @click="openDetail(row)">
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.start) && row.executionStatus === 'PENDING'"
              link
              type="primary"
              @click="openAction(row, 'start', PERM.start)"
            >
              开始
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && row.executionStatus === 'RUNNING'"
              link
              type="success"
              @click="openAction(row, 'complete', PERM.complete)"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.fail) && row.executionStatus === 'RUNNING'"
              link
              type="danger"
              @click="openAction(row, 'fail', PERM.fail)"
            >
              失败
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.cancel) &&
                (row.executionStatus === 'PENDING' || row.executionStatus === 'RUNNING')
              "
              link
              type="warning"
              @click="openAction(row, 'cancel', PERM.cancel)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="run-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-drawer v-model="formVisible" title="新增报表运行记录" size="640px" append-to-body>
      <div class="run-page__form">
        <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
          <el-form-item label="报表ID" prop="reportId">
            <el-input v-model="form.reportId" maxlength="19" placeholder="请输入报表定义ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="报表版本" prop="reportVersion">
            <el-input-number
              v-model="form.reportVersion"
              :min="1"
              :step="1"
              :precision="0"
              controls-position="right"
              placeholder="留空取当前版本"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="数据集ID" prop="datasetId">
            <el-input v-model="form.datasetId" maxlength="19" placeholder="选填，数字ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="执行方式" prop="executionType">
            <el-select v-model="form.executionType" style="width: 180px">
              <el-option
                v-for="item in REPORT_RUN_EXECUTION_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="币种视图" prop="currencyView">
            <el-select v-model="form.currencyView" style="width: 180px">
              <el-option
                v-for="item in REPORT_RUN_CURRENCY_VIEW_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="本位币" prop="baseCurrencyCode">
            <el-input
              v-model="form.baseCurrencyCode"
              maxlength="3"
              :disabled="form.currencyView === 'ORIGINAL'"
              placeholder="3 位大写字母，如 CNY"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item label="汇率日期" prop="exchangeRateDate">
            <el-date-picker
              v-model="form.exchangeRateDate"
              type="date"
              value-format="YYYY-MM-DD"
              :disabled="form.currencyView === 'ORIGINAL'"
              placeholder="MIXED 必填，BASE 选填"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="查询参数快照" prop="queryParameters">
            <el-input
              v-model="form.queryParameters"
              type="textarea"
              :rows="4"
              maxlength="20000"
              show-word-limit
              placeholder="选填，合法 JSON，如 {&quot;month&quot;:&quot;2026-12&quot;}"
            />
          </el-form-item>
          <el-form-item label="数据权限范围快照" prop="dataScopeSnapshot">
            <el-input
              v-model="form.dataScopeSnapshot"
              type="textarea"
              :rows="4"
              maxlength="20000"
              show-word-limit
              placeholder="选填，合法 JSON"
            />
          </el-form-item>
          <el-form-item label="操作原因" prop="reason">
            <el-input
              v-model="form.reason"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="run-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">创 建</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="报表运行详情" size="760px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="运行编号">{{ detail.runNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="执行状态">
              <el-tag :type="runStatusTagType(detail.executionStatus)" size="small">
                {{ runStatusLabel(detail.executionStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="报表ID">{{ detail.reportId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="报表版本">{{ detail.reportVersion ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="数据集ID">{{ detail.datasetId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="执行方式">
              {{ runExecutionTypeLabel(detail.executionType) }}
            </el-descriptions-item>
            <el-descriptions-item label="币种视图">
              {{ runCurrencyViewLabel(detail.currencyView) }}
            </el-descriptions-item>
            <el-descriptions-item label="本位币">{{ detail.baseCurrencyCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="汇率日期">{{ detail.exchangeRateDate || '—' }}</el-descriptions-item>
            <el-descriptions-item label="结果数">{{ detail.resultCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="执行耗时">
              {{ formatDuration(detail.executionDurationMs) }}
            </el-descriptions-item>
            <el-descriptions-item label="执行人"><GadRefLabel kind="person" :value="detail.executedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="开始时间">{{ formatDateTime(detail.startedAt) }}</el-descriptions-item>
            <el-descriptions-item label="完成时间">{{ formatDateTime(detail.completedAt) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="失败原因" :span="2">
              {{ detail.errorMessage || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="查询参数快照" :span="2">
              <pre class="run-page__json">{{ prettyJson(detail.queryParameters) }}</pre>
            </el-descriptions-item>
            <el-descriptions-item label="数据权限范围快照" :span="2">
              <pre class="run-page__json">{{ prettyJson(detail.dataScopeSnapshot) }}</pre>
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      :title="actionTitles[actionMode]"
      width="540px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="run-page__tip">
        运行编号：{{ actionRow?.runNo || '—' }}（当前状态：{{ runStatusLabel(actionRow?.executionStatus) }}）
      </p>
      <el-form ref="actionFormRef" :model="actionForm" :rules="actionRules" label-width="110px">
        <template v-if="actionMode === 'complete'">
          <el-form-item label="结果数">
            <el-input-number
              v-model="actionForm.resultCount"
              :min="0"
              :step="1"
              :precision="0"
              controls-position="right"
              placeholder="留空默认 0"
              style="width: 200px"
            />
          </el-form-item>
          <el-form-item label="执行耗时(ms)">
            <el-input-number
              v-model="actionForm.executionDurationMs"
              :min="0"
              :step="1"
              :precision="0"
              controls-position="right"
              placeholder="留空默认 0"
              style="width: 200px"
            />
          </el-form-item>
        </template>
        <el-form-item v-if="actionMode === 'fail'" label="失败原因" prop="errorMessage">
          <el-input
            v-model="actionForm.errorMessage"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="请输入失败原因"
          />
        </el-form-item>
        <el-form-item label="操作原因" prop="reason">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取 消</el-button>
        <el-button
          :type="actionMode === 'fail' ? 'danger' : 'primary'"
          :loading="actionSubmitting"
          @click="submitAction"
        >
          确 认
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.run-page__alert {
  margin-bottom: 12px;
}

.run-page__filter {
  margin-bottom: 12px;
}

.run-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.run-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.run-page__title {
  font-size: 15px;
  font-weight: 600;
}

.run-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.run-page__form {
  padding: 0 12px;
}

.run-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.run-page__json {
  margin: 0;
  max-height: 240px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
  line-height: 1.5;
}

.run-page__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
