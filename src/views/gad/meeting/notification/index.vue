<script setup name="GadMeetingNotification" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'

import {
  cancelMeetingNotification,
  createMeetingNotification,
  getMeetingNotification,
  listMeetingNotifications,
  markMeetingNotificationFailed,
  markMeetingNotificationSent
} from '@/api/gad/meeting/notification'
import {
  NOTIFICATION_CHANNEL_OPTIONS,
  NOTIFICATION_CONTENT_MAX_LEN,
  NOTIFICATION_FAILURE_REASON_MAX_LEN,
  NOTIFICATION_NAME_MAX_LEN,
  NOTIFICATION_RECIPIENT_TYPE_OPTIONS,
  NOTIFICATION_REASON_MAX_LEN,
  NOTIFICATION_SEND_STATUS_OPTIONS,
  NOTIFICATION_TYPE_OPTIONS,
  canCancelNotification,
  canFailNotification,
  canSendNotification,
  notificationChannelLabel,
  notificationRecipientTypeLabel,
  notificationSendStatusLabel,
  notificationSendStatusTagType,
  notificationTypeLabel,
  type MeetingNotificationVO
} from '@/types/gad/meeting/notification'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 会议通知记录页（菜单组件 gad/meeting/notification/index）。
 *
 * - 分页查询、详情查看、新增建档、标记已发送、标记失败、取消全端点覆盖；
 * - 仅维护通知记录状态（PENDING → SENT/FAILED/CANCELLED），不执行真实发送；非 PENDING 状态不可再流转；
 * - 标记失败必须填写失败原因；取消原因留空时后端默认“取消会议通知”；
 * - 关联参会人员如填写必须属于该会议。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:notification:list',
  query: 'gad:meeting:notification:query',
  add: 'gad:meeting:notification:add',
  send: 'gad:meeting:notification:send',
  fail: 'gad:meeting:notification:fail',
  cancel: 'gad:meeting:notification:cancel'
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

// ---------------------------------------------------------------- 列表查询

const loading = ref(false)
const rows = ref<MeetingNotificationVO[]>([])
const total = ref(0)

const query = reactive({
  meetingId: '',
  recipientType: '',
  notificationType: '',
  channel: '',
  sendStatus: '',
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
  const meetingId = query.meetingId.trim()
  if (meetingId !== '' && !isPositiveId(meetingId)) {
    ElMessage.warning('会议ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingNotifications({
      companyId: companyKey.value,
      meetingId: meetingId || undefined,
      recipientType: query.recipientType || undefined,
      notificationType: query.notificationType || undefined,
      channel: query.channel || undefined,
      sendStatus: query.sendStatus || undefined,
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
  query.meetingId = ''
  query.recipientType = ''
  query.notificationType = ''
  query.channel = ''
  query.sendStatus = ''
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
const detail = ref<MeetingNotificationVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingNotificationVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少会议通知查看权限')
    return
  }
  detailVisible.value = true
  detail.value = row
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingNotification(row.id, companyKey.value)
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
    const result = await getMeetingNotification(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 新增通知

const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

interface NotificationFormModel {
  meetingId: string
  attendeeId: string
  recipientType: string
  recipientId: string
  recipientName: string
  notificationType: string
  channel: string
  contentSnapshot: string
}

const form = reactive<NotificationFormModel>({
  meetingId: '',
  attendeeId: '',
  recipientType: '',
  recipientId: '',
  recipientName: '',
  notificationType: '',
  channel: '',
  contentSnapshot: ''
})

const formRules: FormRules = {
  meetingId: [positiveIdRule('会议ID', true)],
  attendeeId: [positiveIdRule('参会人员ID', false)],
  recipientType: [{ required: true, message: '请选择接收人类型', trigger: 'change' }],
  recipientId: [positiveIdRule('接收人ID', false)],
  recipientName: [
    requiredTrimmedRule('请输入接收人姓名'),
    { max: NOTIFICATION_NAME_MAX_LEN, message: `接收人姓名不能超过 ${NOTIFICATION_NAME_MAX_LEN} 个字符`, trigger: 'blur' }
  ],
  notificationType: [{ required: true, message: '请选择通知类型', trigger: 'change' }],
  channel: [{ required: true, message: '请选择通知渠道', trigger: 'change' }],
  contentSnapshot: [
    { max: NOTIFICATION_CONTENT_MAX_LEN, message: `通知内容不能超过 ${NOTIFICATION_CONTENT_MAX_LEN} 个字符`, trigger: 'blur' }
  ]
}

function openCreateForm(): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('缺少会议通知新增权限')
    return
  }
  Object.assign(form, {
    meetingId: '',
    attendeeId: '',
    recipientType: '',
    recipientId: '',
    recipientName: '',
    notificationType: '',
    channel: '',
    contentSnapshot: ''
  })
  formVisible.value = true
  formRef.value?.clearValidate()
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    formRef.value?.clearValidate()
  }
}

async function submitForm(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    await createMeetingNotification({
      companyId: companyKey.value,
      meetingId: form.meetingId.trim(),
      attendeeId: form.attendeeId.trim() || undefined,
      recipientType: form.recipientType,
      recipientId: form.recipientId.trim() || undefined,
      recipientName: form.recipientName,
      notificationType: form.notificationType,
      channel: form.channel,
      contentSnapshot: form.contentSnapshot.trim() || undefined
    })
    ElMessage.success('会议通知已建档')
    formVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 动作（标记已发送 / 标记失败 / 取消）

type NotificationActionType = 'send' | 'fail' | 'cancel'

const actionVisible = ref(false)
const actionType = ref<NotificationActionType>('send')
const actionRow = ref<MeetingNotificationVO | null>(null)
const actionSubmitting = ref(false)
const actionRef = ref<FormInstance>()

const actionForm = reactive({
  reason: '',
  failureReason: ''
})

const actionTitle = computed(() => {
  if (actionType.value === 'send') return '标记已发送'
  if (actionType.value === 'fail') return '标记发送失败'
  return '取消会议通知'
})

const actionAlert = computed(() => {
  if (actionType.value === 'send') {
    return '仅待发送（PENDING）状态可标记已发送；仅维护通知记录状态，不执行真实发送。'
  }
  if (actionType.value === 'fail') {
    return '仅待发送（PENDING）状态可标记失败；失败原因必填。'
  }
  return '仅待发送（PENDING）状态可取消；取消原因留空时后端默认“取消会议通知”。'
})

const actionRules = computed<FormRules>(() => {
  if (actionType.value === 'fail') {
    return {
      failureReason: [
        requiredTrimmedRule('请输入失败原因'),
        { max: NOTIFICATION_FAILURE_REASON_MAX_LEN, message: `失败原因不能超过 ${NOTIFICATION_FAILURE_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  return {
    reason: [
      { max: NOTIFICATION_REASON_MAX_LEN, message: `说明不能超过 ${NOTIFICATION_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
    ]
  }
})

function openAction(row: MeetingNotificationVO, type: NotificationActionType): void {
  if (companyKey.value === '') return
  if (type === 'send' && !hasPermission(PERM.send)) {
    ElMessage.warning('缺少会议通知标记已发送权限')
    return
  }
  if (type === 'fail' && !hasPermission(PERM.fail)) {
    ElMessage.warning('缺少会议通知标记失败权限')
    return
  }
  if (type === 'cancel' && !hasPermission(PERM.cancel)) {
    ElMessage.warning('缺少会议通知取消权限')
    return
  }
  actionRow.value = row
  actionType.value = type
  actionForm.reason = ''
  actionForm.failureReason = ''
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
    if (actionType.value === 'send') {
      await markMeetingNotificationSent(id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim() || undefined
      })
      ElMessage.success('会议通知已标记为已发送')
    } else if (actionType.value === 'fail') {
      await markMeetingNotificationFailed(id, {
        companyId: companyKey.value,
        failureReason: actionForm.failureReason
      })
      ElMessage.success('会议通知已标记为发送失败')
    } else {
      await cancelMeetingNotification(id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim() || undefined
      })
      ElMessage.success('会议通知已取消')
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
    hasPermission(PERM.send) ||
    hasPermission(PERM.fail) ||
    hasPermission(PERM.cancel)
  )
})

function handleRowSend(row: MeetingNotificationVO): void {
  openAction(row, 'send')
}

function handleRowFail(row: MeetingNotificationVO): void {
  openAction(row, 'fail')
}

function handleRowCancel(row: MeetingNotificationVO): void {
  openAction(row, 'cancel')
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detail.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  formVisible.value = false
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
  <div class="meeting-notification-page app-container">

    <el-card shadow="never" class="meeting-notification-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议ID">
          <el-input
            v-model="query.meetingId"
            clearable
            maxlength="19"
            placeholder="会议ID"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="接收人类型">
          <el-select v-model="query.recipientType" clearable placeholder="全部" style="width: 170px">
            <el-option
              v-for="item in NOTIFICATION_RECIPIENT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="通知类型">
          <el-select v-model="query.notificationType" clearable placeholder="全部" style="width: 200px">
            <el-option
              v-for="item in NOTIFICATION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="通知渠道">
          <el-select v-model="query.channel" clearable placeholder="全部" style="width: 160px">
            <el-option
              v-for="item in NOTIFICATION_CHANNEL_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="发送状态">
          <el-select v-model="query.sendStatus" clearable placeholder="全部" style="width: 180px">
            <el-option
              v-for="item in NOTIFICATION_SEND_STATUS_OPTIONS"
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
            placeholder="接收人姓名/通知内容"
            style="width: 200px"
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
        <div class="meeting-notification-page__toolbar">
          <span class="meeting-notification-page__title">会议通知</span>
          <div>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              :disabled="companyKey === ''"
              @click="openCreateForm"
            >
              新增通知
            </el-button>
            <el-button :loading="loading" @click="getList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无会议通知">
        <el-table-column label="接收人姓名" prop="recipientName" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.recipientName || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="接收人类型" width="110">
          <template #default="{ row }">
            {{ notificationRecipientTypeLabel(row.recipientType) }}
          </template>
        </el-table-column>
        <el-table-column label="接收人" prop="recipientId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.recipientId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="会议ID" prop="meetingId" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.meetingId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="参会人员" prop="attendeeId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.attendeeId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="通知类型" width="120">
          <template #default="{ row }">
            {{ notificationTypeLabel(row.notificationType) }}
          </template>
        </el-table-column>
        <el-table-column label="通知渠道" width="100">
          <template #default="{ row }">
            {{ notificationChannelLabel(row.channel) }}
          </template>
        </el-table-column>
        <el-table-column label="发送状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="notificationSendStatusTagType(row.sendStatus)" size="small">
              {{ notificationSendStatusLabel(row.sendStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="发送时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.sentAt) }}
          </template>
        </el-table-column>
        <el-table-column label="失败原因" prop="failureReason" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.failureReason || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="通知内容" prop="contentSnapshot" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.contentSnapshot || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建人" prop="createdBy" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.createdBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column v-if="canShowActionColumn" label="操作" width="280" fixed="right">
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
              v-if="hasPermission(PERM.send) && canSendNotification(row.sendStatus)"
              link
              type="success"
              size="small"
              @click="handleRowSend(row)"
            >
              标记已发送
            </el-button>
            <el-button
              v-if="hasPermission(PERM.fail) && canFailNotification(row.sendStatus)"
              link
              type="danger"
              size="small"
              @click="handleRowFail(row)"
            >
              标记失败
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && canCancelNotification(row.sendStatus)"
              link
              type="warning"
              size="small"
              @click="handleRowCancel(row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-notification-page__pagination">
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
      title="会议通知详情"
      size="720px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-notification-detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="记录ID">
              {{ detail.id || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="发送状态">
              <el-tag :type="notificationSendStatusTagType(detail.sendStatus)" size="small">
                {{ notificationSendStatusLabel(detail.sendStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="会议ID">
              {{ detail.meetingId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="参会人员">
              {{ detail.attendeeId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="接收人姓名">
              {{ detail.recipientName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="接收人类型">
              {{ notificationRecipientTypeLabel(detail.recipientType) }}
            </el-descriptions-item>
            <el-descriptions-item label="接收人">
              <GadRefLabel kind="person" :value="detail.recipientId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="通知类型">
              {{ notificationTypeLabel(detail.notificationType) }}
            </el-descriptions-item>
            <el-descriptions-item label="通知渠道">
              {{ notificationChannelLabel(detail.channel) }}
            </el-descriptions-item>
            <el-descriptions-item label="发送时间">
              {{ formatDateTime(detail.sentAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建人">
              <GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="失败原因" :span="2">
              <span class="meeting-notification-detail__text">{{ detail.failureReason || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="通知内容" :span="2">
              <span class="meeting-notification-detail__text">{{ detail.contentSnapshot || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else :image-size="72" description="暂无详情数据" />
      </div>
      <template #footer>
        <div class="meeting-notification-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 新增通知抽屉 -->
    <el-drawer
      :model-value="formVisible"
      title="新增会议通知"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-notification-form__tip"
        title="仅通知建档，不执行真实发送；关联参会人员如填写必须属于该会议；通知初始状态为待发送（PENDING）。"
      />
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="120px">
        <el-form-item label="会议ID" prop="meetingId">
          <el-input v-model="form.meetingId" maxlength="19" placeholder="请输入正式会议ID" />
        </el-form-item>
        <el-form-item label="参会人员" prop="attendeeId">
          <el-input
            v-model="form.attendeeId"
            maxlength="19"
            clearable
            placeholder="可选，须属于该会议"
          />
        </el-form-item>
        <el-form-item label="接收人类型" prop="recipientType">
          <el-select v-model="form.recipientType" placeholder="请选择接收人类型" style="width: 100%">
            <el-option
              v-for="item in NOTIFICATION_RECIPIENT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="接收人" prop="recipientId">
          <GadRefInput v-model="form.recipientId" kind="user" :company-id="companyKey" clearable placeholder="请选择接收人" />
        </el-form-item>
        <el-form-item label="接收人姓名" prop="recipientName">
          <el-input
            v-model="form.recipientName"
            maxlength="128"
            show-word-limit
            placeholder="请输入接收人姓名"
          />
        </el-form-item>
        <el-form-item label="通知类型" prop="notificationType">
          <el-select v-model="form.notificationType" placeholder="请选择通知类型" style="width: 100%">
            <el-option
              v-for="item in NOTIFICATION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="通知渠道" prop="channel">
          <el-select v-model="form.channel" placeholder="请选择通知渠道" style="width: 100%">
            <el-option
              v-for="item in NOTIFICATION_CHANNEL_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="通知内容" prop="contentSnapshot">
          <el-input
            v-model="form.contentSnapshot"
            type="textarea"
            :rows="5"
            :maxlength="NOTIFICATION_CONTENT_MAX_LEN"
            show-word-limit
            placeholder="可选，通知内容快照"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-notification-form__footer">
          <el-button :disabled="formSubmitting" @click="handleFormVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">确 定</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 动作对话框 -->
    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-notification-action__tip"
        :title="actionAlert"
      />
      <el-form ref="actionRef" :model="actionForm" :rules="actionRules" label-width="100px">
        <el-form-item v-if="actionRow" label="接收人">
          <span>{{ actionRow.recipientName || '—' }}（{{ notificationSendStatusLabel(actionRow.sendStatus) }}）</span>
        </el-form-item>
        <el-form-item v-if="actionType === 'fail'" label="失败原因" prop="failureReason">
          <el-input
            v-model="actionForm.failureReason"
            type="textarea"
            :rows="3"
            :maxlength="NOTIFICATION_FAILURE_REASON_MAX_LEN"
            show-word-limit
            placeholder="请输入失败原因"
          />
        </el-form-item>
        <el-form-item v-else :label="actionType === 'send' ? '发送说明' : '取消原因'" prop="reason">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="3"
            :maxlength="NOTIFICATION_REASON_MAX_LEN"
            show-word-limit
            :placeholder="actionType === 'send' ? '可选，写入发送说明' : '可选，留空默认“取消会议通知”'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-notification-action__footer">
          <el-button :disabled="actionSubmitting" @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确 定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-notification-page__alert {
  margin-bottom: 12px;
}

.meeting-notification-page__filter {
  margin-bottom: 12px;
}

.meeting-notification-page__filter :deep(.el-form-item) {
  margin-bottom: 12px;
  margin-right: 12px;
}

.meeting-notification-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-notification-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-notification-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-notification-detail__text {
  white-space: pre-wrap;
  word-break: break-word;
}

.meeting-notification-detail__footer,
.meeting-notification-form__footer,
.meeting-notification-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-notification-form__tip,
.meeting-notification-action__tip {
  margin-bottom: 12px;
}
</style>
