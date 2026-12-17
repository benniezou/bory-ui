<script setup name="GadMeetingException" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'

import {
  assignMeetingException,
  createMeetingException,
  getMeetingException,
  listMeetingExceptions,
  resolveMeetingException,
  updateMeetingException,
  verifyMeetingException
} from '@/api/gad/meeting/exception'
import {
  MEETING_EXCEPTION_DESCRIPTION_MAX_LEN,
  MEETING_EXCEPTION_REASON_MAX_LEN,
  MEETING_EXCEPTION_RESOLUTION_MAX_LEN,
  MEETING_EXCEPTION_SEVERITY_OPTIONS,
  MEETING_EXCEPTION_STATUS_OPTIONS,
  MEETING_EXCEPTION_TYPE_OPTIONS,
  canAssignException,
  canResolveException,
  canVerifyException,
  isExceptionEditable,
  meetingExceptionSeverityLabel,
  meetingExceptionSeverityTagType,
  meetingExceptionStatusLabel,
  meetingExceptionStatusTagType,
  meetingExceptionTypeLabel,
  type MeetingExceptionVO
} from '@/types/gad/meeting/exception'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 会议现场异常页（菜单组件 gad/meeting/exception/index）。
 *
 * - 分页查询、详情查看、新增、编辑、指派、解决、复核关闭全动作覆盖；
 * - 状态机：OPEN →(assign) PROCESSING →(resolve) RESOLVED →(verify) CLOSED；
 * - 仅 OPEN/PROCESSING 可编辑与指派；仅 PROCESSING 可解决；仅 RESOLVED 可复核关闭（复核人不得为解决人）；
 * - 异常编号由后端自动发号，页面不提供手工输入。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:exception:list',
  query: 'gad:meeting:exception:query',
  add: 'gad:meeting:exception:add',
  edit: 'gad:meeting:exception:edit',
  assign: 'gad:meeting:exception:assign',
  resolve: 'gad:meeting:exception:resolve',
  verify: 'gad:meeting:exception:verify'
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

function toDateTimeValue(value?: string | null): string {
  if (!value) return ''
  const text = value.trim()
  if (text === '') return ''
  return text.replace('T', ' ').slice(0, 19)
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
const rows = ref<MeetingExceptionVO[]>([])
const total = ref(0)

const query = reactive({
  meetingId: '',
  status: '',
  severity: '',
  exceptionType: '',
  assignedTo: '',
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
  const assignedTo = query.assignedTo.trim()
  if (meetingId !== '' && !isPositiveId(meetingId)) {
    ElMessage.warning('会议ID必须为正整数')
    return
  }
  if (assignedTo !== '' && !isPositiveId(assignedTo)) {
    ElMessage.warning('处理责任人ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingExceptions({
      companyId: companyKey.value,
      meetingId: meetingId || undefined,
      status: query.status || undefined,
      severity: query.severity || undefined,
      exceptionType: query.exceptionType || undefined,
      assignedTo: assignedTo || undefined,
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
  query.status = ''
  query.severity = ''
  query.exceptionType = ''
  query.assignedTo = ''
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
const detail = ref<MeetingExceptionVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingExceptionVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少会议现场异常查看权限')
    return
  }
  detailVisible.value = true
  detail.value = row
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingException(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 新增 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

interface ExceptionFormModel {
  meetingId: string
  exceptionType: string
  severity: string
  description: string
  occurredAt: string
  reportedBy: string
  assignedTo: string
}

const form = reactive<ExceptionFormModel>({
  meetingId: '',
  exceptionType: '',
  severity: 'MEDIUM',
  description: '',
  occurredAt: '',
  reportedBy: '',
  assignedTo: ''
})

const isEdit = computed(() => formMode.value === 'edit')

const formRules: FormRules = {
  meetingId: [positiveIdRule('会议ID', true)],
  exceptionType: [
    { required: true, message: '请选择异常类型', trigger: 'change' },
    requiredTrimmedRule('请选择异常类型')
  ],
  severity: [{ required: true, message: '请选择严重程度', trigger: 'change' }],
  description: [
    requiredTrimmedRule('请输入异常描述'),
    { max: MEETING_EXCEPTION_DESCRIPTION_MAX_LEN, message: `异常描述不能超过 ${MEETING_EXCEPTION_DESCRIPTION_MAX_LEN} 个字符`, trigger: 'blur' }
  ],
  reportedBy: [positiveIdRule('报告人ID', false)],
  assignedTo: [positiveIdRule('处理责任人ID', false)]
}

function resetForm(): void {
  Object.assign(form, {
    meetingId: '',
    exceptionType: '',
    severity: 'MEDIUM',
    description: '',
    occurredAt: '',
    reportedBy: '',
    assignedTo: ''
  })
}

function openCreateForm(): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('缺少会议现场异常新增权限')
    return
  }
  resetForm()
  formMode.value = 'create'
  editingId.value = ''
  formVisible.value = true
  formRef.value?.clearValidate()
}

function openEditForm(row: MeetingExceptionVO): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('缺少会议现场异常编辑权限')
    return
  }
  if (!isExceptionEditable(row.status)) {
    ElMessage.warning('仅待处理或处理中的会议现场异常允许编辑')
    return
  }
  Object.assign(form, {
    meetingId: row.meetingId ?? '',
    exceptionType: row.exceptionType ?? '',
    severity: row.severity ?? 'MEDIUM',
    description: row.description ?? '',
    occurredAt: toDateTimeValue(row.occurredAt),
    reportedBy: '',
    assignedTo: ''
  })
  formMode.value = 'edit'
  editingId.value = row.id
  formVisible.value = true
  formRef.value?.clearValidate()
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    editingId.value = ''
    formRef.value?.clearValidate()
  }
}

async function submitForm(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  formSubmitting.value = true
  try {
    if (isEdit.value) {
      if (editingId.value === '') {
        throw new Error('缺少待编辑的会议现场异常ID')
      }
      await updateMeetingException(editingId.value, {
        companyId: companyKey.value,
        meetingId: form.meetingId.trim(),
        exceptionType: form.exceptionType,
        severity: form.severity,
        description: form.description,
        occurredAt: form.occurredAt.trim() || undefined
      })
      ElMessage.success('会议现场异常已更新')
    } else {
      await createMeetingException({
        companyId: companyKey.value,
        meetingId: form.meetingId.trim(),
        exceptionType: form.exceptionType,
        severity: form.severity,
        description: form.description,
        occurredAt: form.occurredAt.trim() || undefined,
        reportedBy: form.reportedBy.trim() || undefined,
        assignedTo: form.assignedTo.trim() || undefined
      })
      ElMessage.success('会议现场异常已新增')
    }
    formVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 动作（指派 / 解决 / 复核关闭）

type ExceptionActionType = 'assign' | 'resolve' | 'verify'

const actionVisible = ref(false)
const actionType = ref<ExceptionActionType>('assign')
const actionRow = ref<MeetingExceptionVO | null>(null)
const actionSubmitting = ref(false)
const actionRef = ref<FormInstance>()

const actionForm = reactive({
  assignedTo: '',
  resolution: '',
  reason: ''
})

const actionTitle = computed(() => {
  if (actionType.value === 'assign') return '指派处理责任人'
  if (actionType.value === 'resolve') return '填写解决结果'
  return '复核关闭'
})

const actionRules = computed<FormRules>(() => {
  if (actionType.value === 'assign') {
    return {
      assignedTo: [positiveIdRule('处理责任人ID', true)],
      reason: [
        { max: MEETING_EXCEPTION_REASON_MAX_LEN, message: `指派说明不能超过 ${MEETING_EXCEPTION_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  if (actionType.value === 'resolve') {
    return {
      resolution: [
        requiredTrimmedRule('请输入处理结果'),
        { max: MEETING_EXCEPTION_RESOLUTION_MAX_LEN, message: `处理结果不能超过 ${MEETING_EXCEPTION_RESOLUTION_MAX_LEN} 个字符`, trigger: 'blur' }
      ],
      reason: [
        { max: MEETING_EXCEPTION_REASON_MAX_LEN, message: `说明不能超过 ${MEETING_EXCEPTION_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  return {
    reason: [
      { max: MEETING_EXCEPTION_REASON_MAX_LEN, message: `复核说明不能超过 ${MEETING_EXCEPTION_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
    ]
  }
})

function openAction(row: MeetingExceptionVO, type: ExceptionActionType): void {
  if (companyKey.value === '') return
  if (type === 'assign' && !hasPermission(PERM.assign)) {
    ElMessage.warning('缺少会议现场异常指派权限')
    return
  }
  if (type === 'resolve' && !hasPermission(PERM.resolve)) {
    ElMessage.warning('缺少会议现场异常解决权限')
    return
  }
  if (type === 'verify' && !hasPermission(PERM.verify)) {
    ElMessage.warning('缺少会议现场异常复核权限')
    return
  }
  actionRow.value = row
  actionType.value = type
  Object.assign(actionForm, {
    assignedTo: row.assignedTo ?? '',
    resolution: '',
    reason: ''
  })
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
    const reason = actionForm.reason.trim() || undefined
    if (actionType.value === 'assign') {
      await assignMeetingException(id, {
        companyId: companyKey.value,
        assignedTo: actionForm.assignedTo.trim(),
        reason
      })
      ElMessage.success('指派成功')
    } else if (actionType.value === 'resolve') {
      await resolveMeetingException(id, {
        companyId: companyKey.value,
        resolution: actionForm.resolution,
        reason
      })
      ElMessage.success('异常已解决')
    } else {
      await verifyMeetingException(id, {
        companyId: companyKey.value,
        reason
      })
      ElMessage.success('复核关闭成功')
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

async function refreshDetail(id: string): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingException(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

const canShowActionColumn = computed(() => {
  return (
    hasPermission(PERM.query) ||
    hasPermission(PERM.edit) ||
    hasPermission(PERM.assign) ||
    hasPermission(PERM.resolve) ||
    hasPermission(PERM.verify)
  )
})

function handleRowEdit(row: MeetingExceptionVO): void {
  openEditForm(row)
}

function handleRowAssign(row: MeetingExceptionVO): void {
  openAction(row, 'assign')
}

function handleRowResolve(row: MeetingExceptionVO): void {
  openAction(row, 'resolve')
}

function handleRowVerify(row: MeetingExceptionVO): void {
  openAction(row, 'verify')
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detail.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  formVisible.value = false
  editingId.value = ''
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
  <div class="meeting-exception-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-exception-page__alert"
      title="缺少公司上下文：会议现场异常按公司隔离，请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="meeting-exception-page__filter">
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
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 180px">
            <el-option
              v-for="item in MEETING_EXCEPTION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="严重程度">
          <el-select v-model="query.severity" clearable placeholder="全部" style="width: 170px">
            <el-option
              v-for="item in MEETING_EXCEPTION_SEVERITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="异常类型">
          <el-select v-model="query.exceptionType" clearable placeholder="全部" style="width: 190px">
            <el-option
              v-for="item in MEETING_EXCEPTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="处理责任人">
          <el-input
            v-model="query.assignedTo"
            clearable
            maxlength="19"
            placeholder="责任人ID"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="100"
            placeholder="异常编号/异常描述"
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
        <div class="meeting-exception-page__toolbar">
          <span class="meeting-exception-page__title">会议现场异常</span>
          <div>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              :disabled="companyKey === ''"
              @click="openCreateForm"
            >
              新增异常
            </el-button>
            <el-button :loading="loading" @click="getList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无会议现场异常">
        <el-table-column label="异常编号" prop="exceptionNo" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.exceptionNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="会议ID" prop="meetingId" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.meetingId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="异常类型" min-width="110">
          <template #default="{ row }">
            {{ meetingExceptionTypeLabel(row.exceptionType) }}
          </template>
        </el-table-column>
        <el-table-column label="严重程度" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="meetingExceptionSeverityTagType(row.severity)" size="small">
              {{ meetingExceptionSeverityLabel(row.severity) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常描述" prop="description" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.description || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="meetingExceptionStatusTagType(row.status)" size="small">
              {{ meetingExceptionStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="发生时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.occurredAt) }}
          </template>
        </el-table-column>
        <el-table-column label="报告人ID" prop="reportedBy" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.reportedBy || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="处理责任人ID" prop="assignedTo" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.assignedTo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column v-if="canShowActionColumn" label="操作" width="300" fixed="right">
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
              v-if="hasPermission(PERM.edit) && isExceptionEditable(row.status)"
              link
              type="primary"
              size="small"
              @click="handleRowEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.assign) && canAssignException(row.status)"
              link
              type="warning"
              size="small"
              @click="handleRowAssign(row)"
            >
              指派
            </el-button>
            <el-button
              v-if="hasPermission(PERM.resolve) && canResolveException(row.status)"
              link
              type="success"
              size="small"
              @click="handleRowResolve(row)"
            >
              解决
            </el-button>
            <el-button
              v-if="hasPermission(PERM.verify) && canVerifyException(row.status)"
              link
              type="success"
              size="small"
              @click="handleRowVerify(row)"
            >
              复核关闭
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-exception-page__pagination">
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
      title="会议现场异常详情"
      size="720px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-exception-detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="异常编号">
              {{ detail.exceptionNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="meetingExceptionStatusTagType(detail.status)" size="small">
                {{ meetingExceptionStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="会议ID">
              {{ detail.meetingId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="异常类型">
              {{ meetingExceptionTypeLabel(detail.exceptionType) }}
            </el-descriptions-item>
            <el-descriptions-item label="严重程度">
              <el-tag :type="meetingExceptionSeverityTagType(detail.severity)" size="small">
                {{ meetingExceptionSeverityLabel(detail.severity) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="发生时间">
              {{ formatDateTime(detail.occurredAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="报告人ID">
              {{ detail.reportedBy || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="处理责任人ID">
              {{ detail.assignedTo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="公司ID">
              {{ detail.companyId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="异常描述" :span="2">
              <span class="meeting-exception-detail__text">{{ detail.description || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="处理结果" :span="2">
              <span class="meeting-exception-detail__text">{{ detail.resolution || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="解决人ID">
              {{ detail.resolvedBy || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="解决时间">
              {{ formatDateTime(detail.resolvedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="复核人ID">
              {{ detail.verifiedBy || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="复核时间">
              {{ formatDateTime(detail.verifiedAt) }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else :image-size="72" description="暂无详情数据" />
      </div>
      <template #footer>
        <div class="meeting-exception-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 新增 / 编辑抽屉 -->
    <el-drawer
      :model-value="formVisible"
      :title="isEdit ? '编辑会议现场异常' : '新增会议现场异常'"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="120px">
        <el-alert
          v-if="isEdit"
          type="info"
          :closable="false"
          show-icon
          class="meeting-exception-form__tip"
          title="编辑时不允许变更所属会议；报告人与处理责任人仅在新增时生效，后续请通过“指派”调整处理责任人。"
        />
        <el-form-item label="会议ID" prop="meetingId">
          <el-input
            v-model="form.meetingId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="请输入正式会议ID"
          />
        </el-form-item>
        <el-form-item label="异常类型" prop="exceptionType">
          <el-select v-model="form.exceptionType" placeholder="请选择异常类型" style="width: 100%">
            <el-option
              v-for="item in MEETING_EXCEPTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="严重程度" prop="severity">
          <el-select v-model="form.severity" placeholder="请选择严重程度" style="width: 100%">
            <el-option
              v-for="item in MEETING_EXCEPTION_SEVERITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="异常描述" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="4"
            :maxlength="MEETING_EXCEPTION_DESCRIPTION_MAX_LEN"
            show-word-limit
            placeholder="请输入异常描述"
          />
        </el-form-item>
        <el-form-item label="发生时间" prop="occurredAt">
          <el-date-picker
            v-model="form.occurredAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            clearable
            placeholder="留空默认当前时间"
            style="width: 100%"
          />
        </el-form-item>
        <template v-if="!isEdit">
          <el-form-item label="报告人ID" prop="reportedBy">
            <el-input
              v-model="form.reportedBy"
              maxlength="19"
              clearable
              placeholder="留空默认当前操作人"
            />
          </el-form-item>
          <el-form-item label="处理责任人ID" prop="assignedTo">
            <el-input
              v-model="form.assignedTo"
              maxlength="19"
              clearable
              placeholder="可选，后续亦可通过指派调整"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <div class="meeting-exception-form__footer">
          <el-button :disabled="formSubmitting" @click="handleFormVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">确 定</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 动作对话框（指派 / 解决 / 复核关闭） -->
    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-alert
        v-if="actionRow"
        type="info"
        :closable="false"
        show-icon
        class="meeting-exception-action__tip"
        :title="`异常编号：${actionRow.exceptionNo || actionRow.id}，当前状态：${meetingExceptionStatusLabel(actionRow.status)}`"
      />
      <el-form ref="actionRef" :model="actionForm" :rules="actionRules" label-width="120px">
        <el-form-item v-if="actionType === 'assign'" label="处理责任人ID" prop="assignedTo">
          <el-input v-model="actionForm.assignedTo" maxlength="19" placeholder="请输入处理责任人ID" />
        </el-form-item>
        <el-form-item v-if="actionType === 'resolve'" label="处理结果" prop="resolution">
          <el-input
            v-model="actionForm.resolution"
            type="textarea"
            :rows="4"
            :maxlength="MEETING_EXCEPTION_RESOLUTION_MAX_LEN"
            show-word-limit
            placeholder="请输入处理结果"
          />
        </el-form-item>
        <el-form-item :label="actionType === 'assign' ? '指派说明' : actionType === 'resolve' ? '说明' : '复核说明'" prop="reason">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="3"
            :maxlength="MEETING_EXCEPTION_REASON_MAX_LEN"
            show-word-limit
            :placeholder="actionType === 'verify' ? '可选；复核人不得为解决人' : '可选'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-exception-action__footer">
          <el-button :disabled="actionSubmitting" @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确 定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-exception-page__alert {
  margin-bottom: 12px;
}

.meeting-exception-page__filter {
  margin-bottom: 12px;
}

.meeting-exception-page__filter :deep(.el-form-item) {
  margin-bottom: 12px;
  margin-right: 12px;
}

.meeting-exception-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-exception-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-exception-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-exception-detail__text {
  white-space: pre-wrap;
  word-break: break-word;
}

.meeting-exception-detail__footer,
.meeting-exception-form__footer,
.meeting-exception-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-exception-form__tip,
.meeting-exception-action__tip {
  margin-bottom: 12px;
}
</style>
