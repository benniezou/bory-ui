<script setup name="GadExpenseException" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  closeExpenseException,
  createExpenseException,
  getExpenseException,
  handleExpenseException,
  listExpenseExceptions,
  resolveExpenseException
} from '@/api/gad/expense/finance/exception'
import {
  EXCEPTION_BUSINESS_TYPE_OPTIONS,
  EXCEPTION_RESOLVE_TARGET_OPTIONS,
  EXCEPTION_SEVERITY_OPTIONS,
  EXCEPTION_STATUS_OPTIONS,
  EXCEPTION_TYPE_OPTIONS,
  exceptionBusinessTypeLabel,
  exceptionSeverityLabel,
  exceptionSeverityTagType,
  exceptionStatusLabel,
  exceptionStatusTagType,
  exceptionTypeLabel,
  isExceptionClosable,
  isExceptionHandleable,
  isExceptionResolvable,
  type ExceptionBusinessType,
  type ExceptionResolveTarget,
  type ExceptionType,
  type ExpenseExceptionVO
} from '@/types/gad/expense/finance/exception'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-10 行政费用异常记录列表与处理页（菜单组件 gad/expense/finance/exception/index）。
 *
 * - 异常编号由系统生成；异常类型/严重程度/关联业务类型取固定枚举，关联业务ID必填正整数，异常说明必填最多 2000 字符；
 * - 状态机：OPEN →(handle 开始处理) PROCESSING →(resolve 解决) RESOLVED/IGNORED →(close 关闭) CLOSED；
 *   IGNORED/CLOSED 为终态；解决时必须填写处理结果（最多 2000 字符）并记录解决人与解决时间。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:exception:list',
  query: 'gad:expense:exception:query',
  add: 'gad:expense:exception:add',
  handle: 'gad:expense:exception:handle',
  resolve: 'gad:expense:exception:resolve',
  close: 'gad:expense:exception:close'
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

const ID_PATTERN = /^[1-9]\d*$/

function validateRequiredText(label: string, maxLength: number) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(new Error(`请输入${label}`))
      return
    }
    if (text.length > maxLength) {
      callback(new Error(`${label}不能超过 ${maxLength} 个字符`))
      return
    }
    callback()
  }
}

function validateOptionalText(label: string, maxLength: number) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text.length > maxLength) {
      callback(new Error(`${label}不能超过 ${maxLength} 个字符`))
      return
    }
    callback()
  }
}

function validateIdField(label: string, required: boolean) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) callback(new Error(`请输入${label}`))
      else callback()
      return
    }
    if (!ID_PATTERN.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpenseExceptionVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  exceptionType: '',
  severity: '',
  businessType: '',
  exceptionStatus: '',
  assignedEmployeeId: ''
})

let listRequestSeq = 0

function resetQueryFields(): void {
  query.keyword = ''
  query.exceptionType = ''
  query.severity = ''
  query.businessType = ''
  query.exceptionStatus = ''
  query.assignedEmployeeId = ''
}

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
  const assignedEmployeeId = query.assignedEmployeeId.trim()
  if (assignedEmployeeId !== '' && !ID_PATTERN.test(assignedEmployeeId)) {
    ElMessage.warning('处理责任人HRM员工ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenseExceptions({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      exceptionType: query.exceptionType || undefined,
      severity: query.severity || undefined,
      businessType: query.businessType || undefined,
      exceptionStatus: query.exceptionStatus || undefined,
      assignedEmployeeId: assignedEmployeeId || undefined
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
  resetQueryFields()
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

// ---------------------------------------------------------------- 新增异常记录

interface ExceptionFormModel {
  exceptionType: string
  severity: string
  businessType: string
  businessId: string
  exceptionDescription: string
  assignedEmployeeId: string
  reason: string
}

const formVisible = ref(false)
const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive<ExceptionFormModel>({
  exceptionType: '',
  severity: 'NORMAL',
  businessType: '',
  businessId: '',
  exceptionDescription: '',
  assignedEmployeeId: '',
  reason: ''
})

const rules: FormRules = {
  exceptionType: [{ required: true, message: '请选择异常类型', trigger: 'change' }],
  severity: [{ required: true, message: '请选择严重程度', trigger: 'change' }],
  businessType: [{ required: true, message: '请选择关联业务类型', trigger: 'change' }],
  businessId: [{ validator: validateIdField('关联业务ID', true), trigger: 'blur' }],
  exceptionDescription: [{ validator: validateRequiredText('异常说明', 2000), trigger: 'blur' }],
  assignedEmployeeId: [{ validator: validateIdField('处理责任人HRM员工ID', false), trigger: 'blur' }],
  reason: [{ validator: validateOptionalText('原因', 500), trigger: 'blur' }]
}

function resetFormModel(): void {
  Object.assign(form, {
    exceptionType: '',
    severity: 'NORMAL',
    businessType: '',
    businessId: '',
    exceptionDescription: '',
    assignedEmployeeId: '',
    reason: ''
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增行政费用异常记录权限')
    return
  }
  resetFormModel()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

watch(formVisible, (value: boolean) => {
  if (!value) {
    submitting.value = false
  }
})

async function submitForm(): Promise<void> {
  if (submitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新增行政费用异常记录')
    return
  }
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  submitting.value = true
  try {
    const id = await createExpenseException({
      companyId: companyKey.value,
      exceptionType: form.exceptionType.trim().toUpperCase() as ExceptionType,
      severity: form.severity.trim().toUpperCase() || null,
      businessType: form.businessType.trim().toUpperCase() as ExceptionBusinessType,
      businessId: form.businessId.trim(),
      exceptionDescription: form.exceptionDescription.trim(),
      assignedEmployeeId: form.assignedEmployeeId.trim() || null,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`异常记录已创建（ID：${id}）`)
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ExpenseExceptionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseException(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseExceptionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看异常记录详情权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
    detailId.value = ''
  }
}

// ---------------------------------------------------------------- 开始处理 / 解决 / 关闭

type ExceptionActionType = 'handle' | 'resolve' | 'close'

const actionVisible = ref(false)
const actionType = ref<ExceptionActionType>('handle')
const actionRow = ref<ExpenseExceptionVO | null>(null)
const actionSubmitting = ref(false)
const actionForm = reactive<{
  assignedEmployeeId: string
  exceptionStatus: ExceptionResolveTarget
  resolution: string
  reason: string
}>({
  assignedEmployeeId: '',
  exceptionStatus: 'RESOLVED',
  resolution: '',
  reason: ''
})

const actionTitle = computed(() => {
  if (actionType.value === 'handle') return '开始处理异常记录'
  if (actionType.value === 'resolve') return '解决异常记录'
  return '关闭异常记录'
})

const actionButtonText = computed(() => {
  if (actionType.value === 'handle') return '开始处理'
  if (actionType.value === 'resolve') return '提交处理结果'
  return '确认关闭'
})

const actionAlert = computed(() => {
  if (actionType.value === 'handle') {
    return '仅待处理(OPEN)状态允许开始处理，处理后状态进入处理中(PROCESSING)；可指派处理责任人（HRM 员工ID，留空则保持原责任人）。'
  }
  if (actionType.value === 'resolve') {
    return '仅处理中(PROCESSING)状态允许解决；选择已解决(RESOLVED)或已忽略(IGNORED)，处理结果必填；提交后记录解决人与解决时间，IGNORED 为终态。'
  }
  return '仅已解决(RESOLVED)状态允许关闭；关闭后状态为 CLOSED（终态），不可恢复。'
})

function openHandle(row: ExpenseExceptionVO): void {
  if (!hasPermission(PERM.handle)) {
    ElMessage.warning('当前用户没有开始处理异常记录权限')
    return
  }
  if (!isExceptionHandleable(row.exceptionStatus)) {
    ElMessage.warning('仅待处理(OPEN)状态的异常记录允许开始处理')
    return
  }
  actionType.value = 'handle'
  actionRow.value = row
  Object.assign(actionForm, {
    assignedEmployeeId: row.assignedEmployeeId ?? '',
    exceptionStatus: 'RESOLVED' as ExceptionResolveTarget,
    resolution: '',
    reason: ''
  })
  actionVisible.value = true
}

function openResolve(row: ExpenseExceptionVO): void {
  if (!hasPermission(PERM.resolve)) {
    ElMessage.warning('当前用户没有解决异常记录权限')
    return
  }
  if (!isExceptionResolvable(row.exceptionStatus)) {
    ElMessage.warning('仅处理中(PROCESSING)状态的异常记录允许解决')
    return
  }
  actionType.value = 'resolve'
  actionRow.value = row
  Object.assign(actionForm, {
    assignedEmployeeId: '',
    exceptionStatus: 'RESOLVED' as ExceptionResolveTarget,
    resolution: '',
    reason: ''
  })
  actionVisible.value = true
}

function openClose(row: ExpenseExceptionVO): void {
  if (!hasPermission(PERM.close)) {
    ElMessage.warning('当前用户没有关闭异常记录权限')
    return
  }
  if (!isExceptionClosable(row.exceptionStatus)) {
    ElMessage.warning('仅已解决(RESOLVED)状态的异常记录允许关闭')
    return
  }
  actionType.value = 'close'
  actionRow.value = row
  Object.assign(actionForm, {
    assignedEmployeeId: '',
    exceptionStatus: 'RESOLVED' as ExceptionResolveTarget,
    resolution: '',
    reason: ''
  })
  actionVisible.value = true
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionSubmitting.value = false
    actionRow.value = null
  }
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法执行异常记录动作')
    return
  }
  const reason = actionForm.reason.trim()
  if (reason.length > 500) {
    ElMessage.warning('原因不能超过 500 个字符')
    return
  }
  if (actionType.value === 'handle') {
    const assigned = actionForm.assignedEmployeeId.trim()
    if (assigned !== '' && !ID_PATTERN.test(assigned)) {
      ElMessage.warning('处理责任人HRM员工ID必须为正整数')
      return
    }
  }
  if (actionType.value === 'resolve') {
    const resolution = actionForm.resolution.trim()
    if (resolution === '') {
      ElMessage.warning('请输入处理结果')
      return
    }
    if (resolution.length > 2000) {
      ElMessage.warning('处理结果不能超过 2000 个字符')
      return
    }
  }
  actionSubmitting.value = true
  try {
    let updated: ExpenseExceptionVO
    if (actionType.value === 'handle') {
      updated = await handleExpenseException(row.id, {
        companyId: companyKey.value,
        assignedEmployeeId: actionForm.assignedEmployeeId.trim() || null,
        reason: reason || null
      })
      ElMessage.success(`异常记录已开始处理，当前状态：${exceptionStatusLabel(updated.exceptionStatus)}`)
    } else if (actionType.value === 'resolve') {
      updated = await resolveExpenseException(row.id, {
        companyId: companyKey.value,
        exceptionStatus: actionForm.exceptionStatus,
        resolution: actionForm.resolution.trim(),
        reason: reason || null
      })
      ElMessage.success(`异常记录已处理，当前状态：${exceptionStatusLabel(updated.exceptionStatus)}`)
    } else {
      updated = await closeExpenseException(row.id, {
        companyId: companyKey.value,
        reason: reason || null
      })
      ElMessage.success(`异常记录已关闭，当前状态：${exceptionStatusLabel(updated.exceptionStatus)}`)
    }
    actionVisible.value = false
    if (detailVisible.value && detail.value?.id === row.id) {
      detail.value = updated
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  actionVisible.value = false
  submitting.value = false
  actionSubmitting.value = false
  actionRow.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  detailId.value = ''
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  resetQueryFields()
  query.pageNum = 1
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="exception-page app-container">

    <el-card shadow="never" class="exception-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="异常编号/异常说明"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="异常类型">
          <el-select v-model="query.exceptionType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in EXCEPTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="严重程度">
          <el-select v-model="query.severity" clearable placeholder="全部" style="width: 105px">
            <el-option
              v-for="item in EXCEPTION_SEVERITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关联业务">
          <el-select v-model="query.businessType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in EXCEPTION_BUSINESS_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="异常状态">
          <el-select v-model="query.exceptionStatus" clearable placeholder="全部" style="width: 115px">
            <el-option
              v-for="item in EXCEPTION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="责任人员工">
          <GadRefInput v-model="query.assignedEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择责任人员工" style="width: 130px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="exception-page__toolbar">
          <span class="exception-page__title">行政费用异常</span>
          <div class="exception-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增异常记录
            </el-button>
          </div>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无异常记录"
      >
        <el-table-column label="异常编号" prop="exceptionNo" min-width="155" show-overflow-tooltip />
        <el-table-column label="异常类型" width="100" align="center">
          <template #default="{ row }">
            {{ exceptionTypeLabel(row.exceptionType) }}
          </template>
        </el-table-column>
        <el-table-column label="严重程度" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="exceptionSeverityTagType(row.severity)" size="small">
              {{ exceptionSeverityLabel(row.severity) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="关联业务" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ exceptionBusinessTypeLabel(row.businessType) }}
          </template>
        </el-table-column>
        <el-table-column label="关联业务ID" prop="businessId" width="130" show-overflow-tooltip />
        <el-table-column label="异常说明" prop="exceptionDescription" min-width="200" show-overflow-tooltip />
        <el-table-column label="异常状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="exceptionStatusTagType(row.exceptionStatus)" size="small">
              {{ exceptionStatusLabel(row.exceptionStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="责任人员工" width="140" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="employee" :value="row.assignedEmployeeId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="解决人" prop="resolvedBy" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="person" :value="row.resolvedBy" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="解决时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.resolvedAt) }}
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
        <el-table-column label="操作" width="230" fixed="right">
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
              v-if="hasPermission(PERM.handle) && isExceptionHandleable(row.exceptionStatus)"
              link
              type="warning"
              size="small"
              @click="openHandle(row)"
            >
              开始处理
            </el-button>
            <el-button
              v-if="hasPermission(PERM.resolve) && isExceptionResolvable(row.exceptionStatus)"
              link
              type="success"
              size="small"
              @click="openResolve(row)"
            >
              解决
            </el-button>
            <el-button
              v-if="hasPermission(PERM.close) && isExceptionClosable(row.exceptionStatus)"
              link
              type="info"
              size="small"
              @click="openClose(row)"
            >
              关闭
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="exception-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-drawer
      v-model="formVisible"
      title="新增行政费用异常记录"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div class="exception-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="exception-page__form-alert"
          title="异常编号由系统生成；新增后状态为 OPEN，需依次经过开始处理(OPEN→PROCESSING)、解决(PROCESSING→RESOLVED/IGNORED)、关闭(RESOLVED→CLOSED)。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="140px">
          <el-form-item label="异常类型" prop="exceptionType">
            <el-select v-model="form.exceptionType" placeholder="请选择异常类型" style="width: 220px">
              <el-option
                v-for="item in EXCEPTION_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="严重程度" prop="severity">
            <el-select v-model="form.severity" placeholder="请选择严重程度" style="width: 220px">
              <el-option
                v-for="item in EXCEPTION_SEVERITY_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="关联业务类型" prop="businessType">
            <el-select v-model="form.businessType" placeholder="请选择关联业务类型" style="width: 220px">
              <el-option
                v-for="item in EXCEPTION_BUSINESS_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="关联业务ID" prop="businessId">
            <el-input v-model="form.businessId" maxlength="19" placeholder="必填，数字ID" />
          </el-form-item>
          <el-form-item label="异常说明" prop="exceptionDescription">
            <el-input
              v-model="form.exceptionDescription"
              type="textarea"
              :rows="4"
              maxlength="2000"
              show-word-limit
              placeholder="必填，最多 2000 字符"
            />
          </el-form-item>
          <el-form-item label="处理责任人员工" prop="assignedEmployeeId">
            <GadRefInput v-model="form.assignedEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择处理责任人员工" />
          </el-form-item>
          <el-form-item label="原因" prop="reason">
            <el-input
              v-model="form.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，操作原因说明"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="exception-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">新增异常记录</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="580px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <div v-if="actionRow" class="exception-page__action">
        <el-descriptions :column="2" border size="small" class="exception-page__action-info">
          <el-descriptions-item label="异常编号">
            {{ actionRow.exceptionNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="当前状态">
            <el-tag :type="exceptionStatusTagType(actionRow.exceptionStatus)" size="small">
              {{ exceptionStatusLabel(actionRow.exceptionStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="异常类型">
            {{ exceptionTypeLabel(actionRow.exceptionType) }}
          </el-descriptions-item>
          <el-descriptions-item label="严重程度">
            {{ exceptionSeverityLabel(actionRow.severity) }}
          </el-descriptions-item>
          <el-descriptions-item label="异常说明" :span="2">
            {{ actionRow.exceptionDescription || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-alert
          :type="actionType === 'close' ? 'warning' : 'info'"
          :closable="false"
          show-icon
          class="exception-page__action-alert"
          :title="actionAlert"
        />
        <el-form label-width="140px">
          <template v-if="actionType === 'handle'">
            <el-form-item label="处理责任人员工">
              <GadRefInput v-model="actionForm.assignedEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择处理责任人员工" />
            </el-form-item>
          </template>
          <template v-else-if="actionType === 'resolve'">
            <el-form-item label="处理结果状态" required>
              <el-select v-model="actionForm.exceptionStatus" style="width: 200px">
                <el-option
                  v-for="item in EXCEPTION_RESOLVE_TARGET_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="处理结果" required>
              <el-input
                v-model="actionForm.resolution"
                type="textarea"
                :rows="4"
                maxlength="2000"
                show-word-limit
                placeholder="必填，最多 2000 字符"
              />
            </el-form-item>
          </template>
          <el-form-item label="原因">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，留空使用系统默认原因"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="exception-page__footer">
          <el-button @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button
            :type="actionType === 'close' ? 'warning' : 'primary'"
            :loading="actionSubmitting"
            @click="submitAction"
          >
            {{ actionButtonText }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="行政费用异常记录详情"
      size="680px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="exception-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="异常记录ID">{{ detail.id || '—' }}</el-descriptions-item>
          <el-descriptions-item label="异常编号">{{ detail.exceptionNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="异常状态">
            <el-tag :type="exceptionStatusTagType(detail.exceptionStatus)" size="small">
              {{ exceptionStatusLabel(detail.exceptionStatus) }}
            </el-tag>
            （{{ detail.exceptionStatus || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="异常类型">
            {{ exceptionTypeLabel(detail.exceptionType) }}（{{ detail.exceptionType || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="严重程度">
            <el-tag :type="exceptionSeverityTagType(detail.severity)" size="small">
              {{ exceptionSeverityLabel(detail.severity) }}
            </el-tag>
            （{{ detail.severity || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="关联业务类型">
            {{ exceptionBusinessTypeLabel(detail.businessType) }}（{{ detail.businessType || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="关联业务ID">{{ detail.businessId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="处理责任人员工">
            <GadRefLabel kind="employee" :value="detail.assignedEmployeeId" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="解决人"><GadRefLabel kind="person" :value="detail.resolvedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="解决时间">{{ formatDateTime(detail.resolvedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间" :span="2">
            {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="异常说明" :span="2">
            <div class="exception-page__pre">{{ detail.exceptionDescription || '—' }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="处理结果" :span="2">
            <div class="exception-page__pre">{{ detail.resolution || '—' }}</div>
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.exception-page__alert {
  margin-bottom: 12px;
}

.exception-page__filter {
  margin-bottom: 12px;
}

.exception-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.exception-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.exception-page__title {
  font-size: 15px;
  font-weight: 600;
}

.exception-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.exception-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.exception-page__form {
  padding: 0 12px;
}

.exception-page__form-alert {
  margin-bottom: 12px;
}

.exception-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.exception-page__action-info {
  margin-bottom: 12px;
}

.exception-page__action-alert {
  margin-bottom: 12px;
}

.exception-page__detail {
  padding: 0 12px;
}

.exception-page__pre {
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
