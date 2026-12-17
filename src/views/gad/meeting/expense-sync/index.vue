<script setup name="GadMeetingExpenseSync" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'

import {
  checkMeetingExpenseSync,
  getMeetingExpenseSyncLog,
  listMeetingExpenseSyncLogs,
  markMeetingExpenseSyncFailed,
  markMeetingExpenseSyncSuccess,
  retryMeetingExpenseSync,
  reverseMeetingExpenseSync,
  triggerMeetingExpenseSync
} from '@/api/gad/meeting/expense-sync'
import {
  EXPENSE_SYNC_REASON_MAX_LEN,
  EXPENSE_SYNC_RESULT_MESSAGE_MAX_LEN,
  MEETING_EXPENSE_SYNC_STATUS_OPTIONS,
  canMarkSyncFail,
  canMarkSyncSuccess,
  canReverseSync,
  expenseSyncStatusLabel,
  expenseSyncStatusTagType,
  formatSyncPayloadSnapshot,
  isSyncRetryable,
  type MeetingExpenseSyncCheckVO,
  type MeetingExpenseSyncLogVO
} from '@/types/gad/meeting/expense-sync'
import { formatDateTime, type TagType } from '@/utils/gad/common/display'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 会议费用归集交接页（菜单组件 gad/meeting/expense-sync/index）。
 *
 * - 交接记录分页查询、详情、发起归集、重试、成功回写、失败回写、冲销、只读对账全端点覆盖；
 * - 交接协议：仅 CONFIRMED 且未归集/未冲销的费用可发起归集；交接键 GAD-MEETING-EXPENSE-{expenseId} 同公司唯一；
 *   PENDING/FAILED 可重试与回写结果；仅 SUCCESS 可冲销（费用联动 REVERSED 并禁止再次归集）；
 * - GAD-10 尚未落地，本页仅维护幂等交接协议记录与对账展示。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:expense-sync:list',
  query: 'gad:meeting:expense-sync:query',
  trigger: 'gad:meeting:expense-sync:trigger',
  retry: 'gad:meeting:expense-sync:retry',
  success: 'gad:meeting:expense-sync:success',
  fail: 'gad:meeting:expense-sync:fail',
  reverse: 'gad:meeting:expense-sync:reverse',
  check: 'gad:meeting:expense-sync:check'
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

function syncConsistentLabel(value?: boolean | null): string {
  if (value === true) return '一致'
  if (value === false) return '不一致'
  return '—'
}

function syncConsistentTagType(value?: boolean | null): TagType {
  if (value === true) return 'success'
  if (value === false) return 'danger'
  return 'info'
}

// ---------------------------------------------------------------- 列表查询

const loading = ref(false)
const rows = ref<MeetingExpenseSyncLogVO[]>([])
const total = ref(0)

const query = reactive({
  expenseId: '',
  syncStatus: '',
  keyword: '',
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
  const expenseId = query.expenseId.trim()
  if (expenseId !== '' && !isPositiveId(expenseId)) {
    ElMessage.warning('会议费用ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingExpenseSyncLogs({
      companyId: companyKey.value,
      expenseId: expenseId || undefined,
      syncStatus: query.syncStatus || undefined,
      keyword: query.keyword.trim() || undefined,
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
  query.expenseId = ''
  query.syncStatus = ''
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

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<MeetingExpenseSyncLogVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingExpenseSyncLogVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少会议费用归集交接查看权限')
    return
  }
  detailVisible.value = true
  detail.value = row
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingExpenseSyncLog(row.id, companyKey.value)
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

async function refreshDetail(id: string): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingExpenseSyncLog(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 发起归集

const triggerVisible = ref(false)
const triggerSubmitting = ref(false)
const triggerRef = ref<FormInstance>()
const triggerForm = reactive({
  expenseId: ''
})

const triggerRules: FormRules = {
  expenseId: [positiveIdRule('会议费用ID', true)]
}

function openTriggerDialog(): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.trigger)) {
    ElMessage.warning('缺少会议费用归集发起权限')
    return
  }
  triggerForm.expenseId = ''
  triggerVisible.value = true
  triggerRef.value?.clearValidate()
}

function handleTriggerVisibleChange(value: boolean): void {
  triggerVisible.value = value
  if (!value) {
    triggerRef.value?.clearValidate()
  }
}

async function submitTrigger(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await triggerRef.value?.validate().catch(() => false)
  if (!valid) return
  triggerSubmitting.value = true
  try {
    const logId = await triggerMeetingExpenseSync({
      companyId: companyKey.value,
      expenseId: triggerForm.expenseId.trim()
    })
    ElMessage.success(logId === '' ? '已发起会议费用归集' : `已发起会议费用归集（交接记录ID：${logId}）`)
    triggerVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    triggerSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 只读对账

const checkVisible = ref(false)
const checkLoading = ref(false)
const checkRef = ref<FormInstance>()
const checkForm = reactive({
  expenseId: ''
})
const checkResult = ref<MeetingExpenseSyncCheckVO | null>(null)
const checkRules: FormRules = {
  expenseId: [positiveIdRule('会议费用ID', true)]
}
let checkRequestSeq = 0

function openCheckDialog(expenseId?: string): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.check)) {
    ElMessage.warning('缺少会议费用归集对账权限')
    return
  }
  checkRequestSeq += 1
  checkLoading.value = false
  checkResult.value = null
  checkForm.expenseId = expenseId ?? ''
  checkVisible.value = true
  checkRef.value?.clearValidate()
  if (checkForm.expenseId.trim() !== '') {
    void runCheck()
  }
}

function handleCheckVisibleChange(value: boolean): void {
  checkVisible.value = value
  if (!value) {
    checkRequestSeq += 1
    checkLoading.value = false
    checkResult.value = null
    checkRef.value?.clearValidate()
  }
}

async function runCheck(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await checkRef.value?.validate().catch(() => false)
  if (!valid) return
  const seq = checkRequestSeq + 1
  checkRequestSeq = seq
  checkLoading.value = true
  try {
    const result = await checkMeetingExpenseSync(companyKey.value, checkForm.expenseId.trim())
    if (seq !== checkRequestSeq) return
    checkResult.value = result
  } catch (error) {
    if (seq !== checkRequestSeq) return
    checkResult.value = null
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === checkRequestSeq) checkLoading.value = false
  }
}

// ---------------------------------------------------------------- 重试

async function handleRetry(row: MeetingExpenseSyncLogVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.retry)) {
    ElMessage.warning('缺少会议费用归集重试权限')
    return
  }
  if (!isSyncRetryable(row.syncStatus)) {
    ElMessage.warning('仅待处理（PENDING）或归集失败（FAILED）的交接记录允许重试')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认重试交接记录“${row.syncKey || row.id}”的费用归集？重试将复用原记录并递增尝试次数。`,
      '重试确认',
      { type: 'warning', confirmButtonText: '重试', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await retryMeetingExpenseSync(row.id, companyKey.value)
    ElMessage.success('已重试会议费用归集')
    await getList()
    if (detailVisible.value && detail.value && detail.value.id === row.id) {
      await refreshDetail(row.id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 回写 / 冲销动作

type SyncActionType = 'success' | 'fail' | 'reverse'

const actionVisible = ref(false)
const actionType = ref<SyncActionType>('success')
const actionRow = ref<MeetingExpenseSyncLogVO | null>(null)
const actionSubmitting = ref(false)
const actionRef = ref<FormInstance>()

const actionForm = reactive({
  targetRecordId: '',
  resultMessage: '',
  reason: ''
})

const actionTitle = computed(() => {
  if (actionType.value === 'success') return '归集成功回写'
  if (actionType.value === 'fail') return '归集失败回写'
  return '归集冲销'
})

const actionAlert = computed(() => {
  if (actionType.value === 'success') {
    return '仅待处理（PENDING）或归集失败（FAILED）的交接记录可成功回写；目标费用记录ID必填；成功后费用归集状态联动为 SYNCED 并写入 GAD-10 费用记录ID。'
  }
  if (actionType.value === 'fail') {
    return '仅待处理（PENDING）或归集失败（FAILED）的交接记录可失败回写；失败原因必填；失败后费用归集状态联动为 FAILED，后续可重试。'
  }
  return '仅归集成功（SUCCESS）的交接记录可冲销；冲销原因必填；冲销后费用归集状态联动为 REVERSED 且禁止再次归集。'
})

const actionRules = computed<FormRules>(() => {
  if (actionType.value === 'success') {
    return {
      targetRecordId: [positiveIdRule('目标费用记录ID', true)],
      resultMessage: [
        { max: EXPENSE_SYNC_RESULT_MESSAGE_MAX_LEN, message: `处理结果说明不能超过 ${EXPENSE_SYNC_RESULT_MESSAGE_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  if (actionType.value === 'fail') {
    return {
      resultMessage: [
        requiredTrimmedRule('请输入失败原因'),
        { max: EXPENSE_SYNC_RESULT_MESSAGE_MAX_LEN, message: `失败原因不能超过 ${EXPENSE_SYNC_RESULT_MESSAGE_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  return {
    reason: [
      requiredTrimmedRule('请输入冲销原因'),
      { max: EXPENSE_SYNC_REASON_MAX_LEN, message: `冲销原因不能超过 ${EXPENSE_SYNC_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
    ]
  }
})

function actionPermission(type: SyncActionType): string {
  if (type === 'success') return PERM.success
  if (type === 'fail') return PERM.fail
  return PERM.reverse
}

function openAction(row: MeetingExpenseSyncLogVO, type: SyncActionType): void {
  if (companyKey.value === '') return
  if (!hasPermission(actionPermission(type))) {
    ElMessage.warning(`缺少会议费用${actionTitle.value}权限`)
    return
  }
  if (type === 'reverse') {
    if (!canReverseSync(row.syncStatus)) {
      ElMessage.warning('仅归集成功（SUCCESS）的交接记录允许冲销')
      return
    }
  } else if (!isSyncRetryable(row.syncStatus)) {
    ElMessage.warning('仅待处理（PENDING）或归集失败（FAILED）的交接记录允许回写结果')
    return
  }
  actionRow.value = row
  actionType.value = type
  actionForm.targetRecordId = ''
  actionForm.resultMessage = ''
  actionForm.reason = ''
  actionVisible.value = true
  actionRef.value?.clearValidate()
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionRow.value = null
    actionRef.value?.clearValidate()
  }
}

async function submitAction(): Promise<void> {
  if (companyKey.value === '') return
  if (!actionRow.value) return
  const valid = await actionRef.value?.validate().catch(() => false)
  if (!valid) return
  actionSubmitting.value = true
  try {
    const id = actionRow.value.id
    if (actionType.value === 'success') {
      await markMeetingExpenseSyncSuccess(id, {
        companyId: companyKey.value,
        targetRecordId: actionForm.targetRecordId.trim(),
        resultMessage: actionForm.resultMessage.trim() || undefined
      })
      ElMessage.success('归集成功结果已回写')
    } else if (actionType.value === 'fail') {
      await markMeetingExpenseSyncFailed(id, {
        companyId: companyKey.value,
        resultMessage: actionForm.resultMessage.trim()
      })
      ElMessage.success('归集失败结果已回写')
    } else {
      await reverseMeetingExpenseSync(id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim()
      })
      ElMessage.success('归集记录已冲销')
    }
    actionVisible.value = false
    await getList()
    if (detailVisible.value && detail.value && detail.value.id === id) {
      await refreshDetail(id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

const canShowActionColumn = computed(() => {
  return (
    hasPermission(PERM.query) ||
    hasPermission(PERM.retry) ||
    hasPermission(PERM.success) ||
    hasPermission(PERM.fail) ||
    hasPermission(PERM.reverse) ||
    hasPermission(PERM.check)
  )
})

function handleRowRetry(row: MeetingExpenseSyncLogVO): void {
  void handleRetry(row)
}

function handleRowSuccess(row: MeetingExpenseSyncLogVO): void {
  openAction(row, 'success')
}

function handleRowFail(row: MeetingExpenseSyncLogVO): void {
  openAction(row, 'fail')
}

function handleRowReverse(row: MeetingExpenseSyncLogVO): void {
  openAction(row, 'reverse')
}

function handleRowCheck(row: MeetingExpenseSyncLogVO): void {
  openCheckDialog(row.expenseId ?? undefined)
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detail.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  triggerVisible.value = false
  checkVisible.value = false
  checkResult.value = null
  checkRequestSeq += 1
  checkLoading.value = false
  actionVisible.value = false
  actionRow.value = null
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
  <div class="meeting-expense-sync-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-expense-sync-page__alert"
      title="缺少公司上下文：会议费用归集交接按公司隔离，请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="meeting-expense-sync-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="费用ID">
          <el-input
            v-model="query.expenseId"
            clearable
            maxlength="19"
            placeholder="会议费用ID"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="交接状态">
          <el-select v-model="query.syncStatus" clearable placeholder="全部" style="width: 190px">
            <el-option
              v-for="item in MEETING_EXPENSE_SYNC_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="100"
            placeholder="交接键/处理结果"
            style="width: 210px"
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
        <div class="meeting-expense-sync-page__toolbar">
          <span class="meeting-expense-sync-page__title">会议费用归集交接</span>
          <div>
            <el-button
              v-if="hasPermission(PERM.trigger)"
              type="primary"
              :disabled="companyKey === ''"
              @click="openTriggerDialog"
            >
              发起归集
            </el-button>
            <el-button
              v-if="hasPermission(PERM.check)"
              :disabled="companyKey === ''"
              @click="openCheckDialog()"
            >
              对账
            </el-button>
            <el-button :loading="loading" @click="getList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无费用归集交接记录">
        <el-table-column label="记录ID" prop="id" min-width="90" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.id || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="费用ID" prop="expenseId" min-width="90" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.expenseId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="幂等交接键" prop="syncKey" min-width="230" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.syncKey || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="目标模块" prop="targetModule" width="100">
          <template #default="{ row }">
            {{ row.targetModule || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="目标记录ID" prop="targetRecordId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.targetRecordId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="交接状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseSyncStatusTagType(row.syncStatus)" size="small">
              {{ expenseSyncStatusLabel(row.syncStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="尝试次数" prop="attemptCount" width="90" align="center">
          <template #default="{ row }">
            {{ row.attemptCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="最近尝试时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.lastAttemptAt) }}
          </template>
        </el-table-column>
        <el-table-column label="处理结果" prop="resultMessage" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.resultMessage || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column v-if="canShowActionColumn" label="操作" width="330" fixed="right">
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
              v-if="hasPermission(PERM.retry) && isSyncRetryable(row.syncStatus)"
              link
              type="warning"
              size="small"
              @click="handleRowRetry(row)"
            >
              重试
            </el-button>
            <el-button
              v-if="hasPermission(PERM.success) && canMarkSyncSuccess(row.syncStatus)"
              link
              type="success"
              size="small"
              @click="handleRowSuccess(row)"
            >
              成功回写
            </el-button>
            <el-button
              v-if="hasPermission(PERM.fail) && canMarkSyncFail(row.syncStatus)"
              link
              type="danger"
              size="small"
              @click="handleRowFail(row)"
            >
              失败回写
            </el-button>
            <el-button
              v-if="hasPermission(PERM.reverse) && canReverseSync(row.syncStatus)"
              link
              type="danger"
              size="small"
              @click="handleRowReverse(row)"
            >
              冲销
            </el-button>
            <el-button
              v-if="hasPermission(PERM.check) && row.expenseId"
              link
              type="primary"
              size="small"
              @click="handleRowCheck(row)"
            >
              对账
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-expense-sync-page__pagination">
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
      title="费用归集交接详情"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-expense-sync-detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="记录ID">
              {{ detail.id || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="交接状态">
              <el-tag :type="expenseSyncStatusTagType(detail.syncStatus)" size="small">
                {{ expenseSyncStatusLabel(detail.syncStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="费用ID">
              {{ detail.expenseId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="目标模块">
              {{ detail.targetModule || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="幂等交接键" :span="2">
              {{ detail.syncKey || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="目标记录ID">
              {{ detail.targetRecordId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="尝试次数">
              {{ detail.attemptCount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="最近尝试时间">
              {{ formatDateTime(detail.lastAttemptAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="公司ID">
              {{ detail.companyId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="处理结果" :span="2">
              <span class="meeting-expense-sync-detail__text">{{ detail.resultMessage || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>

          <div class="meeting-expense-sync-detail__payload">
            <div class="meeting-expense-sync-detail__payload-title">交接载荷快照</div>
            <pre class="meeting-expense-sync-detail__pre">{{ formatSyncPayloadSnapshot(detail.payloadSnapshot) }}</pre>
          </div>
        </template>
        <el-empty v-else :image-size="72" description="暂无详情数据" />
      </div>
      <template #footer>
        <div class="meeting-expense-sync-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 发起归集对话框 -->
    <el-dialog
      :model-value="triggerVisible"
      title="发起会议费用归集"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleTriggerVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-expense-sync-trigger__tip"
        title="仅已确认（CONFIRMED）且未归集（PENDING/FAILED）的费用可发起归集；无交接记录时新建 PENDING（尝试次数 1），已有 PENDING/FAILED 记录时复用原记录重试（尝试次数 +1）；SUCCESS/REVERSED 拒绝重复发起。"
      />
      <el-form ref="triggerRef" :model="triggerForm" :rules="triggerRules" label-width="100px">
        <el-form-item label="费用ID" prop="expenseId">
          <el-input
            v-model="triggerForm.expenseId"
            maxlength="19"
            placeholder="请输入已确认的会议费用ID"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-expense-sync-trigger__footer">
          <el-button :disabled="triggerSubmitting" @click="handleTriggerVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="triggerSubmitting" @click="submitTrigger">确 定</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 对账对话框 -->
    <el-dialog
      :model-value="checkVisible"
      title="会议费用归集对账"
      width="680px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleCheckVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-expense-sync-check__tip"
        title="只读核对费用归集状态 / GAD-10 费用记录ID 与交接记录状态 / 目标记录ID 的一致性，不修改任何数据。"
      />
      <el-form ref="checkRef" :model="checkForm" :rules="checkRules" inline @submit.prevent="runCheck">
        <el-form-item label="费用ID" prop="expenseId">
          <el-input
            v-model="checkForm.expenseId"
            maxlength="19"
            placeholder="请输入会议费用ID"
            style="width: 200px"
            @keyup.enter="runCheck"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="checkLoading" @click="runCheck">开始对账</el-button>
        </el-form-item>
      </el-form>

      <div v-loading="checkLoading" class="meeting-expense-sync-check__result">
        <template v-if="checkResult">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="费用ID">
              {{ checkResult.expenseId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="费用登记编号">
              {{ checkResult.expenseNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="费用归集状态">
              {{ checkResult.expenseCollectStatus || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="GAD-10 费用记录ID">
              {{ checkResult.gad10ExpenseId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="交接记录ID">
              {{ checkResult.syncLogId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="交接状态">
              <el-tag :type="expenseSyncStatusTagType(checkResult.syncStatus)" size="small">
                {{ expenseSyncStatusLabel(checkResult.syncStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="幂等交接键" :span="2">
              {{ checkResult.syncKey || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="目标记录ID">
              {{ checkResult.targetRecordId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="尝试次数">
              {{ checkResult.attemptCount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="一致性结论">
              <el-tag :type="syncConsistentTagType(checkResult.consistent)" size="small">
                {{ syncConsistentLabel(checkResult.consistent) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="对账时间">
              {{ formatDateTime(checkResult.checkedAt) }}
            </el-descriptions-item>
          </el-descriptions>

          <el-alert
            v-if="checkResult.differences && checkResult.differences.length > 0"
            type="error"
            :closable="false"
            show-icon
            class="meeting-expense-sync-check__diff"
            title="不一致差异清单"
          >
            <ul class="meeting-expense-sync-check__diff-list">
              <li v-for="(item, index) in checkResult.differences" :key="index">{{ item }}</li>
            </ul>
          </el-alert>
          <el-alert
            v-else-if="checkResult.consistent === true"
            type="success"
            :closable="false"
            show-icon
            class="meeting-expense-sync-check__diff"
            title="费用与交接记录一致，无差异。"
          />
        </template>
        <el-empty v-else :image-size="60" description="请输入费用ID后开始对账" />
      </div>
      <template #footer>
        <div class="meeting-expense-sync-check__footer">
          <el-button @click="handleCheckVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 回写 / 冲销动作对话框 -->
    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="580px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-expense-sync-action__tip"
        :title="actionAlert"
      />
      <el-form ref="actionRef" :model="actionForm" :rules="actionRules" label-width="120px">
        <el-form-item v-if="actionRow" label="交接记录">
          <span>
            {{ actionRow.syncKey || actionRow.id }}（{{ expenseSyncStatusLabel(actionRow.syncStatus) }}）
          </span>
        </el-form-item>
        <template v-if="actionType === 'success'">
          <el-form-item label="目标费用记录ID" prop="targetRecordId">
            <el-input
              v-model="actionForm.targetRecordId"
              maxlength="19"
              placeholder="必填，GAD-10 目标费用记录ID"
            />
          </el-form-item>
          <el-form-item label="处理结果说明" prop="resultMessage">
            <el-input
              v-model="actionForm.resultMessage"
              type="textarea"
              :rows="3"
              :maxlength="EXPENSE_SYNC_RESULT_MESSAGE_MAX_LEN"
              show-word-limit
              placeholder="可选，写入处理结果说明"
            />
          </el-form-item>
        </template>
        <template v-else-if="actionType === 'fail'">
          <el-form-item label="失败原因" prop="resultMessage">
            <el-input
              v-model="actionForm.resultMessage"
              type="textarea"
              :rows="3"
              :maxlength="EXPENSE_SYNC_RESULT_MESSAGE_MAX_LEN"
              show-word-limit
              placeholder="必填，请输入失败原因/处理结果"
            />
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item label="冲销原因" prop="reason">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              :maxlength="EXPENSE_SYNC_REASON_MAX_LEN"
              show-word-limit
              placeholder="必填，请输入冲销原因"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <div class="meeting-expense-sync-action__footer">
          <el-button :disabled="actionSubmitting" @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确 定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-expense-sync-page__alert {
  margin-bottom: 12px;
}

.meeting-expense-sync-page__filter {
  margin-bottom: 12px;
}

.meeting-expense-sync-page__filter :deep(.el-form-item) {
  margin-bottom: 12px;
  margin-right: 12px;
}

.meeting-expense-sync-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-expense-sync-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-expense-sync-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-expense-sync-detail__text {
  white-space: pre-wrap;
  word-break: break-word;
}

.meeting-expense-sync-detail__payload {
  margin-top: 16px;
}

.meeting-expense-sync-detail__payload-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
}

.meeting-expense-sync-detail__pre {
  margin: 0;
  padding: 12px;
  background: #f5f7fa;
  border-radius: 4px;
  font-family: Menlo, Monaco, Consolas, 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 360px;
  overflow: auto;
}

.meeting-expense-sync-check__result {
  min-height: 120px;
}

.meeting-expense-sync-check__diff {
  margin-top: 12px;
}

.meeting-expense-sync-check__diff-list {
  margin: 0;
  padding-left: 18px;
}

.meeting-expense-sync-detail__footer,
.meeting-expense-sync-trigger__footer,
.meeting-expense-sync-check__footer,
.meeting-expense-sync-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-expense-sync-trigger__tip,
.meeting-expense-sync-check__tip,
.meeting-expense-sync-action__tip {
  margin-bottom: 12px;
}
</style>
