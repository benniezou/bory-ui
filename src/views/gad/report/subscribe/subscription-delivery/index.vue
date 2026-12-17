<script setup name="GadReportSubscriptionDelivery" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  completeReportSubscriptionDelivery,
  createReportSubscriptionDelivery,
  failReportSubscriptionDelivery,
  getReportSubscriptionDelivery,
  listReportSubscriptionDeliveries,
  sendReportSubscriptionDelivery
} from '@/api/gad/report/subscribe-subscription-delivery'
import {
  REPORT_SUBSCRIPTION_DELIVERY_CHANNEL_OPTIONS,
  REPORT_SUBSCRIPTION_DELIVERY_RECIPIENT_MAX_LEN,
  REPORT_SUBSCRIPTION_DELIVERY_STATUS_OPTIONS,
  isDeliverySendable,
  subscriptionDeliveryChannelLabel,
  subscriptionDeliveryStatusLabel,
  subscriptionDeliveryStatusTagType,
  type ReportSubscriptionDeliveryChannel,
  type ReportSubscriptionDeliveryVO
} from '@/types/gad/report/subscribe-subscription-delivery'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-11 报表中心 - 订阅发送记录页面（菜单组件 gad/report/subscribe/subscription-delivery/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:subscription-delivery:list',
  query: 'gad:report:subscription-delivery:query',
  add: 'gad:report:subscription-delivery:add',
  send: 'gad:report:subscription-delivery:send',
  complete: 'gad:report:subscription-delivery:complete',
  fail: 'gad:report:subscription-delivery:fail'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ReportSubscriptionDeliveryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  subscriptionId: '',
  reportRunId: '',
  deliveryChannel: '',
  deliveryStatus: '',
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
    ['订阅ID', query.subscriptionId],
    ['报表运行ID', query.reportRunId]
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
    const result = await listReportSubscriptionDeliveries({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      subscriptionId: query.subscriptionId.trim() || undefined,
      reportRunId: query.reportRunId.trim() || undefined,
      deliveryChannel: query.deliveryChannel || undefined,
      deliveryStatus: query.deliveryStatus || undefined,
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
  query.subscriptionId = ''
  query.reportRunId = ''
  query.deliveryChannel = ''
  query.deliveryStatus = ''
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
const detail = ref<ReportSubscriptionDeliveryVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ReportSubscriptionDeliveryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看发送记录详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看发送记录详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getReportSubscriptionDelivery(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 新建发送记录

interface CreateFormModel {
  subscriptionId: string
  reportRunId: string
  deliveryChannel: ReportSubscriptionDeliveryChannel
  recipientSnapshot: string
  reason: string
}

const formVisible = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<CreateFormModel>({
  subscriptionId: '',
  reportRunId: '',
  deliveryChannel: 'IN_APP',
  recipientSnapshot: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    subscriptionId: '',
    reportRunId: '',
    deliveryChannel: 'IN_APP',
    recipientSnapshot: '',
    reason: ''
  })
}

const rules: FormRules = {
  subscriptionId: [{ validator: numericIdValidator('订阅ID', true), trigger: 'blur' }],
  reportRunId: [{ validator: numericIdValidator('报表运行ID', false), trigger: 'blur' }],
  deliveryChannel: [{ required: true, message: '请选择发送渠道', trigger: 'change' }],
  recipientSnapshot: [
    { required: true, message: '请输入接收人快照', trigger: 'blur' },
    {
      max: REPORT_SUBSCRIPTION_DELIVERY_RECIPIENT_MAX_LEN,
      message: `接收人快照不能超过 ${REPORT_SUBSCRIPTION_DELIVERY_RECIPIENT_MAX_LEN} 个字符`,
      trigger: 'blur'
    }
  ],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新建发送记录的权限')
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
    ElMessage.warning('缺少公司上下文，无法新建发送记录')
    return
  }
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    await createReportSubscriptionDelivery({
      companyId: companyKey.value,
      subscriptionId: form.subscriptionId.trim(),
      reportRunId: form.reportRunId.trim() || null,
      deliveryChannel: form.deliveryChannel,
      recipientSnapshot: form.recipientSnapshot.trim(),
      reason: form.reason.trim() || null
    })
    ElMessage.success('发送记录已创建')
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 发送 / 完成 / 失败

type ActionMode = 'send' | 'complete' | 'fail'

const ACTION_TITLES: Record<ActionMode, string> = {
  send: '开始发送',
  complete: '完成发送',
  fail: '标记发送失败'
}

const ACTION_CONFIRM_LABELS: Record<ActionMode, string> = {
  send: '确认发送',
  complete: '确认完成',
  fail: '确认失败'
}

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionMode = ref<ActionMode>('send')
const actionRow = ref<ReportSubscriptionDeliveryVO | null>(null)
const actionFormRef = ref<FormInstance>()

const actionForm = reactive({
  errorMessage: '',
  reason: ''
})

function resetActionForm(): void {
  Object.assign(actionForm, {
    errorMessage: '',
    reason: ''
  })
}

const actionRules = computed<FormRules>(() => {
  const base: FormRules = {
    reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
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
  row: ReportSubscriptionDeliveryVO,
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
    ElMessage.warning('缺少公司上下文，无法执行发送记录操作')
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
    if (actionMode.value === 'send') {
      await sendReportSubscriptionDelivery(id, companyId, { reason })
      doneTitle = ACTION_TITLES.send
    } else if (actionMode.value === 'complete') {
      await completeReportSubscriptionDelivery(id, companyId, { reason })
      doneTitle = ACTION_TITLES.complete
    } else {
      await failReportSubscriptionDelivery(id, companyId, {
        errorMessage: actionForm.errorMessage.trim(),
        reason
      })
      doneTitle = ACTION_TITLES.fail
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
  <div class="delivery-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="delivery-page__alert"
      title="当前未解析到公司上下文，无法查询或维护订阅发送记录。请先选择公司后再操作。"
    />

    <el-card shadow="never" class="delivery-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="订阅ID">
          <el-input v-model="query.subscriptionId" placeholder="数字ID" clearable style="width: 110px" />
        </el-form-item>
        <el-form-item label="报表运行ID">
          <el-input v-model="query.reportRunId" placeholder="数字ID" clearable style="width: 110px" />
        </el-form-item>
        <el-form-item label="发送渠道">
          <el-select v-model="query.deliveryChannel" placeholder="全部" clearable style="width: 120px">
            <el-option
              v-for="item in REPORT_SUBSCRIPTION_DELIVERY_CHANNEL_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="发送状态">
          <el-select v-model="query.deliveryStatus" placeholder="全部" clearable style="width: 120px">
            <el-option
              v-for="item in REPORT_SUBSCRIPTION_DELIVERY_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input v-model="query.keyword" placeholder="发送单号等" clearable style="width: 150px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
          <el-button v-if="hasPermission(PERM.add)" type="primary" plain @click="openCreate">
            新建发送记录
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="delivery-page__toolbar">
        <span class="delivery-page__title">订阅发送记录</span>
      </div>
      <el-table v-loading="loading" :data="rows" border empty-text="暂无订阅发送记录">
        <el-table-column label="发送单号" prop="deliveryNo" min-width="180" show-overflow-tooltip />
        <el-table-column label="订阅ID" prop="subscriptionId" width="100" align="center" />
        <el-table-column label="报表运行ID" prop="reportRunId" width="110" align="center" />
        <el-table-column label="发送渠道" width="100" align="center">
          <template #default="{ row }">{{ subscriptionDeliveryChannelLabel(row.deliveryChannel) }}</template>
        </el-table-column>
        <el-table-column label="发送状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="subscriptionDeliveryStatusTagType(row.deliveryStatus)" size="small">
              {{ subscriptionDeliveryStatusLabel(row.deliveryStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="接收人快照" prop="recipientSnapshot" min-width="200" show-overflow-tooltip />
        <el-table-column label="失败原因" prop="errorMessage" min-width="160" show-overflow-tooltip />
        <el-table-column label="发送时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.sentAt) }}</template>
        </el-table-column>
        <el-table-column label="创建时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column
          v-if="
            hasPermission(PERM.query) ||
            hasPermission(PERM.send) ||
            hasPermission(PERM.complete) ||
            hasPermission(PERM.fail)
          "
          label="操作"
          width="180"
          fixed="right"
          align="center"
        >
          <template #default="{ row }">
            <el-button v-if="hasPermission(PERM.query)" link type="primary" @click="openDetail(row)">
              详情
            </el-button>
            <el-button
              v-if="hasPermission(PERM.send) && isDeliverySendable(row.deliveryStatus)"
              link
              type="primary"
              @click="openAction(row, 'send', PERM.send)"
            >
              {{ row.deliveryStatus === 'FAILED' ? '重新发送' : '发送' }}
            </el-button>
            <el-button
              v-if="hasPermission(PERM.complete) && row.deliveryStatus === 'SENDING'"
              link
              type="success"
              @click="openAction(row, 'complete', PERM.complete)"
            >
              完成
            </el-button>
            <el-button
              v-if="hasPermission(PERM.fail) && row.deliveryStatus === 'SENDING'"
              link
              type="danger"
              @click="openAction(row, 'fail', PERM.fail)"
            >
              失败
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="delivery-page__pagination">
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

    <el-drawer v-model="formVisible" title="新建发送记录" size="620px" append-to-body>
      <div class="delivery-page__form">
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="订阅ID" prop="subscriptionId">
            <el-input v-model="form.subscriptionId" maxlength="19" placeholder="数字ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="报表运行ID" prop="reportRunId">
            <el-input
              v-model="form.reportRunId"
              maxlength="19"
              placeholder="选填，数字ID"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item label="发送渠道" prop="deliveryChannel">
            <el-select v-model="form.deliveryChannel" style="width: 180px">
              <el-option
                v-for="item in REPORT_SUBSCRIPTION_DELIVERY_CHANNEL_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="接收人快照" prop="recipientSnapshot">
            <el-input
              v-model="form.recipientSnapshot"
              type="textarea"
              :rows="3"
              :maxlength="REPORT_SUBSCRIPTION_DELIVERY_RECIPIENT_MAX_LEN"
              show-word-limit
              placeholder="必填，接收人快照"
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
        <div class="delivery-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">创 建</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="发送记录详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="发送单号">{{ detail.deliveryNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="发送状态">
              <el-tag :type="subscriptionDeliveryStatusTagType(detail.deliveryStatus)" size="small">
                {{ subscriptionDeliveryStatusLabel(detail.deliveryStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="订阅ID">{{ detail.subscriptionId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="报表运行ID">
              {{ detail.reportRunId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="发送渠道">
              {{ subscriptionDeliveryChannelLabel(detail.deliveryChannel) }}
            </el-descriptions-item>
            <el-descriptions-item label="发送时间">
              {{ formatDateTime(detail.sentAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="失败原因">{{ detail.errorMessage || '—' }}</el-descriptions-item>
            <el-descriptions-item label="接收人快照" :span="2">
              {{ detail.recipientSnapshot || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      :title="ACTION_TITLES[actionMode]"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="delivery-page__tip">
        发送单号：{{ actionRow?.deliveryNo || actionRow?.id || '—' }}。当前状态：{{
          subscriptionDeliveryStatusLabel(actionRow?.deliveryStatus)
        }}。
      </p>
      <el-form ref="actionFormRef" :model="actionForm" :rules="actionRules" label-width="110px">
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
          {{ ACTION_CONFIRM_LABELS[actionMode] }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.delivery-page__alert {
  margin-bottom: 12px;
}

.delivery-page__filter {
  margin-bottom: 12px;
}

.delivery-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.delivery-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.delivery-page__title {
  font-size: 15px;
  font-weight: 600;
}

.delivery-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.delivery-page__form {
  padding: 0 12px;
}

.delivery-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.delivery-page__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
