<script setup name="GadReportSubscription" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeReportSubscriptionStatus,
  createReportSubscription,
  getReportSubscription,
  listReportSubscriptions,
  updateReportSubscription
} from '@/api/gad/report/subscribe-subscription'
import {
  REPORT_DELIVERY_CHANNEL_OPTIONS,
  REPORT_SUBSCRIPTION_EXPORT_FORMAT_OPTIONS,
  REPORT_SUBSCRIPTION_SCHEDULE_TYPE_OPTIONS,
  REPORT_SUBSCRIPTION_STATUS_OPTIONS,
  allowedSubscriptionTargets,
  isSubscriptionEditable,
  subscriptionChannelLabel,
  subscriptionExportFormatLabel,
  subscriptionScheduleTypeLabel,
  subscriptionStatusLabel,
  subscriptionStatusTagType,
  type ReportDeliveryChannel,
  type ReportSubscriptionScheduleType,
  type ReportSubscriptionStatus,
  type ReportSubscriptionVO
} from '@/types/gad/report/subscribe-subscription'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-11 报表中心 - 报表订阅页面（菜单组件 gad/report/subscribe/subscription/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:subscription:list',
  query: 'gad:report:subscription:query',
  add: 'gad:report:subscription:add',
  edit: 'gad:report:subscription:edit',
  status: 'gad:report:subscription:status'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ReportSubscriptionVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  reportId: '',
  scheduleType: '',
  subscriptionStatus: '',
  deliveryChannel: '',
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
    const result = await listReportSubscriptions({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportId: reportId || undefined,
      scheduleType: query.scheduleType || undefined,
      subscriptionStatus: query.subscriptionStatus || undefined,
      deliveryChannel: query.deliveryChannel || undefined,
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
  query.subscriptionStatus = ''
  query.deliveryChannel = ''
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
const detail = ref<ReportSubscriptionVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ReportSubscriptionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看报表订阅详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查看报表订阅详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getReportSubscription(row.id, companyKey.value)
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

interface SubscriptionFormModel {
  reportId: string
  subscriptionName: string
  scheduleType: ReportSubscriptionScheduleType
  deliveryChannel: ReportDeliveryChannel
  exportFormat: string
  parameterConfig: string
  nextDeliveryAt: string
  reason: string
}

const formVisible = ref(false)
const formMode = ref<FormMode>('create')
const formSubmitting = ref(false)
const editingRow = ref<ReportSubscriptionVO | null>(null)
const formRef = ref<FormInstance>()

const form = reactive<SubscriptionFormModel>({
  reportId: '',
  subscriptionName: '',
  scheduleType: 'DAILY',
  deliveryChannel: 'IN_APP',
  exportFormat: '',
  parameterConfig: '',
  nextDeliveryAt: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    reportId: '',
    subscriptionName: '',
    scheduleType: 'DAILY',
    deliveryChannel: 'IN_APP',
    exportFormat: '',
    parameterConfig: '',
    nextDeliveryAt: '',
    reason: ''
  })
}

const rules: FormRules = {
  reportId: [{ validator: numericIdValidator('报表ID', true), trigger: 'blur' }],
  subscriptionName: [{ max: 128, message: '订阅名称不能超过 128 个字符', trigger: 'blur' }],
  scheduleType: [{ required: true, message: '请选择订阅频率', trigger: 'change' }],
  deliveryChannel: [{ required: true, message: '请选择发送渠道', trigger: 'change' }],
  exportFormat: [{ required: false, trigger: 'change' }],
  parameterConfig: [{ validator: jsonValidator('参数配置'), trigger: 'blur' }],
  nextDeliveryAt: [{ required: false, trigger: 'change' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新建报表订阅的权限')
    return
  }
  formMode.value = 'create'
  editingRow.value = null
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: ReportSubscriptionVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑报表订阅的权限')
    return
  }
  if (!isSubscriptionEditable(row.subscriptionStatus)) {
    ElMessage.warning('仅生效或暂停状态的订阅可以编辑')
    return
  }
  formMode.value = 'edit'
  editingRow.value = row
  Object.assign(form, {
    reportId: row.reportId ?? '',
    subscriptionName: row.subscriptionName ?? '',
    scheduleType: (row.scheduleType as ReportSubscriptionScheduleType | null) ?? 'DAILY',
    deliveryChannel: (row.deliveryChannel as ReportDeliveryChannel | null) ?? 'IN_APP',
    exportFormat: row.exportFormat ?? '',
    parameterConfig: row.parameterConfig ?? '',
    nextDeliveryAt: row.nextDeliveryAt ?? '',
    reason: ''
  })
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存报表订阅')
    return
  }
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      reportId: form.reportId.trim(),
      subscriptionName: form.subscriptionName.trim() || null,
      scheduleType: form.scheduleType,
      deliveryChannel: form.deliveryChannel,
      exportFormat: form.exportFormat || null,
      parameterConfig: form.parameterConfig.trim() || null,
      nextDeliveryAt: form.nextDeliveryAt.trim() || null,
      reason: form.reason.trim() || null
    }
    if (formMode.value === 'create') {
      await createReportSubscription(payload)
      ElMessage.success('报表订阅已创建')
    } else if (editingRow.value) {
      await updateReportSubscription(editingRow.value.id, payload)
      ElMessage.success('报表订阅已更新')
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
const statusRow = ref<ReportSubscriptionVO | null>(null)
const statusSubmitting = ref(false)
const statusForm = reactive({
  status: '' as ReportSubscriptionStatus | '',
  reason: ''
})

const statusTargets = computed<ReportSubscriptionStatus[]>(() =>
  allowedSubscriptionTargets(statusRow.value?.subscriptionStatus)
)

function statusOptionLabel(value: ReportSubscriptionStatus): string {
  const matched = REPORT_SUBSCRIPTION_STATUS_OPTIONS.find(
    (option: { value: ReportSubscriptionStatus; label: string }) => option.value === value
  )
  return matched ? matched.label : value
}

function openStatus(row: ReportSubscriptionVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更报表订阅状态的权限')
    return
  }
  const targets = allowedSubscriptionTargets(row.subscriptionStatus)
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
    ElMessage.warning('缺少公司信息，无法变更报表订阅状态')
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
    await changeReportSubscriptionStatus(statusRow.value.id, companyKey.value, {
      status: statusForm.status,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('报表订阅状态已更新')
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
  <div class="subscription-page app-container">

    <el-card shadow="never" class="subscription-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="报表ID">
          <el-input v-model="query.reportId" placeholder="数字ID" clearable style="width: 110px" />
        </el-form-item>
        <el-form-item label="订阅频率">
          <el-select v-model="query.scheduleType" placeholder="全部" clearable style="width: 120px">
            <el-option
              v-for="item in REPORT_SUBSCRIPTION_SCHEDULE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="订阅状态">
          <el-select
            v-model="query.subscriptionStatus"
            placeholder="全部"
            clearable
            style="width: 120px"
          >
            <el-option
              v-for="item in REPORT_SUBSCRIPTION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="发送渠道">
          <el-select v-model="query.deliveryChannel" placeholder="全部" clearable style="width: 120px">
            <el-option
              v-for="item in REPORT_DELIVERY_CHANNEL_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            placeholder="订阅编号/名称"
            clearable
            style="width: 170px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
          <el-button v-if="hasPermission(PERM.add)" type="primary" plain @click="openCreate">
            新建订阅
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="subscription-page__toolbar">
        <span class="subscription-page__title">报表订阅</span>
      </div>
      <el-table v-loading="loading" :data="rows" border empty-text="暂无报表订阅">
        <el-table-column label="订阅编号" prop="subscriptionNo" min-width="180" show-overflow-tooltip />
        <el-table-column label="报表ID" prop="reportId" width="100" align="center" />
        <el-table-column label="订阅用户" prop="subscriberUserId" width="110" align="center"><template #default="{ row }"><GadRefLabel kind="user" :value="row.subscriberUserId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="订阅名称" prop="subscriptionName" min-width="160" show-overflow-tooltip />
        <el-table-column label="订阅频率" width="100" align="center">
          <template #default="{ row }">{{ subscriptionScheduleTypeLabel(row.scheduleType) }}</template>
        </el-table-column>
        <el-table-column label="发送渠道" width="100" align="center">
          <template #default="{ row }">{{ subscriptionChannelLabel(row.deliveryChannel) }}</template>
        </el-table-column>
        <el-table-column label="导出格式" width="110" align="center">
          <template #default="{ row }">{{ subscriptionExportFormatLabel(row.exportFormat) }}</template>
        </el-table-column>
        <el-table-column label="订阅状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="subscriptionStatusTagType(row.subscriptionStatus)" size="small">
              {{ subscriptionStatusLabel(row.subscriptionStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="下次发送时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.nextDeliveryAt) }}</template>
        </el-table-column>
        <el-table-column label="上次发送时间" width="165" align="center">
          <template #default="{ row }">{{ formatDateTime(row.lastDeliveryAt) }}</template>
        </el-table-column>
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
              v-if="hasPermission(PERM.edit) && isSubscriptionEditable(row.subscriptionStatus)"
              link
              type="primary"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.status) &&
                allowedSubscriptionTargets(row.subscriptionStatus).length > 0
              "
              link
              type="warning"
              @click="openStatus(row)"
            >
              变更状态
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="subscription-page__pagination">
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
      :title="formMode === 'create' ? '新建报表订阅' : '编辑报表订阅'"
      size="620px"
      append-to-body
    >
      <div class="subscription-page__form">
        <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
          <el-form-item label="报表ID" prop="reportId">
            <el-input v-model="form.reportId" maxlength="19" placeholder="数字ID" style="width: 240px" />
          </el-form-item>
          <el-form-item label="订阅名称" prop="subscriptionName">
            <el-input
              v-model="form.subscriptionName"
              maxlength="128"
              placeholder="选填，最多 128 字符"
            />
          </el-form-item>
          <el-form-item label="订阅频率" prop="scheduleType">
            <el-select v-model="form.scheduleType" style="width: 180px">
              <el-option
                v-for="item in REPORT_SUBSCRIPTION_SCHEDULE_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="发送渠道" prop="deliveryChannel">
            <el-select v-model="form.deliveryChannel" style="width: 180px">
              <el-option
                v-for="item in REPORT_DELIVERY_CHANNEL_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="导出格式" prop="exportFormat">
            <el-select v-model="form.exportFormat" placeholder="选填" clearable style="width: 180px">
              <el-option
                v-for="item in REPORT_SUBSCRIPTION_EXPORT_FORMAT_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="下次发送时间" prop="nextDeliveryAt">
            <el-date-picker
              v-model="form.nextDeliveryAt"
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
        <div class="subscription-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'create' ? '创 建' : '保 存' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="报表订阅详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="订阅编号">
              {{ detail.subscriptionNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="订阅状态">
              <el-tag :type="subscriptionStatusTagType(detail.subscriptionStatus)" size="small">
                {{ subscriptionStatusLabel(detail.subscriptionStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="报表ID">{{ detail.reportId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="订阅用户">
              <GadRefLabel kind="user" :value="detail.subscriberUserId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="订阅名称">
              {{ detail.subscriptionName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="订阅频率">
              {{ subscriptionScheduleTypeLabel(detail.scheduleType) }}
            </el-descriptions-item>
            <el-descriptions-item label="发送渠道">
              {{ subscriptionChannelLabel(detail.deliveryChannel) }}
            </el-descriptions-item>
            <el-descriptions-item label="导出格式">
              {{ subscriptionExportFormatLabel(detail.exportFormat) }}
            </el-descriptions-item>
            <el-descriptions-item label="下次发送时间">
              {{ formatDateTime(detail.nextDeliveryAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="上次发送时间">
              {{ formatDateTime(detail.lastDeliveryAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
          </el-descriptions>
          <div class="subscription-page__section">
            <div class="subscription-page__section-title">参数配置</div>
            <pre class="subscription-page__json">{{ prettyJson(detail.parameterConfig) }}</pre>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="statusVisible"
      title="变更报表订阅状态"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="subscription-page__tip">
        订阅编号：{{ statusRow?.subscriptionNo || '—' }}。当前状态：{{
          subscriptionStatusLabel(statusRow?.subscriptionStatus)
        }}；取消后不可恢复。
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
.subscription-page__alert {
  margin-bottom: 12px;
}

.subscription-page__filter {
  margin-bottom: 12px;
}

.subscription-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.subscription-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.subscription-page__title {
  font-size: 15px;
  font-weight: 600;
}

.subscription-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.subscription-page__form {
  padding: 0 12px;
}

.subscription-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.subscription-page__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.subscription-page__section {
  margin-top: 12px;
}

.subscription-page__section-title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
}

.subscription-page__json {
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
