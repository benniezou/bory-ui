<script setup name="GadMeetingServiceExecution" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'

import {
  acceptMeetingServiceExecution,
  completeMeetingServiceExecution,
  createMeetingServiceExecution,
  getMeetingServiceExecution,
  listMeetingServiceExecutions
} from '@/api/gad/meeting/service-execution'
import {
  MEETING_SERVICE_EXECUTION_ACCEPTANCE_STATUS_OPTIONS,
  MEETING_SERVICE_EXECUTION_DECISION_OPTIONS,
  SERVICE_EXECUTION_CURRENCY_MAX_LEN,
  SERVICE_EXECUTION_REASON_MAX_LEN,
  SERVICE_EXECUTION_RESULT_MAX_LEN,
  canAcceptExecution,
  canCompleteExecution,
  serviceExecutionAcceptanceStatusLabel,
  serviceExecutionAcceptanceStatusTagType,
  type MeetingServiceExecutionVO
} from '@/types/gad/meeting/service-execution'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 会议服务执行页（菜单组件 gad/meeting/service-execution/index）。
 *
 * - 分页查询、详情、新增执行、完成执行、验收（通过/驳回）全端点覆盖；
 * - 新增执行仅允许会议服务申请为 CONFIRMED/PROCESSING，执行单号由后端自动发放（GAD-MSE），不提交 executionNo；
 * - 完成执行要求申请为 PROCESSING 且执行记录尚未完成；完成后可验收；
 * - 验收仅待验收（PENDING）且已完成的记录可操作，验收人不得为执行人；驳回（REJECTED）时已完成申请（COMPLETED）会被后端重开为 PROCESSING 以便返工。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:service-execution:list',
  query: 'gad:meeting:service-execution:query',
  add: 'gad:meeting:service-execution:add',
  complete: 'gad:meeting:service-execution:complete',
  accept: 'gad:meeting:service-execution:accept'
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
const rows = ref<MeetingServiceExecutionVO[]>([])
const total = ref(0)

const query = reactive({
  requestId: '',
  executionNo: '',
  executorId: '',
  acceptanceStatus: '',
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
  const requestId = query.requestId.trim()
  if (requestId !== '' && !isPositiveId(requestId)) {
    ElMessage.warning('服务申请ID必须为正整数')
    return
  }
  const executorId = query.executorId.trim()
  if (executorId !== '' && !isPositiveId(executorId)) {
    ElMessage.warning('执行人ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingServiceExecutions({
      companyId: companyKey.value,
      requestId: requestId || undefined,
      executionNo: query.executionNo.trim() || undefined,
      executorId: executorId || undefined,
      acceptanceStatus: query.acceptanceStatus || undefined,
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
  query.requestId = ''
  query.executionNo = ''
  query.executorId = ''
  query.acceptanceStatus = ''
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
const detail = ref<MeetingServiceExecutionVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingServiceExecutionVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少会议服务执行查看权限')
    return
  }
  detailVisible.value = true
  detail.value = row
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingServiceExecution(row.id, companyKey.value)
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
    const result = await getMeetingServiceExecution(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 新增执行记录

const createVisible = ref(false)
const createSubmitting = ref(false)
const createRef = ref<FormInstance>()

const createForm = reactive({
  requestId: '',
  executorId: '',
  startedAt: ''
})

const createRules: FormRules = {
  requestId: [positiveIdRule('服务申请ID', true)],
  executorId: [positiveIdRule('执行人ID', false)]
}

function openCreateDialog(): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('缺少会议服务执行新增权限')
    return
  }
  createForm.requestId = ''
  createForm.executorId = ''
  createForm.startedAt = ''
  createVisible.value = true
  createRef.value?.clearValidate()
}

function handleCreateVisibleChange(value: boolean): void {
  createVisible.value = value
  if (!value) {
    createRef.value?.clearValidate()
  }
}

async function submitCreate(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await createRef.value?.validate().catch(() => false)
  if (!valid) return
  createSubmitting.value = true
  try {
    const createdId = await createMeetingServiceExecution({
      companyId: companyKey.value,
      requestId: createForm.requestId.trim(),
      executorId: createForm.executorId.trim() || undefined,
      startedAt: createForm.startedAt || undefined
    })
    ElMessage.success(createdId === '' ? '会议服务执行记录已创建' : `会议服务执行记录已创建（ID：${createdId}）`)
    createVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    createSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 完成 / 验收动作

type ExecutionActionType = 'complete' | 'accept'

const actionVisible = ref(false)
const actionType = ref<ExecutionActionType>('complete')
const actionRow = ref<MeetingServiceExecutionVO | null>(null)
const actionSubmitting = ref(false)
const actionRef = ref<FormInstance>()

const actionForm = reactive({
  completedAt: '',
  executionResult: '',
  actualCost: undefined as number | undefined,
  currencyCode: '',
  acceptanceStatus: 'ACCEPTED',
  reason: ''
})

const actionTitle = computed(() => (actionType.value === 'complete' ? '完成会议服务执行' : '验收会议服务执行'))

const actionAlert = computed(() => {
  if (actionType.value === 'complete') {
    return '仅待验收且尚未完成的执行记录可完成；要求对应服务申请处于处理中（PROCESSING），完成后申请进入已完成（COMPLETED）；执行结果必填，完成时间留空默认当前时间。'
  }
  return '仅待验收且已完成的执行记录可验收；验收人不得为执行人；验收驳回（REJECTED）时，已完成（COMPLETED）的服务申请将被重开为处理中（PROCESSING）以便返工。'
})

const actionRules = computed<FormRules>(() => {
  if (actionType.value === 'complete') {
    return {
      executionResult: [
        requiredTrimmedRule('请输入执行结果'),
        { max: SERVICE_EXECUTION_RESULT_MAX_LEN, message: `执行结果不能超过 ${SERVICE_EXECUTION_RESULT_MAX_LEN} 个字符`, trigger: 'blur' }
      ],
      currencyCode: [
        { max: SERVICE_EXECUTION_CURRENCY_MAX_LEN, message: `币种不能超过 ${SERVICE_EXECUTION_CURRENCY_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  return {
    acceptanceStatus: [{ required: true, message: '请选择验收结论', trigger: 'change' }],
    reason: [
      { max: SERVICE_EXECUTION_REASON_MAX_LEN, message: `验收说明不能超过 ${SERVICE_EXECUTION_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
    ]
  }
})

function openCompleteDialog(row: MeetingServiceExecutionVO): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.complete)) {
    ElMessage.warning('缺少会议服务执行完成权限')
    return
  }
  if (!canCompleteExecution(row)) {
    ElMessage.warning('仅待验收且尚未完成的执行记录允许完成')
    return
  }
  actionRow.value = row
  actionType.value = 'complete'
  actionForm.completedAt = ''
  actionForm.executionResult = ''
  actionForm.actualCost = undefined
  actionForm.currencyCode = row.currencyCode ?? ''
  actionForm.acceptanceStatus = 'ACCEPTED'
  actionForm.reason = ''
  actionVisible.value = true
  actionRef.value?.clearValidate()
}

function openAcceptDialog(row: MeetingServiceExecutionVO): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.accept)) {
    ElMessage.warning('缺少会议服务执行验收权限')
    return
  }
  if (!canAcceptExecution(row)) {
    ElMessage.warning('仅待验收且已完成的执行记录允许验收')
    return
  }
  actionRow.value = row
  actionType.value = 'accept'
  actionForm.completedAt = ''
  actionForm.executionResult = ''
  actionForm.actualCost = undefined
  actionForm.currencyCode = ''
  actionForm.acceptanceStatus = 'ACCEPTED'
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
    if (actionType.value === 'complete') {
      await completeMeetingServiceExecution(id, {
        companyId: companyKey.value,
        completedAt: actionForm.completedAt || undefined,
        executionResult: actionForm.executionResult.trim(),
        actualCost: actionForm.actualCost,
        currencyCode: actionForm.currencyCode.trim() || undefined
      })
      ElMessage.success('会议服务执行已完成')
    } else {
      await acceptMeetingServiceExecution(id, {
        companyId: companyKey.value,
        acceptanceStatus: actionForm.acceptanceStatus === 'REJECTED' ? 'REJECTED' : 'ACCEPTED',
        reason: actionForm.reason.trim() || undefined
      })
      ElMessage.success('会议服务执行已验收')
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
  return hasPermission(PERM.query) || hasPermission(PERM.complete) || hasPermission(PERM.accept)
})

function handleRowComplete(row: MeetingServiceExecutionVO): void {
  openCompleteDialog(row)
}

function handleRowAccept(row: MeetingServiceExecutionVO): void {
  openAcceptDialog(row)
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detail.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  createVisible.value = false
  createRef.value?.clearValidate()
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
  <div class="meeting-service-execution-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-service-execution-page__alert"
      title="缺少公司上下文：会议服务执行按公司隔离，请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="meeting-service-execution-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="服务申请ID">
          <el-input
            v-model="query.requestId"
            clearable
            maxlength="19"
            placeholder="服务申请ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="执行单号">
          <el-input
            v-model="query.executionNo"
            clearable
            maxlength="64"
            placeholder="执行单号"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="执行人ID">
          <el-input
            v-model="query.executorId"
            clearable
            maxlength="19"
            placeholder="执行人ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="验收状态">
          <el-select v-model="query.acceptanceStatus" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in MEETING_SERVICE_EXECUTION_ACCEPTANCE_STATUS_OPTIONS"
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
            placeholder="执行单号/执行结果"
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
        <div class="meeting-service-execution-page__toolbar">
          <span class="meeting-service-execution-page__title">会议服务执行</span>
          <div>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              :disabled="companyKey === ''"
              @click="openCreateDialog"
            >
              新增执行
            </el-button>
            <el-button :loading="loading" @click="getList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无会议服务执行记录">
        <el-table-column label="执行单号" prop="executionNo" min-width="170" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.executionNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="服务申请ID" prop="requestId" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.requestId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="执行人ID" prop="executorId" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.executorId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="开始时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.startedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="完成时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.completedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="执行结果" prop="executionResult" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.executionResult || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="验收状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="serviceExecutionAcceptanceStatusTagType(row.acceptanceStatus)" size="small">
              {{ serviceExecutionAcceptanceStatusLabel(row.acceptanceStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="验收人ID" prop="acceptedBy" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.acceptedBy || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="验收时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.acceptedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="实际费用" prop="actualCost" width="110" align="right">
          <template #default="{ row }">
            {{ row.actualCost ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种" prop="currencyCode" width="80">
          <template #default="{ row }">
            {{ row.currencyCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column v-if="canShowActionColumn" label="操作" width="230" fixed="right">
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
              v-if="hasPermission(PERM.complete) && canCompleteExecution(row)"
              link
              type="success"
              size="small"
              @click="handleRowComplete(row)"
            >
              完成执行
            </el-button>
            <el-button
              v-if="hasPermission(PERM.accept) && canAcceptExecution(row)"
              link
              type="warning"
              size="small"
              @click="handleRowAccept(row)"
            >
              验收
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-service-execution-page__pagination">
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
      title="会议服务执行详情"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-service-execution-detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="执行记录ID">
              {{ detail.id || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="执行单号">
              {{ detail.executionNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="服务申请ID">
              {{ detail.requestId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="执行人ID">
              {{ detail.executorId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="开始时间">
              {{ formatDateTime(detail.startedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="完成时间">
              {{ formatDateTime(detail.completedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="验收状态">
              <el-tag :type="serviceExecutionAcceptanceStatusTagType(detail.acceptanceStatus)" size="small">
                {{ serviceExecutionAcceptanceStatusLabel(detail.acceptanceStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="验收人ID">
              {{ detail.acceptedBy || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="验收时间">
              {{ formatDateTime(detail.acceptedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="实际费用">
              {{ detail.actualCost ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="币种">
              {{ detail.currencyCode || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="执行结果" :span="2">
              <span class="meeting-service-execution-detail__text">{{ detail.executionResult || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else :image-size="72" description="暂无详情数据" />
      </div>
      <template #footer>
        <div class="meeting-service-execution-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 新增执行记录对话框 -->
    <el-dialog
      :model-value="createVisible"
      title="新增会议服务执行记录"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleCreateVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-service-execution-create__tip"
        title="仅已确认（CONFIRMED）或处理中（PROCESSING）的服务申请允许创建执行记录；执行单号由系统自动发放；执行人留空默认当前操作人；创建后服务申请进入处理中（PROCESSING）。"
      />
      <el-form ref="createRef" :model="createForm" :rules="createRules" label-width="110px">
        <el-form-item label="服务申请ID" prop="requestId">
          <el-input v-model="createForm.requestId" maxlength="19" placeholder="必填，会议服务申请ID" />
        </el-form-item>
        <el-form-item label="执行人ID" prop="executorId">
          <el-input
            v-model="createForm.executorId"
            maxlength="19"
            clearable
            placeholder="可选，留空默认当前操作人"
          />
        </el-form-item>
        <el-form-item label="开始时间" prop="startedAt">
          <el-date-picker
            v-model="createForm.startedAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            placeholder="可选，留空默认当前时间"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-service-execution-create__footer">
          <el-button :disabled="createSubmitting" @click="handleCreateVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="createSubmitting" @click="submitCreate">确 定</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 完成 / 验收动作对话框 -->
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
        class="meeting-service-execution-action__tip"
        :title="actionAlert"
      />
      <el-form ref="actionRef" :model="actionForm" :rules="actionRules" label-width="120px">
        <el-form-item v-if="actionRow" label="执行记录">
          <span>
            {{ actionRow.executionNo || actionRow.id }}（{{ serviceExecutionAcceptanceStatusLabel(actionRow.acceptanceStatus) }}）
          </span>
        </el-form-item>
        <template v-if="actionType === 'complete'">
          <el-form-item label="完成时间" prop="completedAt">
            <el-date-picker
              v-model="actionForm.completedAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              format="YYYY-MM-DD HH:mm:ss"
              placeholder="可选，留空默认当前时间"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="执行结果" prop="executionResult">
            <el-input
              v-model="actionForm.executionResult"
              type="textarea"
              :rows="4"
              :maxlength="SERVICE_EXECUTION_RESULT_MAX_LEN"
              show-word-limit
              placeholder="必填，请输入执行结果"
            />
          </el-form-item>
          <el-form-item label="实际费用" prop="actualCost">
            <el-input-number
              v-model="actionForm.actualCost"
              :min="0"
              :precision="2"
              :controls="false"
              placeholder="可选，>= 0"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="actionForm.currencyCode" maxlength="8" placeholder="可选，如 CNY" />
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item label="验收结论" prop="acceptanceStatus">
            <el-radio-group v-model="actionForm.acceptanceStatus">
              <el-radio
                v-for="item in MEETING_SERVICE_EXECUTION_DECISION_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="验收说明" prop="reason">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              :maxlength="SERVICE_EXECUTION_REASON_MAX_LEN"
              show-word-limit
              :placeholder="actionForm.acceptanceStatus === 'REJECTED' ? '可选，建议填写驳回说明' : '可选，验收说明'"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <div class="meeting-service-execution-action__footer">
          <el-button :disabled="actionSubmitting" @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确 定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-service-execution-page__alert {
  margin-bottom: 12px;
}

.meeting-service-execution-page__filter {
  margin-bottom: 12px;
}

.meeting-service-execution-page__filter :deep(.el-form-item) {
  margin-bottom: 12px;
  margin-right: 12px;
}

.meeting-service-execution-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-service-execution-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-service-execution-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-service-execution-detail__text {
  white-space: pre-wrap;
  word-break: break-word;
}

.meeting-service-execution-detail__footer,
.meeting-service-execution-create__footer,
.meeting-service-execution-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-service-execution-create__tip,
.meeting-service-execution-action__tip {
  margin-bottom: 12px;
}
</style>
