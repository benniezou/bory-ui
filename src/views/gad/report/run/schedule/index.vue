<script setup name="GadReportSchedule" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeReportScheduleStatus,
  createReportSchedule,
  getReportSchedule,
  listReportSchedules,
  updateReportSchedule
} from '@/api/gad/report/run-schedule'
import {
  REPORT_EXPORT_FORMAT_OPTIONS,
  exportFormatLabel
} from '@/types/gad/report/run-export-task'
import {
  REPORT_SCHEDULE_STATUS_OPTIONS,
  REPORT_SCHEDULE_TIMEZONE_DEFAULT,
  REPORT_SCHEDULE_TYPE_OPTIONS,
  allowedScheduleTargets,
  scheduleStatusLabel,
  scheduleStatusTagType,
  scheduleTypeLabel,
  type ReportScheduleStatus,
  type ReportScheduleType,
  type ReportScheduleVO
} from '@/types/gad/report/run-schedule'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-11 报表中心 - 报表定时计划页面（菜单组件 gad/report/run/schedule/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:schedule:list',
  query: 'gad:report:schedule:query',
  add: 'gad:report:schedule:add',
  edit: 'gad:report:schedule:edit',
  status: 'gad:report:schedule:status'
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

function isValidCron(value: string): boolean {
  const parts = value.trim().split(/\s+/)
  if (parts.length < 5 || parts.length > 7) return false
  return parts.every((part: string) => /^[0-9A-Za-z*?,/#\-LW]+$/.test(part))
}

function isValidTimezone(value: string): boolean {
  try {
    void new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

function jsonValidator(label: string, maxLen = 20000) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback()
      return
    }
    if (text.length > maxLen) {
      callback(new Error(`${label}不能超过 ${maxLen} 个字符`))
      return
    }
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed === null) {
        callback(new Error(`${label}不能为 null`))
        return
      }
    } catch {
      callback(new Error(`${label}必须为合法 JSON`))
      return
    }
    callback()
  }
}

function prettyJson(value?: string | null): string {
  if (value === null || value === undefined || value.trim() === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

function isEditable(row: ReportScheduleVO): boolean {
  return row.scheduleStatus === 'ACTIVE' || row.scheduleStatus === 'PAUSED'
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ReportScheduleVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  reportId: '',
  scheduleType: '',
  scheduleStatus: '',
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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportSchedules({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportId: reportId || undefined,
      scheduleType: query.scheduleType || undefined,
      scheduleStatus: query.scheduleStatus || undefined,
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
  query.scheduleType = ''
  query.scheduleStatus = ''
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
const detail = ref<ReportScheduleVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ReportScheduleVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看定时计划详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查看定时计划详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getReportSchedule(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 新建 / 编辑

type FormMode = 'create' | 'edit'

interface ScheduleFormModel {
  scheduleCode: string
  scheduleName: string
  reportId: string
  scheduleType: ReportScheduleType
  scheduleExpression: string
  timezoneCode: string
  parameterConfig: string
  exportFormat: string
  nextRunAt: string
  reason: string
}

const formVisible = ref(false)
const formMode = ref<FormMode>('create')
const formSubmitting = ref(false)
const editingRow = ref<ReportScheduleVO | null>(null)
const formRef = ref<FormInstance>()

const form = reactive<ScheduleFormModel>({
  scheduleCode: '',
  scheduleName: '',
  reportId: '',
  scheduleType: 'DAILY',
  scheduleExpression: '',
  timezoneCode: REPORT_SCHEDULE_TIMEZONE_DEFAULT,
  parameterConfig: '',
  exportFormat: '',
  nextRunAt: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    scheduleCode: '',
    scheduleName: '',
    reportId: '',
    scheduleType: 'DAILY',
    scheduleExpression: '',
    timezoneCode: REPORT_SCHEDULE_TIMEZONE_DEFAULT,
    parameterConfig: '',
    exportFormat: '',
    nextRunAt: '',
    reason: ''
  })
}

const rules: FormRules = {
  scheduleCode: [
    { required: true, message: '请输入计划编码', trigger: 'blur' },
    { max: 64, message: '计划编码不能超过 64 个字符', trigger: 'blur' }
  ],
  scheduleName: [
    { required: true, message: '请输入计划名称', trigger: 'blur' },
    { max: 128, message: '计划名称不能超过 128 个字符', trigger: 'blur' }
  ],
  reportId: [{ validator: numericIdValidator('报表ID', true), trigger: 'blur' }],
  scheduleType: [{ required: true, message: '请选择计划类型', trigger: 'change' }],
  scheduleExpression: [
    {
      validator: (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
        const text = (value ?? '').trim()
        if (form.scheduleType === 'CRON') {
          if (text === '') {
            callback(new Error('Cron 表达式必须填写'))
            return
          }
          if (text.length > 128) {
            callback(new Error('调度表达式不能超过 128 个字符'))
            return
          }
          if (!isValidCron(text)) {
            callback(new Error('Cron 表达式需为 5-7 段空格分隔，仅支持数字、字母及 * ? , / # - L W'))
            return
          }
          callback()
          return
        }
        if (text.length > 128) {
          callback(new Error('调度表达式不能超过 128 个字符'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  timezoneCode: [
    { max: 64, message: '时区编码不能超过 64 个字符', trigger: 'blur' },
    {
      validator: (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
        const text = (value ?? '').trim()
        if (text === '') {
          callback()
          return
        }
        if (!isValidTimezone(text)) {
          callback(new Error('时区编码必须为合法的 IANA 时区，如 Asia/Shanghai'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  parameterConfig: [{ validator: jsonValidator('参数配置'), trigger: 'blur' }],
  exportFormat: [{ max: 16, message: '导出格式不合法', trigger: 'change' }],
  nextRunAt: [{ required: false, trigger: 'change' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新建定时计划的权限')
    return
  }
  formMode.value = 'create'
  editingRow.value = null
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: ReportScheduleVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑定时计划的权限')
    return
  }
  if (!isEditable(row)) {
    ElMessage.warning('仅启用或暂停状态的定时计划可以编辑')
    return
  }
  formMode.value = 'edit'
  editingRow.value = row
  Object.assign(form, {
    scheduleCode: row.scheduleCode ?? '',
    scheduleName: row.scheduleName ?? '',
    reportId: row.reportId ?? '',
    scheduleType: (row.scheduleType as ReportScheduleType | null) ?? 'DAILY',
    scheduleExpression: row.scheduleExpression ?? '',
    timezoneCode: row.timezoneCode ?? REPORT_SCHEDULE_TIMEZONE_DEFAULT,
    parameterConfig: row.parameterConfig ?? '',
    exportFormat: row.exportFormat ?? '',
    nextRunAt: row.nextRunAt ?? '',
    reason: ''
  })
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存定时计划')
    return
  }
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      scheduleCode: form.scheduleCode.trim(),
      scheduleName: form.scheduleName.trim(),
      reportId: form.reportId.trim(),
      scheduleType: form.scheduleType,
      scheduleExpression: form.scheduleExpression.trim() || null,
      timezoneCode: form.timezoneCode.trim() || null,
      parameterConfig: form.parameterConfig.trim() || null,
      exportFormat: form.exportFormat || null,
      nextRunAt: form.nextRunAt.trim() || null,
      reason: form.reason.trim() || null
    }
    if (formMode.value === 'create') {
      await createReportSchedule(payload)
      ElMessage.success('定时计划已创建')
    } else if (editingRow.value) {
      await updateReportSchedule(editingRow.value.id, payload)
      ElMessage.success('定时计划已更新')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusRow = ref<ReportScheduleVO | null>(null)
const statusSubmitting = ref(false)
const statusForm = reactive({
  status: '' as ReportScheduleStatus | '',
  reason: ''
})

const statusTargets = computed<ReportScheduleStatus[]>(() =>
  allowedScheduleTargets(statusRow.value?.scheduleStatus)
)

function statusOptionLabel(value: ReportScheduleStatus): string {
  const matched = REPORT_SCHEDULE_STATUS_OPTIONS.find(
    (option: { value: ReportScheduleStatus; label: string }) => option.value === value
  )
  return matched ? matched.label : value
}

function openStatus(row: ReportScheduleVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更定时计划状态的权限')
    return
  }
  const targets = allowedScheduleTargets(row.scheduleStatus)
  if (targets.length === 0) {
    ElMessage.warning('当前状态不允许变更')
    return
  }
  statusRow.value = row
  statusForm.status = targets[0]
  statusForm.reason = ''
  statusVisible.value = true
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value || !statusRow.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法变更定时计划状态')
    return
  }
  if (statusForm.status === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusForm.reason.trim().length > 1000) {
    ElMessage.warning('操作原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeReportScheduleStatus(statusRow.value.id, companyKey.value, {
      status: statusForm.status,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('定时计划状态已更新')
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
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
  editingRow.value = null
  statusVisible.value = false
  statusRow.value = null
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
  <div class="schedule-page app-container">

    <el-card shadow="never" class="schedule-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="报表ID">
          <el-input v-model="query.reportId" placeholder="数字ID" clearable style="width: 110px" />
        </el-form-item>
        <el-form-item label="计划类型">
          <el-select v-model="query.scheduleType" placeholder="全部" clearable style="width: 140px">
            <el-option
              v-for="item in REPORT_SCHEDULE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="计划状态">
          <el-select v-model="query.scheduleStatus" placeholder="全部" clearable style="width: 120px">
            <el-option
              v-for="item in REPORT_SCHEDULE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            placeholder="计划编码/名称"
            clearable
            style="width: 170px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
          <el-button v-if="hasPermission(PERM.add)" type="primary" plain @click="openCreate">
            新建定时计划
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="schedule-page__toolbar">
        <span class="schedule-page__title">报表定时计划</span>
      </div>
      <el-table v-loading="loading" :data="rows" border empty-text="暂无定时计划">
        <el-table-column label="计划编码" prop="scheduleCode" min-width="140" show-overflow-tooltip />
        <el-table-column label="计划名称" prop="scheduleName" min-width="160" show-overflow-tooltip />
        <el-table-column label="报表ID" prop="reportId" width="100" align="center" />
        <el-table-column label="计划类型" width="110" align="center">
          <template #default="{ row }">{{ scheduleTypeLabel(row.scheduleType) }}</template>
        </el-table-column>
        <el-table-column label="调度表达式" prop="scheduleExpression" min-width="150" show-overflow-tooltip />
        <el-table-column label="时区" prop="timezoneCode" width="130" align="center" show-overflow-tooltip />
        <el-table-column label="导出格式" width="110" align="center">
          <template #default="{ row }">{{ exportFormatLabel(row.exportFormat) }}</template>
        </el-table-column>
        <el-table-column label="计划状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="scheduleStatusTagType(row.scheduleStatus)" size="small">
              {{ scheduleStatusLabel(row.scheduleStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="下次运行时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.nextRunAt) }}</template>
        </el-table-column>
        <el-table-column label="上次运行时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.lastRunAt) }}</template>
        </el-table-column>
        <el-table-column label="创建人" prop="createdBy" width="100" align="center"><template #default="{ row }"><GadRefLabel kind="person" :value="row.createdBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="创建时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column
          v-if="hasPermission(PERM.query) || hasPermission(PERM.edit) || hasPermission(PERM.status)"
          label="操作"
          width="170"
          fixed="right"
          align="center"
        >
          <template #default="{ row }">
            <el-button v-if="hasPermission(PERM.query)" link type="primary" @click="openDetail(row)">
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit) && isEditable(row)"
              link
              type="primary"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && allowedScheduleTargets(row.scheduleStatus).length > 0"
              link
              type="warning"
              @click="openStatus(row)"
            >
              变更状态
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="schedule-page__pagination">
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

    <el-drawer
      v-model="formVisible"
      :title="formMode === 'create' ? '新建定时计划' : '编辑定时计划'"
      size="660px"
      append-to-body
    >
      <div class="schedule-page__form">
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="计划编码" prop="scheduleCode">
            <el-input
              v-model="form.scheduleCode"
              maxlength="64"
              :disabled="formMode === 'edit'"
              placeholder="创建后不可修改"
              style="width: 280px"
            />
          </el-form-item>
          <el-form-item label="计划名称" prop="scheduleName">
            <el-input v-model="form.scheduleName" maxlength="128" placeholder="请输入计划名称" />
          </el-form-item>
          <el-form-item label="报表ID" prop="reportId">
            <el-input v-model="form.reportId" maxlength="19" placeholder="数字ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="计划类型" prop="scheduleType">
            <el-select v-model="form.scheduleType" style="width: 180px">
              <el-option
                v-for="item in REPORT_SCHEDULE_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="调度表达式" prop="scheduleExpression">
            <el-input
              v-model="form.scheduleExpression"
              maxlength="128"
              :placeholder="
                form.scheduleType === 'CRON'
                  ? '必填，如 0 0 8 * * ?'
                  : '选填，按计划类型解释的调度表达式'
              "
            />
          </el-form-item>
          <el-form-item label="时区编码" prop="timezoneCode">
            <el-input
              v-model="form.timezoneCode"
              maxlength="64"
              placeholder="IANA 时区，默认 Asia/Shanghai"
              style="width: 280px"
            />
          </el-form-item>
          <el-form-item label="导出格式" prop="exportFormat">
            <el-select v-model="form.exportFormat" placeholder="选填" clearable style="width: 180px">
              <el-option
                v-for="item in REPORT_EXPORT_FORMAT_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="下次运行时间" prop="nextRunAt">
            <el-date-picker
              v-model="form.nextRunAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 230px"
            />
          </el-form-item>
          <el-form-item label="参数配置" prop="parameterConfig">
            <el-input
              v-model="form.parameterConfig"
              type="textarea"
              :rows="3"
              placeholder="选填，合法 JSON，如 {&quot;period&quot;:&quot;2026-12&quot;}"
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
        <div class="schedule-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'create' ? '创 建' : '保 存' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="定时计划详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="计划编码">{{ detail.scheduleCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="计划名称">{{ detail.scheduleName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="报表ID">{{ detail.reportId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="计划类型">{{ scheduleTypeLabel(detail.scheduleType) }}</el-descriptions-item>
            <el-descriptions-item label="调度表达式">{{ detail.scheduleExpression || '—' }}</el-descriptions-item>
            <el-descriptions-item label="时区编码">{{ detail.timezoneCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="导出格式">{{ exportFormatLabel(detail.exportFormat) }}</el-descriptions-item>
            <el-descriptions-item label="计划状态">
              <el-tag :type="scheduleStatusTagType(detail.scheduleStatus)" size="small">
                {{ scheduleStatusLabel(detail.scheduleStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="下次运行时间">
              {{ formatDateTime(detail.nextRunAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="上次运行时间">
              {{ formatDateTime(detail.lastRunAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          </el-descriptions>
          <div class="schedule-page__section">
            <div class="schedule-page__section-title">参数配置</div>
            <pre class="schedule-page__json">{{ prettyJson(detail.parameterConfig) }}</pre>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="statusVisible"
      title="变更定时计划状态"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="schedule-page__tip">
        计划名称：{{ statusRow?.scheduleName || '—' }}。当前状态：{{
          scheduleStatusLabel(statusRow?.scheduleStatus)
        }}。
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.status" placeholder="请选择" style="width: 180px">
            <el-option
              v-for="item in statusTargets"
              :key="item"
              :label="statusOptionLabel(item)"
              :value="item"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="操作原因">
          <el-input
            v-model="statusForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取 消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">
          确认变更
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.schedule-page__alert {
  margin-bottom: 12px;
}

.schedule-page__filter {
  margin-bottom: 12px;
}

.schedule-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.schedule-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.schedule-page__title {
  font-size: 15px;
  font-weight: 600;
}

.schedule-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.schedule-page__form {
  padding: 0 12px;
}

.schedule-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.schedule-page__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.schedule-page__section {
  margin-top: 12px;
}

.schedule-page__section-title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
}

.schedule-page__json {
  margin: 0;
  padding: 8px 10px;
  max-height: 220px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
