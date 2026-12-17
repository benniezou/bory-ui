<script setup name="GadMeetingExecutionLog" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'

import {
  cancelMeetingExecution,
  endMeetingExecution,
  extendMeetingExecution,
  getExecutionLog,
  listExecutionLogs,
  pauseMeetingExecution,
  postponeMeetingExecution,
  recordMeetingException,
  recordMeetingExecutionLog,
  resumeMeetingExecution,
  startMeetingExecution
} from '@/api/gad/meeting/execution-log'
import {
  EXECUTION_ACTION_REASON_MAX_LEN,
  EXECUTION_ACTION_TYPES,
  EXECUTION_LOG_ACTION_TYPE_OPTIONS,
  executionActionLabel,
  executionActionTagType,
  executionExtensionRequired,
  executionReasonRequired,
  meetingStatusCodeLabel,
  type ExecutionLogActionType,
  type ExecutionLogVO,
  type MeetingExecutionActionPayload
} from '@/types/gad/meeting/execution-log'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 会议执行日志页（菜单组件 gad/meeting/execution-log/index）。
 *
 * - 分页查询、详情查看、会议执行动作（开始/暂停/恢复/结束/延期/取消/延长/现场异常登记）与通用日志登记全端点覆盖；
 * - 动作接口路径参数为正式会议ID（非日志ID），返回新生成的日志ID；
 * - 状态白名单：START(PLANNED/READY)、PAUSE(IN_PROGRESS)、RESUME(PAUSED)、END(IN_PROGRESS/PAUSED)、
 *   POSTPONE(PLANNED/READY)、CANCEL(PLANNED/READY/POSTPONED/IN_PROGRESS/PAUSED)、
 *   EXTEND(PLANNED/READY/IN_PROGRESS/PAUSED)；终态 COMPLETED/CANCELLED 禁止以上动作；
 *   EXCEPTION 与通用 record 仅登记日志不改会议状态。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:execution-log:list',
  query: 'gad:meeting:execution-log:query',
  start: 'gad:meeting:execution-log:start',
  pause: 'gad:meeting:execution-log:pause',
  resume: 'gad:meeting:execution-log:resume',
  end: 'gad:meeting:execution-log:end',
  postpone: 'gad:meeting:execution-log:postpone',
  cancel: 'gad:meeting:execution-log:cancel',
  extend: 'gad:meeting:execution-log:extend',
  exception: 'gad:meeting:execution-log:exception',
  record: 'gad:meeting:execution-log:record'
} as const

const ACTION_PERM: Record<ExecutionLogActionType, string> = {
  START: PERM.start,
  PAUSE: PERM.pause,
  RESUME: PERM.resume,
  END: PERM.end,
  POSTPONE: PERM.postpone,
  CANCEL: PERM.cancel,
  EXTEND: PERM.extend,
  EXCEPTION: PERM.exception
}

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function hasActionPermission(action: ExecutionLogActionType): boolean {
  return hasPermission(ACTION_PERM[action])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function isPositiveId(value: string): boolean {
  return /^[1-9]\d*$/.test(value.trim())
}

function positiveIdRule(label: string, required: boolean): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        if (required) {
          callback(new Error(`请输入${label}`))
        } else {
          callback()
        }
        return
      }
      if (!/^[1-9]\d*$/.test(text)) {
        callback(new Error(`${label}必须为正整数`))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

function requiredTrimmedRule(message: string): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        callback(new Error(message))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

function extensionMinutesRule(required: boolean): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      if (value === null || value === undefined || value === '') {
        if (required) {
          callback(new Error('请输入延长分钟数'))
        } else {
          callback()
        }
        return
      }
      const num = typeof value === 'number' ? value : Number(value)
      if (!Number.isInteger(num) || num <= 0) {
        callback(new Error('延长分钟数必须为正整数'))
        return
      }
      callback()
    },
    trigger: 'change'
  }
}

// ---------------------------------------------------------------- 列表查询

const loading = ref(false)
const rows = ref<ExecutionLogVO[]>([])
const total = ref(0)

const query = reactive({
  meetingId: '',
  actionType: '',
  operatorId: '',
  pageNum: 1,
  pageSize: 10
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const meetingId = query.meetingId.trim()
  const operatorId = query.operatorId.trim()
  if (meetingId !== '' && !isPositiveId(meetingId)) {
    ElMessage.warning('会议ID必须为正整数')
    return
  }
  if (operatorId !== '' && !isPositiveId(operatorId)) {
    ElMessage.warning('操作人ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExecutionLogs({
      companyId: companyKey.value,
      meetingId: meetingId || undefined,
      actionType: query.actionType || undefined,
      operatorId: operatorId || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    if (result.rows.length === 0 && result.total > 0 && query.pageNum > 1) {
      query.pageNum = Math.max(1, Math.ceil(result.total / query.pageSize))
      void getList()
    }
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
  query.meetingId = ''
  query.actionType = ''
  query.operatorId = ''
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

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ExecutionLogVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ExecutionLogVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少会议执行日志查看权限')
    return
  }
  detailVisible.value = true
  detail.value = row
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExecutionLog(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 执行动作对话框

const availableActionOptions = computed(() =>
  EXECUTION_LOG_ACTION_TYPE_OPTIONS.filter((item) => hasActionPermission(item.value))
)

const canOpenActionDialog = computed(() => availableActionOptions.value.length > 0)

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionRef = ref<FormInstance>()

interface ExecutionActionFormModel {
  meetingId: string
  actionType: string
  actionAt: string
  reason: string
  actualStartAt: string
  actualEndAt: string
  extensionMinutes: number | undefined
}

const actionForm = reactive<ExecutionActionFormModel>({
  meetingId: '',
  actionType: '',
  actionAt: '',
  reason: '',
  actualStartAt: '',
  actualEndAt: '',
  extensionMinutes: undefined
})

const actionRules = computed<FormRules>(() => {
  const type = actionForm.actionType
  const reasonMax = {
    max: EXECUTION_ACTION_REASON_MAX_LEN,
    message: `原因/说明不能超过 ${EXECUTION_ACTION_REASON_MAX_LEN} 个字符`,
    trigger: 'blur'
  }
  return {
    meetingId: [positiveIdRule('会议ID', true)],
    actionType: [requiredTrimmedRule('请选择执行动作')],
    reason: executionReasonRequired(type)
      ? [requiredTrimmedRule('请输入原因说明'), reasonMax]
      : [reasonMax],
    extensionMinutes: executionExtensionRequired(type)
      ? [extensionMinutesRule(true)]
      : [extensionMinutesRule(false)]
  }
})

function openActionDialog(row?: ExecutionLogVO): void {
  if (companyKey.value === '') return
  if (!canOpenActionDialog.value) {
    ElMessage.warning('缺少会议执行动作操作权限')
    return
  }
  Object.assign(actionForm, {
    meetingId: row?.meetingId ?? '',
    actionType: availableActionOptions.value[0]?.value ?? '',
    actionAt: '',
    reason: '',
    actualStartAt: '',
    actualEndAt: '',
    extensionMinutes: undefined
  })
  actionVisible.value = true
  actionRef.value?.clearValidate()
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionRef.value?.clearValidate()
  }
}

async function submitAction(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await actionRef.value?.validate().catch(() => false)
  if (!valid) return
  const type = actionForm.actionType as ExecutionLogActionType
  if (!EXECUTION_ACTION_TYPES.includes(type)) {
    ElMessage.warning('请选择有效的执行动作')
    return
  }
  if (!hasActionPermission(type)) {
    ElMessage.warning('缺少当前执行动作的操作权限')
    return
  }
  actionSubmitting.value = true
  try {
    const meetingId = actionForm.meetingId.trim()
    const base: MeetingExecutionActionPayload = {
      companyId: companyKey.value,
      actionAt: actionForm.actionAt.trim() || undefined,
      reason: actionForm.reason.trim() || undefined
    }
    let logId = ''
    if (type === 'START') {
      logId = await startMeetingExecution(meetingId, {
        ...base,
        actualStartAt: actionForm.actualStartAt.trim() || undefined
      })
    } else if (type === 'PAUSE') {
      logId = await pauseMeetingExecution(meetingId, base)
    } else if (type === 'RESUME') {
      logId = await resumeMeetingExecution(meetingId, base)
    } else if (type === 'END') {
      logId = await endMeetingExecution(meetingId, {
        ...base,
        actualEndAt: actionForm.actualEndAt.trim() || undefined
      })
    } else if (type === 'POSTPONE') {
      logId = await postponeMeetingExecution(meetingId, base)
    } else if (type === 'CANCEL') {
      logId = await cancelMeetingExecution(meetingId, base)
    } else if (type === 'EXTEND') {
      logId = await extendMeetingExecution(meetingId, {
        ...base,
        extensionMinutes: actionForm.extensionMinutes
      })
    } else {
      logId = await recordMeetingException(meetingId, base)
    }
    ElMessage.success(logId === '' ? '执行动作已提交' : `执行动作已提交，日志ID：${logId}`)
    actionVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 通用日志登记对话框（record）

const recordVisible = ref(false)
const recordSubmitting = ref(false)
const recordRef = ref<FormInstance>()

const recordForm = reactive<ExecutionActionFormModel>({
  meetingId: '',
  actionType: '',
  actionAt: '',
  reason: '',
  actualStartAt: '',
  actualEndAt: '',
  extensionMinutes: undefined
})

const recordRules: FormRules = {
  meetingId: [positiveIdRule('会议ID', true)],
  actionType: [requiredTrimmedRule('请选择动作类型')],
  reason: [
    requiredTrimmedRule('请输入记录原因'),
    {
      max: EXECUTION_ACTION_REASON_MAX_LEN,
      message: `记录原因不能超过 ${EXECUTION_ACTION_REASON_MAX_LEN} 个字符`,
      trigger: 'blur'
    }
  ],
  extensionMinutes: [extensionMinutesRule(false)]
}

function openRecordDialog(): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.record)) {
    ElMessage.warning('缺少会议执行日志登记权限')
    return
  }
  Object.assign(recordForm, {
    meetingId: '',
    actionType: '',
    actionAt: '',
    reason: '',
    actualStartAt: '',
    actualEndAt: '',
    extensionMinutes: undefined
  })
  recordVisible.value = true
  recordRef.value?.clearValidate()
}

function handleRecordVisibleChange(value: boolean): void {
  recordVisible.value = value
  if (!value) {
    recordRef.value?.clearValidate()
  }
}

async function submitRecord(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await recordRef.value?.validate().catch(() => false)
  if (!valid) return
  recordSubmitting.value = true
  try {
    const logId = await recordMeetingExecutionLog(recordForm.meetingId.trim(), {
      companyId: companyKey.value,
      actionType: recordForm.actionType,
      actionAt: recordForm.actionAt.trim() || undefined,
      reason: recordForm.reason.trim(),
      actualStartAt: recordForm.actualStartAt.trim() || undefined,
      actualEndAt: recordForm.actualEndAt.trim() || undefined,
      extensionMinutes: recordForm.extensionMinutes
    })
    ElMessage.success(logId === '' ? '执行日志已登记' : `执行日志已登记，日志ID：${logId}`)
    recordVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    recordSubmitting.value = false
  }
}

function handleRowAction(row: ExecutionLogVO): void {
  openActionDialog(row)
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detail.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  actionVisible.value = false
  recordVisible.value = false
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value === '') return
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="meeting-exec-log-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-exec-log-page__alert"
      title="缺少公司上下文：会议执行日志按公司隔离，请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="meeting-exec-log-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议ID">
          <el-input
            v-model="query.meetingId"
            clearable
            maxlength="19"
            placeholder="会议ID"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="动作类型">
          <el-select v-model="query.actionType" clearable placeholder="全部" style="width: 220px">
            <el-option
              v-for="item in EXECUTION_LOG_ACTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="操作人ID">
          <el-input
            v-model="query.operatorId"
            clearable
            maxlength="19"
            placeholder="操作人ID"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="meeting-exec-log-page__toolbar">
          <span class="meeting-exec-log-page__title">会议执行日志</span>
          <div>
            <el-button
              v-if="canOpenActionDialog"
              type="primary"
              :disabled="companyKey === ''"
              @click="openActionDialog()"
            >
              会议执行操作
            </el-button>
            <el-button
              v-if="hasPermission(PERM.record)"
              :disabled="companyKey === ''"
              @click="openRecordDialog"
            >
              通用日志登记
            </el-button>
            <el-button :loading="loading" @click="getList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无会议执行日志">
        <el-table-column label="日志ID" prop="id" min-width="90" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.id || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="会议ID" prop="meetingId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.meetingId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="动作类型" width="140" align="center">
          <template #default="{ row }">
            <el-tag :type="executionActionTagType(row.actionType)" size="small">
              {{ executionActionLabel(row.actionType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态变更" min-width="180">
          <template #default="{ row }">
            <span>{{ meetingStatusCodeLabel(row.beforeStatus) }}</span>
            <span class="meeting-exec-log-page__arrow"> → </span>
            <span>{{ meetingStatusCodeLabel(row.afterStatus) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actionAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作人ID" prop="operatorId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.operatorId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="原因/说明" prop="reason" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.reason || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="实际开始时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actualStartAt) }}
          </template>
        </el-table-column>
        <el-table-column label="实际结束时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.actualEndAt) }}
          </template>
        </el-table-column>
        <el-table-column label="延长分钟数" width="110" align="center">
          <template #default="{ row }">
            {{ row.extensionMinutes ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              查看
            </el-button>
            <el-button
              v-if="canOpenActionDialog && row.meetingId"
              link
              type="warning"
              size="small"
              @click="handleRowAction(row)"
            >
              执行操作
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-exec-log-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          background
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <!-- 详情抽屉 -->
    <el-drawer
      :model-value="detailVisible"
      title="会议执行日志详情"
      size="720px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-exec-log-detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="日志ID">
              {{ detail.id || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="公司ID">
              {{ detail.companyId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="会议ID">
              {{ detail.meetingId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="动作类型">
              <el-tag :type="executionActionTagType(detail.actionType)" size="small">
                {{ executionActionLabel(detail.actionType) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="操作时间">
              {{ formatDateTime(detail.actionAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="操作人ID">
              {{ detail.operatorId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="操作前状态">
              {{ meetingStatusCodeLabel(detail.beforeStatus) }}
            </el-descriptions-item>
            <el-descriptions-item label="操作后状态">
              {{ meetingStatusCodeLabel(detail.afterStatus) }}
            </el-descriptions-item>
            <el-descriptions-item label="实际开始时间">
              {{ formatDateTime(detail.actualStartAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="实际结束时间">
              {{ formatDateTime(detail.actualEndAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="延长分钟数">
              {{ detail.extensionMinutes ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="原因/说明" :span="2">
              <span class="meeting-exec-log-detail__text">{{ detail.reason || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else :image-size="72" description="暂无详情数据" />
      </div>
      <template #footer>
        <div class="meeting-exec-log-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 执行动作对话框 -->
    <el-dialog
      :model-value="actionVisible"
      title="会议执行操作"
      width="620px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-exec-log-dialog__tip"
        title="开始需会议状态为 PLANNED/READY；暂停需 IN_PROGRESS；恢复需 PAUSED；结束需 IN_PROGRESS/PAUSED；延期需 PLANNED/READY；取消需 PLANNED/READY/POSTPONED/IN_PROGRESS/PAUSED；延长需 PLANNED/READY/IN_PROGRESS/PAUSED；终态 COMPLETED/CANCELLED 不允许上述动作。"
      />
      <el-form ref="actionRef" :model="actionForm" :rules="actionRules" label-width="120px">
        <el-form-item label="会议ID" prop="meetingId">
          <el-input v-model="actionForm.meetingId" maxlength="19" placeholder="请输入正式会议ID" />
        </el-form-item>
        <el-form-item label="执行动作" prop="actionType">
          <el-select v-model="actionForm.actionType" placeholder="请选择执行动作" style="width: 100%">
            <el-option
              v-for="item in availableActionOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="操作时间" prop="actionAt">
          <el-date-picker
            v-model="actionForm.actionAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            clearable
            placeholder="留空默认当前时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item
          v-if="actionForm.actionType === 'START'"
          label="实际开始时间"
          prop="actualStartAt"
        >
          <el-date-picker
            v-model="actionForm.actualStartAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            clearable
            placeholder="留空默认取操作时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item
          v-if="actionForm.actionType === 'END'"
          label="实际结束时间"
          prop="actualEndAt"
        >
          <el-date-picker
            v-model="actionForm.actualEndAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            clearable
            placeholder="留空默认取操作时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item
          v-if="actionForm.actionType === 'EXTEND'"
          label="延长分钟数"
          prop="extensionMinutes"
        >
          <el-input-number
            v-model="actionForm.extensionMinutes"
            :min="1"
            :step="1"
            :precision="0"
            controls-position="right"
            placeholder="必须大于 0"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="原因/说明" prop="reason">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="3"
            :maxlength="EXECUTION_ACTION_REASON_MAX_LEN"
            show-word-limit
            :placeholder="executionReasonRequired(actionForm.actionType) ? '延期/取消/现场异常登记必须填写原因' : '可选'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-exec-log-dialog__footer">
          <el-button :disabled="actionSubmitting" @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确 定</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 通用日志登记对话框 -->
    <el-dialog
      :model-value="recordVisible"
      title="通用日志登记"
      width="620px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleRecordVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-exec-log-dialog__tip"
        title="通用记录仅登记执行日志，不改变正式会议状态；动作类型必须在白名单内，记录原因必填，延长分钟数如填写必须为正整数。"
      />
      <el-form ref="recordRef" :model="recordForm" :rules="recordRules" label-width="120px">
        <el-form-item label="会议ID" prop="meetingId">
          <el-input v-model="recordForm.meetingId" maxlength="19" placeholder="请输入正式会议ID" />
        </el-form-item>
        <el-form-item label="动作类型" prop="actionType">
          <el-select v-model="recordForm.actionType" placeholder="请选择动作类型" style="width: 100%">
            <el-option
              v-for="item in EXECUTION_LOG_ACTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="操作时间" prop="actionAt">
          <el-date-picker
            v-model="recordForm.actionAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            clearable
            placeholder="留空默认当前时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="记录原因" prop="reason">
          <el-input
            v-model="recordForm.reason"
            type="textarea"
            :rows="3"
            :maxlength="EXECUTION_ACTION_REASON_MAX_LEN"
            show-word-limit
            placeholder="请输入记录原因"
          />
        </el-form-item>
        <el-form-item label="实际开始时间" prop="actualStartAt">
          <el-date-picker
            v-model="recordForm.actualStartAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            clearable
            placeholder="可选"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="实际结束时间" prop="actualEndAt">
          <el-date-picker
            v-model="recordForm.actualEndAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            clearable
            placeholder="可选"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="延长分钟数" prop="extensionMinutes">
          <el-input-number
            v-model="recordForm.extensionMinutes"
            :min="1"
            :step="1"
            :precision="0"
            controls-position="right"
            placeholder="可选，如填写必须大于 0"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-exec-log-dialog__footer">
          <el-button :disabled="recordSubmitting" @click="handleRecordVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="recordSubmitting" @click="submitRecord">确 定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-exec-log-page__alert {
  margin-bottom: 12px;
}

.meeting-exec-log-page__filter {
  margin-bottom: 12px;
}

.meeting-exec-log-page__filter :deep(.el-form-item) {
  margin-bottom: 12px;
  margin-right: 12px;
}

.meeting-exec-log-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-exec-log-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-exec-log-page__arrow {
  color: var(--el-text-color-secondary);
}

.meeting-exec-log-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-exec-log-detail__text {
  white-space: pre-wrap;
  word-break: break-word;
}

.meeting-exec-log-detail__footer,
.meeting-exec-log-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-exec-log-dialog__tip {
  margin-bottom: 12px;
}
</style>
