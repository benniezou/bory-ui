<script setup name="GadReportGroupSummaryBatch" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  completeReportGroupSummaryBatch,
  createReportGroupSummaryBatch,
  failReportGroupSummaryBatch,
  getReportGroupSummaryBatch,
  listReportGroupSummaryBatches
} from '@/api/gad/report/snapshot-group-summary-batch'
import {
  REPORT_GROUP_SUMMARY_MODE_OPTIONS,
  REPORT_GROUP_SUMMARY_STATUS_OPTIONS,
  groupSummaryModeLabel,
  groupSummaryStatusLabel,
  groupSummaryStatusTagType,
  type ReportGroupSummaryBatchVO,
  type ReportGroupSummaryMode
} from '@/types/gad/report/snapshot-group-summary-batch'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-11 报表中心 - 集团汇总批次页面（菜单组件 gad/report/snapshot/group-summary-batch/index），接口为集团级无 companyId。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:group-summary-batch:list',
  query: 'gad:report:group-summary-batch:query',
  add: 'gad:report:group-summary-batch:add',
  complete: 'gad:report:group-summary-batch:complete',
  fail: 'gad:report:group-summary-batch:fail'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function isValidNumericId(value: string): boolean {
  return /^\d+$/.test(value) && value !== '0'
}

const CURRENCY_PATTERN = /^[A-Z]{3}$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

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
    if (!isValidNumericId(text)) {
      callback(new Error(`${label}必须为大于 0 的数字ID`))
      return
    }
    callback()
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ReportGroupSummaryBatchVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  reportId: '',
  periodCode: '',
  summaryMode: '',
  summaryStatus: '',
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
  if (reportId !== '' && !isValidNumericId(reportId)) {
    ElMessage.warning('报表ID必须为大于 0 的数字ID')
    return
  }
  if (query.periodCode.trim().length > 32) {
    ElMessage.warning('期间编码不能超过 32 个字符')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportGroupSummaryBatches({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportId: reportId || undefined,
      periodCode: query.periodCode.trim() || undefined,
      summaryMode: query.summaryMode || undefined,
      summaryStatus: query.summaryStatus || undefined,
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
  query.periodCode = ''
  query.summaryMode = ''
  query.summaryStatus = ''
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
const detail = ref<ReportGroupSummaryBatchVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ReportGroupSummaryBatchVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看集团汇总批次详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看集团汇总批次详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getReportGroupSummaryBatch(row.id)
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

// ---------------------------------------------------------------- 新建批次

interface CreateFormModel {
  reportId: string
  periodCode: string
  summaryMode: ReportGroupSummaryMode
  baseCurrencyCode: string
  exchangeRateDate: string
  companyCount: number | undefined
  reason: string
}

const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<CreateFormModel>({
  reportId: '',
  periodCode: '',
  summaryMode: 'ORIGINAL_CURRENCY',
  baseCurrencyCode: '',
  exchangeRateDate: '',
  companyCount: undefined,
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    reportId: '',
    periodCode: '',
    summaryMode: 'ORIGINAL_CURRENCY',
    baseCurrencyCode: '',
    exchangeRateDate: '',
    companyCount: undefined,
    reason: ''
  })
}

watch(
  () => form.summaryMode,
  (value: ReportGroupSummaryMode) => {
    if (value === 'ORIGINAL_CURRENCY') {
      form.baseCurrencyCode = ''
      form.exchangeRateDate = ''
    }
  }
)

const rules: FormRules = {
  reportId: [{ validator: numericIdValidator('报表ID', true), trigger: 'blur' }],
  periodCode: [
    { required: true, message: '请输入期间编码', trigger: 'blur' },
    { max: 32, message: '期间编码不能超过 32 个字符', trigger: 'blur' }
  ],
  summaryMode: [{ required: true, message: '请选择汇总方式', trigger: 'change' }],
  baseCurrencyCode: [
    {
      validator: (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
        const text = (value ?? '').trim()
        if (form.summaryMode === 'BASE_CURRENCY') {
          if (text === '') {
            callback(new Error('本位币汇总必须填写本位币代码'))
            return
          }
          if (!CURRENCY_PATTERN.test(text)) {
            callback(new Error('本位币代码必须为 3 位大写字母'))
            return
          }
          callback()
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
        if (form.summaryMode === 'BASE_CURRENCY') {
          if (text === '') {
            callback(new Error('本位币汇总必须填写汇率日期'))
            return
          }
          if (!DATE_PATTERN.test(text)) {
            callback(new Error('汇率日期格式必须为 YYYY-MM-DD'))
            return
          }
          callback()
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  companyCount: [
    {
      validator: (_rule: unknown, value: number | undefined, callback: (error?: string | Error) => void) => {
        if (value === null || value === undefined) {
          callback()
          return
        }
        if (!Number.isInteger(value) || value < 0) {
          callback(new Error('汇总公司数必须为大于等于 0 的整数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新建集团汇总批次的权限')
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
    ElMessage.warning('缺少公司上下文，无法新建集团汇总批次')
    return
  }
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    const isBase = form.summaryMode === 'BASE_CURRENCY'
    await createReportGroupSummaryBatch({
      reportId: form.reportId.trim(),
      periodCode: form.periodCode.trim(),
      summaryMode: form.summaryMode,
      baseCurrencyCode: isBase ? form.baseCurrencyCode.trim() : null,
      exchangeRateDate: isBase ? form.exchangeRateDate.trim() : null,
      companyCount: form.companyCount ?? null,
      reason: form.reason.trim() || null
    })
    ElMessage.success('集团汇总批次已创建')
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 完成 / 失败

type ActionMode = 'complete' | 'fail'

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionMode = ref<ActionMode>('complete')
const actionRow = ref<ReportGroupSummaryBatchVO | null>(null)
const actionFormRef = ref<FormInstance>()

const actionForm = reactive({
  companyCount: undefined as number | undefined,
  reason: ''
})

function resetActionForm(): void {
  Object.assign(actionForm, {
    companyCount: undefined,
    reason: ''
  })
}

const actionRules = computed<FormRules>(() => {
  const base: FormRules = {
    reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
  }
  if (actionMode.value === 'complete') {
    base.companyCount = [
      {
        validator: (
          _rule: unknown,
          value: number | undefined,
          callback: (error?: string | Error) => void
        ) => {
          if (value === null || value === undefined) {
            callback()
            return
          }
          if (!Number.isInteger(value) || value < 0) {
            callback(new Error('汇总公司数必须为大于等于 0 的整数'))
            return
          }
          callback()
        },
        trigger: 'change'
      }
    ]
  }
  return base
})

async function openAction(
  row: ReportGroupSummaryBatchVO,
  mode: ActionMode,
  permCode: string
): Promise<void> {
  if (!hasPermission(permCode)) {
    ElMessage.warning(
      mode === 'complete' ? '当前用户没有完成集团汇总批次的权限' : '当前用户没有标记集团汇总批次失败的权限'
    )
    return
  }
  if (row.summaryStatus !== 'GENERATING') {
    ElMessage.warning('仅生成中状态的批次可以执行该操作')
    return
  }
  actionRow.value = row
  actionMode.value = mode
  resetActionForm()
  actionVisible.value = true
  await nextTick()
  actionFormRef.value?.clearValidate()
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value || !actionRow.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法执行批次操作')
    return
  }
  if (!actionFormRef.value) return
  const valid = await actionFormRef.value.validate().catch(() => false)
  if (!valid) return
  const id = actionRow.value.id
  const reason = actionForm.reason.trim() || null
  actionSubmitting.value = true
  try {
    if (actionMode.value === 'complete') {
      await completeReportGroupSummaryBatch(id, {
        companyCount: actionForm.companyCount ?? null,
        reason
      })
      ElMessage.success('集团汇总批次已完成')
    } else {
      await failReportGroupSummaryBatch(id, { reason })
      ElMessage.success('集团汇总批次已标记失败')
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
  <div class="group-summary-batch-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="group-summary-batch-page__alert"
      title="当前未解析到公司上下文，无法查询或维护集团汇总批次。请先选择公司后再操作。"
    />

    <el-card shadow="never" class="group-summary-batch-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="报表ID">
          <el-input v-model="query.reportId" placeholder="数字ID" clearable style="width: 110px" />
        </el-form-item>
        <el-form-item label="期间编码">
          <el-input
            v-model="query.periodCode"
            placeholder="最多 32 字符"
            maxlength="32"
            clearable
            style="width: 140px"
          />
        </el-form-item>
        <el-form-item label="汇总方式">
          <el-select v-model="query.summaryMode" placeholder="全部" clearable style="width: 130px">
            <el-option
              v-for="item in REPORT_GROUP_SUMMARY_MODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="批次状态">
          <el-select v-model="query.summaryStatus" placeholder="全部" clearable style="width: 120px">
            <el-option
              v-for="item in REPORT_GROUP_SUMMARY_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input v-model="query.keyword" placeholder="汇总单号等" clearable style="width: 150px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
          <el-button v-if="hasPermission(PERM.add)" type="primary" plain @click="openCreate">
            新建汇总批次
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="group-summary-batch-page__toolbar">
        <span class="group-summary-batch-page__title">集团汇总批次</span>
      </div>
      <el-table v-loading="loading" :data="rows" border empty-text="暂无集团汇总批次">
        <el-table-column label="汇总单号" prop="summaryNo" min-width="180" show-overflow-tooltip />
        <el-table-column label="报表ID" prop="reportId" width="100" align="center" />
        <el-table-column label="期间编码" prop="periodCode" width="110" align="center" />
        <el-table-column label="汇总方式" width="110" align="center">
          <template #default="{ row }">{{ groupSummaryModeLabel(row.summaryMode) }}</template>
        </el-table-column>
        <el-table-column label="本位币" prop="baseCurrencyCode" width="90" align="center" />
        <el-table-column label="汇率日期" prop="exchangeRateDate" width="110" align="center" />
        <el-table-column label="公司数" prop="companyCount" width="90" align="center" />
        <el-table-column label="批次状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="groupSummaryStatusTagType(row.summaryStatus)" size="small">
              {{ groupSummaryStatusLabel(row.summaryStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="生成人ID" prop="generatedBy" width="100" align="center" />
        <el-table-column label="生成时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.generatedAt) }}</template>
        </el-table-column>
        <el-table-column label="创建时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column
          v-if="hasPermission(PERM.query) || hasPermission(PERM.complete) || hasPermission(PERM.fail)"
          label="操作"
          width="160"
          fixed="right"
          align="center"
        >
          <template #default="{ row }">
            <el-button v-if="hasPermission(PERM.query)" link type="primary" @click="openDetail(row)">
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && row.summaryStatus === 'GENERATING'"
              link
              type="success"
              @click="openAction(row, 'complete', PERM.complete)"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.fail) && row.summaryStatus === 'GENERATING'"
              link
              type="danger"
              @click="openAction(row, 'fail', PERM.fail)"
            >
              标记失败
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="group-summary-batch-page__pagination">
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

    <el-drawer v-model="formVisible" title="新建集团汇总批次" size="620px" append-to-body>
      <div class="group-summary-batch-page__form">
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="报表ID" prop="reportId">
            <el-input v-model="form.reportId" maxlength="19" placeholder="数字ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="期间编码" prop="periodCode">
            <el-input
              v-model="form.periodCode"
              maxlength="32"
              show-word-limit
              placeholder="如 2026-12"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item label="汇总方式" prop="summaryMode">
            <el-radio-group v-model="form.summaryMode">
              <el-radio
                v-for="item in REPORT_GROUP_SUMMARY_MODE_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <template v-if="form.summaryMode === 'BASE_CURRENCY'">
            <el-form-item label="本位币代码" prop="baseCurrencyCode">
              <el-input
                v-model="form.baseCurrencyCode"
                maxlength="3"
                placeholder="3 位大写字母，如 CNY"
                style="width: 200px"
              />
            </el-form-item>
            <el-form-item label="汇率日期" prop="exchangeRateDate">
              <el-date-picker
                v-model="form.exchangeRateDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="请选择汇率日期"
                style="width: 200px"
              />
            </el-form-item>
          </template>
          <el-form-item label="汇总公司数" prop="companyCount">
            <el-input-number
              v-model="form.companyCount"
              :min="0"
              :step="1"
              :precision="0"
              controls-position="right"
              placeholder="选填"
              style="width: 200px"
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
        <div class="group-summary-batch-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">创 建</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="集团汇总批次详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="汇总单号">{{ detail.summaryNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="批次状态">
              <el-tag :type="groupSummaryStatusTagType(detail.summaryStatus)" size="small">
                {{ groupSummaryStatusLabel(detail.summaryStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="报表ID">{{ detail.reportId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="期间编码">{{ detail.periodCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="汇总方式">
              {{ groupSummaryModeLabel(detail.summaryMode) }}
            </el-descriptions-item>
            <el-descriptions-item label="本位币代码">
              {{ detail.baseCurrencyCode || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="汇率日期">
              {{ detail.exchangeRateDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="公司数">{{ detail.companyCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="生成人ID">{{ detail.generatedBy || '—' }}</el-descriptions-item>
            <el-descriptions-item label="生成时间">
              {{ formatDateTime(detail.generatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      :title="actionMode === 'complete' ? '完成集团汇总批次' : '标记集团汇总批次失败'"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="group-summary-batch-page__tip">
        汇总单号：{{ actionRow?.summaryNo || actionRow?.id || '—' }}。{{
          actionMode === 'fail' ? '标记失败后该批次不可恢复。' : '完成后将写入汇总公司数与生成时间。'
        }}
      </p>
      <el-form ref="actionFormRef" :model="actionForm" :rules="actionRules" label-width="110px">
        <el-form-item v-if="actionMode === 'complete'" label="汇总公司数" prop="companyCount">
          <el-input-number
            v-model="actionForm.companyCount"
            :min="0"
            :step="1"
            :precision="0"
            controls-position="right"
            placeholder="选填"
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="操作原因" prop="reason">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="3"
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
          {{ actionMode === 'complete' ? '确认完成' : '确认标记失败' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.group-summary-batch-page__alert {
  margin-bottom: 12px;
}

.group-summary-batch-page__filter {
  margin-bottom: 12px;
}

.group-summary-batch-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.group-summary-batch-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.group-summary-batch-page__title {
  font-size: 15px;
  font-weight: 600;
}

.group-summary-batch-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.group-summary-batch-page__form {
  padding: 0 12px;
}

.group-summary-batch-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.group-summary-batch-page__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
