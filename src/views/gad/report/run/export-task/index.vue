<script setup name="GadReportExportTask" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelReportExportTask,
  completeReportExportTask,
  createReportExportTask,
  expireReportExportTask,
  failReportExportTask,
  getReportExportTask,
  listReportExportTasks,
  startReportExportTask
} from '@/api/gad/report/run-export-task'
import {
  REPORT_EXPORT_FORMAT_OPTIONS,
  REPORT_EXPORT_TASK_STATUS_OPTIONS,
  exportFormatLabel,
  exportTaskStatusLabel,
  exportTaskStatusTagType,
  maskingAppliedLabel,
  type ReportExportFormat,
  type ReportExportTaskVO
} from '@/types/gad/report/run-export-task'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-11 报表中心 - 报表导出任务页面（菜单组件 gad/report/run/export-task/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:export-task:list',
  query: 'gad:report:export-task:query',
  add: 'gad:report:export-task:add',
  start: 'gad:report:export-task:start',
  complete: 'gad:report:export-task:complete',
  fail: 'gad:report:export-task:fail',
  cancel: 'gad:report:export-task:cancel',
  expire: 'gad:report:export-task:expire'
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

function jsonValidator(label: string, required: boolean, maxLen = 20000) {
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

function formatFileSize(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return `${value} 字节`
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ReportExportTaskVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  reportId: '',
  reportRunId: '',
  requestedBy: '',
  exportFormat: '',
  taskStatus: '',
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
  for (const [label, value] of [
    ['报表ID', query.reportId],
    ['报表运行ID', query.reportRunId],
    ['申请人ID', query.requestedBy]
  ] as Array<[string, string]>) {
    const text = value.trim()
    if (text !== '' && !isValidNumericId(text)) {
      ElMessage.warning(`${label}必须为大于 0 的数字ID`)
      return
    }
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportExportTasks({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportId: query.reportId.trim() || undefined,
      reportRunId: query.reportRunId.trim() || undefined,
      requestedBy: query.requestedBy.trim() || undefined,
      exportFormat: query.exportFormat || undefined,
      taskStatus: query.taskStatus || undefined,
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
  query.reportRunId = ''
  query.requestedBy = ''
  query.exportFormat = ''
  query.taskStatus = ''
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
const detail = ref<ReportExportTaskVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ReportExportTaskVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看导出任务详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查看导出任务详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getReportExportTask(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 新建导出任务

interface CreateFormModel {
  reportId: string
  reportRunId: string
  exportFormat: ReportExportFormat
  exportParameters: string
  fieldSnapshot: string
  permissionSnapshot: string
  maskingApplied: number
  reason: string
}

const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<CreateFormModel>({
  reportId: '',
  reportRunId: '',
  exportFormat: 'XLSX',
  exportParameters: '',
  fieldSnapshot: '',
  permissionSnapshot: '',
  maskingApplied: 1,
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    reportId: '',
    reportRunId: '',
    exportFormat: 'XLSX',
    exportParameters: '',
    fieldSnapshot: '',
    permissionSnapshot: '',
    maskingApplied: 1,
    reason: ''
  })
}

const rules: FormRules = {
  reportId: [{ validator: numericIdValidator('报表ID', true), trigger: 'blur' }],
  reportRunId: [{ validator: numericIdValidator('报表运行ID', false), trigger: 'blur' }],
  exportFormat: [{ required: true, message: '请选择导出格式', trigger: 'change' }],
  exportParameters: [{ validator: jsonValidator('导出参数', false), trigger: 'blur' }],
  fieldSnapshot: [{ validator: jsonValidator('字段快照', true), trigger: 'blur' }],
  permissionSnapshot: [{ validator: jsonValidator('权限快照', true), trigger: 'blur' }],
  maskingApplied: [{ required: true, message: '请选择是否脱敏', trigger: 'change' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新建导出任务的权限')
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
    ElMessage.warning('缺少公司信息，无法新建导出任务')
    return
  }
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    await createReportExportTask({
      companyId: companyKey.value,
      reportId: form.reportId.trim(),
      reportRunId: form.reportRunId.trim() || null,
      exportFormat: form.exportFormat,
      exportParameters: form.exportParameters.trim() || null,
      fieldSnapshot: form.fieldSnapshot.trim(),
      permissionSnapshot: form.permissionSnapshot.trim(),
      maskingApplied: form.maskingApplied,
      reason: form.reason.trim() || null
    })
    ElMessage.success('导出任务已创建')
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态动作

type ActionMode = 'start' | 'complete' | 'fail' | 'cancel' | 'expire'

const ACTION_TITLES: Record<ActionMode, string> = {
  start: '开始导出任务',
  complete: '完成导出任务',
  fail: '标记导出任务失败',
  cancel: '取消导出任务',
  expire: '标记导出任务过期'
}

const ACTION_CONFIRM_LABELS: Record<ActionMode, string> = {
  start: '确认开始',
  complete: '确认完成',
  fail: '确认失败',
  cancel: '确认取消',
  expire: '确认过期'
}

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionMode = ref<ActionMode>('start')
const actionRow = ref<ReportExportTaskVO | null>(null)
const actionFormRef = ref<FormInstance>()

const actionForm = reactive({
  reason: '',
  fileRelationId: '',
  fileName: '',
  fileSize: undefined as number | undefined,
  expiresAt: '',
  errorMessage: ''
})

function resetActionForm(): void {
  Object.assign(actionForm, {
    reason: '',
    fileRelationId: '',
    fileName: '',
    fileSize: undefined,
    expiresAt: '',
    errorMessage: ''
  })
}

const actionRules = computed<FormRules>(() => {
  const base: FormRules = {
    reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
  }
  if (actionMode.value === 'complete') {
    base.fileRelationId = [
      { validator: numericIdValidator('公共附件关系ID', true), trigger: 'blur' }
    ]
    base.fileName = [
      { required: true, message: '请输入文件名称', trigger: 'blur' },
      { max: 255, message: '文件名称不能超过 255 个字符', trigger: 'blur' }
    ]
    base.fileSize = [
      {
        validator: (
          _rule: unknown,
          value: number | undefined,
          callback: (error?: string | Error) => void
        ) => {
          if (value === null || value === undefined) {
            callback(new Error('请填写文件大小'))
            return
          }
          if (!Number.isInteger(value) || value < 0) {
            callback(new Error('文件大小必须为大于等于 0 的整数'))
            return
          }
          callback()
        },
        trigger: 'change'
      }
    ]
    base.expiresAt = [
      {
        validator: (
          _rule: unknown,
          value: string | undefined,
          callback: (error?: string | Error) => void
        ) => {
          const text = (value ?? '').trim()
          if (text === '') {
            callback()
            return
          }
          const time = new Date(text.replace(' ', 'T')).getTime()
          if (Number.isNaN(time)) {
            callback(new Error('下载有效期格式不正确'))
            return
          }
          if (time <= Date.now()) {
            callback(new Error('下载有效期必须晚于当前时间'))
            return
          }
          callback()
        },
        trigger: 'change'
      }
    ]
  }
  if (actionMode.value === 'fail') {
    base.errorMessage = [
      { required: true, message: '请输入失败原因', trigger: 'blur' },
      { max: 2000, message: '失败原因不能超过 2000 个字符', trigger: 'blur' }
    ]
  }
  return base
})

async function openAction(
  row: ReportExportTaskVO,
  mode: ActionMode,
  permCode: string
): Promise<void> {
  if (!hasPermission(permCode)) {
    ElMessage.warning(`当前用户没有${ACTION_TITLES[mode]}的权限`)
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
    ElMessage.warning('缺少公司信息，无法执行导出任务操作')
    return
  }
  if (!actionFormRef.value) return
  const valid = await actionFormRef.value.validate().catch(() => false)
  if (!valid) return
  const id = actionRow.value.id
  const companyId = companyKey.value
  const reason = actionForm.reason.trim() || null
  actionSubmitting.value = true
  let doneTitle = ''
  try {
    if (actionMode.value === 'start') {
      await startReportExportTask(id, companyId, { reason })
      doneTitle = ACTION_TITLES.start
    } else if (actionMode.value === 'complete') {
      await completeReportExportTask(id, companyId, {
        reason,
        fileRelationId: actionForm.fileRelationId.trim(),
        fileName: actionForm.fileName.trim(),
        fileSize: actionForm.fileSize ?? 0,
        expiresAt: actionForm.expiresAt.trim() || null
      })
      doneTitle = ACTION_TITLES.complete
    } else if (actionMode.value === 'fail') {
      await failReportExportTask(id, companyId, {
        reason,
        errorMessage: actionForm.errorMessage.trim()
      })
      doneTitle = ACTION_TITLES.fail
    } else if (actionMode.value === 'cancel') {
      await cancelReportExportTask(id, companyId, { reason })
      doneTitle = ACTION_TITLES.cancel
    } else {
      await expireReportExportTask(id, companyId, { reason })
      doneTitle = ACTION_TITLES.expire
    }
    ElMessage.success(`${doneTitle}操作成功`)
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
  <div class="export-task-page app-container">

    <el-card shadow="never" class="export-task-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="报表ID">
          <el-input v-model="query.reportId" placeholder="数字ID" clearable style="width: 110px" />
        </el-form-item>
        <el-form-item label="运行ID">
          <el-input v-model="query.reportRunId" placeholder="数字ID" clearable style="width: 110px" />
        </el-form-item>
        <el-form-item label="申请人">
          <GadRefInput v-model="query.requestedBy" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" style="width: 110px" />
        </el-form-item>
        <el-form-item label="导出格式">
          <el-select v-model="query.exportFormat" placeholder="全部" clearable style="width: 140px">
            <el-option
              v-for="item in REPORT_EXPORT_FORMAT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="任务状态">
          <el-select v-model="query.taskStatus" placeholder="全部" clearable style="width: 140px">
            <el-option
              v-for="item in REPORT_EXPORT_TASK_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            placeholder="导出单号/文件名"
            clearable
            style="width: 170px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
          <el-button v-if="hasPermission(PERM.add)" type="primary" plain @click="openCreate">
            新建导出任务
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="export-task-page__toolbar">
        <span class="export-task-page__title">报表导出任务</span>
      </div>
      <el-table v-loading="loading" :data="rows" border empty-text="暂无导出任务">
        <el-table-column label="导出单号" prop="exportNo" min-width="180" show-overflow-tooltip />
        <el-table-column label="报表ID" prop="reportId" width="100" align="center" />
        <el-table-column label="运行ID" prop="reportRunId" width="100" align="center" />
        <el-table-column label="导出格式" width="110" align="center">
          <template #default="{ row }">{{ exportFormatLabel(row.exportFormat) }}</template>
        </el-table-column>
        <el-table-column label="脱敏" width="90" align="center">
          <template #default="{ row }">{{ maskingAppliedLabel(row.maskingApplied) }}</template>
        </el-table-column>
        <el-table-column label="任务状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="exportTaskStatusTagType(row.taskStatus)" size="small">
              {{ exportTaskStatusLabel(row.taskStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="文件名称" prop="fileName" min-width="180" show-overflow-tooltip />
        <el-table-column label="申请人" prop="requestedBy" width="100" align="center"><template #default="{ row }"><GadRefLabel kind="person" :value="row.requestedBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="申请时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.requestedAt) }}</template>
        </el-table-column>
        <el-table-column label="完成时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.completedAt) }}</template>
        </el-table-column>
        <el-table-column
          v-if="
            hasPermission(PERM.query) ||
            hasPermission(PERM.start) ||
            hasPermission(PERM.complete) ||
            hasPermission(PERM.fail) ||
            hasPermission(PERM.cancel) ||
            hasPermission(PERM.expire)
          "
          label="操作"
          width="250"
          fixed="right"
          align="center"
        >
          <template #default="{ row }">
            <el-button v-if="hasPermission(PERM.query)" link type="primary" @click="openDetail(row)">
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.start) && row.taskStatus === 'PENDING'"
              link
              type="primary"
              @click="openAction(row, 'start', PERM.start)"
            >
              开始
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && row.taskStatus === 'RUNNING'"
              link
              type="success"
              @click="openAction(row, 'complete', PERM.complete)"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.fail) && row.taskStatus === 'RUNNING'"
              link
              type="danger"
              @click="openAction(row, 'fail', PERM.fail)"
            >
              失败
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.cancel) &&
                (row.taskStatus === 'PENDING' || row.taskStatus === 'RUNNING')
              "
              link
              type="warning"
              @click="openAction(row, 'cancel', PERM.cancel)"
            >
              取消
            </el-button>
            <el-button
              v-if="hasPermission(PERM.expire) && row.taskStatus === 'SUCCESS'"
              link
              type="info"
              @click="openAction(row, 'expire', PERM.expire)"
            >
              过期
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="export-task-page__pagination">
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

    <el-drawer v-model="formVisible" title="新建导出任务" size="640px" append-to-body>
      <div class="export-task-page__form">
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="报表ID" prop="reportId">
            <el-input v-model="form.reportId" maxlength="19" placeholder="数字ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="报表运行ID" prop="reportRunId">
            <el-input v-model="form.reportRunId" maxlength="19" placeholder="选填，数字ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="导出格式" prop="exportFormat">
            <el-select v-model="form.exportFormat" style="width: 180px">
              <el-option
                v-for="item in REPORT_EXPORT_FORMAT_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="是否脱敏" prop="maskingApplied">
            <el-radio-group v-model="form.maskingApplied">
              <el-radio :value="1">已脱敏</el-radio>
              <el-radio :value="0">未脱敏</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="导出参数" prop="exportParameters">
            <el-input
              v-model="form.exportParameters"
              type="textarea"
              :rows="3"
              placeholder="选填，合法 JSON，如 {&quot;month&quot;:&quot;2026-12&quot;}"
            />
          </el-form-item>
          <el-form-item label="字段快照" prop="fieldSnapshot">
            <el-input
              v-model="form.fieldSnapshot"
              type="textarea"
              :rows="3"
              placeholder="必填，合法 JSON，记录导出列定义"
            />
          </el-form-item>
          <el-form-item label="权限快照" prop="permissionSnapshot">
            <el-input
              v-model="form.permissionSnapshot"
              type="textarea"
              :rows="3"
              placeholder="必填，合法 JSON，记录导出时的权限范围"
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
        <div class="export-task-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">创 建</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="导出任务详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="导出单号">{{ detail.exportNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="任务状态">
              <el-tag :type="exportTaskStatusTagType(detail.taskStatus)" size="small">
                {{ exportTaskStatusLabel(detail.taskStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="报表ID">{{ detail.reportId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="报表运行ID">{{ detail.reportRunId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="导出格式">{{ exportFormatLabel(detail.exportFormat) }}</el-descriptions-item>
            <el-descriptions-item label="是否脱敏">{{ maskingAppliedLabel(detail.maskingApplied) }}</el-descriptions-item>
            <el-descriptions-item label="附件关系ID">{{ detail.fileRelationId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="文件名称">{{ detail.fileName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="文件大小">{{ formatFileSize(detail.fileSize) }}</el-descriptions-item>
            <el-descriptions-item label="下载有效期">{{ formatDateTime(detail.expiresAt) }}</el-descriptions-item>
            <el-descriptions-item label="申请人"><GadRefLabel kind="person" :value="detail.requestedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="申请时间">{{ formatDateTime(detail.requestedAt) }}</el-descriptions-item>
            <el-descriptions-item label="完成时间">{{ formatDateTime(detail.completedAt) }}</el-descriptions-item>
            <el-descriptions-item label="失败原因">{{ detail.errorMessage || '—' }}</el-descriptions-item>
          </el-descriptions>
          <div class="export-task-page__section">
            <div class="export-task-page__section-title">导出参数</div>
            <pre class="export-task-page__json">{{ prettyJson(detail.exportParameters) }}</pre>
          </div>
          <div class="export-task-page__section">
            <div class="export-task-page__section-title">字段快照</div>
            <pre class="export-task-page__json">{{ prettyJson(detail.fieldSnapshot) }}</pre>
          </div>
          <div class="export-task-page__section">
            <div class="export-task-page__section-title">权限快照</div>
            <pre class="export-task-page__json">{{ prettyJson(detail.permissionSnapshot) }}</pre>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      :title="ACTION_TITLES[actionMode]"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="export-task-page__tip">
        导出单号：{{ actionRow?.exportNo || actionRow?.id || '—' }}。当前状态：{{
          exportTaskStatusLabel(actionRow?.taskStatus)
        }}。
      </p>
      <el-form ref="actionFormRef" :model="actionForm" :rules="actionRules" label-width="120px">
        <template v-if="actionMode === 'complete'">
          <el-form-item label="附件关系ID" prop="fileRelationId">
            <el-input v-model="actionForm.fileRelationId" maxlength="19" placeholder="公共附件关系ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="文件名称" prop="fileName">
            <el-input v-model="actionForm.fileName" maxlength="255" placeholder="请输入文件名称" />
          </el-form-item>
          <el-form-item label="文件大小(字节)" prop="fileSize">
            <el-input-number
              v-model="actionForm.fileSize"
              :min="0"
              :step="1"
              :precision="0"
              controls-position="right"
              placeholder="请输入文件大小"
              style="width: 200px"
            />
          </el-form-item>
          <el-form-item label="下载有效期" prop="expiresAt">
            <el-date-picker
              v-model="actionForm.expiresAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，必须晚于当前时间"
              style="width: 230px"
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
          :type="actionMode === 'fail' || actionMode === 'cancel' ? 'danger' : 'primary'"
          :loading="actionSubmitting"
          @click="submitAction"
        >
          {{ ACTION_CONFIRM_LABELS[actionMode] }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.export-task-page__alert {
  margin-bottom: 12px;
}

.export-task-page__filter {
  margin-bottom: 12px;
}

.export-task-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.export-task-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.export-task-page__title {
  font-size: 15px;
  font-weight: 600;
}

.export-task-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.export-task-page__form {
  padding: 0 12px;
}

.export-task-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.export-task-page__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.export-task-page__section {
  margin-top: 12px;
}

.export-task-page__section-title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
}

.export-task-page__json {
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
